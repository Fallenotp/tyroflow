"""Drive the waiting figure through the chat and the motion settings."""

import os
import subprocess
import time
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import URLError
from urllib.request import urlopen

from playwright.sync_api import Page, expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ROUTINES = (
    "rappel", "juggle", "moonwalk", "backflips", "bike", "basketball",
    "parkour", "tag", "swords", "judo", "barrels", "bop", "swinging",
)
AVAILABLE = ROUTINES + tuple(
    "dog fish vacuum uphill mime kungfu wire boulder plane shooter hero family "
    "bow ape dynamite soccer broom vault sit mower paint slackline plank skateboard "
    "gym peek boxing ballet twist".split()
)
NEEDS_ROOM = {"bike", "basketball", "barrels", "bop", "swinging"}
SCENE_MESSAGES = {
    "barrels": "Open the little bakery\nPick a loaf for dinner\nFind another loaf for breakfast\nPlease take your time please, I can wait.",
    "bop": "Our local bakery is open every day\nBakers Use a little extra flour\nPick a fresh loaf for dinner\nPlease take your time please, I can wait.",
    "swinging": "Our local bakery is open\nStart picking the best bread\nFresh bread is ready soon\nPlease take your time please, I can wait.",
    "peek": (
        "Here is how the book swap works.\n\n"
        "First we find the right book.\n\n"
        "The app matches people.\n\n"
        "Both get the meeting details.\n\n"
        "Please take your time please."
    ),
}


@contextmanager
def helper(port: int, wait_seconds: int = 6) -> Iterator[str]:
    url = f"http://127.0.0.1:{port}"
    assert (ROOT / "app/dist/index.html").is_file(), "Build the app first."
    with TemporaryDirectory(prefix="stick-test-", dir=ROOT) as tmp:
        folder = Path(tmp)
        env = dict(
            os.environ, HOST="127.0.0.1", PORT=str(port), SEED_SWITCHES="no_kit",
            LOG_FILE=str(folder / "record.ndjson"), MEMORY_DIR=str(folder / "memory"),
            CHAT_CWD=tmp, CLAUDE_BIN=str(ROOT / "tests/fake_claude.sh"),
            FAKE_CLAUDE_ARGS_FILE=str(folder / "fake-args.txt"),
            FAKE_CLAUDE_WAIT_SECONDS=str(wait_seconds),
            UPDATE_URL="data:application/json,{}",
        )
        with (folder / "helper.log").open("w+") as log:
            server = subprocess.Popen(
                ["node", "app/helper/server.mjs"], cwd=ROOT, env=env,
                stdout=log, stderr=subprocess.STDOUT,
            )
            try:
                deadline = time.monotonic() + 45
                while time.monotonic() < deadline:
                    log.seek(0)
                    ready = log.read()
                    if server.poll() is not None or "could not listen" in ready:
                        raise RuntimeError(ready)
                    try:
                        if f"Tyroflow on {url}" in ready:
                            with urlopen(url, timeout=1) as response:
                                if response.status == 200:
                                    break
                    except (TimeoutError, URLError):
                        pass
                    time.sleep(0.05)
                else:
                    raise RuntimeError(f"The test helper did not start. {ready}")
                yield url
            finally:
                server.terminate()
                server.wait(timeout=5)


def send_wait(page: Page, routine: str | None = None) -> None:
    page.evaluate("""name => name === null ? localStorage.removeItem('tyroflow.stick')
        : localStorage.setItem('tyroflow.stick', name)""", routine)
    page.get_by_test_id("chat-input").fill(SCENE_MESSAGES.get(routine, "take your time please"))
    page.get_by_test_id("chat-send").click()
    expect(page.get_by_test_id("wait-word")).to_be_visible()


def check_reply(page: Page, count: int) -> None:
    replies = page.get_by_test_id("msg-ai").filter(has_text="Done waiting.")
    try:
        expect(replies).to_have_count(count, timeout=45000)
    except AssertionError as error:
        problem = page.get_by_test_id("msg-problem").all_text_contents()
        waiting = page.get_by_test_id("wait-line").all_text_contents()
        details = f"Waiting: {waiting}\nChat problems: {problem}"
        raise AssertionError(f"{error}\n{details}") from error
    expect(page.get_by_test_id("stick-stage")).to_have_count(0, timeout=1000)


def set_playful(page: Page, on: bool) -> None:
    page.get_by_test_id("chat-set-btn").click()
    page.get_by_test_id("toc-look").click()
    page.get_by_role("switch", name="Playful motion").set_checked(on)
    page.get_by_test_id("settings-close").click()


def main() -> None:
    with helper(int(os.environ.get("STICK_TEST_PORT", "4370"))) as url, sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.environ.get("STICK_BROWSER"))
        page = browser.new_page(viewport={"width": 1300, "height": 760})
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url)
        stage = page.get_by_test_id("stick-stage")
        page.get_by_test_id("usage-notice").get_by_role("button").click()

        send_wait(page)
        expect(stage).to_have_count(1)
        assert stage.get_attribute("data-routine") in AVAILABLE
        expect(stage).to_have_css("pointer-events", "none")
        message = page.get_by_test_id("msg-you").last
        message.evaluate("""e => {
            e.addEventListener('click', () => e.dataset.clicked = '1');
        }""")
        message.click()
        expect(message).to_have_attribute("data-clicked", "1")
        check_reply(page, 1)
        print("PASS one random routine, click-through chat and clean exit")

        for count, routine in enumerate(ROUTINES, start=2):
            send_wait(page, routine)
            if routine in NEEDS_ROOM:
                expect(stage).to_have_count(1)
                assert stage.get_attribute("data-routine") in AVAILABLE
            else:
                expect(stage).to_have_attribute("data-routine", routine)
            if routine == "rappel":
                page.set_viewport_size({"width": 1300, "height": 840})
                page.wait_for_function("""() => {
                    const canvas = document.querySelector('[data-testid=stick-stage]');
                    const body = document.querySelector('.chat-body');
                    return canvas && canvas.clientHeight === body.clientHeight &&
                        canvas.height === Math.round(body.clientHeight * devicePixelRatio);
                }""", timeout=2500)
            check_reply(page, count)
            assert not errors, errors
            scene = f"{routine} or a room-eligible fallback" if routine in NEEDS_ROOM else routine
            print(f"PASS {scene} finishes without a page error or leftover canvas")

        send_wait(page, "constructor")
        expect(stage).to_have_count(1)
        assert stage.get_attribute("data-routine") in AVAILABLE
        set_playful(page, False)
        expect(stage).to_have_count(0, timeout=1000)
        expect(page.get_by_test_id("wait-word")).to_be_visible()
        check_reply(page, len(ROUTINES) + 2)
        print("PASS valid routine fallback and disabling motion stops a running figure")

        send_wait(page, "rappel")
        page.wait_for_timeout(1200)
        expect(page.get_by_test_id("wait-word")).to_be_visible()
        expect(stage).to_have_count(0)
        check_reply(page, len(ROUTINES) + 3)
        print("PASS no figure with Playful motion off")

        set_playful(page, True)
        page.emulate_media(reduced_motion="reduce")
        send_wait(page, "bike")
        page.wait_for_timeout(1200)
        expect(page.get_by_test_id("wait-word")).to_be_visible()
        expect(stage).to_have_count(0)
        check_reply(page, len(ROUTINES) + 4)
        assert not errors, errors
        print("PASS no figure with system reduced motion")
        browser.close()
    checks = len(ROUTINES) + 4
    print(f"{checks}/{checks} passed")


if __name__ == "__main__":
    main()
