"""Capture Tyroflow's two builds at matching desktop, tablet and phone sizes."""

from __future__ import annotations

import argparse
import os
from pathlib import Path
from typing import TYPE_CHECKING

from PIL import Image, ImageChops
if TYPE_CHECKING:
    from playwright.sync_api import Browser

SIZES = {"phone": (390, 844), "tablet": (800, 1024), "desktop": (1440, 900)}


def capture(browser: Browser, url: str, paths: Path, react: bool) -> None:
    for name, (width, height) in SIZES.items():
        context = browser.new_context(
            viewport={"width": width, "height": height},
            color_scheme="dark",
            reduced_motion="reduce",
            device_scale_factor=1,
        )
        try:
            page = context.new_page()
            errors: list[str] = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            response = page.goto(url, wait_until="networkidle")
            assert response and response.ok, (url, response)
            target = '[data-testid="shell-bar"]' if react else "flt-glass-pane"
            page.locator(target).wait_for(state="attached")
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(600)
            page.screenshot(path=paths / f"{name}.png", animations="disabled")
            assert not errors, (name, errors)
        finally:
            context.close()


def compare(root: Path) -> None:
    for name, (width, height) in SIZES.items():
        with (
            Image.open(root / "react" / f"{name}.png") as old_image,
            Image.open(root / "flutter" / f"{name}.png") as new_image,
        ):
            old, new = old_image.convert("RGB"), new_image.convert("RGB")
            assert old.size == new.size == (width, height), (old.size, new.size)
            diff = ImageChops.difference(old, new)
            red, green, blue = diff.split()
            changed = ImageChops.lighter(ImageChops.lighter(red, green), blue)
            count = width * height - changed.histogram()[0]
            sheet = Image.new("RGB", (width * 2, height))
            sheet.paste(old, (0, 0))
            sheet.paste(new, (width, 0))
            sheet.save(root / f"{name}-side-by-side.png")
            diff.save(root / f"{name}-diff.png")
            print(f"{name}: {count}/{width * height} pixels differ")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--react", default="http://127.0.0.1:4480/")
    parser.add_argument("--flutter", default="http://127.0.0.1:4481/")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--baseline-only", action="store_true")
    mode.add_argument("--images-only", action="store_true")
    args = parser.parse_args()
    if args.images_only:
        compare(args.out)
        return
    react, flutter = args.out / "react", args.out / "flutter"
    react.mkdir(parents=True, exist_ok=True)
    flutter.mkdir(parents=True, exist_ok=True)
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        cdp = os.environ.get("TYROFLOW_CHROME_CDP")
        browser = (
            p.chromium.connect_over_cdp(cdp)
            if cdp
            else p.chromium.launch(
                executable_path=os.environ.get("TYROFLOW_CHROME"),
                args=["--disable-background-networking", "--disable-component-update"],
            )
        )
        with browser:
            if args.baseline_only:
                capture(browser, args.react, react, react=True)
            else:
                capture(browser, args.flutter, flutter, react=False)
                compare(args.out)


if __name__ == "__main__":
    main()
