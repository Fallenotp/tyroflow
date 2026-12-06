import subprocess, time, os
from playwright.sync_api import sync_playwright
LOG="/tmp/tyro-gallery.ndjson"
if os.path.exists(LOG): os.remove(LOG)
env=dict(os.environ, CLAUDE_BIN="/home/claude/flowchart-app/fake_claude.sh", PORT="4330", LOG_FILE=LOG)
srv = subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={"width":1400,"height":850}, color_scheme="dark", device_scale_factor=2); pg=cx.new_page()
    pg.goto("http://127.0.0.1:4330/"); pg.wait_for_timeout(2500); T=lambda s: pg.locator(f'[data-testid="{s}"]')
    T("chat-input").fill("After it works I want to put it online"); T("chat-send").click(); pg.wait_for_timeout(2200)
    pg.screenshot(path="g1_talk_and_chart.png")
    T("box-Check it").click(); T("more-Check it").click(); pg.wait_for_timeout(500); pg.screenshot(path="g2_box_dropdown.png"); T("more-Check it").click()
    T("line-build_to_check").click(); pg.wait_for_timeout(300); T("contract-goal-build_to_check").fill("prove the step works"); T("contract-grade-build_to_check").fill("all tests pass"); T("contract-onFail-build_to_check").fill("send it back with what broke"); T("contract-onFail-build_to_check").press("Tab"); pg.wait_for_timeout(400)
    pg.screenshot(path="g3_line_handoff.png"); pg.locator('[data-testid="linedrop-build_to_check"] button[aria-label="Close"]').click()
    T("btn-chat").click(); T("btn-extra1").click(); pg.wait_for_timeout(1500); pg.screenshot(path="g4_chart_and_plan.png")
    ph=b.new_context(viewport={"width":390,"height":800}, color_scheme="dark", device_scale_factor=2).new_page(); ph.goto("http://127.0.0.1:4330/"); ph.wait_for_timeout(3000); ph.screenshot(path="g5_phone_chart.png")
    lt=b.new_context(viewport={"width":1400,"height":850}, color_scheme="light", device_scale_factor=2).new_page(); lt.goto("http://127.0.0.1:4330/"); lt.wait_for_timeout(3000); lt.screenshot(path="g6_light.png")
    b.close()
finally: srv.terminate()
print("done")
