# Every browser test serves the app through here, so it looks at a build of the source beside it and never at a saved app/dist.
# scripts/may-go-live.sh has just built its own copy and passes that build on in TYROFLOW_FRESH_DIST; a test run by hand builds for itself.
import importlib.util, atexit, functools, http.server, os, re, shutil, subprocess, tempfile, threading, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
SAVED = os.path.join(HERE, "app", "dist")

def modules():
    own = os.path.join(HERE, "app", "node_modules")
    return own if os.path.exists(os.path.join(own, ".bin", "rsbuild")) else os.environ.get("TYROFLOW_NODE_MODULES") or own

def build():
    work = tempfile.mkdtemp(prefix="tyroflow-fresh-"); atexit.register(shutil.rmtree, work, ignore_errors=True)
    src, app = os.path.join(HERE, "app"), os.path.join(work, "app")
    shutil.copytree(src, app, ignore=lambda folder, names: {"node_modules", "dist", "data", "helper", "test", "scripts"} if folder == src else set())
    os.symlink(modules(), os.path.join(app, "node_modules"))
    r = subprocess.run(["npm", "run", "build"], cwd=app, capture_output=True, text=True)
    if r.returncode != 0:
        print((r.stdout + r.stderr)[-1500:]); raise SystemExit("the app does not build, so no browser test was run")
    return os.path.join(app, "dist")

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    """Starts the page server inside this test; returns it (stop it with shutdown()) and the address to open."""
    dist = os.environ.get("TYROFLOW_FRESH_DIST") or build()
    if os.path.realpath(dist) == os.path.realpath(SAVED): raise SystemExit("TYROFLOW_FRESH_DIST points at the saved app/dist, so no browser test was run")
    if not os.path.isfile(os.path.join(dist, "index.html")): raise SystemExit("the build left no page, so no browser test was run")
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=dist))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, "http://127.0.0.1:%d/" % srv.server_address[1]

# No browser test may reach a running Tyroflow: not its page, not its data, and not through a redirect. The browser itself is told that
# this address does not exist, so it holds for every request it makes. A test always looks at its own copy, with its own stand-ins.
LIVE_PORT = 4317
EVERY_NAME_HERE = []   # only for test_live_guard.py: other names lead to this computer, so that its own check can see them arrive

def is_live(address):
    u = urllib.parse.urlsplit(address)
    return u.port in (4317, LIVE_PORT) or (u.hostname or "").rstrip(".").endswith(".ts.net")

def refuse(address):
    ours = re.fullmatch(r"http://(?:127\.0\.0\.1|localhost):(\d{1,5})(?:/[^\\\s]*)?", address)   # what is allowed, not what is forbidden: an address can be written in many ways
    if not ours or int(ours[1]) in (4317, LIVE_PORT): raise PermissionError("a test may only ask servers on this computer, by their whole address, and never a running Tyroflow")

def keep_off_the_live_app():
    from playwright.sync_api import APIRequest, APIRequestContext, Browser, BrowserType, Route
    for name in ("launch", "launch_persistent_context"):
        def started(self, *a, real=getattr(BrowserType, name), **k):
            if self.name != "chromium": raise PermissionError("only Chrome's engine can be told that a running Tyroflow does not exist, so a test starts no other")
            given = [str(x) for x in k.get("args") or []]
            if k.get("proxy") or k.get("ignore_default_args") or any(word in x for x in given for word in ("resolver-rules", "host-rules", "proxy")): raise PermissionError("a test may not change where addresses lead")
            rules = [f"MAP *:{port} ^NOTFOUND" for port in {4317, LIVE_PORT}] + ["MAP *.ts.net ^NOTFOUND", "MAP *.ts.net. ^NOTFOUND"] + EVERY_NAME_HERE
            k["args"] = given + ["--no-proxy-server", "--host-resolver-rules=" + ", ".join(rules)]; return real(self, *a, **k)
        setattr(BrowserType, name, started)
    for cls, name in ((Browser, "new_context"), (Browser, "new_page"), (BrowserType, "launch_persistent_context"), (APIRequest, "new_context")):
        def direct(self, *a, real=getattr(cls, name), **k):
            if k.get("proxy"): raise PermissionError("a test may not change where addresses lead")
            return real(self, *a, **k)
        setattr(cls, name, direct)
    def attached(self, *a, **k): raise PermissionError("a test starts its own browser")
    BrowserType.connect = BrowserType.connect_over_cdp = attached
    for name in ("fetch", "get", "post", "put", "patch", "delete", "head"):   # calls that Playwright makes itself, beside the browser
        def asked(self, *a, real=getattr(APIRequestContext, name), **k):
            to = a[0] if a else k.get("url", k.get("url_or_request")); to = to if isinstance(to, str) else to.url
            refuse(to); return real(self, *a, **{**k, "max_redirects": 0})
        setattr(APIRequestContext, name, asked)
    def fetched(self, *, real=Route.fetch, **k):
        refuse(k.get("url") or self.request.url); return real(self, **{**k, "max_redirects": 0})
    Route.fetch = fetched

if importlib.util.find_spec("playwright"): keep_off_the_live_app()   # without playwright no browser test runs either; with it, a guard that cannot be put in place stops everything
