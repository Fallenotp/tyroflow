# Every browser test serves the app through here, so it looks at a build of the source beside it and never at a saved app/dist.
# scripts/may-go-live.sh has just built its own copy and passes that build on in TYROFLOW_FRESH_DIST; a test run by hand builds for itself.
import atexit, functools, http.server, os, shutil, subprocess, tempfile, threading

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
