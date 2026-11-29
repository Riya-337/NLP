"""Download the local open-weights LLM used when no ANTHROPIC_API_KEY is set (~6 GB, bf16).

  python scripts/download_llm.py [repo_id]

Default: Qwen/Qwen2.5-3B-Instruct - the largest chat model that fits next to an encoder on an 8 GB GPU
without quantisation. Licence: Qwen Research License (research use); see the model card before any
commercial use. Override at run time with CRISK_LOCAL_LLM.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import src.utils.paths  # noqa: F401,E402  (sets HF_HOME)
from huggingface_hub import snapshot_download  # noqa: E402

repo = sys.argv[1] if len(sys.argv) > 1 else "Qwen/Qwen2.5-3B-Instruct"
p = snapshot_download(repo, allow_patterns=["*.json", "*.safetensors", "*.txt"])
print("downloaded to", p)
