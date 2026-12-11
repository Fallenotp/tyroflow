import subprocess, time, os, json, shutil, urllib.request, urllib.error, re, io, threading, http.server
from playwright.sync_api import sync_playwright
from PIL import Image
D="/tmp/hmh-fin"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D+"/home/My project/src"); os.makedirs(D+"/home/Other stuff"); os.makedirs(D+"/up")
open(D+"/home/My project/README.md","w").write("# My project\nA shop that sells hats online."); open(D+"/home/My project/src/checkout.js","w").write("x"); open(D+"/home/My project/prices.csv","w").write("x")
open(D+"/up/version.json","w").write('{"version":"9.9.9"}'); Image.new("RGB",(1200,900),(30,160,90)).save("/tmp/green.png")
up=subprocess.Popen(["python3","-m","http.server","4431","-d",D+"/up"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4430", LOG_FILE=D+"/data/record.ndjson", CHAT_CWD=D, HOME=D+"/home", UPDATE_URL="http://127.0.0.1:4431/version.json", PUBLIC_URL="https://my-computer.example.ts.net:8443")
srv = subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(2); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
def call(path, code=None, far=None, method="GET", body=None):
    h={"content-type":"application/json"}
    if code is not None: h["x-tyroflow-code"]=code
    if far: h.update({"x-forwarded-for":far,"x-forwarded-proto":"https","x-forwarded-host":"my-computer.example.ts.net:8443"})
    try:
        r=urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:4430"+path, headers=h, method=method, data=body.encode() if body else None), timeout=10); return r.status, json.loads(r.read() or b"{}") if "json" in r.headers.get("content-type","") else {}
    except urllib.error.HTTPError as e: return e.code, {}
try:
    # ---- passcode
    code=open(D+"/data/passcode.txt").read().strip()
    ok("a new passcode is 12 letters and numbers in three groups", re.fullmatch(r"[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}", code))
    ok("another device is refused without it", call("/api/log/count", far="10.0.0.5")[0]==401)
    ok("typing it without the dashes, or in capitals, still works", call("/api/log/count", code=code.replace("-","").upper(), far="10.0.0.5")[0]==200)
    for i in range(8): call("/api/log/count", code="wrong", far="10.0.0.9")
    ok("after 8 wrong guesses that device has to wait, even with the right one", call("/api/log/count", code=code, far="10.0.0.9")[0]==429 and call("/api/log/count", code=code, far="10.0.0.5")[0]==200)
    ok("another device cannot make a new passcode", call("/api/passcode/new", code=code, far="10.0.0.5", method="POST")[0]==403)
    st,j=call("/api/passcode/new", method="POST"); new=j.get("code","")
    ok("the computer itself can make a new one, and the old one stops working", st==200 and new!=code and call("/api/log/count", code=code, far="10.0.0.5")[0]==401 and call("/api/log/count", code=new, far="10.0.0.5")[0]==200 and open(D+"/data/passcode.txt").read().strip()==new)
    h=call("/api/health")[1]; hr=call("/api/health", far="10.0.0.5")[1]
    ok("the helper knows its version and that a newer one is out", h["version"]=="0.1.0" and h["latest"]=="9.9.9")
    ok("the passcode and address are never told to another device", "code" not in hr and "address" not in hr and h["address"].startswith("https://my-computer"))
    st,j=call("/api/folders"); ok("folders on the computer can be listed, starting at the home folder", j["ok"] and j["folders"]==["My project","Other stuff"])
    st,j=call("/api/folder/read", method="POST", body=json.dumps({"path":D+"/home/My project"})); ok("a folder's file names and read-me can be read", "src/checkout.js" in j["files"] and "prices.csv" in j["files"] and "sells hats" in j["readme"])
    # ---- the one-step start file
    fake=D+"/tailscale"; open(fake,"w").write('#!/bin/sh\necho "$@" >> '+D+'/ts_calls.txt\nif [ "$1" = status ]; then echo \'{"Self":{"DNSName":"my-laptop.tail1234.ts.net.","Online":true}}\'; fi\n'); os.chmod(fake,0o755)
    e2=dict(os.environ, PORT="4432", LOG_FILE=D+"/data2/record.ndjson", TAILSCALE_BIN=fake, NO_OPEN="1")
    st2=subprocess.Popen(["node","app/helper/start.mjs"],env=e2,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True); time.sleep(4); st2.terminate(); out=st2.stdout.read()
    code2=open(D+"/data2/passcode.txt").read().strip()
    ok("the start file turns on the private address through the person's own Tailscale", "serve --bg --https 8443 http://127.0.0.1:4432" in open(D+"/ts_calls.txt").read())
    ok("prints the address and points to the passcode in settings", "https://my-laptop.tail1234.ts.net:8443" in out and code2 not in out and "shown in the chat settings" in out and "http://127.0.0.1:4432" in out)
    e3=dict(e2, PORT="4433", LOG_FILE=D+"/data3/record.ndjson", TAILSCALE_BIN="/nonexistent"); st3=subprocess.Popen(["node","app/helper/start.mjs"],env=e3,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True); time.sleep(3); st3.terminate(); out3=st3.stdout.read()
    ok("without Tailscale it still starts and says what to do for the phone", "Tyroflow is running" in out3 and "install Tailscale" in out3)
    names=" ".join(open(f).read() for f in ["app/helper/start.mjs","app/helper/server.mjs","Start Tyroflow.command","start-tyroflow.sh","Start Tyroflow.bat","app/version.json"])
    ok("nothing personal is written into the start files or helper", not re.search(r"/Users/|/Volumes/|/home/|tail[0-9a-f]{5,}\.ts\.net", names, re.I))
    with sync_playwright() as p:
        b=p.chromium.launch(); cx=b.new_context(viewport={"width":1500,"height":900}, color_scheme="dark", accept_downloads=True); pg=cx.new_page(); pg.set_default_timeout(8000); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        pg.goto("http://127.0.0.1:4430/"); pg.wait_for_timeout(3300); T=lambda s: pg.locator(f'[data-testid="{s}"]')
        def plans(want=True):
            if (T("plans").count()>0)!=want: T("btn-plans").click(); pg.wait_for_timeout(300)
        # ---- update notice and settings
        ok("a notice says a newer version is out", T("update-strip").is_visible() and "9.9.9" in T("update-strip").inner_text())
        T("chat-set-btn").click(); pg.wait_for_timeout(300)
        ok("settings show the address for the phone or tablet, the passcode, and the version", T("share-address").input_value().startswith("https://my-computer") and T("share-code").input_value()==new and "0.1.0" in T("version").inner_text())
        T("new-code").click(); pg.wait_for_timeout(200); ok("making a new passcode asks you to confirm first", "Tap again" in T("new-code").inner_text() and T("share-code").input_value()==new)
        T("new-code").click(); pg.wait_for_timeout(600); newer=T("share-code").input_value(); ok("then shows the new one", newer!=new and len(newer)==14)
        T("settings-close").click(); T("update-hide").click(); pg.reload(); pg.wait_for_timeout(3300); ok("the notice can be hidden and stays hidden for that version", T("update-strip").count()==0)
        # ---- going back in history covers everything
        T("edit-Steps").click(); pg.wait_for_timeout(300); T("edit-name").fill("Break it down"); T("edit-name").press("Enter"); pg.wait_for_timeout(300); pg.keyboard.press("Escape")
        T("btn-scratch").click(); pg.wait_for_timeout(600); T("note-input").fill("remember the logo"); T("note-input").press("Enter"); pg.wait_for_timeout(300)
        T("chat-input").fill("put it online too"); T("chat-send").click(); pg.wait_for_timeout(2500)
        ok("(setup) a rename, a note and an AI-added step are in place", T("box-Break it down").count()==1 and T("note").count()==1 and pg.locator(".box").count()==7)
        plans(); T("open-history").click(); pg.wait_for_timeout(300)
        row=pg.locator('[data-testid="history-row"]', has_text='Renamed a step to "Break it down"'); row.locator('[data-testid="history-undo"]').click(); pg.wait_for_timeout(1500)
        ok("Go back takes the whole plan back: the name, the note and the added step", T("box-Steps").count()==1 and T("box-Break it down").count()==0 and T("note").count()==0 and pg.locator(".box").count()==6)
        ok("the chat is kept", T("msg-you").count()==1)
        ok("History shows the going-back, with a way to undo it", pg.locator('[data-testid="history-row"]').first.inner_text().startswith("Went back") and T("history-forward").count()==1)
        T("history-forward").click(); pg.wait_for_timeout(1500)
        ok("Bring it all back restores everything", T("box-Break it down").count()==1 and T("note").count()==1 and pg.locator(".box").count()==7)
        T("history-back").click(); pg.wait_for_timeout(200)
        plans()
        # ---- copies, removing and bringing back
        T("plan-copy-btn").first.click(); pg.wait_for_timeout(1800)
        ok("a copy of a plan opens with everything the original had", "Sample plan copy" in T("btn-plans").inner_text() and T("box-Break it down").count()==1 and pg.locator(".box").count()==7 and T("note").count()==1)
        plans(False); T("edit-Break it down").click(); pg.wait_for_timeout(300); T("edit-name").fill("Only in the copy"); T("edit-name").press("Enter"); pg.wait_for_timeout(300); pg.keyboard.press("Escape")
        plans(); pg.locator('[data-testid="plan-row"] .plan-open').first.click(); pg.wait_for_timeout(1500)
        ok("changing the copy leaves the original alone", T("box-Break it down").count()==1 and T("box-Only in the copy").count()==0)
        plans(); pg.locator('[data-testid="plan-row"]').nth(1).locator('[data-testid="plan-remove"]').click(); pg.wait_for_timeout(300)
        ok("a removed plan goes to a Removed list", T("removed-plans").count()==1 and pg.locator('[data-testid="plan-row"]').count()==1)
        T("removed-plans").locator("summary").click(); T("plan-restore").click(); pg.wait_for_timeout(1500)
        ok("Bring back restores it with its changes", pg.locator('[data-testid="plan-row"]').count()==2 and T("box-Only in the copy").count()==1)
        # ---- start from writing / from a folder
        plans(); T("from-writing").click(); T("writing-text").fill("Hat shop launch\nFirst design the hats, then photograph them, then open the shop."); T("writing-go").click(); pg.wait_for_timeout(2500)
        args=open("/tmp/fake_claude_args.txt").read()
        ok("Start from writing makes a plan named after the first line and hands the writing to the AI", "Hat shop launch" in T("btn-plans").inner_text() and "then photograph them" in args and "Turn this writing into a flowchart" in args)
        plans(); T("from-folder").click(); pg.wait_for_timeout(600)
        ok("Start from a folder shows the folders on the computer", [x.inner_text().strip() for x in T("folder-row").all()]==["My project","Other stuff"])
        T("folder-row").first.click(); pg.wait_for_timeout(500); ok("tapping a folder goes into it, with a way back up", T("folder-here").inner_text().strip()=="My project" and T("folder-up").count()==1)
        T("folder-use").click(); pg.wait_for_timeout(3000); args=open("/tmp/fake_claude_args.txt").read()
        ok("Use this folder makes a plan named after it and gives the AI its file names and read-me", "My project" in T("btn-plans").inner_text() and "src/checkout.js" in args and "sells hats" in args)
        # ---- written plan: status, checklist, short version
        plans(); pg.locator('[data-testid="plan-row"] .plan-open').first.click(); pg.wait_for_timeout(1500)
        T("btn-scratch").click(); T("btn-extra2").click(); pg.wait_for_timeout(1200); T("box-Questions").click(); pg.wait_for_timeout(500)
        T("status-done").click(); T("check-input").fill("Ask about the budget"); T("check-input").press("Enter"); pg.wait_for_timeout(400)
        T("btn-extra2").click(); T("btn-extra1").click(); pg.wait_for_timeout(1200); plan=T("plan").inner_text()
        ok("the written plan carries each step's status and its checklist", "Status: done." in plan and "To do in this step:" in plan and "Ask about the budget" in plan and "1 of" in plan and "steps are done" in plan)
        ok("the full version has the handoff rules", "When it is finished, it passes" in plan and "Before handing this to an agent" not in plan)
        T("plan-simple").click(); pg.wait_for_timeout(500); plan=T("plan").inner_text()
        ok("the short version leaves the rules out but keeps the steps, status and checklist", "When it is finished, it passes" not in plan and "Status: done." in plan and "Questions" in plan and T("plan-simple").get_attribute("aria-pressed")=="true")
        pg.reload(); pg.wait_for_timeout(3300); T("btn-extra1").click(); pg.wait_for_timeout(1000); ok("the choice is remembered", T("plan-simple").get_attribute("aria-pressed")=="true"); T("plan-simple").click(); T("btn-extra1").click(); pg.wait_for_timeout(800)
        # ---- the saved picture is cropped
        plans()
        with pg.expect_download(timeout=20000) as dl: T("save-picture").click()
        im=Image.open(dl.value.path()); box=pg.locator('[data-testid="chart"]').bounding_box(); pg.keyboard.press("Escape")
        ok("the saved picture is trimmed to the chart itself", im.size[0]<=box["width"]*2+2 and im.size[1]<box["height"]*2*0.8 and im.size[0]>600 and len(set(im.convert("RGB").resize((160,90)).getdata()))>40)
        im.save("s20_cropped.png")
        # ---- scratch pad: pictures and web addresses
        plans(False); T("btn-scratch").click(); pg.wait_for_timeout(700); n0=T("note").count()
        T("note-file").set_input_files("/tmp/green.png"); pg.wait_for_timeout(900)
        ok("a picture can be kept on the scratch pad", T("note").count()==n0+1 and T("note-pic").count()==1)
        T("note-input").fill("https://example.com/idea"); T("note-input").press("Enter"); pg.wait_for_timeout(400)
        ok("a web address is kept as a link you can tap", T("note-link").get_attribute("href")=="https://example.com/idea")
        ev=[json.loads(x) for x in open(D+"/data/record.ndjson") if x.strip()]; pic=[e for e in ev if e["type"]=="note.add" and e.get("pic")][0]["pic"]
        ok("the kept picture is shrunk so the record stays light", len(pic)<120000)
        pg.reload(); pg.wait_for_timeout(3300); T("btn-scratch").click() if T("note-pic").count()==0 else None; pg.wait_for_timeout(600); ok("both are still there after reopening", T("note-pic").count()==1 and T("note-link").count()==1)
        pg.screenshot(path="s20_scratch.png")
        # ---- a removed handoff question can come back
        T("btn-scratch").click(); pg.wait_for_timeout(700); L="questions_to_steps"; T(f"line-{L}").dblclick(); pg.wait_for_timeout(400); T("fields-edit").click()
        T("field-new").fill("Who checks it"); T("field-add").click(); pg.wait_for_timeout(400); qid=pg.locator('.field-row').last.get_attribute("data-testid").replace("field-","")
        T(f"contract-{qid}-{L}").fill("Me"); T(f"contract-{qid}-{L}").press("Enter"); pg.wait_for_timeout(300); T(f"field-remove-{qid}").click(); pg.wait_for_timeout(300)
        ok("a removed question is listed under Removed", T(f"contract-{qid}-{L}").count()==0 and "Who checks it" in T("fields-gone").inner_text())
        T(f"field-restore-{qid}").click(); pg.wait_for_timeout(400); ok("and comes back with the answer it had", T(f"contract-{qid}-{L}").input_value()=="Me" and T("fields-gone").count()==0)
        # ---- words on the chart can never run as code
        pg.keyboard.press("Escape"); T("edit-Questions").click(); pg.wait_for_timeout(300); T("edit-name").fill('<img src=x onerror="window.__x=1">'); T("edit-name").press("Enter"); T("edit-about").fill('[tap me](javascript:window.__y=1) <script>window.__z=1</script>'); T("edit-about").press("Tab"); pg.wait_for_timeout(300); pg.keyboard.press("Escape")
        T("btn-extra1").click(); pg.wait_for_timeout(1200)
        ok("HTML typed into a step shows as plain words in the plan and never runs", pg.evaluate("[window.__x, window.__y, window.__z].every(v => v === undefined)") and T("plan").locator("img, script").count()==0 and "<img src=x" in T("plan").inner_text())
        ok("a link in a step cannot carry code", all((h or "").startswith(("http","#","mailto")) for h in T("plan").locator("a").evaluate_all("els => els.map(e => e.getAttribute('href'))")))
        b.close(); ok("no page errors", not errs)
        if errs: print(errs[:3])
finally: srv.terminate(); up.terminate()
print(f"{sum(R)}/{len(R)} passed")
