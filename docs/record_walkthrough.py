"""Rehearse the bakery walkthrough or capture footage after script approval."""

import argparse
import io
import json
import os
import re
import select
import socket
import subprocess
import sys
import wave
from contextlib import contextmanager, suppress
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic, sleep
from typing import Iterator
from urllib.error import URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import urlopen

from PIL import Image, ImageDraw
from playwright.sync_api import Browser, Error, Page, Route, expect, sync_playwright

from walkthrough_example import TITLE, TURNS, chat_reply

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = Path(__file__).with_name("walkthrough-script.md")
PORTS = range(4400, 4410)
SCREEN = {"width": 1600, "height": 900}
PAPERS = ("rules", "spec", "clarify", "design", "checklist", "tasks", "analysis")
REVIEW = {
    "second": (
        "A stale count can offer the last loaf twice.",
        "Save and count together.",
    ),
    "final": ("Who can see the packing list?", "Give access to staff only."),
}


@contextmanager
def serve(port: int, output: Path, scratch: Path) -> Iterator[str]:
    app = ROOT / "app"
    if not (app / "dist" / "index.html").is_file():
        raise RuntimeError("Build the app first with npm run build inside app/.")
    with socket.socket() as probe:
        probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        probe.bind(("127.0.0.1", port))
    data = output / "app-data"
    data.mkdir()
    (data / "passcode.txt").write_text("demo-only-code\n")
    disabled = str(scratch / "no-external-tool")
    env = {
        **{key: os.environ[key] for key in ("PATH", "SystemRoot") if key in os.environ},
        "PORT": str(port),
        "HOST": "127.0.0.1",
        "TMPDIR": str(scratch),
        "LOG_FILE": str(data / "record.ndjson"),
        "CHAT_CWD": str(scratch),
        "VOICE_HOME": str(scratch),
        "PUBLIC_URL": "https://bakery-demo.example.invalid",
        "UPDATE_URL": "data:application/json,{}",
        "SEED_SWITCHES": "no_vague,no_vague_check,no_reframe,no_sharpen",
        "CLAUDE_BIN": disabled,
        "CODEX_BIN": disabled,
        "GEMINI_BIN": disabled,
        "GROK_BIN": disabled,
        "NOTEBOOK_BIN": disabled,
    }
    origin = f"http://127.0.0.1:{port}"
    with (output / "helper.log").open("w") as log:
        server = subprocess.Popen(
            ["node", "helper/server.mjs"], cwd=app, env=env, stdout=log, stderr=log
        )
        try:
            deadline = monotonic() + 60
            while monotonic() < deadline and server.poll() is None:
                try:
                    with urlopen(f"{origin}/api/health", timeout=5) as response:
                        health = json.load(response)
                        if not health.get("ok") or health.get("address") != env["PUBLIC_URL"]:
                            raise RuntimeError("Port answered with a different app.")
                        if server.poll() is not None or f"Tyroflow on {origin}" not in (output / "helper.log").read_text():
                            raise RuntimeError("Port answered with a different app.")
                        break
                except (TimeoutError, URLError):
                    sleep(0.1)
            else:
                raise RuntimeError("The demo helper did not start. See helper.log.")
            yield origin
        finally:
            if server.poll() is None:
                server.terminate()
                try:
                    server.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    server.kill()
                    server.wait()


class DemoServices:
    def __init__(self, origin: str, scratch: Path, *, hold_draw: bool) -> None:
        self.origin = origin
        self.hold_draw = hold_draw
        self.pending_draw: tuple[Route, str] | None = None
        self.fixture = scratch / "Bakery notes"
        self.fixture.mkdir()
        (self.fixture / "README.md").write_text("Saturday stock starts at twenty.\n")
        self.notebooks: dict[str, str] = {}
        self.voice = {
            "ok": True,
            "say": True,
            "hear": True,
            "down": False,
            "speed": 1,
            "url": "https://voice.example.invalid",
            "voice": "Demo",
            "sayModel": "Demo speaker",
            "hearModel": "Demo listener",
            "voices": ["Demo", "Story"],
            "engines": ["Demo", "Sample"],
            "engine": "Demo",
        }

    def handle(self, route: Route) -> None:
        request = route.request
        url = urlsplit(request.url)
        if f"{url.scheme}://{url.netloc}" != self.origin:
            route.abort()
            return
        path = url.path
        if path == "/plans-extra.json":
            route.fulfill(status=404)
        elif path == "/api/chat":
            body = request.post_data_json
            if body.get("bare"):
                reply = '{"short":false,"checks":["fallbacks","risk"]}'
            elif body["message"] == "Show the waiting animation.":
                sleep(6)
                reply = "The bakery plan is ready to read."
            else:
                reply = chat_reply(body["message"], body.get("step", 1))
                if self.hold_draw and body.get("step") == 8:
                    self.pending_draw = (route, reply)
                    return
            route.fulfill(json={"ok": True, "text": reply})
        elif path == "/api/review":
            issue, fix = REVIEW.get(request.post_data_json["kind"], ("", ""))
            issues = [{"n": 1, "bad": "worth fixing", "what": issue, "options": fix}]
            route.fulfill(
                json={
                    "ok": True,
                    "fresh": True,
                    "by": "Demo checker",
                    "verdict": "accept with notes",
                    "issues": issues if issue else [],
                }
            )
        elif path == "/api/expert":
            route.fulfill(
                json={
                    "ok": True,
                    "text": "Match each bag to one pickup code. [1]",
                    "sources": [
                        {
                            "n": 1,
                            "title": "Example pickup notes",
                            "url": f"{self.origin}/sources/pickup",
                            "quote": "Write the pickup code on the bag.",
                            "state": "quote",
                        }
                    ],
                    "checked": True,
                }
            )
        elif path == "/sources/pickup":
            route.fulfill(body="Write the pickup code on the bag.")
        elif path == "/api/experts":
            route.fulfill(
                json={
                    "ok": True,
                    "notebooks": self.notebooks,
                    "notebookTool": True,
                    "outsideTools": [{"id": "codex", "name": "Codex"}],
                    "experts": [
                        {
                            "slug": "pickup",
                            "field": "Bakery pickup",
                            "usable": True,
                            "rules": {"active": 0, "unproven": 0},
                        }
                    ],
                }
            )
        elif path == "/api/notebook/config":
            body = request.post_data_json
            self.notebooks[body["plan"]] = body["notebook"]
            route.fulfill(json={"ok": True})
        elif path == "/api/voice":
            if request.method == "POST":
                self.voice.update(request.post_data_json)
            route.fulfill(json=self.voice)
        elif path == "/api/voice/say":
            audio = io.BytesIO()
            with wave.open(audio, "wb") as clip:
                clip.setparams((1, 2, 8000, 0, "NONE", "not compressed"))
                clip.writeframes(bytes(8000))
            route.fulfill(body=audio.getvalue(), content_type="audio/wav")
        elif path == "/api/voice/hear":
            route.fulfill(json={"ok": True, "text": "Check the bread before pickup."})
        elif path == "/api/folders":
            folder = parse_qs(url.query).get("at", [str(self.fixture)])[0]
            if Path(folder).resolve() == self.fixture:
                query = urlencode({"at": self.fixture})
                route.continue_(url=f"{self.origin}/api/folders?{query}")
            else:
                route.fulfill(json={"ok": False, "error": "Use the demo folder."})
        elif path == "/api/folder/read" and (
            Path(request.post_data_json["path"]).resolve() != self.fixture
        ):
            route.fulfill(json={"ok": False, "error": "Use the demo folder."})
        elif path == "/api/passcode/new":
            route.fulfill(json={"ok": True, "code": "demo-next-code"})
        elif path.startswith(("/api/pdf", "/api/expert/")):
            route.fulfill(json={"ok": False, "error": "Unavailable in the demo."})
        else:
            route.continue_()

    def release_draw(self) -> None:
        if self.pending_draw is None:
            raise RuntimeError("No prepared drawing reply is waiting.")
        route, reply = self.pending_draw
        self.pending_draw = None
        route.fulfill(json={"ok": True, "text": reply})


class Walkthrough:
    def __init__(
        self, page: Page, output: Path, record: bool, services: DemoServices
    ) -> None:
        self.page = page
        self.t = page.get_by_test_id
        self.output = output
        self.record = record
        self.services = services
        self.start = monotonic()
        self.chapter = ""
        self.cues: list[dict[str, str | float]] = []

    def shot(self, name: str) -> None:
        expect(self.t("demo-label")).to_be_visible()
        self.page.wait_for_timeout(1550 if self.record else 350)
        if not self.record:
            self.page.screenshot(path=self.output / f"{self.chapter}-{name}.png")

    def panel(self, name: str, show: bool = True) -> None:
        if self.t(f"pane-{name}").is_visible() != show:
            self.t(f"btn-{name}").click()
        expect(self.t(f"pane-{name}")).to_be_visible(visible=show)

    def settle_chart(self) -> None:
        expect(self.page.locator("body")).not_to_have_class(
            re.compile(r"\bbuild-skip\b")
        )
        self.t("chart").evaluate("""chart => Promise.allSettled(
            chart.getAnimations({subtree: true})
                .filter(animation => animation.animationName?.startsWith('enter-'))
                .map(animation => animation.finished)
        )""")

    def turn(self, step: int, message: str = "") -> None:
        prompt, reply = TURNS[step - 1]
        self.t("chat-input").fill(message or prompt)
        if step == 8:
            with self.page.expect_request(
                lambda req: (
                    urlsplit(req.url).path == "/api/chat"
                    and req.post_data_json.get("step") == step
                )
            ):
                self.t("chat-send").click()
            expect(self.t("wait-word")).to_be_visible()
            self.shot("waiting")
            expect(self.t("wait-word")).to_be_visible()
            self.services.release_draw()
        else:
            self.t("chat-send").click()
        expect(self.t("msg-ai").filter(has_text=reply)).to_be_visible()
        expect(self.t(f"pdot-{step + 1}")).to_have_attribute("aria-current", "step")

    def tour(self) -> None:
        self.t("usage-notice").get_by_role("button", name="Got it").click()
        self.shot("tour-offer")
        self.t("tour-yes").click()
        next_stop = self.page.locator(".driver-popover-next-btn")
        expect(self.page.locator(".driver-popover-title")).to_have_text("Talk here")
        self.shot("talk-here")
        for stop in ("chart", "panels", "broom"):
            next_stop.click()
            self.shot(stop)
        next_stop.click()
        for setting, choice in (
            ("playful", "Playful"),
            ("box", "Grow as I type"),
            ("names", "Plain names"),
        ):
            self.t(f"tour-choice-{setting}").get_by_role("button", name=choice).click()
            self.shot(setting)
            next_stop.click()
        expect(self.t("tour-choice-usage")).to_be_visible()
        self.shot("settings")
        next_stop.click()

    def idea(self) -> None:
        self.t("btn-plans").click()
        self.t("plan-new-name").fill(TITLE)
        self.t("plan-new").click()
        self.t("chat-set-btn").click()
        self.t("set-expert").check()
        self.t("settings-close").click()
        brief = re.search(r"^> (.+)$", SCRIPT.read_text(), re.M)
        if not brief:
            raise ValueError("The walkthrough script has no example brief.")
        self.turn(1, brief[1])
        self.turn(2)
        self.t("chat-input").fill(TURNS[2][0])
        self.t("chat-send").click()
        expect(self.t("msg-ai").filter(has_text="Is that right?")).to_be_visible()
        self.turn(3, "Yes.")
        self.shot("interview")
        mic = self.t("chat-mic")
        mic.click()
        expect(mic).to_have_attribute("aria-pressed", "true")
        self.page.wait_for_timeout(600)
        mic.click()
        expect(self.t("chat-input")).to_have_value("Check the bread before pickup.")
        self.shot("dictation")
        sketch = Image.new("RGB", (460, 260), "#fff4d9")
        draw = ImageDraw.Draw(sketch)
        draw.text((25, 20), "SATURDAY BREAD PICKUP", fill="black", font_size=23)
        for i, label in enumerate(
            ("Choose a loaf", "Reserve for Saturday", "Pay at pickup")
        ):
            y = i * 61 + 61
            draw.rectangle((25, y, 432, y + 48), outline="black", width=2)
            draw.text((37, y + 10), label, fill="black", font_size=20)
        buffer = io.BytesIO()
        sketch.save(buffer, format="PNG")
        self.t("chat-file").set_input_files(
            {
                "name": "pickup-sketch.png",
                "mimeType": "image/png",
                "buffer": buffer.getvalue(),
            }
        )
        expect(self.t("chat-pic")).to_be_visible()
        self.shot("sketch")
        for step in range(4, 9):
            self.turn(step)
        expect(self.t("box-Pack for pickup")).to_be_visible()
        expect(self.t("offer-yes-fallbacks")).to_be_visible()
        self.shot("suggested-checks")
        self.t("offer-yes-fallbacks").click()
        self.t("offer-no-risk").click()
        self.t("fit").click()
        self.settle_chart()
        self.shot("drawn-chart")

    def chart(self) -> None:
        self.panel("chat")
        expect(self.t("chat-input")).to_be_enabled()
        self.t("fit").click()
        self.t("more-Choose a loaf").click()
        expect(self.t("read-proof")).to_contain_text("Saturday")
        self.settle_chart()
        self.shot("step-explanation")
        self.t("drop-Choose a loaf").get_by_test_id("speak").click()
        self.t("explain-Choose a loaf").click()
        expect(
            self.t("msg-ai").filter(has_text="I added the explanation")
        ).to_be_visible()
        expect(self.t("pointer")).to_contain_text("Choose a loaf")
        self.settle_chart()
        self.shot("step-chat")
        self.t("chat-back").click()
        self.panel("chat", False)
        self.t("fit").click()
        self.t("box-Choose a loaf").click()
        expect(self.t("details-proof")).to_contain_text("Saturday")
        self.t("check-input").fill("Try it on a phone")
        self.t("check-input").press("Enter")
        self.t("status-doing").click()
        self.shot("checklist")
        self.t("details-close").click()
        self.t("fit").click()
        self.t("edit-Set the stock").click()
        stock_pin = self.t("pin-input-Set the stock")
        stock_pin.fill("Saturday stock tally")
        stock_pin.press("Enter")
        self.t("drop-close").click()
        self.t("more-Set the stock").click()
        expect(self.t("drop-Set the stock")).to_contain_text("Saturday stock tally")
        self.settle_chart()
        self.shot("stock-tally")
        self.t("drop-close").click()
        self.t("edit-Choose a loaf").click()
        self.t("drill-Choose a loaf").click()
        expect(self.t("empty-chart")).to_be_visible()
        self.t("add-box").click()
        expect(self.t("box-New idea")).to_be_visible()
        self.settle_chart()
        self.shot("steps-inside")
        self.t("trail").get_by_role("button", name=TITLE).click()
        self.t("fit").click()
        line = "choose_to_left"
        self.t(f"line-{line}").click()
        expect(self.t(f"facts-{line}")).to_contain_text("pickup day")
        self.shot("handoff")
        self.t(f"to-editline-{line}").click()
        self.t(f"contract-grade-{line}").fill("The loaf and Saturday pickup are named.")
        self.t(f"contract-grade-{line}").press("Enter")
        self.t("fields-edit").click()
        self.shot("handoff-edit")
        self.page.keyboard.press("Escape")
        self.panel("chat")
        expect(self.t("chat-input")).to_be_enabled()
        self.t("fit").click()
        self.t(f"line-{line}").click()
        self.t(f"ai-fill-{line}").click()
        expect(self.t("msg-ai").filter(has_text="I filled in what")).to_be_visible()
        self.t("chat-back").click()
        self.panel("chat", False)
        for button in (
            "add-box",
            "undo",
            "redo",
            "undo",
            "tidy",
        ):
            self.t(button).click()
        self.t("flow").click()
        expect(self.t("flow")).to_have_attribute("data-flow", "down")
        self.t("fit").click()
        self.shot("top-to-bottom")
        self.t("flow").click()
        expect(self.t("flow")).to_have_attribute("data-flow", "across")
        self.t("zoom-in").click()
        self.t("fit").click()
        self.t("key").click()
        self.shot("chart-key")
        self.t("key").click()
        self.t("steps-btn").click()
        expect(self.t("steplist")).to_contain_text("Choose a loaf")
        self.shot("step-list")
        self.t("steps-close").click()
        self.panel("chat")
        self.page.keyboard.press("Escape")

    def checks(self) -> None:
        self.t("chat-set-btn").click()
        self.t("set-who").select_option("other")
        expect(self.t("other-key")).to_be_visible()
        self.shot("other-ai")
        self.t("set-who").select_option("claude-code")
        self.shot("main-ai")
        self.t("toc-plan").click()
        self.t("path-short").check()
        self.t("path-short").uncheck()
        self.shot("planning")
        self.t("check-numbers").check()
        self.t("check-risk").scroll_into_view_if_needed()
        self.shot("extra-checks")
        self.t("check-attack").check()
        self.t("gate-run").scroll_into_view_if_needed()
        self.shot("safety-net")
        self.t("gate-run").click()
        self.t("toc-outside").click()
        self.t("set-outside-model").select_option("tool:codex")
        self.t("outside-why-btn").click()
        self.shot("checker")
        self.t("set-notebook").fill("bakery-demo")
        self.t("set-notebook").press("Tab")
        self.shot("notebook")
        self.t("toc-memory").click()
        self.t("set-memory-on").uncheck()
        self.shot("memory")
        self.t("settings-close").click()
        self.turn(9)
        self.turn(10)
        expect(self.t("msg-ai").filter(has_text="A second opinion")).to_be_visible()
        self.panel("scratch")
        expect(self.t("pane-scratch")).to_contain_text("A stale count")
        self.shot("review")
        self.t("pane-scratch").get_by_text(
            "Example pickup notes"
        ).first.scroll_into_view_if_needed()
        self.shot("expert-source")
        self.panel("scratch", False)
        self.turn(11)

    def plans(self) -> None:
        self.panel("scratch")
        self.t("note-input").fill("Try seeded loaves another week")
        self.t("note-input").press("Enter")
        self.shot("scratch-pad")
        self.t("note").filter(
            has=self.page.get_by_role("textbox", name="Held idea")
        ).get_by_test_id("note-remove").click()
        self.panel("scratch", False)
        self.t("btn-plans").click()
        self.t("open-history").click()
        expect(self.t("history")).to_be_visible()
        self.shot("history")
        self.t("history-pic").first.click()
        expect(self.t("compare")).to_be_visible()
        self.shot("history-compare")
        self.t("compare-restore").click()
        self.t("history-forward").first.click()
        self.t("history-back").click()
        original = self.t("plan-row").filter(has_text=TITLE)
        original.get_by_test_id("plan-copy-btn").click()
        duplicate = self.t("plan-row").filter(has_text=f"{TITLE} copy")
        duplicate.get_by_test_id("plan-rename").click()
        self.t("plan-rename-input").fill("Bakery spare copy")
        self.t("plan-rename-input").press("Enter")
        self.t("plan-row").filter(has_text="Bakery spare copy").get_by_test_id(
            "plan-remove"
        ).click()
        self.t("removed-plans").locator("summary").click()
        self.shot("removed-plan")
        self.t("plan-restore").click()
        self.t("plan-row").get_by_role("button", name=TITLE, exact=True).click()
        self.t("btn-plans").click()
        with self.page.expect_download() as picture:
            self.t("save-picture").click()
        picture.value.save_as(self.output / "bakery-chart.png")
        self.t("from-writing").click()
        self.t("writing-text").fill(
            "Saturday bakery notes\nTwenty loaves. Pay at pickup."
        )
        self.shot("writing")
        self.t("writing-back").click()
        self.t("from-folder").click()
        expect(self.t("folder-here")).to_have_text("Bakery notes")
        self.shot("folder")
        self.t("folder-back").click()
        self.t("btn-plans").click()
        self.t("chat-set-btn").click()
        self.t("toc-voice").click()
        self.t("voice-engine").select_option("Sample")
        self.t("voice-name").select_option("Story")
        self.t("voice-speed").select_option("1.15")
        self.t("voice-test").click()
        self.t("voice-more").click()
        self.shot("voice")
        self.t("toc-look").click()
        self.t("theme-light").click()
        self.t("text-size").fill("1.2")
        self.t("text-font").select_option("serif")
        self.t("spacing-relaxed").click()
        self.shot("look-and-text")
        self.t("text-reset").click()
        self.t("theme-dark").click()
        self.t("toc-files").click()
        self.t("pdf-md").check()
        self.t("pdf-md-via").select_option("mistral")
        self.shot("files")
        self.t("pdf-md").uncheck()
        self.t("toc-devices").click()
        expect(self.t("share-code")).to_have_value("demo-only-code")
        self.shot("other-devices")
        self.t("settings-close").click()
        self.page.set_viewport_size({"width": 390, "height": 800})
        expect(self.t("max-panels")).to_be_hidden()
        self.t("btn-canvas").click()
        self.t("fit").click()
        self.t("box-Choose a loaf").click()
        expect(self.t("details")).to_be_visible()
        phone_check = self.page.get_by_role("checkbox", name="Try it on a phone")
        phone_check.evaluate(
            "(element) => element.scrollIntoView({block: 'center', behavior: 'instant'})"
        )
        phone_check.click(trial=True)
        self.shot("phone-step")
        self.page.set_viewport_size(SCREEN)
        expect(self.t("max-panels")).to_be_visible()
        self.panel("chat")
        self.t("chat-back").click()

    def deliver(self) -> None:
        for step in range(12, 18):
            self.turn(step)
        expect(self.t("msg-ai").filter(has_text="Independent check")).to_be_visible()
        self.shot("independent-review")
        self.turn(18)
        self.t("fit").click()
        self.t("pdot-19").click()
        expect(self.t("pbar-tip")).to_contain_text("Ready to run")
        self.shot("ready-to-run")
        self.panel("extra1")
        expect(self.t("plan")).to_contain_text("Only staff can open the packing list")
        self.t("plan-simple").click()
        self.shot("short-plan")
        self.t("plan-simple").click()
        for paper in PAPERS:
            self.t(f"paper-{paper}").click()
            expect(self.t("paper")).to_be_visible()
            self.shot(f"paper-{paper}")
        self.t("paper-details").click()
        self.t("paper-edit").click()
        editor = self.t("paper-write")
        editor.fill(
            editor.input_value() + "\n\nTry a phone before the first pickup day."
        )
        self.t("paper-keep").click()
        self.shot("edited-page")
        self.t("paper-plan").click()
        self.t("plan").get_by_role("heading", name=TITLE).evaluate("""heading => {
            const range = document.createRange(); range.selectNodeContents(heading);
            const selection = window.getSelection(); selection.removeAllRanges();
            selection.addRange(range);
        }""")
        expect(self.t("plan-ask")).to_be_visible()
        self.shot("ask-about-plan")
        self.t("plan-ask").click()
        self.panel("extra1")
        self.t("plan-copy").click()
        expect(self.t("plan-copy")).to_have_text("Copied")
        with self.page.expect_download() as download:
            self.t("plan-save").click()
        download.value.save_as(self.output / "plan.md")
        self.shot("download-plan")
        for name, heading in (
            ("plan-stock", "Set the stock"),
            ("plan-last-loaf", "Save the reservation"),
            ("plan-staff", "Pack for pickup"),
        ):
            self.t("plan").get_by_role(
                "heading", name=re.compile(rf"^\d+\. {re.escape(heading)}$")
            ).evaluate(
                "(element) => element.scrollIntoView({block: 'start', behavior: 'instant'})"
            )
            self.shot(name)

    def run(self) -> None:
        scenes = (
            self.tour,
            self.idea,
            self.chart,
            self.checks,
            self.plans,
            self.deliver,
        )
        for index, scene in enumerate(scenes, 1):
            self.chapter = f"{index:02d}"
            self.cues.append(
                {
                    "chapter": self.chapter,
                    "scene": scene.__name__,
                    "seconds": round(monotonic() - self.start, 2),
                }
            )
            print(f"Chapter {self.chapter}: {scene.__name__}", flush=True)
            scene()


def film(
    browser: Browser, origin: str, output: Path, scratch: Path, args: argparse.Namespace
) -> None:
    options = (
        {"record_video_dir": scratch, "record_video_size": SCREEN}
        if args.record
        else {}
    )
    context = browser.new_context(
        viewport=SCREEN, color_scheme="dark", service_workers="block", **options
    )
    context.grant_permissions(["clipboard-read", "clipboard-write"], origin=origin)
    context.add_init_script("""
        document.addEventListener('DOMContentLoaded', () => {
            document.body.insertAdjacentHTML('beforeend', `
                <style>
                    .walkthrough-demo {
                        position: fixed; top: 15px; right: 54px; z-index: 10000;
                        padding: 5px 10px; border-radius: 6px;
                        background: #222; color: white; pointer-events: none;
                        font: 600 13px/1.3 system-ui, sans-serif;
                    }
                    @media (max-width: 699px) {
                        .walkthrough-demo {
                            top: auto; right: 12px; bottom: 71px;
                            font-size: 11px;
                        }
                    }
                </style>
                <aside class="walkthrough-demo" data-testid="demo-label">
                    Demo · Prepared replies
                </aside>
            `);
        });
    """)
    services = DemoServices(origin, scratch, hold_draw=not args.pickup)
    context.route("**/*", services.handle)
    page = context.new_page()
    page.set_default_timeout(12_000)
    expect.set_options(timeout=15_000)
    errors: list[str] = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    walkthrough = Walkthrough(page, output, args.record, services)
    video = page.video
    try:
        page.goto(origin, timeout=60_000)
        if args.pickup:
            print(
                f"Film chapter {args.pickup} in the browser. Press Enter to save.",
                flush=True,
            )
            while not select.select([sys.stdin], [], [], 0)[0]:
                page.wait_for_timeout(100)
            if not sys.stdin.readline():
                raise RuntimeError("The pickup needs an interactive terminal.")
        else:
            walkthrough.run()
        if errors:
            raise RuntimeError("Browser errors: " + "; ".join(errors))
    except (AssertionError, Error):
        with suppress(Error):
            page.screenshot(path=output / "failure.png", timeout=3000)
        raise
    finally:
        context.close()
    if video is not None:
        target = f"pickup-{args.pickup}.webm" if args.pickup else "walkthrough.webm"
        video.save_as(output / target)
    if not args.pickup:
        (output / "chapters.json").write_text(
            json.dumps(walkthrough.cues, indent=2) + "\n"
        )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output", required=True, type=Path, help="new output directory"
    )
    parser.add_argument("--port", type=int, default=4400, metavar="4400-4409")
    parser.add_argument(
        "--chrome", action="store_true", help="use installed Google Chrome"
    )
    parser.add_argument(
        "--record", action="store_true", help="capture video after approval"
    )
    parser.add_argument("--pickup", choices=[f"{i:02d}" for i in range(1, 7)])
    args = parser.parse_args()
    if args.port not in PORTS:
        parser.error("--port must be between 4400 and 4409")
    if args.pickup and not args.record:
        parser.error("--pickup needs --record")
    output = args.output.resolve()
    output.mkdir()
    with TemporaryDirectory(prefix=".video-", dir=output.parent) as tmp:
        scratch = Path(tmp)
        os.environ["TMPDIR"] = tmp
        with (
            serve(args.port, output, scratch) as origin,
            sync_playwright() as playwright,
        ):
            browser = playwright.chromium.launch(
                channel="chrome" if args.chrome else None,
                headless=not args.pickup,
                timeout=60_000,
                downloads_path=scratch,
                args=[
                    "--use-fake-device-for-media-stream",
                    "--use-fake-ui-for-media-stream",
                ],
            )
            try:
                film(browser, origin, output, scratch, args)
            finally:
                browser.close()
    print(f"{'Footage' if args.record else 'Stills and plan'} saved in {output}")


if __name__ == "__main__":
    main()
