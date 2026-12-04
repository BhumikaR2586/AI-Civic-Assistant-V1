r"""Evaluate duplicate complaint detection methods on backend/eval/complaints/duplicate_pairs.csv.

Compares via 5-fold stratified cross-validation:
  (a) Distance + topic rule baseline (same topic within 250m) & distance-only logistic curve
  (b) Text similarity only (TF-IDF cosine + optional cached gemini-embedding-001 cosine)
  (c) Combined ML models on [distance_m, tfidf_cosine, topic_match]:
      - LogisticRegression (with StandardScaler -> interpretable learned weights)
      - RandomForestClassifier (non-linear tree comparison)

Selects the threshold from the Precision-Recall curve, saves charts and CSV/Markdown
summary, and persists duplicate_detector.joblib under backend/app/models/.

Run from backend/:
  ..\.venv\Scripts\python.exe -u scripts\evaluate_duplicates.py
"""

import hashlib
import json
import math
import sys
from pathlib import Path
from typing import Any

import joblib
import matplotlib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
)
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.preprocessing import StandardScaler

matplotlib.use("Agg")
import matplotlib.pyplot as plt

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.domain.geo import haversine_meters
from app.services.complaint_classifier import TrainedComplaintClassifier
from app.services.duplicate_detector import build_pair_features
from app.services.text_normalizer import normalize_complaint_text

BASE_DIR = Path(__file__).resolve().parents[1]
COMP_EVAL_DIR = BASE_DIR / "eval" / "complaints"
EVAL_DIR = BASE_DIR / "eval"
CHARTS_DIR = EVAL_DIR / "charts"
MODELS_DIR = BASE_DIR / "app" / "models"


def _build_pair_vectorizer() -> FeatureUnion:
    return FeatureUnion(
        [
            (
                "word",
                TfidfVectorizer(
                    preprocessor=normalize_complaint_text,
                    ngram_range=(1, 2),
                    min_df=1,
                    sublinear_tf=True,
                    token_pattern=r"[^\s!\"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~।॥]{2,}",
                ),
            ),
            (
                "char",
                TfidfVectorizer(
                    preprocessor=normalize_complaint_text,
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    min_df=2,
                    sublinear_tf=True,
                ),
            ),
        ]
    )


def _best_f1_threshold(y_true: np.ndarray, y_scores: np.ndarray) -> tuple[float, float, float, float]:
    prec, rec, thresholds = precision_recall_curve(y_true, y_scores)
    best_th, best_f1, best_p, best_r = 0.5, -1.0, 0.0, 0.0
    for i, th in enumerate(thresholds):
        p_i, r_i = float(prec[i]), float(rec[i])
        f1_i = (2 * p_i * r_i / (p_i + r_i)) if (p_i + r_i) > 0 else 0.0
        if f1_i > best_f1 or (abs(f1_i - best_f1) < 1e-9 and p_i > best_p):
            best_th, best_f1, best_p, best_r = float(th), f1_i, p_i, r_i
    return best_th, best_f1, best_p, best_r


def _cache_key(model_name: str, text: str) -> str:
    return hashlib.sha256(f"{model_name}\0{text}".encode("utf-8")).hexdigest()


def main() -> None:
    ddf = pd.read_csv(COMP_EVAL_DIR / "duplicate_pairs.csv")
    y = ddf["is_duplicate"].to_numpy(dtype=int)

    # Fit TF-IDF on existing complaint training corpus (human_train + synthetic) so pair scoring has zero leakage
    hdf = pd.read_csv(COMP_EVAL_DIR / "human_written.csv")
    sdf = pd.read_csv(COMP_EVAL_DIR / "synthetic.csv")
    corpus_texts = hdf["text"].astype(str).tolist() + sdf["text"].astype(str).tolist()
    vectorizer = _build_pair_vectorizer()
    vectorizer.fit(corpus_texts)

    # Use trained complaint classifier to compute topic_match without leaking labels
    clf_path = MODELS_DIR / "complaint_classifier.joblib"
    topic_clf = TrainedComplaintClassifier(clf_path)

    distances: list[float] = []
    tfidf_cosines: list[float] = []
    topic_matches: list[float] = []

    for row in ddf.itertuples():
        dist = haversine_meters(float(row.lat_a), float(row.lng_a), float(row.lat_b), float(row.lng_b))
        va = vectorizer.transform([str(row.text_a)])
        vb = vectorizer.transform([str(row.text_b)])
        cos = float(cosine_similarity(va, vb)[0, 0]) if (va.nnz > 0 and vb.nnz > 0) else 0.0
        pa = topic_clf.predict(str(row.text_a)) if topic_clf.is_available else None
        pb = topic_clf.predict(str(row.text_b)) if topic_clf.is_available else None
        tmatch = 1.0 if (pa and pb and pa.category_id == pb.category_id) else 0.0
        distances.append(dist)
        tfidf_cosines.append(cos)
        topic_matches.append(tmatch)

    X_raw = np.column_stack([distances, tfidf_cosines, topic_matches])
    X_log = np.array(
        [build_pair_features(d, c, t, use_log_distance=True) for d, c, t in zip(distances, tfidf_cosines, topic_matches)],
        dtype=np.float64,
    )
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

    results: list[dict[str, Any]] = []
    pr_curves: dict[str, tuple[np.ndarray, np.ndarray, float]] = {}

    # (a1) Current heuristic baseline: same topic within 250m
    rule_preds = ((X_raw[:, 0] <= 250.0) & (X_raw[:, 2] == 1.0)).astype(int)
    results.append({
        "method": "rule_same_topic_250m",
        "precision": round(float(precision_score(y, rule_preds, zero_division=0)), 4),
        "recall": round(float(recall_score(y, rule_preds, zero_division=0)), 4),
        "f1": round(float(f1_score(y, rule_preds, zero_division=0)), 4),
        "pr_auc": None,
        "threshold": "dist<=250 & topic_match",
    })

    # Helper for OOF CV of probability models
    def eval_oof(name: str, X_mat: np.ndarray, feature_indices: list[int], estimator_fn) -> tuple[np.ndarray, float, float]:
        oof_probs = np.zeros(len(y), dtype=np.float64)
        for tr_i, va_i in skf.split(X_mat, y):
            est = estimator_fn()
            est.fit(X_mat[tr_i][:, feature_indices], y[tr_i])
            oof_probs[va_i] = est.predict_proba(X_mat[va_i][:, feature_indices])[:, 1]
        ap = float(average_precision_score(y, oof_probs))
        th, f1_b, p_b, r_b = _best_f1_threshold(y, oof_probs)
        prec_c, rec_c, _ = precision_recall_curve(y, oof_probs)
        pr_curves[name] = (rec_c, prec_c, ap)
        results.append({
            "method": name,
            "precision": round(p_b, 4),
            "recall": round(r_b, 4),
            "f1": round(f1_b, 4),
            "pr_auc": round(ap, 4),
            "threshold": round(th, 4),
        })
        return oof_probs, th, ap

    # (a2) Distance-only ML (log1p distance)
    eval_oof("distance_only_logreg", X_log, [0], lambda: Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(random_state=42))]))

    # (b1) Text TF-IDF cosine only
    eval_oof("tfidf_cosine_only", X_log, [1], lambda: Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(random_state=42))]))

    # (b2) Embedding cosine only if cached in .gemini_duplicate_cache.json
    dup_cache_path = COMP_EVAL_DIR / ".gemini_duplicate_cache.json"
    if dup_cache_path.is_file():
        emb_map = json.loads(dup_cache_path.read_text(encoding="utf-8"))
        emb_cos: list[float] = []
        complete = True
        for row in ddf.itertuples():
            va = emb_map.get(_cache_key("embed", str(row.text_a)))
            vb = emb_map.get(_cache_key("embed", str(row.text_b)))
            if va is None or vb is None:
                complete = False
                break
            emb_cos.append(float(cosine_similarity([va], [vb])[0, 0]))
        if complete:
            X_emb = np.array(emb_cos, dtype=np.float64).reshape(-1, 1)
            oof_emb = np.zeros(len(y), dtype=np.float64)
            for tr_i, va_i in skf.split(X_emb, y):
                pipe = Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(random_state=42))])
                pipe.fit(X_emb[tr_i], y[tr_i])
                oof_emb[va_i] = pipe.predict_proba(X_emb[va_i])[:, 1]
            ap_e = float(average_precision_score(y, oof_emb))
            th_e, f1_e, p_e, r_e = _best_f1_threshold(y, oof_emb)
            prec_e, rec_e, _ = precision_recall_curve(y, oof_emb)
            pr_curves["embedding_cosine_only"] = (rec_e, prec_e, ap_e)
            results.append({
                "method": "embedding_cosine_only",
                "precision": round(p_e, 4),
                "recall": round(r_e, 4),
                "f1": round(f1_e, 4),
                "pr_auc": round(ap_e, 4),
                "threshold": round(th_e, 4),
            })

    # (c1) Combined LogisticRegression on [log1p(distance_m), tfidf_cosine, topic_match]
    _, comb_th_lr, comb_ap_lr = eval_oof(
        "combined_logreg",
        X_log,
        [0, 1, 2],
        lambda: Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(C=1.0, random_state=42))]),
    )

    # (c2) Combined RandomForestClassifier for non-linear comparison
    _, comb_th_rf, comb_ap_rf = eval_oof(
        "combined_rf",
        X_raw,
        [0, 1, 2],
        lambda: RandomForestClassifier(n_estimators=200, max_depth=4, random_state=42),
    )

    # Fit LogisticRegression to inspect learned feature weights cleanly
    comb_pipe = Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(C=1.0, random_state=42))])
    comb_pipe.fit(X_log, y)
    scaler: StandardScaler = comb_pipe.named_steps["scaler"]
    lr: LogisticRegression = comb_pipe.named_steps["clf"]
    feature_names = ["log1p_distance_m", "tfidf_cosine", "topic_match"]
    std_weights = {fn: round(float(w), 4) for fn, w in zip(feature_names, lr.coef_[0])}
    raw_weights = {
        fn: round(float(w / sc), 6)
        for fn, w, sc in zip(feature_names, lr.coef_[0], scaler.scale_)
    }
    intercept = round(float(lr.intercept_[0]), 4)

    # Choose best combined model by 5-fold CV PR-AUC
    if comb_ap_rf > comb_ap_lr:
        rf_full = RandomForestClassifier(n_estimators=200, max_depth=4, random_state=42).fit(X_raw, y)
        saved_clf = rf_full
        saved_method = "combined_rf"
        saved_thresh = round(comb_th_rf, 4)
        use_log_dist = False
        rf_importances = {
            fn: round(float(imp), 4)
            for fn, imp in zip(["distance_m", "tfidf_cosine", "topic_match"], rf_full.feature_importances_)
        }
    else:
        saved_clf = comb_pipe
        saved_method = "combined_logreg"
        saved_thresh = round(comb_th_lr, 4)
        use_log_dist = True
        rf_importances = None

    # Save duplicate_detector.joblib
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    bundle = {"vectorizer": vectorizer, "classifier": saved_clf, "use_log_distance": use_log_dist}
    joblib.dump(bundle, MODELS_DIR / "duplicate_detector.joblib")
    meta = {
        "model_version": "1.0.0",
        "method": saved_method,
        "use_log_distance": use_log_dist,
        "features": feature_names if use_log_dist else ["distance_m", "tfidf_cosine", "topic_match"],
        "decision_threshold": saved_thresh,
        "logreg_standardized_weights": std_weights,
        "logreg_raw_scale_weights": raw_weights,
        "logreg_standardized_intercept": intercept,
        "rf_feature_importances": rf_importances,
        "dataset_pairs": int(len(ddf)),
        "dataset_status": "DRAFT",
    }
    (MODELS_DIR / "duplicate_detector_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Export CSV, charts, and markdown summary
    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    CHARTS_DIR.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(results).to_csv(EVAL_DIR / "duplicate_results.csv", index=False)

    # PR Curve chart
    fig, ax = plt.subplots(figsize=(7.5, 5))
    for name, (rec_c, prec_c, ap) in pr_curves.items():
        ax.plot(rec_c, prec_c, label=f"{name} (AP={ap:.3f})", linewidth=2)
    ax.scatter([results[0]["recall"]], [results[0]["precision"]], color="black", marker="X", s=90, zorder=5, label=f"rule_same_topic_250m (F1={results[0]['f1']:.3f})")
    ax.set_xlabel("Recall")
    ax.set_ylabel("Precision")
    ax.set_xlim(0, 1.02)
    ax.set_ylim(0, 1.05)
    ax.set_title("Duplicate Detection Precision-Recall Curves (5-Fold OOF)")
    ax.legend(fontsize=8, loc="lower left")
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "duplicate_pr_curves.png", dpi=150)
    plt.close(fig)

    # Bar chart comparison
    fig, ax = plt.subplots(figsize=(8, 4.5))
    names = [r["method"] for r in results]
    x = np.arange(len(names))
    ax.bar(x - 0.25, [r["precision"] for r in results], width=0.25, label="Precision")
    ax.bar(x, [r["recall"] for r in results], width=0.25, label="Recall")
    ax.bar(x + 0.25, [r["f1"] for r in results], width=0.25, label="F1")
    ax.set_xticks(x)
    ax.set_xticklabels(names, rotation=20, ha="right", fontsize=8)
    ax.set_ylim(0, 1.1)
    ax.set_title("Duplicate Detection Comparison (duplicate_pairs.csv, n=100)")
    ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "duplicate_comparison.png", dpi=150)
    plt.close(fig)

    md = [
        "# Duplicate Complaint Detection Summary (`DRAFT` dataset, n=100 pairs)",
        "",
        "| Method | Precision | Recall | F1 | PR-AUC | Threshold |",
        "| :--- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in results:
        ap_s = f"{r['pr_auc']:.4f}" if r["pr_auc"] is not None else "—"
        md.append(
            f"| `{r['method']}` | {r['precision']:.4f} | {r['recall']:.4f} | {r['f1']:.4f} | {ap_s} | {r['threshold']} |"
        )
    md.extend([
        "",
        "## Learned Model Weights & Threshold Choice",
        "",
        f"- **Selected model (by 5-fold CV PR-AUC):** `{saved_method}` (decision threshold = **`{saved_thresh:.4f}`** from OOF PR curve maximizing F1).",
        f"- **Logistic Regression standardized coefficients (`log1p(distance_m)`, `tfidf_cosine`, `topic_match`):** `{std_weights}` (intercept=`{intercept}`)",
        f"- **Logistic Regression raw feature weights:** `{raw_weights}`",
        *([f"- **Random Forest feature importances:** `{rf_importances}`"] if rf_importances else []),
    ])
    (EVAL_DIR / "duplicate_summary.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print((EVAL_DIR / "duplicate_summary.md").read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
