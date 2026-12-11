"""Make the Flutter launcher icons from the React app icon."""

from pathlib import Path
import re

from PIL import Image

FLUTTER = Path(__file__).resolve().parents[1]
SOURCE = FLUTTER.parent / "app/public/icon-512.png"


def main() -> None:
    with Image.open(SOURCE) as source:
        icon = source.convert("RGBA")
    for directory in ("android/app/src/main/res", "ios/Runner/Assets.xcassets/AppIcon.appiconset", "macos/Runner/Assets.xcassets/AppIcon.appiconset", "web/icons"):
        for path in (FLUTTER / directory).rglob("*.png"):
            if re.search(r"(launcher|icon)", path.name, re.IGNORECASE):
                with Image.open(path) as previous:
                    size = previous.size
                icon.resize(size, Image.Resampling.LANCZOS).save(path)
    icon.resize((32, 32), Image.Resampling.LANCZOS).save(FLUTTER / "web/favicon.png")
    icon.save(
        FLUTTER / "windows/runner/resources/app_icon.ico",
        sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )


if __name__ == "__main__":
    main()
