"""Exercise checker selection and isolation through the real helper."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
FAKE = '''#!/usr/bin/env python3
import json, os, re, sys, time
from pathlib import Path
if '--version' in sys.argv:
    print('fixture 1')
    sys.exit()
kind = Path(__file__).name
prompt = sys.stdin.read()
args = sys.argv[1:]
joined = ' '.join(args) + "\\n" + prompt
entry = {"ai":kind,"process":os.getpid(),"args":args,"prompt":prompt}
with (Path(__file__).parent / "calls").open("a") as log:
    print(json.dumps(entry), file=log)
if kind == "codex":
    Path(args[args.index("-o") + 1]).write_text("ISSUES\\nnone\\nVERDICT\\naccept\\nLooks complete.")
else:
    lens = re.search(r"Lens: ([^\\n]+)", joined)
    if lens and (Path(__file__).parent / "slow-review").is_file():
        time.sleep(1)
    marker = "TYROFLOW REVIEW 1"
    finding = {"kind":"flag","step":"sample","text":lens[1] + " finding"} if lens else {}
    reply = marker + "\\n" + json.dumps(finding) + "\\nEND TYROFLOW REVIEW"
    if lens and lens[1] == "Skeptic":
        reply = reply.replace("END TYROFLOW REVIEW", '{"kind":"delete","step":"sample","text":"Delete it"}\\nEND TYROFLOW REVIEW')
    if lens and lens[1] == "Completeness":
        reply = reply.replace("END TYROFLOW REVIEW", '{"kind":"add","step":"sample","text":"Builder finding"}\\nEND TYROFLOW REVIEW')
    print(json.dumps({"type":"result","result":reply,"modelUsage":{"fixture": {"outputTokens":3}}}))
'''


@contextmanager
def helper(different, port=None):
    port = port or (4507 if different else 4508)
    with tempfile.TemporaryDirectory(dir=ROOT.parent, prefix="checker-test-") as temp:
        work = Path(temp)
        for name in ("claude", "codex"):
            bin_path = work / name
            bin_path.write_text(FAKE)
            bin_path.chmod(0o755)
        env = dict(os.environ, CLAUDE_BIN=str(work / "claude"),
                   CODEX_BIN=str(work / "codex") if different else "tyroflow-no-codex-fixture",
                   PORT=str(port), HOST="127.0.0.1", CHAT_CWD=temp, TMPDIR=temp,
                   LOG_FILE=str(work / "record.ndjson"), BACKEND_LOG=str(work / "backend.ndjson"),
                   SEED_SWITCHES="no_kit", OUTSIDE_AI="")
        server = subprocess.Popen(["node", "helper/server.mjs"], cwd=ROOT / "app", env=env,
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        base = f"http://127.0.0.1:{port}"
        try:
            deadline = time.monotonic() + 90
            while time.monotonic() < deadline:
                try:
                    urllib.request.urlopen(base + "/api/health", timeout=1).close()
                    break
                except OSError:
                    if server.poll() is not None:
                        raise AssertionError(f"Helper exited with {server.returncode}")
                    time.sleep(0.1)
            else:
                raise AssertionError("Helper did not start")
            yield base, work
        finally:
            server.terminate()
            server.wait(timeout=10)


def review(base, **body):
    data = dict(cards="First step.\n" + "x" * 160000 + "\nLast proof: FINAL-MARKER", kind="final", **body)
    req = urllib.request.Request(base + "/api/review", data=json.dumps(data).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as res:
        return json.load(res)


def calls(work):
    return [json.loads(line) for line in (work / "calls").read_text().splitlines()]


def run():
    with helper(True) as (base, work):
        result = review(base)
        invocations = calls(work)
        assert result["fresh"] and result["by"] == "Codex", result
        assert len(invocations) == 1 and invocations[0]["ai"] == "codex", invocations
        assert invocations[0]["prompt"].count("FINAL-MARKER") == 1
        assert "Lens:" not in invocations[0]["prompt"]
        print("PASS default uses a different AI once and sends the full plan")
    with helper(False) as (base, work):
        pending = review(base, mode="different")
        assert pending["same"] and not (work / "calls").exists(), pending
        result = review(base, mode="same", history=[{"role":"user","content":"WRITING-CHAT-SECRET"}])
        assert result.get('ok'), result
        invocations = calls(work)
        lenses = ["Beginner", "Builder", "Skeptic", "Premortem", "Completeness"]
        assert result["fresh"] and result["same"], result
        assert len(invocations) == 5 and len({x["process"] for x in invocations}) == 5
        for lens, entry in zip(lenses, invocations):
            assert entry["ai"] == "claude"
            assert any("Lens: " + lens in arg for arg in entry["args"])
            assert "--resume" not in entry["args"] and "--no-session-persistence" in entry["args"]
            assert entry["prompt"].count("FINAL-MARKER") == 1
            assert "WRITING-CHAT-SECRET" not in entry["prompt"]
        assert all(lens + " finding" in invocations[-1]["prompt"] for lens in lenses[:-1])
        assert len(result["findings"]) == 5 and all(f["kind"] == "flag" for f in result["findings"]), result
        assert not any("Delete it" in f["text"] for f in result["findings"])
        print("PASS same AI runs five fresh lenses in order and discards removal commands")
    print("2/2 passed")


if __name__ == "__main__":
    run()
