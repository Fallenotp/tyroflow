"""Proof it works: every step says what shows it is really done."""
import subprocess, time, os, shutil, sys
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D="/tmp/tyro-proof"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.join(ROOT,"tests/fake_claude.sh"), PORT="4512", LOG_FILE=D+"/record.ndjson")
srv=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
res=[]
def ok(name,c): res.append(bool(c)); print(("ok   " if c else "FAIL ")+name)
args=lambda: open("/tmp/fake_claude_args.txt").read()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1500,"height":900}); pg.set_default_timeout(9000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("window.__said=[]; const u=window.speechSynthesis; if(u){u.speak=(x)=>window.__said.push(x.text); u.cancel=()=>{};}")
    pg.goto("http://127.0.0.1:4512/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    def press(n):
        T("box-"+n).click(); pg.wait_for_timeout(800)
    def chat():
        if T("chat-input").count()==0: T("btn-chat").click(); pg.wait_for_timeout(400)
    say=lambda t: (chat(), T("chat-input").fill(t), T("chat-send").click(), pg.wait_for_timeout(2600))
    press("Build a step")
    ok("a step's panel has a Proof it works part", "Proof it works" in T("details").inner_text())
    ok("the sample plan's steps come with their proof", "try it yourself" in T("details-proof").inner_text())
    T("details-close").click(); pg.wait_for_timeout(500)
    T("more-Check it").click(); pg.wait_for_timeout(500)
    ok("the quick read on a box shows the proof too", "run for real" in T("read-proof").inner_text())
    T("drop-close").click(); pg.wait_for_timeout(300)
    # the written plan
    T("btn-extra1").click(); pg.wait_for_timeout(900); plan=T("plan").inner_text()
    ok("the written plan gives each step its proof", plan.count("Proof it works:")>=6 and "try it yourself" in plan)
    ok("and tells the agent not to call the step done until it is checked", "Do not call this step done until this has been checked for real." in plan)
    # the AI adds a step: no proof yet
    say("put it online too")
    a=args(); ok("the AI is told that a new step carries a proof line", '"proof":"one plain sentence' in a and "Never \"it works\"" in a)
    plan=T("plan").inner_text(); ok("a step with no proof says so in the written plan", "Proof it works: not written yet." in plan)
    say("hello"); a=args()
    ok("the AI is told which steps have no proof yet, by name", "Steps with no proof line yet: Put it online." in a)
    T("btn-extra1").click(); pg.wait_for_timeout(500); T("fit").click(); pg.wait_for_timeout(700)
    press("Put it online")
    ok("the step's panel says nothing shows it is done yet, and offers the AI", T("details-proof-none").is_visible() and T("proof-ask").is_visible())
    T("proof-ask").click(); pg.wait_for_timeout(3000)
    ok("asking sends the request about that step", "Write the proof line for this step" in args() and 'pointing at the step "Put it online"' in args() and "Proof it works: none yet" in args())
    ok("the AI's proof lands on the step", T("details-proof").count()==1 and "open the web address on your phone" in T("details-proof").inner_text())
    T("details").locator('[data-testid="speak"]').click(); pg.wait_for_timeout(300)
    ok("the speaker reads the proof out", any("Proof it works. You can open the web address" in s for s in pg.evaluate("window.__said")))
    T("details-close").click(); pg.wait_for_timeout(500)
    say("hello"); ok("once every step has one, the AI is no longer nagged", "Steps with no proof line yet" not in args())
    # write your own
    T("box-Steps").dblclick(); pg.wait_for_timeout(700)
    ok("the edit card has a box for the proof", T("edit-proof").is_visible())
    T("edit-proof").fill("I can read the list of steps and each one makes sense to me."); T("edit-short").click(); pg.wait_for_timeout(500); pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_timeout(3500); (T("btn-extra1").click() if T("plan").count()==0 else None); pg.wait_for_timeout(800)
    ok("your own proof is kept and goes into the written plan", "each one makes sense to me" in T("plan").inner_text())
    pg.screenshot(path=D+"/plan.png")
    press("Steps"); pg.wait_for_timeout(300); pg.screenshot(path=D+"/step.png")
    ok("no page errors", not errs); print(errs[:2])
    b.close()
finally: srv.terminate()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
