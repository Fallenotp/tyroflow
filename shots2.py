import subprocess,time,os,shutil,sys
from playwright.sync_api import sync_playwright
shutil.rmtree("/tmp/hmh-g",ignore_errors=True)
env=dict(os.environ, PORT="4398", LOG_FILE="/tmp/hmh-g/record.ndjson", CLAUDE_BIN="/home/claude/flowchart-app/fake_claude.sh")
s=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
os.makedirs("photos",exist_ok=True)
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    for scheme in ["dark","light"]:
        pg=b.new_page(viewport={"width":1400,"height":850}, color_scheme=scheme); pg.goto("http://127.0.0.1:4398/"); pg.wait_for_timeout(3200); T=lambda s: pg.locator(f'[data-testid="{s}"]')
        pg.screenshot(path=f"photos/01_{scheme}_start.png")
        if scheme=="dark":
            T("chat-input").fill("I want a simple site for my shop"); T("chat-send").click(); pg.wait_for_timeout(1500); pg.screenshot(path="photos/02_chat.png")
            T("more-Steps").click(); pg.wait_for_timeout(400); pg.screenshot(path="photos/03_box_dropdown.png"); T("drop-close").click()
            T("line-clear_answers".replace("clear_answers","questions_to_steps")).click(); pg.wait_for_timeout(400); pg.screenshot(path="photos/04_handoff.png"); pg.keyboard.press("Escape"); T("line-questions_to_steps").click()
            T("key").click(); pg.wait_for_timeout(300); pg.screenshot(path="photos/05_key.png"); T("key").click()
            T("btn-plans").click(); pg.wait_for_timeout(300); pg.screenshot(path="photos/06_plans.png"); T("btn-plans").click()
            T("chat-set-btn").click(); pg.wait_for_timeout(300); pg.screenshot(path="photos/07_chat_settings.png"); T("chat-set-btn").click()
            T("btn-extra1").click(); pg.wait_for_timeout(900); pg.screenshot(path="photos/08_plan.png"); T("btn-extra1").click()
            T("btn-scratch").click(); pg.wait_for_timeout(900); pg.screenshot(path="photos/09_scratch.png"); T("btn-scratch").click(); pg.wait_for_timeout(600)
            T("flow").click(); pg.wait_for_timeout(1200); pg.screenshot(path="photos/10_top_to_bottom.png"); T("flow").click(); T("flow").click(); pg.wait_for_timeout(800)
        pg.close()
    for name,vp in [("tablet",{"width":1024,"height":768}),("phone",{"width":390,"height":800})]:
        cx=b.new_context(viewport=vp, has_touch=True, is_mobile=True, device_scale_factor=2, color_scheme="dark"); pg=cx.new_page(); pg.goto("http://127.0.0.1:4398/"); pg.wait_for_timeout(3300); T=lambda s: pg.locator(f'[data-testid="{s}"]')
        pg.screenshot(path=f"photos/11_{name}_chart.png")
        if name=="phone":
            T("box-Questions").tap(); pg.wait_for_timeout(500); pg.screenshot(path="photos/12_phone_box_sheet.png"); T("drop-close").tap()
            T("btn-chat").tap(); pg.wait_for_timeout(500); pg.screenshot(path="photos/13_phone_chat.png")
            T("btn-extra1").tap(); pg.wait_for_timeout(700); pg.screenshot(path="photos/14_phone_plan.png")
        cx.close()
    b.close()
finally: s.terminate()
