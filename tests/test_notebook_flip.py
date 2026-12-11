"""The notebook face uses the current plan's notebook and leaves the main chat intact."""
import json
import os
import subprocess
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import URLError
from urllib.request import urlopen

from playwright.sync_api import TimeoutError as PlaywrightTimeout, expect, sync_playwright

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
if [ "$1" = --version ]; then echo 'fake 1.0'; exit 0; fi
if [ "$1 $2 $3 $4 $5" != 'ask -n swap-notes --json --' ]; then exit 1; fi
case "$6" in
  'How are books matched?')
    echo '{"answer":"Match people by neighborhood. [2]","references":[{"citation_number":2,"cited_text":"The research notes list neighborhood matching."}]}' ;;
  *) exit 1 ;;
esac
"""


def start_helper(folder, url, port):
    notebook = folder / "notebook"
    notebook.write_text(FAKE_NOTEBOOK)
    notebook.chmod(0o700)
    env = dict(os.environ, HOST="127.0.0.1", PORT=port,
               CLAUDE_BIN=str(ROOT / "tests/fake_claude.sh"), NOTEBOOK_BIN=str(notebook),
               LOG_FILE=str(folder / "record.ndjson"), CHAT_CWD=str(folder),
               MEMORY_DIR=str(folder / "memory"), VOICE_HOME=str(folder),
               FAKE_CLAUDE_ARGS_FILE=str(folder / "chat-args.txt"),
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


def exercise(context, url, folder, record):
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script(FAKE_MIC)
    phone = page.viewport_size["width"] < 600
    initial_settings = []

    def hold_initial_settings(route):
        if initial_settings:
            route.continue_()
        else:
            initial_settings.append(route)

    if not phone:
        page.route(url + "/api/experts", hold_initial_settings)
    page.goto(url)
    t = page.get_by_test_id
    t("usage-notice").get_by_role("button", name="Got it").click()
    if phone:
        t("btn-chat").click()
    expect(t("chat-input")).to_be_enabled()
    flip = t("notebook-flip")
    expect(flip).to_have_count(0)
    print("PASS no flip without a notebook")

    t("chat-set-btn").click()
    t("toc-outside").click()
    t("set-expert-source").select_option("notebook")
    t("set-notebook").fill("swap-notes")
    t("set-notebook").blur()
    t("settings-close").click()
    expect(flip).to_be_visible()
    if not phone:
        request, = initial_settings
        with page.expect_response(lambda response: response.headers.get("x-test-settings") == "initial") as stale:
            request.fulfill(headers={"x-test-settings": "initial"}, json={
                "ok": True, "source": "file", "notebooks": {}, "notebookTool": True,
            })
        stale.value.finished()
        try:
            flip.wait_for(state="hidden", timeout=2000)
        except PlaywrightTimeout:
            pass
        else:
            raise AssertionError("An out-of-order settings read hid a newly configured notebook.")
        print("PASS a delayed settings read leaves the saved notebook available")
    plan, = json.loads((folder / "local.json").read_text())["notebooks"]
    t("chat-input").fill("The main chat draft stays here")
    if record:
        page.wait_for_timeout(450)
    flip.click()
    expect(page.get_by_role("heading", name="Notebook", exact=True)).to_be_visible()
    question = t("notebook-question")
    question.fill("How are books matched?")
    question.press("Enter")
    expect(t("notebook-answer")).to_have_text("Match people by neighborhood. [2]")
    expect(t("notebook-sources")).to_contain_text("[2] The research notes list neighborhood matching.")
    print("PASS the notebook answers with the configured plan's sources")
    if record:
        page.wait_for_timeout(1800)
    flip.click()
    expect(t("chat-input")).to_have_value("The main chat draft stays here")
    if record:
        page.wait_for_timeout(850)
    flip.click()
    expect(t("notebook-answer")).to_have_text("Match people by neighborhood. [2]")
    question.fill("What about tomorrow?")
    question.press("Enter")
    expect(t("notebook-error")).to_contain_text("The notebook did not answer")
    expect(question).to_have_value("What about tomorrow?")
    print("PASS both sides keep their contents and errors keep the question")

    page.evaluate("window.words = 'Flip back.'")
    t("notebook-mic").click()
    expect(flip).to_have_accessible_name("Flip to the notebook")
    page.evaluate("window.words = 'flip to the notebook'")
    t("chat-mic").click()
    expect(flip).to_have_accessible_name("Flip back to chat")
    expect(t("chat-input")).to_have_value("The main chat draft stays here")
    assert not (folder / "chat-args.txt").exists()
    flip.click()
    print("PASS both spoken flip commands stay out of the main AI")

    if phone:
        t("btn-canvas").click()
        page.evaluate("window.words = 'flip to the notebook'")
        t("talk-btn").click()
        expect(flip).to_be_visible()
        expect(flip).to_have_accessible_name("Flip back to chat")
        flip.click()

    for step in (5, 7, 8):
        response = page.request.post(url + "/api/log", data={"type": "planning.step", "plan": plan, "step": step})
        assert response.ok
        expect(flip).to_have_accessible_name("Flip back to chat", timeout=12000)
        flip.click()
        expect(flip).to_have_accessible_name("Flip to the notebook")
    bad = page.request.post(url + "/api/notebook", data={"plan": plan, "question": "x" * 501})
    assert bad.status == 400
    missing = page.request.post(url + "/api/notebook", data={"plan": "another-plan", "question": "Which sources?"})
    assert not missing.json()["ok"]
    print("PASS research, fit and expert stages flip once; the helper limits length and uses the plan")
    assert not errors, errors
    video = page.video
    context.close()
    return video


def main():
    port = os.environ.get("NOTEBOOK_TEST_PORT", "4490")
    url = f"http://127.0.0.1:{port}"
    output = os.environ.get("NOTEBOOK_PROOF")
    sizes = [("desktop", 1280, 840), ("phone", 390, 844)]
    with sync_playwright() as p:
        cdp = os.environ.get("CHROMIUM_CDP")
        browser = p.chromium.connect_over_cdp(cdp) if cdp else p.chromium.launch(channel=os.environ.get("STICK_BROWSER"))
        for name, width, height in sizes:
            with TemporaryDirectory(prefix="notebook-test-", dir=ROOT) as tmp:
                folder = Path(tmp)
                server = start_helper(folder, url, port)
                size = {"width": width, "height": height}
                try:
                    context = browser.new_context(viewport=size, reduced_motion="no-preference",
                        is_mobile=name == "phone", has_touch=name == "phone",
                        **({"record_video_dir": str(folder), "record_video_size": size} if output else {}))
                    video = exercise(context, url, folder, output)
                    if video:
                        video.save_as(Path(output) / f"notebook-{name}.webm")
                finally:
                    server.terminate()
                    server.wait(timeout=10)
        browser.close()
    total = 5 * len(sizes) + 1
    print(f"{total}/{total} passed")


if __name__ == "__main__":
    main()
