"""Panel controls, divider layout, and the AI showing and hiding panels."""

import os
from pathlib import Path
import subprocess
import time
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:4531"
PROOF = Path(os.environ.get("PANEL_BACKS_PROOF", ROOT.parent / "panelbacks-proof"))


def verify(page, output):
    page.add_init_script("localStorage.setItem('tyroflow.tour', 'skipped')")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(URL)
    test = page.get_by_test_id
    max_panels = test("max-panels")
    expect(max_panels).to_have_text("4")
    max_panels.click()
    expect(max_panels).to_have_text("1")
    expect(test("pane-chat")).to_be_visible()
    expect(test("pane-canvas")).to_be_hidden()
    expect(page.get_by_role("button", name="Flip to Flowchart")).to_be_visible()
    max_panels.click()
    expect(max_panels).to_have_text("2")
    expect(test("pane-canvas")).to_be_visible()
    max_panels.click()
    expect(max_panels).to_have_text("3")
    test("btn-scratch").click()
    expect(test("pane-scratch")).to_be_visible()
    expect(test("sep-1")).to_be_visible()
    page.reload()
    expect(max_panels).to_have_text("3")
    expect(test("pane-scratch")).to_be_visible()
    print("ok   the panel limit cycles, saves, and preserves the open panels")

    test("pane-x-scratch").click()
    expect(test("pane-scratch")).to_have_count(0)
    expect(test("pane-canvas")).to_be_visible()
    test("chat-input").fill("hello")
    test("chat-send").click()
    expect(test("pane-chat")).to_contain_text("Sure. What should it do first?", timeout=30000)
    expect(test("chat-input")).to_be_enabled()
    args = (output / "args.txt").read_text()
    assert "Panels on screen now, left to right: Chat, Flowchart." in args
    assert "At most 3 show at once." in args
    assert '"op":"panel"' in args
    print("ok   the AI gets the visible faces and current front limit")

    test("chat-input").fill("open the scratch pad and close chat")
    test("chat-send").click()
    expect(test("pane-scratch")).to_be_visible(timeout=30000)
    expect(test("pane-chat")).to_have_count(0)
    expect(test("talk-type")).to_be_visible()
    test("talk-type").click()
    expect(test("pane-chat")).to_contain_text("open the scratch pad and close chat")
    print("ok   AI panel commands work and the whole chat returns")

    test("chat-input").fill("drop the middle panel")
    test("chat-send").click()
    expect(test("pane-canvas")).to_have_count(0, timeout=30000)
    test("pane-x-scratch").click()
    expect(test("pane-x-chat")).to_have_count(0)
    expect(test("pane-chat")).to_be_visible()
    assert not errors, errors
    print("ok   commands and corner buttons preserve the last panel")


if __name__ == "__main__":
    PROOF.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=PROOF) as output, (
        PROOF / "panels-helper.log"
    ).open("w") as log:
        data = Path(output)
        env = dict(
            os.environ, PORT="4531", LOG_FILE=str(data / "record.ndjson"),
            FAKE_CLAUDE_ARGS_FILE=str(data / "args.txt"), SEED_SWITCHES="no_kit",
            CLAUDE_BIN=str(ROOT / "tests/fake_claude.sh"),
        )
        with subprocess.Popen(
            ["node", str(ROOT / "app/helper/server.mjs")],
            env=env, stdout=log, stderr=subprocess.STDOUT,
        ) as helper, sync_playwright() as playwright:
            try:
                deadline = time.monotonic() + 30
                while True:
                    try:
                        with urlopen(URL, timeout=0.5):
                            break
                    except OSError:
                        if helper.poll() is not None or time.monotonic() >= deadline:
                            raise
                        time.sleep(0.15)
                browser = playwright.chromium.launch(
                    executable_path=os.environ.get("PANEL_BACKS_CHROMIUM"),
                    timeout=30000,
                )
                page = browser.new_page(
                    viewport={"width": 1500, "height": 900}, reduced_motion="reduce",
                )
                verify(page, data)
                browser.close()
            finally:
                helper.terminate()
    print("4/4 passed")
