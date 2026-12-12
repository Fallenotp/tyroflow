"""The retired notebook flip stays gone on desktop and phone."""
import json
import os
import subprocess
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import URLError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FAKE_MIC = """
window.SpeechRecognition = function () {
    this.start = () => {
        this.onstart?.();
        setTimeout(() => {
            this.onresult?.({results: [Object.assign([{transcript: window.words}], {isFinal: true})]});
            this.onend?.();
        }, 50);
    };
    this.stop = () => this.onend?.();
};
"""
FAKE_NOTEBOOK = """#!/bin/sh
[ "$1" = --version ] && echo 'fake 1.0'
"""


def start_helper(folder, url, port, *, fake_notebook=FAKE_NOTEBOOK,
                 notebook_bin=None, claude_bin=None):
    notebook = folder / "notebook"
    notebook.write_text(fake_notebook)
    notebook.chmod(0o700)
    env = dict(os.environ, HOST="127.0.0.1", PORT=port,
               CLAUDE_BIN=claude_bin or str(ROOT / "tests/fake_claude.sh"),
               NOTEBOOK_BIN=notebook_bin or str(notebook),
               LOG_FILE=str(folder / "record.ndjson"), CHAT_CWD=str(folder),
               MEMORY_DIR=str(folder / "memory"), VOICE_HOME=str(folder),
               UPDATE_URL="data:application/json,{}")
    server = subprocess.Popen(["node", "app/helper/server.mjs"], cwd=ROOT, env=env,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            if server.poll() is not None:
                break
            try:
                with urlopen(url + "/api/health", timeout=0.5):
                    return server
            except (URLError, TimeoutError):
                time.sleep(0.1)
        raise RuntimeError("The notebook test helper did not start.")
    except BaseException:
        server.terminate()
        server.wait()
        raise


def exercise(context, url: str, folder: Path, phone: bool) -> None:
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script(FAKE_MIC)
    page.goto(url)
    t = page.get_by_test_id
    t("usage-notice").get_by_role("button", name="Got it").click()
    if phone:
        t("btn-chat").click()
    expect(t("chat-input")).to_be_enabled()

    t("chat-set-btn").click()
    t("toc-outside").click()
    t("set-notebook").fill("swap-notes")
    with page.expect_response(lambda r: r.url.endswith("/api/notebook/config")):
        t("set-notebook").blur()
    plan, = json.loads((folder / "local.json").read_text())["notebooks"]
    expect(t("chat-settings")).not_to_contain_text("Flip to the notebook")
    t("settings-close").click()
    expect(t("notebook-flip")).to_have_count(0)
    expect(t("notebook-question")).to_have_count(0)
    print("PASS a configured notebook adds no flip button, panel, or flip setting")

    for words in ("Flip to the notebook", "Flip back"):
        t("chat-input").fill("")
        page.evaluate("(words) => { window.words = words; }", words)
        t("chat-mic").click()
        expect(t("chat-input")).to_have_value(words)
    print("PASS the old voice commands are ordinary dictation")

    for step in (5, 7, 8):
        event = {"type": "planning.step", "plan": plan, "step": step}
        assert page.request.post(url + "/api/log", data=event).ok
        page.wait_for_timeout(700)
        expect(t("chat-input")).to_be_visible()
        expect(t("chat-input")).to_have_value("Flip back")
        expect(t("notebook-flip")).to_have_count(0)
    print("PASS planning stages leave the draft and chat in place")
    old = page.request.post(
        url + "/api/notebook", data={"plan": plan, "question": "Which sources?"}
    )
    assert "application/json" not in old.headers["content-type"]
    assert not errors, errors
    print("PASS the old question route is gone and the page has no errors")
    if output := os.environ.get("NOTEBOOK_PROOF"):
        device = "phone" if phone else "desktop"
        page.screenshot(path=Path(output) / f"chat-no-flip-{device}.png")


def main() -> None:
    port = os.environ.get("NOTEBOOK_TEST_PORT", "4490")
    url = f"http://127.0.0.1:{port}"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for phone in (False, True):
            with TemporaryDirectory(prefix="notebook-test-", dir=ROOT) as tmp:
                folder = Path(tmp)
                server = start_helper(folder, url, port)
                context = browser.new_context(
                    viewport={"width": 390, "height": 844} if phone
                    else {"width": 1400, "height": 850},
                    is_mobile=phone, has_touch=phone,
                )
                try:
                    exercise(context, url, folder, phone)
                finally:
                    context.close()
                    server.terminate()
                    server.wait()
        browser.close()
    print("8/8 passed")


if __name__ == "__main__":
    main()
