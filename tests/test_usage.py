"""Exercise the usage preference and the actual HTTP payload from a local helper."""

import json
import os
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from queue import Empty, Queue
from tempfile import TemporaryDirectory
from threading import Event, Thread
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
APP_PORT = 4390
RECEIVER_PORT = 4391
BASE = f"http://127.0.0.1:{APP_PORT}"
SINK = f"http://127.0.0.1:{RECEIVER_PORT}"
REPORTS: Queue[tuple[str, dict[str, int]]] = Queue()
HOLD_REPLY = Event()
HOLD_REPLY.set()
PROOF = os.environ.get("USAGE_SCREENSHOTS")

AI_RESULT = {
    "result": "Private reply for the usage test",
    "session_id": "private-session",
    "modelUsage": {"private-model": {"outputTokens": 7}},
    "usage": {
        "input_tokens": 12,
        "cache_creation_input_tokens": 34,
        "cache_read_input_tokens": 56,
        "output_tokens": 7,
    },
}


class Receiver(BaseHTTPRequestHandler):
    def log_message(self, unused: str, *args: object) -> None:
        return

    def do_GET(self) -> None:
        self.send_response(404)
        self.end_headers()

    def do_POST(self) -> None:
        size = int(self.headers["content-length"])
        REPORTS.put((self.path, json.loads(self.rfile.read(size))))
        HOLD_REPLY.wait(5)
        if self.path == "/redirect":
            self.send_response(307)
            self.send_header("Location", f"{SINK}/usage")
        else:
            self.send_response(204)
        self.end_headers()


def call(path: str, body: dict | None = None, timeout: float = 30) -> dict:
    data = None if body is None else json.dumps(body).encode()
    headers = {"content-type": "application/json"}
    if path == "/api/usage" and body is not None:  # as the page does: it says which choice it knows
        with urlopen(BASE + path, timeout=timeout) as response:
            headers["if-match"] = response.headers["etag"]
    req = Request(BASE + path, data=data, headers=headers)
    with urlopen(req, timeout=timeout) as response:
        return json.load(response)


def expect_rejected_setting(body: dict, status: int, **headers: str) -> None:
    req = Request(
        BASE + "/api/usage", data=json.dumps(body).encode(), headers=headers,
    )
    try:
        with urlopen(req, timeout=2):
            raise AssertionError("An invalid usage preference was accepted.")
    except HTTPError as error:
        assert error.code == status


@contextmanager
def helper(folder: Path, url: str):
    env = dict(
        os.environ,
        HOST="127.0.0.1",
        PORT=str(APP_PORT),
        CLAUDE_BIN=str(folder / "fake-ai.sh"),
        LOG_FILE=str(folder / "record.ndjson"),
        BACKEND_LOG=str(folder / "backend.ndjson"),
        CHAT_CWD=str(folder),
        TMPDIR=str(folder),
        UPDATE_URL=f"{SINK}/version.json",
        USAGE_URL=url,
    )
    with (folder / "helper.log").open("ab") as log:
        proc = subprocess.Popen(
            ["node", "app/helper/server.mjs"], cwd=ROOT, env=env,
            stdout=log, stderr=log,
        )
        try:
            deadline = time.monotonic() + 60
            while time.monotonic() < deadline and proc.poll() is None:
                try:
                    call("/api/health", timeout=2)
                    break
                except OSError:
                    time.sleep(0.1)
            else:
                details = (folder / "helper.log").read_text().strip()
                raise AssertionError(f"The helper did not start. {details}")
            yield
        finally:
            proc.terminate()
            proc.wait(timeout=5)


def ask(message: str = "Private chat for the usage test") -> dict:
    return call("/api/chat", {"message": message, "bare": True, "plan": "private-plan"})


def expect_report(path: str = "/usage", errors: int = 0) -> None:
    target, data = REPORTS.get(timeout=30)
    assert target == path
    ms = data.pop("ms")
    assert type(ms) is int and ms >= 0
    # The helper discards untrusted usage numbers from a failed result.
    assert data == {
        "errors": errors, "inputTokens": 0 if errors else 12,
        "cacheWriteTokens": 0 if errors else 34, "cacheReadTokens": 0 if errors else 56,
        "outputTokens": 0 if errors else 7,
    }, data
    assert all(type(value) is int for value in data.values())


def expect_no_report() -> None:
    try:
        unexpected = REPORTS.get(timeout=0.35)
    except Empty:
        return
    raise AssertionError(f"Unexpected report: {unexpected}")


def photograph(page, name: str) -> None:
    if PROOF:
        page.screenshot(
            path=str(Path(PROOF) / name),
            mask=[page.get_by_test_id("share-code")],
            mask_color="#e9e9ee",
        )


def exercise_controls() -> None:
    expect.set_options(timeout=30000)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        t = page.get_by_test_id
        page.goto(BASE)
        expect(t("usage-notice")).to_be_visible()
        photograph(page, "notice.png")
        t("usage-notice").get_by_role("button", name="Got it").click()
        expect(t("usage-notice")).to_have_count(0)
        page.reload()
        expect(t("tour-yes")).to_be_visible()
        expect(t("usage-notice")).to_have_count(0)

        t("chat-set-btn").click()
        t("toc-usage").click()
        switch = t("set-usage")
        expect(switch).to_be_checked()
        expect(switch).to_be_in_viewport()
        page.wait_for_timeout(450)
        photograph(page, "settings.png")
        page.route("**/api/usage", lambda route: route.fulfill(status=500), times=1)
        switch.click()
        expect(page.get_by_role("alert")).to_have_text(
            "Could not save your choice. Try again."
        )
        expect(switch).to_be_checked()
        switch.click()
        expect(switch).not_to_be_checked()
        assert call("/api/usage")["enabled"] is False
        assert ask()["ok"]
        expect_no_report()

        t("set-tour").click()
        choice = t("tour-choice-usage")
        for step in range(1, 8):
            expect(page.locator(".driver-popover-progress-text")).to_have_text(
                f"{step} of 8"
            )
            page.get_by_role("button", name="Next", exact=True).click()
        off = choice.get_by_role("button", name="Don't share")
        expect(off).to_have_attribute("aria-pressed", "true")
        page.wait_for_timeout(500)
        photograph(page, "tour.png")
        expect(off).to_be_in_viewport(ratio=1)
        on = choice.get_by_role("button", name="Share numbers")
        on.click()
        expect(on).to_have_attribute("aria-pressed", "true")
        assert ask()["ok"]
        expect_report()
        off.click()
        expect(off).to_have_attribute("aria-pressed", "true")
        page.get_by_role("button", name="Done", exact=True).click()
        t("chat-set-btn").click()
        expect(switch).not_to_be_checked()
        assert not errors, errors

        phone = browser.new_page(
            viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
        )
        phone.on("pageerror", lambda e: errors.append(str(e)))
        t = phone.get_by_test_id
        phone.goto(BASE)
        expect(t("pane-canvas")).to_be_visible()
        expect(t("usage-notice")).to_be_visible()
        photograph(phone, "notice-phone.png")
        t("usage-notice").get_by_role("button", name="Got it").tap()
        phone.get_by_role("button", name="Chat", exact=True).tap()
        t("tour-yes").tap()
        for step in range(1, 8):
            expect(phone.locator(".driver-popover-progress-text")).to_have_text(
                f"{step} of 8"
            )
            phone.get_by_role("button", name="Next", exact=True).tap()

        choice = t("tour-choice-usage")
        on = choice.get_by_role("button", name="Share numbers")
        off = choice.get_by_role("button", name="Don't share")
        done = phone.get_by_role("button", name="Done", exact=True)
        expect(off).to_have_attribute("aria-pressed", "true")
        popover = phone.get_by_role("dialog", name="Everything can be changed later")
        expect(popover).to_have_css("opacity", "1")
        expect(popover).to_be_in_viewport(ratio=1, timeout=2000)
        photograph(phone, "tour-phone.png")
        footer = done.bounding_box()
        composer = t("chat-input").bounding_box()
        assert footer and composer and footer["y"] + footer["height"] <= composer["y"], (
            footer, composer
        )
        for button in (on, off, done):
            expect(button).to_be_in_viewport(ratio=1, timeout=2000)
            button.tap(trial=True)

        on.tap()
        expect(on).to_have_attribute("aria-pressed", "true")
        assert call("/api/usage")["enabled"] is True
        off.tap()
        expect(off).to_have_attribute("aria-pressed", "true")
        assert call("/api/usage")["enabled"] is False
        done.tap()
        expect(phone.locator(".driver-popover")).to_have_count(0)
        assert not errors, errors
        browser.close()


def main() -> None:
    if PROOF:
        Path(PROOF).mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix="usage-test-", dir=ROOT) as temporary:
        folder = Path(temporary)
        fake = folder / "fake-ai.sh"
        success = json.dumps(AI_RESULT)
        failure = json.dumps({**AI_RESULT, "is_error": True, "result": "private error"})
        fake.write_text(
            "#!/bin/sh\ncase \"$(cat)\" in\n"
            f"  fail) printf '%s\\n' '{failure}' ;;\n"
            f"  *) printf '%s\\n' '{success}' ;;\nesac\n"
        )
        fake.chmod(0o700)
        server = ThreadingHTTPServer(("127.0.0.1", RECEIVER_PORT), Receiver)
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with helper(folder, ""):
                assert ask()["ok"]
                assert call("/api/usage") == {"enabled": False, "configured": False}
                expect_rejected_setting({"enabled": True}, 415)
                expect_rejected_setting(
                    {"enabled": True}, 401,
                    **{"content-type": "application/json", "x-forwarded-for": "192.0.2.5"},
                )
                expect_rejected_setting(
                    {"enabled": "true"}, 400, **{"content-type": "application/json"},
                )
                assert call("/api/usage")["enabled"] is False
                expect_no_report()
            print("PASS default off, and an empty URL sends nothing")

            with helper(folder, SINK + "/usage"):
                assert ask()["ok"]
                expect_no_report()
                print("PASS nothing is sent to a receiver before a person turns sharing on")
                assert call("/api/usage", {"enabled": True})["enabled"] is True
                expect_no_report()
                with ThreadPoolExecutor(max_workers=1) as pool:
                    HOLD_REPLY.clear()
                    try:
                        answer = pool.submit(ask)
                        expect_report()
                        assert answer.result(timeout=2)["ok"]
                    finally:
                        HOLD_REPLY.set()
                failed = ask("fail")
                assert failed["ok"] is False and failed["error"].startswith("Claude Code could not answer.")
                assert "private error" not in json.dumps(failed)
                expect_report(errors=1)
                notes = [
                    json.loads(line)
                    for line in (folder / "backend.ndjson").read_text().splitlines()
                ]
                assert notes[-1]["ok"] is False and notes[-1]["what"] == "chat"
                assert "error" not in notes[-1] and "private error" not in json.dumps(notes)
                print("PASS only numbers leave the helper, with no wait or backfill")
                exercise_controls()
            print("PASS first-open notice, Settings, tour choices on desktop and phone")

            with helper(folder, SINK + "/usage"):
                assert call("/api/usage") == {"enabled": False, "configured": True}
                assert ask()["ok"]
                expect_no_report()
            print("PASS turning sharing off survives a helper restart")

            with helper(folder, SINK + "/redirect"):
                call("/api/usage", {"enabled": True})
                assert ask()["ok"]
                expect_report(path="/redirect")
                expect_no_report()
            print("PASS the sender does not follow redirects")
        finally:
            server.shutdown()
            server.server_close()
            thread.join()


if __name__ == "__main__":
    main()
    print("5/5 passed")
