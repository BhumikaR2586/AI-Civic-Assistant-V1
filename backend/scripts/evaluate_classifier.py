r"""Train and evaluate complaint department classifiers on leak-free grouped splits.

Offline-capable by default (uses scikit-learn, joblib, matplotlib, pandas).
If cached Gemini / embedding predictions exist in backend/eval/complaints/, loads
and compares them on the exact same human-written held-out test set without making
live API calls (see scripts/evaluate_classifier_gemini.py for API runs).

Run from backend/:
  ..\.venv\Scripts\python.exe -u scripts\evaluate_classifier.py
"""

import asyncio
import hashlib
import json
import sys
from pathlib import Path
from typing import Any

import joblib
import matplotlib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
)
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.naive_bayes import ComplementNB
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.svm import LinearSVC

matplotlib.use("Agg")
import matplotlib.pyplot as plt

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings
from app.domain.channel_catalog import load_channels
from app.domain.sources import load_sources
from app.domain.topics import load_topics
from app.schemas.complaints import AnalyzeRequest
from app.services.rule_based import RuleBasedComplaintService
from app.services.text_normalizer import normalize_complaint_text

BASE_DIR = Path(__file__).resolve().parents[1]
COMP_EVAL_DIR = BASE_DIR / "eval" / "complaints"
EVAL_DIR = BASE_DIR / "eval"
CHARTS_DIR = EVAL_DIR / "charts"
MODELS_DIR = BASE_DIR / "app" / "models"

LABELS = ["drainage", "roads_potholes", "solid_waste", "streetlights", "water_supply"]


def _cache_key(model_name: str, text: str) -> str:
    return hashlib.sha256(f"{model_name}\0{text}".encode("utf-8")).hexdigest()


def load_complaint_splits() -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Load human_written + synthetic CSVs and perform leak-free grouped split on human data."""
    hdf = pd.read_csv(COMP_EVAL_DIR / "human_written.csv")
    sdf = pd.read_csv(COMP_EVAL_DIR / "synthetic.csv")
    groups_map = json.loads((COMP_EVAL_DIR / "human_groups.json").read_text(encoding="utf-8"))

    hdf = hdf.copy()
    hdf["text_group"] = hdf["id"].map(groups_map)
    if hdf["text_group"].isna().any():
        missing = hdf[hdf["text_group"].isna()]["id"].tolist()
        raise ValueError(f"Missing text_group mapping for human IDs: {missing}")

    sgkf = StratifiedGroupKFold(n_splits=3, shuffle=True, random_state=42)
    train_idx, test_idx = next(sgkf.split(hdf, hdf["department_label"], hdf["text_group"]))
    h_train = hdf.iloc[train_idx].reset_index(drop=True)
    h_test = hdf.iloc[test_idx].reset_index(drop=True)

    sdf = sdf.copy()
    sdf["text_group"] = "syn:" + sdf["id"].astype(str)
    return h_train, h_test, sdf


def _build_tfidf_union(*, use_normalizer: bool) -> FeatureUnion:
    pre = normalize_complaint_text if use_normalizer else None
    return FeatureUnion(
        [
            (
                "word",
                TfidfVectorizer(
                    preprocessor=pre,
                    ngram_range=(1, 2),
                    min_df=1,
                    sublinear_tf=True,
                    token_pattern=r"[^\s!\"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~।॥]{2,}",
                ),
            ),
            (
                "char",
                TfidfVectorizer(
                    preprocessor=pre,
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    min_df=2,
                    sublinear_tf=True,
                ),
            ),
        ]
    )


def _make_pipeline(kind: str, *, use_normalizer: bool) -> Pipeline:
    feats = _build_tfidf_union(use_normalizer=use_normalizer)
    if kind == "logreg":
        clf = LogisticRegression(C=3.0, max_iter=2000, class_weight="balanced", random_state=42)
    elif kind == "linearsvc":
        # Calibrated LinearSVC adds predict_proba while preserving linear margin separation
        base_svc = LinearSVC(C=1.0, class_weight="balanced", random_state=42, dual="auto")
        clf = CalibratedClassifierCV(base_svc, method="sigmoid", cv=5)
    elif kind == "complement_nb":
        clf = ComplementNB(alpha=0.35)
    else:
        raise ValueError(f"Unknown pipeline kind: {kind}")
    return Pipeline([("features", feats), ("clf", clf)])


def _cv_scores(
    train_df: pd.DataFrame,
    kind: str,
    *,
    use_normalizer: bool,
) -> dict[str, float]:
    """Run 5-fold StratifiedGroupKFold CV on combined training set (only human or full train)."""
    sgkf = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    accs: list[float] = []
    f1s: list[float] = []
    hinglish_marathi_f1s: list[float] = []

    X = train_df["text"].to_numpy()
    y = train_df["department_label"].to_numpy()
    groups = train_df["text_group"].to_numpy()
    langs = train_df["language"].to_numpy()

    for tr_i, va_i in sgkf.split(X, y, groups):
        pipe = _make_pipeline(kind, use_normalizer=use_normalizer)
        pipe.fit(X[tr_i], y[tr_i])
        preds = pipe.predict(X[va_i])
        accs.append(float(accuracy_score(y[va_i], preds)))
        f1s.append(float(f1_score(y[va_i], preds, labels=LABELS, average="macro", zero_division=0)))

        rom_mask = np.isin(langs[va_i], ["hinglish", "marathi_roman"])
        if rom_mask.any():
            present_labels = sorted(set(y[va_i][rom_mask]) | set(preds[rom_mask]))
            hinglish_marathi_f1s.append(
                float(
                    f1_score(
                        y[va_i][rom_mask],
                        preds[rom_mask],
                        labels=present_labels,
                        average="macro",
                        zero_division=0,
                    )
                )
            )

    return {
        "cv_acc_mean": float(np.mean(accs)),
        "cv_acc_std": float(np.std(accs)),
        "cv_macro_f1_mean": float(np.mean(f1s)),
        "cv_macro_f1_std": float(np.std(f1s)),
        "cv_roman_f1_mean": float(np.mean(hinglish_marathi_f1s)) if hinglish_marathi_f1s else 0.0,
    }


def _evaluate_predictions(
    name: str,
    test_df: pd.DataFrame,
    preds: list[str],
    probs: list[float] | None,
    *,
    train_note: str,
    cv_metrics: dict[str, float] | None = None,
) -> tuple[dict[str, Any], dict[str, dict[str, float]], dict[str, float], np.ndarray]:
    y_true = test_df["department_label"].tolist()
    y_pred = [p if p in LABELS else "unclassified" for p in preds]

    # For accuracy/macro-F1 across the 5 target classes, treat unclassified as wrong
    acc = float(accuracy_score(y_true, y_pred))
    macro_f1 = float(f1_score(y_true, y_pred, labels=LABELS, average="macro", zero_division=0))

    p_arr, r_arr, f_arr, sup_arr = precision_recall_fscore_support(
        y_true, y_pred, labels=LABELS, zero_division=0
    )
    per_class: dict[str, dict[str, float]] = {}
    for idx, lbl in enumerate(LABELS):
        per_class[lbl] = {
            "precision": round(float(p_arr[idx]), 4),
            "recall": round(float(r_arr[idx]), 4),
            "f1": round(float(f_arr[idx]), 4),
            "support": int(sup_arr[idx]),
        }

    per_lang: dict[str, float] = {}
    for lang in sorted(test_df["language"].unique()):
        mask = test_df["language"] == lang
        yt_l = test_df.loc[mask, "department_label"].tolist()
        yp_l = [y_pred[i] for i, m in enumerate(mask) if m]
        present = sorted(set(yt_l))
        per_lang[lang] = round(
            float(f1_score(yt_l, yp_l, labels=present, average="macro", zero_division=0)),
            4,
        )

    cm = confusion_matrix(y_true, y_pred, labels=LABELS)
    row = {
        "method": name,
        "training_data": train_note,
        "cv_acc_mean": round(cv_metrics["cv_acc_mean"], 4) if cv_metrics else None,
        "cv_acc_std": round(cv_metrics["cv_acc_std"], 4) if cv_metrics else None,
        "cv_macro_f1_mean": round(cv_metrics["cv_macro_f1_mean"], 4) if cv_metrics else None,
        "cv_macro_f1_std": round(cv_metrics["cv_macro_f1_std"], 4) if cv_metrics else None,
        "test_accuracy": round(acc, 4),
        "test_macro_f1": round(macro_f1, 4),
        "en_f1": per_lang.get("en"),
        "hi_f1": per_lang.get("hi"),
        "mr_f1": per_lang.get("mr"),
        "hinglish_f1": per_lang.get("hinglish"),
        "marathi_roman_f1": per_lang.get("marathi_roman"),
        "mean_confidence": round(float(np.mean(probs)), 4) if probs else None,
        "unclassified_count": sum(1 for p in y_pred if p == "unclassified"),
    }
    return row, per_class, per_lang, cm


def _write_charts(
    summary_rows: list[dict[str, Any]],
    cms: dict[str, np.ndarray],
) -> None:
    CHARTS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Bar chart of test macro-F1 per method
    fig, ax = plt.subplots(figsize=(9, 4.8))
    methods = [r["method"] for r in summary_rows]
    f1s = [r["test_macro_f1"] for r in summary_rows]
    accs = [r["test_accuracy"] for r in summary_rows]
    x = np.arange(len(methods))
    ax.bar(x - 0.18, f1s, width=0.36, label="Held-out Human Macro-F1", color="#0f766e")
    ax.bar(x + 0.18, accs, width=0.36, label="Held-out Human Accuracy", color="#0284c7")
    ax.set_xticks(x)
    ax.set_xticklabels(methods, rotation=22, ha="right", fontsize=8)
    ax.set_ylim(0, 1.1)
    ax.set_ylabel("Score")
    ax.set_title("Complaint Classifier Comparison (Held-out Human Test Set, n=53)")
    ax.legend(fontsize=8)
    for idx, v in enumerate(f1s):
        ax.text(idx - 0.18, v + 0.02, f"{v:.2f}", ha="center", fontsize=7)
    for idx, v in enumerate(accs):
        ax.text(idx + 0.18, v + 0.02, f"{v:.2f}", ha="center", fontsize=7)
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "classifier_macro_f1.png", dpi=150)
    plt.close(fig)

    # 2. Per-language F1 heatmap / grouped bar for top offline methods
    lang_cols = ["en_f1", "hi_f1", "mr_f1", "hinglish_f1", "marathi_roman_f1"]
    fig, ax = plt.subplots(figsize=(9, 4.8))
    selected = [r for r in summary_rows if r["method"] in ("rule_based", "logreg_norm", "linearsvc_norm", "complement_nb_norm", "gemini_analyzer", "embedding_logreg")]
    lx = np.arange(len(lang_cols))
    width = 0.8 / max(1, len(selected))
    for i, r in enumerate(selected):
        vals = [r[c] or 0.0 for c in lang_cols]
        ax.bar(lx + (i - (len(selected) - 1) / 2) * width, vals, width=width, label=r["method"])
    ax.set_xticks(lx)
    ax.set_xticklabels(["en", "hi", "mr", "hinglish", "marathi_roman"])
    ax.set_ylim(0, 1.1)
    ax.set_ylabel("Macro-F1")
    ax.set_title("Per-Language F1 on Held-Out Human Test Set")
    ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(CHARTS_DIR / "classifier_per_language_f1.png", dpi=150)
    plt.close(fig)

    # 3. Confusion matrices grid
    cm_names = list(cms.keys())[:6]
    if cm_names:
        cols = min(2, len(cm_names))
        rows_n = (len(cm_names) + cols - 1) // cols
        fig, axes = plt.subplots(rows_n, cols, figsize=(6 * cols, 4.8 * rows_n))
        axes_flat = np.array(axes).reshape(-1)
        short_lbls = ["drain", "roads", "waste", "light", "water"]
        for ax_i, ax_c in enumerate(axes_flat):
            if ax_i >= len(cm_names):
                ax_c.axis("off")
                continue
            mname = cm_names[ax_i]
            mat = cms[mname]
            ax_c.imshow(mat, cmap="Blues")
            ax_c.set_xticks(range(len(LABELS)))
            ax_c.set_yticks(range(len(LABELS)))
            ax_c.set_xticklabels(short_lbls, rotation=20, fontsize=8)
            ax_c.set_yticklabels(short_lbls, fontsize=8)
            ax_c.set_title(mname, fontsize=10)
            ax_c.set_xlabel("Predicted")
            ax_c.set_ylabel("True")
            thresh = mat.max() / 2.0 if mat.size else 0.0
            for r_i in range(mat.shape[0]):
                for c_i in range(mat.shape[1]):
                    ax_c.text(
                        c_i,
                        r_i,
                        str(mat[r_i, c_i]),
                        ha="center",
                        va="center",
                        color="white" if mat[r_i, c_i] > thresh else "black",
                        fontsize=8,
                    )
        fig.tight_layout()
        fig.savefig(CHARTS_DIR / "classifier_confusion_matrices.png", dpi=150)
        plt.close(fig)


async def _run_rule_based_preds(test_df: pd.DataFrame) -> tuple[list[str], list[float]]:
    settings = get_settings()
    topics = load_topics(settings.topics_file)
    allow = load_sources(settings.sources_file, topics.ids())
    channels = load_channels(settings.channels_file, topics.ids(), allow)
    svc = RuleBasedComplaintService(topics, channels, settings.allow_unverified_data)
    preds: list[str] = []
    confs: list[float] = []
    for text in test_df["text"]:
        res = await svc.analyze(AnalyzeRequest(description=str(text)))
        preds.append(res.category_id or "unclassified")
        confs.append(float(res.confidence))
    return preds, confs


async def main() -> None:
    h_train, h_test, sdf = load_complaint_splits()
    full_train = pd.concat([h_train, sdf], ignore_index=True)

    summary_rows: list[dict[str, Any]] = []
    per_class_all: dict[str, dict[str, dict[str, float]]] = {}
    cms: dict[str, np.ndarray] = {}

    # (a) Existing keyword rules
    rule_preds, rule_confs = await _run_rule_based_preds(h_test)
    r_row, r_cls, _, r_cm = _evaluate_predictions(
        "rule_based", h_test, rule_preds, rule_confs, train_note="handwritten rules"
    )
    summary_rows.append(r_row)
    per_class_all["rule_based"] = r_cls
    cms["rule_based"] = r_cm

    # (c, d, e) Trained scikit-learn pipelines (both raw and normalized + human-only ablation)
    experiments = [
        ("logreg_human_only_raw", "logreg", False, h_train, "human_train (n=107)"),
        ("logreg_raw", "logreg", False, full_train, "human_train+synthetic (n=282)"),
        ("logreg_norm", "logreg", True, full_train, "human_train+synthetic (n=282)"),
        ("linearsvc_raw", "linearsvc", False, full_train, "human_train+synthetic (n=282)"),
        ("linearsvc_norm", "linearsvc", True, full_train, "human_train+synthetic (n=282)"),
        ("complement_nb_raw", "complement_nb", False, full_train, "human_train+synthetic (n=282)"),
        ("complement_nb_norm", "complement_nb", True, full_train, "human_train+synthetic (n=282)"),
    ]

    trained_candidates: list[tuple[str, float, Pipeline, bool]] = []
    norm_ablation_lines: list[str] = []
    test_preds_by_method: dict[str, list[str]] = {}
    test_confs_by_method: dict[str, list[float]] = {}

    for exp_name, kind, use_norm, df_tr, note in experiments:
        cv = _cv_scores(df_tr, kind, use_normalizer=use_norm)
        pipe = _make_pipeline(kind, use_normalizer=use_norm)
        pipe.fit(df_tr["text"].to_numpy(), df_tr["department_label"].to_numpy())
        preds = pipe.predict(h_test["text"].to_numpy()).tolist()
        proba_mat = pipe.predict_proba(h_test["text"].to_numpy())
        confs = proba_mat.max(axis=1).tolist()
        test_preds_by_method[exp_name] = preds
        test_confs_by_method[exp_name] = confs

        row, cls_m, _, cm = _evaluate_predictions(
            exp_name, h_test, preds, confs, train_note=note, cv_metrics=cv
        )
        summary_rows.append(row)
        per_class_all[exp_name] = cls_m
        if exp_name in ("logreg_norm", "linearsvc_norm", "complement_nb_norm"):
            cms[exp_name] = cm

        if df_tr is full_train:
            trained_candidates.append((exp_name, cv["cv_macro_f1_mean"], pipe, use_norm))
            norm_ablation_lines.append(
                f"- `{exp_name}`: 5-fold CV Macro-F1=`{cv['cv_macro_f1_mean']:.4f} ± {cv['cv_macro_f1_std']:.4f}`, "
                f"Romanized CV F1=`{cv['cv_roman_f1_mean']:.4f}`, Test Macro-F1=`{row['test_macro_f1']:.4f}`, "
                f"Test Hinglish F1=`{row['hinglish_f1']}`, Test Marathi-Roman F1=`{row['marathi_roman_f1']}`"
            )

    # Check cached Gemini analyzer & cached gemini-embedding-001 + LogisticRegression (if previously cached)
    gem_cache_path = COMP_EVAL_DIR / ".gemini_classifier_cache.json"
    if gem_cache_path.is_file():
        gem_cache = json.loads(gem_cache_path.read_text(encoding="utf-8"))
        analyze_cache: dict[str, dict[str, Any]] = gem_cache.get("analyze", {})
        emb_cache: dict[str, list[float]] = gem_cache.get("embeddings", {})

        # Match analyze predictions for h_test if all cached
        gem_preds: list[str] = []
        gem_confs: list[float] = []
        missing_analyze = 0
        for txt in h_test["text"]:
            entry = analyze_cache.get(_cache_key("gemini_analyze", str(txt)))
            if entry is None:
                missing_analyze += 1
            else:
                gem_preds.append(str(entry.get("category_id") or "unclassified"))
                gem_confs.append(float(entry.get("confidence", 0.0)))
        if missing_analyze == 0 and gem_preds:
            g_row, g_cls, _, g_cm = _evaluate_predictions(
                "gemini_analyzer", h_test, gem_preds, gem_confs, train_note="zero-shot prompt"
            )
            summary_rows.append(g_row)
            per_class_all["gemini_analyzer"] = g_cls
            cms["gemini_analyzer"] = g_cm
        else:
            print(f"[INFO] gemini_analyzer cache incomplete ({missing_analyze} missing test rows); run evaluate_classifier_gemini.py.")

        # Embedding + LogisticRegression if train and test embeddings cached
        tr_vecs = [emb_cache.get(_cache_key("embed", str(t))) for t in full_train["text"]]
        te_vecs = [emb_cache.get(_cache_key("embed", str(t))) for t in h_test["text"]]
        if all(v is not None for v in tr_vecs) and all(v is not None for v in te_vecs):
            X_tr_emb = np.array(tr_vecs, dtype=np.float32)
            X_te_emb = np.array(te_vecs, dtype=np.float32)
            y_tr_emb = full_train["department_label"].to_numpy()
            groups_emb = full_train["text_group"].to_numpy()
            sgkf = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
            emb_accs, emb_f1s = [], []
            for ti, vi in sgkf.split(X_tr_emb, y_tr_emb, groups_emb):
                eclf = LogisticRegression(C=4.0, max_iter=2000, class_weight="balanced", random_state=42)
                eclf.fit(X_tr_emb[ti], y_tr_emb[ti])
                ep = eclf.predict(X_tr_emb[vi])
                emb_accs.append(float(accuracy_score(y_tr_emb[vi], ep)))
                emb_f1s.append(float(f1_score(y_tr_emb[vi], ep, labels=LABELS, average="macro", zero_division=0)))
            eclf_full = LogisticRegression(C=4.0, max_iter=2000, class_weight="balanced", random_state=42)
            eclf_full.fit(X_tr_emb, y_tr_emb)
            te_preds = eclf_full.predict(X_te_emb).tolist()
            te_confs = eclf_full.predict_proba(X_te_emb).max(axis=1).tolist()
            e_row, e_cls, _, e_cm = _evaluate_predictions(
                "embedding_logreg",
                h_test,
                te_preds,
                te_confs,
                train_note="human_train+synthetic (gemini-embedding-001)",
                cv_metrics={
                    "cv_acc_mean": float(np.mean(emb_accs)),
                    "cv_acc_std": float(np.std(emb_accs)),
                    "cv_macro_f1_mean": float(np.mean(emb_f1s)),
                    "cv_macro_f1_std": float(np.std(emb_f1s)),
                },
            )
            summary_rows.append(e_row)
            per_class_all["embedding_logreg"] = e_cls
            cms["embedding_logreg"] = e_cm
        else:
            print("[INFO] embedding_logreg skipped (no complete cached gemini-embedding-001 vectors).")
    else:
        print("[INFO] Gemini cache not found; offline evaluation complete. Run evaluate_classifier_gemini.py for Gemini & embedding comparisons.")

    # Select best offline model STRICTLY by 5-fold CV Macro-F1 on training data (never tuned on test!)
    trained_candidates.sort(key=lambda item: item[1], reverse=True)
    best_name, best_cv_f1, best_pipe, best_uses_norm = trained_candidates[0]

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    model_path = MODELS_DIR / "complaint_classifier.joblib"
    meta_path = MODELS_DIR / "complaint_classifier_meta.json"
    joblib.dump(best_pipe, model_path)
    meta = {
        "model_version": "1.0.0",
        "selected_method": best_name,
        "uses_normalizer": best_uses_norm,
        "classes": best_pipe.classes_.tolist(),
        "cv_macro_f1_mean": round(best_cv_f1, 4),
        "recommended_confidence_threshold": 0.45,
        "train_rows": int(len(full_train)),
        "human_train_rows": int(len(h_train)),
        "synthetic_train_rows": int(len(sdf)),
        "held_out_human_test_rows": int(len(h_test)),
        "split_method": "StratifiedGroupKFold(n_splits=3, random_state=42) on human_groups.json",
    }
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Export CSV, summary markdown, and PNG charts
    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    res_df = pd.DataFrame(summary_rows)
    res_df.to_csv(EVAL_DIR / "classifier_results.csv", index=False)
    _write_charts(summary_rows, cms)

    md_lines = [
        "# Complaint Classifier Evaluation Summary",
        "",
        f"- **Human dataset:** `{len(h_train) + len(h_test)}` rows (`{len(h_train)}` train, `{len(h_test)}` held-out test via `StratifiedGroupKFold(n_splits=3, random_state=42)` grouped by semantic translation ID `human_groups.json` so near-identical parallel sentences never cross splits).",
        f"- **Synthetic training augmentation (`DRAFT`):** `{len(sdf)}` rows (`source=\"synthetic\"`, never mixed into test).",
        f"- **Model selected for deployment (chosen by 5-fold CV Macro-F1 on training set only):** `{best_name}` (CV Macro-F1=`{best_cv_f1:.4f}`) saved to `backend/app/models/complaint_classifier.joblib`.",
        "",
        "## Held-Out Human Test Set Comparison (`n=53`)",
        "",
        "| Method | Train Data | 5-Fold CV Macro-F1 | Test Acc | Test Macro-F1 | en F1 | hi F1 | mr F1 | hinglish F1 | marathi_roman F1 | Unclassified |",
        "| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in summary_rows:
        cv_str = f"{r['cv_macro_f1_mean']:.4f} ± {r['cv_macro_f1_std']:.4f}" if r["cv_macro_f1_mean"] is not None else "—"
        md_lines.append(
            f"| `{r['method']}` | {r['training_data']} | {cv_str} | {r['test_accuracy']:.4f} | "
            f"{r['test_macro_f1']:.4f} | {r['en_f1']:.4f} | {r['hi_f1']:.4f} | {r['mr_f1']:.4f} | "
            f"{r['hinglish_f1']:.4f} | {r['marathi_roman_f1']:.4f} | {r['unclassified_count']} |"
        )

    md_lines.extend(["", "## Romanized Normalization Ablation", ""])
    md_lines.extend(norm_ablation_lines)

    md_lines.extend([
        "",
        f"## Per-Class Precision / Recall / F1 (`{best_name}` on Held-Out Test)",
        "",
        "| Department | Precision | Recall | F1 | Support |",
        "| :--- | ---: | ---: | ---: | ---: |",
    ])
    for lbl in LABELS:
        c = per_class_all[best_name][lbl]
        md_lines.append(f"| `{lbl}` | {c['precision']:.4f} | {c['recall']:.4f} | {c['f1']:.4f} | {c['support']} |")

    # Confusion Matrix & Misclassified Drainage Analysis for saved CV model
    best_preds = test_preds_by_method[best_name]
    best_confs = test_confs_by_method[best_name]
    y_true = h_test["department_label"].tolist()
    cm_best = cms[best_name]

    md_lines.extend([
        "",
        f"## Confusion Matrix (`{best_name}` on Held-Out Test, n=53)",
        "",
        "| True \\ Predicted | drainage | roads_potholes | solid_waste | streetlights | water_supply |",
        "| :--- | ---: | ---: | ---: | ---: | ---: |",
    ])
    for r_idx, lbl in enumerate(LABELS):
        vals = " | ".join(str(int(cm_best[r_idx, c_idx])) for c_idx in range(len(LABELS)))
        md_lines.append(f"| `{lbl}` | {vals} |")

    drain_misses = []
    for i, row in h_test.iterrows():
        if row["department_label"] == "drainage" and best_preds[i] != "drainage":
            drain_misses.append((row["id"], row["language"], row["text"], best_preds[i], round(best_confs[i], 3)))

    md_lines.extend([
        "",
        f"## Misclassified `drainage` Test Complaints (`{best_name}`: {len(drain_misses)} missed of {sum(1 for x in y_true if x == 'drainage')})",
        "",
        "| ID | Lang | Text | Predicted | Confidence |",
        "| :--- | :--- | :--- | :--- | ---: |",
    ])
    for cid, clang, ctxt, cpred, cconf in drain_misses:
        clean_t = str(ctxt).replace("|", "/")
        md_lines.append(f"| {cid} | {clang} | {clean_t} | `{cpred}` | {cconf:.3f} |")

    # Cascade Evaluation: rules alone vs trained model alone vs cascade (rules first, model only when rules return None)
    cascade_preds = [
        rp if rp != "unclassified" else mp
        for rp, mp in zip(rule_preds, best_preds)
    ]

    def _coverage_stats(label: str, plist: list[str]) -> dict[str, Any]:
        answered_idx = [i for i, p in enumerate(plist) if p != "unclassified"]
        cov = len(answered_idx) / max(1, len(y_true))
        ans_acc = (
            sum(1 for i in answered_idx if plist[i] == y_true[i]) / len(answered_idx)
            if answered_idx
            else 0.0
        )
        overall_acc = sum(1 for i in range(len(y_true)) if plist[i] == y_true[i]) / max(1, len(y_true))
        mf1 = float(f1_score(y_true, plist, labels=LABELS, average="macro", zero_division=0))
        return {
            "strategy": label,
            "answered": len(answered_idx),
            "total": len(y_true),
            "coverage": round(cov, 4),
            "accuracy_on_answered": round(ans_acc, 4),
            "overall_accuracy": round(overall_acc, 4),
            "overall_macro_f1": round(mf1, 4),
        }

    cascade_rows = [
        _coverage_stats("rules_only", rule_preds),
        _coverage_stats(f"model_only ({best_name})", best_preds),
        _coverage_stats(f"cascade_rules_then_{best_name}", cascade_preds),
    ]
    pd.DataFrame(cascade_rows).to_csv(EVAL_DIR / "classifier_cascade_results.csv", index=False)

    md_lines.extend([
        "",
        "## Cascade Evaluation (Rules First vs Trained Model vs Cascade)",
        "",
        "| Strategy | Answered / Total | Coverage | Accuracy on Answered | Overall Accuracy | Overall Macro-F1 |",
        "| :--- | ---: | ---: | ---: | ---: | ---: |",
    ])
    for cr in cascade_rows:
        md_lines.append(
            f"| `{cr['strategy']}` | {cr['answered']}/{cr['total']} | {cr['coverage']:.1%} | "
            f"{cr['accuracy_on_answered']:.4f} | {cr['overall_accuracy']:.4f} | {cr['overall_macro_f1']:.4f} |"
        )

    # Low-confidence queue (Coverage vs Accuracy across thresholds)
    cov_rows: list[dict[str, Any]] = []
    for th in (0.35, 0.45, 0.55, 0.65, 0.75, 0.85):
        kept_idx = [i for i, c in enumerate(best_confs) if c >= th]
        flagged_n = len(y_true) - len(kept_idx)
        kept_acc = (
            sum(1 for i in kept_idx if best_preds[i] == y_true[i]) / len(kept_idx)
            if kept_idx
            else 0.0
        )
        cov_rows.append({
            "confidence_threshold": th,
            "flagged_needs_review": flagged_n,
            "unflagged_count": len(kept_idx),
            "coverage": round(len(kept_idx) / max(1, len(y_true)), 4),
            "unflagged_accuracy": round(kept_acc, 4),
        })
    pd.DataFrame(cov_rows).to_csv(EVAL_DIR / "classifier_coverage.csv", index=False)

    md_lines.extend([
        "",
        f"## Low-Confidence Queue: Coverage vs Accuracy (`{best_name}`, n=53)",
        "",
        "| Threshold | Flagged `needs_review` | Unflagged | Auto-Routed Coverage | Unflagged Accuracy |",
        "| ---: | ---: | ---: | ---: | ---: |",
    ])
    for cvr in cov_rows:
        md_lines.append(
            f"| {cvr['confidence_threshold']:.2f} | {cvr['flagged_needs_review']} | {cvr['unflagged_count']} | "
            f"{cvr['coverage']:.1%} | {cvr['unflagged_accuracy']:.4f} |"
        )

    md_lines.extend([
        "",
        "## Statistical Note",
        "",
        "- Because the held-out human test set has **`n=53` rows drawn from ~20 scenario groups**, small accuracy differences (`~2–10` percentage points, i.e., `1–5` test rows) are within sampling noise and **cannot reliably rank models against one another**. Accordingly, deployment model selection remains strictly anchored to **5-fold cross-validation (`linearsvc_norm`)** and is never switched based on test-set scores.",
    ])

    (EVAL_DIR / "classifier_summary.md").write_text("\n".join(md_lines) + "\n", encoding="utf-8")
    print(f"Saved model: {model_path} ({best_name})")
    print((EVAL_DIR / "classifier_summary.md").read_text(encoding="utf-8"))


if __name__ == "__main__":
    asyncio.run(main())
