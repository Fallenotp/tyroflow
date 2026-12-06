import subprocess, time, os, json
from playwright.sync_api import sync_playwright
LOG="/tmp/hmh-test-record.ndjson"
if os.path.exists(LOG): os.remove(LOG)
env=dict(os.environ, CLAUDE_BIN="/home/claude/flowchart-app/fake_claude.sh", PORT="4321", LOG_FILE=LOG)
srv = subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    mac=b.new_context(viewport={"width":1400,"height":850}).new_page(); pad=b.new_context(viewport={"width":1024,"height":768}).new_page(); phone=b.new_context(viewport={"width":390,"height":800}).new_page()
    for pg in (mac,pad,phone): pg.on("pageerror", lambda e: errs.append(str(e))); pg.goto("http://127.0.0.1:4321/"); 
    mac.wait_for_timeout(2800)
    M=lambda s: mac.locator(f'[data-testid="{s}"]'); P=lambda s: pad.locator(f'[data-testid="{s}"]'); F=lambda s: phone.locator(f'[data-testid="{s}"]')
    # desktop: point, set a grade, add a box, hold an idea
    M("line-build_to_check").dblclick(); mac.wait_for_timeout(300)
    M("contract-grade-build_to_check").fill("all tests pass"); M("contract-grade-build_to_check").press("Enter"); mac.wait_for_timeout(300)
    mac.locator('[data-testid="linedrop-build_to_check"] button[aria-label="Close"]').click()
    M("add-box").click(); mac.wait_for_timeout(500)
    M("btn-scratch").click(); mac.wait_for_timeout(800); M("note-input").fill("idea from the desk"); M("note-input").press("Enter")
    mac.wait_for_timeout(4000)
    lines=open(LOG).read().strip().split("\n")
    ok("the record is one file on the computer, one line per action", len(lines)>=4 and all(json.loads(l)["type"] for l in lines))
    ok("tablet shows the box added at the desk, without reloading", P("box-New idea").count()==1)
    ok("tablet is pointing at the same handoff", "Build a step to Check it" in P("pointer").inner_text())
    P("btn-scratch").click(); pad.wait_for_timeout(800)
    ok("tablet shows the idea held at the desk", P("note").count()==1 and P("note").locator("textarea").input_value()=="idea from the desk")
    F("btn-extra1").click(); phone.wait_for_timeout(600)
    ok("phone's written plan has the passing grade set at the desk", "all tests pass" in F("plan").inner_text())
    # phone -> others
    F("btn-scratch").click(); phone.wait_for_timeout(500); F("note-input").fill("idea from the phone"); F("note-input").press("Enter"); phone.wait_for_timeout(4000)
    ok("an idea added on the phone shows up at the desk", M("note").count()==2)
    ok("...and on the tablet", P("note").count()==2)
    # last change wins
    pad.locator('[data-testid="note"] textarea').first.fill("tablet version"); P("note-input").click(); pad.wait_for_timeout(600)
    mac.locator('[data-testid="note"] textarea').first.fill("desk version, later"); M("note-input").click(); mac.wait_for_timeout(4500)
    ok("two devices change the same thing: the last change is what both show", pad.locator('[data-testid="note"] textarea').first.input_value()=="desk version, later" and mac.locator('[data-testid="note"] textarea').first.input_value()=="desk version, later")
    ok("the overwritten version is still in the record", any('"tablet version"' in l for l in open(LOG).read().split("\n")))
    # reopen from nothing (a fresh device)
    fresh=b.new_context(viewport={"width":1400,"height":850}).new_page(); fresh.goto("http://127.0.0.1:4321/"); fresh.wait_for_timeout(3500)
    ok("a brand new device opens straight into the same state", fresh.locator('[data-testid="box-New idea"]').count()==1 and "Build a step to Check it" in fresh.locator('[data-testid="pointer"]').inner_text())
    ok("no page errors", not errs)
    if errs: print(errs[:3])
    b.close()
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
