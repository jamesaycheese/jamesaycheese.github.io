"""Test setup: temp data folder, tight limits, and a fake Ollama.

The fake turns text into a simple bag-of-words vector, so retrieval behaves
sensibly without downloading any model.
"""
import os
import re
import sys
import tempfile
from pathlib import Path

os.environ.update(
    DATA_DIR=tempfile.mkdtemp(),
    ALLOWED_ORIGINS="https://site.test",
    ADMIN_TOKEN="secret",
    PER_IP_DAILY_LIMIT="3",
    BURST_PER_MINUTE="10",
    REINDEX_EVERY_HOURS="0",
    MIN_SCORE="0.3",
    SITE_URL="https://site.test/",
)
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

VOCAB = ["kai", "book", "books", "kids", "projects", "kaggle", "llm", "fraud", "sudoku", "contact", "email",
         "chicago", "data", "science", "pizza", "weather", "python"]


def fake_vector(text: str) -> list[float]:
    words = re.findall(r"[a-z]+", text.lower())
    v = [float(words.count(w)) for w in VOCAB]
    return v if any(v) else [0.0] * (len(VOCAB) - 1) + [0.001]
