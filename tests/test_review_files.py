"""Download, bring back, and decide on a review using the existing chat controls."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from chat_fixture import wait_for_events
from test_checker import helper, ROOT

START = "TYROFLOW REVIEW 1"
END = "END TYROFLOW REVIEW"


def reply(*findings):
    return "\n".join([START, *[json.dumps(f) for f in findings], END])


def run():
    with helper(False, port=int(os.environ.get("TYROFLOW_TEST_PORT", "4500"))) as (base, work):
        record = work / "record.ndjson"
        slow_review = work / "slow-review"
        slow_review.touch()
        events = [
            {"type": "planning.gate", "t": 1, "plan": "first"},
            {"type": "planning.short.offer", "t": 2, "plan": "first"},
            {"type": "planning.short.answer", "t": 3, "plan": "first", "choices": {"11": "keep"}},
            {"type": "planning.step", "t": 4, "plan": "first", "step": 11},
            {"type": "paper.set", "t": 5, "plan": "first", "name": "rules",
             "text": "CHECKER CONTEXT: Use the shop's scale.\n" + "Practice instruction. " * 2600},
        ]
        record.write_text("".join(json.dumps(e) + "\n" for e in events))
        with sync_playwright() as p:
            browser = p.chromium.launch()
            desk = browser.new_page(viewport={"width": 1280, "height": 900}, accept_downloads=True)
            desk.add_init_script("localStorage.setItem('tyroflow.tour', '1')")
            chat_calls = []
            desk.on("request", lambda r: chat_calls.append(r.url) if r.url.endswith("/api/chat") else None)
            desk.goto(base, wait_until="commit", timeout=90000)
            warning = desk.get_by_test_id("same-ai-warning")
            expect(warning).to_contain_text("A different AI gives a stronger second opinion", timeout=60000)
            expect(desk.get_by_test_id("expert-note")).to_contain_text("Checking the plan")
            slow_review.unlink()
            warning.get_by_role("button", name="Alternate option").click()
            option = desk.get_by_test_id("alternate-review")
            expect(option).to_contain_text('“read it”')
            expect(option).to_contain_text("This plan is large")
            if os.environ.get("CHECKER_SCREENSHOTS"):
                desk.screenshot(path=ROOT.parent / "checker-alternate-desktop.png")
            def download(control):
                with desk.expect_download() as info:
                    option.get_by_role("button", name=control).click()
                file = info.value
                assert file.suggested_filename.endswith(".txt"), file.suggested_filename
                return Path(file.path()).read_text()
            full = download("Download full review file")
            assert full == download("Download full review file")
            assert "CHECKER CONTEXT" in full and all("Lens: " + x in full for x in (
                "Beginner", "Builder", "Skeptic", "Premortem", "Completeness",
            ))
            assert "downloadable" in full and "copy and paste" in full
            short = download("Download steps only")
            assert "CHECKER CONTEXT" not in short and len(short) < len(full)
            print("PASS full and steps-only downloads are deterministic and give the review instructions")
            option.get_by_role("button", name="Back").click()
            with desk.expect_file_chooser() as chooser:
                desk.get_by_test_id("chat-attach").click()
            chooser.value.set_files({"name": "review-reply.txt", "mimeType": "text/plain", "buffer": reply(
                {"kind":"add", "step":"", "text":"Keep the recipe in the binder."},
                {"kind":"flag", "step":"", "text":"Check the order count."},
            ).encode()})
            box = desk.get_by_test_id("review-findings")
            add = box.get_by_role("listitem").filter(has_text="Keep the recipe in the binder.")
            flag = box.get_by_role("listitem").filter(has_text="Check the order count.")
            expect(add).to_be_visible()
            expect(flag).to_be_visible()
            add.get_by_role("button", name="Accept").click()
            expect(add).to_contain_text("Accepted")
            flag.get_by_role("button", name="Ignore").click()
            expect(flag).to_have_count(0)
            with desk.expect_download() as saved_plan:
                desk.get_by_test_id("plan-save").click()
            written = Path(saved_plan.value.path()).read_text()
            assert "Accepted review additions" in written and "Keep the recipe in the binder." in written
            assert "Check the order count." not in written
            if os.environ.get("CHECKER_SCREENSHOTS"):
                desk.screenshot(path=ROOT.parent / "checker-findings.png")
            assert not chat_calls, chat_calls
            print("PASS the desktop plus imports a reply locally and accepts or ignores each finding")

            wait_for_events(desk, record, "planning.review", 1)
            wait_for_events(desk, record, "planning.finding.choice", 2)
            stored = [json.loads(line) for line in record.read_text().splitlines()]
            decisions = [e for e in stored if e["type"] == "planning.finding.choice"]
            # The helper can receive the smaller choice writes before the findings write.
            record.write_text("".join(json.dumps(e) + "\n" for e in
                                      decisions + [e for e in stored if e["type"] != "planning.finding.choice"]))
            mobile = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            mobile.add_init_script("localStorage.setItem('tyroflow.tour', '1')")
            mobile.on("request", lambda r: chat_calls.append(r.url) if r.url.endswith("/api/chat") else None)
            mobile.goto(base, wait_until="commit", timeout=90000)
            if not mobile.get_by_test_id("pane-chat").is_visible():
                mobile.get_by_test_id("btn-chat").tap(timeout=60000)
            mobile.get_by_test_id("same-ai-warning").get_by_role("button", name="Alternate option").tap()
            expect(mobile.get_by_test_id("alternate-review")).to_be_visible()
            if os.environ.get("CHECKER_SCREENSHOTS"):
                mobile.screenshot(path=ROOT.parent / "checker-alternate-phone.png")
            mobile.get_by_test_id("alternate-review").get_by_role("button", name="Back").tap()
            messy = "Some words from the chat. " * 1000 + "\n```text\n" + "\n".join([
                START, "a broken line", '{"kind":"delete","step":"sample","text":"Delete the step."}',
                '{"kind":"flag","step":"","text":"Check that the scale works."}', END, "```", "More words",
            ])
            with mobile.expect_file_chooser() as chooser:
                mobile.get_by_test_id("chat-attach").tap()
            chooser.value.set_files({"name": "messy.md", "mimeType": "text/markdown", "buffer": messy.encode()})
            findings = mobile.get_by_test_id("review-findings")
            expect(findings).to_contain_text("Check that the scale works.")
            expect(findings).not_to_contain_text("Delete the step.")
            mobile.get_by_test_id("btn-chat").tap()
            mobile.get_by_test_id("chat-input").evaluate(
                """(el, reply) => {
                    const data = new DataTransfer();
                    data.setData('text/plain', reply);
                    el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
                }""",
                reply({"kind":"add", "step":"", "text":"Write the weight on the order."}),
            )
            expect(findings).to_contain_text("Write the weight on the order.")
            expect(findings).to_contain_text("Accepted")
            expect(findings).not_to_contain_text("Check the order count.")
            assert not chat_calls, chat_calls
            saved = [json.loads(line) for line in record.read_text().splitlines()]
            assert not any(e.get("type") == "chart.op" for e in saved)
            print("PASS phone upload past 20,000 characters and paste keep valid findings and saved choices without changing chart steps")
    print("3/3 passed")


if __name__ == "__main__":
    run()
