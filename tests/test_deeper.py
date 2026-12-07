"""Deeper and deeper: any step can be opened into its own board, and a step inside that into its own board again, with a trail back through every level."""
import subprocess, time, os, shutil, sys
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D="/tmp/tyro-deeper"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.join(ROOT,"tests/fake_claude.sh"), PORT="4494", LOG_FILE=D+"/record.ndjson")
srv=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
res=[]
def ok(name,c): res.append(bool(c)); print(("ok   " if c else "FAIL ")+name)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1300,"height":900}); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4494/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    trail=lambda: [x.strip() for x in T("trail").inner_text().split("\n") if x.strip() and x.strip()!="›"]
    def inside(label):
        T("edit-"+label).click(); pg.wait_for_timeout(300); T("drill-"+label).click(); pg.wait_for_timeout(1300)
    def first(): return pg.locator(".box").first.get_attribute("data-testid")[4:]
    ok("the main chart is the way it was: six steps, two bands, no blocks", pg.locator(".box").count()==6 and pg.locator(".band").count()==2 and pg.locator(".groupblock").count()==0 and T("overview").count()==0)
    inside("Build a step"); T("add-box").click(); pg.wait_for_timeout(700); l1=first()
    ok("level 1: a step opens its own board", pg.locator(".box").count()==1 and len(trail())==2)
    inside(l1); T("add-box").click(); pg.wait_for_timeout(700); l2=first()
    ok("level 2: a step inside it opens its own board", pg.locator(".box").count()==1 and len(trail())==3)
    inside(l2); T("add-box").click(); pg.wait_for_timeout(600); T("add-box").click(); pg.wait_for_timeout(700)
    ok("level 3: and a step inside that one too", pg.locator(".box").count()==2 and len(trail())==4)
    ok("the trail names every level", trail()[0]=="Sample plan" and trail()[1]=="Build a step")
    pg.reload(); pg.wait_for_timeout(3500)
    ok("after a reload you are still at level 3 with its steps", pg.locator(".box").count()==2 and len(trail())==4)
    T("trail-1").click(); pg.wait_for_timeout(1300)
    ok("the trail jumps straight back to level 1", pg.locator(".box").count()==1 and len(trail())==2 and T("inside-"+l1).count()==1)
    T("trail-0").click(); pg.wait_for_timeout(1300)
    ok("and back to the main chart", pg.locator(".box").count()==6 and T("trail").count()==0 and T("inside-Build a step").count()==1)
    T("btn-plans").click(); pg.wait_for_timeout(300); ok("the inner boards do not clutter the list of plans", pg.locator('[data-testid="plan-row"]').count()==1)
    ok("no page errors", not errs)
    pg.screenshot(path=D+"/deeper.png"); b.close()
finally: srv.terminate()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
