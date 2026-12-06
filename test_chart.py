import subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(["python3","-m","http.server","4173","-d","/home/claude/flowchart-app/app/dist"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(1); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
NAMES=["Your idea","Questions","Steps","Build a step","Check it","Working app"]
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1400,"height":850})
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:4173/"); pg.wait_for_timeout(2200)
    bx=lambda n: pg.locator(f'[data-testid="box-{n}"]').bounding_box()
    cx=lambda n: round(bx(n)["x"]+bx(n)["width"]/2)
    mode=lambda: pg.locator('[data-testid="chart"]').get_attribute("data-mode")
    ok("all 6 boxes from the Archify data file are drawn", all(pg.locator(f'[data-testid="box-{n}"]').count()==1 for n in NAMES))
    ok("all 6 lines carry their words", pg.locator(".line-label").count()==6)
    ok("none of FlowGram's stock look is left", pg.locator('[class*="demo-free"]').count()==0)
    ok("wide: boxes laid out across (Archify's positions)", mode()=="wide" and len(set(cx(n) for n in NAMES))>=4)
    ok("wide: 'Build a step' sits under 'Steps'", abs(cx("Build a step")-cx("Steps"))<4 and bx("Build a step")["y"]>bx("Steps")["y"])
    ok("box colour comes from its kind", "kind-security" in pg.locator('[data-testid="box-Check it"]').get_attribute("class"))
    ok("failed line label is red", "role-error" in pg.locator('[data-testid="line-check_back"]').get_attribute("class"))
    ok("whole chart is inside the panel", all(bx(n)["x"]>470 and bx(n)["x"]+bx(n)["width"]<1400 for n in NAMES))
    # drag a box by hand
    a=bx("Your idea"); pg.mouse.move(a["x"]+a["width"]/2,a["y"]+a["height"]/2); pg.mouse.down(); pg.mouse.move(a["x"]+a["width"]/2,a["y"]+a["height"]/2+120,steps=8); pg.mouse.up(); pg.wait_for_timeout(400)
    ok("a box can be dragged by hand", bx("Your idea")["y"]>a["y"]+80)
    # squeeze
    pg.click('[data-testid="btn-scratch"]'); pg.wait_for_timeout(1500)
    ok("squeezed: switches to a single column", mode()=="narrow" and len(set(cx(n) for n in NAMES))==1)
    ys=[bx(n)["y"] for n in NAMES]; ok("squeezed: boxes in reading order top to bottom", ys==sorted(ys))
    ok("squeezed: boxes keep readable size (not shrunk tiny)", bx("Steps")["width"]>120)
    ok("squeezed: still exactly 6 lines (no doubles)", pg.locator(".line-label").count()==6)
    ok("squeezed: column starts at the top at a readable size (it scrolls, it does not shrink to fit)", 45 < bx("Your idea")["y"] < 200 and bx("Your idea")["width"] > 120)
    pg.screenshot(path="/home/claude/flowchart-app/s2_three.png")
    pg.click('[data-testid="btn-scratch"]'); pg.wait_for_timeout(1500)
    ok("widened again: back to across layout", mode()=="wide" and len(set(cx(n) for n in NAMES))>=4)
    ok("widened again: the hand-moved box kept its place", bx("Your idea")["y"]>bx("Questions")["y"]+30)
    ok("widened again: still 6 lines", pg.locator(".line-label").count()==6)
    # corner controls
    pg.click('[data-testid="add-box"]'); pg.wait_for_timeout(700)
    ok("+ adds your own box", pg.locator('[data-testid="box-New idea"]').count()==1)
    ok("your own box is dotted", "human" in pg.locator('[data-testid="box-New idea"]').get_attribute("class"))
    pg.click('[data-testid="fit"]'); pg.wait_for_timeout(500)
    nb=bx("New idea"); ok("fit button shows the whole chart incl. the new box", nb["y"]>45 and nb["y"]+nb["height"]<=850)
    pg.screenshot(path="/home/claude/flowchart-app/s2_desktop.png")
    b2=pg.locator('[data-testid="add-box"]').bounding_box(); ok("corner buttons are finger-sized (44px)", b2["width"]>=44 and b2["height"]>=44)
    # phone
    pg.set_viewport_size({"width":390,"height":800}); pg.reload(); pg.wait_for_timeout(2200)
    ok("phone: chart is a single column", mode()=="narrow" and len(set(cx(n) for n in NAMES))==1)
    pg.screenshot(path="/home/claude/flowchart-app/s2_phone.png")
    ok("no page errors", not errs)
    if errs: print(errs[:3])
    b.close()
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
