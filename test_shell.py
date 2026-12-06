import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(["python3","-m","http.server","4173","-d","/home/claude/flowchart-app/app/dist"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(1); R=[]; errs=[]
def ok(name, cond): R.append((name, bool(cond))); print(("PASS " if cond else "FAIL ")+name)
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width":1400,"height":850})
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:4173/"); pg.wait_for_timeout(1500)
    vis = lambda i: pg.locator(f'[data-testid="pane-{i}"]').count()>0 and pg.locator(f'[data-testid="pane-{i}"]').is_visible()
    w = lambda i: pg.locator(f'[data-testid="pane-{i}"]').bounding_box()["width"]
    x = lambda i: pg.locator(f'[data-testid="pane-{i}"]').bounding_box()["x"]
    ok("start: chat + flowchart shown", vis("chat") and vis("canvas") and not vis("scratch"))
    ok("start: chat about a third", 0.28 < w("chat")/1400 < 0.38)
    ok("canvas draws nodes", pg.locator(".box").count() > 0)
    pg.screenshot(path="/home/claude/flowchart-app/shot1_desktop.png")
    pg.click('[data-testid="btn-scratch"]'); pg.wait_for_timeout(500)
    ok("Scratch pad button opens it", vis("scratch"))
    ok("three panels roughly thirds", all(0.2 < w(i)/1400 < 0.45 for i in ["chat","canvas","scratch"]))
    pg.screenshot(path="/home/claude/flowchart-app/shot2_three.png")
    pg.click('[data-testid="btn-chat"]'); pg.wait_for_timeout(400)
    ok("Chat button closes chat", not vis("chat") and vis("canvas") and vis("scratch"))
    pg.click('[data-testid="btn-canvas"]'); pg.wait_for_timeout(400)
    ok("Flowchart button closes it (scratch pad only)", not vis("canvas") and vis("scratch"))
    pg.click('[data-testid="btn-scratch"]'); pg.wait_for_timeout(300)
    ok("can't close the last panel", vis("scratch"))
    pg.click('[data-testid="btn-canvas"]'); pg.click('[data-testid="btn-chat"]'); pg.click('[data-testid="btn-scratch"]'); pg.wait_for_timeout(500)
    ok("back to chat + flowchart", vis("chat") and vis("canvas") and not vis("scratch"))
    for e in ["extra1","extra2"]:
      pg.click(f'[data-testid="btn-{e}"]'); pg.wait_for_timeout(300); ok(f"{e} button opens blank panel", vis(e))
      pg.click(f'[data-testid="btn-{e}"]'); pg.wait_for_timeout(300); ok(f"{e} button closes it", not vis(e))
    ok("chat is on the left", x("chat") < x("canvas"))
    def dragtab(a, to_x):
        r=pg.locator(f'[data-testid="btn-{a}"]').bounding_box(); pg.mouse.move(r["x"]+r["width"]/2, r["y"]+r["height"]/2); pg.mouse.down(); pg.mouse.move(to_x, r["y"]+r["height"]/2, steps=8); pg.mouse.up(); pg.wait_for_timeout(700)
    f=pg.locator('[data-testid="btn-canvas"]').bounding_box(); dragtab("chat", f["x"]+f["width"]+6)
    ok("switch puts chat on the right", x("chat") > x("canvas") and vis("chat") and vis("canvas"))
    ok("the names in the switch follow the new order", pg.locator('[data-testid="btn-chat"]').bounding_box()["x"] > pg.locator('[data-testid="btn-canvas"]').bounding_box()["x"])
    pg.reload(); pg.wait_for_timeout(1500); ok("the order is remembered", x("chat") > x("canvas"))
    f=pg.locator('[data-testid="btn-canvas"]').bounding_box(); dragtab("chat", f["x"]-4)
    # drag divider
    sep = pg.locator('[data-testid="sep-0"]').bounding_box(); before = w("chat")
    pg.mouse.move(sep["x"]+4, sep["y"]+200); pg.mouse.down(); pg.mouse.move(sep["x"]+204, sep["y"]+200, steps=8); pg.mouse.up(); pg.wait_for_timeout(500)
    ok("dragging divider makes chat bigger", w("chat") > before+150)
    sep = pg.locator('[data-testid="sep-0"]').bounding_box()
    pg.mouse.move(sep["x"]+4, sep["y"]+200); pg.mouse.down(); pg.mouse.move(300, sep["y"]+200, steps=8); pg.mouse.up(); pg.wait_for_timeout(400)
    ok("chat stops shrinking at minimum (260px)", vis("chat") and 255 <= w("chat") <= 320)
    sep = pg.locator('[data-testid="sep-0"]').bounding_box()
    pg.mouse.move(sep["x"]+4, sep["y"]+200); pg.mouse.down(); pg.mouse.move(20, sep["y"]+200, steps=10); pg.mouse.up(); pg.wait_for_timeout(600)
    ok("dragging past the minimum closes chat", not vis("chat"))
    ok("flowchart still drawn after resizes", pg.locator(".box").count() > 0)
    # ipad
    pg.set_viewport_size({"width":1024,"height":768}); pg.reload(); pg.wait_for_timeout(1500)
    ok("iPad: chat + flowchart side by side", vis("chat") and vis("canvas"))
    pg.screenshot(path="/home/claude/flowchart-app/shot3_ipad.png")
    # phone
    pg.set_viewport_size({"width":390,"height":800}); pg.reload(); pg.wait_for_timeout(1500)
    ok("phone: one panel at a time, flowchart first", vis("canvas") and not vis("chat"))
    for t in ["chat","scratch","extra1","extra2","canvas"]:
      pg.click(f'[data-testid="btn-{t}"]'); pg.wait_for_timeout(300); ok(f"phone: {t} tab shows only {t}", vis(t) and sum(vis(i) for i in ["chat","canvas","scratch","extra1","extra2"])==1)
    pg.screenshot(path="/home/claude/flowchart-app/shot4_phone.png")
    ok("no page errors", not errs)
    if errs: print(errs[:3])
    b.close()
finally:
  srv.terminate()
print(f"{sum(c for _,c in R)}/{len(R)} passed")
