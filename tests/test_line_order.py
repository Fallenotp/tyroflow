# A line that the AI lists before one of the steps it joins must still be there, both straight away and after the plan is opened again.
# (Found by a first-time-user walk: two lines were on the chart, then gone after reopening.)
import subprocess, time, os, json
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
LOGF="/tmp/hmh-4333.ndjson"
if os.path.exists(LOGF): os.remove(LOGF)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4333", LOG_FILE=LOGF, MEMORY_DIR="/tmp/tf-mem-4333", BACKEND_LOG="/tmp/tf-backend-4333.ndjson")
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
LINES="() => (window.__tf_lines ? window.__tf_lines() : null)"
def lines(pg):
    # read the lines off the chart the way the page draws them: by the words on them
    return sorted(set(t.strip() for t in pg.locator('[data-testid^="line-words"], .line-label, [data-testid="line-label"]').all_inner_texts() if t.strip()))
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    cx=b.new_context(viewport={"width":1500,"height":900}); pg=cx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4333/"); pg.wait_for_timeout(2200)
    T=lambda s: pg.locator(f'[data-testid="{s}"]')
    T("chat-input").fill("draw it with lines before their steps"); T("chat-send").click(); pg.wait_for_timeout(3000)
    body=pg.locator('[data-testid="chart"]').inner_text()
    ok("both lines are on the chart straight away", "chosen loaf" in body and "the receipt" in body)
    cx2=b.new_context(viewport={"width":1500,"height":900}); pg2=cx2.new_page(); pg2.on("pageerror", lambda e: errs.append(str(e)))
    pg2.goto("http://127.0.0.1:4333/"); pg2.wait_for_timeout(3200)
    body2=pg2.locator('[data-testid="chart"]').inner_text()
    ok("the steps are there after opening the plan again in a fresh browser", "Pick a loaf" in body2 and "Thank you page" in body2)
    ok("both lines are still there after opening again", "chosen loaf" in body2 and "the receipt" in body2)
    pg2.reload(); pg2.wait_for_timeout(3200); body3=pg2.locator('[data-testid="chart"]').inner_text()
    ok("...and after a plain reload", "chosen loaf" in body3 and "the receipt" in body3)
    ok("no page errors", not errs)
    b.close()
finally:
    srv.terminate()
print(f"\n{sum(R)}/{len(R)} passed")
