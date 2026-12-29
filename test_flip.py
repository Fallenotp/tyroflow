# The two-faced panel: the Details panel turns over on a tap.
# Run: /opt/homebrew/bin/python3.11 test_flip.py     (needs the installed Google Chrome, nothing is downloaded)
# fresh_app.py builds and serves the page. The last line is "flip: N pass, M fail"; exit 1 if any case fails.
import json, sys
from playwright.sync_api import sync_playwright
from fresh_app import serve

R = []

def ok(name, cond, why=""):
    R.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + ("" if cond or not why else "  [" + str(why) + "]"))

# the cosine of the turn angle: 1 flat to the front, -1 flat to the back, 0 edge on (half turned)
COS = r"""(el) => { const t = getComputedStyle(el).transform; if (t === 'none') return 1;
  const a = t.match(/matrix3d\((.*)\)/); if (a) return parseFloat(a[1].split(',')[0]);
  const b = t.match(/matrix\((.*)\)/); return parseFloat(b[1].split(',')[0]); }"""
# tap the flip control from inside the page at time 0 and sample the cosine every frame for `ms`
SAMPLE = r"""([ms, second]) => new Promise((res) => {
  const panel = document.querySelector('[data-testid="flip-panel"]'), turner = panel.querySelector('.flip-turner'), btn = panel.querySelector('[data-testid="flip-btn"]');
  const cos = (%s)(turner); const out = []; const marks = {}; const t0 = performance.now(); let again = second < 0;
  btn.click();
  const step = () => { const t = performance.now() - t0; const c = (%s)(turner); out.push([t, c]);
    if (!again && t >= second) { marks.before = c; marks.t = t; again = true; btn.click(); }
    if (t < ms) requestAnimationFrame(step); else res({ out, marks, face: panel.dataset.face }); };
  requestAnimationFrame(step); })""" % (COS, COS)

def page(b, url, reduced=False, init=None):
    cx = b.new_context(viewport={"width": 1400, "height": 850}, color_scheme="dark", reduced_motion="reduce" if reduced else "no-preference")
    if init: cx.add_init_script(init)
    pg = cx.new_page(); pg.set_default_timeout(4000); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(1500)
    pg.click('[data-testid="btn-extra2"]'); pg.wait_for_timeout(600)
    return cx, pg, errs

def face(pg): return pg.evaluate("document.querySelector('[data-testid=\"flip-panel\"]').dataset.face")
def cos(pg): return pg.evaluate("(%s)(document.querySelector('.flip-turner'))" % COS)
FLIP = '[data-testid="flip-panel"] [data-testid="flip-btn"]'
STAGE = '[data-flip-face="back"] canvas'

def case(name, fn, *a):
    try: fn(name, *a)
    except Exception as e: ok(name, False, type(e).__name__ + ": " + str(e).splitlines()[0][:120])

def rule1(name, b, url):
    cx, pg, _ = page(b, url)
    s = [face(pg)]
    pg.click(FLIP); pg.wait_for_timeout(450); s += [face(pg), round(cos(pg), 3)]
    pg.click(FLIP); pg.wait_for_timeout(450); s += [face(pg), round(cos(pg), 3)]
    cx.close(); ok("rule 1: a tap shows the back, a second tap shows the front", s == ["front", "back", -1.0, "front", 1.0], s)

def rule2(name, b, url):
    cx, pg, _ = page(b, url)
    dur = pg.evaluate("getComputedStyle(document.querySelector('.flip-turner')).transitionDuration")
    secs = [float(x[:-1]) for x in dur.split(", ") if x.endswith("s") and not x.endswith("ms")]
    no_poster = pg.locator('[data-testid="flip-poster"]').count() == 0
    r = pg.evaluate(SAMPLE, [700, 70])
    out, m = r["out"], r["marks"]; cs = [c for _, c in out]
    jump = max(abs(a - c) for a, c in zip(cs, cs[1:]))
    rest = cs[-3:]; at_rest = all(abs(c) > 0.999 for c in rest)
    cx.close()
    good = bool(secs) and 0 < max(secs) <= 0.25 and no_poster and m.get("before", 1) < 0.99 and jump < 0.6 and at_rest and rest[-1] > 0.999 and r["face"] == "front"
    ok("rule 2: turn is 250 ms or less; a second tap mid-turn reverses it and it never ends half turned", good,
       dict(duration=dur, poster_absent=no_poster, cos_at_second_tap=m.get("before"), biggest_jump=round(jump, 2), last=rest, face=r["face"]))

def tab_walk(pg):
    seen = set(); where = "(() => { const f = document.activeElement.closest('[data-flip-face]'); return f ? f.dataset.flipFace : 'outside'; })()"
    pg.focus(FLIP)
    for _ in range(14): pg.keyboard.press("Shift+Tab"); seen.add(pg.evaluate(where))
    pg.focus(FLIP)
    for _ in range(40): pg.keyboard.press("Tab"); seen.add(pg.evaluate(where))
    return seen

def rule3(name, b, url):
    cx, pg, _ = page(b, url)
    # a probe button on each face, so reaching a face by Tab is judged whatever the faces hold (the back has no control yet)
    pg.evaluate("document.querySelectorAll('[data-flip-face]').forEach(f => { const x = document.createElement('button'); x.textContent = 'probe'; f.appendChild(x); })")
    inert_front = pg.evaluate("[document.querySelector('[data-flip-face=back]').hasAttribute('inert'), document.querySelector('[data-flip-face=front]').hasAttribute('inert')]")
    a = tab_walk(pg)
    pg.click(FLIP); pg.wait_for_timeout(450)
    inert_back = pg.evaluate("[document.querySelector('[data-flip-face=front]').hasAttribute('inert'), document.querySelector('[data-flip-face=back]').hasAttribute('inert')]")
    c = tab_walk(pg)
    cx.close()
    good = inert_front == [True, False] and inert_back == [True, False] and "back" not in a and "front" in a and "front" not in c and "back" in c
    ok("rule 3: the face turned away is inert; Tab and Shift+Tab never reach it, either way round", good, dict(inert_at_front=inert_front, inert_at_back=inert_back, tab_at_front=sorted(a), tab_at_back=sorted(c)))

def rule5(name, b, url):
    cx, pg, _ = page(b, url)
    pg.evaluate("window.__mark = document.querySelector('[data-flip-face=front]')")
    pg.fill('[data-testid="page-extra2"]', "typed before the flip")
    read = lambda: pg.evaluate("document.querySelector('[data-testid=\"page-extra2\"]').value")
    out = []
    for _ in range(2):
        pg.click(FLIP); pg.wait_for_timeout(450); out.append(pg.locator("[data-flip-face]").count())
        pg.click(FLIP); pg.wait_for_timeout(450); out.append(read())
    same = pg.evaluate("document.querySelector('[data-flip-face=front]') === window.__mark")
    cx.close()
    ok("rule 5: typed text is still there after flipping twice; the hidden face is hidden, not removed", out == [2, "typed before the flip", 2, "typed before the flip"] and same, dict(read=out, same_front_node=same))

def switch_case(label, b, url, reduced=False, init=None):
    cx, pg, _ = page(b, url, reduced, init)
    r = pg.evaluate(SAMPLE, [400, -1]); cs = [round(c, 3) for _, c in r["out"]]
    poster = pg.locator('[data-testid="flip-poster"]').is_visible()
    cap = pg.locator('[data-testid="flip-caption"]').inner_text().strip() if pg.locator('[data-testid="flip-caption"]').count() else ""
    canv = pg.locator('[data-testid="flip-panel"] canvas').count()
    cx.close()
    only_ends = set(cs) <= {1.0, -1.0} and cs[-1] == -1.0 and r["face"] == "back"
    ok("rule 4: " + label + " turns at once, no rotation, still poster with a caption, no canvas", only_ends and poster and len(cap) > 0 and canv == 0,
       dict(distinct=sorted(set(cs))[:6], face=r["face"], poster=poster, caption=cap[:30], canvases=canv))

def keep_picture(name, b, url):
    cx, pg, errs = page(b, url)
    try:
        pg.click(FLIP)
        keep = pg.get_by_role("button", name="Keep", exact=True)
        keep.wait_for()
        stage = pg.locator(STAGE)
        stage.wait_for()
        assert stage.count() == 1 and cos(pg) < -0.999
        shown = stage.evaluate("""c => ({seed: +c.dataset.seed, act: c.dataset.routine,
            variant: +c.dataset.variant, window: [Math.round(c.getBoundingClientRect().width),
            Math.round(c.getBoundingClientRect().height)]})""")
        keep.click()
        events = pg.evaluate(r"""() => Object.keys(localStorage).filter(k => k.startsWith('flowchart.change.')).map(k => JSON.parse(localStorage[k]))
            .filter(e => e.type === 'archive.kept')""")
        assert len(events) == 1, events
        event = events[0]
        assert {k: event[k] for k in shown} == shown, event
        assert event["panel"] == "extra2" and event["plan"] == "first", event
        assert set(event) == {"type", "seed", "act", "variant", "window", "panel", "plan", "when", "t", "k"}
        assert len(json.dumps(event, separators=(",", ":")).encode()) <= 250
        pg.get_by_text("Kept pictures", exact=True).click()
        assert shown["act"] in pg.locator(".flip-archive li").first.inner_text()
        assert not errs, errs
        ok(name, True)
    finally:
        cx.close()

def replay_list(name, b, url):
    def event(n, **fields):
        return dict(dict(t=n, k=f"k{n}", type="archive.kept", seed=1000+n, act="mower",
                         variant=2, window=[550, 420], panel="extra2", plan="first", when=n), **fields)
    log = "\n".join(json.dumps(e) for e in [
        *(event(n) for n in range(1, 52)),
        event(52, plan="other"), event(53, seed=None),
    ])
    cx, pg, errs = page(b, url, init=f"localStorage.setItem('flowchart.log', {json.dumps(log)})")
    try:
        pg.click(FLIP)
        pg.get_by_text("Kept pictures", exact=True).click()
        pg.get_by_text("plays again, not always exactly the same", exact=True).wait_for()
        items = pg.locator(".flip-archive li")
        assert items.count() == 50, items.count()
        pg.set_viewport_size({"width": 1050, "height": 850})
        items.first.get_by_role("button").click()
        pg.wait_for_function("""() => {
          const c = document.querySelector('[data-flip-face=back] canvas');
          return c?.dataset.seed === '1051' && c.dataset.routine === 'mower' && c.dataset.variant === '2'
            && Math.round(c.getBoundingClientRect().width) === 550
            && Math.round(c.getBoundingClientRect().height) === 420;
        }""")
        assert pg.locator(STAGE).count() == 1
        assert not errs, errs
        ok(name, True)
    finally:
        cx.close()

# The stage schedules its first frame just after observing its canvas. Track that callback and
# its later requests, observer, and exit timer without counting other panel activity.
STAGE_PROBE = r"""(() => {
    const { observe, disconnect } = IntersectionObserver.prototype;
    const request = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window);
    const timeout = window.setTimeout.bind(window), clear = window.clearTimeout.bind(window);
    const callbacks = new WeakSet(), frames = new Set(), exits = new Set(), observers = new Set();
    let starting = false;
    IntersectionObserver.prototype.observe = function (node) {
        if (node.matches('[data-flip-face=back] canvas')) { starting = true; observers.add(this); }
        return observe.call(this, node);
    };
    IntersectionObserver.prototype.disconnect = function () {
        observers.delete(this);
        return disconnect.call(this);
    };
    window.requestAnimationFrame = (fn) => {
        if (starting) { starting = false; callbacks.add(fn); }
        if (!callbacks.has(fn)) return request(fn);
        const id = request((now) => { frames.delete(id); fn(now); });
        frames.add(id);
        return id;
    };
    window.cancelAnimationFrame = (id) => { frames.delete(id); cancel(id); };
    window.setTimeout = (fn, ms, ...args) => {
        if (ms !== 580) return timeout(fn, ms, ...args);
        const id = timeout((...values) => { exits.delete(id); fn(...values); }, ms, ...args);
        exits.add(id);
        return id;
    };
    window.clearTimeout = (id) => { exits.delete(id); clear(id); };
    window.pictureWork = () => [frames.size, exits.size, observers.size];
})()"""

def stop_picture(name, b, url):
    cx, pg, _ = page(b, url, init=STAGE_PROBE)
    try:
        def start():
            pg.click(FLIP)
            pg.locator(STAGE).wait_for()
            pg.wait_for_function("pictureWork()[0] === 1 && pictureWork()[2] === 1")

        def stopped():
            pg.wait_for_function("pictureWork().every(n => n === 0)")
            assert pg.locator(STAGE).count() == 0

        start()
        pg.click(FLIP)
        stopped()
        start()
        pg.click('[data-testid="btn-extra2"]')
        stopped()
        pg.click('[data-testid="btn-extra2"]')
        start()
        pg.evaluate("""addEventListener('pagehide', () =>
            sessionStorage.setItem('pictureWorkOnLeave', JSON.stringify(pictureWork())))""")
        pg.goto(url + "?left-picture")
        assert pg.evaluate("sessionStorage.getItem('pictureWorkOnLeave')") == "[0,0,0]"
        ok(name, True)
    finally:
        cx.close()

def main():
    srv, url = serve()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(channel="chrome")
            case("rule 1", rule1, b, url); case("rule 2", rule2, b, url); case("rule 3", rule3, b, url); case("rule 5", rule5, b, url)
            case("rule 4 reduced", lambda n: switch_case("reduced motion", b, url, reduced=True), )
            case("rule 4 playful", lambda n: switch_case("Playful motion off", b, url, init="localStorage.setItem('tyroflow.playful','0')"), )
            case("rule 4 acts", lambda n: switch_case("Acts off", b, url, init="localStorage.setItem('tyroflow.acts','0')"), )
            flip_results = R[:]
            case("Keep saves one recipe and shows it in the list", keep_picture, b, url)
            case("the capped list replays the saved act in its original window", replay_list, b, url)
            case("flip-back, close and page leave release the stage and timer", stop_picture, b, url)
            b.close()
    finally:
        srv.shutdown()
    kept_results = R[len(flip_results):]
    print(f"pictures: {sum(kept_results)}/{len(kept_results)} passed")
    n = sum(flip_results)
    print("flip: %d pass, %d fail" % (n, len(flip_results) - n))
    sys.exit(0 if flip_results == [True] * 7 and kept_results == [True] * 3 else 1)

if __name__ == "__main__":
    main()
