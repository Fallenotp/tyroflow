"""A stray Delete or Backspace key never takes steps off the chart behind the record's back."""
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
    before=rec()
    for k in ["Backspace","Delete"]: pg.keyboard.press(k); pg.wait_for_timeout(600)
    ok("Backspace and Delete with steps picked remove nothing", len(boxes())==n)
    ok("and nothing about it is written down", rec()==before)
    pg.reload(); pg.wait_for_timeout(3500)
    ok("after a reload every step is still there", len(boxes())==n)
    # the app's own way of removing a step still works, is written down, and can be undone
    T("box-New idea").dblclick(); pg.wait_for_timeout(700)
    rm=T("remove-New idea")
    ok("the edit card still has its own Remove", rm.count()==1)
    rm.click(); pg.wait_for_timeout(800)
    ok("Remove takes the step away and writes it down", len(boxes())==n-1 and rec().count('"remove_box"')==1)
    T("undo").click(); pg.wait_for_timeout(900)
    ok("Undo brings it back", len(boxes())==n)
    ok("no page errors", not errs); print(errs[:2])
    b.close()
finally: srv.terminate()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
