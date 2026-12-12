"""Exercise motion preferences and reading in the production web app."""
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.request import urlopen
import time

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PORT = 4522
URL = f"http://127.0.0.1:{PORT}"
APP = Path(os.environ.get("TYROFLOW_MOTION_APP", ROOT / "app"))


def wait_for_helper():
    for _ in range(100):
        try:
            with urlopen(f"{URL}/api/health", timeout=1) as response:
                assert json.load(response)["ok"]
                return
        except OSError:
            time.sleep(0.1)
    raise AssertionError("Test helper did not start")


def open_page(browser, *, reduced="no-preference", playful=True):
    page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion=reduced)
    page.add_init_script(f"""
        localStorage.setItem('tyroflow.tour', 'skipped');
        localStorage.setItem('tyroflow.playful', {json.dumps("1" if playful else "0")});
    """)
    page.goto(URL)
    page.get_by_test_id("box-Your idea").wait_for()
    page.wait_for_timeout(1850)
    return page


def still_motion(browser, *, reduced="no-preference", playful=True):
    page = open_page(browser, reduced=reduced, playful=playful)
    page.get_by_test_id("add-box").click()
    step = page.get_by_test_id("box-New idea").last
    step.wait_for()
    assert step.evaluate("el => !el.closest('.box-holder').getAnimations({subtree: true}).length"), (
        "a step animates with motion disabled"
    )
    page.get_by_test_id("btn-scratch").click()
    panel = page.get_by_test_id("pane-scratch")
    assert panel.evaluate("el => !el.getAnimations({subtree: true}).length"), (
        "a panel animates with motion disabled"
    )
    page.close()


def reading(browser):
    page = open_page(browser)
    page.get_by_test_id("chat-input").fill("Read above while a reply arrives")
    page.get_by_test_id("chat-send").click()
    body = page.locator(".chat-body")
    body.evaluate("el => el.scrollTop = 120")
    page.wait_for_function("() => document.querySelector('.chat-body').scrollTop === 120")
    page.wait_for_function('''() => document.querySelector('[data-testid="streaming"]')?.textContent
        === 'Here is the first sentence.' ''')
    assert body.evaluate("el => el.scrollTop") == 120, "the first streamed words moved the reading position"
    assert body.evaluate("el => !el.getAnimations({subtree: true}).length"), "motion played while reading"
    page.get_by_text("Here is the first sentence. Here is the rest of the reply.", exact=True).wait_for()
    assert body.evaluate("el => el.scrollTop") == 120, "finishing the reply moved the reading position"
    assert body.evaluate("el => !el.getAnimations({subtree: true}).length"), "finishing replayed the reply"
    page.close()


def run():
    with TemporaryDirectory(prefix="motion-test-", dir=ROOT) as tmp:
        folder = Path(tmp)
        record = folder / "record.ndjson"
        messages = [
            dict(type="chat.msg", plan="first", t=index, k=f"read-{index}", who="ai",
                 about="plan", text=f"Paragraph {index}. " + "Read this line carefully. " * 15)
            for index in range(24)
        ]
        record.write_text("\n".join(map(json.dumps, messages)) + "\n")
        fake = folder / "fake"
        fake.write_text(f"#!{sys.executable}\n" + '''
import json
import sys
import time

sys.stdin.read()
time.sleep(1.4)
print(json.dumps({"type": "stream_event", "event": {"delta": {
    "type": "text_delta", "text": "Here is the first sentence."}}}), flush=True)
time.sleep(1)
print(json.dumps({"type": "result", "result":
    "Here is the first sentence. Here is the rest of the reply."}), flush=True)
''')
        fake.chmod(0o700)
        env = dict(os.environ, PORT=str(PORT), HOST="127.0.0.1", PUBLIC_URL="",
                   CLAUDE_BIN=str(fake), LOG_FILE=str(record),
                   CHAT_CWD=tmp, TMPDIR=tmp, SEED_SWITCHES="no_kit",
                   UPDATE_URL=f"{URL}/unused")
        with (folder / "helper.log").open("w") as output:
            server = subprocess.Popen(["node", "helper/server.mjs"], cwd=APP, env=env,
                                      stdout=output, stderr=subprocess.STDOUT)
            try:
                wait_for_helper()
                with sync_playwright() as playwright:
                    executable = os.environ.get("TYROFLOW_TEST_CHROMIUM")
                    browser = playwright.chromium.launch(executable_path=executable)
                    failures = []
                    for label, check in [
                        ("system reduced motion shows the step and panel immediately",
                         lambda: still_motion(browser, reduced="reduce")),
                        ("Playful motion off shows the step and panel immediately",
                         lambda: still_motion(browser, playful=False)),
                        ("streamed and finished replies leave the old text still", lambda: reading(browser)),
                    ]:
                        try:
                            check()
                            print(f"PASS {label}", flush=True)
                        except AssertionError as error:
                            print(f"FAIL {label}: {error}", flush=True)
                            failures.append(label)
                    browser.close()
                    print(f"{3 - len(failures)}/3 passed", flush=True)
                    assert not failures, failures
            finally:
                server.terminate()
                server.wait(timeout=5)


if __name__ == "__main__":
    run()
