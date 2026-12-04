r"""Cache gemini-embedding-001 vectors for duplicate_pairs.csv and duplicate_pairs_v1_original.csv.

Paced safely under Free Tier RPM limits (25 items every 22s), cached to disk by
SHA-256 hash in backend/eval/complaints/.gemini_duplicate_cache.json.

Run from backend/:
  ..\.venv\Scripts\python.exe -u scripts\evaluate_duplicates_gemini.py
  ..\.venv\Scripts\python.exe -u scripts\evaluate_duplicates.py
"""

import hashlib
import json
import sys
import time
from pathlib import Path

from google import genai
from google.genai import errors as genai_errors
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings

BASE_DIR = Path(__file__).resolve().parents[1]
COMP_EVAL_DIR = BASE_DIR / "eval" / "complaints"
CACHE_PATH = COMP_EVAL_DIR / ".gemini_duplicate_cache.json"


def _cache_key(model_name: str, text: str) -> str:
    return hashlib.sha256(f"{model_name}\0{text}".encode("utf-8")).hexdigest()


def main() -> None:
    settings = get_settings()
    api_key = settings.gemini_api_key.strip()
    if not api_key:
        print("GEMINI_API_KEY is unset. Skipping duplicate embedding cache.")
        return

    texts: list[str] = []
    for fname in ("duplicate_pairs.csv", "duplicate_pairs_v1_original.csv"):
        p = COMP_EVAL_DIR / fname
        if p.is_file():
            df = pd.read_csv(p)
            texts.extend(df["text_a"].astype(str).tolist())
            texts.extend(df["text_b"].astype(str).tolist())
    unique_texts = list(dict.fromkeys(texts))

    cache: dict[str, list[float]] = {}
    if CACHE_PATH.is_file():
        try:
            cache = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        except Exception:
            cache = {}

    missing = [t for t in unique_texts if _cache_key("embed", t) not in cache]
    print(f"Duplicate pair embeddings: {len(unique_texts) - len(missing)}/{len(unique_texts)} cached, {len(missing)} remaining.", flush=True)
    if not missing:
        return

    client = genai.Client(api_key=api_key)
    batch_size = 25
    idx = 0
    while idx < len(missing):
        batch = missing[idx : idx + batch_size]
        try:
            resp = client.models.embed_content(
                model=settings.gemini_embedding_model,
                contents=batch,
            )
            for txt, emb in zip(batch, resp.embeddings):
                cache[_cache_key("embed", txt)] = list(emb.values)
            tmp = CACHE_PATH.with_suffix(".tmp")
            tmp.write_text(json.dumps(cache), encoding="utf-8")
            tmp.replace(CACHE_PATH)
            done_n = len(unique_texts) - len(missing) + idx + len(batch)
            print(f"  Embedded {done_n}/{len(unique_texts)}", flush=True)
            idx += batch_size
            if idx < len(missing):
                time.sleep(22.0)
        except genai_errors.APIError as exc:
            tmp = CACHE_PATH.with_suffix(".tmp")
            tmp.write_text(json.dumps(cache), encoding="utf-8")
            tmp.replace(CACHE_PATH)
            if exc.code == 429 and "PerDay" not in str(exc):
                print("  RPM limit hit; waiting 62s...", flush=True)
                time.sleep(62.0)
                continue
            print(f"[STOP] Embedding call failed ({exc.code}: {exc}). Partial cache saved.", flush=True)
            return
        except Exception as exc:
            print(f"[STOP] Embedding error ({type(exc).__name__}: {exc}). Partial cache saved.", flush=True)
            return

    print("Done caching duplicate embeddings. Re-run scripts/evaluate_duplicates.py to include them.", flush=True)


if __name__ == "__main__":
    main()
