import subprocess, time, os, json, shutil
from playwright.sync_api import sync_playwright
D="/tmp/hmh-touch"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4390", LOG_FILE=D+"/record.ndjson")
srv = subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
URL="http://127.0.0.1:4390/"
def bx(pg,name):
    b=pg.locator(f'[data-testid="box-{name}"]').bounding_box(); return [round(b["x"]),round(b["y"]),round(b["width"])]
def ops(): return [json.loads(x)["op"] for x in open(D+"/record.ndjson") if '"chart.op"' in x]
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    # ---------- desktop: trackpad and mouse
    pg=b.new_page(viewport={"width":1400,"height":820}, color_scheme="dark"); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.goto(URL); pg.wait_for_timeout(3200); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    def press(n):   # pressing a step now opens its panel beside the chart and puts the chat aside; these checks want the chat back
        T("box-"+n).click(); pg.wait_for_timeout(750)
        if T("chat-input").count()==0: T("btn-chat").click(); pg.wait_for_timeout(300)
    T("btn-chat").click(); pg.wait_for_timeout(1200)
    a=bx(pg,"Your idea"); pg.mouse.move(700,650); pg.mouse.wheel(150,0); pg.wait_for_timeout(300); c=bx(pg,"Your idea")
    ok("desktop: sliding two fingers sideways on a trackpad moves the chart sideways", c[0]==a[0]-150 and c[1]==a[1])
    pg.mouse.wheel(0,100); pg.wait_for_timeout(300); d=bx(pg,"Your idea"); ok("desktop: sliding up or down moves it up or down", d[1]==c[1]-100)
    pg.wait_for_timeout(2500); ok("desktop: it stays where you left it", bx(pg,"Your idea")==d)
    z0=T("zoom").inner_text(); pg.keyboard.down("Control"); pg.mouse.wheel(0,-300); pg.keyboard.up("Control"); pg.wait_for_timeout(400); z=bx(pg,"Your idea")
    ok("desktop: pinching on the trackpad zooms", z[2]>d[2]); pg.wait_for_timeout(2500); ok("desktop: the zoom stays", bx(pg,"Your idea")==z)
    ok("the corner shows the zoom level", T("zoom").inner_text().endswith("%") and T("zoom").inner_text()!=z0)
    pg.keyboard.down("Control"); pg.mouse.wheel(0,-150); pg.keyboard.up("Control"); pg.wait_for_timeout(300)
    T("zoom").click(); pg.wait_for_timeout(400); ok("clicking it goes back to regular size (100%)", T("zoom").inner_text()=="100%")
    T("fit").click(); pg.wait_for_timeout(600); ok("the fit button shows the whole chart again", 0<bx(pg,"Your idea")[0]<400 and T("box-Working app").is_visible())
    # drag one box, position is kept after reopening
    s=bx(pg,"Your idea"); pg.mouse.move(s[0]+30,s[1]+12); pg.mouse.down(); pg.mouse.move(s[0]+30,s[1]+132,steps=8); pg.mouse.up(); pg.wait_for_timeout(700); m=bx(pg,"Your idea")
    ok("desktop: a box can be dragged to a new spot", abs(m[1]-s[1]-120)<25)
    ok("where you put it is written to the record", any(o["op"]=="move" for o in ops()))
    # mouse marquee on empty space, then drag the group
    q=bx(pg,"Questions"); st=bx(pg,"Steps")
    pg.mouse.move(q[0]-40,q[1]-50); pg.mouse.down(); pg.mouse.move(st[0]+st[2]+30,st[1]+110,steps=10); pg.wait_for_timeout(150); pg.screenshot(path="s10_marquee.png"); pg.mouse.up(); pg.wait_for_timeout(400)
    ok("desktop: dragging on empty space draws a box and picks what is inside", pg.locator('.box-wrap.selected').count()==2 and "2 steps picked" in T("picked").inner_text())
    pg.mouse.move(q[0]+30,q[1]+12); pg.mouse.down(); pg.mouse.move(q[0]+30,q[1]-88,steps=8); pg.mouse.up(); pg.wait_for_timeout(700)
    q2=bx(pg,"Questions"); s2=bx(pg,"Steps"); ok("dragging one picked box moves them all", abs(q2[1]-q[1]+100)<25 and abs(s2[1]-st[1]+100)<25)
    T("picked").locator("button").first.click(); pg.wait_for_timeout(300); ok("Let go drops the pick", T("picked").count()==0)
    pg.reload(); pg.wait_for_timeout(3500); T("btn-chat").click(); pg.wait_for_timeout(1200); T("fit").click(); pg.wait_for_timeout(600)
    ok("after reopening, the boxes are still where you put them", bx(pg,"Questions")[1]<bx(pg,"Working app")[1]-150 and bx(pg,"Your idea")[1]>bx(pg,"Questions")[1]+150)
    # handoff card in beginner words
    T("line-idea_to_questions").dblclick(); pg.wait_for_timeout(300); card=T("linedrop-idea_to_questions").inner_text()
    ok("the handoff card explains itself in plain words", 'gives to' in card and "What is passed along" in card and "How to tell it is good enough" in card and "If it is not good enough" in card and "Passing grade" not in card)
    T("words-idea_to_questions").fill("what you want, in your words"); T("words-idea_to_questions").press("Enter"); pg.wait_for_timeout(500)
    ok("the words on a line can be changed", "what you want, in your words" in T("line-idea_to_questions").inner_text())
    T("fail-idea_to_questions").select_option(index=1); pg.wait_for_timeout(900)
    ok("choosing 'go back and do it again' draws the red line back on the chart", T("line-idea_to_questions_back").count()==1 and T("badge-idea_to_questions_back").count()==1)
    T("drop-close").first.click() if T("drop-close").count() else pg.keyboard.press("Escape")
    T("btn-extra1").click(); pg.wait_for_timeout(900); txt=T("plan").inner_text()
    ok("the written plan picks up the new words and the choice", "what you want, in your words" in txt and "do it again" in txt)
    T("btn-extra1").click(); pg.wait_for_timeout(500)
    # AI fill
    T("line-questions_to_steps").click(); pg.wait_for_timeout(300); T("ai-fill-questions_to_steps").click(); pg.wait_for_timeout(2200)
    if not T("pane-chat").count(): T("talk-type").click(); pg.wait_for_timeout(600)   # with the chat out of sight and a microphone there, the request goes out without opening it
    ok("Ask the AI to fill these in sends the request about that handoff", T("pane-chat").is_visible() and "Fill in this handoff" in pg.locator('[data-testid="msg-you"]').last.inner_text())
    # draw a line by hand from port to port
    T("btn-chat").click(); pg.wait_for_timeout(900); T("fit").click(); pg.wait_for_timeout(600)
    n0=len([o for o in ops() if o["op"]=="add_line"])
    i=T("box-Your idea").bounding_box(); w=T("box-Working app").bounding_box()
    pg.mouse.move(i["x"]+i["width"]/2,i["y"]+i["height"]/2); pg.wait_for_timeout(200)
    port=pg.locator('[data-port-entity-id*="idea"][data-port-entity-id*="out-top"], [data-port-entity-id*="idea_out-top"]').first
    pb=port.bounding_box() if port.count() else None
    if pb:
        pg.mouse.move(pb["x"]+pb["width"]/2,pb["y"]+pb["height"]/2); pg.mouse.down(); pg.mouse.move(w["x"]+w["width"]/2,w["y"]+10,steps=12); pg.mouse.up(); pg.wait_for_timeout(900)
    added=[o for o in ops() if o["op"]=="add_line"][n0:]
    ok("a line you draw by hand is kept in the record", len(added)==1 and added[0]["from"]=="idea" and added[0]["to"]=="done")
    if added:
        lid=added[0]["id"]; ok("a hand-drawn line asks for its words", "add words" in T(f"line-{lid}").inner_text())
        T(f"line-{lid}").dblclick(); T(f"words-{lid}").fill("a shortcut"); T(f"words-{lid}").press("Enter"); pg.wait_for_timeout(400)
        ok("and you can give it words", "a shortcut" in T(f"line-{lid}").inner_text())
        pg.reload(); pg.wait_for_timeout(3500); ok("it is still there after reopening, with its words", "a shortcut" in T(f"line-{lid}").inner_text())
    pg.screenshot(path="s10_desktop.png"); pg.close()

    # ---------- tablet: fingers
    os.remove(D+"/record.ndjson")
    cx=b.new_context(viewport={"width":1024,"height":768}, has_touch=True, is_mobile=True, device_scale_factor=2, color_scheme="dark"); pg=cx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.goto(URL); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    cdp=cx.new_cdp_session(pg)
    def touch(t,pts): cdp.send("Input.dispatchTouchEvent",{"type":t,"touchPoints":[{"x":x,"y":y,"id":i} for i,(x,y) in enumerate(pts)]})
    def drag(x0,y0,x1,y1,hold=0,steps=10):
        touch("touchStart",[(x0,y0)]); pg.wait_for_timeout(hold)
        for k in range(1,steps+1): touch("touchMove",[(x0+(x1-x0)*k/steps,y0+(y1-y0)*k/steps)]); pg.wait_for_timeout(25)
        touch("touchEnd",[]); pg.wait_for_timeout(500)
    # a tablet starts with one column (test_flow.py); these gestures are tried on the wide chart, chosen in the key
    T("key").tap(); pg.wait_for_timeout(300)
    while "left to right" not in T("key-flow").inner_text(): T("key-flow").tap(); pg.wait_for_timeout(400)
    T("key").tap(); pg.wait_for_timeout(900); T("fit").tap(); pg.wait_for_timeout(700)
    a=bx(pg,"Working app")
    touch("touchStart",[(500,150),(600,150)])
    for k in range(1,9): touch("touchMove",[(500-k*8,150),(600+k*8,150)]); pg.wait_for_timeout(30)
    touch("touchEnd",[]); pg.wait_for_timeout(400); z=bx(pg,"Working app")
    ok("tablet: pinching with two fingers zooms the chart", z[2]>a[2]*1.3); pg.wait_for_timeout(3000); ok("tablet: the pinch zoom stays", bx(pg,"Working app")==z)
    T("fit").tap(); pg.wait_for_timeout(700); a=bx(pg,"Working app")
    drag(500,650,560,620); c=bx(pg,"Working app"); ok("tablet: one finger on empty space slides the chart", abs(c[0]-a[0]-60)<8 and abs(c[1]-a[1]+30)<8)
    T("fit").tap(); pg.wait_for_timeout(700)
    w=bx(pg,"Working app"); drag(w[0]+30,w[1]+15,w[0]+30,w[1]+115); w2=bx(pg,"Working app")
    ok("tablet: a finger on a box drags that box", abs(w2[1]-w[1]-100)<25 and abs(w2[0]-w[0])<25)
    # hold still, then drag = pick box
    q=bx(pg,"Build a step"); ck=bx(pg,"Check it")
    touch("touchStart",[(q[0]-30,q[1]-40)]); pg.wait_for_timeout(550); armed=T("pickbox").count()
    for k in range(1,11): touch("touchMove",[(q[0]-30+(ck[0]+ck[2]+20-q[0]+30)*k/10, q[1]-40+(130)*k/10)]); pg.wait_for_timeout(25)
    pg.screenshot(path="s10_tablet_pick.png"); touch("touchEnd",[]); pg.wait_for_timeout(500)
    ok("tablet: holding still on empty space starts a pick box", armed==1)
    ok("tablet: dragging it picks the boxes inside, and the chart does not slide", "2 steps picked" in T("picked").inner_text() and abs(bx(pg,"Build a step")[0]-q[0])<3)
    q=bx(pg,"Build a step"); ck=bx(pg,"Check it"); drag(q[0]+30,q[1]+15,q[0]+30,q[1]+95)
    ok("tablet: dragging one picked box with a finger moves them all", abs(bx(pg,"Build a step")[1]-q[1]-80)<25 and abs(bx(pg,"Check it")[1]-ck[1]-80)<25)
    # The first-open notice changes the top of the chart. Tap visibly empty canvas.
    blank = T("chart").evaluate("""chart => {
        const b = chart.getBoundingClientRect();
        for (let y = b.top + 45; y < b.bottom - 60; y += 25) {
            for (let x = b.right - 90; x > b.left + 30; x -= 32) {
                const el = document.elementFromPoint(x,y);
                if (el?.matches('.gedit-flow-background-layer, .gedit-playground-pipeline, .gedit-playground')) return [x,y];
            }
        }
    }""")
    assert blank, "No open chart space available"
    touch("touchStart",[blank]); pg.wait_for_timeout(60); touch("touchEnd",[]); pg.wait_for_timeout(400); ok("tablet: a tap on empty space lets go of the pick", T("picked").count()==0)
    y=bx(pg,"Your idea"); touch("touchStart",[(y[0]+30,y[1]+15)]); pg.wait_for_timeout(60); touch("touchEnd",[]); pg.wait_for_timeout(1100)
    ok("tablet: a quick tap on a box opens that step beside the chart", T("details").locator("h1").inner_text()=="Your idea" and T("chat-input").count()==0)
    T("talk-type").tap(); pg.wait_for_timeout(700)
    ok("tablet: a quick tap on a box still points the chat at it", "Your idea" in T("pointer").inner_text())
    cx.close()

    # ---------- phone
    os.remove(D+"/record.ndjson")
    cx=b.new_context(viewport={"width":390,"height":800}, has_touch=True, is_mobile=True, device_scale_factor=3, color_scheme="dark"); pg=cx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.goto(URL); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    cdp=cx.new_cdp_session(pg)
    a=bx(pg,"Your idea")
    touch("touchStart",[(150,600),(240,600)])
    for k in range(1,9): touch("touchMove",[(150+k*4,600),(240-k*4,600)]); pg.wait_for_timeout(30)
    touch("touchEnd",[]); pg.wait_for_timeout(400); z=bx(pg,"Your idea")
    ok("phone: pinching zooms out", z[2]<a[2]*0.85); pg.wait_for_timeout(3000); ok("phone: the zoom stays", bx(pg,"Your idea")==z)
    T("fit").tap(); pg.wait_for_timeout(700)
    y=bx(pg,"Your idea"); touch("touchStart",[(y[0]+40,y[1]+20)]); pg.wait_for_timeout(60); touch("touchEnd",[]); pg.wait_for_timeout(600)
    pg.wait_for_timeout(600); ok("phone: tapping a box opens its panel", T("details").is_visible() and T("drop-Your idea").count()==0); T("details-close").tap(); pg.wait_for_timeout(800)
    y=bx(pg,"Your idea"); drag(y[0]+40,y[1]+20,y[0]+40,y[1]+20+70); ok("phone: a finger drags a box", abs(bx(pg,"Your idea")[1]-y[1]-70)<25 and T("drop-Your idea").count()==0)
    pg.screenshot(path="s10_phone.png"); cx.close(); b.close()
    ok("no page errors", not errs)
    if errs: print(errs[:3])
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
