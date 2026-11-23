"""Block until no process command line contains ALL given substrings (Windows).

  python scripts/wait_for_proc.py bert_utos --sweep
"""
import subprocess
import sys
import time

needles = sys.argv[1:]
ps = "Get-CimInstance Win32_Process | Where-Object { " + " -and ".join(f"$_.CommandLine -like '*{n}*'" for n in needles) + " -and $_.CommandLine -notlike '*wait_for_proc*' } | Measure-Object | Select-Object -ExpandProperty Count"
while True:
    out = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True).stdout.strip()
    if out in ("0", ""):
        break
    time.sleep(20)
print("no matching process remains:", needles)
