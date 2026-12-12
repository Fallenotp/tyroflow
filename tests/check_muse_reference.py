"""Compare every pose with the supplied muses4 sample source."""
import importlib
import json
import math
from pathlib import Path
import subprocess
import sys

SCRIPT = r"""
const {stripTypeScriptTypes} = require('node:module');
const fs = require('node:fs');
const source = stripTypeScriptTypes(fs.readFileSync(process.argv[1], 'utf8'))
  .replace(/^import .*$/gm, '').replace(/^export /gm, '');
const run = new Function(source + `
  return [[260,hideSample],[85,slackSample],[184,walkSample]].map(([n,get]) =>
    Array.from({length:n},(_,i)=>get(i)));
`);
console.log(JSON.stringify(run()));
"""

FIELDS = ("frame", "beat", "face", "end", "exit", "x", "y", "scale", "rotation",
          "tilt", "wrist", "open", "shade", "weight", "parts", "order", "bend",
          "fold", "ground", "pins", "air", "line")
DEFAULTS = {"air": False, "ground": None, "line": []}


def same(expected, actual):
    if isinstance(expected, (list, tuple)):
        return len(expected) == len(actual) and all(same(a, b) for a, b in zip(expected, actual))
    if isinstance(expected, dict):
        return expected.keys() == actual.keys() and all(same(expected[k], actual[k]) for k in expected)
    if isinstance(expected, (float, int)) and isinstance(actual, (float, int)):
        return math.isclose(expected, actual, abs_tol=1e-9, rel_tol=1e-9)
    return expected == actual


def main(reference, source):
    sys.path.insert(0, str(Path(reference).resolve()))
    samples = importlib.import_module("samples")
    actual = json.loads(subprocess.check_output(["node", "-e", SCRIPT, source], text=True))
    mismatches = []
    count = 0
    for name, poses in zip(samples.CLIPS, actual, strict=True):
        for ref, got in zip(samples.scene(name), poses, strict=True):
            expected = vars(ref).copy()
            expected["pins"] = {str(k): v for k, v in ref.pins.items()}
            for field in FIELDS:
                default = DEFAULTS.get(field)
                if not same(expected.get(field, default), got.get(field, default)):
                    mismatches.append(f"{name} frame {ref.frame} {field}")
            count += 1
    if mismatches:
        raise SystemExit("\n".join([*mismatches[:10], f"{len(mismatches)} reference field differences"]))
    assert count == 529, count
    print(f"PASS {count} JavaScript poses match the approved 24 fps reference")


if __name__ == "__main__":
    main(*sys.argv[1:])
