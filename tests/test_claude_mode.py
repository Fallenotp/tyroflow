import subprocess, time, json
from playwright.sync_api import sync_playwright
FAKE = r"""
(() => {
  const load = () => JSON.parse(localStorage.getItem('fakedb') || '{}');
  const subs = [];
  const notify = () => subs.forEach((f) => f());
  const snapOf = (col) => { const all = load(); const docs = Object.keys(all).filter((p) => p.startsWith(col + '/') && p.slice(col.length + 1).indexOf('/') < 0).sort().map((p) => ({ id: p.slice(col.length + 1), exists: true, data: () => all[p] })); return { docs, size: docs.length, empty: !docs.length }; };
  const db = {
    collection: (col) => ({ onSnapshot: (next) => { const f = () => next(snapOf(col)); subs.push(f); setTimeout(f, 50); return () => {}; } }),
    doc: (path) => ({ set: async (data) => { const all = load(); all[path] = JSON.parse(JSON.stringify(data)); localStorage.setItem('fakedb', JSON.stringify(all)); window.__writes = (window.__writes || 0) + 1; setTimeout(notify, 20); } }),
  };
  window.__asked = [];
  const sample = async (input, opts) => { window.__asked.push({ input, tier: opts && opts.modelTier, cache: opts && opts.cache, images: opts && opts.images ? opts.images.map((b) => b.type + ':' + b.size) : null });
    const full = 'Good idea. I have added a step for sharing it.\nCHART: [{"op":"add_box","id":"share","name":"Share it","short":"Send the link","about":"The link is sent to the people who should use it.","after":"done"},{"op":"add_line","from":"done","to":"share","words":"the link"}]';
    if (opts && opts.onText) { opts.onText({ text: 'Good idea.' }); await new Promise((r) => setTimeout(r, 150)); opts.onText({ text: full }); }
    return { text: full, truncated: false }; };
  window.__spoken = [];
  const tts = { speak: async (t) => { window.__spoken.push(t); }, stop: () => {}, onState: () => {} };
  let fin = null, st = null;
  const dictation = { start: async () => { st && st({ state: 'listening' }); setTimeout(() => { fin && fin({ text: 'add a sharing step' }); }, 100); }, stop: async () => { st && st({ state: 'idle' }); }, onFinal: (f) => { fin = f; }, onPartial: () => {}, onState: (f) => { st = f; } };
  const desktop = { install: { state: async () => 'available', request: () => { window.__installAsked = true; } } };
  sample.limits = async () => ({ images: true });
  window.__saved = [];
  const downloads = { save: async ({ filename, data }) => { window.__saved.push({ filename, size: typeof data === 'string' ? data.length : data.size, kind: typeof data === 'string' ? 'text' : data.type }); } };
  const caps = { db, user: { id: async () => 'u123' }, sample, tts, dictation, desktop, downloads };
  window.claude = { use: async (n) => caps[n] || null };
})();
"""
srv = subprocess.Popen(["python3","-m","http.server","4340","-d","app/dist"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={"width":1400,"height":850}, color_scheme="dark"); cx.add_init_script(FAKE); pg=cx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:4340/"); pg.wait_for_timeout(2800); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    ok("page loads from relative file paths (as a hosted page must)", T("chart").count()==1 and pg.locator(".box").count()==6)
    ok("inside Claude the chat is connected with no helper", T("chat-input").is_enabled())
    ok("Install as app button shows where Claude offers it", T("btn-install").count()==1)
    T("btn-install").click(); ok("...and asks Claude to install", pg.evaluate("window.__installAsked")==True)
    ok("a mic button shows where dictation is offered", T("chat-mic").count()==1)
    T("chat-mic").click(); pg.wait_for_timeout(500)
    ok("talking fills in the message box", T("chat-input").input_value()=="add a sharing step")
    T("chat-set-btn").click(); 
    ok("the Claude Code-only switches are hidden inside Claude", T("set-settings").count()==0 and T("set-connections").count()==0 and T("set-model").count()==1)
    T("set-model").select_option("claude-opus-5-5"); T("settings-close").click()
    # read the half-written answer in one look, many times over: asking twice (is it there? what does it say?) loses the race when it finishes in between
    pg.evaluate("""() => { window.__seen = ''; const look = () => { const e = document.querySelector('[data-testid="streaming"]'); if (e && e.innerText.includes('Good idea.')) window.__seen = e.innerText; }; window.__look = setInterval(look, 10); look(); }""")
    T("chat-send").click(); pg.wait_for_timeout(400); pg.evaluate("clearInterval(window.__look)")
    ok("the answer appears as it is written", "Good idea." in pg.evaluate("window.__seen"))
    pg.wait_for_timeout(1500)
    asked=pg.evaluate("window.__asked")[0]
    ok("Claude is asked directly, with the rules and the packet", "plain English" in asked["input"] and "[id done] Working app" in asked["input"] and "The person now says: add a sharing step" in asked["input"])
    ok("model choice is passed on, and chat is never replayed from cache", asked["tier"]=="complex" and asked["cache"]==False)
    ok("answer shows without the hidden chart line", "added a step for sharing it" in T("msg-ai").inner_text() and "CHART" not in T("msg-ai").inner_text())
    ok("Claude drew the box and the line", T("box-Share it").count()==1 and T("line-done_to_share").count()==1)
    T("more-Share it").click(); pg.wait_for_timeout(300); pg.locator('[data-testid="drop-Share it"] [data-testid="speak"]').click(); pg.wait_for_timeout(300)
    ok("the speaker uses Claude's voice", any("Share it. The link is sent" in s for s in pg.evaluate("window.__spoken")))
    pg.wait_for_timeout(800)
    store=json.loads(pg.evaluate("localStorage.getItem('fakedb')"))
    paths=list(store.keys())
    ok("the record is saved in Claude's store, in the person's private area", len(paths)>=1 and all(p.startswith("data/users/u123/log-") for p in paths))
    ok("many actions are kept in few documents", len(paths)==1 and len(store[paths[0]]["events"])>=5)
    ok("every action carries its own id", all(e.get("k") for e in store[paths[0]]["events"]))
    pg.evaluate("Object.keys(localStorage).filter(k => /^flowchart\\.(log|change)/.test(k)).forEach(k => localStorage.removeItem(k))"); pg.reload(); pg.wait_for_timeout(3500)
    T("chat-back").click(); pg.wait_for_timeout(300)
    ok("after reopening, everything comes back from Claude's store", T("box-Share it").count()==1 and T("msg-ai").count()==1)
    # a second device: same store, different device id
    before=json.loads(pg.evaluate("localStorage.getItem('fakedb')"))
    pg.evaluate("localStorage.setItem('tyroflow.device','otherdevice1')"); pg.reload(); pg.wait_for_timeout(3000)
    T("btn-scratch").click(); pg.wait_for_timeout(600); T("note-input").fill("from the second device"); T("note-input").press("Enter"); pg.wait_for_timeout(900)
    store=json.loads(pg.evaluate("localStorage.getItem('fakedb')"))
    # every open page of the app writes documents of its own; what was there before is there word for word
    ok("a second device writes its own pages and never overwrites the first", any("otherdevice1" in p and p not in before for p in store) and all(store.get(p)==d for p,d in before.items()))
    ok("...and still sees what the first device did", T("note").count()==1 and pg.locator('[data-testid="box-Share it"]').count()==1)
    # pictures and saving, inside Claude
    from PIL import Image; Image.new("RGB",(900,600),(30,120,220)).save("/tmp/blue.png")
    T("chat-file").set_input_files("/tmp/blue.png"); pg.wait_for_timeout(900); T("chat-input").fill("what is this?"); T("chat-send").click(); pg.wait_for_timeout(1500)
    last=pg.evaluate("window.__asked[window.__asked.length-1]")
    ok("inside Claude a picture goes to Claude with the message", last["images"] and last["images"][0].startswith("image/jpeg:") and "attached a picture" in last["input"] and T("msg-pic").count()==1)
    T("btn-extra1").click(); pg.wait_for_timeout(900); T("plan-save").click(); pg.wait_for_timeout(500)
    T("btn-plans").click(); pg.wait_for_timeout(300); T("save-picture").click(); pg.wait_for_timeout(5000)
    sv=pg.evaluate("window.__saved")
    ok("inside Claude, Save as a file hands the plan to Claude's save sheet", any(x["filename"]=="plan.md" and x["size"]>100 for x in sv))
    ok("inside Claude, Save the chart as a picture hands over a PNG", any(x["filename"].endswith(".png") and x["kind"]=="image/png" and x["size"]>5000 for x in sv))
    ok("no page errors", not errs)
    if errs: print(errs[:3])
    b.close()
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
