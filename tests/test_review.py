# Outside reviewers: a separate fresh agent checks the plan at the review steps; the planner never reviews its own work.
import subprocess, time, os, json, urllib.request
from playwright.sync_api import sync_playwright
# the skills that ask, reword and re-check have their own tests in app/test; here they start switched off, like Spec Kit
os.environ["SEED_SWITCHES"]="no_kit,no_vague,no_vague_check,no_reframe,no_sharpen"
R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
u=subprocess.run(["node","tests/review_unit.mjs"],capture_output=True,text=True); print(u.stdout.strip())
ok("the review reader passes its own checks", u.returncode==0 and "0 failed" in u.stdout)
LOGF="/tmp/hmh-4332.ndjson"; BL="/tmp/tf-backend-4332.ndjson"; BADF="/tmp/tf-bad-review.txt"
for f in (LOGF,BL,BADF,"/tmp/fake_claude_review.txt"):
    if os.path.exists(f): os.remove(f)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4332", LOG_FILE=LOGF, BACKEND_LOG=BL, MEMORY_DIR="/tmp/tf-mem-4332", FAKE_REVIEW_FILE=BADF)
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
events=lambda: [json.loads(l) for l in open(LOGF) if l.strip()]
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={"width":1500,"height":900}); pg=cx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4332/"); pg.wait_for_timeout(2200)
    T=lambda s: pg.locator(f'[data-testid="{s}"]')
    def say(t,wait=2600): T("chat-input").fill(t); T("chat-send").click(); pg.wait_for_timeout(wait)
    def wait_for_review(step):
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            if any(e.get("type") == "planning.review" and e.get("step") == step for e in events()):
                return
            pg.wait_for_timeout(100)
        raise AssertionError(f"No review recorded for step {step}")
    say("take me to hard questions"); say("say my idea back"); say("yes")   # the plan stays at step 3 until the person agrees to the summary
    say("take me to second opinion", 3500)
    wait_for_review(11)
    T("msg-ai").filter(has_text="An outside reviewer checked the plan").last.wait_for()
    rv=[e for e in events() if e.get("type")=="planning.review"]
    ok("reaching the review step starts an outside review by itself", len(rv)==1 and rv[0]["step"]==11 and rv[0]["kind"]=="second")
    a=open("/tmp/fake_claude_review.txt").read()
    ok("the reviewer is a fresh agent: no earlier conversation is handed to it", "--resume" not in a)
    ok("...with its own instructions, not the planner's", "You are an outside reviewer" in a and "You can draw on the flowchart" not in a)
    ok("...and no tools: it can only read", "--tools\n\n" in a)
    ok("...given the plan and the standard to check against", "What to check it against" in a and "Your idea" in a)
    ok("the review is recorded with its verdict and who did it", rv[0]["yes"] and rv[0]["verdict"]=="revise" and rv[0]["by"]=="claude-haiku-5-5")
    msgs=" ".join(T("msg-ai").all_inner_texts())
    ok("the chat says an outside reviewer checked it, and the verdict", "An outside reviewer checked the plan" in msgs and "Verdict: revise" in msgs and "1 of them serious" in msgs)
    notes=[e for e in events() if e.get("type")=="note.add" and e.get("kind")=="review"]
    ok("the issues go on the scratch pad, each with how serious and what could be done", len(notes)==1 and notes[0]["issues"][0]["bad"]=="serious" and "Connect it" in notes[0]["issues"][0]["options"])
    say("what did they find?")
    a=open("/tmp/fake_claude_args.txt").read()
    ok("the planner is told not to review it itself", "Do not review it yourself" in a)
    ok("...and is handed the outside review to walk through", "Outside review:" in a and "has nothing leading into it" in a and "is done (verdict: revise)" in a)
    ok("the review step is not started twice", len([e for e in events() if e.get("type")=="planning.review"])==1)
    if not T("review-note").count():
        T("btn-scratch").click()
    T("review-note").wait_for()
    ok("the scratch pad shows the review with its verdict", T("review-note").count()==1 and "Verdict: revise" in T("review-note").inner_text() and "had not seen the conversation" in T("review-note").inner_text())
    # a reviewer that does not answer in a checkable form: the check is marked as not done, and nothing fills the gap
    open(BADF,"w").write('{"type":"result","is_error":false,"result":"Looks great to me, well done!","session_id":"s","usage":{"input_tokens":1,"output_tokens":5}}')
    pg.goto("http://127.0.0.1:4332/"); pg.wait_for_timeout(2200)
    say("take me to the last check", 3500)
    wait_for_review(18)
    T("msg-ai").filter(has_text="This check has not been done").last.wait_for()
    rv=[e for e in events() if e.get("type")=="planning.review" and e.get("step")==18]
    ok("a reviewer that rambles does not count as a review", len(rv)==1 and rv[0]["yes"] is False and "form that can be checked" in rv[0]["why"])
    msgs=" ".join(T("msg-ai").all_inner_texts())
    ok("the person is told plainly the check was not done", "This check has not been done" in msgs and "I will not review my own work in its place" in msgs)
    say("so is it ready?")
    a=open("/tmp/fake_claude_args.txt").read()
    ok("the planner is told it could not be run and not to do it itself", "could not be run" in a and "Do not do it yourself in its place" in a)
    bn=[json.loads(l) for l in open(BL) if l.strip()]
    ok("the back-end notes hold both reviews, one good and one failed", any(x["what"]=="review" and x["ok"] and x.get("verdict")=="revise" for x in bn) and any(x["what"]=="review" and not x["ok"] for x in bn))
    ok("no page errors", not errs)
    b.close()
finally:
    srv.terminate()
print(f"\n{sum(R)}/{len(R)} passed")
