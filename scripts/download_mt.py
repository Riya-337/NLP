"""Download the offline translation model(s) used by the app's "Translate" button.

  python scripts/download_mt.py                 # the small Hindi model (marian-hi, ~306 MB, CC-BY-4.0)
  python scripts/download_mt.py nllb            # NLLB-200 600M: better Hindi (~2.5 GB download, CC-BY-NC-4.0), then packs a one-time
                                                # int8 copy (~1.7 GB on disk; peak ~3.5 GB of RAM for a minute while converting) and
                                                # then the 2.3 GB original can be deleted: the app only ever reads the packed copy

Models are saved as plain files in <CRISK_HOME>/mt/<model> (by default D:/contract-risk/mt/...), outside the repository, so nothing
here is ever committed. The language code `hi` also works (picks the best model for Hindi; Hindi is the only language the app offers).
The app works without any of them; the Translate button then says what to run. A model is loaded only when you press Translate, in its
own worker process that ends after the idle limit (see src/mt/engine.py).

LICENCES: the NLLB-200 weights are CC-BY-NC-4.0: research and education only, not for a commercial product. Marian opus-mt is CC-BY-4.0.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from huggingface_hub import snapshot_download  # noqa: E402

from src.mt import engine as E  # noqa: E402

PATTERNS = {
    "marian": ["*.json", "*.bin", "*.spm", "*.txt", "*.model"],
    "nllb": ["pytorch_model.bin", "config.json", "generation_config.json", "sentencepiece.bpe.model", "special_tokens_map.json", "tokenizer.json", "tokenizer_config.json"],
}

args = [a for a in sys.argv[1:] if not a.startswith("--")]
specs = []
for a in args or ["marian-hi"]:
    if a in E.MODELS:
        specs.append(E.MODELS[a])
    elif a in E.LANG_INFO and E.best(a):
        specs.append(E.best(a))
    else:
        sys.exit(f"unknown model or language {a!r}; models: {', '.join(E.MODELS)}; languages: {', '.join(E.LANG_INFO)}")

for s in specs:
    fp32_there = (E.model_dir(s) / "pytorch_model.bin").exists() or E.is_cached(s)
    if fp32_there:
        print(f"{s.name}: already downloaded ({s.repo})")
    else:
        print(f"{s.name}: downloading {s.repo} (~{s.approx_mb} MB, licence {s.licence}) ...")
        p = snapshot_download(s.repo, local_dir=str(E.model_dir(s)), allow_patterns=PATTERNS[s.backend], ignore_patterns=["*.msgpack", "*.h5", "*.ot"])
        print("  ->", p)
    if s.backend == "nllb" and s.mode == "int8":
        out = E.model_dir(s) / "model.int8.pt"
        if out.exists():
            print("  packed int8 copy already present:", out)
            continue
        print("  packing the int8 copy (one time; peak ~3.5 GB of RAM for about a minute - close heavy apps first) ...")
        out = E.pack_int8(s)
        print(f"  -> {out} ({out.stat().st_size / 1e6:.0f} MB)")
