"""A voice server behind the helper: listening has no time limit, long text is read to the end in pieces, and the settings change it."""
import subprocess, time, os, shutil, sys, json
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D="/tmp/tyro-voice"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
ASKED=D+"/asked.ndjson"
fake=subprocess.Popen([sys.executable, os.path.join(ROOT,"tests/fake_voice.py"), "4519", ASKED])
env=dict(os.environ, CLAUDE_BIN=os.path.join(ROOT,"tests/fake_claude.sh"), PORT="4502", LOG_FILE=D+"/record.ndjson", VOICE_URL="http://127.0.0.1:4519/", VOICE_SAY_MODEL="test/speaker", VOICE_HEAR_MODEL="test/listener", VOICE_NAME="Ryan", VOICE_NAMES="Ryan, Aiden")
srv=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
res=[]
def ok(name,c): res.append(bool(c)); print(("ok   " if c else "FAIL ")+name)
asked=lambda: [json.loads(x) for x in open(ASKED)] if os.path.exists(ASKED) else []
LONG=" ".join(f"Sentence number {i} explains one more part of this step in plain words." for i in range(1,61))
try:
  with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--autoplay-policy=no-user-gesture-required"])
    cx=b.new_context(viewport={"width":1300,"height":900}, permissions=["microphone"]); pg=cx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:4502/"); pg.wait_for_timeout(3500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    args=lambda: open("/tmp/fake_claude_args.txt").read()
    # settings
    T("chat-set-btn").click(); pg.wait_for_timeout(400)
    st=T("voice-state").inner_text()
    ok("the settings say a voice server is connected and name what it uses", "connected" in st and "speaker" in st and "listener" in st and "Ryan" in st)
    ok("and that there is no time limit", "no time limit" in st)
    T("voice-test").click(); pg.wait_for_timeout(1500)
    ok("Hear it plays the voice through the server", any("voice Tyroflow will use" in (a.get("say") or "") for a in asked()))
    T("voice-name").select_option("Aiden"); pg.wait_for_timeout(600)
    ok("picking another voice is kept", json.load(open(D+"/voice.json"))["voice"]=="Aiden" and "Aiden" in T("voice-state").inner_text())
    T("voice-speed").select_option("1.15"); pg.wait_for_timeout(500)
    T("settings-close").click()
    # listening, well past fifteen seconds
    T("btn-chat").click(); pg.wait_for_timeout(800)
    T("talk-btn").click(); pg.wait_for_timeout(600)
    ok("the voice button listens through the server", "Listening" in T("talk-bubble").inner_text())
    pg.wait_for_timeout(24000)
    ok("it is still listening after 24 seconds", T("talk-btn").get_attribute("aria-pressed")=="true")
    T("talk-btn").click(); pg.wait_for_timeout(3500)
    h=[a for a in asked() if a.get("hear")]
    ok("the whole recording reached the voice server", len(h)==1 and 22 <= h[0]["seconds"] <= 27)
    ok("as plain sound at 16,000 samples a second, one channel", h and h[0]["rate"]==16000 and h[0]["channels"]==1 and h[0]["model"]=="test/listener")
    ok("what was heard is sent to the AI", "Add a step for refunds" in args())
    said=[a for a in asked() if a.get("say") and "voice Tyroflow" not in a["say"]]
    ok("the reply is read aloud by the server voice, in the picked voice and speed", len(said)>=1 and said[-1]["voice"]=="Aiden" and abs(said[-1]["speed"]-1.15)<0.01 and said[-1]["model"]=="test/speaker")
    pg.screenshot(path=D+"/float.png")
    # a long read, to the end
    T("btn-extra2").click(); pg.wait_for_timeout(1000); T("box-Your idea").click(); pg.wait_for_timeout(500)
    T("detail-text").click(); T("detail-text").fill(LONG); T("details").locator("h1").click(); pg.wait_for_timeout(600)
    before=len(asked()); T("details").locator('[data-testid="speak"]').first.click(); pg.wait_for_timeout(9000)
    got=[a["say"] for a in asked()[before:] if a.get("say")]; whole=" ".join(got)
    ok("a long write-up is sent in several pieces", len(got)>=6)
    ok("the first piece is short so sound starts quickly", got and len(got[0])<=230)
    ok("and every sentence is read, to the last one", "Sentence number 1 explains" in whole and "Sentence number 60 explains" in whole and all(f"number {i} " in whole for i in range(1,61)))
    ok("the speaker button goes back to idle when the reading ends", T("details").locator('[data-testid="speak"]').first.get_attribute("aria-pressed")=="false")
    before=len(asked()); sp=T("details").locator('[data-testid="speak"]').first; sp.click(); pg.wait_for_timeout(500); sp.click(); pg.wait_for_timeout(4000)
    ok("pressing the speaker again stops the reading", len([a for a in asked()[before:] if a.get("say")])<=4)
    # with the chat open, speech lands in the box
    T("btn-extra2").click(); T("btn-chat").click(); pg.wait_for_timeout(800)
    T("chat-mic").click(); pg.wait_for_timeout(2500); ok("the open chat says it is listening", "Listening" in T("chat-mic-note").inner_text())
    T("chat-mic").click(); pg.wait_for_timeout(2500)
    ok("with the chat open, what was heard lands in the message box", "Add a step for refunds" in T("chat-input").input_value())
    # another device needs the passcode for the voice too
    import urllib.request
    def call(path, hdr={}):
        try: return urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:4502"+path, headers=hdr)).status
        except Exception as e: return getattr(e, "code", 0)
    ok("the voice answers on this computer", call("/api/voice")==200)
    # switching the server off in settings falls back to the device's own voice
    T("chat-set-btn").click(); pg.wait_for_timeout(300); T("voice-more").click(); T("voice-url").fill(""); T("voice-say-model").click(); pg.wait_for_timeout(700)
    ok("clearing the address switches the voice server off", "No voice server" in T("voice-state").inner_text())
    T("voice-url").fill("ftp://nope"); T("voice-say-model").click(); pg.wait_for_timeout(700)
    ok("an address that is not a web address is refused", json.load(open(D+"/voice.json"))["url"]=="")
    ok("no page errors", not errs); print(errs[:2])
    b.close()
finally: srv.terminate(); fake.terminate()
# a second helper that treats every caller as another device: the voice needs the passcode
env2=dict(env, PORT="4503", TREAT_ALL_AS_REMOTE="1", LOG_FILE=D+"/r2/record.ndjson"); s2=subprocess.Popen(["node",os.path.join(ROOT,"app/helper/server.mjs")],env=env2,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
try:
    import urllib.request
    def code(path, data=None):
        try: return urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:4503"+path, data=data)).status
        except Exception as e: return getattr(e, "code", 0)
    ok("from another device the voice needs the passcode", code("/api/voice")==401 and code("/api/voice/say", b'{"text":"hi"}')==401 and code("/api/voice/hear", b"x"*500)==401)
finally: s2.terminate()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
