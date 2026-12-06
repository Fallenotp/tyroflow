import subprocess, time, os, json, shutil
from playwright.sync_api import sync_playwright
D="/tmp/hmh-n5"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4414", LOG_FILE=D+"/record.ndjson", ARCHIFY_BIN=os.environ.get("ARCHIFY_BIN","/home/claude/refs/archify/archify/bin/archify.mjs"))
srv = subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1500,"height":880}, color_scheme="dark"); pg.set_default_timeout(8000); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.goto("http://127.0.0.1:4414/"); pg.wait_for_timeout(3300); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    # ---- decision box
    T("add-box").click(); pg.wait_for_timeout(600); T("edit-New idea").click(); pg.wait_for_timeout(300); T("edit-name").fill("Good enough?"); T("edit-name").press("Enter"); pg.wait_for_timeout(300)
    T("edit-shape").select_option("decision"); pg.wait_for_timeout(400); pg.keyboard.press("Escape")
    ok("a step can be turned into a yes-or-no question, drawn as a diamond", T("box-Good enough?").get_attribute("data-shape")=="decision" and "polygon" in pg.evaluate("""getComputedStyle(document.querySelector('.box.decision'),'::after').clipPath"""))
    T("chat-input").fill("add a yes or no check after questions"); T("chat-send").click(); pg.wait_for_timeout(2200)
    ok("the AI can add a decision too", T("box-Enough answers?").get_attribute("data-shape")=="decision")
    pg.reload(); pg.wait_for_timeout(3500); ok("both are still diamonds after reopening", T("box-Good enough?").get_attribute("data-shape")=="decision" and T("box-Enough answers?").get_attribute("data-shape")=="decision")
    pg.wait_for_timeout(1800); f=json.load(open(D+"/plans/first.workflow.json")); ok("in the Archify file a decision carries the decision mark", [n["icon"] for n in f["nodes"] if n["label"]=="Enough answers?"]==["decision"])
    # ---- status + checklist in Details
    T("btn-chat").click(); T("btn-extra2").click(); pg.wait_for_timeout(1400); T("box-Questions").click(); pg.wait_for_timeout(500)
    ok("the checklist the AI wrote is on the step", "Ask who it is for" in T("checks").inner_text() and "0 of 2 done" in T("details").inner_text())
    T("check-input").fill("Write the answers down"); T("check-input").press("Enter"); pg.wait_for_timeout(300)
    T("checks").locator("input").first.check(); pg.wait_for_timeout(300); ok("you can add to the checklist and tick things off", "1 of 3 done" in T("details").inner_text() and T("checks").locator("li.done").count()==1)
    T("checks").locator("li button").last.click(); pg.wait_for_timeout(300); ok("and remove an item", T("checks").locator("li").count()==2)
    T("status-doing").click(); pg.wait_for_timeout(400); ok("marking a step In progress shows on its box", T("box-Questions").get_attribute("data-status")=="doing" and T("status-Questions").count()==1)
    T("status-done").click(); pg.wait_for_timeout(400); ok("marking it Done shows a tick on its box", T("box-Questions").get_attribute("data-status")=="done" and "done" in T("status-Questions").get_attribute("class"))
    # ---- step list: progress, branches, centre on close
    T("steps-btn").click(); pg.wait_for_timeout(500)
    ok("the step list counts what is done", "1 of 8 done" in T("steps-progress").inner_text() and T("stepnum-Questions").inner_text()=="✓")
    nums=[x.inner_text() for x in pg.locator(".step-row .num").all()]
    ok("where the plan splits, the list says so and letters the branches (3a, 3b)", T("branch-note").count()>=1 and "3a" in nums and "3b" in nums)
    ok("a box with no lines is listed last, as not connected yet", T("loose-note").count()==1 and pg.locator(".step-row").last.inner_text().split("\n")[1]=="Good enough?" and nums[0]=="1")
    T("steprow-Questions").click(); pg.wait_for_timeout(500); ok("a step that branches lists where the plan can go from it", "can go 2 ways" in T("splits").inner_text() and "Enough answers?" in T("splits").inner_text() and "Steps" in T("splits").inner_text())
    pg.screenshot(path="s18_list.png")
    T("steps-close").click(); pg.wait_for_timeout(1200); cb=T("pane-canvas").bounding_box()
    names=["Your idea","Questions","Steps","Build a step","Check it","Working app","Good enough?","Enough answers?"]
    ok("closing the list with the X centres the whole chart again", all(cb["x"]-2<=T(f"box-{n}").bounding_box()["x"] and T(f"box-{n}").bounding_box()["x"]+T(f"box-{n}").bounding_box()["width"]<=cb["x"]+cb["width"]+2 and T(f"box-{n}").bounding_box()["y"]>cb["y"] for n in names))
    # ---- history
    T("btn-plans").click(); T("open-history").click(); pg.wait_for_timeout(400); h=T("history").inner_text()
    ok("History lists what happened in plain words, newest first", 'Marked a step done' in h and 'Added the step "Enough answers?"' in h and 'Renamed a step to "Good enough?"' in h and h.index("Marked a step done")<h.index("Renamed a step"))
    n0=pg.locator(".box").count(); row=pg.locator('[data-testid="history-row"]', has_text='Added the step "Enough answers?"'); row.locator('[data-testid="history-undo"]').click(); pg.wait_for_timeout(1500)
    ok("Go back to before this takes the chart back to that point", T("box-Enough answers?").count()==0 and T("box-Good enough?").count()==1 and pg.locator(".box").count()==n0-1)
    T("history-forward").click(); pg.wait_for_timeout(1500); ok("Bring it all back puts it forward again", T("box-Enough answers?").count()==1)
    T("history-back").click(); T("btn-plans").click(); pg.wait_for_timeout(300)
    # ---- picture
    T("btn-plans").click(); pg.wait_for_timeout(300)
    with pg.expect_download(timeout=20000) as dl: T("save-picture").click()
    path=dl.value.path(); from PIL import Image; im=Image.open(path)
    ok("Save the chart as a picture downloads a PNG of the chart", dl.value.suggested_filename=="Sample plan.png" and im.size[0]>800 and im.size[1]>500)
    px=im.convert("RGB").resize((200,120)); cols=len(set(px.getdata())); ok("the picture really shows the chart (not a blank image)", cols>40)
    shutil.copy(path,"s18_chart_export.png")
    pg.screenshot(path="s18_details.png"); b.close(); ok("no page errors", not errs)
    if errs: print(errs[:3])
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
