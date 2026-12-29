# The app at phone and tablet sizes, with touch on. Every check is something a finger or an eye would trip on.
# Run: /opt/homebrew/bin/python3.11 test_phone.py     (fresh_app.py builds and serves the page; the helper is played by this test, so no AI runs)
import json, re, sys
from playwright.sync_api import sync_playwright
from fresh_app import serve

R = []
def ok(name, bad): R.append(not bad); print(("PASS " if not bad else "FAIL ") + name + (f"  [{str(bad)[:260]}]" if bad else ""), flush=True)

LONG = "Please look at https://example.org/a/very/long/address/that/does/not/break/anywhere/at/all/allotment-club-watering-rota and tell me what you think of it"
PHONES = {"small phone": (360, 800), "phone": (390, 844), "phone sideways": (844, 390)}
TABLET = {"tablet": (820, 1180)}

# what a finger can press, with any larger touch area the style gives it (an ::after that reaches past the edges)
FINGER = r"""(e) => { const r = e.getBoundingClientRect(), a = getComputedStyle(e, '::after'); let w = r.width, h = r.height;
  if (a.content !== 'none' && a.position === 'absolute') { const k = r.width / (e.offsetWidth || r.width); w = Math.max(w, parseFloat(a.width) * k || 0); h = Math.max(h, parseFloat(a.height) * k || 0); } return [w, h]; }"""
SMALL = r"""(sel) => { const finger = %s, bad = []; for (const e of document.querySelectorAll(sel)) { if (!e.checkVisibility() || e.closest('[inert]') || getComputedStyle(e).pointerEvents === 'none') continue;
  const r = e.getBoundingClientRect(); if (r.width < 2 || r.bottom < 0 || r.top > innerHeight) continue; const [w, h] = finger(e);
  if (w < 43.5 || h < 43.5) bad.push([(e.dataset.testid || e.className || e.innerText).toString().slice(0, 30), Math.round(w), Math.round(h)]); } return bad; }""" % FINGER
# two things on the screen that share space, when neither is inside the other
OVERLAP = r"""([a, b]) => { const seen = (s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility() && !e.closest('[inert]')).map((e) => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width > 1 && r.height > 1);
  const bad = []; for (const [x, p] of seen(a)) for (const [y, q] of seen(b)) { if (x === y || x.contains(y) || y.contains(x)) continue;
    const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (w > 1.5 && h > 1.5) bad.push([(x.dataset.testid || x.className).toString().slice(0, 24), (y.dataset.testid || y.className || y.innerText).toString().slice(0, 24), Math.round(w), Math.round(h)]); } return bad; }"""

# hints that do not fit their box
HINTS = """() => { const c = document.createElement('canvas').getContext('2d'); return [...document.querySelectorAll('input[placeholder]')].filter(e => e.checkVisibility() && !e.closest('[inert]')).map(e => { const s = getComputedStyle(e); c.font = s.font; return [e.placeholder, Math.round(c.measureText(e.placeholder).width), Math.round(e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight))]; }).filter(x => x[1] > x[2]); }"""

class App:
    def __init__(self, browser, url, size, events=()):
        w, h = size; self.phone = min(size) < 600; log = "".join(json.dumps(e) + "\n" for e in events); kept = log.splitlines()
        self.cx = browser.new_context(viewport={"width": w, "height": h}, screen={"width": w, "height": h}, is_mobile=True, has_touch=True, color_scheme="dark")
        self.cx.add_init_script("localStorage.setItem('tyroflow.usageNoticeSeen','seen'); localStorage.setItem('flowchart.examples','done')")
        pg = self.pg = self.cx.new_page(); pg.set_default_timeout(5000)
        def helper(route):
            path, post = route.request.url.split("/api/")[1].split("?")[0], route.request.method == "POST"
            if path == "log" and post: kept.append(route.request.post_data); return route.fulfill(json={"ok": True, "count": len(kept)})
            if path == "log": return route.fulfill(body="".join(x + "\n" for x in kept))
            return route.fulfill(json={"count": len(kept)} if path == "log/count" else {"ok": True})
        pg.route("**/api/**", helper); pg.goto(url); pg.wait_for_timeout(1700); self.T = pg.get_by_test_id
    def tab(self, i):
        # one page at a time on a tablet too: its microphone shows only while the chat is closed
        seen = lambda x: self.T(f"pane-{x}").count() > 0 and self.T(f"pane-{x}").first.is_visible()
        if not seen(i): self.T(f"btn-{i}").click(); self.pg.wait_for_timeout(250)
        if not self.phone:
            for x in ("chat", "canvas", "scratch", "extra1", "extra2"):
                if x != i and seen(x): self.T(f"btn-{x}").click(); self.pg.wait_for_timeout(150)
        self.pg.wait_for_timeout(450)
    def settings(self): self.tab("chat"); self.T("chat-set-btn").click(); self.pg.wait_for_timeout(400)
    def step(self): self.tab("canvas"); self.pg.locator(".box").first.tap(); self.pg.wait_for_timeout(900)
    def close(self): self.cx.close()

def case(name, fn):
    try: bad = fn()
    except Exception as e: bad = type(e).__name__ + ": " + str(e).splitlines()[0]
    ok(name, bad)

def main():
    srv, url = serve()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(channel="chrome")
            chat = [{"t": 1, "k": "a", "type": "chat.msg", "who": w, "text": LONG, "about": "plan", "plan": "first"} for w in ("you",)] + [{"t": 2, "k": "b", "type": "chat.msg", "who": "ai", "text": LONG, "about": "plan", "plan": "first"}, {"t": 3, "k": "c", "type": "note.add", "id": "n1", "text": LONG * 3, "plan": "first"}]
            def look(name, size):
                phone, a = name in PHONES, App(b, url, size, chat); pg = a.pg
                a.tab("chat")
                case(f"{name}: a message with a long address can be read whole", lambda: pg.evaluate("() => { const p = document.querySelector('.chat-body').getBoundingClientRect(); return [...document.querySelectorAll('.bubble')].map(e => e.getBoundingClientRect()).filter(r => r.left < p.left - 1 || r.right > p.right + 1).map(r => [r.left, r.right]); }"))
                if phone:
                    case(f"{name}: one page at a time, with the page bar at the bottom", lambda: pg.evaluate("() => { const s = document.querySelector('.shell.phone'), b = document.querySelector('.shell-bar').getBoundingClientRect(); return s && b.bottom > innerHeight - 2 && b.top > innerHeight / 2 ? null : 'desktop layout'; }"))
                    def keyboard():
                        w, h = size; a.T("chat-input").tap(); pg.set_viewport_size({"width": w, "height": max(170, h - (336 if h > w else 200))}); a.T("chat-input").fill(LONG * 4); pg.wait_for_timeout(400)
                        r = a.T("chat-send").bounding_box(); hh = a.T("shell-bar").bounding_box()["y"]; pg.set_viewport_size({"width": w, "height": h}); a.T("chat-input").fill(""); pg.wait_for_timeout(400)
                        return None if r and r["y"] >= 0 and r["y"] + r["height"] <= hh + 1 else [r, hh]
                    case(f"{name}: Send can be reached while the keyboard is open", keyboard)
                def covering():   # an iPhone's keyboard lies over the page: the window keeps its height and only what can be seen shrinks
                    left = 190 if size[0] > size[1] else size[1] - 336
                    pg.evaluate("(h) => { Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => h }); visualViewport.dispatchEvent(new Event('resize')); }", left); a.T("chat-input").fill(LONG * 4); pg.wait_for_timeout(300)
                    r, bar = a.T("chat-send").bounding_box(), a.T("shell-bar").bounding_box()
                    pg.evaluate("() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); }"); a.T("chat-input").fill(""); pg.wait_for_timeout(300)
                    back = pg.evaluate("document.querySelector('.shell').getBoundingClientRect().height") - size[1]
                    pg.evaluate("(h) => { Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => h }); visualViewport.dispatchEvent(new Event('resize')); }", left)
                    # the keyboard goes away while the person is looking closer
                    zoomed = pg.evaluate("(h) => { Object.defineProperty(visualViewport, 'scale', { configurable: true, get: () => 1.25 }); Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => h / 1.25 }); visualViewport.dispatchEvent(new Event('resize')); const r = document.querySelector('.shell').getBoundingClientRect().height; delete visualViewport.scale; delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); return r; }", size[1])
                    if abs(zoomed - size[1]) > 2: return ["still short after the keyboard went", zoomed]
                    low = bar["y"] if phone else left
                    return None if r["y"] >= 0 and r["y"] + r["height"] <= low + 1 and (not phone or bar["y"] + bar["height"] <= left + 1) and abs(back) < 2 else [r, bar, left, back]
                case(f"{name}: Send stays above a keyboard that covers the page", covering)
                def tight():   # held sideways in Safari, an iPhone's keyboard leaves next to nothing, and Safari slides its window down the page: the box being typed in, and Send, must be in what is left
                    bad = []; events = [{"t": 9, "k": "paper", "type": "paper.set", "plan": "first", "name": "rules", "text": "# House rules"}, {"t": 9, "k": "held", "type": "note.add", "id": "h1", "text": "Check the watering schedule", "plan": "first"}]
                    room = "([h, t]) => { window.__was ??= Object.getOwnPropertyDescriptor(window, 'innerHeight'); const full = innerHeight; for (const [o, k, v] of [[visualViewport, 'height', h], [visualViewport, 'offsetTop', t], [window, 'innerHeight', full - t]]) Object.defineProperty(o, k, { configurable: true, get: () => v }); visualViewport.dispatchEvent(new Event('resize')); }"
                    look_at = "(e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 17, at = document.elementFromPoint(x, y); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), document.activeElement === e, !!at && (e === at || e.contains(at))]; }"
                    def see(what, open_, box, *more):
                        x = App(b, url, size, events); q = x.pg
                        try:
                            open_(x, q); e = q.locator(box).locator("visible=true").first; e.scroll_into_view_if_needed(); e.focus()
                            for h, top in ((69, 0), (38, 175), (-8, 0)) if size[0] > size[1] else ((373, size[1] - 373), (400, 0)):   # what a phone's browser really leaves; less than nothing with several tabs open
                                q.evaluate(room, [h, top]); q.wait_for_timeout(250); end = top + max(h, 48) + 1; r = e.evaluate(look_at)
                                if not (r[1] >= top - 1 and r[1] + min(r[3], 160) <= end and (h > 150 or r[3] <= end - top and r[2] > 200) and r[0] >= 0 and r[0] + r[2] <= size[0] + 1 and r[4] and r[5]): bad.append([what, h, top, r])
                                for m in more:
                                    was_right, r = r[0] + r[2], q.locator(m).first.evaluate(look_at); bad.extend([] if (h > 150 or r[0] >= was_right) and r[1] >= top - 1 and r[1] + r[3] <= end and r[0] + r[2] <= size[0] + 1 and r[5] else [[what, m, h, top, r]])
                                was = e.input_value(); q.keyboard.type("z"); bad.extend([] if e.input_value() != was else [[what, "takes no letter"]])
                                if more:   # pressing Send must not take the cursor: in Safari the strip would fold up before the finger is lifted, and the tap would miss
                                    c = q.locator(more[0]).first.bounding_box(); q.mouse.move(c["x"] + 20, c["y"] + 20); q.mouse.down(); bad.extend([] if e.evaluate("e => document.activeElement === e") else [[what, "Send takes the cursor"]]); q.mouse.move(5, 5); q.mouse.up(); e.focus()
                                q.evaluate("() => { delete visualViewport.height; delete visualViewport.offsetTop; Object.defineProperty(window, 'innerHeight', window.__was); visualViewport.dispatchEvent(new Event('resize')); }"); q.wait_for_timeout(120)
                                if q.evaluate("document.documentElement.classList.contains('is-tight')"): bad.append([what, "did not go back"])
                            if more:   # a finger on Send, in that strip, delivers what was typed
                                q.evaluate(room, [38 if size[0] > size[1] else 373, 0]); e.focus(); e.fill("Water the beans on Monday"); q.wait_for_timeout(200); c = q.locator(more[0]).first.bounding_box(); q.touchscreen.tap(c["x"] + c["width"] / 2, c["y"] + 18); q.wait_for_timeout(500)
                                if q.locator(".bubble", has_text="Water the beans on Monday").count() != 1: bad.append([what, "a tap on Send did not send"])
                                x.close(); return
                            # the box can lose the cursor while the keyboard is still going away (Send does that): the page must not be blank meanwhile
                            q.evaluate(room, [38 if size[0] > size[1] else 373, 0]); q.wait_for_timeout(150); e.evaluate("e => e.blur()"); q.wait_for_timeout(200)
                            if not q.evaluate("() => [...document.querySelectorAll('.shell *')].some(x => !x.children.length && x.checkVisibility({ visibilityProperty: true }))"): bad.append([what, "blank without the cursor"])
                        except Exception as err: bad.append([what, str(err).splitlines()[0][:80]])
                        x.close()
                    T = lambda i: f'[data-testid="{i}"]'; on = lambda i: (lambda x, q: x.tab(i))
                    def card(x, q): x.step(); x.T("details-edit").first.click(); q.wait_for_timeout(700)
                    def line(x, q): x.tab("canvas"); q.locator(".line-label").first.tap(); q.wait_for_timeout(700); q.locator("[data-testid^=to-editline-]").first.tap(); q.wait_for_timeout(500)
                    def paper(x, q): x.tab("extra1"); x.T("paper-rules").click(); x.T("paper-details").click(); x.T("paper-edit").click(); q.wait_for_timeout(300)
                    def blank(x, q): x.step(); q.get_by_role("button", name="Blank page").first.click(); q.wait_for_timeout(500)
                    def rename(x, q): x.tab("canvas"); x.T("btn-extra1").dispatch_event("dblclick"); q.wait_for_timeout(300)
                    def name_step(x, q): x.step(); x.tab("chat"); x.T("chat-name").click(); q.wait_for_timeout(300)
                    def plans(x, q): x.T("btn-plans").click(); q.wait_for_timeout(500)
                    see("chat", on("chat"), T("chat-input"), T("chat-send")); see("chat, long", lambda x, q: (x.tab("chat"), x.T("chat-input").fill(LONG * 3)), T("chat-input"), T("chat-send"))
                    see("new idea", on("scratch"), T("note-input")); see("held idea", on("scratch"), '[aria-label="Held idea"]'); see("details", lambda x, q: x.step(), T("detail-text")); see("checklist", lambda x, q: x.step(), T("check-input"))
                    see("step card", card, T("edit-name")); see("step card, last box", card, T("edit-proof")); see("line card", line, "[data-testid^=words-]"); see("plan editor", paper, T("paper-write")); see("blank page", blank, "textarea[data-testid^=page-]")
                    see("a page's name", rename, T("tab-name-input")); see("a step's name in the chat", name_step, T("chat-name-edit")); see("new plan", plans, T("plan-new-name")); see("settings", lambda x, q: (x.settings(), x.T("set-who").select_option("other"), q.wait_for_timeout(300)), T("other-url"))
                    return bad
                if name in ("phone", "phone sideways"): case(f"{name}: the box being typed in stays in sight above an iPhone's keyboard", tight)
                def microphone():
                    bad = []
                    for i in ("canvas", "scratch", "extra1", "extra2"):
                        a.tab(i); assert a.T("talk-btn").count() and a.T("talk-btn").first.is_visible(), "no microphone on " + i
                        bad += [[i, *x] for x in pg.evaluate(OVERLAP, ["[data-testid=talk-float]", ".shell-pane, .shell-bar button, .steps-btn, .corner"])]
                    return bad
                case(f"{name}: the microphone covers no page and no button", microphone)
                if phone and size[0] > size[1]: case(f"{name}: the light and dark switch is on every page, beside the microphone", lambda: [i for i in ("canvas", "scratch", "extra1", "extra2") if a.tab(i) or not a.T("btn-theme").is_visible()] or pg.evaluate("() => { const b = document.querySelector('.shell-bar'); return b.scrollWidth - b.clientWidth > 1 ? ['the bar spills', b.scrollWidth, b.clientWidth] : null; }"))
                for i in ("canvas", "extra1", "scratch", "chat"): a.tab(i)
                a.tab("canvas"); pg.wait_for_timeout(700)
                case(f"{name}: chart notes and area names are clear of the steps", lambda: pg.evaluate(OVERLAP, [".line-badge, .band span", ".box"]))
                case(f"{name}: chart notes and area names are clear of each other", lambda: pg.evaluate(OVERLAP, [".line-badge", ".band span, .line-label"]))
                case(f"{name}: the chart ends above its tool bar", lambda: pg.evaluate(OVERLAP, [".corner, .steps-btn", ".chart-surface, .chart .gedit-playground, .bands"]))
                case(f"{name}: the step list button and the tool bar do not touch", lambda: pg.evaluate(OVERLAP, [".corner", ".steps-btn"]))
                case(f"{name}: chart notes are not cut off at the side", lambda: pg.evaluate("() => { const c = document.querySelector('.chart').getBoundingClientRect(); return [...document.querySelectorAll('.line-badge, .line-label, .box')].map(e => [e.innerText.slice(0, 22), e.getBoundingClientRect()]).filter(([, r]) => r.left < c.left - 1 || r.right > c.right + 1).map(([t, r]) => [t, Math.round(r.left), Math.round(r.right), Math.round(c.right)]); }"))
                case(f"{name}: every button in the app's bar is wholly on the screen", lambda: pg.evaluate("() => [...document.querySelectorAll('.shell-bar button')].filter(e => e.checkVisibility()).map(e => [e.dataset.testid, e.getBoundingClientRect()]).filter(([, r]) => r.left < 0 || r.right > innerWidth).map(([t, r]) => [t, Math.round(r.left), Math.round(r.right)])"))
                case(f"{name}: the tool bar is one row, no wider than its buttons", lambda: pg.evaluate("() => { const c = document.querySelector('.corner'), r = c.getBoundingClientRect(), k = [...c.querySelectorAll('button')].filter(e => e.checkVisibility()).map(e => e.getBoundingClientRect()); const w = k.reduce((s, x) => s + x.width, 0); return new Set(k.map(x => Math.round(x.top))).size > 1 || r.width > w + 40 ? [Math.round(r.width), Math.round(w)] : null; }"))
                case(f"{name}: words on the chart are at least 11 px", lambda: pg.evaluate("() => { const z = window.__tf.playground.config.zoom; return [...document.querySelectorAll('.box *, .line-label, .line-badge, .band span')].filter(e => e.childElementCount === 0 && e.textContent.trim() && e.checkVisibility()).map(e => [e.textContent.trim().slice(0, 20), +(parseFloat(getComputedStyle(e).fontSize) * z).toFixed(1)]).filter(x => x[1] < 11).slice(0, 5); }"))
                case(f"{name}: flowchart buttons fit a finger", lambda: pg.evaluate(SMALL, ".corner button, .steps-btn, .box-pencil, .box-more, .line-label, .shell-bar button"))
                def key():
                    a.T("key").click(); pg.wait_for_timeout(300); bad = pg.evaluate("() => { const k = document.querySelector('[data-testid=mapkey]'), r = k.getBoundingClientRect(), c = document.querySelector('.chart').getBoundingClientRect(), last = k.querySelector('li:last-child'); k.scrollTop = 1e6; const l = last.getBoundingClientRect(); return r.top < c.top - 1 || l.bottom > r.bottom + 1 ? [r.top, c.top, l.bottom, r.bottom] : null; }")
                    if not bad:
                        before = a.T("key-flow").inner_text(); a.T("key-flow").click(); pg.wait_for_timeout(500); after = a.T("key-flow").inner_text(); a.T("key-flow").click(); a.T("key-flow").click(); pg.wait_for_timeout(500)
                        a.T("key-zoom").click(); pg.wait_for_timeout(200); z = pg.evaluate("window.__tf.playground.config.zoom")
                        if before == after or abs(z - 1) > 0.01: bad = ["direction or regular size does nothing", before, after, z]
                        bad = bad or pg.evaluate(SMALL, ".key-tools button")
                    a.T("key").click(); a.T("fit").click(); pg.wait_for_timeout(400); return bad
                case(f"{name}: the chart key fits, and its last line can be reached", key)
                a.step()
                case(f"{name}: hints on the step page are not cut off", lambda: pg.evaluate(HINTS))
                case(f"{name}: step page buttons fit a finger", lambda: pg.evaluate(SMALL, ".flip-btn, .details-tools button, .status button, .pane-x"))
                def top_corner():
                    bad = pg.evaluate(OVERLAP, [".flip-btn", ".details-tools button, .page-tools button, .pane-x"])
                    pg.evaluate("() => { for (const e of document.querySelectorAll('.flip-front, .flip-front *')) if (e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible') e.scrollTop = 160; }"); pg.wait_for_timeout(200)
                    return bad + pg.evaluate(OVERLAP, [".flip-btn", ".flip-scene"])
                case(f"{name}: the turn-over button touches nothing, scrolled or not", top_corner)
                case(f"{name}: a step says its area and kind in plain words", lambda: None if "in the area" not in a.T("details-kind").inner_text() and "Part of" in a.T("details-kind").inner_text() else a.T("details-kind").inner_text())
                def card():
                    if not phone: a.T("btn-canvas").click(); pg.wait_for_timeout(400); a.step()
                    a.T("details-edit").first.click(); pg.wait_for_timeout(900)
                    bad = pg.evaluate("() => { const c = document.querySelector('.drop.edit').getBoundingClientRect(), f = document.querySelector('.shell.phone') ? document.querySelector('.shell-bar').getBoundingClientRect().top : document.querySelector('.chart-surface').getBoundingClientRect().bottom; return c.bottom > f + 1 ? [c.top, c.bottom, f] : null; }")
                    pg.locator('.drop.edit [aria-label="Close"]').first.click(); pg.wait_for_timeout(300); return bad
                case(f"{name}: the edit card ends above what is under it", card)
                a.tab("extra1")
                case(f"{name}: plan buttons fit a finger and stay on one line", lambda: pg.evaluate(SMALL, ".plan-tools button") + pg.evaluate("() => [...document.querySelectorAll('.plan-tools button')].filter(e => { const g = document.createRange(); g.selectNodeContents(e); return new Set([...g.getClientRects()].filter(r => r.width > 20).map(r => Math.round(r.top))).size > 1; }).map(e => e.innerText)"))
                case(f"{name}: plan text does not show through the plan buttons", lambda: pg.evaluate("() => { const e = document.querySelector('.plan-tools'); return /^rgba.*, 0\\)$/.test(getComputedStyle(e).backgroundColor) ? 'see-through' : null; }"))
                a.tab("scratch")
                case(f"{name}: hints on the scratch pad are not cut off", lambda: pg.evaluate(HINTS))
                case(f"{name}: a held idea shows all of its words", lambda: pg.evaluate("() => [...document.querySelectorAll('.notes textarea')].filter(e => { const r = e.getBoundingClientRect(), p = e.closest('.shell-pane').getBoundingClientRect(); return e.scrollHeight > e.clientHeight + 2 || r.right > p.right || r.left < p.left; }).map(e => [e.scrollHeight, e.clientHeight, e.getBoundingClientRect().right])"))
                a.settings()
                case(f"{name}: settings buttons fit a finger", lambda: pg.evaluate(SMALL, ".settings-top button, .settings-toc button, .settings .seg button"))
                if phone:
                    case(f"{name}: a choice in settings shows its whole name", lambda: pg.evaluate("() => { const c = document.createElement('canvas').getContext('2d'); return [...document.querySelectorAll('.settings-main select')].filter(e => e.checkVisibility()).map(e => { const s = getComputedStyle(e); c.font = s.font; return [e.selectedOptions[0].text, c.measureText(e.selectedOptions[0].text).width, e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - 18]; }).filter(x => x[1] > x[2]); }"))
                    case(f"{name}: the settings sections show that there are more", lambda: pg.evaluate("() => { const e = document.querySelector('.settings-toc'); return e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e, '::after').position !== 'sticky' ? 'nothing says so' : null; }"))
                    a.T("settings-close").click(); a.tab("scratch")
                    def rail():
                        a.tab("scratch"); r = pg.evaluate("() => { const r = document.querySelector('.prail').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }"); pg.touchscreen.tap(*r); pg.wait_for_timeout(300)
                        t = a.T("pbar-tip"); said = t.inner_text() if t.count() else ""; dot = pg.evaluate("() => { const r = document.querySelector('[data-testid=pdot-1]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }"); pg.touchscreen.tap(*dot); pg.wait_for_timeout(300)
                        return None if re.search(r"\d+ of \d+", said) and "step 1 of" in t.inner_text() and t.inner_text() != said else ["a tap on the dots does not say which step", said]
                    case(f"{name}: a tap anywhere on the dots says which step you are on", rail)
                    def tour():
                        a.settings(); a.T("set-tour").click(); pg.wait_for_timeout(900); bad = pg.evaluate(SMALL, ".driver-popover button")
                        for _ in range(4):
                            pg.locator(".driver-popover-next-btn").tap(); pg.wait_for_timeout(700)
                            r = pg.evaluate("() => { const e = document.querySelector('.driver-active-element'); return e && e.checkVisibility() && e.getBoundingClientRect().width > 4 ? null : document.querySelector('.driver-popover-title').innerText; }")
                            if r: bad.append("nothing on screen for: " + r)
                        if a.T("tab-name-input").count(): bad.append("a page name went into editing")
                        for _ in range(8):
                            if not pg.locator(".driver-popover").count(): break
                            pg.locator(".driver-popover-next-btn").tap(); pg.wait_for_timeout(500)
                        if pg.locator(".driver-popover").count(): bad.append("Done does not end the tour")
                        a.settings(); a.T("set-tour").click(); pg.wait_for_timeout(900)
                        pg.evaluate("() => { document.querySelector('.driver-popover-next-btn').click(); document.querySelector('.driver-popover-close-btn').click(); }"); pg.wait_for_timeout(700)
                        if pg.locator(".driver-popover").count(): bad.append("the tour comes back after it is closed")
                        return bad
                    case(f"{name}: every tour stop points at something on the screen", tour)
                if not phone:
                    def three():
                        if a.T("settings-close").count(): a.T("settings-close").click()
                        for i in ("chat", "canvas", "extra1"):
                            if a.T(f"pane-{i}").count() == 0 or not a.T(f"pane-{i}").first.is_visible(): a.T(f"btn-{i}").click(); pg.wait_for_timeout(400)
                        pg.wait_for_timeout(700)
                        return pg.evaluate(OVERLAP, [".corner, .steps-btn", ".chart-surface, .chart .gedit-playground"]) + ([] if a.T("add-box").is_visible() and a.T("tidy").is_visible() and a.T("redo").is_visible() else ["a chart tool is gone"]) + pg.evaluate(OVERLAP, [".corner", ".steps-btn"]) + pg.evaluate(OVERLAP, [".pane-x", ".plan-tools button, .corner button"]) + pg.evaluate("() => { const p = document.querySelector('.plan-tools').getBoundingClientRect(); return [...document.querySelectorAll('.plan-tools button')].filter(e => e.getBoundingClientRect().right > p.right + 1).map(e => e.innerText + ' cut off'); }")
                    case(f"{name}: three panels at once keep their buttons apart", three)
                    def three_hints():
                        a.T("btn-extra1").click(); pg.wait_for_timeout(300); a.T("btn-scratch").click(); pg.wait_for_timeout(700); return pg.evaluate(HINTS)
                    case(f"{name}: hints are not cut off with three panels open", three_hints)
                case(f"{name}: nothing scrolls sideways", lambda: pg.evaluate("() => document.documentElement.scrollWidth > innerWidth + 1 ? document.documentElement.scrollWidth : null"))
                a.close()
            def saved():   # a step someone moved, and one they added, stay exactly where a running Tyroflow puts them
                events = [{"t": 1, "k": "m", "type": "chart.op", "plan": "first", "op": {"op": "move", "narrow": True, "moves": [{"id": "done", "x": 0, "y": 790}]}}, {"t": 2, "k": "n", "type": "chart.op", "plan": "first", "op": {"op": "add_box", "id": "own", "name": "My own", "by": "human"}}]
                a = App(b, url, (390, 844), events); a.tab("canvas"); a.pg.wait_for_timeout(900)
                at = a.pg.evaluate("() => Object.fromEntries(window.__tf.document.toJSON().nodes.map(n => [n.id, n.meta.position.y]))"); bad = a.pg.evaluate(OVERLAP, [".box", ".box"]); a.close()
                return bad or (None if at["done"] == 790 and at["check"] == 600 and at["own"] == 900 else at)
            case("places saved before stay exactly where they were", saved)
            def mouse():   # four panels in a wide window with a mouse: the chart keeps all of its tools
                cx = b.new_context(viewport={"width": 1100, "height": 850}); pg = cx.new_page(); pg.set_default_timeout(5000); pg.goto(url); pg.wait_for_timeout(1700)
                for i in ("scratch", "extra1"): pg.get_by_test_id("btn-" + i).click(); pg.wait_for_timeout(300)
                pg.wait_for_timeout(600); bad = [i for i in ("key", "undo", "redo", "add-box", "tidy", "flow", "zoom-in", "zoom-out", "fit") if not pg.get_by_test_id(i).is_visible()]; cx.close(); return bad
            case("a mouse and four panels: every chart tool is still there", mouse)
            def light():   # words on the chart and in the page bar stand out enough to read: 4.5 to 1, dark and light
                bad = []
                for scheme in ("light", "dark"):
                    cx = b.new_context(viewport={"width": 390, "height": 844}, screen={"width": 390, "height": 844}, is_mobile=True, has_touch=True, color_scheme=scheme); pg = cx.new_page(); pg.set_default_timeout(5000); pg.goto(url); pg.wait_for_timeout(1700)
                    bad += [[scheme, *x] for x in pg.evaluate("""() => { const rgb = (c) => c.match(/[\\d.]+/g).map(Number), lum = (c) => { const [r, g, b] = c.slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
                      const page = lum(rgb(getComputedStyle(document.querySelector('.shell-bar')).backgroundColor));
                      return [...document.querySelectorAll('.tabs button:not(.on) span, .line-badge')].filter(e => e.checkVisibility()).map(e => { let o = 1; for (let p = e; p; p = p.parentElement) o *= +getComputedStyle(p).opacity; const t = lum(rgb(getComputedStyle(e).color)), r = (Math.max(t, page) + .05) / (Math.min(t, page) + .05); return [e.innerText, +r.toFixed(2), o]; }).filter(x => x[1] < 4.5 || x[2] < .95); }""")]
                    cx.close()
                return bad
            case("words on the chart and in the page bar can be read, light and dark", light)
            def small_window():   # a mouse has no fingers to pinch with: zoom and direction stay
                cx = b.new_context(viewport={"width": 420, "height": 800}); pg = cx.new_page(); pg.set_default_timeout(5000); pg.goto(url); pg.wait_for_timeout(1700)
                bad = [i for i in ("key", "undo", "redo", "add-box", "tidy", "flow", "zoom", "fit") if not pg.get_by_test_id(i).is_visible()] + pg.evaluate(OVERLAP, [".corner", ".steps-btn"]) + pg.evaluate("() => { const r = document.querySelector('.corner').getBoundingClientRect(); return r.left < 0 || r.right > innerWidth ? ['tool bar off the screen'] : []; }"); cx.close(); return bad
            case("a mouse and a narrow window: zoom and direction are still there", small_window)
            def mouse_marks():
                cx = b.new_context(viewport={"width": 660, "height": 800}); pg = cx.new_page(); pg.set_default_timeout(5000); pg.goto(url); pg.wait_for_timeout(1700)
                mode = pg.evaluate("document.querySelector('.chart').dataset.mode"); mark = pg.locator(".box-more").first; seen = mark.evaluate("e => getComputedStyle(e).opacity !== '0' && getComputedStyle(e).pointerEvents !== 'none'"); cx.close()
                return None if mode == "wide" and seen else [mode, seen]
            case("a mouse and a narrow window: the chart runs across and keeps its question marks, as before", mouse_marks)
            def wide_tour():   # the tour leaves the panels a person has open alone
                cx = b.new_context(viewport={"width": 1400, "height": 850}); cx.add_init_script("localStorage.setItem('tyroflow.maxPanels','2')"); pg = cx.new_page(); pg.set_default_timeout(5000)
                pg.route("**/api/**", lambda r: r.fulfill(json={"ok": True, "count": 0}) if "/api/log" not in r.request.url or "count" in r.request.url else r.fulfill(body="")); pg.goto(url); pg.wait_for_timeout(1700)
                pg.get_by_test_id("btn-scratch").click(); pg.wait_for_timeout(400); seen = lambda: [i for i in ("chat", "canvas", "scratch", "extra1", "extra2") if pg.get_by_test_id("pane-" + i).count() and pg.get_by_test_id("pane-" + i).is_visible()]
                if "chat" not in seen(): pg.get_by_test_id("btn-chat").click(); pg.wait_for_timeout(400)
                before = seen(); pg.get_by_test_id("chat-set-btn").click(); pg.get_by_test_id("set-tour").click(); pg.wait_for_timeout(700)
                for _ in range(9):
                    if not pg.locator(".driver-popover").count(): break
                    pg.locator(".driver-popover-next-btn").click(); pg.wait_for_timeout(400)
                after = seen()
                # the same when the window is narrow during the tour and wide again after it
                pg.set_viewport_size({"width": 420, "height": 850}); pg.wait_for_timeout(500); pg.get_by_test_id("btn-chat").click(); pg.wait_for_timeout(300); pg.get_by_test_id("chat-set-btn").click(); pg.get_by_test_id("set-tour").click(); pg.wait_for_timeout(700)
                pg.locator(".driver-popover-next-btn").click(); pg.wait_for_timeout(400); pg.locator(".driver-popover-close-btn").click(); pg.set_viewport_size({"width": 1400, "height": 850}); pg.wait_for_timeout(700)
                again = seen(); cx.close(); return None if before == after == again else [before, after, again]
            case("a wide window: the tour leaves the open panels as they were", wide_tour)
            def long_names():   # the names of the pages can be changed; long ones shorten, and push nothing off the bar
                bad = []; named = [{"t": 9, "k": "n" + x, "type": "panel.name", "id": x, "name": n} for x, n in (("chat", "Wochenplan"), ("canvas", "Zeichnung"), ("scratch", "Merkzettel"), ("extra1", "Zusammenfassung"), ("extra2", "Einzelheiten"))]
                for size in ((360, 800), (390, 844), (430, 932), (568, 320), (844, 390)):
                    a = App(b, url, size); a.tab("canvas"); cut = a.pg.evaluate("() => [...document.querySelectorAll('.shell-bar .tabs button > span:not(.thumb)')].filter(e => e.scrollWidth > e.clientWidth && getComputedStyle(e).display !== 'inline' || !/\\s/.test(e.innerText.trim()) && e.getBoundingClientRect().height > 20).map(e => e.innerText)"); bad += [[size, "usual name cut", cut]] if cut else []; a.close()
                    for names in (named, [{**e, "name": "Things to ask everybody in the whole club about"} for e in named]):
                        a = App(b, url, size, names); a.tab("canvas")
                        tall = a.T("shell-bar").bounding_box()["height"]; mic = a.T("talk-btn").first.is_visible(); off = a.pg.evaluate("() => { const all = [...document.querySelectorAll('.shell-bar button')].filter(e => e.checkVisibility()).map(e => [e.dataset.testid || e.className, e.getBoundingClientRect()]); return all.filter(([, r], i) => r.right > innerWidth + .5 || r.left < 0 || (i && r.left < all[i - 1][1].right - 1) || (innerWidth > 379 && r.width < 43.5)).map(([n]) => n); }"); bad += [[size, off, tall, mic]] if off or tall > 80 or not mic else []; a.close()
                a = App(b, url, (360, 800), named); a.tab("canvas"); a.T("btn-extra1").dispatch_event("dblclick"); a.pg.wait_for_timeout(300)   # and the box to rename one stays inside its place
                r, t, mic = a.T("tab-name-input").bounding_box(), a.T("btn-extra1").bounding_box(), a.T("talk-btn").first.bounding_box(); bad += [["renaming", r, t, mic]] if r["x"] < t["x"] - 1 or r["x"] + r["width"] > t["x"] + t["width"] + 1 or mic["x"] + mic["width"] > 360 else []; a.close()
                return bad
            def card_kept():   # chat and chart side by side: a tap on Send leaves the card being edited, and leaving it saves it
                a = App(b, url, (1180, 820)); pg = a.pg
                for x in ("chat", "canvas"):
                    if not a.T(f"pane-{x}").first.is_visible(): a.T(f"btn-{x}").click(); pg.wait_for_timeout(300)
                a.T("chat-input").fill("Is this enough?"); pg.locator(".box-pencil").first.tap(); pg.wait_for_timeout(900)
                a.T("edit-name").fill("Ask the neighbours"); r = a.T("chat-send").bounding_box(); pg.touchscreen.tap(r["x"] + 20, r["y"] + 20); pg.wait_for_timeout(700)
                bad = [] if pg.locator(".box", has_text="Ask the neighbours").count() else ["the name typed in the card is lost"]; bad += [] if pg.locator(".bubble", has_text="Is this enough?").count() == 1 else ["the message was not sent once"]; a.close(); return bad
            case("a tablet: a tap on Send saves the card being edited", card_kept)
            case("a phone: long page names push nothing off the bar", long_names)
            def typing():   # an iPhone enlarges the whole page, and leaves it shifted, when a typing box is drawn with letters under 16 px
                js = "() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=range]):not([type=file]), textarea, select')].filter(e => e.checkVisibility() && !(parseFloat(getComputedStyle(e).fontSize) * e.currentCSSZoom >= 15.9)).map(e => e.dataset.testid || e.className || e.tagName)"
                paper = [{"t": 9, "k": "paper", "type": "paper.set", "plan": "first", "name": "rules", "text": "# House rules"}]; bad = []
                for look_, text in (("light", 1), ("dark", 1), ("light", 0.8), ("light", 1.3)):   # and with the person's own smaller or larger text
                    def new():
                        a = App(b, url, (390, 844), paper); a.pg.emulate_media(color_scheme=look_)
                        if text != 1: a.pg.evaluate("(z) => localStorage.setItem('tyroflow.text', JSON.stringify({ ...JSON.parse(localStorage.getItem('tyroflow.text') || '{}'), size: z }))", text); a.pg.reload(); a.pg.wait_for_timeout(1700)
                        return a
                    def see(must): bad.extend(a.pg.evaluate(js)); bad.extend([] if a.T(must).first.is_visible() else ["not open: " + must])
                    a = new(); a.tab("chat"); see("chat-input"); a.tab("scratch"); see("note-input")
                    a.tab("extra1"); a.T("paper-rules").click(); a.T("paper-details").click(); a.T("paper-edit").click(); a.pg.wait_for_timeout(300); see("paper-write")
                    a.step(); see("detail-text"); z = a.T("detail-text").evaluate("e => e.currentCSSZoom"); bad += [] if abs(z - text) < .01 else [["the text size did not take", z]]
                    a.T("details-edit").first.click(); a.pg.wait_for_timeout(700); see("edit-name"); a.close()
                    a = new(); a.tab("canvas"); a.pg.locator(".line-label").first.tap(); a.pg.wait_for_timeout(700); a.pg.locator("[data-testid^=to-editline-]").first.tap(); a.pg.wait_for_timeout(500); bad += a.pg.evaluate(js) + ([] if a.pg.locator("[data-testid^=words-]").count() else ["not open: line card"]); a.close()
                    a = new(); a.settings(); see("set-who"); a.close(); a = new(); a.tab("canvas"); a.T("btn-extra1").dispatch_event("dblclick"); a.pg.wait_for_timeout(300); see("tab-name-input"); a.close()
                return sorted(set(map(str, bad)))
            case("a phone: every typing box is drawn with letters of 16 px or more", typing)
            def marks():   # a tablet's question mark opens the short card, and the card can be read to its end
                bad = []
                for size, text in (((820, 1180), 1), ((1180, 820), 1), ((1180, 820), 1.3)):   # and with the person's own larger text
                    a = App(b, url, size); a.pg.evaluate("(z) => localStorage.setItem('tyroflow.text', JSON.stringify({ ...JSON.parse(localStorage.getItem('tyroflow.text') || '{}'), size: z }))", text); a.pg.reload(); a.pg.wait_for_timeout(1700); a.tab("canvas"); a.pg.locator(".box-more").first.tap(); a.pg.wait_for_timeout(900); d = a.pg.locator(".drop.read")
                    bad += [] if d.count() else [[size, "no card"]]; a.pg.keyboard.press("Escape"); a.step(); a.T("details-edit").first.click(); a.pg.wait_for_timeout(900)
                    r = a.pg.evaluate("() => { const e = document.querySelector('.drop.edit'), c = e.getBoundingClientRect(), f = document.querySelector('.chart-surface').getBoundingClientRect(); return [c.top, c.bottom, f.top, f.bottom]; }"); bad += [[size, text, r]] if r[1] > r[3] + 1 or r[0] < r[2] - 1 else []; a.close()
                return bad
            case("a tablet: the question mark opens its card, and the edit card fits the chart", marks)
            def drags():   # a finger that starts anywhere on a step moves that step, its two buttons included; a tap on them still presses them
                bad = []
                for size in ((390, 844), (820, 1180), (1180, 820)):
                    a = App(b, url, size); a.tab("canvas"); a.pg.wait_for_timeout(500); cdp = a.cx.new_cdp_session(a.pg); step = a.pg.locator(".box").first; still = a.pg.locator(".box").nth(1); way = 1
                    touch = lambda kind, *at: cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y} for x, y in at]})
                    for across in (.08, .3, .5, .7, .92):
                        for down in (.1, .5, .9):
                            was, rest = step.bounding_box(), still.bounding_box(); x, y = was["x"] + was["width"] * across, was["y"] + was["height"] * down; touch("touchStart", (x, y))
                            for k in range(1, 9): touch("touchMove", (x, y + way * 5 * k)); a.pg.wait_for_timeout(30)
                            a.pg.wait_for_timeout(120); touch("touchEnd"); a.pg.wait_for_timeout(450); now = step.bounding_box()
                            if a.pg.locator(".details, .drop").filter(visible=True).count(): bad.append([size, across, down, "something opened"]); a.pg.reload(); a.pg.wait_for_timeout(1700); a.tab("canvas"); a.pg.wait_for_timeout(500); continue
                            if not now or abs(now["y"] - was["y"] - way * 40) > 8 or abs(now["x"] - was["x"]) > 8 or still.bounding_box() != rest: bad.append([size, across, down, now and round(now["y"] - was["y"])])
                            else: way = -way
                    for part in (".box-pencil", ".box-more"):   # a short drag from a button, after which some browsers still send it a press
                        if step.locator(part).evaluate("e => getComputedStyle(e).pointerEvents") == "none": continue
                        r = step.locator(part).bounding_box(); x, y, was, rest = r["x"] + r["width"] / 2, r["y"] + r["height"] / 2, step.bounding_box(), still.bounding_box()
                        touch("touchStart", (x, y)); touch("touchMove", (x, y + 10)); touch("touchMove", (x, y + 20)); a.pg.wait_for_timeout(130); touch("touchEnd"); step.locator(part).evaluate("e => e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))"); a.pg.wait_for_timeout(500)
                        if a.pg.locator(".details, .drop").filter(visible=True).count(): bad.append([size, part, "a short drag also pressed it"]); a.pg.reload(); a.pg.wait_for_timeout(1700); a.tab("canvas"); a.pg.wait_for_timeout(500)
                        elif abs(step.bounding_box()["y"] - was["y"] - 20) > 4 or still.bounding_box() != rest: bad.append([size, part, "a short drag did not move the step"])
                    for again in ("a tap", "a key"):   # straight after a drag, a new tap or a key on the same button still presses it
                        r = step.locator(".box-pencil").bounding_box(); x, y = r["x"] + r["width"] / 2, r["y"] + r["height"] / 2
                        touch("touchStart", (x, y)); touch("touchMove", (x, y - 10)); touch("touchMove", (x, y - 20)); a.pg.wait_for_timeout(130); touch("touchEnd")
                        if again == "a tap": touch("touchStart", (x, y - 20)); touch("touchEnd")
                        else: step.locator(".box-pencil").evaluate("e => e.click()")   # what a key press sends: a click without a pointer
                        a.pg.wait_for_timeout(900)
                        if not a.pg.locator(".drop.edit").count(): bad.append([size, again + " right after a drag is lost"])
                        a.pg.reload(); a.pg.wait_for_timeout(1700); a.tab("canvas"); a.pg.wait_for_timeout(500)
                    a.pg.locator(".box-pencil").first.tap(); a.pg.wait_for_timeout(900); bad += [] if a.pg.locator(".drop.edit").count() else [[size, "a tap on the pencil opens nothing"]]; a.close()
                return bad
            case("phone and tablet: a drag that starts on any part of a step moves it, and a tap on its pencil still edits", drags)
            def held():   # what arrives from elsewhere never changes the chart under the hand, it is not lost, and neither is what the hand did
                bad = []
                late = [{"t": 1, "k": "late0", "type": "plan.new", "id": "late", "name": "Pumpkins"}, {"t": 2, "k": "late1", "type": "chart.op", "plan": "late", "op": {"op": "add_box", "id": "pumpkin", "name": "Pumpkin bed"}}]
                for what in ("plans beside the app", "another device", "the first answer"):
                    for hand in ("finger", "mouse"):
                        if hand == "finger": cx = b.new_context(viewport={"width": 1180, "height": 820}, screen={"width": 1180, "height": 820}, is_mobile=True, has_touch=True)
                        else: cx = b.new_context(viewport={"width": 1400, "height": 850})   # a plain computer: here the browser's own drag moves the step
                        cx.add_init_script("localStorage.setItem('tyroflow.usageNoticeSeen','seen'); localStorage.setItem('flowchart.examples','done')")
                        pg = cx.new_page(); pg.set_default_timeout(5000); store, wait = [], []   # the helper's file, and the answers that are kept back
                        def helper(route):
                            path, post = route.request.url.split("/api/")[1].split("?")[0], route.request.method == "POST"
                            if path == "log" and post: store.append(route.request.post_data); return route.fulfill(json={"ok": True, "count": len(store)})
                            if path == "log" and what == "the first answer" and not wait: return wait.append(route)
                            if path == "log": return route.fulfill(body="".join(x + "\n" for x in store))
                            return route.fulfill(json={"count": len(store)} if path == "log/count" else {"ok": True})
                        def beside(route):
                            if what == "plans beside the app": wait.append(route)
                            else: route.fulfill(status=404)
                        pg.route("**/api/**", helper); pg.route("**/plans-extra.json", beside); pg.goto(url); pg.wait_for_timeout(2500)
                        if what != "another device" and not wait: bad.append([what, hand, "was never asked for"]); cx.close(); continue
                        cdp = cx.new_cdp_session(pg); touch = lambda kind, *at: cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y} for x, y in at]})
                        step = pg.get_by_test_id("box-Questions"); r = step.bounding_box(); x, y = r["x"] + r["width"] * .3, r["y"] + r["height"] * .5
                        if hand == "finger": touch("touchStart", (x, y))
                        else: pg.mouse.move(x, y); pg.mouse.down()
                        for k in range(1, 9): touch("touchMove", (x, y + 5 * k)) if hand == "finger" else pg.mouse.move(x, y + 5 * k); pg.wait_for_timeout(30)
                        if hand == "finger": cdp.send("Input.dispatchMouseEvent", {"type": "mousePressed", "x": 5, "y": 400, "button": "left", "clickCount": 1}); cdp.send("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": 5, "y": 400, "button": "left", "clickCount": 1})   # a mouse beside it does not end the finger's hold
                        pg.evaluate("() => { window.__swapped = 0; new MutationObserver(() => { if (!document.querySelector('[data-testid=\"box-Questions\"]') || document.querySelector('[data-testid=\"box-Pumpkin bed\"]')) window.__swapped++; }).observe(document.body, { childList: true, subtree: true }); }")
                        store.extend(json.dumps(e) for e in late if what != "plans beside the app")
                        if what == "plans beside the app": wait[0].fulfill(json={"late": late})
                        if what == "the first answer": wait[0].fulfill(body="".join(x + "\n" for x in store))
                        pg.wait_for_timeout(23000 if (what, hand) == ("another device", "finger") else 3500)   # once also for a long hold without a move
                        if pg.evaluate("window.__swapped") or not step.count() or pg.get_by_test_id("box-Pumpkin bed").count(): bad.append([what, hand, "the chart changed while it was held"])
                        touch("touchEnd") if hand == "finger" else pg.mouse.up()
                        pg.wait_for_timeout(4500)
                        if not any('"move"' in x and "questions" in x for x in store): bad.append([what, hand, "what the hand did was not saved"])
                        pg.get_by_test_id("btn-plans").click(); pg.wait_for_timeout(400)
                        if pg.get_by_text("Pumpkins").count(): pg.get_by_text("Pumpkins").first.click(); pg.wait_for_timeout(1200)
                        if not pg.get_by_test_id("box-Pumpkin bed").count(): bad.append([what, hand, "what came late never arrived"])
                        cx.close()
                return bad
            case("the chart is never swapped while a finger or the mouse holds something, and nothing is lost", held)
            def pinch():   # a pinch with a finger on a line's words zooms and opens nothing; one finger held still there opens the card
                bad = []
                for size in ((390, 844), (820, 1180)):
                    for together in (True, False):
                        a = App(b, url, size); a.tab("canvas"); a.pg.wait_for_timeout(500); cdp = a.cx.new_cdp_session(a.pg); r = a.pg.locator(".line-label").nth(1).bounding_box(); x, y = r["x"] + r["width"] / 2, r["y"] + r["height"] / 2
                        touch = lambda kind, *at: cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(at)]})
                        if not together: touch("touchStart", (x, y)); a.pg.wait_for_timeout(150)
                        touch("touchStart", (x, y), (x + 100, y))
                        size0 = a.pg.evaluate("window.__tf.playground.config.zoom")
                        for k in range(1, 9): touch("touchMove", (x - 3 * k, y), (x + 100 + 3 * k, y)); a.pg.wait_for_timeout(30)
                        if a.pg.evaluate("window.__tf.playground.config.zoom") <= size0: bad.append([size, together, "it did not zoom"])
                        a.pg.wait_for_timeout(700); touch("touchEnd"); a.pg.wait_for_timeout(500)
                        if a.pg.locator(".drop").count(): bad.append([size, together, "a pinch opened a card"])
                        a.close()
                    a = App(b, url, size); a.tab("canvas"); a.pg.wait_for_timeout(500); cdp = a.cx.new_cdp_session(a.pg); r = a.pg.locator(".line-label").nth(1).bounding_box()
                    touch("touchStart", (r["x"] + r["width"] / 2, r["y"] + r["height"] / 2)); a.pg.wait_for_timeout(750); touch("touchEnd"); a.pg.wait_for_timeout(500)
                    if not a.pg.locator(".line-drop.edit").count(): bad.append([size, "holding still opens nothing"])
                    a.close(); a = App(b, url, size); a.tab("canvas"); a.pg.wait_for_timeout(500)
                    if [e for e in a.pg.locator(".line-label").all_inner_texts()][0] != "your description": bad.append([size, "the lines are out of order"])
                    a.pg.locator(".line-label").first.tap(); a.pg.wait_for_timeout(900)
                    if not a.pg.locator(".line-drop.read").count() or a.pg.locator(".line-drop.edit").count(): bad.append([size, "a quick tap does not open the card to read"])
                    a.close()
                return bad
            case("phone and tablet: a pinch on a line's words opens no card, a tap opens it to read, and holding still to edit", pinch)
            for name, size in {**PHONES, **TABLET}.items():
                try: look(name, size)
                except Exception as e: ok(f"{name}: the walk through the app reaches its end", str(e).splitlines()[0])
            b.close()
    finally:
        srv.shutdown()
    print(f"{sum(R)}/{len(R)} passed"); sys.exit(0 if all(R) else 1)

if __name__ == "__main__":
    main()
