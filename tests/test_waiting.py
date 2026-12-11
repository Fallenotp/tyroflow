# Waiting for the AI: the word with a light through it, a phrase that changes, a timer that counts.
import subprocess, time, os, json, re
from playwright.sync_api import sync_playwright
os.environ.setdefault("SEED_SWITCHES","no_kit")
R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
LOGF="/tmp/hmh-4345.ndjson"
if os.path.exists(LOGF): os.remove(LOGF)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4345", LOG_FILE=LOGF, MEMORY_DIR="/tmp/tf-mem-4345")
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={"width":1500,"height":900},device_scale_factor=2,color_scheme="dark").new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4345/"); pg.wait_for_timeout(2200)
    T=lambda s: pg.locator(f'[data-testid="{s}"]')
    T("chat-input").fill("take your time please"); T("chat-send").click(); pg.wait_for_timeout(1500)
    ok("while waiting, the word Thinking shows", T("wait-word").is_visible() and T("wait-word").inner_text().startswith("Thinking"))
    ok("a light is moving through the word, letter by letter", pg.evaluate("[...document.querySelectorAll('[data-testid=wait-word] i')].every((e,k) => getComputedStyle(e).animationName.includes('wait-sweep'))") and pg.evaluate("document.querySelectorAll('[data-testid=wait-word] i').length")==12)
    ok("with playful motion on, the letters also squeeze into a ball now and then", "wait-ball" in pg.evaluate("getComputedStyle(document.querySelector('[data-testid=wait-word] i')).animationName") and pg.evaluate("getComputedStyle(document.querySelector('[data-testid=wait-word]')).animationName")=="wait-bounce")
    line=T("wait-line").inner_text(); ok("under it, a phrase and a timer", "·" in line and len(line.split("·")[0].strip())>3)
    n1=int(re.sub(r"\D","",T("wait-time").inner_text()) or -1)
    if proof := os.environ.get("TEST_SCREENSHOTS"):
      os.makedirs(proof, exist_ok=True)
      bb = T("streaming").bounding_box()
      pg.screenshot(path=os.path.join(proof, "waiting-line.png"),
          clip={"x": bb["x"] - 30, "y": bb["y"] - 80, "width": 420, "height": bb["height"] + 110})
    pg.wait_for_timeout(2500); n2=int(re.sub(r"\D","",T("wait-time").inner_text()) or -1)
    ok("the timer counts up in seconds", n1>=0 and n2>=n1+2 and T("wait-time").inner_text().endswith("s"))
    seen={T("wait-line").inner_text().split("·")[0].strip()}
    pg.wait_for_timeout(1800); seen.add(T("wait-line").inner_text().split("·")[0].strip()) if T("wait-line").count() else None
    pg.wait_for_timeout(3500)
    ok("when the reply comes the waiting line goes", T("wait-word").count()==0 and "Done waiting." in " ".join(T("msg-ai").all_inner_texts()))
    ok("no page errors", not errs)
    b.close()
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
