"""Download the public datasets into data/raw (immutable afterwards).

  * Unfair-ToS (LexGLUE config `unfair_tos`) - parquet files from the HF hub
  * CUAD v1 - data.zip from the Atticus GitHub repo (official 408/102 split + unstripped
    contexts, so answer_start offsets are valid against the raw text)

Files are written once, never overwritten, and sha256-recorded in data/raw/MANIFEST.json.
"""
from __future__ import annotations

import hashlib
import json
import sys
import urllib.request
import zipfile

from src.utils.paths import RAW, ensure_dirs

HF = "https://huggingface.co/datasets/coastalcph/lex_glue/resolve/main/unfair_tos/{split}-00000-of-00001.parquet"
CUAD_ZIP = "https://github.com/TheAtticusProject/cuad/raw/main/data.zip"


def _fetch(url: str, dest) -> None:
    if dest.exists():
        print(f"  exists  {dest.name}")
        return
    print(f"  fetch   {url}")
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "contract-risk-research/0.1"})
    with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    tmp.rename(dest)


def _sha(path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    ensure_dirs()
    out = RAW / "unfair_tos"
    out.mkdir(exist_ok=True)
    for split in ("train", "validation", "test"):
        _fetch(HF.format(split=split), out / f"{split}.parquet")
    cuad = RAW / "cuad"
    cuad.mkdir(exist_ok=True)
    z = cuad / "data.zip"
    _fetch(CUAD_ZIP, z)
    if not (cuad / "test.json").exists():
        with zipfile.ZipFile(z) as zf:
            zf.extractall(cuad)
    manifest = {}
    for p in sorted(RAW.rglob("*")):
        if p.is_file() and p.name != "MANIFEST.json":
            manifest[str(p.relative_to(RAW)).replace("\\", "/")] = {"sha256": _sha(p), "bytes": p.stat().st_size}
    (RAW / "MANIFEST.json").write_text(json.dumps(manifest, indent=2))
    print(f"ok - {len(manifest)} files recorded in MANIFEST.json")


if __name__ == "__main__":
    sys.exit(main())
