# Takes the pictures used in the README and the walkthrough. Run from the repo root after building the app:
#   python3 docs/make-images.py
# It uses a stand-in for the AI (fake_claude.sh) so the pictures are the same every time.
import subprocess, time, os, shutil
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT)
D="/tmp/tyro-docs"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D+"/home/My shop"); OUT="docs/images/"
Image.new("RGB",(900,600),(238,196,92)).save(D+"/sketch.png")
env=dict(os.environ, CLAUDE_BIN=ROOT+"/tests/fake_claude.sh", PORT="4440", LOG_FILE=D+"/data/record.ndjson", CHAT_CWD=D, HOME=D+"/home", PUBLIC_URL="https://your-computer.your-tailnet.ts.net:8443")
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    def page(w=1180,h=760,scheme="dark",**kw):
        pg=b.new_context(viewport={"width":w,"height":h}, color_scheme=scheme, device_scale_factor=2, **kw).new_page(); pg.set_default_timeout(8000); pg.goto("http://127.0.0.1:4440/"); pg.wait_for_timeout(3300); return pg
    pg=page(); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    shot=lambda n: (pg.wait_for_timeout(500), pg.screenshot(path=OUT+n+".png"))
    T("chat-input").fill("After it works I want to put it online"); T("chat-send").click(); pg.wait_for_timeout(2500); shot("01-talk-and-chart")
    T("btn-chat").click(); pg.wait_for_timeout(1200)
    T("more-Check it").click(); shot("02-explain-a-step"); pg.keyboard.press("Escape")
    L="build_to_check"; T(f"line-{L}").dblclick(); pg.wait_for_timeout(400)
    for k,v in [("goal","To prove the step really works"),("grade","Every test passes")]: T(f"contract-{k}-{L}").fill(v); T(f"contract-{k}-{L}").press("Enter")
    T(f"fail-{L}").select_option(index=1); pg.wait_for_timeout(500); shot("04-edit-a-handoff"); pg.keyboard.press("Escape")
    T(f"line-{L}").click(); shot("03-read-a-handoff"); pg.keyboard.press("Escape")
    T("edit-Questions").click(); shot("05-edit-a-step"); pg.keyboard.press("Escape")
    T("btn-extra1").click(); pg.wait_for_timeout(1500); shot("06-written-plan"); T("btn-extra1").click()
    T("btn-extra2").click(); pg.wait_for_timeout(1200); T("box-Questions").click(); pg.wait_for_timeout(400); T("status-done").click(); T("check-input").fill("Ask about the budget"); T("check-input").press("Enter"); T("check-input").fill("Ask who it is for"); T("check-input").press("Enter"); shot("07-details")
    T("steps-btn").click(); shot("08-step-list"); T("steps-close").click(); T("btn-extra2").click()
    T("btn-plans").click(); shot("09-plans"); T("open-history").click(); shot("10-history"); T("btn-plans").click()
    T("btn-chat").click(); pg.wait_for_timeout(900); T("chat-file").set_input_files(D+"/sketch.png"); pg.wait_for_timeout(900); T("chat-input").fill("Here is my sketch. What is missing?"); shot("11-picture-in-chat"); T("chat-pic-remove").click(); T("chat-input").fill("")
    T("chat-set-btn").click(); shot("12-settings"); T("chat-set-btn").click()
    T("btn-scratch").click(); pg.wait_for_timeout(700); T("note-input").fill("Maybe add a price list later"); T("note-input").press("Enter"); T("note-file").set_input_files(D+"/sketch.png"); pg.wait_for_timeout(900); shot("13-scratch-pad")
    pg=page(scheme="light"); T=lambda s: pg.locator(f'[data-testid="{s}"]'); pg.wait_for_timeout(800); pg.screenshot(path=OUT+"01-talk-and-chart-light.png")
    pg=page(390,800,has_touch=True,is_mobile=True); pg.screenshot(path=OUT+"14-phone-chart.png")
    T=lambda s: pg.locator(f'[data-testid="{s}"]'); T("more-Questions").tap(); pg.wait_for_timeout(900); pg.screenshot(path=OUT+"15-phone-step.png")
    pg=page(1024,768,has_touch=True); T=lambda s: pg.locator(f'[data-testid="{s}"]'); T("btn-chat").tap(); pg.wait_for_timeout(1200); T("more-Check it").tap(); pg.wait_for_timeout(700); pg.screenshot(path=OUT+"16-tablet.png")
    b.close()
finally: srv.terminate()
# keep the files light
for f in sorted(os.listdir(OUT)):
    if f.endswith(".png"):
        im=Image.open(OUT+f).convert("RGB"); im.save(OUT+f, optimize=True); print(f, im.size, os.path.getsize(OUT+f)//1024, "KB")
