import subprocess, time, os, json, shutil
from playwright.sync_api import sync_playwright
D="/tmp/hmh-flow"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, PORT="4395", LOG_FILE=D+"/record.ndjson")
srv = subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
NAMES=["Your idea","Questions","Steps","Build a step","Check it","Working app"]
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    def run(label, vp, touch=False):
        cx=b.new_context(viewport=vp, has_touch=touch, is_mobile=touch, color_scheme="dark"); pg=cx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.goto("http://127.0.0.1:4395/"); pg.wait_for_timeout(3300)
        T=lambda s: pg.locator(f'[data-testid="{s}"]'); bx=lambda n: T(f"box-{n}").bounding_box()
        cxs=lambda: len(set(round(bx(n)["x"]+bx(n)["width"]/2) for n in NAMES)); mode=lambda: T("chart").get_attribute("data-mode")
        def tap(s):
            if not touch: T(s).click()
            elif s!="flow": T(s).tap()
            else: T("key").tap(); pg.wait_for_timeout(300); T("key-flow").tap(); pg.wait_for_timeout(300); T("key").tap()   # on a touch screen the direction is chosen in the chart's key
        return cx,pg,T,bx,cxs,mode,tap
    # desktop
    cx,pg,T,bx,cxs,mode,tap=run("desktop",{"width":1400,"height":850})
    ok("desktop: starts automatic, which on a wide screen is left to right", T("flow").get_attribute("data-flow")=="auto" and mode()=="wide" and cxs()>=4)
    tap("flow"); pg.wait_for_timeout(1200)
    ys=[bx(n)["y"] for n in NAMES]
    ok("desktop: one click switches to top to bottom and the chart re-arranges itself", T("flow").get_attribute("data-flow")=="down" and cxs()==1 and ys==sorted(ys))
    ok("desktop: the whole column is shown, inside the panel", all(bx(n)["y"]>40 and bx(n)["y"]+bx(n)["height"]<850 for n in NAMES))
    ok("desktop: the lines follow (6 still drawn, words in place)", pg.locator(".line-label").count()==6)
    pg.screenshot(path="s11_desktop_down.png")
    tap("add-box"); pg.wait_for_timeout(700); n=T("box-New idea").bounding_box(); ok("a box added while top to bottom joins the column", abs(n["x"]+n["width"]/2-(bx("Your idea")["x"]+bx("Your idea")["width"]/2))<4 and n["y"]>bx("Working app")["y"])
    tap("flow"); pg.wait_for_timeout(1200)
    ok("desktop: next click is left to right", T("flow").get_attribute("data-flow")=="across" and mode()=="wide" and cxs()>=4)
    ok("the box added in the column gets its own place in the wide chart", T("box-New idea").bounding_box()["y"]>bx("Build a step")["y"]+40)
    pg.reload(); pg.wait_for_timeout(3300); ok("the choice is remembered on this device", T("flow").get_attribute("data-flow")=="across")
    tap("btn-scratch"); pg.wait_for_timeout(1500); ok("left to right stays left to right even when its panel is squeezed", mode()=="wide" and cxs()>=4)
    tap("flow"); pg.wait_for_timeout(1200); ok("back on automatic, the squeezed panel goes top to bottom", T("flow").get_attribute("data-flow")=="auto" and mode()=="narrow" and cxs()==1)
    cx.close()
    # tablet
    os.path.exists(D+"/record.ndjson") and os.remove(D+"/record.ndjson"); cx,pg,T,bx,cxs,mode,tap=run("tablet",{"width":1024,"height":768},True)
    tap("flow"); pg.wait_for_timeout(1200); ok("tablet: a tap switches to top to bottom, with every step wide enough to read and the first one on the screen", cxs()==1 and all(bx(n)["width"]>=150 for n in NAMES) and 0<bx("Your idea")["y"]<400)
    tap("flow"); pg.wait_for_timeout(1200); ok("tablet: and back to left to right", cxs()>=4)
    cx.close()
    # phone
    os.path.exists(D+"/record.ndjson") and os.remove(D+"/record.ndjson"); cx,pg,T,bx,cxs,mode,tap=run("phone",{"width":390,"height":800},True)
    ok("phone: automatic means top to bottom", mode()=="narrow" and cxs()==1)
    c=T("corner") if T("corner").count() else pg.locator(".corner"); cb=c.bounding_box(); ok("phone: the corner buttons still fit the screen", cb["x"]>=0 and cb["x"]+cb["width"]<=390)
    tap("flow"); pg.wait_for_timeout(400); tap("flow"); pg.wait_for_timeout(1300)
    T("key").tap(); pg.wait_for_timeout(300); said=T("key-flow").inner_text(); T("key").tap(); pg.wait_for_timeout(300)
    ok("phone: you can choose left to right", "left to right" in said and cxs()>=4)
    ok("phone: the whole wide chart is shown on the screen", all(bx(n)["x"]>=0 and bx(n)["x"]+bx(n)["width"]<=390 for n in NAMES))
    pg.screenshot(path="s11_phone_across.png"); cx.close(); b.close()
    ok("no page errors", not errs)
    if errs: print(errs[:3])
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
