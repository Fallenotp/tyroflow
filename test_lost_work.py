# Nothing a person does is lost, doubled or covered: Send, two devices on one plan, the microphone, and the pictures in the history.
import json
from playwright.sync_api import sync_playwright
from fresh_app import serve

R = []
def ok(name, bad): R.append(not bad); print(("PASS " if not bad else "FAIL ") + name + (f"  [{str(bad)[:300]}]" if bad else ""), flush=True)
def case(name, fn):
    try: bad = fn()
    except Exception as e: bad = type(e).__name__ + ": " + " ".join(str(e).split())[:280]
    ok(name, bad)

N = 0
def ev(type_, **more):
    global N; N += 1; return json.dumps({"t": 1000 + N, "k": f"k{N}", "type": type_, **more})
op = lambda **o: ev("chart.op", plan="first", op=o)
EAR = """window.__ear = { on: 0, late: 60, says: ['buy more seeds', 'mulch in spring', 'prune the roses', 'one more thing'], n: 0 };   // on: how many recordings run
window.SpeechRecognition = window.webkitSpeechRecognition = function () { const r = this; let going = false, words = '';
  r.start = () => { going = true; words = window.__ear.says[window.__ear.n++] || 'more'; window.__ear.on++; setTimeout(() => r.onstart && r.onstart(), 30); };
  r.stop = () => { if (!going) return; going = false; window.__ear.on--; setTimeout(() => { r.onresult && r.onresult({ results: [Object.assign([{ transcript: words }], { isFinal: true })] }); r.onend && r.onend(); }, window.__ear.late); }; };"""

# everything that a page puts off "for a moment" comes half a second later: what happens in between is what a quick finger can do
LATE = "{ const real = window.setTimeout; window.setTimeout = (f, ms, ...x) => real(f, window.__late && (ms || 0) < 20 ? 500 : ms, ...x); }"

class Device:
    """One device on a plan. Every device that is given the same store shares one helper."""
    def __init__(self, b, url, store, size=(1400, 850), slow=0, ear=False, sharing=False, notice=False, reply="Heard.", slow_timers=False, more=""):
        w, h = size; phone = w < 900; self.asked, self.hints = [], 0
        self.cx = b.new_context(viewport={"width": w, "height": h}, screen={"width": w, "height": h}, **({"is_mobile": True, "has_touch": True} if phone else {}))
        self.cx.add_init_script("localStorage.setItem('flowchart.examples','done');" + ("" if notice else "localStorage.setItem('tyroflow.usageNoticeSeen','seen')") + (";" + EAR if ear else "") + (";" + LATE if slow_timers else "") + ";" + more)
        pg = self.pg = self.cx.new_page(); pg.set_default_timeout(6000); self.T = pg.get_by_test_id
        def helper(route):
            r = route.request; path, post = r.url.split("/api/")[1].split("?")[0], r.method == "POST"
            if path == "log" and post: json.loads(r.post_data)["k"] in [json.loads(x).get("k") for x in store] or store.append(r.post_data); return route.fulfill(json={"ok": True, "count": len(store), "k": json.loads(r.post_data)["k"]})
            if path == "log": return route.fulfill(body="".join(x + "\n" for x in store))
            if path == "log/count": return route.fulfill(json={"count": len(store)})
            if path == "usage": return route.fulfill(json={"enabled": sharing, "configured": False})
            if path == "template-pick": self.hints += 1; pg.wait_for_timeout(slow); return route.fulfill(json={"pick": None})
            if path == "chat": self.asked.append(json.loads(r.post_data)); return route.fulfill(json={"ok": True, "text": reply})
            return route.fulfill(json={"ok": True})
        pg.route("**/api/**", helper); pg.route("**/plans-extra.json", lambda r: r.fulfill(status=404)); pg.goto(url); pg.wait_for_timeout(2600)
    def places(self): return self.pg.evaluate("() => Object.fromEntries(window.__tf.document.toJSON().nodes.map(n => [n.id, [Math.round(n.meta.position.x), Math.round(n.meta.position.y)]]))")
    def size(self, w): self.pg.set_viewport_size({"width": w, "height": 850}); self.pg.wait_for_timeout(1500)
    def close(self): self.cx.close()

def main():
    srv, url = serve()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(channel="chrome")

            def send_once():
                bad = []
                for step, slow in ((1, 0), (8, 700)):   # at step 8 the planning first picks a template, which takes a moment
                    store = [ev("planning.gate", plan="first"), ev("planning.step", plan="first", step=step)]; d = Device(b, url, store, slow=slow, ear=True)
                    d.T("chat-input").fill("plant the beans"); d.pg.evaluate("() => { const f = document.querySelector('[data-testid=chat-send]').form; f.requestSubmit(); f.requestSubmit(); }"); d.pg.wait_for_timeout(150)
                    d.pg.evaluate("() => { const s = document.querySelector('[data-testid=chat-send]'); if (!s.disabled) s.click(); }"); d.pg.wait_for_timeout(slow + 1500)
                    said, asked = sum('"plant the beans"' in x and "chat.msg" in x for x in store), sum(q.get("message") == "plant the beans" for q in d.asked)
                    if d.pg.evaluate("getComputedStyle(document.querySelector('[data-testid=chat-send]')).touchAction") != "manipulation": bad.append("Safari on an iPhone would take two quick taps for a double tap")   # seen on a simulated iPhone on 28 December
                    if d.hints != (step == 8): bad.append([f"step {step}", "asked for a template", d.hints])
                    if (said, asked) != (1, 1): bad.append([f"step {step}", "written down", said, "sent", asked])
                    if step == 8:   # closed while the hint is on its way: the message is in the plan
                        other = Device(b, url, store); other.pg.route("**/api/template-pick", lambda r: None); other.T("chat-input").fill("mind the frost"); other.T("chat-send").click(); other.pg.wait_for_timeout(300); other.close()
                        if not any('"mind the frost"' in x for x in store): bad.append("closed while it waits: the message is lost")
                    if step == 8:   # words that come in while the hint is on its way are the next message's
                        d.T("chat-input").fill("water them"); d.T("chat-mic").click(); d.pg.wait_for_timeout(200); d.pg.evaluate("window.__ear.late = 400"); d.T("chat-mic").click(); d.T("chat-send").click(); d.pg.wait_for_timeout(slow + 1500)
                        if d.T("chat-input").input_value() != "buy more seeds" or not any(q.get("message") == "water them" for q in d.asked): bad.append(["said meanwhile", d.T("chat-input").input_value()])
                    d.T("chat-input").fill("and the peas"); d.T("chat-send").click(); d.pg.wait_for_timeout(slow + 1200)   # the next message still goes
                    if not any(q.get("message") == "and the peas" for q in d.asked): bad.append([f"step {step}", "the next message did not go"])
                    d.close()
                return bad
            case("a message goes once, however fast Send is tapped, and the next one still goes", send_once)

            def cover(narrow, late):
                """One device adds a step; the other moves a step to exactly that place without having seen it."""
                bad = []; size = (390, 844) if narrow else (1400, 850)
                store = [op(op="add_box", id="extra", name="Water the beds", **({} if narrow else {"after": "steps"}))]
                a = Device(b, url, store, size); there = a.places()["extra"]
                store.append(op(op="move", narrow=narrow, moves=[{"id": "check", "x": there[0], "y": there[1]}]))
                if late: a.pg.wait_for_timeout(3500)
                else: a.close(); a = Device(b, url, store, size)
                other = Device(b, url, store, size); one, two = a.places(), other.places()
                if one["check"] != there: bad.append(["the moved step is not where it was put", one["check"], there])
                close = [k for k, v in one.items() if k != "extra" and abs(v[0] - one["extra"][0]) < 180 and abs(v[1] - one["extra"][1]) < 90]
                if close: bad.append(["the added step lies on", close])
                if one != two: bad.append(["the two devices show different places", one["extra"], two["extra"]])
                # a step the person has placed stays where it was put, also when another one is moved onto it
                store.append(op(op="move", narrow=narrow, moves=[{"id": "extra", "x": there[0] + 40, "y": there[1] + 20}])); other.pg.wait_for_timeout(3500)
                store.append(op(op="move", narrow=narrow, moves=[{"id": "check", "x": there[0] + 40, "y": there[1] + 20}])); other.pg.wait_for_timeout(3500)
                if other.places()["extra"] != [there[0] + 40, there[1] + 20]: bad.append("a step that was placed by hand did not stay there")
                a.close(); other.close(); return bad
            for narrow in (False, True):
                for late in (True, False):
                    case(f"{'one column' if narrow else 'the wide chart'}: a step added on one device never lies on a step moved on another ({'while it is open' if late else 'when it is opened later'})", lambda: cover(narrow, late))

            def turned():
                """The same changes give the same places, seen one by one, on a chart that was turned to one column and back, and when it is opened later."""
                bad = []; store = [op(op="add_line", **{"from": "b", "to": "check"}, words="comes first"), op(op="add_box", id="b", name="Second bed", after="steps")]; d = Device(b, url, store); r = d.places()["b"]
                store += [op(op="move", narrow=False, moves=[{"id": "check", "x": r[0], "y": r[1]}]), op(op="move", narrow=False, moves=[{"id": "check", "x": r[0], "y": r[1] - 400}]),
                          op(op="add_box", id="a", name="First bed", after="steps"), op(op="move", narrow=True, moves=[{"id": "idea", "x": 0, "y": 300}]), op(op="add_box", id="c", name="Third bed")]
                d.pg.wait_for_timeout(3500); one = d.places(); d.size(500); column = d.places(); d.size(1400); back = d.places()
                store += [op(op="move", narrow=False, moves=[{"id": "questions", "x": 900, "y": 900}]), op(op="remove_box", id="questions"), op(op="add_box", id="questions", name="Questions again", after="idea")]; d.pg.wait_for_timeout(3500); q = d.places()["questions"]
                store.append(op(op="move", narrow=False, moves=[{"id": "steps", "x": q[0], "y": q[1]}])); d.pg.wait_for_timeout(3500)
                one = d.places(); d.size(500); d.size(1400); back = d.places()
                close = [k for k, v in one.items() if k != "questions" and abs(v[0] - one["questions"][0]) < 180 and abs(v[1] - one["questions"][1]) < 90]
                if close: bad.append(["the step that was added again lies on", close])
                d.pg.reload(); d.pg.wait_for_timeout(500); d.size(500); d.size(1400); early = d.places()   # turned while it is still being drawn
                if early != one: bad.append(["turned early", one, early])
                d.size(500); column = d.places(); d.size(1400); fresh = Device(b, url, store); slim = Device(b, url, store, (500, 850))
                if not any(x.startswith("b_to_check ") for x in d.pg.evaluate("() => window.__tf.document.toJSON().edges.map(e => e.data.id + ' ' + e.sourcePortID)")): bad.append("the line that was listed before its steps is missing")
                if not one == back == fresh.places(): bad.append(["wide", one, back, fresh.places()])
                if column != slim.places(): bad.append(["one column", column, slim.places()])
                d.close(); fresh.close(); slim.close(); return bad
            case("steps stand in the same places on every device, also after the chart was turned", turned)

            def drawn():
                """What the AI asks for is drawn once and in order, and looks the same when the plan is opened again."""
                ops = [{"op": "add_box", "id": "p", "name": "Dig", "after": "steps"}, {"op": "add_box", "id": "q", "name": "Rake", "after": "p"}, {"op": "remove_line", "id": "steps_to_build"}, {"op": "add_line", "from": "steps", "to": "p", "fromPort": "bogus"}, {"op": "add_line", "from": "p", "to": "q"},
                       {"op": "remove_box", "id": "p"}, {"op": "add_box", "id": "p", "name": "Dig again", "after": "steps"}, {"op": "add_line", "from": "p", "to": "q"}, {"op": "add_box", "id": "r", "name": {"text": "Sow"}, "short": 7, "about": ["x"], "after": "steps"}]
                junk = [None, 7, {"op": "move", "moves": [None, {"id": "p"}]}, {"op": "add_box"}, {"op": "move"}, {"op": "add_box", "id": {"a": 1}}, {"op": "add_line", "from": ["p"], "to": "q"}, {"op": "add_box", "id": "root", "name": "x"}, {"op": "add_line", "from": "root", "to": "steps"}]   # the AI can write anything
                store = [op(op="move", narrow=False, moves=[{"id": "check", "x": 300, "y": 0}]), op(op="move", narrow=False, moves=[{"id": "check", "x": 300, "y": 900}])]
                d = Device(b, url, store, reply="Drawn.\nCHART: " + json.dumps(junk[:3] + ops + junk[3:])); d.T("chat-input").fill("draw the garden"); d.T("chat-send").click(); d.pg.wait_for_timeout(2500)
                lines = "() => window.__tf.document.toJSON().edges.map(e => [e.data.id, e.sourcePortID, e.targetPortID].join(' ')).sort()"; one, how = d.places(), d.pg.evaluate(lines); bad = []
                store.append(ev("chart.op", plan="first", op=None)); store.append(op(op="move", narrow=False, moves=[{"id": "q", "x": 1e30, "y": 1e30}])); store.append(ev("chart.undo", plan="first")); store.append(op(op="move", narrow=False, faces=True, moves=[{"id": "q", "x": 900, "y": 400}])); store.append(op(op="move", narrow=False, moves=[{"id": "q", "x": 100, "y": 1200}])); d.pg.wait_for_timeout(3500); two, ports = d.places(), d.pg.evaluate(lines)
                d.size(500); d.size(1400); turned, turned_ports = d.places(), d.pg.evaluate(lines); fresh = Device(b, url, store)
                asked = [json.loads(x)["op"] for x in store if '"chart.op"' in x][2:-4]
                ops[3] = {"op": "add_line", "from": "steps", "to": "p"}
                if asked != [*ops[:-1], {"op": "add_box", "id": "r", "short": "7", "after": "steps"}]: bad.append(["written down", asked])
                if "p_to_q out-right in-left" not in how or any(x.startswith("steps_to_p ") for x in how): bad.append(["lines after the reply", how])   # the line to the first "Dig" went with it
                if not {"p", "q", "r"} <= set(one): bad.append(["missing", sorted(one)])
                if not two == turned == fresh.places(): bad.append(["places", two, turned, fresh.places()])
                raw = "() => window.__tf.document.linesManager.getAllLines().map(l => l.lineData.id)"; order = d.pg.evaluate(raw); store.append(op(op="remove_line", id="idea_to_questions")); d.pg.wait_for_timeout(3200); store.append(ev("chart.undo", plan="first")); d.pg.wait_for_timeout(3200)
                pair = [op(op="add_line", id="one", **{"from": "steps", "to": "done"}, words="by hand", fromPort="out-top", toPort="in-top", narrow=False), op(op="add_line", id="two", **{"from": "steps", "to": "done"}, words="also", fromPort="out-bottom", toPort="in-bottom", narrow=False)]
                both = Device(b, url, pair, (500, 850)); got = both.pg.evaluate(raw); both.close()
                if not {"one", "two"} <= set(got): bad.append(["two lines between the same steps", got])
                if d.pg.evaluate(raw) != order: bad.append(["the order of the lines", order, d.pg.evaluate(raw)])
                if not ports == turned_ports == fresh.pg.evaluate(lines): bad.append(["lines", ports, turned_ports, fresh.pg.evaluate(lines)])
                early = Device(b, url, store[:-7])
                if not one == early.places() or how != early.pg.evaluate(lines): bad.append(["after the reply", one, early.places(), how, early.pg.evaluate(lines)])
                d.close(); fresh.close(); early.close(); return bad
            case("what the AI draws is drawn once, in order, and is the same when turned or opened again, lines included", drawn)

            def quick():
                """A change from elsewhere arrives and a finger comes down at once: the chart is the old one or the new one, never swapped under the finger."""
                store = []; d = Device(b, url, store, (820, 1180), slow_timers=True)
                if d.T("pane-chat").count() and d.T("pane-chat").first.is_visible(): d.T("btn-chat").click(); d.pg.wait_for_timeout(700)
                d.pg.evaluate("""() => { window.__late = true; window.__seen = []; const steps = () => window.__tf.document.toJSON().nodes.map(n => n.id).join();
                    const real = window.fetch; window.fetch = async (...a) => { const r = await real(...a); if (String(a[0]).endsWith('/api/log') && !(a[1] && a[1].method)) { const t = r.text.bind(r); r.text = async () => { const x = await t(); setTimeout(() => {}, 0); Promise.resolve().then(() => queueMicrotask(() => { const wait = new MessageChannel(); wait.port1.onmessage = () => {
                        window.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 77, pointerType: 'touch', isPrimary: true, buttons: 1 })); window.__seen.push(steps()); }; wait.port2.postMessage(0); })); return x; }; } return r; }; }""")
                store += [ev("plan.new", id="late", name="Pumpkins"), ev("chart.op", plan="late", op={"op": "add_box", "id": "pumpkin", "name": "Pumpkin bed"})]; d.pg.wait_for_timeout(4500)
                seen, now = d.pg.evaluate("window.__seen"), ",".join(d.places()); d.pg.evaluate("window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 77, pointerType: 'touch', isPrimary: true }))"); d.pg.wait_for_timeout(4500)
                end = ",".join(d.places()); d.close(); return [] if seen and seen[0] == now and end == "pumpkin" else [seen, now, end]
            case("a chart that changes elsewhere is never swapped under a finger that comes down in the same moment", quick)

            def under():
                """The AI adds a step while a finger drags the step it comes after: it is saved at once, shown when the hand lets go, and every device puts it in the same place."""
                store = []; d = Device(b, url, store, (1400, 850), reply="Added.\nCHART: " + json.dumps([{"op": "add_box", "id": "n", "name": "New bed", "after": "steps"}])); d.pg.evaluate("() => { const real = window.fetch; window.fetch = async (...a) => { if (String(a[0]).endsWith('/api/chat')) await new Promise(ok => setTimeout(ok, 1500)); return real(...a); }; }")
                d.T("chat-input").fill("add a bed"); d.T("chat-send").click(); r = d.T("box-Steps").bounding_box(); x, y = r["x"] + 20, r["y"] + 12; d.pg.mouse.move(x, y); d.pg.mouse.down()
                for k in range(1, 11): d.pg.mouse.move(x, y + 20 * k); d.pg.wait_for_timeout(40)
                spot = lambda: [round(v) for v in d.T("box-Steps").bounding_box().values()]; before, seen_before = d.places(), spot(); d.pg.wait_for_timeout(2000); during, seen_during = d.places(), spot(); saved = any('"New bed"' in s for s in store); d.pg.mouse.up(); d.pg.wait_for_timeout(1500); one = d.places(); other = Device(b, url, store); two = other.places(); d.close(); other.close(); bad = []
                if not saved or "n" in during: bad.append(["while it is held: saved, and not on the screen yet", saved, during])
                if "n" not in one or one["n"] == one["steps"]: bad.append(["after letting go", one])
                if "n" in before or before["steps"] != during["steps"] or during["steps"][1] < 100 + two["idea"][1]: bad.append(["the step did not stay under the hand", before["steps"], during["steps"]])
                if one != two: bad.append(["the devices differ", one, two])
                if seen_before != seen_during: bad.append(["the picture moved under the hand", seen_before, seen_during])
                if abs(one["steps"][1] - during["steps"][1]) > 3: bad.append(["the drag was lost", during["steps"], one["steps"]])
                return bad
            case("the AI adds a step while another one is dragged: the drag stays, and every device shows the same", under)

            def draft():
                """Typed and not saved yet, when something saved arrives for the same box: both stay."""
                bad = []; store = [ev("panel.text", plan="first", id="extra2", text="Seeds:")]; d = Device(b, url, store, ear=True); d.T("btn-chat").click(); d.T("btn-extra2").click(); d.pg.wait_for_timeout(600); box = d.T("page-extra2")
                d.pg.evaluate("window.__ear.late = 1500"); d.T("page-mic").click(); d.pg.wait_for_timeout(300); d.T("page-mic").click(); box.click(); d.pg.keyboard.press("End"); d.pg.keyboard.type(" beans"); d.pg.wait_for_timeout(2500)
                if box.input_value() != "Seeds: beans buy more seeds": bad.append(["on the page", box.input_value()])
                d.T("box-Questions").click(); d.pg.wait_for_timeout(1000); last = [json.loads(x) for x in store if "panel.text" in x][-1]
                if last["text"] != "Seeds: beans buy more seeds": bad.append(["saved", last])
                # saved twice by leaving the box, then words behind a text that ends in spaces
                d.T("details-close").click() if d.T("details-close").count() else d.T("box-Questions").click(); d.pg.wait_for_timeout(500)
                empty = Device(b, url, [], ear=True); empty.T("btn-extra2").click(); empty.pg.wait_for_timeout(600); page = empty.T("page-extra2"); page.click(); empty.pg.keyboard.type("beans  "); page.blur(); empty.pg.wait_for_timeout(300); page.click(); page.blur(); empty.pg.wait_for_timeout(300)
                if page.input_value() != "beans  ": bad.append(["saved twice", page.input_value()])
                page.click(); empty.pg.keyboard.press("End"); empty.pg.keyboard.type("and peas"); empty.T("page-mic").click(); empty.pg.wait_for_timeout(300); empty.T("page-mic").click(); empty.pg.wait_for_timeout(500)
                if page.input_value() != "beans  and peas buy more seeds": bad.append(["behind spaces", page.input_value()])
                empty.close(); store2 = [ev("panel.text", plan="first", id="extra2", text="bean")]; empty = Device(b, url, store2); empty.T("btn-extra2").click(); empty.pg.wait_for_timeout(600); page = empty.T("page-extra2"); page.click(); empty.pg.keyboard.press("End"); empty.pg.keyboard.type(" and peas")
                store2.append(ev("panel.text", plan="first", id="extra2", text="beans")); empty.pg.wait_for_timeout(3500)
                if page.input_value() != "bean and peas": bad.append(["another device changed a letter", page.input_value()])
                store2 += [json.dumps({"t": 5000, "k": "s2", "type": "panel.text", "plan": "first", "id": "extra2", "text": "", "said": "second"})]; empty.pg.wait_for_timeout(3500); store2.insert(1, json.dumps({"t": 4000, "k": "s1", "type": "panel.text", "plan": "first", "id": "extra2", "text": "", "said": "first"})); empty.pg.wait_for_timeout(3500)
                if page.input_value() != "bean and peas second first": bad.append(["words that come in between", page.input_value()])
                # said on another device and not seen here yet, when what is typed is saved
                page.click(); empty.pg.keyboard.press("End"); empty.pg.keyboard.type(" too"); empty.pg.route("**/api/log/count", lambda r: r.abort()); store2.append(json.dumps({"t": 6000, "k": "s3", "type": "panel.text", "plan": "first", "id": "extra2", "text": "", "said": "third"})); page.blur(); empty.pg.wait_for_timeout(400)
                again = Device(b, url, store2); again.T("btn-extra2").click(); again.pg.wait_for_timeout(600)
                if again.T("page-extra2").input_value() != "bean and peas second first too third": bad.append(["not seen yet", again.T("page-extra2").input_value()])
                # nobody has changed this box here yet: what is typed goes where the cursor is, and a text that is replaced is gone
                page = again.T("page-extra2"); page.evaluate("e => { e.focus(); e.setSelectionRange(4, 4); }"); again.pg.keyboard.type("s"); again.T("btn-theme").evaluate("e => e.click()"); again.pg.wait_for_timeout(300)
                if page.evaluate("e => e.selectionStart") != 5: bad.append(["the cursor jumped", page.evaluate("e => e.selectionStart")])
                page.fill("all new"); page.blur(); again.pg.wait_for_timeout(300)
                if page.input_value() != "all new": bad.append(["replaced", page.input_value()])
                again.close(); empty.close()
                # another device wrote while the words were on their way, and the plan they belong to is not the open one any more
                store += [ev("plan.new", id="two", name="Second"), ev("panel.text", plan="two", id="extra2", text="Second page"), json.dumps({"t": 99999, "k": "late", "type": "panel.text", "plan": "first", "id": "extra2", "text": "old", "said": "and peas"})]
                d.close(); d = Device(b, url, store); d.T("btn-extra2").click(); d.pg.wait_for_timeout(600)
                if d.T("page-extra2").input_value() != "Second page": bad.append(["the open plan", d.T("page-extra2").input_value()])
                store += [ev("plan.open", id="first"), ev("point", plan="first", id=None)]; d.pg.wait_for_timeout(3500)
                if d.T("page-extra2").input_value() != "Seeds: beans buy more seeds and peas": bad.append(["the first plan", d.T("page-extra2").input_value()])
                d.close(); return bad
            case("words that arrive while someone types are added, and nothing typed is lost", draft)

            def first():
                """Something done before the helper has answered for the first time is kept, and joins what is there."""
                store = [op(op="add_box", id="extra", name="Water the beds")]; d = Device(b, url, store); d.close(); wait = []; d = Device(b, "about:blank", store)
                d.pg.route("**/api/log", lambda r: wait.append(r) if r.request.method == "GET" and not wait else r.fallback()); d.pg.goto(url); d.pg.wait_for_timeout(1500); r = d.T("box-Questions").bounding_box(); x, y = r["x"] + 20, r["y"] + 12
                d.pg.mouse.move(x, y); d.pg.mouse.down()
                for k in range(1, 9): d.pg.mouse.move(x, y + 10 * k); d.pg.wait_for_timeout(30)
                d.pg.mouse.up(); d.pg.wait_for_timeout(1200); put = d.places()["questions"]; d.pg.evaluate("""() => { const real = window.fetch; let n = 0; window.fetch = async (...a) => { if (a[1] && a[1].method === 'POST' && String(a[0]).endsWith('/api/log') && !n++) await new Promise(ok => setTimeout(ok, 700)); return real(...a); }; }"""); d.T("add-box").click(); d.pg.wait_for_timeout(300); wait[0].fulfill(body=store[0] + "\n"); d.pg.wait_for_timeout(4500); one = d.places(); two = Device(b, url, store); there = two.places(); d.close(); two.close()
                kinds = [e["op"]["op"] for e in map(json.loads, store) if e["type"] == "chart.op"]
                return [] if one == there and one.get("questions") == put and "extra" in one and kinds == ["add_box", "move", "add_box"] else [put, one, there, kinds]
            case("what is done before the helper has answered is not lost", first)

            def kept():
                """A connection that hangs or breaks, and a page that is closed: all of it arrives, once and in order."""
                bad = []; names = lambda: [json.loads(x)["op"]["name"] for x in store if '"add_box"' in x]
                for how in ("never arrives", "arrives, but the answer is lost"):
                    store = []; d = Device(b, url, store); once = []
                    def broken(r):
                        if r.request.method != "POST" or once: return r.fallback()
                        once.append(r)
                        if how != "never arrives": store.append(r.request.post_data); r.abort()   # the first kind just hangs
                    d.pg.route("**/api/log", broken); d.T("add-box").click(); d.pg.wait_for_timeout(200); d.T("add-box").click(); d.pg.wait_for_timeout(200)
                    d.pg.evaluate("() => { document.querySelector('[data-testid=add-box]').click(); }"); d.pg.wait_for_timeout(100); had = d.places(); d.pg.goto(url); d.pg.wait_for_timeout(6500)
                    keys = [json.loads(x)["k"] for x in store if '"add_box"' in x]; made = [json.loads(x)["op"]["id"] for x in store if '"add_box"' in x]; times = [json.loads(x)["t"] for x in store if '"add_box"' in x]
                    if len(keys) != 3 or len(set(keys)) != 3 or made != [x for x in had if x.startswith("mine_")] or times != sorted(set(times)): bad.append([how, "written down", made, list(had), times])
                    if not set(had) <= set(d.places()): bad.append([how, "on the chart", len(had), len(d.places())])
                    left = d.pg.evaluate("() => Object.keys(localStorage).filter(k => k.startsWith('flowchart.change.')).length")
                    if left: bad.append([how, "still waiting", left])
                    d.close()
                # the helper does not answer, asks for the passcode, or its disk is full when the page is opened again
                store = [op(op="add_box", id="extra", name="Water the beds")]; d = Device(b, url, store); state = {"code": 503}
                d.pg.route("**/api/log**", lambda r: r.fallback() if state["code"] == 200 else r.fulfill(status=state["code"], json={"ok": False})); d.T("add-box").click(); d.pg.wait_for_timeout(500)
                for code in (503, 401, 503): state["code"] = code; d.pg.goto(url); d.pg.wait_for_timeout(3500)
                d.T("add-box").click(); d.pg.wait_for_timeout(300)
                if len(store) != 1: bad.append(["written although refused", len(store)])
                state["code"] = 200; d.pg.wait_for_timeout(7500); made = names()
                if made != ["Water the beds", "New idea", "New idea"] or len([x for x in d.places() if x.startswith("mine_")]) != 2 or "extra" not in d.places(): bad.append(["after the helper came back", made, list(d.places())])
                d.close(); return bad
            case("work that is not confirmed yet survives a broken connection and a closed page, once and in order", kept)

            def told():
                """What cannot be saved is kept, and the person reads that; when it is saved, the message goes away."""
                bad = []; store = []; d = Device(b, url, store, (390, 844)); d.pg.route("**/api/log", lambda r: r.fulfill(status=503) if r.request.method == "POST" else r.fallback())
                if d.T("saving-note").count(): bad.append("a message while all is well")
                d.T("add-box").click(); d.pg.wait_for_timeout(14000); said = d.T("saving-note").inner_text() if d.T("saving-note").count() else ""
                if "1 change is not saved yet" not in said: bad.append(["not told", said])
                d.pg.unroute("**/api/log"); d.pg.wait_for_timeout(6500)
                if d.T("saving-note").count() or len([x for x in store if "chart.op" in x]) != 1: bad.append(["after it was saved", d.T("saving-note").count(), len(store)])
                # a line of the record cannot be read, and something is waiting too: the person reads both, and nothing is called saved
                d.pg.route("**/api/log", lambda r: r.fulfill(status=503) if r.request.method == "POST" else r.fulfill(body="".join(x + "\n" for x in store), headers={"x-damaged": "1"})); d.pg.goto(url); d.pg.wait_for_timeout(3500); d.T("add-box").click(); d.pg.wait_for_timeout(14000); said = d.T("saving-note").inner_text() if d.T("saving-note").count() else ""
                if "1 change is not saved yet" not in said or "One line of the record" not in said or "is saved" in said.replace("Not everything is saved.", "") or "everything else" in said: bad.append(["damaged and waiting", said])
                d.close(); return bad
            case("what is not saved yet is kept, and the person is told until it is", told)

            def in_claude():
                """Inside Claude: something done before the store has answered joins what this device wrote earlier."""
                cx = b.new_context(viewport={"width": 1400, "height": 850}); pg = cx.new_page(); pg.set_default_timeout(6000)
                cx.add_init_script("""localStorage.setItem('tyroflow.usageNoticeSeen','seen'); localStorage.setItem('flowchart.examples','done'); localStorage.setItem('tyroflow.device','dev');
                    window.__docs = JSON.parse(localStorage.getItem('__docs') || 'null') || { 'log-dev-0000': { events: [{ t: 5, k: 'old', type: 'chart.op', plan: 'first', op: { op: 'add_box', id: 'extra', name: 'Water the beds' } }] } }; const subs = [];
                    const shot = () => ({ docs: Object.entries(window.__docs).map(([id, d]) => ({ id, data: () => JSON.parse(JSON.stringify(d)) })) }); let open = false;
                    const caps = { user: { id: async () => 'me' }, db: { doc: (p) => ({ set: async (d) => { if (window.__full) throw new Error('no room'); window.__docs[p.split('/').pop()] = JSON.parse(JSON.stringify(d)); if (open) subs.forEach(f => f(shot())); } }),
                      collection: () => ({ onSnapshot: (f) => { subs.push(f); setTimeout(() => { open = true; f(shot()); }, 4000); } }) } };
                    window.claude = { use: async (name) => caps[name] || null };""")
                pg.route("**/api/**", lambda r: r.fulfill(json={"ok": True})); pg.route("**/plans-extra.json", lambda r: r.fulfill(status=404)); pg.goto(url); pg.wait_for_timeout(2500); pg.get_by_test_id("add-box").click(); pg.wait_for_timeout(4500)
                pg.evaluate("window.__full = true"); pg.get_by_test_id("add-box").click(); pg.wait_for_timeout(600); left = pg.evaluate("() => Object.keys(localStorage).filter(k => k.startsWith('flowchart.change.')).length")
                if left != 1: cx.close(); return ["a write that failed is not kept", left]
                pg.evaluate("localStorage.setItem('__docs', JSON.stringify(window.__docs))"); pg.goto(url); pg.wait_for_timeout(7500)
                names = pg.evaluate("() => Object.values(window.__docs).flatMap(d => d.events).sort((a, b) => a.t - b.t).filter(e => e.op).map(e => e.op.name)"); ids = pg.evaluate("() => window.__tf.document.toJSON().nodes.map(n => n.id)"); cx.close()
                return [] if names == ["Water the beds", "New idea", "New idea"] and "extra" in ids and any(x.startswith("mine_") for x in ids) else [names, ids]
            case("inside Claude, early work joins the record and writes nothing over", in_claude)

            CLAUDE = """localStorage.setItem('tyroflow.usageNoticeSeen','seen'); localStorage.setItem('flowchart.examples','done'); localStorage.setItem('tyroflow.device','dev'); const subs = [];
                const docs = () => JSON.parse(localStorage.getItem('__docs') || '{}'), shot = (all = docs()) => ({ docs: Object.entries(all).map(([id, d]) => ({ id, data: () => d })) }), first = shot();   // what the store held when the page was opened
                window.__put = (id, d) => { const all = docs(); all[id] = d; localStorage.setItem('__docs', JSON.stringify(all)); subs.forEach(f => f(shot())); };
                const caps = { user: { id: async () => 'me' }, db: { doc: (p) => ({ set: async (d) => { const kept = JSON.parse(JSON.stringify(d)); while (window.__hold) await new Promise(ok => setTimeout(ok, 50)); window.__put(p.split('/').pop(), kept); } }),
                  collection: () => ({ onSnapshot: (f) => { subs.push(f); setTimeout(() => f(first), window.__wait || 1500); } }) } };
                window.claude = { use: async (name) => caps[name] || null };"""
            def tab(cx, more=""):
                pg = cx.new_page(); pg.set_default_timeout(6000); pg.add_init_script(more + CLAUDE); pg.route("**/api/**", lambda r: r.fulfill(json={"ok": True})); pg.route("**/plans-extra.json", lambda r: r.fulfill(status=404)); pg.goto(url); return pg
            spots = "() => Object.fromEntries(window.__tf.document.toJSON().nodes.map(n => [n.id, [Math.round(n.meta.position.x), Math.round(n.meta.position.y)]]))"
            def two_tabs():
                """A second tab takes over what the first has not been able to save yet. What the first saves meanwhile stays."""
                cx = b.new_context(viewport={"width": 1400, "height": 850}); one = tab(cx); one.wait_for_timeout(3500); one.evaluate("window.__hold = true"); one.get_by_test_id("add-box").click(); one.wait_for_timeout(400)
                two = tab(cx, "window.__wait = 5000;"); two.wait_for_timeout(1500); one.evaluate("window.__hold = false"); one.wait_for_timeout(500); one.get_by_test_id("add-box").click(); one.wait_for_timeout(900)
                count = "() => new Set(Object.values(JSON.parse(localStorage.getItem('__docs'))).flatMap(d => d.events).filter(e => e.op).map(e => e.k)).size"; saved = one.evaluate(count); two.wait_for_timeout(5500); after = two.evaluate(count)
                three = tab(cx); three.wait_for_timeout(3500); drawn = [x for x in three.evaluate(spots) if x.startswith("mine_")]; cx.close(); return [] if (saved, after, len(drawn)) == (2, 2, 2) else [saved, after, drawn]
            case("inside Claude, a second tab never takes away what the first one saved", two_tabs)

            def claude_hold():
                """Inside Claude, a step arrives from another device while one is held: it waits, and then both are there."""
                cx = b.new_context(viewport={"width": 1400, "height": 850}); pg = tab(cx); pg.wait_for_timeout(3500); was = pg.evaluate(spots); at = pg.get_by_test_id("box-Questions").bounding_box(); x, y = at["x"] + at["width"] / 2, at["y"] + at["height"] / 2
                pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x + 30, y + 60, steps=5); pg.evaluate("window.__put('log-phone-0000', { events: [{ t: Date.now(), k: 'far', type: 'chart.op', plan: 'first', op: { op: 'add_box', id: 'far', name: 'Mulch' } }] })"); pg.wait_for_timeout(1200); during = pg.evaluate(spots)
                pg.mouse.move(x + 60, y + 120, steps=5); pg.mouse.up(); pg.wait_for_timeout(1800); then = pg.evaluate(spots); cx.close()
                return [] if "far" not in during and "far" in then and then["questions"] != was["questions"] else [list(during), then, was["questions"]]
            case("inside Claude, what arrives during a drag waits for the hand, and both stay", claude_hold)

            def same_moment():
                """Two devices whose clocks say exactly the same, and stand still: every step and every note of both is there, on both."""
                store = []; two = [Device(b, url, store), Device(b, url, store)]
                for d in two:
                    d.pg.evaluate("Date.now = () => 1800000000000")
                    for _ in range(2): d.T("add-box").click(); d.pg.wait_for_timeout(150)
                    if not d.T("note-input").count(): d.T("btn-scratch").click(); d.pg.wait_for_timeout(500)
                    for k in range(2): d.T("note-input").fill(f"note {k}"); d.T("note-input").press("Enter"); d.pg.wait_for_timeout(150)
                two[0].pg.wait_for_timeout(3500); seen = [(len([x for x in d.places() if x.startswith("mine_")]), d.T("note").count()) for d in two]; ids = [json.loads(x).get("op", {}).get("id") or json.loads(x).get("id") for x in store if json.loads(x)["type"] in ("chart.op", "note.add")]
                for d in two: d.close()
                return [] if seen == [(4, 4), (4, 4)] and len(set(ids)) == 8 else [seen, len(set(ids)), "of", len(ids)]
            case("two devices at the same moment: every step and note is there", same_moment)

            def old_lines():
                """A line drawn by hand before lines said in which layout they were drawn keeps its sides everywhere, until a tidy-up."""
                bad = []; line = op(op="add_line", id="byhand", **{"from": "questions", "to": "extra"}, fromPort="out-left", toPort="in-left")
                for size in ((390, 844), (1400, 850)):
                    store = [op(op="add_box", id="extra", name="Water the beds"), line]; d = Device(b, url, store, size)
                    got = d.pg.evaluate("() => window.__tf.document.toJSON().edges.filter(e => e.sourceNodeID === 'questions' && e.targetNodeID === 'extra').map(e => [e.sourcePortID, e.targetPortID])"); d.close()
                    if got != [["out-left", "in-left"]]: bad.append([size, got])
                return bad
            case("a line drawn by hand long ago keeps its sides, in one column too", old_lines)

            def microphone():
                bad = []; on = lambda: d.pg.evaluate("window.__ear.on"); lit = lambda: d.T("chat-mic").get_attribute("aria-pressed") == "true"
                for size in ((390, 844), (1400, 850)):
                    d = Device(b, url, [], size, ear=True); away = "btn-canvas" if size[0] < 900 else "btn-chat"
                    if d.T("pane-chat").count() and d.T("pane-chat").first.is_visible(): d.T(away).click(); d.pg.wait_for_timeout(700)
                    d.T("talk-btn").click(); d.pg.wait_for_timeout(300)
                    if on() != 1: bad.append([size, "recordings after one tap", on()])
                    d.T("btn-chat").click(); d.pg.wait_for_timeout(900)
                    if on() or lit(): bad.append([size, "it goes on listening when the chat is opened"])
                    if d.T("chat-input").input_value().strip() != "buy more seeds": bad.append([size, "what was said is lost", d.T("chat-input").input_value()])
                    d.T("chat-mic").click(); d.pg.wait_for_timeout(200)
                    if on() != 1 or not lit(): bad.append([size, "the microphone in the chat does not start", on(), lit()])
                    d.T(away).click(); d.pg.wait_for_timeout(700)
                    if on(): bad.append([size, "it goes on listening when the chat is put away"])
                    d.T("btn-chat").click(); d.pg.wait_for_timeout(700)
                    if "mulch in spring" not in d.T("chat-input").input_value() or lit(): bad.append([size, "what was said before the chat was put away is lost", d.T("chat-input").input_value(), lit()])
                    if d.asked: bad.append([size, "what was said went out without being seen"])
                    d.close()
                return bad
            case("opening or closing the chat stops the microphone, and what was said is in the box", microphone)

            def dictated():
                """The words go to the place that was listening, once, also when they are ready only after another recording has started."""
                bad = []
                for size in ((390, 844), (1400, 850)):
                    store = []; d = Device(b, url, store, size, ear=True); phone = size[0] < 900
                    if not phone and d.T("pane-chat").count(): d.T("btn-chat").click(); d.pg.wait_for_timeout(500)
                    d.T("btn-extra2").click(); d.pg.wait_for_timeout(700); d.T("page-mic").click(); d.pg.wait_for_timeout(250)
                    if d.pg.evaluate("window.__ear.on") != 1: bad.append([size, "recordings for one field", d.pg.evaluate("window.__ear.on")])
                    d.T("page-mic").click(); d.pg.wait_for_timeout(500); page = [json.loads(x)["text"] for x in store if "panel.text" in x]
                    if page != ["buy more seeds"]: bad.append([size, "the page got", page])
                    if phone:   # the page is put away: its recording ends, and the words are still the page's
                        d.T("page-mic").click(); d.pg.wait_for_timeout(300); d.T("btn-canvas").click(); d.pg.wait_for_timeout(900); page = [json.loads(x)["text"] for x in store if "panel.text" in x]
                        if d.pg.evaluate("window.__ear.on") or page[-1] != "buy more seeds mulch in spring": bad.append([size, "put away", d.pg.evaluate("window.__ear.on"), page])
                    if not phone:   # say something to the chat, open it, and dictate to the page before the first words are ready
                        d.pg.evaluate("window.__ear.late = 1500"); d.T("talk-btn").click(); d.pg.wait_for_timeout(200); d.T("btn-chat").click(); d.pg.wait_for_timeout(500)
                        if d.T("page-mic").is_enabled(): bad.append([size, "a second recording can start before the first is written down"])
                        d.pg.wait_for_timeout(1500); d.pg.evaluate("window.__ear.late = 60"); d.T("page-mic").click(); d.pg.wait_for_timeout(300)
                        if d.T("chat-input").input_value().strip() != "mulch in spring": bad.append([size, "the chat got", d.T("chat-input").input_value()])
                        d.T("btn-chat").click(); d.pg.wait_for_timeout(500)   # the chat comes and goes; the page's own recording goes on, and shows it
                        d.T("btn-chat").click(); d.pg.wait_for_timeout(500)
                        if d.T("chat-mic").is_enabled(): bad.append([size, "the chat's microphone can cut off the page's recording"])
                        if d.T("page-mic").get_attribute("aria-pressed") != "true" or d.pg.evaluate("window.__ear.on") != 1: bad.append([size, "the page's recording did not go on"])
                        d.T("page-mic").click(); d.pg.wait_for_timeout(500); page = [json.loads(x)["text"] for x in store if "panel.text" in x]
                        if len(page) != 2 or "mulch" in page[-1] or "prune the roses" not in page[-1]: bad.append([size, "mixed up", page])
                    d.close()
                return bad
            case("dictated words go once, to the field that was listening", dictated)

            def details():
                """Say something for one step, go to another before it is written down: the words are the first step's."""
                store = []; d = Device(b, url, store, ear=True); d.T("btn-chat").click(); d.pg.wait_for_timeout(500); d.T("box-Questions").click(); d.pg.wait_for_timeout(900)
                d.pg.evaluate("window.__ear.late = 4500"); d.T("detail-mic").click(); d.pg.wait_for_timeout(300); d.T("detail-mic").click(); d.pg.wait_for_timeout(150); d.T("box-Steps").click(); d.pg.wait_for_timeout(300)
                store.append(ev("box.edit", plan="first", box="questions", fields={"detail": "Written on the phone meanwhile."})); d.pg.wait_for_timeout(5500)
                d.T("box-Questions").click(); d.pg.wait_for_timeout(1200); got = d.T("detail-text").input_value(); d.T("box-Steps").click(); d.pg.wait_for_timeout(1200); other = d.T("detail-text").input_value(); d.close()
                return [] if got == "Written on the phone meanwhile. buy more seeds" and "seeds" not in other else [got, other]
            case("words dictated for one step stay with that step when another one is opened", details)

            def checks():
                """The AI is told to make the last checks and gets what it needs for them, with the planning guide off."""
                bad = []; note = ev("note.add", plan="first", id="n1", text="maybe a greenhouse")
                for guide in ("off", "last step"):
                    store = [note, op(op="add_box", id="extra", name="Water the beds"), ev("contract.set", plan="first", line="idea_to_questions", field="grade", value="All answers are in")]   # every other handoff has none, the red one that goes back included
                    store += [ev("planning.switch", id="no_path", on=True)] if guide == "off" else [ev("planning.gate", plan="first"), ev("planning.step", plan="first", step=19), ev("planning.switch", id="no_start_project", on=True)]
                    d = Device(b, url, store); d.T("chat-input").fill("is it ready?"); d.T("chat-send").click(); d.pg.wait_for_timeout(1500); said = next((q.get("context", "") for q in d.asked if q.get("message") == "is it ready?"), "")
                    line = next((x for x in said.split("\n") if x.startswith("Counted by the app")), "")
                    if "every handoff has a passing grade" not in said: bad.append([guide, "not told to check"])
                    if "maybe a greenhouse" not in line or "connected to nothing: Water the beds." not in line or "Questions to Steps" not in line or "Check it to Build a step (goes back after a failure)" not in line or "Your idea to Questions" in line: bad.append([guide, "gets", line])
                    if guide == "off" and "Planning path" in said: bad.append([guide, "the guide is still on"])
                    d.close()
                return bad
            case("the AI is told to make the three last checks and gets what it needs for them, with the guide on or off", checks)

            def notice():
                bad = []
                for on in (False, True):
                    d = Device(b, url, [], sharing=on, notice=True); said = d.T("usage-notice").inner_text()
                    if f"Usage sharing is {'on' if on else 'off'}." not in said: bad.append([on, said[:80]])
                    d.pg.route("**/api/usage", lambda r: r.fulfill(json={"enabled": not on, "configured": False})); d.pg.evaluate("window.dispatchEvent(new Event('focus'))"); d.pg.wait_for_timeout(500); said = d.T("usage-notice").inner_text()
                    if f"Usage sharing is {'off' if on else 'on'}." not in said: bad.append([on, "changed elsewhere", said[:80]])
                    d.close()
                # the notice follows a choice made here, and an answer that comes late never brings back what is no longer so
                now, kept, slow, said, tags = {"on": False, "n": 1}, [], {"POST": False, "GET": False}, [], []; d = Device(b, url, [], notice=True); says = lambda: "on" if "Usage sharing is on." in d.T("usage-notice").inner_text() else "off"
                def usage(r):
                    how = r.request.method
                    if how == "GET" and slow.get("gone"): return r.abort()
                    if how == "POST":
                        want, knows = json.loads(r.request.post_data)["enabled"], r.request.headers.get("if-match"); said.append(want)
                        if want and knows and knows != f'"{now["n"]}"': return r.fulfill(status=412, json={"ok": False})   # as the helper: on only from somebody who knows the last choice
                        now["on"] = want; now["n"] += 1
                    body = {"enabled": now["on"], "configured": False}; tag = {"etag": f'"{now["n"]}"'}
                    if slow[how]: slow[how] = False; kept.append((r, body)); tags.append(tag)
                    else: r.fulfill(json=body, headers=tag)
                look = lambda: (d.pg.evaluate("window.dispatchEvent(new Event('focus'))"), d.pg.wait_for_timeout(300))
                d.pg.route("**/api/usage", usage); d.T("chat-set-btn").click(); d.T("toc-usage").click(); d.pg.wait_for_timeout(400); d.T("set-usage").click(); d.pg.wait_for_timeout(400)
                if says() != "on" or not d.T("set-usage").is_checked(): bad.append(["switched on here", says()])
                slow["GET"] = True; look(); now["on"] = False; look(); kept.pop()[0].fulfill(json={"enabled": True, "configured": False}); d.pg.wait_for_timeout(300)
                if says() != "off" or d.T("set-usage").is_checked(): bad.append(["a late reading", says()])
                slow["POST"] = True; d.T("set-usage").click(); d.pg.wait_for_timeout(200); now["on"] = False; look(); r, body = kept.pop(); r.fulfill(json=body); d.pg.wait_for_timeout(400)
                if says() != "off" or d.T("set-usage").is_checked(): bad.append(["a late saving, switched off elsewhere meanwhile", says()])
                # it was saved, and the reading that follows takes long or never comes: the old choice is not shown any more
                for start in (True, False):
                    now["on"] = start; look(); d.pg.wait_for_timeout(300); slow["GET"] = True; d.T("set-usage").click(); d.pg.wait_for_timeout(500)
                    if len(kept) != 1 or says() != ("off" if start else "on") or d.T("set-usage").is_checked() == start: bad.append(["saved, and not read again yet", start, len(kept), says()])
                    kept.clear(); d.pg.wait_for_timeout(11000)
                    if says() != ("off" if start else "on") or d.T("set-usage").is_disabled(): bad.append(["saved, and the reading never came", start, says()])
                # settings closed and opened again while a choice is on its way, and then another choice: the last one counts
                now["on"] = True; look(); d.pg.wait_for_timeout(300); slow["POST"] = True; d.T("set-usage").click(); d.pg.wait_for_timeout(200); turn = lambda: (d.pg.evaluate("document.querySelector('[data-testid=chat-set-btn]').click()"), d.pg.wait_for_timeout(400)); turn(); gone = d.T("set-usage").count(); turn(); d.T("set-usage").click(); d.pg.wait_for_timeout(300)
                if gone: bad.append("settings did not close")
                r, body = kept.pop(0); r.fulfill(json=body); d.pg.wait_for_timeout(900)
                if says() != ("on" if now["on"] else "off") or d.T("set-usage").is_checked() != now["on"] or kept: bad.append(["two choices, the first answered late", says(), now["on"], len(kept)])
                # off, and then on while off is still on its way; meanwhile another device switches it off: the older on does not undo that
                now["on"] = True; now["n"] += 1; look(); d.pg.wait_for_timeout(300); said.clear(); tags.clear(); slow["POST"] = True; d.T("set-usage").click(); d.pg.wait_for_timeout(200); turn(); turn(); d.T("set-usage").click(); d.pg.wait_for_timeout(200); now["on"] = False; now["n"] += 1
                r, body = kept.pop(0); r.fulfill(json=body, headers=tags.pop(0)); d.pg.wait_for_timeout(900)
                if said != [False, True] or now["on"] or says() != "off" or d.T("set-usage").is_checked(): bad.append(["an older on, a newer off elsewhere", said, now["on"], says()])
                # a reading and a saving cross and it cannot be asked again: nobody knows which is newer, so nothing is claimed until the helper answers
                unknown = lambda: not d.T("usage-notice").count() and not d.T("set-usage").count() and "Could not load usage sharing" in d.pg.locator("#set-usage").inner_text()
                for start in (False, True):
                    for reading in ("before", "after"):   # the reading comes back before the saving does, or only after it
                        now["on"] = start; look(); d.pg.wait_for_timeout(300); slow["GET"] = True; look(); old, was = kept.pop()
                        if was["enabled"] != start: bad.append(["the reading", start, was])
                        slow["POST"] = True; d.T("set-usage").click(); d.pg.wait_for_timeout(200); r, body = kept.pop()
                        if body["enabled"] == start: bad.append(["the saving", start, body])
                        if reading == "before": old.fulfill(json=was); d.pg.wait_for_timeout(200)
                        slow["gone"] = True; r.fulfill(json=body); d.pg.wait_for_timeout(300)
                        if reading == "after": old.fulfill(json=was); d.pg.wait_for_timeout(300)
                        if not unknown(): bad.append(["shown as known, though it is not", start, reading])
                        slow["gone"] = False; d.pg.wait_for_timeout(2600)
                        if says() != ("off" if start else "on") or d.T("set-usage").is_checked() == start: bad.append(["what it is, as soon as the helper answers again", start, reading, says()])
                d.close()
                return bad
            case("the first notice says whether usage sharing is on or off, as it is", notice)

            def other_plan():
                """An answer belongs to the plan in which it was asked for, also when another plan is open by the time it comes."""
                bad = []; told = {}
                for when in ("nothing", "template-pick", "chat", "template-pick, and its plan is put away"):   # switched while the template is looked up, and while the AI answers
                    call, away = when.split(",")[0], "," in when; store = [ev("plan.new", id="other", name="The other plan"), ev("planning.gate", plan="other"), ev("planning.step", plan="other", step=12), ev("plan.open", id="first"), ev("planning.gate", plan="first"), ev("planning.step", plan="first", step=8), ev("paper.set", plan="first", name="sharpened", text="Water the garden.")]; held = []
                    d = Device(b, url, store, reply='Done.\nCHART: [{"op":"add_box","id":"hoses","name":"Buy hoses"},{"op":"set_handoff","line":"e1","goal":"dry feet"}]')
                    if when != "nothing": d.pg.route(f"**/api/{call}", lambda r: held.append(r))
                    d.T("chat-input").fill("add the hoses"); d.T("chat-send").click(); d.pg.wait_for_timeout(600)
                    if when != "nothing":
                        if len(held) != 1: bad.append([when, "asked", len(held)]); d.close(); continue
                        d.T("btn-plans").click(); d.pg.get_by_role("button", name="The other plan", exact=True).click(); d.pg.wait_for_timeout(900)
                        if away: d.T("btn-plans").click(); d.pg.get_by_role("button", name="Remove Sample plan", exact=True).click(); d.pg.keyboard.press("Escape"); d.pg.wait_for_timeout(500)
                        held[0].fallback()
                    d.pg.wait_for_timeout(1500); told[when] = d.asked[0]["context"] if d.asked else ""
                    if told[when] != told["nothing"] or not told[when]: bad.append([when, "the AI was told something else", [x[:90] for x in told[when].splitlines() if x not in told["nothing"].splitlines()][:3]])
                    wrong = [(x["type"], x.get("plan")) for x in map(json.loads, store) if not x["type"].startswith("plan.") and x.get("plan") != "first" and not x["k"][1:].isdigit()]
                    got = [x["type"] for x in map(json.loads, store) if x["type"] in ("chat.msg", "chart.op", "contract.set")]
                    if wrong or got != ["chat.msg", "chart.op", "contract.set", "chat.msg"] or [(q["plan"], q["step"]) for q in d.asked] != [("first", 8)]: bad.append([when, wrong, got, [(q["plan"], q["step"]) for q in d.asked]])
                    if when != "nothing" and "hoses" in d.places(): bad.append([when, "the step came into the plan that is open"])
                    if when != "nothing" and not away: d.T("btn-plans").click(); d.pg.get_by_role("button", name="Sample plan", exact=True).click(); d.pg.wait_for_timeout(1500)
                    if not away and "hoses" not in d.places(): bad.append([when, "the step is not in its own plan"])
                    d.close()
                # the same for an expert, who works in the background for minutes
                store = [ev("plan.new", id="other", name="The other plan"), ev("plan.open", id="first"), ev("planning.gate", plan="first"), ev("planning.switch", id="expert", on=True)]; held = []; d = Device(b, url, store)
                d.pg.route("**/api/expert", lambda r: held.append(r)); store.append(ev("planning.step", plan="first", step=5)); d.pg.wait_for_timeout(3500)
                if len(held) != 1: bad.append(["expert asked", len(held)])
                else:
                    d.T("btn-plans").click(); d.pg.get_by_role("button", name="The other plan", exact=True).click(); d.pg.wait_for_timeout(900); held[0].fulfill(json={"ok": True, "text": "Use drip lines.", "sources": [], "missing": [], "checked": True}); d.pg.wait_for_timeout(900)
                    got = [(x["type"], x.get("plan")) for x in map(json.loads, store) if x["type"] in ("note.add", "chat.msg")]
                    if got != [("note.add", "first"), ("chat.msg", "first")]: bad.append(["expert", got])
                d.close(); return bad
            case("an answer goes to the plan in which it was asked for, also when another plan is open by then", other_plan)

            def heavy():
                """A long text in letters that take two bytes each does not hold up what comes after it."""
                store = []; d = Device(b, url, store); d.T("btn-extra2").click(); d.pg.wait_for_timeout(700); d.T("page-extra2").fill("\u00e9" * 34000); d.T("page-extra2").blur(); d.pg.wait_for_timeout(500); d.T("add-box").click(); d.pg.wait_for_timeout(1500)
                got = [(json.loads(x)["type"], json.loads(x).get("text")) for x in store]; d.close(); return [] if ("panel.text", "\u00e9" * 34000) in got and "chart.op" in [g[0] for g in got] else [[g[0] for g in got]]
            case("a long text in other letters is saved, and does not hold up what comes after it", heavy)

            def older():
                """An older browser, without two newer commands: what is done is saved, and the microphone stops with its page. It also stops when another app comes to the front."""
                bad = []
                for old in (True, False):
                    store = []; d = Device(b, url, store, (390, 844), ear=True, more="delete AbortSignal.timeout; delete Element.prototype.checkVisibility;" if old else "")
                    d.T("btn-extra2").click(); d.pg.wait_for_timeout(700); d.T("page-extra2").fill("Water the beds"); d.T("page-extra2").blur(); d.pg.wait_for_timeout(700)
                    if "Water the beds" not in str(store): bad.append([old, "not saved"])
                    on = lambda: d.pg.evaluate("window.__ear.on")
                    d.T("page-mic").click(); d.pg.wait_for_timeout(700); began = on(); d.T("btn-canvas").click(); d.pg.wait_for_timeout(900)
                    if (began, on()) != (1, 0): bad.append([old, "another page", began, on()])
                    d.T("btn-extra2").click(); d.pg.wait_for_timeout(700); d.T("page-mic").click(); d.pg.wait_for_timeout(700); began = on()
                    d.pg.evaluate("() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }"); d.pg.wait_for_timeout(500)
                    if (began, on()) != (1, 0): bad.append([old, "another app in front", began, on()])
                    d.close()
                return bad
            case("an older browser saves as well, and the microphone stops with its page or when another app comes to the front", older)

            def history():
                bad = []
                for narrow in (True, False):
                    for size in ((390, 844), (1400, 850)):   # a move is shown wherever it is looked at, also on a device with the other layout
                        store = [op(op="add_box", id="extra", name="Water the beds"), op(op="move", narrow=narrow, moves=[{"id": "check", "x": 420, "y": 333}])]; d = Device(b, url, store, size)
                        d.T("btn-plans").click(); d.T("open-history").click(); d.pg.wait_for_timeout(500)
                        d.T("history-pic").first.click(); d.pg.wait_for_timeout(300); said = d.T("compare-changes").inner_text()
                        if "1 step has moved" not in said: bad.append([size, "one column" if narrow else "wide", said])
                        put = lambda which: d.T(which).locator('rect[x="420"][y="333"]').count()
                        if (put("compare-before"), put("compare-now")) != (0, 1): bad.append([size, "one column" if narrow else "wide", "the step is not drawn where it was put"])
                        d.close()
                    store.append(ev("chart.undo", plan="first")); d = Device(b, url, store, (1400, 850)); d.T("btn-plans").click(); d.T("open-history").click(); d.pg.wait_for_timeout(500); d.T("history-pic").first.click(); d.pg.wait_for_timeout(300)
                    if (put("compare-before"), put("compare-now")) != (1, 0): bad.append(["undone", "one column" if narrow else "wide", put("compare-before"), put("compare-now")])
                    d.close(); store.append(ev("chart.redo", plan="first")); d = Device(b, url, store, (1400, 850)); d.T("btn-plans").click(); d.T("open-history").click(); d.pg.wait_for_timeout(500); d.T("history-pic").first.click(); d.pg.wait_for_timeout(300)
                    if (put("compare-before"), put("compare-now")) != (0, 1): bad.append(["redone", "one column" if narrow else "wide", put("compare-before"), put("compare-now")])
                    d.close()
                return bad
            case("the history shows a move in its pictures and its words, made in one column or in the wide chart", history)
            b.close()
    finally: srv.shutdown()
    print(f"{sum(R)}/{len(R)} passed"); raise SystemExit(0 if all(R) else 1)

if __name__ == "__main__": main()
