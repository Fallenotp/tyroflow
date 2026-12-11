"""Run the figure and service policy checks without starting a server."""
import subprocess
from pathlib import Path

tests = Path(__file__).resolve().parent
checks = ("test_muse_rig", "test_stick_layout", "test_service_config")
passed = 0
for check in checks:
    result = subprocess.run(["node", str(tests / f"{check}.mjs")], check=False)
    if result.returncode:
        print(f"FAIL {check}")
    else:
        passed += 1
print(f"{passed}/{len(checks)} passed")
raise SystemExit(0 if passed == len(checks) else 1)
