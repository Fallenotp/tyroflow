# Watching the plan being built: new steps come in one at a time, and the playful part is a switch.
import subprocess, time, os, json
from playwright.sync_api import sync_playwright
os.environ.setdefault("SEED_SWITCHES","no_kit")
R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
LOGF="/tmp/hmh-4352.ndjson"
if os.path.exists(LOGF): os.remove(LOGF)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4352", LOG_FILE=LOGF, MEMORY_DIR="/tmp/tf-mem-4352")
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
ENT="() => [...document.querySelectorAll('.box-holder.enter')].map(e => ({name: e.querySelector('.box-label').textContent, cls: e.className, wait: getComputedStyle(e).getPropertyValue('--enter-wait').trim(), anim: getComputedStyle(e).animationName}))"
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={"width":1500,"height":900}); pg=cx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4352/"); pg.wait_for_timeout(2500)
    T=lambda s: pg.locator(f'[data-testid="{s}"]')
    ok("a plan that was already there does not replay its arrival", pg.evaluate(ENT)==[])
    T("chat-input").fill("lines before their steps"); T("chat-send").click()
    pg.wait_for_function("() => document.querySelectorAll('.box-holder.enter').length === 3")
    e=pg.evaluate(ENT); names=[x["name"] for x in e]
    ok("the three steps the AI drew are each arriving", sorted(names)==sorted(["Pick a loaf","Pay","Thank you page"]))
    waits=sorted(int(x["wait"].replace("ms","")) for x in e)
    ok("one after another, not all at once", waits==[0,320,640])
    ok("with playful motion on, they do not all arrive the same way", len({x["anim"] for x in e})>=2 and all(x["anim"].startswith("enter-") for x in e))
    ok("each name is in full for anyone reading the page by code", all(pg.locator(f'[data-testid="box-{n}"]').count()==1 for n in names))
    pg.mouse.click(760, 860); pg.wait_for_timeout(150)
    ok("a tap on the chart lands everything at once", pg.evaluate("document.body.classList.contains('build-skip')") and all(a=="none" for a in pg.evaluate("() => [...document.querySelectorAll('.box-holder.enter')].map(e => getComputedStyle(e).animationName)")))
    pg.wait_for_timeout(2200)
    ok("the steps and their lines are all there afterwards", all(T("box-"+n).is_visible() for n in names) and '"add_line"' in open(LOGF).read())
    T("chat-set-btn").click(); pg.wait_for_timeout(700)
    ok("Settings has a Playful motion switch, on to start", T("set-playful").count()==1 and T("set-playful").is_checked())
    T("set-playful").uncheck(); pg.wait_for_timeout(200); T("settings-close").click(); pg.wait_for_timeout(300)
    T("add-box").click(); pg.wait_for_timeout(250)
    e=pg.evaluate(ENT); mine=[x for x in e if x["name"]=="New idea"]
    ok("with it off a new step still arrives, the calm way", len(mine)==1 and mine[0]["anim"]=="enter-rise")
    pg.reload(); pg.wait_for_timeout(2500)
    ok("the switch is remembered, and nothing replays after a reload", pg.evaluate("localStorage.getItem('tyroflow.playful')")=="0" and pg.evaluate(ENT)==[])
    ok("no page errors", not errs)
    b.close()
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
