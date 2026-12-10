"""The setting that turns PDFs into Markdown with a service the person chose: off by default, sends the PDF only when on, falls back to Tyroflow's own reader when the service fails."""
import subprocess, time, os, shutil, sys, json
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D="/tmp/tyro-pdfmd"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D); SEEN=D+"/seen.ndjson"; open(SEEN,"w").close()
fake=subprocess.Popen([sys.executable,os.path.join(ROOT,"tests/fake_convert.py"),"4499",SEEN])
env=dict(os.environ, CLAUDE_BIN=os.path.join(ROOT,"tests/fake_claude.sh"), PORT="4498", LOG_FILE=D+"/record.ndjson", DATALAB_URL="http://127.0.0.1:4499", MISTRAL_URL="http://127.0.0.1:4499")
srv=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
res=[]
def ok(name,c): res.append(bool(c)); print(("ok   " if c else "FAIL ")+name)
seen=lambda: [json.loads(x) for x in open(SEEN) if x.strip()]
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1300,"height":900}); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    t=b.new_page(); t.set_content("<h1>Quarterly plan</h1><p>Open the shop in March. OWN-READER-MARK.</p>"); t.pdf(path=D+"/plan.pdf"); t.close()
    pg.goto("http://127.0.0.1:4498/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    args=lambda: open("/tmp/fake_claude_args.txt").read()
    def S():   # settings is a page of its own now: open it when a setting is needed, close it before using the chat
        if T("settings").count()==0: T("chat-set-btn").click(); pg.wait_for_timeout(300)
    P=lambda s: (S(), T(s))[1]
    def attach():
        if T("settings").count(): T("settings-close").click(); pg.wait_for_timeout(200)
        if T("chat-doc").count(): T("chat-doc-remove").click()
        T("chat-file").set_input_files(D+"/plan.pdf"); pg.wait_for_timeout(4500)
    attach()
    ok("off by default: the PDF is read on the device and nothing is sent out", "plan.pdf" in T("chat-doc").inner_text() and "Markdown by" not in T("chat-doc").inner_text() and seen()==[])
    T("chat-settings-btn").click() if T("chat-settings-btn").count() else pg.locator('[aria-label*="ettings"]').first.click(); pg.wait_for_timeout(300)
    ok("the setting is in the chat settings, unticked", P("pdf-md").count()==1 and not P("pdf-md").is_checked() and P("pdf-md-key").count()==0)
    P("pdf-md").check(); pg.wait_for_timeout(200)
    ok("turning it on shows the service, a place for the key, and what it sends out", P("pdf-md-via").input_value()=="datalab" and P("pdf-md-key").count()==1 and "is sent to Datalab" in P("pdf-md-note").inner_text() and "about 86 out of 100" in P("pdf-md-note").inner_text())
    attach(); ok("on but with no key, nothing is sent out", seen()==[] and "Markdown by" not in T("chat-doc").inner_text())
    P("pdf-md-key").fill("good-key"); P("pdf-md-key").blur(); pg.wait_for_timeout(200); attach()
    s=seen(); ok("with a key, the PDF goes to Datalab in its most accurate mode", len(s)==1 and s[0]["service"]=="datalab" and s[0]["key"]=="good-key" and s[0]["pdf"] and s[0]["mode"] and s[0]["markdown"])
    ok("the chip says who turned it into Markdown", "Turned into Markdown by Datalab" in T("chat-doc").inner_text())
    T("chat-input").fill("Plan from this"); T("chat-send").click(); pg.wait_for_timeout(2500)
    ok("the AI gets the Markdown, table and all", "DATALAB-MARK" in args() and "| Month | Goal |" in args() and "OWN-READER-MARK" not in args())
    P("pdf-md-via").select_option("mistral"); P("pdf-md-key").fill("good-key"); P("pdf-md-key").blur(); pg.wait_for_timeout(200); attach()
    s=seen(); ok("choosing Mistral sends it there instead", s[-1]["service"]=="mistral" and s[-1]["key"]=="Bearer good-key" and s[-1]["model"]=="mistral-ocr-latest" and s[-1]["pdf"])
    ok("every page comes back joined", "Turned into Markdown by Mistral OCR" in T("chat-doc").inner_text())
    T("chat-send").click(); pg.wait_for_timeout(2500); ok("Mistral's Markdown reaches the AI", "MISTRAL-MARK" in args() and "# Mistral page one" in args())
    P("pdf-md-key").fill("wrong"); P("pdf-md-key").blur(); pg.wait_for_timeout(200); attach()
    ok("a refused key falls back to Tyroflow's own reader, and says so", T("chat-doc").count()==1 and "Markdown by" not in T("chat-doc").inner_text() and "the key was refused" in T("chat-file-note").inner_text())
    T("chat-send").click(); pg.wait_for_timeout(2500); ok("the words still reach the AI", "OWN-READER-MARK" in args())
    pg.reload(); pg.wait_for_timeout(3500); pg.locator('[aria-label*="ettings"]').first.click(); pg.wait_for_timeout(300)
    ok("the choice is remembered", P("pdf-md").is_checked() and P("pdf-md-via").input_value()=="mistral")
    P("pdf-md").uncheck(); pg.wait_for_timeout(200); n=len(seen()); attach()
    ok("turned off again, nothing more is sent out", len(seen())==n and "Markdown by" not in T("chat-doc").inner_text())
    ev=open(D+"/record.ndjson").read(); ok("the key is never written into the plan's record", "good-key" not in ev and "wrong" not in ev.replace("wrong passcode",""))
    import urllib.request
    def post(body):
        r=urllib.request.Request("http://127.0.0.1:4498/api/pdf",data=json.dumps(body).encode(),headers={"content-type":"application/json"}); return json.loads(urllib.request.urlopen(r).read())
    ok("the helper refuses a file that is not a PDF", post({"name":"x.pdf","data":"aGVsbG8=","via":"datalab","key":"good-key"})=={"ok":False,"error":"not a PDF"})
    ok("no page errors", not errs)
    b.close()
finally: srv.terminate(); fake.terminate()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
