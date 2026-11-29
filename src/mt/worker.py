"""The translation model in its OWN process (started by MTProcess, ended when idle).

Why a process: freeing a model inside a Python/PyTorch process does not give its memory back to the operating system (measured:
962 MB before and after the registry dropped the model). Ending the process does. So the app server never holds the model:
this worker loads it, answers requests, and is terminated after the idle limit, returning every byte.

Protocol: JSON lines. First line out: {"ready": true, "load_s": ...} or {"ready": false, "error": ...}. Then one request per line in
({"op": "tr", "sents": [...], ...} or {"op": "quit"}) and one reply per line out ({"ok": true, "out": [...]} / {"ok": false, "error": ...}).
"""
from __future__ import annotations

import json
import sys
import time


def main() -> None:
    key, code, threads = sys.argv[1], sys.argv[2], int(sys.argv[3])
    real_out = sys.stdout  # stdout carries only protocol lines; anything a library prints goes to stderr
    sys.stdout = sys.stderr
    sys.stdin.reconfigure(encoding="utf-8")
    real_out.reconfigure(encoding="utf-8")

    def send(o: dict) -> None:
        real_out.write(json.dumps(o, ensure_ascii=False) + "\n")
        real_out.flush()

    try:
        from src.mt.engine import MTEngine, by_key
        from src.utils.proc import lower_priority

        lower_priority()
        t0 = time.time()
        eng = MTEngine(by_key(key, code), threads=threads)
        send({"ready": True, "load_s": round(time.time() - t0, 1)})
    except Exception as e:  # noqa: BLE001 - report anything to the parent instead of dying silently
        send({"ready": False, "error": f"{type(e).__name__}: {e}"})
        return
    for line in sys.stdin:
        try:
            m = json.loads(line)
            if m.get("op") == "quit":
                break
            send({"ok": True, "out": eng.translate_sentences(m["sents"], lang=m.get("lang"), beams=m.get("beams", 3), batch=m.get("batch", 6), max_new=m.get("max_new", 256))})
        except Exception as e:  # noqa: BLE001
            send({"ok": False, "error": f"{type(e).__name__}: {e}"})


if __name__ == "__main__":
    main()
