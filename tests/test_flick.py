"""Drive chart flicks on the built page with mouse and touch input."""
import json
import math
import os
import subprocess
import sys
import time
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

from playwright.sync_api import Browser, Page, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:4380/"
VIEWPORT = {"width": 1280, "height": 800}
VIDEO = Path(os.environ["FLICK_VIDEO"]) if os.environ.get("FLICK_VIDEO") else None
Point = tuple[float, float]
results: list[bool] = []


def check(name: str, passed: bool) -> None:
    results.append(passed)
    print(("PASS " if passed else "FAIL ") + name, flush=True)


def bounds(page: Page, testid: str) -> dict[str, float]:
    rect = page.get_by_test_id(testid).bounding_box()
    assert rect, f"{testid} has no bounds"
    return rect


def center(box: dict[str, float]) -> Point:
    return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2


def ops(page: Page, kind: str) -> list[dict]:
    # the changes from before are in one long list, the new ones each in an entry of their own
    events = page.evaluate("""() => [...(localStorage.getItem('flowchart.log') || '').split('\\n').filter(Boolean).map((l) => JSON.parse(l)),
        ...Object.keys(localStorage).filter(k => k.startsWith('flowchart.change.')).map(k => JSON.parse(localStorage[k])).sort((a, b) => a.t - b.t)]""")
    return [event["op"] for event in events if event.get("op", {}).get("op") == kind]


def swipe(page: Page, start: Point, end: Point, *,
          pause: int = 0, slow: bool = False, frames: int = 9) -> None:
    mouse = not page.evaluate("navigator.maxTouchPoints")
    cdp = page.context.new_cdp_session(page)
    if mouse:
        page.mouse.move(*start)

    # Give the browser a fixed input speed even when the test runner stalls.
    timestamp = time.time()
    interval = 0.085 if slow else 0.012

    def send(kind: str, point: Point) -> None:
        x, y = point
        if mouse:
            cdp.send("Input.dispatchMouseEvent", {
                "type": kind, "x": x, "y": y, "button": "left",
                "buttons": 0 if kind == "mouseReleased" else 1,
                "timestamp": timestamp,
            })
        else:
            points = [] if kind == "touchEnd" else [{"x": x, "y": y}]
            cdp.send("Input.dispatchTouchEvent", {
                "type": kind, "touchPoints": points, "timestamp": timestamp,
            })

    send("mousePressed" if mouse else "touchStart", start)
    for i in range(1, frames + 1):
        timestamp += interval
        point = (start[0] + (end[0] - start[0]) * i / frames,
                 start[1] + (end[1] - start[1]) * i / frames)
        send("mouseMoved" if mouse else "touchMove", point)
        if slow and i < frames:
            page.wait_for_timeout(85)
    if pause:
        page.wait_for_timeout(pause)
    timestamp += (pause + 6) / 1000
    send("mouseReleased" if mouse else "touchEnd", end)
    cdp.detach()
    page.wait_for_timeout(420)


def setup(page: Page, *, playful: bool = True) -> None:
    page.goto(URL)
    page.evaluate(
        """on => {
          localStorage.setItem('tyroflow.tour', 'skipped');
          localStorage.setItem('tyroflow.playful', on ? '1' : '0');
        }""",
        playful,
    )
    page.reload()
    page.get_by_test_id("box-Your idea").wait_for()
    page.wait_for_timeout(1850)
    if page.get_by_test_id("pane-chat").count():
        page.get_by_test_id("btn-chat").click()
    page.get_by_test_id("fit").click()
    page.wait_for_timeout(650)


def new_page(browser: Browser, errors: list[str], *, touch: bool = False,
             film: str | None = None) -> Page:
    video = VIDEO / film if VIDEO is not None and film else None
    context = browser.new_context(
        viewport=VIEWPORT, has_touch=touch, color_scheme="light",
        record_video_dir=video, record_video_size=VIEWPORT if video else None,
    )
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    if video:
        # A cursor in the recording shows exactly where each real gesture starts.
        page.add_init_script("""addEventListener('DOMContentLoaded', () => {
          const dot = document.createElement('div');
          dot.style = 'position:fixed;z-index:9999;pointer-events:none;width:20px;'
            + 'height:20px;border:2px solid #0284c7;border-radius:50%;'
            + 'background:#38bdf866;transform:translate(-50%,-50%);display:none';
          document.body.append(dot);
          const move = e => {
            dot.style.left = e.clientX + 'px';
            dot.style.top = e.clientY + 'px';
            dot.style.display = 'block';
          };
          addEventListener('pointermove', move, true);
          addEventListener('pointerdown', e => {
            move(e);
            dot.style.background = '#0284c7';
          }, true);
          addEventListener('pointerup', () => dot.style.background = '#38bdf866');
        });""")
    return page


def deletion(browser: Browser, errors: list[str], *, touch: bool) -> None:
    page = new_page(browser, errors, touch=touch, film=None if touch else "delete")
    setup(page, playful=not touch)
    device = "touch" if touch else "mouse"
    step = page.get_by_test_id("box-Questions")
    start = center(bounds(page, "box-Questions"))
    bottom = bounds(page, "chart")
    end = (start[0], bottom["y"] + bottom["height"] - 5)
    assert end[1] - start[1] > 200

    swipe(page, start, end)
    check(f"{device}: a long, fast throw off the chart deletes the step",
          step.count() == 0 and len(ops(page, "remove_box")) == 1)
    check(f"{device}: the two attached lines disappear",
          page.get_by_test_id("line-idea_to_questions").count() == 0
          and page.get_by_test_id("line-questions_to_steps").count() == 0)
    if step.count() == 0:
        page.get_by_test_id("undo").click()
        step.wait_for()
        check(f"{device}: one Undo restores the step and both lines",
              page.get_by_test_id("line-idea_to_questions").count() == 1
              and page.get_by_test_id("line-questions_to_steps").count() == 1
              and not ops(page, "move"))
        page.get_by_test_id("redo").click()
        step.wait_for(state="detached")
        page.reload()
        page.get_by_test_id("box-Your idea").wait_for()
        page.wait_for_timeout(1100)
        check(f"{device}: Redo persists after reopening", step.count() == 0)
    page.context.close()


def edge_drags(browser: Browser, errors: list[str], *, touch: bool) -> None:
    page = new_page(browser, errors, touch=touch)
    setup(page)
    device = "touch" if touch else "mouse"
    for dx, slow in [(120, True), (-85, False), (25, False)]:
        box = bounds(page, "box-Questions")
        start = box["x"] + box["width"] - 5, center(box)[1]
        if not slow:
            start = box["x"] + box["width"] * 0.28, box["y"] + 3
        before = len(ops(page, "move"))
        end = (start[0] + dx, start[1]) if slow else (start[0], start[1] - dx)
        swipe(page, start, end, slow=slow, frames=8 if slow else 3)
        after = bounds(page, "box-Questions")
        delta = after["x"] - box["x"] if slow else box["y"] - after["y"]
        check(f"{device}: an edge drag of {dx}px moves the step once",
              abs(delta - dx) < 5 and len(ops(page, "move")) == before + 1
              and not ops(page, "add_line") and not ops(page, "remove_box"))
        if len(ops(page, "move")) > before:
            page.get_by_test_id("undo").click()
            page.wait_for_timeout(500)
    if not touch:
        port = page.locator('[data-port-entity-id$="idea_out-top"]').first
        dot = port.bounding_box()
        assert dot
        target = bounds(page, "box-Working app")
        swipe(page, center(dot), (center(target)[0], target["y"] + 10), frames=12)
        lines = ops(page, "add_line")
        check("the connector dot still draws a line by hand",
              len(lines) == 1 and lines[0]["from"] == "idea" and lines[0]["to"] == "done")
    page.context.close()


def safe_drags(browser: Browser, errors: list[str]) -> None:
    page = new_page(browser, errors)
    setup(page)
    step = page.get_by_test_id("box-Questions")
    x, y = center(bounds(page, "box-Questions"))
    chart = bounds(page, "chart")
    edge = chart["y"] + chart["height"] - 5

    swipe(page, (x, y), (x, edge), slow=True, frames=20)
    dragged = step.bounding_box()
    check("a slow drag past the edge keeps the step",
          dragged is not None and dragged["y"] + dragged["height"] > edge + 5
          and not ops(page, "remove_box") and bool(ops(page, "move")))
    # Set the box near the edge before the short stroke.
    page.get_by_test_id("fit").click()
    page.wait_for_timeout(650)
    x, y = center(bounds(page, "box-Questions"))
    swipe(page, (x, y), (x, edge - 65), slow=True)
    x, y = center(bounds(page, "box-Questions"))
    swipe(page, (x, y), (x, min(y + 60, edge)), frames=4)
    check("a short flick at the edge keeps the step",
          step.count() == 1 and not ops(page, "remove_box"))
    for _ in ops(page, "move"):
        page.get_by_test_id("undo").click()
        page.wait_for_timeout(230)
    page.get_by_test_id("fit").click()
    page.wait_for_timeout(650)

    start = center(bounds(page, "box-Questions"))
    swipe(page, start, (start[0], edge), pause=200)
    check("holding the step still before letting go keeps it",
          step.count() == 1 and not ops(page, "remove_box"))
    page.get_by_test_id("undo").click()
    page.wait_for_timeout(480)
    start = center(bounds(page, "box-Questions"))
    swipe(page, start, (start[0], start[1] + 220), frames=6)
    check("a long, fast drag that ends inside the chart keeps the step",
          step.count() == 1 and not ops(page, "remove_box"))
    page.context.close()


def grapple(browser: Browser, errors: list[str], *, touch: bool) -> None:
    page = new_page(browser, errors, touch=touch, film=None if touch else "grapple")
    setup(page, playful=not touch)
    device = "touch" if touch else "mouse"
    box = bounds(page, "box-Questions")
    target = center(bounds(page, "box-Build a step"))
    start = box["x"] + box["width"] * 0.72, box["y"] + box["height"] - 3
    dx, dy = target[0] - start[0], target[1] - start[1]
    distance = math.hypot(dx, dy)
    end = start[0] + 105 * dx / distance, start[1] + 105 * dy / distance
    swipe(page, start, end, frames=5)
    check(f"{device}: an edge flick adds a line to the aimed step",
          page.get_by_test_id("line-questions_to_build").count() == 1
          and len(ops(page, "add_line")) == 1 and not ops(page, "move"))
    page.reload()
    page.get_by_test_id("box-Your idea").wait_for()
    page.wait_for_timeout(1150)
    check(f"{device}: the grapple survives reopening",
          page.get_by_test_id("line-questions_to_build").count() == 1)
    box = bounds(page, "box-Your idea")
    start = box["x"] + box["width"] / 2 - 30, box["y"] + 3
    before = ops(page, "add_line"), ops(page, "move")
    page.evaluate("""() => {
      window.sawShot = false;
      const observer = new MutationObserver(records => {
        for (const record of records) {
          if (Array.from(record.addedNodes).some(node => node.matches?.('.grapple-shot'))) {
            window.sawShot = true;
            observer.disconnect();
          }
        }
      });
      observer.observe(document.querySelector('.chart'), { childList: true });
    }""")
    swipe(page, start, (start[0], start[1] - 90), frames=5)
    check(f"{device}: a grapple into empty space leaves no line or move",
          (ops(page, "add_line"), ops(page, "move")) == before)
    check(f"{device}: the miss shows a shot that clears from the chart",
          page.evaluate("window.sawShot") and page.locator(".grapple-shot").count() == 0)
    page.context.close()


def placement(browser: Browser, errors: list[str], *, touch: bool,
              ai: bool = False) -> None:
    page = new_page(browser, errors, touch=touch, film=None if touch or ai else "place")
    if ai:
        page.add_init_script("""if (!localStorage.getItem('flowchart.log')) {
          localStorage.setItem('flowchart.log', JSON.stringify({
            type: 'chart.op', t: Date.now(), k: 'new-step',
            op: {op: 'add_box', id: 'new_step', name: 'New idea'}
          }));
        }""")
    setup(page, playful=not touch)
    device = "touch without playful motion" if touch else "mouse with playful motion"
    if ai:
        device += " on an AI-added step"
    else:
        page.get_by_test_id("add-box").click()
    page.get_by_test_id("box-New idea").wait_for()
    page.wait_for_timeout(850)
    start = center(bounds(page, "box-New idea"))
    end = start[0] + 160, start[1] - 75
    page.evaluate("""addEventListener('pointerup', () => {
      const step = document.querySelector('[data-testid="box-New idea"]');
      const end = performance.now() + 350;
      window.landing = [];
      function measure(now) {
        window.landing.push(step.getBoundingClientRect().x);
        if (now < end) requestAnimationFrame(measure);
      }
      requestAnimationFrame(measure);
    }, { once: true, capture: true })""")
    swipe(page, start, end, frames=5)
    landed = center(bounds(page, "box-New idea"))
    check(f"{device}: the new step settles beyond the release point",
          landed[0] > end[0] + 18 and landed[1] < end[1] - 8
          and len(ops(page, "move")) == 1 and not ops(page, "remove_box"))
    trajectory = page.evaluate("window.landing")
    overshoot = max(trajectory) - trajectory[-1]
    check(f"{device}: placement {'glides' if touch else 'bounces'}",
          len(trajectory) > 4 and (overshoot < 2 if touch else overshoot > 3))
    page.get_by_test_id("undo").click()
    page.wait_for_timeout(550)
    back = center(bounds(page, "box-New idea"))
    check(f"{device}: one Undo returns the new step to where it started",
          math.dist(start, back) < 5)
    page.context.close()


def wait_for_server(server: subprocess.Popen) -> None:
    for _ in range(50):
        if server.poll() is not None:
            raise RuntimeError(f"Test server exited with {server.returncode}")
        try:
            with urlopen(URL, timeout=0.25) as reply:
                if reply.status == 200:
                    return
        except URLError:
            time.sleep(0.1)
    raise RuntimeError("Chart test server did not start")


def main() -> None:
    errors: list[str] = []
    with subprocess.Popen(
        [sys.executable, "-m", "http.server", "4380", "--bind", "127.0.0.1",
         "--directory", str(ROOT / "app" / "dist")],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    ) as server:
        try:
            wait_for_server(server)
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch()
                for touch in (False, True):
                    edge_drags(browser, errors, touch=touch)
                    deletion(browser, errors, touch=touch)
                    grapple(browser, errors, touch=touch)
                    placement(browser, errors, touch=touch)
                placement(browser, errors, touch=False, ai=True)
                safe_drags(browser, errors)
                browser.close()
        finally:
            server.terminate()
    check("no page errors", not errors)
    if errors:
        print(*errors, sep="\n")
    print(f"{sum(results)}/{len(results)} passed")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
