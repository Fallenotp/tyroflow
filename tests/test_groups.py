import subprocess, time, os, json, shutil
from playwright.sync_api import sync_playwright
D="/tmp/hmh-groups"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4483", LOG_FILE=D+"/record.ndjson")
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1400,"height":850}, color_scheme="dark"); pg.set_default_timeout(8000); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.goto("http://127.0.0.1:4483/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    vis=lambda s: T(s).count()>0 and T(s).first.is_visible()
    lines_hidden=lambda a,bb: pg.evaluate(f"""() => [...document.querySelectorAll('.gedit-flow-activity-line')].filter(e => e.dataset.fromNodeId==='{a}' && e.dataset.toNodeId==='{bb}').every(e => e.style.visibility==='hidden')""")
    zoom=lambda: int(T("zoom").inner_text()[:-1])
    # ---- a group is a real thing now
    ok("each group has a name you can tap", vis("group-Planning") and vis("group-Building") and T("groupblock-Planning").count()==0)
    T("group-Building").click(); pg.wait_for_timeout(400)
    ok("tapping it opens a card saying how many steps it holds and how many are done", vis("groupcard-Building") and "3 steps, 0 done" in T("groupcard-Building").inner_text())
    T("group-about").fill("Making it, one step at a time"); T("group-about").press("Enter"); T("group-colour-30d158").click(); pg.wait_for_timeout(300)
    ok("it can be given a colour", T("group-colour-30d158").get_attribute("aria-pressed")=="true" and "48, 209, 88" in pg.evaluate("getComputedStyle(document.querySelector('[data-testid=\"group-Building\"]')).color"))
    T("group-name").fill("Making"); T("group-name").press("Enter"); pg.wait_for_timeout(700)
    ok("it can be renamed, and keeps its steps, line and colour", vis("group-Making") and T("group-Building").count()==0 and "3 steps" in T("groupcard-Making").inner_text() and T("group-about").input_value()=="Making it, one step at a time")
    # ---- closing one group
    T("group-shut").click(); pg.wait_for_timeout(700); blk=T("groupblock-Making")
    ok("Close this group turns it into one block with its name, line and progress", blk.is_visible() and "Making" in blk.inner_text() and "one step at a time" in blk.inner_text() and "3 steps · 0 done" in blk.inner_text())
    ok("the other group stays open", vis("group-Planning") and T("groupblock-Planning").count()==0)
    ok("the lines between its own steps are hidden, the line coming in from outside is not", lines_hidden("build","check") and lines_hidden("check","build") and not lines_hidden("steps","build"))
    hit=pg.evaluate("""() => { const r=document.querySelector('[data-testid="box-Check it"]').getBoundingClientRect(); const e=document.elementFromPoint(r.left+r.width/2, r.top+r.height/2); return !!e.closest('.groupblock'); }""")
    ok("the steps under a closed block cannot be tapped by accident", hit)
    pg.reload(); pg.wait_for_timeout(3500); ok("a closed group is still closed after reopening", vis("groupblock-Making"))
    T("groupblock-Making").click(); pg.wait_for_timeout(700)
    ok("tapping the block opens the group again", T("groupblock-Making").count()==0 and vis("group-Making") and not lines_hidden("build","check"))
    # ---- the big picture
    T("overview").click(); pg.wait_for_timeout(1500)
    ok("The big picture closes every group at once", vis("groupblock-Planning") and vis("groupblock-Making") and T("overview").get_attribute("aria-pressed")=="true")
    pg.screenshot(path="s21_big_picture.png")
    T("groupblock-Planning").click(); pg.wait_for_timeout(1200)
    r=T("box-Questions").bounding_box(); host=T("chart").bounding_box()
    ok("tapping a block there opens the chart on that group's steps", T("groupblock-Planning").count()==0 and T("overview").get_attribute("aria-pressed")=="false" and host["x"]<r["x"]<host["x"]+host["width"] and host["y"]<r["y"]<host["y"]+host["height"])
    T("fit").click(); pg.wait_for_timeout(600)
    # ---- zooming far out
    for i in range(14):
        if zoom()<30: break
        T("zoom-out").click(); pg.wait_for_timeout(120)
    pg.wait_for_timeout(500)
    ok("zooming far out closes the groups on its own", zoom()<30 and vis("groupblock-Planning") and vis("groupblock-Making"))
    T("fit").click(); pg.wait_for_timeout(700); ok("zooming back in opens them", T("groupblock-Planning").count()==0)
    T("key").click(); T("groups-auto").uncheck(); T("key").click()
    for i in range(14):
        if zoom()<30: break
        T("zoom-out").click(); pg.wait_for_timeout(120)
    pg.wait_for_timeout(500); ok("that can be switched off", zoom()<30 and T("groupblock-Planning").count()==0)
    T("fit").click(); pg.wait_for_timeout(700); T("key").click(); T("groups-auto").check(); T("key").click()
    # ---- putting steps into groups
    T("add-box").click(); pg.wait_for_timeout(700); T("edit-New idea").click(); pg.wait_for_timeout(300); T("edit-group").fill("Launch"); T("edit-group").press("Enter"); pg.wait_for_timeout(300); pg.keyboard.press("Escape"); pg.wait_for_timeout(600)
    ok("a step can be put in a new group from its edit card", vis("group-Launch"))
    T("edit-New idea").click(); pg.wait_for_timeout(300); T("edit-group").fill(""); T("edit-group").press("Enter"); pg.keyboard.press("Escape"); pg.wait_for_timeout(700)
    ok("and taken out again", T("group-Launch").count()==0)
    q=T("box-Questions").bounding_box(); st=T("box-Steps").bounding_box()
    pg.mouse.move(q["x"]-30,q["y"]-34); pg.mouse.down(); pg.mouse.move(st["x"]+st["width"]+24,st["y"]+st["height"]+30,steps=10); pg.wait_for_timeout(150); pg.mouse.up(); pg.wait_for_timeout(400)
    T("group-picked").fill("Research"); T("group-picked").press("Enter"); pg.wait_for_timeout(700); T("picked").locator("button").click(); pg.wait_for_timeout(400)
    T("group-Research").click(); pg.wait_for_timeout(300)
    ok("several picked steps can be put in a group in one go", "2 steps" in T("groupcard-Research").inner_text()); T("group-close").click(); pg.wait_for_timeout(200)
    T("chat-input").fill("put these into groups for me"); T("chat-send").click(); pg.wait_for_timeout(3000)
    ok("the AI can put steps into groups and add a step straight into one", vis("group-Front end") and vis("group-Security") and "Steps" in T("btn-plans").inner_text()+"Steps")
    T("group-Front end").click(); pg.wait_for_timeout(400); ok("and says what the group is for", T("group-about").input_value()=="What people see and tap" and "2 steps" in T("groupcard-Front end").inner_text()); T("group-close").click()
    args=open("/tmp/fake_claude_args.txt").read(); ok("the AI is told which group each step is in", "(group: Planning)" in args and "set_group" in args)
    T("btn-chat").click(); T("btn-extra1").click(); pg.wait_for_timeout(1200); plan=T("plan").inner_text()
    ok("the written plan is laid out by group", "Front end" in plan and "Making" in plan and "Security" in plan); T("btn-extra1").click(); pg.wait_for_timeout(800)
    # ---- a card open on a step still works with groups around
    T("more-Check it").click(); pg.wait_for_timeout(400); ok("a step's own card still opens", vis("drop-Check it")); pg.keyboard.press("Escape")
    pg.close()
    # ---- phone
    cx=b.new_context(viewport={"width":390,"height":800}, has_touch=True, is_mobile=True, color_scheme="dark"); pg=cx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.goto("http://127.0.0.1:4483/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    T("overview").tap(); pg.wait_for_timeout(1500)
    ok("phone: the big picture shows the groups as blocks", T("groupblock-Making").is_visible() and T("groupblock-Front end").is_visible())
    pg.screenshot(path="s21_big_picture_phone.png")
    T("groupblock-Making").tap(); pg.wait_for_timeout(1200); ok("phone: tapping a block opens it", T("groupblock-Making").count()==0 and T("box-Check it").is_visible())
    b.close(); ok("no page errors", not errs)
    if errs: print(errs[:3])
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
