"""Drive the walkthrough on the built app with the camera off."""

import argparse
import json
import re
import subprocess
import sys
from contextlib import nullcontext
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
RECORDER = ROOT / "docs" / "record_walkthrough.py"
SCRIPT = ROOT / "docs" / "walkthrough-script.md"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chrome", action="store_true")
    parser.add_argument(
        "--output", type=Path, help="keep evidence in this fresh directory"
    )
    args = parser.parse_args()
    invalid = subprocess.run(
        [
            sys.executable,
            "-B",
            str(RECORDER),
            "--output",
            "never-created",
            "--port",
            "4317",
        ],
        capture_output=True,
        text=True,
    )
    assert invalid.returncode == 2 and "4400" in invalid.stderr, invalid.stderr
    assert not (ROOT / "never-created").exists()
    print("PASS rejects the live port before starting or writing anything")

    headings = re.findall(
        r"^### (\d\d) .* (\d:\d\d)–(\d:\d\d)$", SCRIPT.read_text(), re.M
    )
    assert headings and headings[0][1] == "0:00"
    assert all(a[2] == b[1] for a, b in zip(headings, headings[1:]))
    minutes, seconds = map(int, headings[-1][2].split(":"))
    assert 180 <= minutes * 60 + seconds <= 240

    with (
        nullcontext(args.output.parent)
        if args.output
        else TemporaryDirectory(prefix="video-test-", dir=ROOT.parent)
    ) as folder:
        output = args.output or Path(folder) / "stills"
        subprocess.run(
            [
                sys.executable,
                "-B",
                str(RECORDER),
                "--output",
                str(output),
                "--port",
                "4408",
                *(["--chrome"] if args.chrome else []),
            ],
            cwd=ROOT,
            check=True,
            timeout=300,
        )
        cues = json.loads((output / "chapters.json").read_text())
        assert [cue["chapter"] for cue in cues] == [h[0] for h in headings]
        assert all(a["seconds"] < b["seconds"] for a, b in zip(cues, cues[1:]))
        assert all(list(output.glob(f"{cue['chapter']}-*.png")) for cue in cues)
        assert not list(output.rglob("*.webm"))
        print("PASS all six chapters leave stills and cue times, with no video")

        export = (output / "plan.md").read_text()
        assert "Saturday bread pickup" in export and "Offer the next day" in export
        assert "Only staff can open the packing list" in export
        assert "one yes" in export.lower()
        sections = dict(
            re.findall(
                r"^### \d+\. ([^\n]+)\n(.*?)(?=^#{2,3} |\Z)", export, re.M | re.S
            )
        )
        stock = sections["Set the stock"]
        assert "Uses: Saturday stock tally." in stock, "Stock step is missing its tally"
        assert "Uses: Saturday stock tally." not in sections["Choose a loaf"], (
            "Tally is on the loaf choice"
        )
        assert "Check what's left. It only moves on" in stock, stock
        assert ".." not in export, "A handoff ends with two periods"
        events = [
            json.loads(line)
            for line in (output / "app-data" / "record.ndjson").read_text().splitlines()
        ]
        steps = {e["step"] for e in events if e["type"] == "planning.step"}
        assert steps == set(range(2, 20)), steps
        papers = {e["name"] for e in events if e["type"] == "paper.set"}
        assert papers == {
            "rules",
            "spec",
            "clarify",
            "design",
            "checklist",
            "tasks",
            "analysis",
        }
        reviews = {
            e["kind"] for e in events if e["type"] == "planning.review" and e["yes"]
        }
        assert {"second", "final"} <= reviews, reviews
        print(
            "PASS real chart export, all planning steps, seven pages, and both review cards"
        )


if __name__ == "__main__":
    main()
    print("3/3 passed")
