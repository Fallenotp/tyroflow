"""Exercise wait signals in the built page without contacting an AI."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from test_stick import helper, send_wait, check_reply


def main() -> None:
    proof = Path(os.environ.get("MUSE_PROOF", "."))
    with helper(4473, 5) as url, sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            channel=os.environ.get("STICK_BROWSER"), args=["--disable-gpu"], timeout=90000
        )
        page = browser.new_page(viewport={"width": 1330, "height": 880})
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url, timeout=90000)
        t = page.get_by_test_id
        expect(t("chat-input")).to_be_enabled(timeout=30000)
        expect(t("usage-notice")).to_be_visible()
        t("usage-notice").get_by_role("button").click()
        t("chat-set-btn").click()
        t("toc-look").click()
        expect(t("set-muse").locator("option")).to_have_count(11)
        t("set-muse").select_option("robot")
        t("settings-close").click()
        assert page.evaluate("localStorage.getItem('tyroflow.muse')") == "robot"
        print("PASS notice, eleven muses and saved choice")
        stage = t("stick-stage")
        send_wait(page, "sit:0")
        expect(stage).to_have_attribute("data-muse", "robot")
        expect(stage).to_have_attribute("data-routine", "sit")
        expect(stage).to_have_attribute("data-variant", "0")
        page.wait_for_timeout(1100)
        page.screenshot(path=proof / "waiting-robot.png")
        check_reply(page, 1)
        print("PASS actual helper thinking signal, selected muse and reply cleanup")
        body = page.locator(".chat-body").first
        body.evaluate("""body => {
            const spacer = document.createElement('div');
            spacer.style.cssText='height:1200px;flex:none';
            body.prepend(spacer);
        }""")
        send_wait(page, "hero")
        expect(stage).to_have_attribute("data-routine", "hero")
        body.evaluate("el=>el.scrollTop-=80")
        expect(stage).to_have_attribute("data-scroll", "ride")
        check_reply(page, 2)
        print("PASS scroll reaction and cleanup")
        send_wait(page, "mime")
        expect(stage).to_have_attribute("data-routine", "mime")
        page.wait_for_timeout(350)
        stage.evaluate("""el=>{
          const ctx=el.getContext('2d'), b=el.getBoundingClientRect();
          const data=ctx.getImageData(0,0,el.width,el.height).data;
          let sx=0,sy=0,n=0;
          for(let i=3;i<data.length;i+=4) if(data[i]>150) {
            const k=(i-3)/4; sx+=k%el.width; sy+=Math.floor(k/el.width); n++;
          }
          if(!n) throw Error('No figure drawn');
          const x=b.x+sx/n*b.width/el.width, y=b.y+sy/n*b.height/el.height;
          const target=document.querySelector('.chat-body');
          for(const [type,dx] of [['pointerdown',0],['pointerup',90]])
            target.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:12,clientX:x+dx,clientY:y}));
        }""")
        expect(stage).to_have_count(0, timeout=1300)
        expect(t("wait-word")).to_be_visible()
        check_reply(page, 3)
        print("PASS flick dismisses this visit without ending the wait")
        page.emulate_media(reduced_motion="reduce")
        send_wait(page, "bike")
        page.wait_for_timeout(1000)
        expect(stage).to_have_count(0)
        check_reply(page, 4)
        assert not errors, json.dumps(errors)
        print("PASS reduced motion and no page errors")
        browser.close()
        print("5/5 passed")


if __name__ == "__main__":
    main()
