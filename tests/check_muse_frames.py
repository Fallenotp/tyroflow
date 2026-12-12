"""Check and optionally capture the real Muse Canvas player. No helper or network."""
import argparse
import base64
import io
import json
import os
from pathlib import Path
import subprocess

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HERE = Path(__file__).resolve().parent

STYLE = """<style>
* {box-sizing:border-box} body {margin:0} main {position:relative}
section {position:relative;width:320px;height:356px;color:#dce0e8;--accent:#55d2ba;
font:14px/16px Arial}
.bubble,.waiting {position:absolute;left:18px;white-space:nowrap}
.waiting {top:309px;left:55px;width:214px}
.wait-word {display:inline-block;width:214px;height:16px}
canvas {position:absolute;pointer-events:none}
</style>"""

BUNDLE = r"""
const fs = require('node:fs');
const {stripTypeScriptTypes} = require('node:module');
function patch(source, old, replacement) {
  if (source.split(old).length !== 2) throw new Error('Frame probe lost its target: ' + old);
  return source.replace(old, replacement);
}
const revision = process.argv[1];
const readSource = name => {
  const file = 'app/src/' + name + '.ts';
  if (!revision) return fs.existsSync(file) ? fs.readFileSync(file,'utf8') : '';
  try {
    return require('node:child_process').execFileSync('git',['show',revision+':'+file],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  } catch (error) { if (name === 'muse-samples' || name === 'rappel') return ''; throw error; }
};
const names = ['muses', 'muse-rig', 'muse-samples', 'stick-layout', 'stick-acts', 'word-acts', 'rappel', 'stick'];
const loaders = names.map(name => {
  let source = readSource(name);
  if (!source && (name === 'muse-samples' || name === 'rappel')) return '';
  if (name === 'stick') {
    const line = source.match(/const \{x, y\} = drawMuse\(c, p, front, [^;]+;/)[0];
    source = source.replace(/function drawFig\([^\n]+\) \{/, match => match +
      '\nif (tracking === c) { actorSlot = frameActors.length; frameActors.push(null); }');
    source = patch(source, line, 'window.probe.fig = f; paintingActor = true;\n' + line + '\npaintingActor = false; window.probe.fig = null;');
  }
  if (name === 'muse-samples') {
    const line = 'if (!p.order.length) return;';
    source = patch(source,line,'window.probe.sample(c,p,muse,yaw,paintSample);\n' + line);
    source = source.replace('  const ink = museColor(muse), width', '  const prior = paintingActor; paintingActor = true;\n  const ink = museColor(muse), width');
    source = source.slice(0,source.lastIndexOf('  c.restore();')) + source.slice(source.lastIndexOf('  c.restore();')).replace('  c.restore();','  c.restore(); paintingActor = prior;');
  }
  if (name === 'muse-rig') {
    source = source.replace(/function drawMuseHand\([^\n]+\) \{/, match => match +
      '\nif (tracking === c && !paintingActor) looseHands.push(c.getTransform().transformPoint(end));');
    const line = source.match(/const \{hip, back, shoulders, neck, crown, toes, arms, legs[^}]*\} = (?:geometry|rig\(p, front\));/)[0];
    source = patch(source, line, line + '\nwindow.probe.inspect(c, p, front, muse, {hip,back,shoulders,neck,crown,arms,legs,gait:typeof gait === "undefined" ? undefined : gait}, drawMuse);');
  }
  const js = stripTypeScriptTypes(source)
    .replace(/^import\s+\{([^}]+)\}\s+from '(\.\/[^']+)';/gm, "const {$1} = require('$2');")
    .replace(/^export (?:function|const) (\w+)/gm, (line, name) => line.slice(7))
    .replace(/^export \{[^}]+\};/gm, '');
  const exports = Array.from(source.matchAll(/^export (?:function|const) (\w+)/gm), m => m[1]);
  if (name === 'stick') exports.push('ROUTINES', 'allActs');
  return JSON.stringify(name) + ': (module, exports, require) => {\n' + js + '\nObject.assign(exports, {' + exports.join(',') + '});\n}';
});
console.log('const modules = {}, loaders = {' + loaders.filter(Boolean).join(',') + '};');
console.log(`function load(id) {
  if (modules[id]) return modules[id];
  const m = {exports:{}};
  loaders[id](m, m.exports, key => load(key.slice(2)));
  return modules[id] = m.exports;
}
load('stick');`);
"""

HOLDS = {"plane", "shooter", "dynamite", "slackline", "skateboard", "ballet", "twist"}
RENAME = {"peek": "hide-and-seek", "slackline-approved": "slackline"}


def write_clip(out, name, frames, rate):
    images = [Image.open(io.BytesIO(base64.b64decode(frame))).convert("RGB") for frame in frames]
    stem = RENAME.get(name, name)
    images[0].save(out / f"{stem}.gif", save_all=True, append_images=images[1:],
                   duration=[10 * (round((i + 1) * 100 / rate) - round(i * 100 / rate))
                             for i in range(len(images))], loop=0, disposal=1)
    sheet = Image.new("RGB", (4 * 960, 2 * 3 * images[0].height))
    samples = {
        "rappel": [9,19,28,45,63,73,82,105],
        "slide-roll-return": [13,34,41,60,74,89,100,124],
        "feet-first-roll-under": [11,33,40,61,74,101,113,120],
        "upside-down-salute": [13,32,45,66,77,113,142,163],
        "peek": [15,39,83,101,112,155,183,230],
        "slackline-approved": [2,12,19,28,40,51,62,73],
        "walk": [14,34,62,83,93,112,139,165],
    }.get(name)
    keys = [min(len(images)-1,n) for n in samples] if samples else [
        round((len(images)-1)*(i+.55)/8) for i in range(8)
    ]
    for i, key in enumerate(keys):
        frame = images[key]
        sheet.paste(frame.resize((960, frame.height * 3), Image.Resampling.NEAREST),
                    (i % 4 * 960, i // 4 * frame.height * 3))
    sheet.save(out / f"{stem}.png")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--results", type=Path, required=True)
    parser.add_argument("--render", type=Path)
    parser.add_argument("--only", nargs="+")
    parser.add_argument("--baseline", action="store_true", help="Record failures and continue")
    parser.add_argument("--revision", help="Replay a Git revision with the same fixture")
    args = parser.parse_args()
    bundle = subprocess.check_output(["node", "-e", BUNDLE, args.revision or ""], cwd=ROOT, text=True)
    args.results.parent.mkdir(parents=True, exist_ok=True)
    if args.render:
        args.render.mkdir(parents=True, exist_ok=True)
    results = {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.environ.get("MUSE_CHROMIUM") or None,
                                     args=["--disable-background-networking"])
        page = browser.new_page(viewport={"width": 320, "height": 356}, device_scale_factor=1)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_content(STYLE)
        page.add_script_tag(content=bundle)
        page.add_script_tag(path=HERE / "muse-frame-page.js")
        page.add_script_tag(path=HERE / "muse-geometry.js")
        groups = page.evaluate("""() => {
          const {ROUTINES, allActs} = modules.stick;
          const {durations,previewVariants} = modules['stick-acts'];
          return [...Object.keys(ROUTINES).map(name=>name === 'rappel' && modules.rappel ?
              [name,27,6.5,[]] : [name,3,12,[]]),
            ...Object.entries(allActs).map(([name,a])=>[name,a.variants,durations[name]??6,previewVariants[name]??[]])];
        }""")
        assert len(groups) == 42, groups
        if not args.revision and not args.baseline and (not args.only or 'rappel' in args.only):
            for proof in page.evaluate("() => runRappelChecks()"):
                print(proof, flush=True)
        if not args.baseline:
            groups.extend([['walk',1,184/24,[0]], ['slackline-approved',1,85/24,[0]]])
        for name, count, seconds, previews in groups:
            if args.only and name not in args.only:
                continue
            variants = results[name] = []
            representative = next((i for i in range(count) if i not in previews), 0)
            for i in range(count):
                capture = i in (0, 13, 26) if name == 'rappel' and count == 27 else i == representative
                result = page.evaluate("(args) => runMuse(...args)",
                                       [name, i, seconds, bool(args.render and capture and name != 'slackline')])
                if result.get("frames") and args.render and (name != "rappel" or not result.get("issues")):
                    stem = ({0: "slide-roll-return", 13: "feet-first-roll-under", 26: "upside-down-salute"}[i]
                             if name == "rappel" and count == 27 else name)
                    write_clip(args.render, stem, result["frames"], result["captureRate"])
                result.pop("frames", None)
                result["preview"] = name in HOLDS or i in previews
                variants.append(result)
            issues = sorted({k for v in variants for k in (v.get("issues") or (["fixture"] if "setup" in v else []))})
            print(f"{name}: {'FAIL ' + ', '.join(issues) if issues else 'PASS'} ({count} variants)", flush=True)
        args.results.write_text(json.dumps(results, indent=2) + "\n")
        if not args.baseline and not args.only:
            for proof in page.evaluate("() => [...runMuseLifecycle(), ...runSampleControls(), ...runGeometryControls(), ...runPeekInterruptions()]"):
                print(proof, flush=True)
        if not args.baseline and (not args.only or 'barrels' in args.only):
            alternate = page.evaluate("() => [0, 1, 2].map(i => runMuse('barrels',i,12,false,.95))")
            for variant, replay in zip(results['barrels'],alternate,strict=True):
                variant["alternate"] = replay
            if all(not v["issues"] for v in alternate):
                print("PASS all three barrel speeds with the alternate dodge order",flush=True)
            else:
                print("FAIL alternate barrel dodge order",flush=True)
        assert not errors, errors
        args.results.write_text(json.dumps(results, indent=2) + "\n")
    passed = sum(all(not v.get("issues") and "setup" not in v for v in variants) for variants in results.values())
    frames = sum(v.get("frameCount", 0) for variants in results.values() for v in variants)
    variants = sum(map(len, results.values()))
    failed = sum(bool(v.get("issues") or "setup" in v or v.get("alternate", {}).get("issues"))
                 and not v["preview"] for vs in results.values() for v in vs)
    if "rappel" in results and len(results["rappel"]) == 27 and all(
        not v.get("issues") and v.get("actorFrames", 0) >= 100 for v in results["rappel"]
    ):
        rappel_frames = sum(v["frameCount"] for v in results["rappel"])
        print(f"PASS 27 Rappel combinations across {rappel_frames:,} frames")
    elif "rappel" in results and len(results["rappel"]) == 27:
        failed = max(1, failed)
    print(f"{passed}/{len(results)} routines clean across all variants | {variants} variants | {frames} frames | {failed} playable variants failing")
    return 0 if args.baseline else bool(failed)


if __name__ == "__main__":
    raise SystemExit(main())
