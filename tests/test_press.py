"""Pressing a step opens its panel beside the chart; pressing an arrow opens its handoff; the broom button tidies the chart."""
import subprocess, time, os, shutil, sys, json
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D="/tmp/tyro-press"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.join(ROOT,"tests/fake_claude.sh"), PORT="4504", LOG_FILE=D+"/record.ndjson")
srv=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
res=[]
def ok(name,c): res.append(bool(c)); print(("ok   " if c else "FAIL ")+name)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1300,"height":900}); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4504/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    panes=lambda: [x for x in ["chat","canvas","scratch","extra1","extra2"] if T(f"pane-{x}").count() and T(f"pane-{x}").is_visible()]
    T("btn-scratch").click(); pg.wait_for_timeout(500)
    ok("to begin: chat, flowchart and scratch pad are open", panes()==["chat","canvas","scratch"])
    T("box-Questions").click(); pg.wait_for_timeout(900)
    ok("pressing a step shows just the flowchart and that step", panes()==["canvas","extra2"])
    ok("the step panel is about the step that was pressed", T("details").locator("h1").inner_text()=="Questions")
    ok("the chart is not shrunk to make room", "100%" in T("zoom").inner_text() or int(T("zoom").inner_text().strip("%"))>=60)
    ok("the pressed step is still on screen in the flowchart", T("box-Questions").is_visible() and T("box-Questions").bounding_box()["x"]+T("box-Questions").bounding_box()["width"] < T("pane-extra2").bounding_box()["x"]+5)
    pg.screenshot(path=D+"/step.png")
    T("box-Steps").click(); pg.wait_for_timeout(900)
    ok("pressing another step swaps the panel to it, still two panels", panes()==["canvas","extra2"] and T("details").locator("h1").inner_text()=="Steps")
    T("details-close").click(); pg.wait_for_timeout(700)
    ok("closing the step brings back the panels that were open", panes()==["chat","canvas","scratch"])
    T("box-Questions").click(); pg.wait_for_timeout(900); T("btn-extra2").click(); pg.wait_for_timeout(600)
    ok("closing it from the bar also brings them back", panes()==["chat","canvas","scratch"])
    T("box-Questions").click(); pg.wait_for_timeout(900); T("btn-chat").click(); pg.wait_for_timeout(600)
    ok("opening chat while a step is showing keeps the step and adds chat", panes()==["chat","canvas","extra2"])
    T("btn-extra2").click(); T("btn-scratch").click() if "scratch" in panes() else None; pg.wait_for_timeout(500)
    # the ? still drops the quick card, and does not rearrange the screen
    before=panes(); T("more-Your idea").click(); pg.wait_for_timeout(500)
    ok("the ? on a step still drops its quick card, with the screen left as it was", T("drop-Your idea").is_visible() and panes()==before)
    T("drop-close").click(); pg.wait_for_timeout(300)
    T("box-Steps").dblclick(); pg.wait_for_timeout(800)
    ok("pressing a step twice still opens it for editing", T("editcard-Steps").is_visible())
    pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
    if "extra2" in panes(): T("details-close").click(); pg.wait_for_timeout(600)
    # an arrow
    lab=T("line-questions_to_steps").bounding_box(); a=T("box-Questions").bounding_box()
    x=a["x"]+a["width"]+6; y=a["y"]+a["height"]/2
    pg.mouse.click(x, y+5); pg.wait_for_timeout(600)
    ok("pressing an arrow itself, not its words, opens the handoff", T("line-questions_to_steps").get_attribute("aria-expanded")=="true")
    pg.screenshot(path=D+"/arrow.png")
    pg.mouse.click(60, 200); pg.wait_for_timeout(500)
    ok("pressing empty space closes it", T("line-questions_to_steps").get_attribute("aria-expanded")=="false")
    # tidy
    pos=lambda: pg.evaluate("""()=>Object.fromEntries([...document.querySelectorAll('[data-testid^="box-"]')].map(e=>{const r=e.getBoundingClientRect();return [e.getAttribute('data-testid').slice(4),[Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]]}))""")
    def drag(name,dx,dy):
        r=T("box-"+name).bounding_box(); pg.mouse.move(r["x"]+r["width"]/2, r["y"]+12); pg.mouse.down(); pg.mouse.move(r["x"]+r["width"]/2+dx/2, r["y"]+12+dy/2, steps=4); pg.mouse.move(r["x"]+r["width"]/2+dx, r["y"]+12+dy, steps=4); pg.mouse.up(); pg.wait_for_timeout(400)
    drag("Questions", 40, 130); drag("Steps", -60, -90); drag("Check it", 30, 110)
    messy=pos(); ok("dragging a step does not open its panel", "extra2" not in panes())
    ok("there is a tidy button with a broom on it, named for what it does", T("tidy").count()==1 and "Tidy up" in T("tidy").get_attribute("aria-label") and T("tidy").locator("svg").count()==1)
    T("tidy").click(); pg.wait_for_timeout(1200); neat=pos()
    order=["Your idea","Questions","Steps","Build a step","Check it","Working app"]
    xs=[neat[n][0] for n in order]; ys=[neat[n][1] for n in order]; gaps=[xs[i+1]-xs[i] for i in range(5)]
    ok("after tidying, the steps run in order", all(g>0 for g in gaps))
    ok("with the same distance between each", max(gaps)-min(gaps)<=3)
    ok("in one straight row", max(ys)-min(ys)<=3)
    ok("and the whole chart fits on screen", all(0<neat[n][0]<1300 and 60<neat[n][1]<900 for n in order))
    ok("it really changed something", neat!=messy)
    pg.screenshot(path=D+"/tidy.png")
    T("undo").click(); pg.wait_for_timeout(800); T("fit").click(); pg.wait_for_timeout(600); u=pos()
    ok("Undo puts the mess back", abs((u["Questions"][1]-u["Your idea"][1]))>20)
    T("redo").click(); pg.wait_for_timeout(800)
    # a branch: two steps from one
    pg.reload(); pg.wait_for_timeout(3500); T("fit").click(); pg.wait_for_timeout(500); r=pos()
    ok("the tidy layout is still there after reopening", max(r[n][1] for n in order)-min(r[n][1] for n in order)<=3)
    # top to bottom
    T("flow").click(); pg.wait_for_timeout(1200)
    drag("Questions", 120, 30); T("tidy").click(); pg.wait_for_timeout(1200); d=pos()
    dx=[d[n][0] for n in order]; dy=[d[n][1] for n in order]; g=[dy[i+1]-dy[i] for i in range(5)]
    ok("top to bottom: one column", max(dx)-min(dx)<=3)
    ok("top to bottom: evenly spaced, in order", all(v>0 for v in g) and max(g)-min(g)<=3)
    pg.screenshot(path=D+"/tidy-down.png")
    ok("no page errors", not errs); print(errs[:2])
    # phone
    ph=b.new_context(viewport={"width":390,"height":844}, has_touch=True, is_mobile=True).new_page(); ph.goto("http://127.0.0.1:4504/"); ph.wait_for_timeout(3500); P=lambda s: ph.locator(f'[data-testid="{s}"]')
    P("fit").tap(); ph.wait_for_timeout(600)
    P("box-Your idea").tap(); ph.wait_for_timeout(900)
    ok("on a phone, tapping a step opens its panel", P("details").is_visible() and P("drop-Your idea").count()==0)
    ph.screenshot(path=D+"/phone-step.png")
    P("details-close").tap(); ph.wait_for_timeout(700)
    ok("on a phone the tidy button is on screen and not covered", P("tidy").is_visible() and ph.evaluate("""()=>{const b=document.querySelector('[data-testid="tidy"]').getBoundingClientRect();const e=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return !!e.closest('[data-testid="tidy"]')}"""))
    P("tidy").tap(); ph.wait_for_timeout(1200)
    pp=ph.evaluate("""()=>[...document.querySelectorAll('[data-testid^="box-"]')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]})""")
    ok("on a phone tidying gives one evenly spaced column", max(q[0] for q in pp)-min(q[0] for q in pp)<=3 and len(set(round((pp[i+1][1]-pp[i][1])) for i in range(len(pp)-1)))<=2)
    ph.screenshot(path=D+"/phone-tidy.png")
    b.close()
finally: srv.terminate()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
