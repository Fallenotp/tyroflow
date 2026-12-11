import subprocess, time, os, json, shutil
from playwright.sync_api import sync_playwright
D="/tmp/hmh-decision-phone"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4346", LOG_FILE=D+"/record.ndjson")
srv = subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
try:
  with sync_playwright() as p:
    # ---- the words on a decision's line are drawn over the diamond
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1400,"height":850}, color_scheme="dark"); pg.set_default_timeout(7000); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.goto("http://127.0.0.1:4346/"); pg.wait_for_timeout(3200); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    T("chat-input").fill("yes or no"); T("chat-send").click(); pg.wait_for_timeout(2500)
    lab=T("line-questions_to_enough"); lab.wait_for(); ok("the line into the decision carries the words 'the answers'", lab.count()==1 and lab.inner_text().strip()=="the answers")
    bb=lab.bounding_box()
    top=pg.evaluate("""(c)=>{const e=document.elementFromPoint(c[0],c[1]); if(!e) return 'none'; const l=e.closest('[data-testid="line-questions_to_enough"]'); return l ? 'label' : (e.className+'')}""", [bb["x"]+bb["width"]/2, bb["y"]+bb["height"]/2])
    ok("the words 'the answers' are on top where they are drawn, not under the diamond", top=="label")
    b.close()
    # ---- a phone-sized window raises no NaN errors
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True, color_scheme="dark")
    nan=[]
    pg.on("console", lambda m: nan.append(m.text) if m.type=="error" and "NaN" in m.text else None)
    pg.on("pageerror", lambda e: nan.append(str(e)) if "NaN" in str(e) else None)
    pg.goto("http://127.0.0.1:4346/"); pg.wait_for_timeout(3000)
    pg.locator('[data-testid="box-Check it"]').click(); pg.wait_for_timeout(2000)
    pg.get_by_test_id("details-close").click()
    pg.locator('[data-testid="box-Build a step"]').click(); pg.wait_for_timeout(1200)
    ok("on a phone-sized window the steps raise no NaN errors", not nan)
    if nan: print(nan[:3])
    b.close()
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
