import subprocess, time, os, json, shutil
from playwright.sync_api import sync_playwright
D="/tmp/hmh-more"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4360", LOG_FILE=D+"/record.ndjson")
srv = subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
mdl = subprocess.Popen(["python3","tests/fake_model.py","4361"]); time.sleep(1.5); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={"width":1400,"height":850}, color_scheme="dark"); cx.grant_permissions(["clipboard-read","clipboard-write"]); pg=cx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.goto("http://127.0.0.1:4360/"); pg.wait_for_timeout(3000); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    # rename a box
    T("edit-Steps").click(); pg.wait_for_timeout(300); T("edit-name").fill("Break it down"); T("edit-name").press("Enter"); pg.wait_for_timeout(500)
    ok("a box's name can be changed", T("box-Break it down").count()==1 and T("box-Steps").count()==0)
    T("edit-about").fill("Cut the idea into small pieces."); T("edit-short").click(); pg.wait_for_timeout(400)
    # connect by tapping
    T("connect-to").select_option(label="Your idea"); pg.wait_for_timeout(700)
    ok("two boxes can be joined by choosing from a list (no dragging)", T("line-steps_to_idea").count()==1)
    T("drop-close").click()
    T("undo").click(); pg.wait_for_timeout(900); ok("undo takes that line off", T("line-steps_to_idea").count()==0)
    ok("redo is offered after an undo", T("redo").is_enabled()); T("redo").click(); pg.wait_for_timeout(900)
    ok("redo puts it back", T("line-steps_to_idea").count()==1 and T("redo").is_disabled())
    T("btn-chat").click(); T("btn-extra1").click(); pg.wait_for_timeout(1000)
    txt=T("plan").inner_text(); ok("the written plan uses the new name and words", "3. Break it down" in txt and "Cut the idea into small pieces." in txt)
    T("plan-copy").click(); pg.wait_for_timeout(300); ok("Copy the plan puts the whole plan on the clipboard", "## Context" in pg.evaluate("navigator.clipboard.readText()"))
    with pg.expect_download() as dl: T("plan-save").click()
    ok("Save as a file gives a plan file", dl.value.suggested_filename=="plan.md")
    T("btn-extra1").click(); T("btn-chat").click(); pg.wait_for_timeout(500)
    # plans
    ok("the bar shows which plan is open", "Sample plan" in T("btn-plans").inner_text())
    T("btn-plans").click(); T("plan-new-name").fill("My shop site"); T("plan-new").click(); pg.wait_for_timeout(1200)
    ok("New plan opens an empty chart", pg.locator(".box").count()==0 and "My shop site" in T("btn-plans").inner_text())
    T("add-box").click(); pg.wait_for_timeout(700); ok("you can start adding to the empty plan", pg.locator(".box").count()==1)
    T("btn-chat").click(); T("btn-extra1").click(); pg.wait_for_timeout(800); ok("the new plan's written plan carries its own name", "My shop site" in T("plan").locator("h1").inner_text()); T("btn-extra1").click(); T("btn-chat").click()
    T("btn-plans").click(); pg.locator('[data-testid="plan-row"]').nth(0).locator(".plan-open").click(); pg.wait_for_timeout(1300)
    ok("opening the old plan brings its chart back, changes included", pg.locator(".box").count()==6 and T("box-Break it down").count()==1 and T("line-steps_to_idea").count()==1)
    T("btn-plans").click(); pg.locator('[data-testid="plan-row"]').nth(1).locator(".plan-open").click(); pg.wait_for_timeout(1300)
    ok("switching back shows the new plan as you left it", pg.locator(".box").count()==1)
    T("btn-plans").click(); pg.locator('[data-testid="plan-row"]').nth(1).locator('[data-testid="plan-rename"]').click(); T("plan-rename-input").fill("Shop site v2"); T("plan-rename-input").press("Enter"); pg.wait_for_timeout(400)
    ok("a plan can be renamed", "Shop site v2" in T("plans").inner_text())
    pg.locator('[data-testid="plan-row"]').nth(1).locator('[data-testid="plan-remove"]').click(); pg.wait_for_timeout(1200)
    ok("a plan can be removed, and you land on another one", pg.locator('[data-testid="plan-row"]').count()==1 and pg.locator(".box").count()==6)
    ok("a removed plan stays in the record (it is hidden, not erased)", '"plan.remove"' in open(D+"/record.ndjson").read() and "My shop site" in open(D+"/record.ndjson").read())
    T("btn-plans").click()
    # any model
    T("chat-set-btn").click(); T("set-who").select_option("other"); T("other-url").fill("http://127.0.0.1:4361/v1"); T("other-model").fill("llama-test"); T("other-key").fill("sk-test"); T("other-key").press("Tab")
    ok("this computer shows the passcode for other devices", len(T("share-code").input_value())==14)
    code=T("share-code").input_value(); T("settings-close").click()
    T("chat-input").fill("hello local"); T("chat-send").click(); pg.wait_for_timeout(1500)
    ok("another model (here a local one) answers the chat", "Local model here" in pg.locator('[data-testid="msg-ai"]').last.inner_text())
    req=json.load(open('/tmp/fake_model_req.json'))
    ok("it is called in the common chat format, with its key", req["path"]=="/v1/chat/completions" and req["auth"]=="Bearer sk-test" and req["body"]["model"]=="llama-test")
    messages = req["body"]["messages"]
    rules, current = messages[0], messages[-1]
    ok("the local model gets rules separately from the chart and current request",
       rules["role"] == "system" and "plain English" in rules["content"]
       and "[id idea] Your idea" not in rules["content"] and current["role"] == "user"
       and "[id idea] Your idea" in current["content"] and current["content"].endswith("\n\nhello local"))
    ok("its token numbers are not shown", pg.locator('[data-testid="cost"]').count()==0)
    b.close()
    # lock: treat every caller as another device
    srv.terminate(); time.sleep(0.5)
    srv2 = subprocess.Popen(["node","app/helper/server.mjs"],env=dict(env, TREAT_ALL_AS_REMOTE="1"),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":390,"height":800}); pg.goto("http://127.0.0.1:4360/"); pg.wait_for_timeout(2500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    T("btn-chat").click(); pg.wait_for_timeout(400)
    ok("another device without the passcode is asked for it", T("lock").count()==1 and T("chat-input").is_disabled())
    import urllib.request, urllib.error
    def get(path, code=None):
        r=urllib.request.Request("http://127.0.0.1:4360"+path, headers=({"x-tyroflow-code":code} if code else {}))
        try: return urllib.request.urlopen(r).status
        except urllib.error.HTTPError as e: return e.code
    ok("without it, the record and the chat are refused", get("/api/log")==401 and get("/api/log/count")==401)
    ok("the passcode is never handed to another device", '"code"' not in urllib.request.urlopen("http://127.0.0.1:4360/api/health").read().decode())
    T("lock-code").fill(code); pg.locator(".lock-go").click(); pg.wait_for_timeout(3000); T("btn-chat").click(); pg.wait_for_timeout(400)
    ok("with the passcode the device gets in and sees the same plan", T("lock").count()==0 and T("chat-input").is_enabled() and get("/api/log", code)==200)
    srv2.terminate(); b.close()
    ok("no page errors", not errs)
    if errs: print(errs[:3])
finally:
    srv.terminate(); mdl.terminate()
print(f"{sum(R)}/{len(R)} passed")
