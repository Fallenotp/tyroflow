"""Removing steps: always written down, always undoable; by key, by button, from the panel. Cards scroll under a finger. A phone gets the panel, not a drop-down."""
import subprocess, time, os, shutil, sys
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D="/tmp/tyro-keep"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.join(ROOT,"tests/fake_claude.sh"), PORT="4514", LOG_FILE=D+"/record.ndjson")
srv=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
res=[]
def ok(name,c): res.append(bool(c)); print(("ok   " if c else "FAIL ")+name)
rec=lambda: open(D+"/record.ndjson").read() if os.path.exists(D+"/record.ndjson") else ""
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1200,"height":1000}); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4514/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    T("btn-chat").click(); pg.wait_for_timeout(500); T("add-box").click(); pg.wait_for_timeout(600); T("fit").click(); pg.wait_for_timeout(800)
    boxes=lambda: pg.evaluate("()=>[...document.querySelectorAll('[data-testid^=\"box-\"]')].map(e=>{const r=e.getBoundingClientRect();return [e.dataset.testid,r.x,r.y,r.right,r.bottom]})")
    bx=boxes(); n=len(bx); x0=min(x[1] for x in bx)-30; y0=min(x[2] for x in bx)-30; x1=max(x[3] for x in bx)+30; y1=max(x[4] for x in bx)+30
    pg.mouse.move(x0,y0); pg.mouse.down(); pg.mouse.move((x0+x1)/2,(y0+y1)/2,steps=8); pg.mouse.move(x1,y1,steps=8); pg.mouse.up(); pg.wait_for_timeout(600)
    ok("dragging a box around the steps picks them all", T("picked").count()==1 and str(n) in T("picked").inner_text())
    T("picked").locator("button", has_text="Let go").click(); pg.wait_for_timeout(300)
    # nothing picked, nothing pointed at: the keys do nothing
    before=rec(); pg.keyboard.press("Backspace"); pg.keyboard.press("Delete"); pg.wait_for_timeout(500)
    ok("with nothing picked, Delete and Backspace remove nothing", len(boxes())==n and rec()==before)
    # typing in a box never removes a step
    T("box-New idea").dblclick(); pg.wait_for_timeout(700); T("edit-short").click(); pg.keyboard.press("Backspace"); pg.keyboard.press("Delete"); pg.wait_for_timeout(300); pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
    ok("Backspace while typing in a step's own boxes removes no step", len(boxes())==n and '"remove_box"' not in rec())
    # pick two steps with the box, then the Delete key
    two=[x for x in bx if x[0] in ("box-New idea","box-Working app")]
    def lasso(items):
        x0=min(x[1] for x in items)-20; y0=min(x[2] for x in items)-20; x1=max(x[3] for x in items)+20; y1=max(x[4] for x in items)+20
        pg.mouse.move(x0,y0); pg.mouse.down(); pg.mouse.move((x0+x1)/2,(y0+y1)/2,steps=8); pg.mouse.move(x1,y1,steps=8); pg.mouse.up(); pg.wait_for_timeout(600)
    lasso([x for x in boxes() if x[0]=="box-New idea"]); 
    pg.keyboard.press("Delete"); pg.wait_for_timeout(800)
    ok("the Delete key removes the picked step", len(boxes())==n-1 and "box-New idea" not in [x[0] for x in boxes()])
    ok("and it is written down", rec().count('"remove_box"')==1)
    ok("nothing is left picked afterwards", T("picked").count()==0)
    pg.reload(); pg.wait_for_timeout(3500); ok("it stays removed after a reload", len(boxes())==n-1)
    T("undo").click(); pg.wait_for_timeout(900); ok("Undo brings it back", len(boxes())==n)
    # the picked bar has its own Remove button
    T("fit").click(); pg.wait_for_timeout(700); lasso(boxes())
    ok("the picked bar has a Remove button", T("picked-remove").is_visible())
    T("picked-remove").click(); pg.wait_for_timeout(1000)
    ok("which removes everything picked, each one written down", len(boxes())==0 and rec().count('"remove_box"')==1+n)
    for i in range(n): T("undo").click(); pg.wait_for_timeout(500)
    ok("and Undo, pressed once for each, brings them all back", len(boxes())==n)
    # from the step's panel
    T("fit").click(); pg.wait_for_timeout(600); T("box-New idea").click(); pg.wait_for_timeout(1200)
    ok("the step's panel has Remove this step", T("details-remove").is_visible())
    T("details-remove").click(); pg.wait_for_timeout(1200)
    ok("it removes the step and closes the panel", len(boxes())==n-1 and T("details").count()==0)
    T("undo").click(); pg.wait_for_timeout(900); ok("and Undo brings that back too", len(boxes())==n)
    # the edit card's own Remove still works
    T("fit").click(); pg.wait_for_timeout(600); T("box-New idea").dblclick(); pg.wait_for_timeout(700)
    T("remove-New idea").click(); pg.wait_for_timeout(800)
    ok("Remove on the edit card still works", len(boxes())==n-1)
    ok("no page errors", not errs); print(errs[:2])
    # ---- tablet: a finger scrolls the card, the chart behind stays still
    cx=b.new_context(viewport={"width":1024,"height":768}, has_touch=True, is_mobile=True, device_scale_factor=2); tb=cx.new_page(); tb.on("pageerror", lambda e: errs.append(str(e)))
    tb.goto("http://127.0.0.1:4514/"); tb.wait_for_timeout(3500); U=lambda s: tb.locator(f'[data-testid="{s}"]'); cdp=cx.new_cdp_session(tb)
    def touch(t,pts): cdp.send("Input.dispatchTouchEvent",{"type":t,"touchPoints":[{"x":x,"y":y,"id":i} for i,(x,y) in enumerate(pts)]})
    if U("pane-chat").count(): U("btn-chat").tap(); tb.wait_for_timeout(500)
    pos=lambda nm: tb.evaluate("(n)=>{const r=document.querySelector(`[data-testid=\"box-${n}\"]`).getBoundingClientRect();return [r.x,r.y]}", nm)
    tb.locator('[data-testid="box-Your idea"] .box-pencil').tap(); tb.wait_for_timeout(900)
    card=U("editcard-Your idea"); r=card.bounding_box()
    ok("on a tablet the edit card is all on screen, not hanging off the side", r["x"]>=0 and r["x"]+r["width"]<=1024)
    was=pos("Questions"); x=r["x"]+r["width"]/2; y=r["y"]+r["height"]*0.7
    touch("touchStart",[(x,y)])
    for i in range(1,13): touch("touchMove",[(x,y-i*15)]); tb.wait_for_timeout(16)
    touch("touchEnd",[]); tb.wait_for_timeout(600)
    ok("a finger scrolls the card", card.evaluate("e=>e.scrollTop")>100)
    ok("and the chart behind it does not move", [round(a-b) for a,b in zip(pos("Questions"),was)]==[0,0])
    for i in range(3):
        touch("touchStart",[(x,y)])
        for k in range(1,13): touch("touchMove",[(x,y-k*20)]); tb.wait_for_timeout(16)
        touch("touchEnd",[]); tb.wait_for_timeout(400)
    rm=U("remove-Your idea"); rb=rm.bounding_box()
    ok("scrolling with a finger reaches Remove this step", rb and rb["y"]+rb["height"]<=768 and rb["y"]>=r["y"])
    cx.close()
    # ---- phone: no drop-down; the step's panel opens with the same contents
    cx=b.new_context(viewport={"width":390,"height":800}, has_touch=True, is_mobile=True, device_scale_factor=3); ph=cx.new_page(); ph.on("pageerror", lambda e: errs.append(str(e)))
    ph.goto("http://127.0.0.1:4514/"); ph.wait_for_timeout(3500); P=lambda s: ph.locator(f'[data-testid="{s}"]')
    P("btn-canvas").tap(); ph.wait_for_timeout(800); P("box-Questions").tap(); ph.wait_for_timeout(1200)
    ok("on a phone, pressing a step opens its panel, with no drop-down", P("details").is_visible() and P("drop-Questions").count()==0)
    ok("the panel has what the drop-down had", "The AI asks you questions" in P("details").inner_text() and "Proof it works" in P("details").inner_text())
    P("details-close").tap(); ph.wait_for_timeout(700)
    ok("closing it goes back to the chart", P("box-Questions").is_visible())
    q=P("box-Questions").bounding_box(); ph.touchscreen.tap(q["x"]+q["width"]-12, q["y"]+q["height"]-12); ph.wait_for_timeout(1200)   # on a phone the whole step is one button: the mark in its corner is not drawn
    ok("the corner where the question mark sits does the same", P("details").is_visible() and P("drop-Questions").count()==0)
    P("details-edit").scroll_into_view_if_needed(); P("details-edit").tap(); ph.wait_for_timeout(900)
    eb=P("editcard-Questions").bounding_box()
    ok("editing on a phone is a whole page, not a small sheet", eb and eb["x"]==0 and eb["width"]==390 and eb["height"]>650)
    ph.screenshot(path=D+"/phone-edit.png"); cx.close()
    b.close()
finally: srv.terminate()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
