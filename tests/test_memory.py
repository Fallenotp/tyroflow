# The lead agent's memory. First the saving and checking code on its own, then the whole path through the helper and the page.
import subprocess, time, os, json, shutil, urllib.request
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
u=subprocess.run(["node","tests/memory_unit.mjs"],capture_output=True,text=True); print(u.stdout.strip())
ok("the saving and checking code passes its own checks", u.returncode==0 and "0 failed" in u.stdout)
MEM="/tmp/tf-mem-4331"; LOGF="/tmp/hmh-4331.ndjson"; BL="/tmp/tf-backend-4331.ndjson"
if os.path.exists(BL): os.remove(BL)
shutil.rmtree(MEM,ignore_errors=True)
if os.path.exists(LOGF): os.remove(LOGF)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4331", LOG_FILE=LOGF, MEMORY_DIR=MEM, BACKEND_LOG=BL)
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
def post(path,body):
    r=urllib.request.Request("http://127.0.0.1:4331"+path,data=json.dumps(body).encode(),headers={"content-type":"application/json"}); return json.loads(urllib.request.urlopen(r).read())
def get(path): return json.loads(urllib.request.urlopen("http://127.0.0.1:4331"+path).read())
args=lambda: open("/tmp/fake_claude_args.txt").read()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={"width":1400,"height":850}); pg=cx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4331/"); pg.wait_for_timeout(2200)
    T=lambda s: pg.locator(f'[data-testid="{s}"]')
    T("chat-input").fill("hello"); T("chat-send").click(); pg.wait_for_timeout(1500)
    a=args()
    ok("the lead agent's manner is sent", "never bluff" in a)
    ok("a new person pays for no memory", "What you already know about this person" not in a)
    ok("the AI is told how to ask for something to be remembered", '"op":"remember"' in a)
    T("chat-input").fill("please remember my shop: I run a bakery in Hull and I only work mornings"); T("chat-send").click(); pg.wait_for_timeout(2200)
    m=get("/api/memory")
    ok("a line the person really typed is kept", m["person"]==["Runs a bakery in Hull, works mornings only"])
    ok("a line with a quote the person never typed is refused", not any("lottery" in l for l in m["person"]))
    ev=[json.loads(l) for l in open(LOGF) if l.strip()]; asked=[e for e in ev if e.get("type")=="memory.asked"]
    ok("both requests are written in the record, one kept and one refused with the reason", len(asked)==2 and sorted(e["kept"] for e in asked)==[False,True] and any("not something the person typed" in e["why"] for e in asked))
    T("chat-input").fill("ok"); T("chat-send").click(); pg.wait_for_timeout(1500)
    a=args()
    ok("the next message carries what is known about the person", "Runs a bakery in Hull" in a and "What you already know about this person" in a)
    # a decision in this plan, then a new plan: the record is read only at the step that needs it
    plan=[e for e in ev if e.get("type")=="memory.asked"][0]["plan"]
    r=post("/api/memory/save",{"about":"plan","plan":plan,"line":"Ruled out taking orders by phone","quote":"I only work mornings"})
    ok("a plan decision is saved to that plan's own record", r.get("saved") and get("/api/memory")["plans"][0]["lines"]==["Ruled out taking orders by phone"])
    r=post("/api/chat",{"message":"hi","plan":"another","step":2}); a=args()
    ok("another plan at an ordinary step does not load old plan records", "Ruled out taking orders by phone" not in a and "Runs a bakery in Hull" in a)
    r=post("/api/chat",{"message":"hi","plan":"another","step":4}); a=args()
    ok("at 'What you already have' the earlier plan's record is loaded", "Ruled out taking orders by phone" in a and "earlier plans" in a)
    r=post("/api/chat",{"message":"hi","plan":plan,"step":2,"returning":True}); a=args()
    ok("coming back to a plan after time away loads its own record", "What was settled in this plan before" in a)
    r=post("/api/chat",{"message":"hi","plan":plan,"step":2,"returning":False}); a=args()
    ok("...and not again on every later message of that sitting", "What was settled in this plan before" not in a)
    r=post("/api/chat",{"message":"hi","plan":"another","step":4,"memory":False}); a=args()
    ok("with remembering switched off nothing is sent", "Runs a bakery in Hull" not in a and "Ruled out" not in a)
    c=subprocess.run(["node","app/helper/memory.mjs","check",MEM],capture_output=True,text=True)
    ok("the check script finds the folder sound", c.returncode==0 and "sound" in c.stdout)
    open(MEM+"/person.md","a").write("- Added by hand, nobody said it\n")
    c=subprocess.run(["node","app/helper/memory.mjs","check",MEM],capture_output=True,text=True)
    ok("the check script catches a line nobody said", c.returncode==1 and "no record of the person saying it" in c.stdout)
    r=post("/api/memory/forget",{"about":"person","line":"Added by hand, nobody said it"})
    ok("a line can be taken out", r.get("ok") and len(get("/api/memory")["person"])==1)
    # what the person sees in settings
    T("chat-set-btn").click(); pg.wait_for_timeout(500); T("toc-memory").click(); pg.wait_for_timeout(500)
    ok("settings has a Memory part with a switch that starts on", T("set-memory-on").is_checked())
    ok("...and lists what is remembered, in plain lines", "Runs a bakery in Hull" in T("memory-list").inner_text() and "Ruled out taking orders by phone" in T("memory-list").inner_text())
    n=T("memory-forget").count(); T("memory-forget").first.click(); pg.wait_for_timeout(700)
    ok("a line can be taken out from settings", T("memory-forget").count()==n-1 and len(get("/api/memory")["person"])==0)
    T("set-memory-on").click(); pg.wait_for_timeout(400); T("settings-close").click(); pg.wait_for_timeout(300)
    T("chat-input").fill("still there?"); T("chat-send").click(); pg.wait_for_timeout(1500); a=args()
    ok("switched off in settings, the page sends nothing remembered", "What was settled" not in a and "What you already know" not in a)
    notes=[json.loads(l) for l in open(BL) if l.strip()]
    ok("the back-end notes have a line for each AI call, with time and tokens", sum(1 for x in notes if x["what"]=="chat")>=6 and all("ms" in x for x in notes) and any(x.get("tokens") for x in notes))
    saves = [x for x in notes if x["what"] == "memory.save"]
    ok("the back-end records both outcomes without copying the private refusal reason",
       any(not x["ok"] for x in saves) and any(x["ok"] for x in saves)
       and all("error" not in x and "why" not in x for x in saves))
    ok("...and nothing of what was said is in them", "bakery" not in open(BL).read())
    ok("no page errors", not errs)
    b.close()
finally:
    srv.terminate()
print(f"\n{sum(R)}/{len(R)} passed")
