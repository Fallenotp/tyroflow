# No browser test can reach a running Tyroflow, whatever it opens and however it gets there. A small server stands in for a running Tyroflow and counts what arrives.
import http.server, threading
from playwright.sync_api import sync_playwright
import fresh_app

R = []; came = []
def ok(name, good): R.append(bool(good)); print(("PASS " if good else "FAIL ") + name, flush=True)

class Live(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def answer(self): came.append((self.command, self.path)); self.rfile.read(int(self.headers.get("content-length") or 0)); self.send_response(200); self.send_header("access-control-allow-origin", "*"); self.send_header("content-type", "text/html"); self.end_headers(); self.wfile.write(b"<title>live</title>")
    do_GET = do_POST = do_PUT = do_DELETE = answer
class Ours(http.server.BaseHTTPRequestHandler):   # a test's own page; everything under /go is sent on to a running Tyroflow
    def log_message(self, *a): pass
    def answer(self):
        self.rfile.read(int(self.headers.get("content-length") or 0)); self.send_response(307 if self.path.startswith("/go") else 200)
        if self.path.startswith("/go"): self.send_header("location", live + self.path[3:])
        self.send_header("content-type", "text/html"); self.end_headers(); self.wfile.write(b"<title>ours</title>")
    do_GET = do_POST = answer
def start(kind): s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), kind); threading.Thread(target=s.serve_forever, daemon=True).start(); return s

TRY = """async (at) => { const no = () => 'cut off', yes = () => 'arrived', x = { method: 'POST', body: 'x', mode: 'no-cors' };
  navigator.sendBeacon(at + '/api/log', 'x');
  return [await fetch(at + '/api/log', { mode: 'no-cors' }).then(yes, no), await fetch(at + '/api/log', x).then(yes, no), await fetch(at + '/api/chart', { ...x, keepalive: true }).then(yes, no), await fetch(at + '/plans-extra.json', { mode: 'no-cors' }).then(yes, no)]; }"""

srv, own = start(Live), start(Ours); port = srv.server_address[1]; live = f"http://127.0.0.1:{port}"; ours = f"http://127.0.0.1:{own.server_address[1]}"
def ways(b):
    """Every way in that a browser has: the page itself, calls from a page of ours, and both of them sent on by a redirect."""
    said = []; cx = b.new_context(viewport={"width": 390, "height": 844})
    for new in (b.new_page, cx.new_page):
        for address in (live + "/", ours + "/go/", live.replace("127.0.0.1", "localhost") + "/"):
            pg = new()
            try: pg.goto(address, timeout=8000); said.append("arrived")
            except Exception: said.append("cut off")
            pg.close()
        pg = new(); pg.goto(ours + "/"); said += pg.evaluate(TRY, live) + pg.evaluate(TRY, ours + "/go"); pg.wait_for_timeout(400); pg.close()
    cx.close(); return said
try:
    ok("a running Tyroflow's port is the one that is guarded, on this computer and on a private network", fresh_app.LIVE_PORT == 4317 and fresh_app.is_live("http://localhost:4317/api/log") and fresh_app.is_live("https://my-mac.example.ts.net:8443/") and fresh_app.is_live("https://my-mac.example.ts.net.:8443/") and not fresh_app.is_live(ours))
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome"); said = ways(b); b.close()
        asked = [x for x in came if "favicon" not in x[1]]   # the browser asks for a page's picture by itself
        ok("without the guard's port every way does arrive, so this test would notice" + ("" if set(said) == {"arrived"} and len(asked) == 26 else f" {said} {asked}"), set(said) == {"arrived"} and len(asked) == 26); came.clear()
        fresh_app.LIVE_PORT = port; b.close() if b.is_connected() else None; b = p.chromium.launch(channel="chrome", args=["--mute-audio"]); said = ways(b)
        ok("nothing arrives: not the page, not a call, and not through a redirect", set(said) == {"cut off"} and not came)
        b.close(); fresh_app.EVERY_NAME_HERE.append("MAP * 127.0.0.1"); b = p.chromium.launch(channel="chrome"); pg = b.new_page(); there = []   # every name leads to this computer, except those of a running Tyroflow
        for host in ("other.example", "my-mac.example.ts.net", "my-mac.example.ts.net."):
            try: pg.close(); pg = b.new_page(); pg.goto(f"http://{host}:{own.server_address[1]}/"); there.append("arrived")
            except Exception: there.append("cut off")
        ok("a private network's name for it leads nowhere either", there == ["arrived", "cut off", "cut off"]); pg.close()
        pg = b.new_page(); pg.route("**/api/**", lambda r: r.fulfill(body="stand-in")); pg.goto(ours + "/"); ok("a test's own page with its own stand-in still works", pg.evaluate("() => fetch('/api/log').then(r => r.text())") == "stand-in")
        turned = 0
        for how in ({"args": ["--host-resolver-rules=EXCLUDE 127.0.0.1"]}, {"args": ["--proxy-server=127.0.0.1:1"]}, {"proxy": {"server": "http://127.0.0.1:1"}}, {"ignore_default_args": True}, {"ignore_default_args": ["--no-proxy-server"]}):
            try: p.chromium.launch(channel="chrome", **how).close()
            except PermissionError: turned += 1
        for make in (b.new_context, b.new_page, p.request.new_context, lambda **k: p.chromium.launch_persistent_context("", channel="chrome", **k)):
            try: make(proxy={"server": "http://127.0.0.1:1"})
            except PermissionError: turned += 1
        for other in (p.firefox, p.webkit):   # the guard works in Chrome's engine only, so no other one starts
            try: other.launch()
            except PermissionError: turned += 1
            except Exception: pass
        ok("a test cannot start another browser, or a browser, a page or a caller that looks elsewhere", turned == 11)
        refused = 0; cx = b.new_context()
        for address in (live + "/api/log", "/api/log", "/api/log#http://x", "https://my-mac.example.ts%2Enet/", "https://example.com/", live.replace("127.0.0.1", "127.1") + "/"):
            try: cx.request.post(address, data="x")
            except PermissionError: refused += 1
        seen = []
        def sent_on(route):
            try: seen.append(route.fetch(**({"url": live + "/api/log"} if route.request.url.endswith("/straight") else {"url": "https://my-mac.example.ts%2Enet/"} if route.request.url.endswith("/short") else {})).status)
            except PermissionError: seen.append("refused")
            route.fulfill(body="ours")
        pg.route("**/go/**", sent_on); pg.route("**/straight", sent_on); pg.route("**/short", sent_on); pg.evaluate("async () => { await fetch('/go/api/log'); await fetch('/straight'); await fetch('/short'); }")
        ok("a stand-in that asks further is refused, and does not follow a redirect", seen == [307, "refused", "refused"] and not came)
        ok("a call made beside the page is refused too, and does not follow a redirect", refused == 6 and cx.request.post(ours + "/go/api/log", data="x").status == 307 and not came); b.close()
finally: srv.shutdown(); own.shutdown()
print(f"{sum(R)}/{len(R)} passed"); raise SystemExit(0 if all(R) else 1)
