"""Wait until the helper has saved a chat turn before checking its chart edits."""

import json
import time


def wait_for_ops(page, log_path, count):
    wait_for_events(page, log_path, "chat.ops", count)


def wait_for_events(page, log_path, event_type, count):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        try:
            with open(log_path) as events:
                seen = sum(json.loads(line).get("type") == event_type for line in events if line.endswith("\n"))
        except FileNotFoundError:
            seen = 0
        if seen >= count:
            return
        page.wait_for_timeout(100)
    raise AssertionError(f"Expected {count} {event_type} records, found {seen}")
