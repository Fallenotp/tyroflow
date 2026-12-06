import subprocess, time, os, json, shutil
from playwright.sync_api import sync_playwright
D="/tmp/hmh-page"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN="/home/claude/flowchart-app/fake_claude.sh", PORT="4406", LOG_FILE=D+"/record.ndjson")
srv = subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1400,"height":850}, color_scheme="dark"); pg.set_default_timeout(8000); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.goto("http://127.0.0.1:4406/"); pg.wait_for_timeout(3300); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    T("chat-input").fill("put a shopping list on my spare page"); T("chat-send").click(); pg.wait_for_timeout(2000)
    ok("asking the AI to write on the spare page opens it with the words on it", T("pane-extra2").is_visible() and T("page-extra2").input_value()=="Things to buy\n- a domain name\n- hosting")
    ok("the AI can name the page for what it now holds", "Shopping list" in T("btn-extra2").text_content())
    ok("the hidden instruction is not shown in the chat", "CHART" not in T("msg-ai").last.inner_text() and "write_page" not in T("msg-ai").last.inner_text())
    args=open("/tmp/fake_claude_args.txt").read(); ok("the AI is told about the spare page", "spare page" in args and "It is empty." in args)
    T("chat-input").fill("morepage please"); T("chat-send").click(); pg.wait_for_timeout(2000)
    ok("the AI can add to what is already there", T("page-extra2").input_value()=="Things to buy\n- a domain name\n- hosting\n\n- a logo")
    args=open("/tmp/fake_claude_args.txt").read(); ok("the AI sees what the page says before changing it", "Things to buy" in args and 'named "Shopping list"' in args)
    T("page-extra2").fill("My own words"); T("pane-chat").click(position={"x":30,"y":300}); pg.wait_for_timeout(500); pg.reload(); pg.wait_for_timeout(3300); T("btn-extra2").click(); pg.wait_for_timeout(800)
    ok("you can still edit the page yourself, and it is kept", T("page-extra2").input_value()=="My own words")
    pg.screenshot(path="s13_page.png"); b.close(); ok("no page errors", not errs)
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
