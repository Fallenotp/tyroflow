"""Drive the short-path choice through chat and the saved plan record."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright

from chat_fixture import wait_for_events

ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:4506"
SKIPPABLE = [6, 9, 11, 15, 16]


def run():
    with tempfile.TemporaryDirectory(dir=ROOT.parent, prefix="short-path-") as work:
        fixture = Path(work)
        fake = fixture / "claude"
        fake.write_text("""#!/usr/bin/env python3
import json, sys
if '--version' in sys.argv:
    print('Claude test')
    sys.exit()
prompt = ' '.join(sys.argv) + sys.stdin.read()
out = '{"short":true,"checks":[]}' if 'A beginner is planning this project' in prompt else 'Next.\\nCHART: [{"op":"plan_step","to":19},{"op":"plan_step","to":19}]'
print(json.dumps({"type":"result","result":out,"session_id":"test"}))
""")
        fake.chmod(0o755)
        record = fixture / "record.ndjson"
        pid = subprocess.Popen(
            ["node", "helper/server.mjs"], cwd=ROOT / "app",
            env=dict(os.environ, PORT="4506", HOST="127.0.0.1", CLAUDE_BIN=str(fake),
                     LOG_FILE=str(record), CHAT_CWD=work, CODEX_BIN="tyroflow-test-no-codex"),
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        try:
            for _ in range(80):
                try:
                    urllib.request.urlopen(URL, timeout=1).close()
                    break
                except OSError:
                    time.sleep(0.1)
            with sync_playwright() as p:
                browser = p.chromium.launch()
                for mode in ("pending", "keep-all", "skip-all", "mixed"):
                    # Start a separate plan on the step just before the first proposed omission.
                    plan = mode
                    events = [
                        {"type": "plan.new", "id": plan, "name": "Sample plan", "t": 1},
                        {"type": "planning.step", "plan": plan, "step": 5, "t": 2},
                        {"type": "planning.short", "plan": plan, "short": True, "t": 3},
                        {"type": "planning.switch", "id": "no_kit", "on": True, "t": 4},
                    ]
                    record.write_text("".join(json.dumps(e) + "\n" for e in events))
                    page = browser.new_page(viewport={"width": 1250, "height": 900})
                    page.add_init_script("localStorage.setItem('tyroflow.tour', '1')")
                    page.goto(URL, wait_until="commit", timeout=90000)
                    get = page.get_by_test_id
                    offer = get("short-path-offer")
                    expect(offer).to_be_visible(timeout=45000)
                    expect(offer).to_contain_text("Design check")
                    expect(get("pbar").locator("button")).to_have_count(19)
                    if mode == "pending":
                        if os.environ.get("CHECKER_SCREENSHOTS"):
                            page.screenshot(path=ROOT.parent / "checker-short-path.png")
                        get("chat-input").fill("Carry on")
                        get("chat-send").click()
                        wait_for_events(page, record, "chat.ops", 1)
                        expect(get("pdot-6")).to_have_attribute("aria-current", "step")
                        assert not any('"planning.short.answer"' in line for line in record.read_text().splitlines())
                        page.close()
                        print("PASS short path waits for consent even when the planner asks to jump")
                        continue
                    if mode == "mixed":
                        get("short-skip-9").check()
                        get("short-apply").click()
                        skipped = [9]
                    else:
                        get("short-" + mode).click()
                        skipped = SKIPPABLE if mode == "skip-all" else []
                    for n in SKIPPABLE:
                        expect(get(f"pdot-{n}")).to_have_count(0 if n in skipped else 1)
                    get("chat-input").fill("Carry on")
                    get("chat-send").click()
                    wait_for_events(page, record, "chat.ops", 1)
                    expect(get(f"pdot-{7 if 6 in skipped else 6}")).to_have_attribute("aria-current", "step")
                    saved = [json.loads(line) for line in record.read_text().splitlines()]
                    answer = next(e for e in saved if e["type"] == "planning.short.answer")
                    assert [n for n in SKIPPABLE if answer["choices"][str(n)] == "skip"] == skipped
                    page.reload(wait_until="commit", timeout=90000)
                    expect(get(f"pdot-{7 if 6 in skipped else 6}")).to_have_attribute("aria-current", "step")
                    expect(offer).to_have_count(0)
                    page.close()
                    print(f"PASS short path {mode}: recorded choices control the next step after reload")
                browser.close()
        finally:
            pid.terminate()
            pid.wait(timeout=10)
    print("4/4 passed")


if __name__ == "__main__":
    run()
