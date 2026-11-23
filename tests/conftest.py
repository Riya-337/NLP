import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import src.utils.paths  # noqa: E402,F401  (sets HF_HOME so model downloads stay off the OneDrive drive)
