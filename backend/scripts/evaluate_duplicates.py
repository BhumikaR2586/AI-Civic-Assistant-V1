r"""Evaluate duplicate complaint detection methods with text-grouped 5-fold CV.

Compares BOTH datasets side-by-side:
  - v1_original: backend/eval/complaints/duplicate_pairs_v1_original.csv
  - v2_boundary_balanced: backend/eval/complaints/duplicate_pairs.csv (current)

Uses StratifiedGroupKFold(n_splits=5) grouped by connected text components so
no identical/shared complaint text ever appears in both train and test folds.
Note: The PR-curve decision threshold reported below is chosen in-sample on OOF
probabilities over these 100 pairs.

Run from backend/:
  ..\.venv\Scripts\python.exe -u scripts\evaluate_duplicates.py
"""

import hashlib
import json
import sys
from collections import defaultdict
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
from sklearn.model_selection import StratifiedGroupKFold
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


def _text_connected_groups(ddf: pd.DataFrame) -> np.ndarray:
    """Group pairs by shared complaint text so no sentence appears in both train and test folds."""
    n = len(ddf)
    parent = list(range(n))

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    by_text: dict[str, list[int]] = defaultdict(list)
    for idx, row in enumerate(ddf.itertuples()):
        ta = normalize_complaint_text(str(row.text_a))
        tb = normalize_complaint_text(str(row.text_b))
        by_text[ta].append(idx)
        by_text[tb].append(idx)

    for indices in by_text.values():
        first = indices[0]
        for other in indices[1:]:
            union(first, other)

    return np.array([find(i) for i in range(n)], dtype=int)


def _evaluate_dataset(
    dataset_name: str,
    csv_path: Path,
    vectorizer: FeatureUnion,
    topic_clf: TrainedComplaintClassifier,
    emb_map: dict[str, list[float]] | None,
) -> dict[str, Any]:
    ddf = pd.read_csv(csv_path)
    y = ddf["is_duplicate"].to_numpy(dtype=int)
    groups = _text_connected_groups(ddf)
    n_groups = len(set(groups.tolist()))

    distances: list[float] = []
    tfidf_cosines: list[float] = []
    topic_matches: list[float] = []
    emb_cosines: list[float] = []
    emb_complete = emb_map is not None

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

        if emb_complete and emb_map is not None:
            ea = emb_map.get(_cache_key("embed", str(row.text_a)))
            eb = emb_map.get(_cache_key("embed", str(row.text_b)))
            if ea is None or eb is None:
                emb_complete = False
            else:
                emb_cosines.append(float(cosine_similarity([ea], [eb])[0, 0]))

    X_raw = np.column_stack([distances, tfidf_cosines, topic_matches])
    X_log = np.array(
        [build_pair_features(d, c, t, use_log_distance=True) for d, c, t in zip(distances, tfidf_cosines, topic_matches)],
        dtype=np.float64,
    )

    sgkf = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    results: list[dict[str, Any]] = []
    pr_curves: dict[str, tuple[np.ndarray, np.ndarray, float]] = {}

    rule_preds = ((X_raw[:, 0] <= 250.0) & (X_raw[:, 2] == 1.0)).astype(int)
    results.append({
        "dataset": dataset_name,
        "method": "rule_same_topic_250m",
        "precision": round(float(precision_score(y, rule_preds, zero_division=0)), 4),
        "recall": round(float(recall_score(y, rule_preds, zero_division=0)), 4),
        "f1": round(float(f1_score(y, rule_preds, zero_division=0)), 4),
        "pr_auc": None,
        "threshold": "dist<=250 & topic_match",
    })

    def eval_oof(name: str, X_mat: np.ndarray, feature_indices: list[int], estimator_fn) -> tuple[np.ndarray, float, float]:
        oof_probs = np.zeros(len(y), dtype=np.float64)
        for tr_i, va_i in sgkf.split(X_mat, y, groups):
            est = estimator_fn()
            est.fit(X_mat[tr_i][:, feature_indices], y[tr_i])
            oof_probs[va_i] = est.predict_proba(X_mat[va_i][:, feature_indices])[:, 1]
        ap = float(average_precision_score(y, oof_probs))
        th, f1_b, p_b, r_b = _best_f1_threshold(y, oof_probs)
        prec_c, rec_c, _ = precision_recall_curve(y, oof_probs)
        pr_curves[name] = (rec_c, prec_c, ap)
        results.append({
            "dataset": dataset_name,
            "method": name,
            "precision": round(p_b, 4),
            "recall": round(r_b, 4),
            "f1": round(f1_b, 4),
            "pr_auc": round(ap, 4),
            "threshold": f"{round(th, 4)} (in-sample PR)",
        })
        return oof_probs, th, ap

    eval_oof("distance_only_logreg", X_log, [0], lambda: Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(random_state=42))]))
    eval_oof("tfidf_cosine_only", X_log, [1], lambda: Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(random_state=42))]))

    if emb_complete and emb_cosines:
        X_emb = np.array(emb_cosines, dtype=np.float64).reshape(-1, 1)
        eval_oof("embedding_cosine_only", X_emb, [0], lambda: Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(random_state=42))]))

    _, comb_th_lr, comb_ap_lr = eval_oof(
        "combined_logreg",
        X_log,
        [0, 1, 2],
        lambda: Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(C=1.0, random_state=42))]),
    )
    _, comb_th_rf, comb_ap_rf = eval_oof(
        "combined_rf",
        X_raw,
        [0, 1, 2],
        lambda: RandomForestClassifier(n_estimators=200, max_depth=4, random_state=42),
    )

    comb_pipe = Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(C=1.0, random_state=42))])
    comb_pipe.fit(X_log, y)
    scaler: StandardScaler = comb_pipe.named_steps["scaler"]
    lr: LogisticRegression = comb_pipe.named_steps["clf"]
    feature_names = ["log1p_distance_m", "tfidf_cosine", "topic_match"]
    std_weights = {fn: round(float(w), 4) for fn, w in zip(feature_names, lr.coef_[0])}
    raw_weights = {fn: round(float(w / sc), 6) for fn, w, sc in zip(feature_names, lr.coef_[0], scaler.scale_)}
    intercept = round(float(lr.intercept_[0]), 4)

    return {
        "dataset": dataset_name,
        "n_pairs": len(ddf),
        "n_text_groups": n_groups,
        "results": results,
        "pr_curves": pr_curves,
        "X_raw": X_raw,
        "X_log": X_log,
        "y": y,
        "comb_pipe": comb_pipe,
        "comb_th_lr": comb_th_lr,
        "comb_ap_lr": comb_ap_lr,
        "comb_th_rf": comb_th_rf,
        "comb_ap_rf": comb_ap_rf,
        "std_weights": std_weights,
        "raw_weights": raw_weights,
        "intercept": intercept,
    }


def main() -> None:
    hdf = pd.read_csv(COMP_EVAL_DIR / "human_written.csv")
    sdf = pd.read_csv(COMP_EVAL_DIR / "synthetic.csv")
    corpus_texts = hdf["text"].astype(str).tolist() + sdf["text"].astype(str).tolist()
    vectorizer = _build_pair_vectorizer()
    vectorizer.fit(corpus_texts)

    topic_clf = TrainedComplaintClassifier(MODELS_DIR / "complaint_classifier.joblib")

    dup_cache_path = COMP_EVAL_DIR / ".gemini_duplicate_cache.json"
    emb_map: dict[str, list[float]] | None = None
    if dup_cache_path.is_file():
        try:
            emb_map = json.loads(dup_cache_path.read_text(encoding="utf-8"))
        except Exception:
            emb_map = None

    runs: list[dict[str, Any]] = []
    v1_path = COMP_EVAL_DIR / "duplicate_pairs_v1_original.csv"
    v2_path = COMP_EVAL_DIR / "duplicate_pairs.csv"
    if v1_path.is_file():
        runs.append(_evaluate_dataset("v1_original", v1_path, vectorizer, topic_clf, emb_map))
    v2_res = _evaluate_dataset("v2_boundary_balanced", v2_path, vectorizer, topic_clf, emb_map)
    runs.append(v2_res)

    all_rows = [r for run in runs for r in run["results"]]
    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    CHARTS_DIR.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(all_rows).to_csv(EVAL_DIR / "duplicate_results.csv", index=False)

    # Save best model from v2_boundary_balanced
    if v2_res["comb_ap_rf"] > v2_res["comb_ap_lr"]:
        rf_full = RandomForestClassifier(n_estimators=200, max_depth=4, random_state=42).fit(v2_res["X_raw"], v2_res["y"])
        saved_clf = rf_full
        saved_method = "combined_rf"
        saved_thresh = round(float(v2_res["comb_th_rf"]), 4)
        use_log_dist = False
        rf_importances = {
            fn: round(float(imp), 4)
            for fn, imp in zip(["distance_m", "tfidf_cosine", "topic_match"], rf_full.feature_importances_)
        }
    else:
        saved_clf = v2_res["comb_pipe"]
        saved_method = "combined_logreg"
        saved_thresh = round(float(v2_res["comb_th_lr"]), 4)
        use_log_dist = True
        rf_importances = None

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    bundle = {"vectorizer": vectorizer, "classifier": saved_clf, "use_log_distance": use_log_dist}
    joblib.dump(bundle, MODELS_DIR / "duplicate_detector.joblib")
    meta = {
        "model_version": "1.0.0",
        "method": saved_method,
        "use_log_distance": use_log_dist,
        "decision_threshold": saved_thresh,
        "threshold_note": "In-sample OOF PR-curve threshold on v2_boundary_balanced (n=100 pairs)",
        "cv_grouping": "StratifiedGroupKFold(n_splits=5) grouped by connected text components",
        "logreg_standardized_weights": v2_res["std_weights"],
        "logreg_raw_scale_weights": v2_res["raw_weights"],
        "logreg_standardized_intercept": v2_res["intercept"],
        "rf_feature_importances": rf_importances,
        "dataset_pairs": v2_res["n_pairs"],
        "dataset_text_groups": v2_res["n_text_groups"],
        "dataset_status": "DRAFT",
    }
    (MODELS_DIR / "duplicate_detector_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Charts (PR curve + comparison bar chart on v2)
    fig, ax = plt.subplots(figsize=(7.5, 5))
    for name, (rec_c, prec_c, ap) in v2_res["pr_curves"].items():
        ax.plot(rec_c, prec_c, label=f"{name} (AP={ap:.3f})", linewidth=2)
    r0 = v2_res["results"][0]
    ax.scatter([r0["recall"]], [r0["precision"]], color="black", marker="X", s=90, zorder=5, label=f"rule_same_topic_250m (F1={r0['f1']:.3f})")
    ax.set_xlabel("Recall")
    ax.set_ylabel("Precision")
    ax.set_xlim(0, 1.02)
    ax.set_ylim(0, 1.05)
    ax.set_title("Duplicate Detection PR Curves (Text-Grouped 5-Fold OOF, v2)")
    ax.legend(fontsize=8, loc="lower left")
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "duplicate_pr_curves.png", dpi=150)
    plt.close(fig)

    fig, ax = plt.subplots(figsize=(8.5, 4.5))
    v2_rows = v2_res["results"]
    names = [r["method"] for r in v2_rows]
    x = np.arange(len(names))
    ax.bar(x - 0.25, [r["precision"] for r in v2_rows], width=0.25, label="Precision")
    ax.bar(x, [r["recall"] for r in v2_rows], width=0.25, label="Recall")
    ax.bar(x + 0.25, [r["f1"] for r in v2_rows], width=0.25, label="F1")
    ax.set_xticks(x)
    ax.set_xticklabels(names, rotation=20, ha="right", fontsize=8)
    ax.set_ylim(0, 1.1)
    ax.set_title("Duplicate Detection Comparison (v2 boundary-balanced, text-grouped 5-fold CV)")
    ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "duplicate_comparison.png", dpi=150)
    plt.close(fig)

    md = [
        "# Duplicate Complaint Detection Summary (`DRAFT` datasets, text-grouped 5-fold CV)",
        "",
        f"- **Split / leakage guard:** `StratifiedGroupKFold(n_splits=5)` grouped by connected components of normalized `text_a`/`text_b` (`{v2_res['n_text_groups']}` independent text groups across `{v2_res['n_pairs']}` pairs) so the same complaint text never appears in both train and test folds.",
        "- **Threshold note:** Precision-Recall thresholds are selected **in-sample** on OOF probabilities (`100` pairs) and require external validation on unseen pairs.",
        "",
        "| Dataset | Method | Precision | Recall | F1 | PR-AUC | Threshold |",
        "| :--- | :--- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in all_rows:
        ap_s = f"{r['pr_auc']:.4f}" if r["pr_auc"] is not None else "—"
        md.append(
            f"| `{r['dataset']}` | `{r['method']}` | {r['precision']:.4f} | {r['recall']:.4f} | {r['f1']:.4f} | {ap_s} | {r['threshold']} |"
        )
    md.extend([
        "",
        "## Learned Model Weights & Threshold Choice (`v2_boundary_balanced`)",
        "",
        f"- **Selected model (by text-grouped 5-fold CV PR-AUC):** `{saved_method}` (in-sample PR threshold = **`{saved_thresh:.4f}`**).",
        f"- **Logistic Regression standardized coefficients (`log1p(distance_m)`, `tfidf_cosine`, `topic_match`):** `{v2_res['std_weights']}` (intercept=`{v2_res['intercept']}`)",
        f"- **Logistic Regression raw feature weights:** `{v2_res['raw_weights']}`",
        *([f"- **Random Forest feature importances:** `{rf_importances}`"] if rf_importances else []),
    ])
    (EVAL_DIR / "duplicate_summary.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print((EVAL_DIR / "duplicate_summary.md").read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
