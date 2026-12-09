# The line at the top of the chat: what the chat is about, the step's name editable there, and the way back.
import subprocess, time, os, json
from playwright.sync_api import sync_playwright
os.environ.setdefault("SEED_SWITCHES","no_kit")
R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
LOGF="/tmp/hmh-4348.ndjson"
if os.path.exists(LOGF): os.remove(LOGF)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4348", LOG_FILE=LOGF, MEMORY_DIR="/tmp/tf-mem-4348")
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={"width":1500,"height":820}).new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4348/"); pg.wait_for_timeout(2200)
    T=lambda s: pg.locator(f'[data-testid="{s}"]')
    ok("the main chat is titled Whole plan, with no way-back button", T("chat-name").inner_text()=="Whole plan" and T("chat-back").count()==0)
    T("box-Check it").click(); pg.wait_for_timeout(750); T("details-close").click(); pg.wait_for_timeout(700)
    ok("a step's chat is titled with the step's name", T("chat-name").inner_text().strip()=="Check it")
    ok("the way back reads Whole chat", T("chat-back").inner_text().strip()=="Whole chat")
    T("chat-name").click(); pg.wait_for_timeout(200); T("chat-name-edit").fill("Test it properly"); T("chat-name-edit").press("Enter"); pg.wait_for_timeout(600)
    ok("renaming in the title renames the step on the chart at once", pg.locator('[data-testid="box-Test it properly"]').count()==1 and T("chat-name").inner_text().strip()=="Test it properly")
    T("chat-name").click(); T("chat-name-edit").fill("zzz"); T("chat-name-edit").press("Escape"); pg.wait_for_timeout(400)
    ok("Escape leaves the name as it was", T("chat-name").inner_text().strip()=="Test it properly" and pg.locator('[data-testid="box-zzz"]').count()==0)
    T("chat-name").click(); T("chat-name-edit").fill("   "); T("chat-name-edit").press("Enter"); pg.wait_for_timeout(400)
    ok("an empty name is not saved", T("chat-name").inner_text().strip()=="Test it properly")
    T("box-Test it properly").click(); pg.wait_for_timeout(700)
    if T("edit-Test it properly").count(): T("edit-Test it properly").click(); pg.wait_for_timeout(300)
    if T("edit-name").count():
        T("edit-name").fill("Check it twice"); T("edit-name").press("Enter"); pg.wait_for_timeout(500)
        if T("drop-close").count(): T("drop-close").click()
        if T("details-close").count(): T("details-close").click(); pg.wait_for_timeout(600)
        ok("renaming the step on the chart changes the chat title too", "Check it twice" in T("pointer").inner_text())
    sb=T("sep-0").bounding_box(); pg.mouse.move(sb["x"]+4,400); pg.mouse.down(); pg.mouse.move(sb["x"]-260,400,steps=8); pg.mouse.up(); pg.wait_for_timeout(500)
    ok("when the chat is narrow the way back is the arrow alone", T("chat-back").is_visible() and not T("chat-back").locator("span").is_visible())
    T("chat-back").click(); pg.wait_for_timeout(300)
    ok("the way back returns to the whole chat", T("chat-name").inner_text()=="Whole plan")
    ok("no page errors", not errs)
    b.close()
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
