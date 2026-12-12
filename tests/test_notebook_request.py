"""An explicit chat request uses the plan's notebook, preset, and normal wait."""
import json
import os
import time
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

from test_notebook_flip import ROOT, start_helper

FAKE_AI = """#!/usr/bin/env python3
import json, sys
request = sys.stdin.read().strip().rsplit('\\n\\n', 1)[-1]
if request == 'Make me a report on cache invalidation.':
    reply = 'NOTEBOOK: {"concept":"cache invalidation","format":"report"}'
elif request == 'Make me a quiz on cache invalidation.':
    reply = 'NOTEBOOK: {"concept":"cache invalidation","format":"quiz"}'
elif request == 'Make me a podcast on cache invalidation.':
    reply = 'NOTEBOOK: {"concept":"cache invalidation","format":"podcast"}'
else:
    reply = 'That is a chat question.'
print(json.dumps({"type":"result", "result":reply}))
"""
FAKE_NOTEBOOK = """#!/usr/bin/env python3
import json, sys, time
from pathlib import Path
args = sys.argv[1:]
if args == ['--version']:
    print('fake 1.0')
    raise SystemExit
with Path(__file__).with_name('calls.ndjson').open('a') as log:
    log.write(json.dumps(args) + '\\n')
if args[:2] == ['generate', 'report']:
    time.sleep(2)
    print(json.dumps({'task_id':'report-123', 'status':'completed'}))
elif args[:2] == ['download', 'report']:
    Path(args[-1]).write_text('Cache invalidation keeps old information from sticking around.')
elif args[:2] == ['generate', 'audio'] and args[args.index('--format') + 1] == 'deep-dive':
    print(json.dumps({'task_id':'podcast-456', 'status':'completed'}))
elif args[:2] == ['download', 'audio'] and args[args.index('--artifact') + 1] == 'podcast-456':
    Path(args[-1]).write_bytes(b'fixture audio')
else:
    raise SystemExit(1)
"""


def send(page, message: str) -> None:
    box = page.get_by_test_id("chat-input")
    box.fill(message)
    box.press("Enter")


def main() -> None:
    port = os.environ.get("NOTEBOOK_EXPLAIN_TEST_PORT", "4491")
    url = f"http://127.0.0.1:{port}"
    with TemporaryDirectory(prefix="notebook-request-", dir=ROOT) as tmp:
        folder = Path(tmp)
        real = os.environ.get("TEST_NOTEBOOK_ID_FILE")
        ai = folder / "ai"
        ai.write_text(FAKE_AI)
        ai.chmod(0o700)
        config = folder / "local.json"
        notebook_id = Path(real).read_text().strip() if real else "swap-notes"
        config.write_text(json.dumps({"expertSource": "notebook",
                                     "notebooks": {"first": notebook_id}}))
        server = start_helper(
            folder, url, port, fake_notebook=FAKE_NOTEBOOK,
            notebook_bin=os.environ.get("TEST_NOTEBOOK_BIN"),
            claude_bin=os.environ.get("TEST_CHAT_BIN", str(ai)),
        )
        with sync_playwright() as p:
            browser = p.chromium.launch()
            try:
                page = browser.new_page(viewport={"width": 1400, "height": 870})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(url)
                t = page.get_by_test_id
                t("usage-notice").get_by_role("button", name="Got it").click()
                t("tour-yes").click()
                expect(page.locator(".driver-popover-description")).to_contain_text(
                    "Make me a quiz on"
                )
                page.keyboard.press("Escape")
                print("PASS the first-run tour teaches notebook requests")
                message = os.environ.get(
                    "TEST_NOTEBOOK_MESSAGE", "Make me a report on cache invalidation."
                )
                start = time.monotonic()
                send(page, message)
                expect(t("notebook-wait")).to_be_visible(timeout=90000)
                expect(t("stick-stage")).to_be_attached(timeout=5000)
                if output := os.environ.get("NOTEBOOK_PROOF"):
                    page.screenshot(path=Path(output) / "notebook-wait.png")
                result = t("notebook-result").last
                expect(result).to_be_visible(timeout=330000)
                assert len(result.inner_text().strip()) > 80
                seconds = time.monotonic() - start
                print(f"PASS report in chat with muse during wait, {seconds:.1f}s")
                if output:
                    page.screenshot(path=Path(output) / "notebook-result.png")
                expect(t("notebook-wait")).to_have_count(0)
                page.reload()
                expect(result).to_be_visible(timeout=20000)
                print("PASS the notebook result is still in the chat after reload")
                assert not errors, errors
                if real:
                    print("3/3 passed")
                    return
                calls = folder / "calls.ndjson"
                gen, download = map(json.loads, calls.read_text().splitlines())
                want = (
                    "Write a one-page explainer of cache invalidation for a complete "
                    "beginner planning Sample plan. Start with why it matters: "
                    "understanding cache invalidation helps you decide how to use it "
                    "in Sample plan. Use short sentences, one real-life comparison, "
                    "and define every technical word. End with three things they "
                    "should now be able to decide."
                )
                assert gen[gen.index("--") + 1:] == [want]
                assert gen[gen.index("-n") + 1] == "swap-notes"
                assert download[download.index("--artifact") + 1] == "report-123"
                print("PASS the helper sends the exact preset and retrieves its artifact")
                send(page, "What is a cache?")
                expect(t("msg-ai").last).to_contain_text("That is a chat question.")
                assert len(calls.read_text().splitlines()) == 2
                print("PASS ordinary chat makes no notebook call")
                config.write_text("{}")
                send(page, "Make me a quiz on cache invalidation.")
                expect(t("msg-problem").last).to_contain_text("No notebook is set up")
                assert len(calls.read_text().splitlines()) == 2
                print("PASS an unconfigured notebook makes no generation call")
                config.write_text(json.dumps({"expertSource": "notebook",
                                             "notebooks": {"first": notebook_id}}))
                send(page, "Make me a quiz on cache invalidation.")
                expect(t("msg-problem").last).to_contain_text("could not make")
                expect(t("chat-input")).to_be_enabled()
                print("PASS a generation failure returns control to the chat")
                send(page, "Make me a podcast on cache invalidation.")
                expect(result).to_contain_text("Notebook two-person podcast")
                player = result.locator("audio")
                expect(player).to_be_visible()
                audio = page.request.get(url + player.get_attribute("src"))
                assert audio.ok and audio.body() == b"fixture audio"
                assert not errors, errors
                print("PASS the podcast arrives in chat with an audio player")
            finally:
                browser.close()
                server.terminate()
                server.wait()
    print("8/8 passed")


if __name__ == "__main__":
    main()
