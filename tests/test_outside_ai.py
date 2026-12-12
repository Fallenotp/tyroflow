# A different AI for the checking: the person picks it in Settings, the app says why, and the reviewer is then that AI.
import subprocess, time, os, json
from playwright.sync_api import sync_playwright
os.environ.setdefault("SEED_SWITCHES","no_kit")
R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
FIXTURES=os.environ.get("FAKE_FIXTURE_DIR", "/tmp")
LOGF=os.path.join(FIXTURES,"hmh-4338.ndjson"); BL=os.path.join(FIXTURES,"tf-backend-4338.ndjson")
for f in (LOGF,BL,os.path.join(FIXTURES,"fake_claude_review.txt"),os.path.join(FIXTURES,"fake_codex_args.txt")):
    if os.path.exists(f): os.remove(f)
with open(LOGF, "w") as f:
    f.write(json.dumps({"type":"planning.step", "plan":"first", "step":10, "t":1})+"\n")
    f.write(json.dumps({"type":"planning.gate", "plan":"first", "t":2})+"\n")
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), CODEX_BIN=os.path.abspath("tests/fake_codex.sh"), PORT=os.environ.get("TYROFLOW_TEST_PORT", "4338"), LOG_FILE=LOGF, BACKEND_LOG=BL, MEMORY_DIR=os.path.join(FIXTURES,"tf-mem-4338"))
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
events=lambda: [json.loads(l) for l in open(LOGF) if l.strip()]
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={"width":1500,"height":900}); pg=cx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{env['PORT']}/", wait_until="commit", timeout=90000); pg.wait_for_timeout(2200)
    T=lambda s: pg.locator(f'[data-testid="{s}"]')
    def say(t,wait=2600): T("chat-input").fill(t); T("chat-send").click(); pg.wait_for_timeout(wait)
    T("chat-set-btn").click(); pg.wait_for_timeout(900)
    sel=T("set-outside-model"); opts=sel.locator("option").all_inner_texts()
    ok("Settings lists the different AI found on this computer", any("Codex" in o and "different AI" in o for o in opts))
    ok("the default finds a checker automatically", sel.input_value()=="" and any("Choose automatically" in o for o in opts))
    ok("a line says a different AI is best", "A different AI is best for the checking." in T("settings").inner_text())
    ok("the reason is closed until asked for", T("outside-why").count()==0)
    T("outside-why-btn").click(); pg.wait_for_timeout(200)
    why=T("outside-why").inner_text()
    ok("the info button explains why in plain words", "go easy on work that came from its own kind" in why and "different maker" in why)
    ok("...and points to a study that can be opened", T("outside-why").locator("a").get_attribute("href")=="https://arxiv.org/abs/2504.03846")
    T("outside-why-btn").click(); pg.wait_for_timeout(200); ok("pressing it again closes the reason", T("outside-why").count()==0)
    sel.select_option("tool:codex"); pg.wait_for_timeout(300)
    ok("the choice is remembered", pg.evaluate("localStorage.getItem('tyroflow.outsideModel')") in ("tool:codex",'"tool:codex"'))
    T("settings-close").click(); pg.wait_for_timeout(300)
    say("take me to second opinion", 4000)
    rv=[e for e in events() if e.get("type")=="planning.review"]
    ok("the review is done by the different AI", len(rv)==1 and rv[0]["yes"] and rv[0]["by"]=="Codex" and rv[0]["verdict"]=="revise")
    ok("the planner's own AI was not asked to review", not os.path.exists(os.path.join(FIXTURES,"fake_claude_review.txt")))
    a=open(os.path.join(FIXTURES,"fake_codex_args.txt")).read()
    ok("the different AI gets the reviewer's instructions and the plan", "You are an outside reviewer" in a and "What to check it against" in a and "Your idea" in a)
    ok("...is started fresh, read-only, in an empty folder", "--ephemeral" in a and "read-only" in a and "tyroflow-check-" in a and "resume" not in a)
    notes=[e for e in events() if e.get("type")=="note.add" and e.get("kind")=="review"]
    ok("its findings land on the scratch pad", len(notes)==1 and "who pays for the flour" in json.dumps(notes[0]["issues"]))
    ok("no page errors", not errs)
    b.close()
finally:
    srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
