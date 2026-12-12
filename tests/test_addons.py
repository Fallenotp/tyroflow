"""Check the planning add-ons in the built app with a fake chat and expert."""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright

from test_notebook_flip import start_helper

ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:4554"
EVIDENCE = ROOT.parent / "addons-evidence"
EVIDENCE.mkdir(exist_ok=True)

with TemporaryDirectory(dir=ROOT.parent, prefix="addons-browser-") as scratch:
    server = start_helper(Path(scratch), URL, 4554)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width": 1240, "height": 900})
            prompts, calls = [], []
            experts = []
            t = page.get_by_test_id

            def chat(route):
                request = route.request.post_data_json
                context = request.get("context", "")
                prompts.append(context)
                text = "Here is the next check."
                if "Offer to ask an expert" in context:
                    text = ('Could a card payments expert help?\nCHART: '
                            '[{"op":"field_expert","field":"card payments","why":"Check refunds"}]')
                route.fulfill(json={"ok": True, "text": text,
                                    "tokens": {"fresh": 1000, "out": 100}})

            def expert(route):
                calls.append(route.request.post_data_json["field"])
                route.fulfill(json={"ok": True, "fresh": True, "field": calls[-1], "items": []})

            page.route("**/api/chat", chat)
            page.route("**/api/experts", lambda route: route.fulfill(json={"ok": True, "experts": experts}))
            page.route("**/api/expert/poke", expert)

            def seed(name, label, step, *, legacy=False):
                events = [
                    dict(type="plan.new", id=name, name=name),
                    dict(type="planning.switch", id="no_kit", on=True),
                    dict(type="planning.gate", plan=name),
                    dict(type="planning.step", plan=name, step=step, **({} if legacy else {"pathVersion": 2})),
                    dict(type="chart.op", plan=name, op={"op": "add_box", "id": "a_step", "name": label}),
                    dict(type="box.edit", plan=name, box="a_step", fields={"proof": "A receipt appears."}),
                ]
                for event in events:
                    assert page.request.post(URL + "/api/log", data=event).ok
                page.goto(URL)
                notice = t("usage-notice").get_by_role("button", name="Got it")
                if notice.is_visible():
                    notice.click()
                expect(t("chat-input")).to_be_enabled()

            def send():
                t("chat-input").fill("What should we check here?")
                with page.expect_response(lambda res: res.url == URL + "/api/chat"):
                    t("chat-send").click()
                expect(t("msg-ai").last).to_be_visible()

            seed("payments", "Take card payments", 8)
            expect(t("pdot-8")).to_have_attribute("aria-current", "step")
            expect(t("cost-checkpoint")).to_contain_text("a small amount of AI work")
            send()
            expect(t("field-offer")).to_be_visible()
            assert "Existing proof lines:" in prompts[-1] and "A receipt appears." in prompts[-1]
            assert "App estimate for the steps drawn so far: " in prompts[-1]
            assert calls == []
            page.screenshot(path=EVIDENCE / "cost-and-expert.png")
            t("field-offer").get_by_role("button", name="Ask expert").click()
            expect(t("msg-ai").last).to_contain_text("looked at the plan")
            assert calls == ["card payments"]
            print("PASS step 8 shows the estimate and a payments expert runs only after Ask expert")

            seed("plain", "Organize a bookshelf", 8, legacy=True)
            expect(t("pdot-9")).to_have_attribute("aria-current", "step")
            expect(t("cost-checkpoint")).to_have_count(0)
            send()
            assert "Offer to ask an expert" not in prompts[-1] and "App estimate" not in prompts[-1]
            expect(t("field-offer")).to_have_count(0)
            assert len(calls) == 1
            print("PASS the old design step reopens at step 9 and a plain plan offers no expert")

            seed("declined", "Take card payments", 8)
            send()
            t("field-offer").get_by_role("button", name="Not now").click()
            expect(t("field-offer")).to_have_count(0)
            assert len(calls) == 1
            t("btn-extra1").click()
            expect(t("plan").get_by_role("heading", name="Building this")).to_be_visible()
            expect(t("plan")).to_contain_text("build-progress.md")
            page.screenshot(path=EVIDENCE / "build-brief.png")
            print("PASS Not now makes no expert call and the written plan opens with the build brief")

            experts.append({"field": "Online payments"})
            seed("covered", "Take card payments", 9)
            send()
            assert "Offer to ask an expert" not in prompts[-1]
            expect(t("field-offer")).to_have_count(0)
            assert len(calls) == 1
            print("PASS a saved payments expert suppresses the automatic offer")
    finally:
        server.terminate()
        server.wait(timeout=10)
