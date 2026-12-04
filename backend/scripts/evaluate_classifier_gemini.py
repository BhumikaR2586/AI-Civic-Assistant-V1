r"""Cache and evaluate Gemini zero-shot analyzer & gemini-embedding-001 + LogReg.

Separated from scripts/evaluate_classifier.py so offline results can be produced
with zero API calls. Paces requests under Free Tier rate limits (batch size 25,
~22s pause per embedding batch; 1.5s pause per generate call), caches every
response/embedding by SHA-256 hash to disk, and stops cleanly if daily quota
runs out without filling in missing numbers.

Run from backend/:
  ..\.venv\Scripts\python.exe -u scripts\evaluate_classifier_gemini.py
  ..\.venv\Scripts\python.exe -u scripts\evaluate_classifier.py
"""

import asyncio
import hashlib
import json
import sys
import time
from pathlib import Path
from typing import Any

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings
from app.domain.topics import load_topics
from scripts.evaluate_classifier import COMP_EVAL_DIR, load_complaint_splits

CACHE_PATH = COMP_EVAL_DIR / ".gemini_classifier_cache.json"


def _cache_key(model_name: str, text: str) -> str:
    return hashlib.sha256(f"{model_name}\0{text}".encode("utf-8")).hexdigest()


def _load_cache() -> dict[str, Any]:
    if CACHE_PATH.is_file():
        try:
            data = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                data.setdefault("analyze", {})
                data.setdefault("embeddings", {})
                return data
        except Exception:
            pass
    return {"analyze": {}, "embeddings": {}}


def _save_cache(cache: dict[str, Any]) -> None:
    tmp = CACHE_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(cache), encoding="utf-8")
    tmp.replace(CACHE_PATH)


def _is_daily_quota(exc: Exception) -> bool:
    msg = str(exc)
    return "PerDay" in msg or "per day" in msg.lower()


async def main() -> None:
    settings = get_settings()
    api_key = settings.gemini_api_key.strip()
    if not api_key:
        print("GEMINI_API_KEY is unset. Skipping Gemini analyzer & embedding evaluation.")
        return

    h_train, h_test, sdf = load_complaint_splits()
    all_texts = list(dict.fromkeys(
        h_train["text"].astype(str).tolist()
        + sdf["text"].astype(str).tolist()
        + h_test["text"].astype(str).tolist()
    ))
    test_texts = h_test["text"].astype(str).tolist()

    cache = _load_cache()
    client = genai.Client(api_key=api_key)

    # 1. Batch-cache gemini-embedding-001 paced safely under 100 items/min Free Tier RPM
    emb_cache: dict[str, list[float]] = cache["embeddings"]
    missing_emb = [t for t in all_texts if _cache_key("embed", t) not in emb_cache]
    print(f"Embeddings: {len(all_texts) - len(missing_emb)}/{len(all_texts)} cached, {len(missing_emb)} remaining.", flush=True)
    batch_size = 25
    start = 0
    while start < len(missing_emb):
        batch = missing_emb[start : start + batch_size]
        try:
            resp = client.models.embed_content(
                model=settings.gemini_embedding_model,
                contents=batch,
            )
            for txt, emb in zip(batch, resp.embeddings):
                emb_cache[_cache_key("embed", txt)] = list(emb.values)
            _save_cache(cache)
            done_n = len(all_texts) - len(missing_emb) + start + len(batch)
            print(f"  Embedded {done_n}/{len(all_texts)}", flush=True)
            start += batch_size
            if start < len(missing_emb):
                time.sleep(22.0)
        except genai_errors.APIError as exc:
            _save_cache(cache)
            if exc.code == 429 and not _is_daily_quota(exc):
                print("  RPM limit hit on embed_content; waiting 62s before continuing...", flush=True)
                time.sleep(62.0)
                continue
            print(f"[STOP] Embedding call failed ({exc.code}: {exc}). Partial cache saved.", flush=True)
            return
        except Exception as exc:
            _save_cache(cache)
            print(f"[STOP] Embedding error ({type(exc).__name__}: {exc}). Partial cache saved.", flush=True)
            return

    # 2. Direct zero-shot Gemini calls matching GeminiComplaintAnalyzer prompt (no silent fallback)
    topics = load_topics(settings.topics_file)
    complaint_topics = [tp for tp in topics.all() if tp.complaint_enabled]
    valid_ids = {tp.id for tp in complaint_topics}
    topic_list = "\n".join(f"- {tp.id}: {tp.name} ({tp.description})" for tp in complaint_topics)

    analyze_cache: dict[str, dict[str, Any]] = cache["analyze"]
    missing_ana = [t for t in test_texts if _cache_key("gemini_analyze", t) not in analyze_cache]
    print(f"Gemini analyzer on test set: {len(test_texts) - len(missing_ana)}/{len(test_texts)} cached, {len(missing_ana)} remaining.", flush=True)

    models_to_try = [settings.gemini_model, *settings.gemini_fallback_model_list]
    for idx, txt in enumerate(missing_ana, start=1):
        prompt = (
            "You classify citizen civic complaints for Mumbai (BMC).\n"
            "Available complaint categories:\n"
            f"{topic_list}\n\n"
            "Given the citizen's description, return ONLY JSON with:\n"
            '- "category_id": one of the category IDs above, or null if not a civic complaint\n'
            '- "confidence": float 0.0 to 1.0\n\n'
            f"Description: {txt}"
        )
        ok = False
        last_exc: Exception | None = None
        for m in models_to_try:
            try:
                r = client.models.generate_content(
                    model=m,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        temperature=0.1,
                    ),
                )
                data = json.loads(r.text or "{}")
                cat_id = data.get("category_id")
                cat_id = cat_id if isinstance(cat_id, str) and cat_id in valid_ids else None
                try:
                    conf = max(0.0, min(1.0, float(data.get("confidence", 0.85 if cat_id else 0.0))))
                except (TypeError, ValueError):
                    conf = 0.85 if cat_id else 0.0
                analyze_cache[_cache_key("gemini_analyze", txt)] = {
                    "category_id": cat_id,
                    "confidence": conf,
                    "model": m,
                }
                ok = True
                break
            except genai_errors.APIError as exc:
                last_exc = exc
                if exc.code == 429 and not _is_daily_quota(exc):
                    time.sleep(15.0)
                    continue
                if exc.code in (404, 500, 502, 503, 504):
                    continue
                break
            except Exception as exc:
                last_exc = exc
                break

        if not ok:
            _save_cache(cache)
            print(f"[STOP] Gemini analyzer failed at {idx}/{len(missing_ana)}: {last_exc}. Partial cache saved.", flush=True)
            return

        if idx % 10 == 0 or idx == len(missing_ana):
            _save_cache(cache)
            print(f"  Analyzed {idx}/{len(missing_ana)}", flush=True)
        time.sleep(2.2)

    _save_cache(cache)
    print("Done caching Gemini embeddings & analyzer results. Re-run scripts/evaluate_classifier.py to include them.", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
