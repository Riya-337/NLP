"""Sequential job runner for long GPU/CPU jobs (one GPU => one job at a time).

  python scripts/jobq.py <name> -- <module> [args] [-- <module> [args] ...]

Each job's stdout/stderr go to reports/logs/<name>-<n>-<module>.log and progress is appended to
reports/logs/queue.jsonl. Jobs whose module exits non-zero are logged and the queue continues.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOGS = ROOT / "reports" / "logs"


def main(argv: list[str]) -> None:
    name, rest = argv[0], argv[1:]
    jobs, cur = [], []
    for tok in rest:
        if tok == "--":
            if cur:
                jobs.append(cur)
            cur = []
        else:
            cur.append(tok)
    if cur:
        jobs.append(cur)
    LOGS.mkdir(parents=True, exist_ok=True)
    env = {**os.environ, "PYTHONIOENCODING": "utf-8", "HF_HUB_DISABLE_SYMLINKS_WARNING": "1", "PYTHONUNBUFFERED": "1"}
    for n, job in enumerate(jobs):
        is_script = job[0].endswith(".py")
        log = LOGS / f"{name}-{n}-{Path(job[0]).stem if is_script else job[0].split('.')[-1]}.log"
        t0 = time.time()
        cmd = [sys.executable, "-u", *job] if is_script else [sys.executable, "-u", "-m", *job]
        # background jobs never compete with the foreground: BELOW_NORMAL priority on Windows
        flags = 0x00004000 if os.name == "nt" else 0
        with open(log, "w", encoding="utf-8") as f:
            p = subprocess.run(cmd, cwd=ROOT, stdout=f, stderr=subprocess.STDOUT, env=env, creationflags=flags)
        rec = {"queue": name, "job": " ".join(job), "rc": p.returncode, "seconds": round(time.time() - t0), "log": str(log.relative_to(ROOT)), "t": time.strftime("%H:%M:%S")}
        with open(LOGS / "queue.jsonl", "a", encoding="utf-8") as f:
            f.write(json.dumps(rec) + "\n")


if __name__ == "__main__":
    main(sys.argv[1:])

