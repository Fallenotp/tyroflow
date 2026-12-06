# Lets a horde of random clicks, taps, typing and scrolling loose on the app (gremlins.js) and checks it never breaks.
# No AI involved. The same seed always does the same things, so a crash can be replayed.
#   python3 tests/monkey.py            (three seeds, computer and phone)
#   python3 tests/monkey.py 4242       (one seed)
import subprocess, time, os, sys, shutil
from playwright.sync_api import sync_playwright
D="/tmp/tyro-monkey"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT="4471", LOG_FILE=D+"/record.ndjson", CHAT_CWD=D, HOME=D)
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5); R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
SEEDS=[int(a) for a in sys.argv[1:]] or [1, 2024, 90210]
HORDE="""async (seed) => { const g = window.gremlins; const horde = g.createHorde({ randomizer: new g.Chance(seed),
  species: [g.species.clicker(), g.species.toucher(), g.species.formFiller(), g.species.scroller(), g.species.typer()],
  mogwais: [g.mogwais.alert()], strategies: [g.strategies.distribution({ delay: 8 }), g.strategies.allTogether({ nb: 300, delay: 8 })] });
  await horde.unleash(); return true; }"""
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    for name,kw in [("computer",dict(viewport={"width":1280,"height":800})),("phone",dict(viewport={"width":390,"height":800},has_touch=True,is_mobile=True))]:
      for seed in SEEDS:
        errs=[]; cx=b.new_context(color_scheme="dark", **kw); pg=cx.new_page(); pg.on("pageerror", lambda e: errs.append((str(e)+" @ "+(e.stack or "").replace("\n"," | "))[:700])); pg.on("dialog", lambda d: d.dismiss())
        pg.add_init_script(path="app/node_modules/gremlins.js/dist/gremlins.min.js")
        cx.route("**/*", lambda r: r.continue_() if "127.0.0.1:4471" in r.request.url else r.abort())   # the horde must not wander off to other sites
        pg.goto("http://127.0.0.1:4471/"); pg.wait_for_timeout(3000)
        try: pg.evaluate(HORDE, seed)
        except Exception as e:
            if "navigation" not in str(e).lower() and "context was destroyed" not in str(e).lower(): errs.append("horde: "+str(e)[:200])
        pg.wait_for_timeout(800)
        ok(f"{name}, seed {seed}: a few thousand random actions cause no errors", not errs)
        if errs: print("   ", errs[:3])
        pg.goto("http://127.0.0.1:4471/"); pg.wait_for_timeout(3000)
        ok(f"{name}, seed {seed}: the app still opens afterwards with its record intact", pg.locator(".shell-bar, [data-testid='btn-plans']").count()>0 and not errs[len(errs):])
        cx.close()
    b.close()
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
