r"""Retrain the complaint classifier from officer corrections and measure honest impact.

Reads human_train + synthetic from backend/eval/complaints/, appends unique
corrections from complaint_corrections (or an optional --corrections-csv),
retrains linearsvc_norm, and compares BEFORE vs AFTER accuracy and macro-F1 on
the UNCHANGED held-out human-written test set (n=53). Does not save unless
--save is passed.

Run from backend/:
  ..\.venv\Scripts\python.exe -u scripts\retrain_from_corrections.py
"""

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from sklearn.metrics import accuracy_score, f1_score

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings
from app.db.base import Base, create_db_engine, create_session_factory, ensure_schema_columns
from app.db.models import ComplaintCorrection
from app.services.text_normalizer import normalize_complaint_text
from scripts.evaluate_classifier import LABELS, MODELS_DIR, _make_pipeline, load_complaint_splits


def retrain_with_corrections(
    corrections_rows: list[dict[str, str]],
    *,
    save: bool = False,
) -> dict[str, Any]:
    h_train, h_test, sdf = load_complaint_splits()
    base_train = pd.concat([h_train, sdf], ignore_index=True)

    # Evaluate BEFORE model on unchanged held-out human test set
    model_path = MODELS_DIR / "complaint_classifier.joblib"
    if model_path.is_file():
        before_pipe = joblib.load(model_path)
    else:
        before_pipe = _make_pipeline("linearsvc", use_normalizer=True)
        before_pipe.fit(base_train["text"].to_numpy(), base_train["department_label"].to_numpy())

    y_test = h_test["department_label"].tolist()
    X_test = h_test["text"].to_numpy()
    before_preds = before_pipe.predict(X_test).tolist()
    before_acc = round(float(accuracy_score(y_test, before_preds)), 4)
    before_f1 = round(float(f1_score(y_test, before_preds, labels=LABELS, average="macro", zero_division=0)), 4)

    # Deduplicate valid corrections & exclude exact held-out test strings to prevent leakage
    test_norm = {normalize_complaint_text(t) for t in h_test["text"].astype(str)}
    seen_corr: set[tuple[str, str]] = set()
    clean_corr: list[dict[str, str]] = []
    for row in corrections_rows:
        txt = str(row.get("text", "")).strip()
        lbl = str(row.get("department_label", "")).strip()
        lang = str(row.get("language", "en")).strip() or "en"
        if not txt or lbl not in LABELS:
            continue
        ntxt = normalize_complaint_text(txt)
        if ntxt in test_norm:
            continue
        key = (ntxt, lbl)
        if key not in seen_corr:
            seen_corr.add(key)
            clean_corr.append({
                "id": f"CORR_{len(clean_corr) + 1}",
                "text": txt,
                "language": lang,
                "department_label": lbl,
                "source": "correction",
                "text_group": f"corr:{len(clean_corr) + 1}",
            })

    if clean_corr:
        corr_df = pd.DataFrame(clean_corr)
        aug_train = pd.concat([base_train, corr_df], ignore_index=True)
    else:
        aug_train = base_train

    after_pipe = _make_pipeline("linearsvc", use_normalizer=True)
    after_pipe.fit(aug_train["text"].to_numpy(), aug_train["department_label"].to_numpy())
    after_preds = after_pipe.predict(X_test).tolist()
    after_acc = round(float(accuracy_score(y_test, after_preds)), 4)
    after_f1 = round(float(f1_score(y_test, after_preds, labels=LABELS, average="macro", zero_division=0)), 4)

    if save and clean_corr:
        MODELS_DIR.mkdir(parents=True, exist_ok=True)
        joblib.dump(after_pipe, model_path)
        meta_path = MODELS_DIR / "complaint_classifier_meta.json"
        meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.is_file() else {}
        meta["model_version"] = f"1.0.{len(clean_corr)}"
        meta["corrections_count"] = len(clean_corr)
        meta["train_rows"] = int(len(aug_train))
        meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    return {
        "corrections_loaded": len(clean_corr),
        "base_train_rows": int(len(base_train)),
        "augmented_train_rows": int(len(aug_train)),
        "held_out_test_rows": int(len(h_test)),
        "before_accuracy": before_acc,
        "before_macro_f1": before_f1,
        "after_accuracy": after_acc,
        "after_macro_f1": after_f1,
        "delta_macro_f1": round(after_f1 - before_f1, 4),
        "saved": bool(save and clean_corr),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--corrections-csv", type=Path, default=None, help="Optional CSV with text,department_label,language")
    parser.add_argument("--save", action="store_true", help="Overwrite saved complaint_classifier.joblib when corrections > 0")
    args = parser.parse_args()

    rows: list[dict[str, str]] = []
    if args.corrections_csv and args.corrections_csv.is_file():
        df = pd.read_csv(args.corrections_csv)
        for r in df.itertuples():
            rows.append({
                "text": str(r.text),
                "department_label": str(r.department_label),
                "language": str(getattr(r, "language", "en")),
            })
    else:
        settings = get_settings()
        eng = create_db_engine(settings.database_url)
        Base.metadata.create_all(bind=eng)
        ensure_schema_columns(eng)
        SessionLocal = create_session_factory(eng)
        with SessionLocal() as db:
            db_rows = db.query(ComplaintCorrection).all()
            for r in db_rows:
                rows.append({
                    "text": r.text_snapshot,
                    "department_label": r.corrected_department_id,
                    "language": r.language,
                })
        eng.dispose()

    res = retrain_with_corrections(rows, save=args.save)
    print(json.dumps(res, indent=2))
    if res["corrections_loaded"] == 0:
        print("No officer corrections found; model metrics unchanged.")


if __name__ == "__main__":
    main()
