# Runs every check and says plainly what failed. Exit code 0 only when everything passed.
#   python3 tests/run_all.py            everything
#   python3 tests/run_all.py quick      skips the slow every-control audit
import subprocess, sys, glob, re, time, os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# Spec Kit has its own test (test_speckit.py, which clears this); every other test is about something else and starts with it switched off
os.environ.setdefault("SEED_SWITCHES","no_kit")
quick="quick" in sys.argv
files=sorted(glob.glob("tests/test_*.py"))+["tests/attack_helper.py","tests/monkey.py"]+([] if quick else ["tests/audit.py"])
bad=[]; total=0
for f in files:
    t=time.time(); r=subprocess.run([sys.executable,f],capture_output=True,text=True,timeout=1500); out=r.stdout+r.stderr
    m=re.search(r"(\d+)/(\d+) (passed|work)",out); fails=[l for l in out.splitlines() if l.startswith("FAIL")]
    okay=bool(m) and m.group(1)==m.group(2) and not fails and "Traceback" not in out
    if "audit.py" in f and "errors 0" not in out: okay=False
    total+=int(m.group(2)) if m else 0
    print(f"{'ok  ' if okay else 'FAIL'} {f:32} {m.group(0) if m else 'did not finish'}  ({int(time.time()-t)}s)", flush=True)
    if not okay: bad.append(f); print("\n".join("     "+l for l in (fails or out.strip().splitlines()[-6:])), flush=True)
print(f"\n{total} checks in {len(files)} files. " + ("Everything passed." if not bad else f"{len(bad)} file(s) failed: {', '.join(bad)}"))
sys.exit(1 if bad else 0)
