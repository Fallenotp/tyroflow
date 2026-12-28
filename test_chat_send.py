# A first message sent late on the planning path reaches the AI. The helper is played by the browser test itself, so no AI runs.
# Run: /opt/homebrew/bin/python3.11 test_chat_send.py     (fresh_app.py builds and serves the page)
import json, sys
from playwright.sync_api import sync_playwright
from fresh_app import serve

def main():
    srv, url = serve(); sent, errs = [], []
    log = json.dumps({"type": "planning.step", "plan": "first", "step": 10, "t": 1, "k": "k1"}) + "\n"
    def helper(route):
        path, post = route.request.url.split("/api/")[1].split("?")[0], route.request.method == "POST"
        if path == "log" and not post: return route.fulfill(body=log)
        if path == "chat": sent.append(route.request.post_data_json)
        answer = {"log/count": {"count": 1}, "template-pick": {"pick": None}, "chat": {"ok": True, "text": "Heard."}}
        return route.fulfill(json=answer.get(path, {"ok": True}))
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(channel="chrome"); pg = b.new_page(viewport={"width": 1400, "height": 850})
            pg.on("pageerror", lambda e: errs.append(str(e))); pg.route("**/api/**", helper)
            pg.goto(url); box = pg.get_by_test_id("chat-input"); box.wait_for(); pg.wait_for_timeout(1500)
            box.fill("Please start with the garden"); box.press("Enter"); pg.wait_for_timeout(1500)
            b.close()
    finally:
        srv.shutdown()
    good = any("Please start with the garden" in (s or {}).get("message", "") for s in sent) and not errs
    print(("PASS " if good else "FAIL ") + "the first message at step 10 reaches the AI" + ("" if good else f"  [sent {len(sent)}, errors {errs[:2]}]"))
    print(f"{int(good)}/1 passed")
    sys.exit(0 if good else 1)

if __name__ == "__main__":
    main()
