"""Safe joblib loader & explainable predictor for trained complaint classifiers."""

from dataclasses import dataclass
import json
import logging
from pathlib import Path
from typing import Any

import joblib
import numpy as np

logger = logging.getLogger("app.complaint_classifier")


@dataclass(frozen=True)
class ClassifierPrediction:
    category_id: str
    confidence: float
    top_terms: list[str]
    model_version: str


def _extract_linear_weights(clf: Any, class_idx: int) -> np.ndarray | None:
    """Return 1D feature weight vector for `class_idx` across LogisticRegression, CalibratedSVC, or ComplementNB."""
    # CalibratedClassifierCV wrapping LinearSVC or LogisticRegression
    if hasattr(clf, "calibrated_classifiers_") and clf.calibrated_classifiers_:
        weights: list[np.ndarray] = []
        for cc in clf.calibrated_classifiers_:
            base = getattr(cc, "estimator", None) or getattr(cc, "base_estimator", None)
            if base is not None and hasattr(base, "coef_"):
                w = np.asarray(base.coef_, dtype=np.float64)
                if w.ndim == 2 and class_idx < w.shape[0]:
                    weights.append(w[class_idx])
        if weights:
            return np.mean(weights, axis=0)
    if hasattr(clf, "coef_"):
        w = np.asarray(clf.coef_, dtype=np.float64)
        if w.ndim == 2 and class_idx < w.shape[0]:
            return w[class_idx]
    if hasattr(clf, "feature_log_prob_"):
        # ComplementNB stores log probs; larger weight or lower negative weight means stronger class evidence
        lp = np.asarray(clf.feature_log_prob_, dtype=np.float64)
        if lp.ndim == 2 and class_idx < lp.shape[0]:
            other = np.delete(lp, class_idx, axis=0).mean(axis=0) if lp.shape[0] > 1 else 0.0
            return lp[class_idx] - other
    return None


class TrainedComplaintClassifier:
    """Loads the offline scikit-learn complaint classifier safely if present."""

    def __init__(
        self,
        model_path: Path,
        meta_path: Path | None = None,
        *,
        default_threshold: float = 0.45,
    ):
        self.model_path = model_path
        self.meta_path = meta_path or model_path.with_name("complaint_classifier_meta.json")
        self._pipeline: Any = None
        self.meta: dict[str, Any] = {}
        self.model_version = "unavailable"
        self.confidence_threshold = default_threshold
        self._load_safe()

    @property
    def is_available(self) -> bool:
        return self._pipeline is not None

    def _load_safe(self) -> None:
        if not self.model_path.is_file():
            logger.warning("Trained complaint classifier not found at %s; falling back to Gemini/rules.", self.model_path)
            return
        try:
            self._pipeline = joblib.load(self.model_path)
            if self.meta_path.is_file():
                self.meta = json.loads(self.meta_path.read_text(encoding="utf-8"))
                self.model_version = str(self.meta.get("model_version", "1.0.0"))
                if isinstance(self.meta.get("recommended_confidence_threshold"), (int, float)):
                    self.confidence_threshold = float(self.meta["recommended_confidence_threshold"])
            else:
                self.model_version = "1.0.0"
        except Exception as exc:
            logger.warning("Failed to load complaint classifier %s (%s); continuing without it.", self.model_path, exc)
            self._pipeline = None
            self.meta = {}
            self.model_version = "unavailable"

    def _top_contributing_terms(self, text: str, class_idx: int, *, top_n: int = 5) -> list[str]:
        if self._pipeline is None or not hasattr(self._pipeline, "named_steps"):
            return []
        features = self._pipeline.named_steps.get("features")
        clf = self._pipeline.named_steps.get("clf")
        if features is None or clf is None:
            return []

        x_vec = features.transform([text])
        if x_vec.nnz == 0:
            return []

        weights = _extract_linear_weights(clf, class_idx)
        if weights is None:
            return []

        # Inspect word vectorizer slice first so UI displays clean human-readable terms
        word_vec = None
        if hasattr(features, "transformer_list"):
            for name, trans in features.transformer_list:
                if name == "word":
                    word_vec = trans
                    break

        feature_names = features.get_feature_names_out()
        row = x_vec.tocoo()
        word_terms: list[tuple[float, str]] = []
        char_terms: list[tuple[float, str]] = []
        for col, val in zip(row.col, row.data):
            contrib = float(val * weights[col])
            if contrib <= 0:
                continue
            fname = str(feature_names[col])
            if fname.startswith("word__"):
                word_terms.append((contrib, fname[6:]))
            elif fname.startswith("char__"):
                tok = fname[6:].strip()
                if len(tok) >= 3:
                    char_terms.append((contrib, tok))

        word_terms.sort(key=lambda item: item[0], reverse=True)
        picked = [term for _, term in word_terms[:top_n]]
        if len(picked) < 2 and word_vec is not None:
            # Fallback to normalized char stems only when word features are too sparse
            char_terms.sort(key=lambda item: item[0], reverse=True)
            for _, tok in char_terms:
                if tok not in picked:
                    picked.append(tok)
                if len(picked) >= min(3, top_n):
                    break
        return picked

    def predict(self, text: str) -> ClassifierPrediction | None:
        if self._pipeline is None or not text.strip():
            return None
        features = self._pipeline.named_steps.get("features")
        if features is not None and features.transform([text]).nnz == 0:
            return None

        probs = self._pipeline.predict_proba([text])[0]
        classes = list(self._pipeline.classes_)
        best_idx = int(np.argmax(probs))
        conf = float(probs[best_idx])
        top_terms = self._top_contributing_terms(text, best_idx, top_n=4)
        return ClassifierPrediction(
            category_id=str(classes[best_idx]),
            confidence=round(conf, 4),
            top_terms=top_terms,
            model_version=self.model_version,
        )
