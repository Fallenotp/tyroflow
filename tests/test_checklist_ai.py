# The AI's checklists: the same item is never added twice, the AI can take items off or swap the list, and it is shown the lists as they stand.
# (Found by a stand-in user: the AI said it had tidied a list, and the list grew.)
import subprocess, time, os, json
from playwright.sync_api import sync_playwright
from chat_fixture import wait_for_ops
os.environ.setdefault("SEED_SWITCHES","no_kit")
R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
LOGF="/tmp/hmh-4336.ndjson"
if os.path.exists(LOGF): os.remove(LOGF)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4336", LOG_FILE=LOGF, MEMORY_DIR="/tmp/tf-mem-4336", BACKEND_LOG="/tmp/tf-backend-4336.ndjson")
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
def items():
    ev=[json.loads(l) for l in open(LOGF) if l.strip()]; live={}
    for e in ev:
        if e.get("type")=="check.add": live[e["id"]]=e["text"]
        if e.get("type")=="check.remove": live.pop(e["id"],None)
    return sorted(live.values())
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1500,"height":900}); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4336/"); pg.wait_for_timeout(2200)
    T=lambda s: pg.locator(f'[data-testid="{s}"]')
    def say(t):
        turn = T("msg-ai").count() + 1
        T("chat-input").fill(t)
        T("chat-send").click()
        wait_for_ops(pg, LOGF, turn)
        T("msg-ai").nth(turn - 1).wait_for()
    say("add a yes or no question"); ok("the AI adds a checklist", items()==["Ask what done looks like","Ask who it is for"])
    say("add a yes or no question again please"); ok("sending the same items again does not add them twice", items()==["Ask what done looks like","Ask who it is for"])
    a=open("/tmp/fake_claude_args.txt").read()
    ok("the AI is shown the checklists as they stand", "Checklists on the steps:" in a and "Ask who it is for; Ask what done looks like" in a)
    ok("...and told it can remove or replace, and not to claim a tidy it did not send", '"remove":[' in a and '"replace":true' in a and "never say a list was tidied" in a)
    say("tidy that checklist"); ok("the AI can take an item off (matching its words whatever the capitals) and add a new one", items()==["Ask about money","Ask what done looks like"])
    say("start that checklist again"); ok("the AI can swap the whole list, and doubles inside one list are dropped", items()==["Another","One thing"])
    ok("no page errors", not errs)
    b.close()
finally:
    srv.terminate()
print(f"\n{sum(R)}/{len(R)} passed")
