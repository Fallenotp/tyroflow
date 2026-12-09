"""A step carries its kind and its area: from the AI, from you, in colour, in a band, and after a reload."""
import subprocess, time, os, shutil, sys
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D="/tmp/tyro-kind"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.join(ROOT,"tests/fake_claude.sh"), PORT="4516", LOG_FILE=D+"/record.ndjson")
srv=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
res=[]
def ok(name,c): res.append(bool(c)); print(("ok   " if c else "FAIL ")+name)
args=lambda: open("/tmp/fake_claude_args.txt").read()
rec=lambda: open(D+"/record.ndjson").read()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1500,"height":900}); pg.set_default_timeout(9000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4516/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    def chat():
        if T("chat-input").count()==0: T("btn-chat").click(); pg.wait_for_timeout(400)
    say=lambda t: (chat(), T("chat-input").fill(t), T("chat-send").click(), pg.wait_for_timeout(2800))
    cls=lambda n: T("box-"+n).get_attribute("class") or ""
    lane=lambda n: T("box-"+n).get_attribute("data-lane") or ""
    bands=lambda: [x.strip() for x in pg.locator('[data-testid="band"]').all_inner_texts()]
    colour=lambda n: T("box-"+n).evaluate("e=>getComputedStyle(e).backgroundColor")
    say("add a sign-in screen")
    a=args()
    ok("the AI is told a new step says its kind and its area", '"kind" is one of frontend' in a and '"area" is a short plain name' in a)
    ok("the AI's step shows as front end", "kind-frontend" in cls("Sign-in screen"))
    ok("and sits in the area it named", lane("Sign-in screen")=="What you see")
    ok("a kind written in plain words is understood", "kind-database" in cls("Accounts") and lane("Accounts")=="What is kept")
    ok("the two kinds are different colours", colour("Sign-in screen")!=colour("Accounts"))
    T("fit").click(); pg.wait_for_timeout(900)
    ok("each area is drawn as a band with its name", "What you see" in bands() and "What is kept" in bands())
    pg.reload(); pg.wait_for_timeout(3500)
    ok("kind and area are still there after a reload", "kind-frontend" in cls("Sign-in screen") and lane("Sign-in screen")=="What you see" and "kind-database" in cls("Accounts"))
    # the AI is shown them on the cards
    say("hello"); a=args()
    ok("the cards the AI reads say each step's kind and area", 'Sign-in screen (front end, area "What you see")' in a and 'Accounts (data, area "What is kept")' in a)
    # the AI changes them on a step that is already there
    say("make accounts a safety step")
    ok("the AI can change the kind and area of a step", "kind-security" in cls("Accounts") and lane("Accounts")=="What you see")
    # by hand
    if T("btn-chat").get_attribute("aria-pressed")=="true": T("btn-chat").click(); pg.wait_for_timeout(400)
    T("fit").click(); pg.wait_for_timeout(800); T("add-box").click(); pg.wait_for_timeout(800)
    ok("your own new step starts as Outside", "kind-external" in cls("New idea"))
    T("fit").click(); pg.wait_for_timeout(700); T("box-New idea").dblclick(); pg.wait_for_timeout(800)
    ok("the edit card has Kind and Area", T("edit-kind").is_visible() and T("edit-area").is_visible())
    plain=colour("New idea"); T("edit-kind").select_option("cloud"); pg.wait_for_timeout(500)
    T("edit-area").fill("What runs behind"); T("edit-area").blur(); pg.wait_for_timeout(600)
    ok("choosing a kind recolours your step", "kind-cloud" in cls("New idea") and colour("New idea")!=plain)
    ok("typing an area puts it in that area", lane("New idea")=="What runs behind")
    ok("both are written down", '"kind":"cloud"' in rec() and '"area":"What runs behind"' in rec())
    ok("areas already in the plan are offered", pg.locator('datalist option[value="What you see"]').count()>=1)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
    if T("drop-close").count(): T("drop-close").first.click(); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_timeout(3500)
    ok("your choices are still there after a reload", "kind-cloud" in cls("New idea") and lane("New idea")=="What runs behind")
    # clearing the area
    T("fit").click(); pg.wait_for_timeout(700); T("box-New idea").dblclick(); pg.wait_for_timeout(800); T("edit-area").fill(""); T("edit-area").blur(); pg.wait_for_timeout(600)
    ok("emptying the area takes the step out of it", lane("New idea")=="")
    if T("drop-close").count(): T("drop-close").first.click(); pg.wait_for_timeout(300)
    # the panel and the key
    T("fit").click(); pg.wait_for_timeout(700); T("box-Sign-in screen").click(); pg.wait_for_timeout(1200)
    t=T("details-kind").inner_text(); ok("the step's panel says its kind and area", "Front end" in t and "What you see" in t)
    T("details-close").click(); pg.wait_for_timeout(500)
    T("key").click(); pg.wait_for_timeout(400); k=T("mapkey").inner_text()
    ok("the key explains every colour in plain words", all(w in k for w in ["Front end: what people see","Back end","Data: where things are kept","Online service","Safety","Outside"]))
    pg.screenshot(path=D+"/kind.png")
    ok("no page errors", not errs); print(errs[:2])
finally:
    srv.kill()
print(f"\n{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
