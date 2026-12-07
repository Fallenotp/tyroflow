import subprocess, time, os, json, shutil
from playwright.sync_api import sync_playwright
D="/tmp/hmh-manager"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4489", LOG_FILE=D+"/record.ndjson")
srv = subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1280,"height":800}, color_scheme="dark"); pg.set_default_timeout(8000); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.goto("http://127.0.0.1:4489/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    PM=["pm-owner","pm-days","pm-priority","pm-start","pm-due"]
    # ---- (a) the five inputs exist and are empty
    T("btn-extra2").click(); pg.wait_for_timeout(800)
    T("box-Questions").click(); pg.wait_for_timeout(500)
    ok("the five inputs exist on a step and are empty", all(T(s).count()==1 for s in PM) and all(T(s).input_value()=="" for s in ["pm-owner","pm-days","pm-start","pm-due"]) and T("pm-priority").input_value()=="")
    ok("the section is headed Who, when and how important", "Who, when and how important" in T("details").inner_text())
    # ---- (b) fill them in, each value is kept
    T("pm-owner").fill("Sam"); T("pm-owner").press("Enter"); pg.wait_for_timeout(400)
    ok("owner is kept after Enter", T("pm-owner").input_value()=="Sam")
    T("pm-days").fill("2"); T("pm-days").press("Enter"); pg.wait_for_timeout(400)
    ok("days is kept after Enter", T("pm-days").input_value()=="2")
    T("pm-priority").select_option("high"); pg.wait_for_timeout(400)
    ok("priority is kept after a change", T("pm-priority").input_value()=="high")
    T("pm-due").fill("2027-01-15"); T("pm-due").press("Enter"); pg.wait_for_timeout(400)
    ok("finish-by date is kept", T("pm-due").input_value()=="2027-01-15")
    # ---- (c) switch step and come back
    T("box-Steps").click(); pg.wait_for_timeout(500)
    ok("another step starts empty", T("details").locator("h1").inner_text()=="Steps" and T("pm-owner").input_value()=="")
    T("box-Questions").click(); pg.wait_for_timeout(500)
    ok("values are still there after switching steps", T("pm-owner").input_value()=="Sam" and T("pm-days").input_value()=="2" and T("pm-priority").input_value()=="high" and T("pm-due").input_value()=="2027-01-15")
    # ---- (d) reload and reopen
    pg.reload(); pg.wait_for_timeout(3500); T("btn-extra2").click(); pg.wait_for_timeout(800)
    T("box-Questions").click(); pg.wait_for_timeout(500)
    ok("values are still there after a reload", T("pm-owner").input_value()=="Sam" and T("pm-days").input_value()=="2" and T("pm-priority").input_value()=="high" and T("pm-due").input_value()=="2027-01-15")
    # ---- (e) letters are not a number of days
    T("pm-days").fill("abc"); T("pm-days").press("Enter"); pg.wait_for_timeout(400)
    ok("typing abc into days does not change the saved value", T("pm-days").input_value()=="2")
    pg.reload(); pg.wait_for_timeout(3500); T("btn-extra2").click(); pg.wait_for_timeout(800); T("box-Questions").click(); pg.wait_for_timeout(500)
    ok("and the saved value is still 2 after a reload", T("pm-days").input_value()=="2")
    # ---- (f) days on another step, then the written plan
    T("box-Steps").click(); pg.wait_for_timeout(500)
    T("pm-days").fill("0.5"); T("pm-days").press("Enter"); pg.wait_for_timeout(400)
    ok("0.5 days is kept on the Steps step", T("pm-days").input_value()=="0.5")
    T("btn-extra1").click(); pg.wait_for_timeout(1200); plan=T("plan").inner_text()
    ok("the plan has the one-line summary for Questions", "Who: Sam; Should take: 2 days; Importance: high; Finish by: 2027-01-15." in plan)
    ok("the plan adds up the time estimates", "add up to 2.5 days" in plan)
    # ---- (g) a step with nothing filled in has no Who line
    ok("only one step has a Who line", plan.count("Who:")==1)
    T("btn-extra1").click(); pg.wait_for_timeout(600)
    # ---- (h) the AI is told the owner and days
    T("chat-input").fill("hello"); T("chat-send").click(); pg.wait_for_timeout(2500)
    args=open("/tmp/fake_claude_args.txt").read()
    ok("the AI is told the owner and the days of a step", "(owner: Sam)" in args and "(days: 2)" in args)
    # ---- screenshots with the fields filled in
    if T("pm-start").count()==0: T("btn-extra2").click(); pg.wait_for_timeout(800)
    T("box-Questions").click(); pg.wait_for_timeout(500)
    T("pm-start").fill("2027-01-01"); T("pm-start").press("Enter"); pg.wait_for_timeout(400)
    pg.screenshot(path="/tmp/pm_desktop.png")
    pg.close()
    cx=b.new_context(viewport={"width":390,"height":800}, has_touch=True, is_mobile=True, color_scheme="dark"); pg=cx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.goto("http://127.0.0.1:4489/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    T("box-Questions").tap(); pg.wait_for_timeout(500); T("btn-extra2").tap(); pg.wait_for_timeout(800)
    ok("phone: the Details panel shows the five inputs", all(T(s).count()==1 for s in PM))
    if T("drop-close").count() and T("drop-close").first.is_visible(): T("drop-close").first.tap(); pg.wait_for_timeout(400)
    pg.locator(".pm-grid").scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    pg.screenshot(path="/tmp/pm_phone.png")
    cx.close()
    # ---- (i) no page errors
    b.close(); ok("no page errors", not errs)
    if errs: print(errs[:3])
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
