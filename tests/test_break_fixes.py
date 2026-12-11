# Two faults found by the break-it rounds: a backslash in a step name read differently in the written plan than on the chart,
# and the chat went on showing a step's old name after it was renamed.
import subprocess, time, os, json, urllib.request
from playwright.sync_api import expect, sync_playwright
os.environ.setdefault("SEED_SWITCHES","no_kit")
R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
LOGF="/tmp/hmh-4337.ndjson"
if os.path.exists(LOGF): os.remove(LOGF)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4337", LOG_FILE=LOGF, MEMORY_DIR="/tmp/tf-mem-4337", BACKEND_LOG="/tmp/tf-backend-4337.ndjson")
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
def post(body):
    r=urllib.request.Request("http://127.0.0.1:4337/api/log",data=json.dumps(body).encode(),headers={"content-type":"application/json"}); urllib.request.urlopen(r).read()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1500,"height":900}); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4337/"); pg.wait_for_timeout(2200)
    T=lambda s: pg.locator(f'[data-testid="{s}"]')
    T("box-Check it").click(); pg.wait_for_timeout(900)
    if T("details-close").count(): T("details-close").click(); pg.wait_for_timeout(700)
    ok("the chat says which step it is about", "Check it" in T("pointer").inner_text())
    ev=[json.loads(l) for l in open(LOGF) if l.strip()]; box=[e for e in ev if e.get("type")=="point"][-1]["id"]
    NAME='Alpha \\"quoted\\" and Back\\\\slash'
    post({"type":"box.edit","box":box,"fields":{"name":NAME},"plan":"first","k":"t1","t":int(time.time()*1000)})
    expect(T("chat-name")).to_have_text(NAME, timeout=15000)
    ok("after the step is renamed, the chat shows its new name, not the old one", NAME in T("pointer").inner_text() and "Check it" not in T("pointer").inner_text())
    T("btn-extra1").click(); pg.wait_for_timeout(1500)
    ok("the written plan shows the backslashes exactly as the chart does", NAME in pg.locator('[data-testid="plan"]').inner_text() and NAME in T("chart").inner_text())
    ok("no page errors", not errs)
    b.close()
finally:
    srv.terminate()
print(f"\n{sum(R)}/{len(R)} passed")
