import json, os, subprocess, tempfile, time
from playwright.sync_api import sync_playwright
from fresh_app import serve
srv, url = serve(); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome"); cx=b.new_context(viewport={"width":1400,"height":850}, color_scheme="dark"); pg=cx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(2000)
    ok("bar shows a Plan button", pg.locator('[data-testid="btn-extra1"]').inner_text()=="Plan")
    pg.click('[data-testid="btn-chat"]'); pg.click('[data-testid="btn-extra1"]'); pg.wait_for_timeout(1500)
    P='[data-testid="plan"]'
    ok("Plan button opens the written plan beside the chart", pg.locator(P).is_visible() and pg.locator('[data-testid="chart"]').is_visible())
    ok("one title", pg.locator(P+' h1').count()==1)
    h2=pg.locator(P+' h2').all_inner_texts()
    ok("laid out as a document: Context, Overview, then the stages", h2==["Context","Overview","Stage 1: Planning","Stage 2: Building"])
    ok("overview lists the 6 steps in order", pg.locator(P+' ol li').count()==6 and pg.locator(P+' ol li').nth(0).inner_text().startswith("Your idea"))
    h3=pg.locator(P+' h3').all_inner_texts()
    ok("each step is its own heading, numbered in order", h3==["1. Your idea","2. Questions","3. Steps","4. Build a step","5. Check it","6. Working app"])
    txt=pg.locator(P).inner_text()
    ok("steps are written as sentences", 'It starts once it has the finished work from "Build a step".' in txt and 'If it does not pass, the work goes back to "Build a step" to be done again.' in txt)
    ok("no label-and-value rows left", pg.locator(P+' dl').count()==0 and "Receives" not in txt and "Hands on" not in txt)
    ok("capital letters kept right (AI not aI)", "AI asks you" in txt and "aI" not in txt)
    ok("no checklist for the person to puzzle over: the AI does that check in the last planning steps", pg.locator(P+' input[type="checkbox"]').count()==0 and "Before handing this to an agent" not in txt)
    w=pg.locator(P+' p').first.bounding_box()["width"]; ok("text column kept to a readable width", w<=700)
    pg.click('[data-testid="add-box"]'); pg.wait_for_timeout(900)
    txt=pg.locator(P).inner_text()
    ok("a hand-added box appears straight away under 'Ideas not worked out yet'", "Ideas not worked out yet" in txt and "New idea" in txt)
    ok("...and still no checklist", pg.locator(P+' input[type="checkbox"]').count()==0)
    ok("...and it is not counted as a step", pg.locator(P+' h3').count()==6)
    pg.set_viewport_size({"width":390,"height":800}); pg.reload(); pg.wait_for_timeout(2000)
    pg.click('[data-testid="btn-extra1"]'); pg.wait_for_timeout(500)
    ok("phone: Plan tab shows the document", pg.locator(P).is_visible() and pg.locator(P+' h3').count()==6)
    ok("phone: nothing wider than the screen", pg.evaluate("document.querySelector('[data-testid=\"plan\"]').scrollWidth")<=390)
    # written now by the app's own writer: app/data is never in the copy that gets tested, and a saved file could be an old one
    with tempfile.TemporaryDirectory() as tmp:
      out=os.path.join(tmp,"plan.md"); subprocess.run(["node","app/scripts/write-plan.mjs","app/src/generated/chart.json",out],check=True,capture_output=True); md=open(out).read()
    ok("the plan file for the agent holds the same document", "## Stage 2: Building" in md and "### 5. Check it" in md and "Before handing this to an agent" not in md and "- [" not in md)
    with tempfile.TemporaryDirectory() as tmp:   # a proof note and an owner written on a step must reach the file too
      c=json.load(open("app/src/generated/chart.json")); c["doc"]["nodes"][0].update(proof="Open the made-up receipt.", owner="Made Up Owner"); src,out=os.path.join(tmp,"chart.json"),os.path.join(tmp,"plan.md")
      with open(src,"w") as f: json.dump(c,f)
      subprocess.run(["node","app/scripts/write-plan.mjs",src,out],check=True,capture_output=True); md=open(out).read()
    ok("a step's proof note and owner reach the plan file", "Open the made-up receipt." in md and "Who: Made Up Owner" in md)
    ok("no page errors", not errs)
    if errs: print(errs[:3])
    b.close()
finally: srv.shutdown()
print(f"{sum(R)}/{len(R)} passed")
