"""The voice button stays on screen when the chat panel is closed: it floats at the bottom left, what you say is sent, and the reply shows beside it."""
import subprocess, time, os, shutil, sys, json
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D="/tmp/tyro-talk"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.join(ROOT,"tests/fake_claude.sh"), PORT="4500", LOG_FILE=D+"/record.ndjson")
srv=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
res=[]
def ok(name,c): res.append(bool(c)); print(("ok   " if c else "FAIL ")+name)
# a stand-in for the browser's microphone: "hears" whatever the test puts in window.__say
FAKE="""window.__spoken=[]; Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{cancel(){},speak(u){window.__spoken.push(u.text)}}}); window.SpeechSynthesisUtterance=function(t){this.text=t};
window.SpeechRecognition=function(){const r=this; r.start=()=>{setTimeout(()=>r.onstart&&r.onstart(),20); setTimeout(()=>{ if(window.__say){ r.onresult&&r.onresult({results:[Object.assign([{transcript:window.__say}],{isFinal:true})]}); } r.onend&&r.onend(); },500)}; r.stop=()=>{r.onend&&r.onend()}; };"""
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    pg=b.new_page(viewport={"width":1300,"height":900}); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e))); pg.add_init_script(FAKE)
    pg.goto("http://127.0.0.1:4500/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    args=lambda: open("/tmp/fake_claude_args.txt").read()
    ok("with the chat open there is no floating button; the mic is in the chat", T("talk-float").count()==0 and T("chat-mic").count()==1)
    home=T("chat-mic").bounding_box()
    T("btn-chat").click(); pg.wait_for_timeout(60); mid=T("talk-btn").bounding_box(); pg.wait_for_timeout(700)
    fl=T("talk-btn").bounding_box(); vp=pg.viewport_size
    ok("closing the chat leaves the voice button on screen", T("talk-float").count()==1 and T("chat-mic").count()==0)
    bar=pg.locator(".shell-bar").bounding_box(); inside=lambda r,o: r["x"]>=o["x"] and r["y"]>=o["y"] and r["x"]+r["width"]<=o["x"]+o["width"] and r["y"]+r["height"]<=o["y"]+o["height"]
    ok("it rests in the bar, where it covers no part of the page", inside(fl,bar))
    ok("it slides there from where it sat in the chat, it does not jump", abs(mid["x"]-fl["x"])>3 or abs(mid["y"]-fl["y"])>3)
    c=pg.locator(".corner").bounding_box(); ok("it does not sit on the chart's own corner controls", fl["x"]+fl["width"]<c["x"] or fl["y"]+fl["height"]<c["y"])
    hit=lambda a,b: not (a["x"]+a["width"]<=b["x"] or b["x"]+b["width"]<=a["x"] or a["y"]+a["height"]<=b["y"] or b["y"]+b["height"]<=a["y"])
    sb=T("steps-btn").bounding_box(); ok("the chart's step-list button moves over, so nothing is covered", not hit(fl,sb))
    T("steps-btn").click(); pg.wait_for_timeout(400); ok("and the step list still opens", T("steps-btn").get_attribute("aria-expanded")=="true"); T("steps-btn").click(); pg.wait_for_timeout(300)
    pg.screenshot(path=D+"/float.png")
    pg.evaluate("window.__say='Add a step for refunds'"); T("talk-btn").click(); pg.wait_for_timeout(200)
    ok("pressing it starts listening, and says so", "Listening" in T("talk-bubble").inner_text() and T("talk-btn").get_attribute("aria-pressed")=="true")
    pg.wait_for_timeout(3000)
    ok("what you said is sent without opening the chat", "Add a step for refunds" in args())
    ok("the reply shows in a bubble beside the button", T("talk-bubble").count()==1 and len(T("talk-bubble").inner_text())>3 and "Listening" not in T("talk-bubble").inner_text())
    ok("the reply is read aloud", len(pg.evaluate("window.__spoken"))>=1)
    pg.screenshot(path=D+"/reply.png")
    ev=[json.loads(x) for x in open(D+"/record.ndjson") if x.strip()]; me=[e for e in ev if e["type"]=="chat.msg" and e.get("who")=="you"]
    ok("the conversation is kept in the record", any("refunds" in e.get("text","") for e in me) and any(e["type"]=="chat.msg" and e.get("who")=="ai" for e in ev))
    pg.wait_for_timeout(9500); ok("the bubble fades after a few seconds", T("talk-bubble").count()==0)
    T("btn-chat").click(); pg.wait_for_timeout(700)
    ok("opening the chat puts the mic back in it and takes the floating one away", T("talk-float").count()==0 and T("chat-mic").count()==1)
    ok("the spoken exchange is there in the chat", "refunds" in pg.locator(".chat").inner_text() if pg.locator(".chat").count() else "refunds" in pg.inner_text("body"))
    pg.evaluate("window.__say='typed by voice'"); T("chat-mic").click(); pg.wait_for_timeout(900)
    ok("with the chat open, speech lands in the box and is not sent", T("chat-input").input_value().strip()=="typed by voice" and "typed by voice" not in args())
    # a phone: the button is in the bar whenever the chat is not the page you are on
    ph=b.new_page(viewport={"width":390,"height":844}); ph.add_init_script(FAKE); ph.goto("http://127.0.0.1:4500/"); ph.wait_for_timeout(3500)
    f=ph.locator('[data-testid="talk-btn"]')
    ok("on a phone it is in the bar beside the flowchart", f.count()==1 and inside(f.bounding_box(), ph.locator(".shell-bar").bounding_box()))
    fb=f.bounding_box(); over=[s for s in ph.locator('.steps-btn, .corner button, .shell-bar button:not([data-testid="talk-btn"])').all() if s.is_visible() and not (fb["x"]+fb["width"]<=s.bounding_box()["x"] or s.bounding_box()["x"]+s.bounding_box()["width"]<=fb["x"] or fb["y"]+fb["height"]<=s.bounding_box()["y"] or s.bounding_box()["y"]+s.bounding_box()["height"]<=fb["y"])]
    ok("on a phone it covers no other button", not over)
    ph.screenshot(path=D+"/phone.png")
    # no microphone at all: no button
    nm=b.new_page(viewport={"width":1300,"height":900}); nm.add_init_script("delete window.SpeechRecognition; delete window.webkitSpeechRecognition; Object.defineProperty(window,'webkitSpeechRecognition',{value:undefined}); Object.defineProperty(window,'SpeechRecognition',{value:undefined});"); nm.goto("http://127.0.0.1:4500/"); nm.wait_for_timeout(3000); nm.locator('[data-testid="btn-chat"]').click(); nm.wait_for_timeout(600)
    ok("a browser with no microphone shows no voice button, only the one for typing", nm.locator('[data-testid="talk-btn"]').count()==0 and nm.locator('[data-testid="talk-type"]').count()==1)
    nm.locator('[data-testid="talk-type"]').click(); nm.wait_for_timeout(600)
    ok("the typing button opens the chat", nm.locator('[data-testid="chat-input"]').is_visible())
    ok("no page errors", not errs); print(errs[:2])
    b.close()
finally: srv.terminate()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
