"""One step at a time: on a touch-screen device (an iPad), a single step must move on its own with a mouse or trackpad and with a finger, also after the big picture was used."""
import subprocess, time, os, shutil, sys
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D="/tmp/tyro-trackpad"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.join(ROOT,"tests/fake_claude.sh"), PORT="4493", LOG_FILE=D+"/record.ndjson")
srv=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
res=[]
def ok(name,c): res.append(bool(c)); print(("ok   " if c else "FAIL ")+name)
NAMES=["Your idea","Questions","Steps","Build a step","Check it","Working app"]
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={"width":1100,"height":1180}, has_touch=True); pg=cx.new_page(); pg.goto("http://127.0.0.1:4493/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    cdp=cx.new_cdp_session(pg)
    def touch(t,pts): cdp.send("Input.dispatchTouchEvent",{"type":t,"touchPoints":[{"x":x,"y":y,"id":i} for i,(x,y) in enumerate(pts)]})
    def pos():
        o={}
        for n in NAMES:
            q=T("box-"+n).bounding_box(); o[n]=(round(q["x"]),round(q["y"]))
        return o
    moved=lambda a,c: [n for n in a if abs(a[n][0]-c[n][0])>3 or abs(a[n][1]-c[n][1])>3]
    T("overview").click(); pg.wait_for_timeout(1200); T("overview").click(); pg.wait_for_timeout(1200); T("fit").click(); pg.wait_for_timeout(700)
    a=pos(); q=T("box-Questions").bounding_box(); x,y=q["x"]+q["width"]/2,q["y"]+q["height"]/2
    pg.mouse.move(x,y); pg.mouse.down(); pg.mouse.move(x+10,y+70,steps=8); pg.mouse.up(); pg.wait_for_timeout(700); c=pos()
    ok("a trackpad drag on a touch-screen device moves that one step, and only it", moved(a,c)==["Questions"])
    ok("the drag does not open the step's card", T("details").count()==0 or not T("details").is_visible())
    q=T("box-Check it").bounding_box(); x,y=q["x"]+q["width"]/2,q["y"]+q["height"]/2
    touch("touchStart",[(x,y)])
    for i in range(1,9): touch("touchMove",[(x+2*i,y+10*i)]); pg.wait_for_timeout(30)
    touch("touchEnd",[]); pg.wait_for_timeout(700); d=pos()
    ok("a finger drag moves that one step, and only it", moved(c,d)==["Check it"])
    pg.reload(); pg.wait_for_timeout(3500); e=pos()
    ok("both moves are kept after a reload", abs(e["Questions"][1]-a["Questions"][1])>20 and abs(e["Check it"][1]-a["Check it"][1])>20)
    b.close()
finally: srv.terminate()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
