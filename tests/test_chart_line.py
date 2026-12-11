# The AI's list of chart changes must still be applied when the AI writes more words after it, and those words must reach the person.
# (Found by a stand-in user: the AI said it had moved the plan on, nothing moved, and there was no trace of why.)
import subprocess, time, os, json
from playwright.sync_api import sync_playwright
from chat_fixture import wait_for_ops
os.environ.setdefault("SEED_SWITCHES","no_kit")
R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
LOGF="/tmp/hmh-4335.ndjson"
if os.path.exists(LOGF): os.remove(LOGF)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4335", LOG_FILE=LOGF, MEMORY_DIR="/tmp/tf-mem-4335", BACKEND_LOG="/tmp/tf-backend-4335.ndjson")
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
events=lambda: [json.loads(l) for l in open(LOGF) if l.strip()]
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1500,"height":900}); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4335/"); pg.wait_for_timeout(2200)
    T=lambda s: pg.locator(f'[data-testid="{s}"]')
    T("chat-input").fill("move on and then keep talking"); T("chat-send").click()
    wait_for_ops(pg, LOGF, 1)
    T("box-Say [hello] to {them}").wait_for()
    ev=events()
    ok("the plan moves on even though the AI wrote more after its list", any(e.get("type")=="planning.step" and e.get("step")==2 for e in ev))
    ok("the step in that list is drawn, brackets in its name and all", "Say [hello] to {them}" in T("chart").inner_text())
    last=T("msg-ai").last.inner_text()
    ok("the words after the list reach the person", "Send me any short message" in last and "Moving on now." in last)
    ok("the list itself is not shown to the person", "CHART" not in last and "plan_step" not in last)
    co=[e for e in ev if e.get("type")=="chat.ops"]
    ok("the record notes which changes the AI asked for", len(co)==1 and co[0]["ops"]==["plan_step:2","add_box"] and co[0]["bad"] is False)
    T("chat-input").fill("send a list that cannot be read"); T("chat-send").click(); wait_for_ops(pg, LOGF, 2)
    co=[e for e in events() if e.get("type")=="chat.ops"]
    ok("a list that cannot be read is noted as such, instead of vanishing without trace", len(co)==2 and co[1]["bad"] is True and co[1]["ops"]==[])
    ok("no page errors", not errs)
    b.close()
finally:
    srv.terminate()
print(f"\n{sum(R)}/{len(R)} passed")
