import subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(["python3","-m","http.server","4173","-d","app/dist"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1); R=[]; errs=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
def lum(rgb):
    import re; r,g,b=[int(x) for x in re.findall(r'\d+',rgb)[:3]]; return (0.299*r+0.587*g+0.114*b)
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    for scheme in ["dark","light"]:
      cx=b.new_context(viewport={"width":1400,"height":850}, color_scheme=scheme); pg=cx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
      pg.goto("http://localhost:4173/"); pg.wait_for_timeout(1800)
      th=lambda: pg.evaluate("document.documentElement.getAttribute('data-theme')")
      bg=lambda sel: pg.evaluate(f"getComputedStyle(document.querySelector('{sel}')).backgroundColor")
      col=lambda sel: pg.evaluate(f"getComputedStyle(document.querySelector('{sel}')).color")
      ok(f"device set to {scheme}: app starts {scheme}", th()==scheme)
      dark = scheme=="dark"
      ok(f"{scheme}: chart background is {'dark' if dark else 'light'}", (lum(bg('.chart .gedit-playground'))<60)==dark)
      ok(f"{scheme}: top bar matches", (lum(bg('.shell-bar'))<60)==dark)
      ok(f"{scheme}: chat panel matches", (lum(bg('[data-testid=\"pane-chat\"]'))<60)==dark)
      ok(f"{scheme}: box names readable against the box", abs(lum(col('.box-label'))-lum(bg('.chart .gedit-playground')))>120)
      pg.screenshot(path=f"s3_{scheme}.png")
      if dark:
        pg.click('[data-testid="btn-theme"]'); pg.wait_for_timeout(400)
        ok("switch flips dark to light", th()=="light" and lum(bg('.chart .gedit-playground'))>200)
        pg.reload(); pg.wait_for_timeout(1500); ok("choice is remembered after reopening", th()=="light")
        pg.click('[data-testid="btn-theme"]'); pg.wait_for_timeout(300); ok("switch flips back to dark", th()=="dark")
        pg.set_viewport_size({"width":390,"height":800}); pg.reload(); pg.wait_for_timeout(1800)
        ok("phone: switch is there and finger-sized", pg.locator('[data-testid="btn-theme"]').bounding_box()["width"]>=44)
        bar=pg.locator('[data-testid="shell-bar"]').bounding_box(); last=pg.locator('[data-testid="btn-theme"]').bounding_box()
        ok("phone: bottom bar fits the screen", last["x"]+last["width"]<=390 and bar["height"]<80)
        pg.screenshot(path="s3_phone_dark.png")
      cx.close()
    ok("no page errors", not errs); b.close()
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
