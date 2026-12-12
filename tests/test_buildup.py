"""Watch chart steps arrive and verify that a tap lands them immediately."""
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import time
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
APP = Path(os.environ.get("TYROFLOW_MOTION_APP", ROOT / "app"))
URL = "http://127.0.0.1:4523/"
NAMES = ["Pick a loaf", "Pay", "Thank you page"]
OPS = [
    {"op": "add_line", "from": "pick", "to": "pay"},
    {"op": "add_line", "from": "pay", "to": "thanks"},
    *[{"op": "add_box", "id": node, "name": name}
      for node, name in zip(["pick", "pay", "thanks"], NAMES)],
]
STEPS = "names => names.map(name => document.querySelector('[data-testid=\"box-' + name + '\"]').closest('.box-holder'))"
MOTION = f"names => ({STEPS})(names).map(node => node.getAnimations({{subtree: true}}).length)"


def run():
    with TemporaryDirectory(prefix="buildup-test-", dir=ROOT) as tmp:
        record = Path(tmp) / "record.ndjson"
        env = dict(os.environ, PORT="4523", HOST="127.0.0.1", PUBLIC_URL="",
                   LOG_FILE=str(record), CHAT_CWD=tmp, TMPDIR=tmp,
                   SEED_SWITCHES="no_kit", UPDATE_URL=f"{URL}unused")
        server = subprocess.Popen(["node", "helper/server.mjs"], cwd=APP, env=env,
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(100):
                try:
                    with urlopen(f"{URL}api/health", timeout=1):
                        break
                except OSError:
                    time.sleep(0.1)
            else:
                raise AssertionError("Test helper did not start")
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=os.environ.get("TYROFLOW_TEST_CHROMIUM"))
                page = browser.new_page(viewport={"width": 1500, "height": 900})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.add_init_script("localStorage.setItem('tyroflow.tour', 'skipped')")
                reply = {"ok": True, "text": "I drew the steps.\nCHART: " + json.dumps(OPS)}
                page.route("**/api/chat", lambda route: route.fulfill(json=reply))
                page.goto(URL)
                test = page.get_by_test_id
                test("box-Your idea").wait_for()
                assert not any(page.evaluate(MOTION, ["Your idea"]))
                print("PASS saved steps do not replay their arrival")
                test("chat-input").fill("lines before their steps")
                test("chat-send").click()
                page.wait_for_function("names => names.every(name => document.querySelector('[data-testid=\"box-' + name + '\"]'))", arg=NAMES)
                sampled = page.evaluate(f"""names => ({STEPS})(names).map(node => ({{
                    opacity: Number(getComputedStyle(node).opacity),
                    name: node.querySelector('.box-label').textContent
                }}))""", NAMES)
                assert [step["name"] for step in sampled] == NAMES
                assert any(page.evaluate(MOTION, NAMES)), sampled
                assert sampled[0]["opacity"] >= sampled[-1]["opacity"], sampled
                print("PASS new steps arrive in order with all names present")
                chart = test("chart").bounding_box()
                assert chart
                page.mouse.click(chart["x"] + chart["width"] - 90,
                                 chart["y"] + chart["height"] - 100)
                page.wait_for_function(f"names => !({MOTION})(names).some(Boolean)", arg=NAMES)
                for name in NAMES:
                    test("box-" + name).wait_for()
                test("line-pick_to_pay").wait_for()
                test("line-pay_to_thanks").wait_for()
                print("PASS a tap lands the steps and their lines")
                test("chat-set-btn").click()
                assert test("set-playful").is_checked()
                test("set-playful").uncheck()
                test("settings-close").click()
                test("add-box").click()
                test("box-New idea").wait_for()
                assert not any(page.evaluate(MOTION, ["New idea"]))
                print("PASS switching Playful motion off shows new steps immediately")
                page.reload()
                test("box-New idea").wait_for()
                assert page.evaluate("localStorage.getItem('tyroflow.playful')") == "0"
                assert not any(page.evaluate(MOTION, ["New idea"]))
                assert not errors, errors
                print("PASS the switch is remembered and the chart reloads without page errors")
                browser.close()
        finally:
            server.terminate()
            server.wait(timeout=5)
    print("5/5 passed")


if __name__ == "__main__":
    run()
