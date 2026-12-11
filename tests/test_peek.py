"""Check the four approved hide-and-seek beats against real chat text."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from test_stick import SCENE_MESSAGES, check_reply, helper, send_wait


def main() -> None:
    with helper(int(os.environ.get("PEEK_TEST_PORT", "4476")), 16) as url:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(channel=os.environ.get("STICK_BROWSER"))
            page = browser.new_page(viewport={"width": 1280, "height": 840})
            errors: list[str] = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.add_init_script("localStorage.setItem('tyroflow.muse', 'frog')")
            page.goto(url)
            page.get_by_test_id("usage-notice").get_by_role("button").click()
            send_wait(page, "peek")
            stage = page.get_by_test_id("stick-stage")
            expect(stage).to_be_visible()

            bubble = page.get_by_test_id("msg-you").last.locator(".bubble")
            rows = bubble.evaluate("""bubble => {
                const range = document.createRange();
                range.selectNodeContents(bubble);
                const bounds = document.querySelector('.stick-stage').getBoundingClientRect();
                return Array.from(range.getClientRects()).filter(row => row.width > 3)
                    .map(row => [row.left - bounds.x, row.top - bounds.y,
                                 row.right - bounds.x, row.bottom - bounds.y]);
            }""")
            assert len(rows) == 5, rows
            assert stage.get_attribute("data-routine") == "peek", rows
            expect(stage).to_have_attribute("data-variant", "0")
            expect(stage).to_have_attribute("data-muse", "frog")
            top, eyes, side, _, bottom = rows
            samples = (
                ("eyes", [eyes[0], top[3], eyes[2], eyes[1]]),
                ("side", [side[2], eyes[3], 10000, side[3]]),
                ("hang", [bottom[0], bottom[3], bottom[2], bottom[3] + 34]),
                ("wave", [top[0], 0, top[2], top[1]]),
            )
            proof = os.environ.get("PEEK_PROOF")
            for name, region in samples:
                page.wait_for_function("""region => {
                    const canvas = document.querySelector('.stick-stage');
                    if (!canvas) return false;
                    const [left, top, right, bottom] = region.map(v => v * devicePixelRatio);
                    const x = Math.max(0, Math.floor(left));
                    const y = Math.max(0, Math.floor(top));
                    const w = Math.min(canvas.width, Math.ceil(right)) - x;
                    const h = Math.min(canvas.height, Math.ceil(bottom)) - y;
                    if (w < 1 || h < 1) return false;
                    const pixels = canvas.getContext('2d').getImageData(x, y, w, h).data;
                    for (let i = 0; i < pixels.length; i += 4) {
                        if (pixels[i + 3] > 200 && pixels[i + 1] > 160 && pixels[i] < 145) return true;
                    }
                    return false;
                }""", arg=region, timeout=9000)
                if proof:
                    page.wait_for_timeout(350)
                    page.locator(".chat-body").first.screenshot(path=Path(proof) / f"peek-{name}.png")
                print(f"PASS hide-and-seek {name} beat draws beside the chat text")
            expect(bubble).to_have_text(SCENE_MESSAGES["peek"])
            check_reply(page, 1)
            assert not errors, errors
            print("PASS chat text and reply stay intact")
            browser.close()
    print("5/5 passed")


if __name__ == "__main__":
    main()
