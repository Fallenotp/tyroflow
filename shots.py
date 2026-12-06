import subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(["python3","-m","http.server","4173","-d","app/dist"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1400,"height":850}); errs=[]
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)
    pg.goto("http://localhost:4173/"); pg.wait_for_timeout(2000); pg.screenshot(path="s2_desktop.png")
    pg.click('[data-testid="btn-scratch"]'); pg.wait_for_timeout(1500); pg.screenshot(path="s2_three.png")
    print("mode:", pg.locator('[data-testid="chart"]').get_attribute("data-mode"), "errors:", errs[:4])
    b.close()
finally: srv.terminate()
