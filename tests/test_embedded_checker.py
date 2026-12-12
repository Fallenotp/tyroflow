"""Drive the checker from chat with an injected Claude host."""
import json

from playwright.sync_api import expect, sync_playwright

from chat_fixture import wait_for_events
from test_checker import calls, helper

WRITING_MARKER = "WRITING-CHAT-ONLY"
HOST = """
window.hostPrompts = [];
window.claude = {
  use: async (name) => name === 'sample' ? async (prompt) => {
    window.hostPrompts.push(prompt);
    return {
      text: 'PAPER rules:\\nRecord the order weight.\\nEND PAPER\\n'
        + 'Moving on.\\nCHART: [{"op":"plan_step","to":11}]',
      modelApplied: 'claude-test',
    };
  } : null,
};
localStorage.setItem('tyroflow.tour', '1');
localStorage.setItem('tyroflow.outsideModel', 'tool:codex');
"""


def run() -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for mode in ("different", "same", "no helper"):
            with helper(mode == "different") as (base, work):
                record = work / "record.ndjson"
                events = [
                    {"type": "planning.gate", "t": 1, "plan": "first"},
                    {"type": "planning.step", "t": 2, "plan": "first", "step": 10},
                    {"type": "planning.switch", "t": 3, "id": "no_kit", "on": True},
                ]
                record.write_text("".join(json.dumps(e) + "\n" for e in events))
                page = browser.new_page(viewport={"width": 1280, "height": 900})
                page.add_init_script(HOST)
                review_posts = []
                page.on(
                    "request",
                    lambda request: review_posts.append(request.url)
                    if request.url.endswith("/api/review") else None,
                )
                if mode == "no helper":
                    page.route("**/api/health", lambda route: route.fulfill(
                        status=404, body="No Tyroflow helper here"
                    ))
                page.goto(base, wait_until="commit", timeout=90000)
                expect(page.get_by_test_id("pdot-10")).to_have_attribute(
                    "aria-current", "step"
                )
                page.get_by_test_id("chat-input").fill(WRITING_MARKER, timeout=15000)
                page.get_by_test_id("chat-send").click()
                host_prompts = page.wait_for_function(
                    "window.hostPrompts.length && window.hostPrompts"
                ).json_value()
                assert WRITING_MARKER in host_prompts[0]
                wait_for_events(page, record, "planning.review", 1)
                saved = [
                    json.loads(line) for line in record.read_text().splitlines()
                ]
                assert any(
                    e["type"] == "planning.writer"
                    and e["writer"] == {"kind": "claude", "model": "claude-test"}
                    for e in saved
                ), saved
                result = next(e for e in saved if e["type"] == "planning.review")
                warning = page.get_by_test_id("same-ai-warning")
                if mode == "different":
                    assert result["yes"] and result["by"] == "Codex", result
                    invocations = calls(work)
                    assert [entry["ai"] for entry in invocations] == ["codex"]
                    assert "Lens:" not in invocations[0]["prompt"]
                    expect(warning).to_have_count(0)
                    print("PASS embedded Claude sends the review to a different AI")
                elif mode == "same":
                    assert result["yes"] and result["same"], result
                    expect(warning).to_contain_text("A different AI gives a stronger")
                    invocations = calls(work)
                    assert len({e["process"] for e in invocations}) == 5
                    for entry in invocations:
                        args = entry["args"]
                        assert entry["ai"] == "claude"
                        assert "--no-session-persistence" in args
                        assert not {"--resume", "--continue"}.intersection(args)
                        assert args[args.index("--model") + 1] == "claude-test"
                        assert WRITING_MARKER not in entry["prompt"]
                    print("PASS embedded fallback uses five fresh sessions without the writing chat")
                else:
                    assert not result["yes"], result
                    assert not review_posts
                    assert not (work / "calls").exists()
                    expect(warning).to_contain_text("could not finish")
                    warning.get_by_role("button", name="Alternate option").click()
                    expect(page.get_by_test_id("alternate-review")).to_be_visible()
                    print("PASS embedded mode without the helper offers the review file")
                assert page.evaluate("window.hostPrompts.length") == 1
                page.close()
        browser.close()
    print("3/3 passed")


if __name__ == "__main__":
    run()
