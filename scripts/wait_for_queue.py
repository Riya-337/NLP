"""Block until a named queue has logged N finished jobs (so a second queue can follow the first on the GPU).

  python scripts/wait_for_queue.py bert 2
"""
import json
import sys
import time
from pathlib import Path

log = Path(__file__).resolve().parents[1] / "reports" / "logs" / "queue.jsonl"
name, n = sys.argv[1], int(sys.argv[2])
while True:
    done = 0
    if log.exists():
        done = sum(1 for l in log.read_text(encoding="utf-8").splitlines() if l.strip() and json.loads(l)["queue"] == name)
    if done >= n:
        break
    time.sleep(20)
print(f"queue {name}: {done} jobs finished")
