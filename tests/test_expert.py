"""Call an expert: a separate agent researches a step in the background, its findings land on the scratch pad with one
line in the chat, and every source it cites is opened and its quote looked for."""
import subprocess, time, os, shutil, sys, json, threading, http.server, functools
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D="/tmp/tyro-expert"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D+"/web")
for f in ("/tmp/fake_claude_expert.txt",):
    if os.path.exists(f): os.remove(f)
# two real pages to cite; a third address that does not exist
open(D+"/web/guide.html","w").write("<html><body><h1>Bakery ordering</h1><p>Most small bakeries take orders by phone &amp; a paper book, and lose about one order in twenty.</p></body></html>")
open(D+"/web/tools.html","w").write("<html><body><p>A shared calendar is the usual first step.</p></body></html>")
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
web=http.server.ThreadingHTTPServer(("127.0.0.1",4521), functools.partial(Quiet, directory=D+"/web")); threading.Thread(target=web.serve_forever, daemon=True).start()
FIND="""FINDINGS
1. A professional would first count how many orders are lost today [1].
2. They would start from the paper order book itself, not a summary [1].
3. They would use a shared calendar before any custom app [2].
4. A week of real orders run through it would show it works [3]. Lost orders usually halve [4].

SOURCES
[1] Bakery ordering guide | http://127.0.0.1:4521/guide.html | "lose about one order in twenty"
[2] Tools bakeries use | http://127.0.0.1:4521/tools.html | "ninety percent of bakeries use spreadsheets"
[3] A study that is not there | http://127.0.0.1:4521/missing.html | "orders doubled"
[5] Never mentioned above | http://127.0.0.1:4521/guide.html | "Bakery ordering"
"""
json.dump({"type":"result","is_error":False,"result":FIND,"session_id":"sess-x","total_cost_usd":0.02,"usage":{"input_tokens":20,"cache_creation_input_tokens":900,"cache_read_input_tokens":0,"output_tokens":300}}, open(D+"/expert.json","w"))
# the skills that ask, reword and re-check have their own tests in app/test; here they start switched off, like Spec Kit
env=dict(os.environ, SEED_SWITCHES="no_kit,no_vague,no_vague_check,no_reframe,no_sharpen", CLAUDE_BIN=os.path.join(ROOT,"tests/fake_claude.sh"), PORT="4506", LOG_FILE=D+"/record.ndjson", FAKE_EXPERT_FILE=D+"/expert.json", FAKE_EXPERT_WAIT="3", SOURCES_ALLOW_LOCAL="1")
srv=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
res=[]
def ok(name,c): res.append(bool(c)); print(("ok   " if c else "FAIL ")+name)
args=lambda: open("/tmp/fake_claude_args.txt").read()
ev=lambda: [json.loads(x) for x in open(D+"/record.ndjson") if x.strip()]
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1300,"height":900}); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4506/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    say=lambda t: (T("chat-input").fill(t), T("chat-send").click(), pg.wait_for_timeout(2600))
    say("take me to hard questions"); say("say my idea back"); say("yes")   # the plan stays at step 3 until the person agrees to the summary
    say("take me to what exists"); pg.wait_for_timeout(1500)
    ok("with the switch off no expert is called", not os.path.exists("/tmp/fake_claude_expert.txt") and T("expert-note").count()==0)
    T("chat-set-btn").click(); pg.wait_for_timeout(300); T("toc-plan").click(); pg.wait_for_timeout(500)
    ok("stricter checks on research is a switch, on to start, marked recommended", T("set-strict").is_checked() and "recommended" in T("settings").inner_text().lower() and "relying on the AI being truthful" in T("settings").inner_text())
    T("set-expert").check(); pg.wait_for_timeout(200); T("settings-close").click(); pg.wait_for_timeout(900)
    ok("switching it on at the finding step calls the expert, and the chart says so while it works", "An expert is looking into" in T("expert-note").inner_text() and "What already exists" in T("expert-note").inner_text())
    pg.screenshot(path=D+"/working.png")
    say("meanwhile, another question")
    ok("the talk carries on while the expert works", "another question" in args())
    pg.wait_for_timeout(4500)
    x=open("/tmp/fake_claude_expert.txt").read()
    ok("the expert is a separate agent with its own instructions, not the planner's drawing rules", "You are a senior professional" in x and "Deeper, not bigger" in x and "CHART:" not in x)
    ok("it is told the project and the step, and may search the web and open pages and nothing else", "What already exists" in x and "WebSearch,WebFetch" in x and "--strict-mcp-config" in x)
    ok("when it is done the note on the chart goes away", T("expert-note").count()==0)
    pg.mouse.click(700, 120); pg.wait_for_timeout(400)   # the line is about the whole plan, so look at that conversation
    said=[t for t in T("msg-ai").all_inner_texts() if "An expert looked into" in t]; last=said[-1] if said else ""; ok("that line appears once", len(said)==1)
    ok("the chat gets one line saying the findings are on the scratch pad", "An expert looked into" in last and "scratch pad" in last and "count how many orders" not in last)
    ok("and says how many sources did not check out", "2 of them did not check out" in last)
    T("btn-scratch").click(); pg.wait_for_timeout(700)
    f=T("expert-find")
    ok("the findings are on the scratch pad under the step's name", f.count()==1 and "Expert findings: What already exists" in f.inner_text() and "count how many orders are lost" in f.inner_text())
    ok("each source it cited is listed as a link that opens the page", T("source-link-1").get_attribute("href")=="http://127.0.0.1:4521/guide.html" and T("source-link-1").get_attribute("target")=="_blank" and f.locator(".sources li").count()==3)
    ok("a source whose page opens and holds the quote is marked good", "quoted words are on the page" in T("source-state-1").inner_text() and "good" in T("source-1").get_attribute("class"))
    ok("a source whose page opens but does not hold the quote is marked", "were not found" in T("source-state-2").inner_text() and "warn" in T("source-2").get_attribute("class"))
    ok("a source that does not open is marked", "Did not open" in T("source-state-3").inner_text() and "404" in T("source-state-3").inner_text() and "bad" in T("source-3").get_attribute("class"))
    ok("a number the findings point to with no source behind it is called out", "[4]" in T("source-missing").inner_text() and "unproven" in T("source-missing").inner_text())
    ok("a source it listed but never used is left out", "Never mentioned above" not in f.inner_text())
    ok("it says the addresses were opened from your computer", "opened and each quote looked for" in T("source-note").inner_text())
    pg.screenshot(path=D+"/findings.png")
    say("what did the expert find?"); a=args()
    ok("the planner is given the findings and told which sources failed", "Expert findings:" in a and "count how many orders are lost" in a and "did not open: do not rely on it" in a and "keep its source number" in a)
    n=len([e for e in ev() if e["type"]=="note.add"]); say("go on"); pg.wait_for_timeout(1500)
    ok("the expert is called once for a step, not again", len([e for e in ev() if e["type"]=="note.add"])==n==1)
    pg.reload(); pg.wait_for_timeout(3500); T("btn-scratch").click() if T("expert-find").count()==0 else None; pg.wait_for_timeout(600)
    ok("the findings are still there after reopening", T("expert-find").count()==1 and T("source-link-1").count()==1)
    ok("no page errors", not errs); print(errs[:2])
    b.close()
finally: srv.terminate()
# with stricter checks off, nothing is opened; from another device the expert needs the passcode
env2=dict(env, PORT="4507", LOG_FILE=D+"/r2/record.ndjson", FAKE_EXPERT_WAIT="0"); s2=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env2,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
env3=dict(env2, PORT="4508", TREAT_ALL_AS_REMOTE="1", LOG_FILE=D+"/r3/record.ndjson"); s3=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env3,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
env4=dict(env2, PORT="4509", LOG_FILE=D+"/r4/record.ndjson"); env4.pop("SOURCES_ALLOW_LOCAL"); s4=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env4,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
try:
    import urllib.request
    def post(port, body):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{port}/api/expert", data=json.dumps(body).encode(), headers={"content-type":"application/json"}), timeout=60))
        except Exception as e: return {"code": getattr(e,"code",0)}
    r=post(4507, {"cards":"1. Bakery app","name":"What already exists","what":"x","strict":False})
    ok("with stricter checks off the sources come back unchecked", r.get("ok") and r["checked"] is False and all(s["state"]=="unchecked" for s in r["sources"]))
    ok("from another device the expert needs the passcode", post(4508, {"cards":"x","name":"y","what":"z"}).get("code")==401)
    r=post(4509, {"cards":"1. Bakery app","name":"What already exists","what":"x"})
    ok("the check refuses to open addresses on this computer or the home network", r.get("ok") and all(s["state"]=="bad" and "not a public web address" in s.get("why","") for s in r["sources"]))
finally: s2.terminate(); s3.terminate(); s4.terminate(); web.shutdown()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
