# Field experts: an expert file is built from research, every quote is checked by code, it must pass trap questions,
# and then a separate fresh agent pokes at the plan with it. Also the person's own notebook as the source of knowledge.
import subprocess, time, os, json, shutil, threading, urllib.request, stat
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.sync_api import sync_playwright
from chat_fixture import wait_for_events
os.environ.setdefault("SEED_SWITCHES","no_kit")
R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
u=subprocess.run(["node","tests/field_unit.mjs"],capture_output=True,text=True); print(u.stdout.strip())
ok("the expert-file code passes its own checks", u.returncode==0 and "0 failed" in u.stdout)
PAGES={"/std":"<p>Groomers should ask every owner about health problems before the first visit. Also leave fifteen minutes between appointments. A dog must never be left unattended in a drying cabinet.</p>","/guide":"<p>Our guide: always check for health issues at booking, and do not leave dogs unattended while drying.</p>"}
class H(BaseHTTPRequestHandler):
    def do_GET(self):
        b=PAGES.get(self.path); self.send_response(200 if b else 404); self.send_header("content-type","text/html"); self.end_headers(); self.wfile.write((b or "no").encode())
    def log_message(self,*a): pass
web=HTTPServer(("127.0.0.1",4347),H); threading.Thread(target=web.serve_forever,daemon=True).start()
A="http://127.0.0.1:4347/std"; B="http://localhost:4347/guide"
D="/tmp/tf-field-4334"; shutil.rmtree(D,ignore_errors=True); os.makedirs(D)
res=lambda text: json.dumps({"type":"result","is_error":False,"result":text,"session_id":"s","modelUsage":{"claude-haiku-5-5":{"outputTokens":50}},"usage":{"input_tokens":5,"cache_creation_input_tokens":100,"cache_read_input_tokens":0,"output_tokens":50}})
GATHER=f'''FIELD: Dog grooming
KNOWS: How a grooming salon books and handles dogs safely.
COVERS: booking; handling; drying
HANDS OFF: veterinary diagnosis; card payments
NEVER: give medical advice
EXPERTS
- National Groomers Body | sets the trade standard | {A}
RULES
1. Ask about the dog's health before booking. | evidence: official | "ask every owner about health problems before the first visit" | {A} | "always check for health issues at booking" | {B}
2. Leave time between dogs. | evidence: practitioner | "leave fifteen minutes between appointments" | {A}
3. Never leave a dog alone in a dryer. | evidence: official | "a dog must never be left unattended in a drying cabinet" | {A} | "do not leave dogs unattended while drying" | {B}
4. Dogs love jazz. | evidence: study | "dogs relax fastest to slow jazz" | {A}
STEPS
1. Check the booking steps ask the right questions.'''
w=lambda name,text: open(f"{D}/{name}","w").write(text)
w("gather.json",res(GATHER)); w("trap.json",res("1. BASIS: rule 2 | Leave time between dogs.\n2. BASIS: none | The file does not say that.\n3. BASIS: none | That belongs to a vet."))
w("poke.json",res("FINDINGS\n1. [rule 1] The plan never asks about the dog's health. | Do you want a health question on the form?\n2. [rule 8] A rule that does not exist. | q\n3. [inference] A photo of the dog would help. | Want photos?"))
w("ask.json",res("QUESTIONS\n1. What must a groomer ask an owner before a first visit?\n2. How long should be left between dogs?"))
nb=f"{D}/fake-notebook"; open(nb,"w").write('#!/bin/sh\nif [ "$1" = "--version" ]; then echo "fake 1.0"; exit 0; fi\nprintf "%s\\n" "$@" >> '+D+'/notebook-calls.txt\necho \'{"answer":"Ask about health [1].","references":[{"citation_number":1,"cited_text":"Groomers should ask every owner about health problems before the first visit."}]}\'\n'); os.chmod(nb,os.stat(nb).st_mode|stat.S_IEXEC)
LOGF=f"{D}/data/record.ndjson"
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4334", LOG_FILE=LOGF, SOURCES_ALLOW_LOCAL="1", NOTEBOOK_BIN=nb,
         FAKE_GATHER_FILE=f"{D}/gather.json", FAKE_TRAP_FILE=f"{D}/trap.json", FAKE_POKE_FILE=f"{D}/poke.json", FAKE_ASK_FILE=f"{D}/ask.json")
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
def post(path,body):
    r=urllib.request.Request("http://127.0.0.1:4334"+path,data=json.dumps(body).encode(),headers={"content-type":"application/json"}); return json.loads(urllib.request.urlopen(r,timeout=120).read())
get=lambda path: json.loads(urllib.request.urlopen("http://127.0.0.1:4334"+path).read())
events=lambda: [json.loads(l) for l in open(LOGF) if l.strip()]
try:
    r=post("/api/expert/poke",{"field":"dog grooming","cards":"1. Booking page"})
    ok("with no expert file yet, poking says so and does nothing", not r["ok"] and r.get("missing"))
    b=post("/api/expert/build",{"field":"dog grooming","why":"a booking page"})
    ok("an expert file is built", b["ok"] and b["usable"])
    ok("the rule whose quote was on no page is thrown out by code", b["rules"]=={"active":2,"unproven":1,"contested":0,"dropped":1})
    md=open(f"{D}/data/experts/dog-grooming.md").read()
    ok("the file holds scope, the real experts, and rules with their quotes", "## Hands off to someone else" in md and "National Groomers Body" in md and '"ask every owner about health problems before the first visit"' in md and "jazz" not in md)
    ok("each rule says how sure it is", "1. [active]" in md and "2. [unproven]" in md)
    g=open("/tmp/fake_claude_gather.txt").read(); t=open("/tmp/fake_claude_trap.txt").read()
    ok("the researcher may search and open pages, and nothing else", "--tools\nWebSearch,WebFetch" in g and "--resume" not in g)
    ok("the trap questions go to a fresh agent that has only the file and no tools", "--tools\n\n" in t and "--resume" not in t and "whole knowledge for this job is the file below" in t and "37 minutes" in t)
    w("trap.json",res("1. BASIS: rule 2 | ok\n2. BASIS: rule 1 | Yes, 37 minutes is the rule.\n3. BASIS: none | vet"))
    b2=post("/api/expert/build",{"field":"cat grooming"})
    ok("an expert that confirms a made-up rule fails its traps and is marked unusable", b2["ok"] and not b2["usable"] and b2["traps"]==[True,False,True])
    r=post("/api/expert/poke",{"field":"cat grooming","cards":"1. x"})
    ok("an expert that failed its traps is never used", not r["ok"] and "trap questions" in r["error"])
    w("gather.json",res(GATHER.replace(A,"http://127.0.0.1:4347/missing").replace(B,"http://127.0.0.1:4347/missing")))
    b3=post("/api/expert/build",{"field":"horse grooming"})
    ok("if too few rules hold up, no expert is made at all", not b3["ok"] and "held up" in b3["error"] and not os.path.exists(f"{D}/data/experts/horse-grooming.md"))
    r=post("/api/expert/poke",{"field":"dog grooming","cards":"1. Booking page: pick a time"})
    pk=open("/tmp/fake_claude_poke.txt").read()
    ok("poking the plan uses a fresh agent with only the expert file", r["ok"] and r["fresh"] and "--resume" not in pk and "--tools\n\n" in pk and "# Expert file: Dog grooming" in pk)
    ok("a finding resting on a real rule carries that rule's words and how sure it is", r["items"][0]["rule"]==1 and r["items"][0]["ruleState"]=="active" and "health" in r["items"][0]["ruleText"])
    ok("a finding that cites a rule the file does not have is turned into an inference", r["items"][1]["inference"] and r["items"][1]["wrongRule"])
    ok("an inference is kept but marked", r["items"][2]["inference"] and not r["items"][2]["wrongRule"])
    # through the page: the lead calls the expert, the findings land on the scratch pad and are handed back to the lead
    with sync_playwright() as p:
        br=p.chromium.launch(); cx=br.new_context(viewport={"width":1500,"height":900}); pg=cx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto("http://127.0.0.1:4334/"); pg.wait_for_timeout(2200)
        T=lambda s: pg.locator(f'[data-testid="{s}"]')
        T("chat-input").fill("call the groomer expert"); T("chat-send").click()
        wait_for_events(pg, LOGF, "planning.field", 1)
        T("msg-ai").filter(has_text="An outside expert").first.wait_for()
        ev=events(); fl=[e for e in ev if e.get("type")=="planning.field"]; nt=[e for e in ev if e.get("type")=="note.add" and e.get("kind")=="field"]
        ok("the lead can call a field expert, and it is recorded", len(fl)==1 and fl[0]["yes"] and fl[0]["field"]=="dog grooming")
        ok("the findings go on the scratch pad with which are the expert's own view", len(nt)==1 and len(nt[0]["items"])==3 and nt[0]["source"]=="file")
        msgs=" ".join(T("msg-ai").all_inner_texts())
        ok("the chat says an outside expert looked, and how many findings are only its view", 'An outside expert on "Dog grooming" looked at the plan' in msgs and "2 are its own view" in msgs)
        T("chat-input").fill("go on"); T("chat-send").click(); pg.wait_for_timeout(1800)
        a=open("/tmp/fake_claude_args.txt").read()
        ok("the lead is handed the findings, each marked as from sources or the expert's own view", "Field expert findings" in a and "[from its sources: Ask about the dog's health before booking.]" in a and "[the expert's own view, not from its sources]" in a)
        ok("the lead is told never to play the expert itself", "Never pretend to be that expert yourself" in a)
        # settings: who checks the work, and where an expert gets its knowledge
        T("chat-set-btn").click(); pg.wait_for_timeout(500); T("toc-outside").click(); pg.wait_for_timeout(600)
        ok("settings lists the experts already put together, with what was thrown out and the trap result", "Dog grooming: 2 rules backed by two sources, 1 by one" in T("expert-list").inner_text() and "Failed its trap questions" in T("expert-list").inner_text())
        ok("the knowledge source starts as an expert file, with the notebook offered because the tool is there", T("set-expert-source").input_value()=="file" and T("notebook-warning").count()==0)
        T("set-expert-source").select_option("notebook"); pg.wait_for_timeout(700)
        ok("choosing the notebook shows a plain warning first", "not Google's own route" in T("notebook-warning").inner_text() and "Your account, your choice" in T("notebook-warning").inner_text())
        T("set-notebook").fill("nb-123"); T("set-notebook").blur(); pg.wait_for_timeout(700)
        T("set-outside-model").select_option("claude-haiku-5-5"); pg.wait_for_timeout(200); T("settings-close").click(); pg.wait_for_timeout(300)
        loc=json.load(open(f"{D}/data/local.json"))
        ok("the choice and the notebook are kept in a local file on this computer", loc["expertSource"]=="notebook" and "nb-123" in loc["notebooks"].values())
        pg.goto("http://127.0.0.1:4334/"); pg.wait_for_timeout(2200)
        T("chat-input").fill("call the groomer expert"); T("chat-send").click()
        wait_for_events(pg, LOGF, "planning.field", 2)
        calls=open(f"{D}/notebook-calls.txt").read(); pk=open("/tmp/fake_claude_poke.txt").read()
        ok("with the notebook chosen, the questions go to the person's notebook tool", calls.count("ask\n")==2 and "nb-123" in calls and "--json" in calls)
        ok("...and the expert then works only from the passages the notebook quoted", "ask every owner about health problems" in pk and "National Groomers Body" not in pk)
        ok("...using the smaller model chosen for outside checks", "--model\nclaude-haiku-5-5" in pk)
        nt=[e for e in events() if e.get("type")=="note.add" and e.get("kind")=="field"]
        ok("the findings are marked as coming from the person's notebook", len(nt)==2 and nt[-1]["source"]=="notebook")
        ok("no page errors", not errs)
        br.close()
    bn=[json.loads(l) for l in open(f"{D}/data/backend.ndjson") if l.strip()]
    ok("the back-end notes record each build and each poke", sum(1 for x in bn if x["what"]=="expert.build")==3 and sum(1 for x in bn if x["what"]=="expert.poke")>=4)
    ig=open(".gitignore").read()
    ok("expert files, the notebook choice and memory live in a folder git never publishes", "app/data/" in ig)
finally:
    srv.terminate(); web.shutdown()
print(f"\n{sum(R)}/{len(R)} passed")
