import subprocess, time, os, json, shutil
from playwright.sync_api import sync_playwright
D="/tmp/hmh-panels"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, PORT="4405", LOG_FILE=D+"/record.ndjson")
srv = subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    # the size of the app inside Claude on an iPad, beside the chat
    pg=b.new_page(viewport={"width":735,"height":760}, color_scheme="dark"); pg.set_default_timeout(8000); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.goto("http://127.0.0.1:4405/"); pg.wait_for_timeout(3300); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    on=lambda: T("thumb").get_attribute("data-on")
    def over(id):
        a=T("thumb").bounding_box(); c=T(f"btn-{id}").bounding_box(); return abs(a["x"]-c["x"])<3 and abs(a["width"]-c["width"])<3
    ok("the highlight starts on Flowchart", on()=="canvas" and over("canvas"))
    T("btn-extra2").click(); pg.wait_for_timeout(1600)
    ok("opening a panel slides the highlight to its name", on()=="extra2" and over("extra2"))
    vis=[n for n in ["Your idea","Questions","Steps","Build a step","Check it","Working app"] if T(f"box-{n}").is_visible()]
    cb=T("pane-canvas").bounding_box()
    inside=all(cb["x"]-2<=T(f"box-{n}").bounding_box()["x"] and T(f"box-{n}").bounding_box()["x"]+T(f"box-{n}").bounding_box()["width"]<=cb["x"]+cb["width"]+2 for n in vis)
    ok("with three panels up the flowchart is still there, all six boxes inside its panel", len(vis)==6 and inside)
    k=pg.locator(".corner").bounding_box(); ok("the corner controls stay inside the narrow chart panel", k["x"]>=cb["x"] and k["x"]+k["width"]<=cb["x"]+cb["width"]+1 and T("key").is_visible())
    pg.screenshot(path="s12_three_panels.png")
    T("pane-canvas").click(position={"x":20,"y":300}); pg.wait_for_timeout(500); ok("touching a panel moves the highlight to it", on()=="canvas" and over("canvas"))
    ok("in a narrow window only the panel you are on shows its name; the rest are icons", T("btn-canvas").locator("span").is_visible() and not T("btn-scratch").locator("span").is_visible())
    # rename a panel
    T("btn-extra2").dblclick(); pg.wait_for_timeout(300); T("tab-name-input").fill("Ideas"); T("tab-name-input").press("Enter"); pg.wait_for_timeout(500)
    ok("double-clicking a panel's name lets you rename it", "Ideas" in T("btn-extra2").inner_text() and T("pane-extra2").is_visible())
    ok("the highlight fits the new name", over("extra2") or on()!="extra2")
    T("page-extra2").fill("Ask about delivery prices"); T("pane-canvas").click(position={"x":20,"y":300}); pg.wait_for_timeout(500)
    pg.reload(); pg.wait_for_timeout(3300)
    ok("the new name is remembered", "Ideas" in T("btn-extra2").text_content())
    T("btn-extra2").click(); pg.wait_for_timeout(900); ok("the spare panel is a page you can write on, and it keeps what you wrote", T("page-extra2").input_value()=="Ask about delivery prices")
    T("btn-extra2").click(); pg.wait_for_timeout(900)
    # rename a box with its pencil
    T("edit-Steps").click(); pg.wait_for_timeout(300); T("edit-name").fill("Break it down"); T("edit-name").press("Enter"); pg.wait_for_timeout(600); T("drop-close").click()
    ok("the pencil on a box opens its edit card, where it is renamed", T("box-Break it down").count()==1 and T("box-Steps").count()==0)
    ok("every box has its pencil", pg.locator(".box-pencil").count()==6)
    # empty inner chart explains itself
    T("edit-Build a step").click(); T("drill-Build a step").click(); pg.wait_for_timeout(1200)
    ok("an empty chart inside a box says so and offers the way back", 'Nothing inside "Build a step" yet' in T("empty-chart").inner_text() and T("empty-back").is_visible())
    pg.screenshot(path="s12_empty_inside.png")
    T("empty-back").click(); pg.wait_for_timeout(1200); ok("Back returns to the plan", pg.locator(".box").count()==6 and T("empty-chart").count()==0)
    pg.close()
    # phone: press and hold to rename, highlight follows
    cx=b.new_context(viewport={"width":390,"height":800}, has_touch=True, is_mobile=True, color_scheme="dark"); pg=cx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.goto("http://127.0.0.1:4405/"); pg.wait_for_timeout(3300); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    cdp=cx.new_cdp_session(pg)
    T("btn-chat").tap(); pg.wait_for_timeout(500); a=T("thumb").bounding_box(); c=T("btn-chat").bounding_box()
    ok("phone: the highlight sits on the tab you are on", T("thumb").get_attribute("data-on")=="chat" and abs(a["x"]-c["x"])<3)
    s=T("btn-scratch").bounding_box(); x,y=s["x"]+s["width"]/2,s["y"]+s["height"]/2
    cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":x,"y":y,"id":0}]}); pg.wait_for_timeout(750); cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]}); pg.wait_for_timeout(400)
    ok("phone: press and hold a tab to rename it", T("tab-name-input").count()==1)
    pg.wait_for_timeout(900); T("tab-name-input").fill("Notes"); T("tab-name-input").press("Enter"); pg.wait_for_timeout(500); ok("phone: the new name shows", "Notes" in T("btn-scratch").inner_text())
    ok("phone: the renamed panel from the desktop shows here too (synced)", "Ideas" in T("btn-extra2").inner_text())
    pg.screenshot(path="s12_phone_tabs.png"); cx.close()
    # home-screen app files
    import urllib.request
    m=json.loads(urllib.request.urlopen("http://127.0.0.1:4405/manifest.webmanifest").read()); ic=urllib.request.urlopen("http://127.0.0.1:4405/icon-512.png")
    ok("the app describes itself for 'Add to Home Screen' (name, full-screen, icons)", m["display"]=="standalone" and m["name"]=="Tyroflow" and ic.headers["content-type"]=="image/png")
    r=urllib.request.Request("http://127.0.0.1:4405/api/log", headers={"x-forwarded-for":"100.64.0.9"})
    try: code=urllib.request.urlopen(r).status
    except Exception as e: code=getattr(e,"code",0)
    ok("a device coming in through a secure front door still needs the passcode", code==401)
    b.close()
    ok("no page errors", not errs)
    if errs: print(errs[:3])
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
