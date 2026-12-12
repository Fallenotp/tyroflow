"""Exercise panel backs through the browser at each layout width."""

import os
from pathlib import Path
import subprocess
import time
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:4532"
PROOF = Path(os.environ.get("PANEL_BACKS_PROOF", ROOT.parent / "panelbacks-proof"))


def pane(page, name):
    return page.get_by_test_id(f"pane-{name}")


def tab(page, name):
    return page.get_by_test_id(f"btn-{name}")


def open_page(browser, width, motion="reduce"):
    page = browser.new_page(viewport={"width": width, "height": 900},
                            reduced_motion=motion)
    page.add_init_script("localStorage.setItem('tyroflow.tour', 'skipped')")
    page.goto(URL)
    expect(pane(page, "canvas")).to_be_visible()
    expect(page.get_by_test_id("pane-flip")).to_have_count(0)
    notice = page.get_by_test_id("usage-notice")
    if notice.is_visible():
        notice.get_by_role("button", name="Got it").click()
    return page


def desktop(browser):
    page = open_page(browser, 1500, "no-preference")
    tab(page, "scratch").click()
    tab(page, "extra1").click()
    expect(page.locator(".shell-pane:visible")).to_have_count(4)
    expect(page.get_by_test_id("pane-flip")).to_have_count(0)
    tab(page, "extra2").click()
    flip = page.get_by_role("button", name="Flip to Details")
    expect(flip).to_be_visible()
    expect(pane(page, "extra2")).to_be_hidden()
    expect(tab(page, "extra1").get_by_test_id("panel-back-dot")).to_be_visible()
    for name in ("chat", "canvas", "scratch", "extra1"):
        page.get_by_test_id(f"pane-x-{name}").click(trial=True)
    page.wait_for_timeout(350)
    page.screenshot(path=PROOF / "desktop-front.png", animations="disabled")
    flip.focus()
    page.keyboard.press("Enter")
    expect(pane(page, "extra2")).to_be_visible()
    reverse = page.get_by_role("button", name="Flip to Plan")
    expect(reverse).to_be_focused()
    assert "Blank page" in pane(page, "extra2").aria_snapshot()
    note = page.get_by_role("textbox", name="Blank page")
    note.fill("A saved note on the back.")
    note.blur()
    page.wait_for_load_state("networkidle")
    page.screenshot(path=PROOF / "desktop-back.png", animations="disabled")
    page.reload()
    expect(reverse).to_be_visible()
    expect(note).to_have_value("A saved note on the back.")
    reverse.click()
    expect(pane(page, "extra1")).to_be_visible()
    expect(pane(page, "extra2")).to_be_hidden()
    assert "Blank page" not in page.locator(".shell-body").aria_snapshot()
    print("PASS desktop holds four fronts, flips by keyboard, and restores the back and its note")


def tablet(browser):
    page = open_page(browser, 800)
    expect(page.locator(".shell-pane:visible")).to_have_count(2)
    tab(page, "scratch").click()
    expect(page.get_by_role("button", name="Flip to Scratch pad")).to_be_visible()
    expect(pane(page, "scratch")).to_be_hidden()
    expect(tab(page, "canvas").get_by_test_id("panel-back-dot")).to_be_visible()
    page.screenshot(path=PROOF / "tablet-front.png")
    page.get_by_role("button", name="Flip to Scratch pad").click()
    expect(pane(page, "scratch")).to_be_visible()
    assert pane(page, "scratch").evaluate("(el) => el.getAnimations().length") == 0
    print("PASS tablet puts the third panel on the back and respects reduced motion")


def phone(browser):
    page = open_page(browser, 390)
    expect(page.locator(".shell-pane:visible")).to_have_count(1)
    tab(page, "chat").click()
    expect(pane(page, "chat")).to_be_visible()
    expect(tab(page, "canvas").get_by_test_id("panel-back-dot")).to_be_visible()
    page.screenshot(path=PROOF / "phone-back.png")
    page.get_by_role("button", name="Flip to Flowchart").click()
    expect(pane(page, "canvas")).to_be_visible()
    page.reload()
    expect(page.get_by_role("button", name="Flip to Chat")).to_be_visible()
    page.get_by_role("button", name="Flip to Chat").click()
    page.get_by_test_id("pane-x-chat").click()
    expect(pane(page, "canvas")).to_be_visible()
    expect(page.get_by_test_id("pane-flip")).to_have_count(0)
    print("PASS phone restores both faces and removes the flip when one is closed")


def settings(browser):
    page = open_page(browser, 800)
    page.get_by_test_id("chat-set-btn").click()
    toggle = page.get_by_role(
        "switch", name="Show fewer panels at once and keep the rest on the back"
    )
    expect(toggle).not_to_be_checked()
    toggle.click()
    expect(toggle).to_be_checked()
    page.get_by_test_id("settings-close").click()
    expect(page.locator(".shell-pane:visible")).to_have_count(1)
    expect(page.get_by_role("button", name="Flip to Flowchart")).to_be_visible()
    page.reload()
    expect(page.get_by_role("button", name="Flip to Flowchart")).to_be_visible()
    print("PASS the Settings switch starts using backs earlier and survives reload")


def eight_panels(browser):
    page = open_page(browser, 1500)
    for name in ("scratch", "extra1", "extra2"):
        tab(page, name).click()
    for _ in range(3):
        page.get_by_test_id("btn-plans").click()
        page.get_by_test_id("add-blank-panel").click()
    expect(page.locator(".shell-pane:visible")).to_have_count(4)
    expect(page.get_by_test_id("pane-flip")).to_have_count(4)
    expect(page.get_by_test_id("panel-back-dot")).to_have_count(4)
    page.get_by_test_id("btn-plans").click()
    expect(page.get_by_test_id("add-blank-panel")).to_have_count(0)
    page.get_by_test_id("btn-plans").click()
    for name in ("Details", "Blank page 1", "Blank page 2", "Blank page 3"):
        page.get_by_role("button", name=f"Flip to {name}").click()
    expect(page.locator(".shell-pane:visible")).to_have_count(4)
    for panel in ("extra2", "page1", "page2", "page3"):
        expect(pane(page, panel)).to_be_visible()
    page.screenshot(path=PROOF / "desktop-four-backs.png")
    page.set_viewport_size({"width": 390, "height": 844})
    expect(page.locator(".shell-pane:visible")).to_have_count(1)
    tab(page, "page2").click()
    expect(pane(page, "page2")).to_be_visible()
    page.set_viewport_size({"width": 1500, "height": 900})
    expect(page.get_by_test_id("pane-flip")).to_have_count(4)
    print("PASS eight panels fit on four two-sided slots and survive a narrower layout")


if __name__ == "__main__":
    PROOF.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=PROOF) as data, (
        PROOF / "helper.log"
    ).open("w") as output:
        env = dict(os.environ, PORT="4532", LOG_FILE=str(Path(data) / "record.ndjson"),
                   SEED_SWITCHES="no_kit", CLAUDE_BIN="false")
        with subprocess.Popen(
            ["node", str(ROOT / "app/helper/server.mjs")], env=env,
            stdout=output, stderr=subprocess.STDOUT,
        ) as helper:
            try:
                for _ in range(50):
                    try:
                        with urlopen(URL, timeout=0.2):
                            break
                    except OSError:
                        time.sleep(0.1)
                with sync_playwright() as playwright:
                    browser = playwright.chromium.launch(
                        executable_path=os.environ.get("PANEL_BACKS_CHROMIUM"),
                        timeout=30000,
                    )
                    desktop(browser)
                    tablet(browser)
                    phone(browser)
                    settings(browser)
                    eight_panels(browser)
                    browser.close()
                    print("5/5 passed")
            finally:
                helper.terminate()
