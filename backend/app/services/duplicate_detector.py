"""Safe joblib loader & ML duplicate-probability scorer for nearby complaints."""

import json
import logging
import math
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

logger = logging.getLogger("app.duplicate_detector")


def build_pair_features(
    distance_m: float,
    text_cos: float,
    topic_match: float,
    *,
    use_log_distance: bool = True,
) -> list[float]:
    dist_feat = math.log1p(max(0.0, float(distance_m))) if use_log_distance else float(distance_m)
    return [dist_feat, float(text_cos), float(topic_match)]


class TrainedDuplicateDetector:
    """Computes P(duplicate) from distance, TF-IDF cosine similarity, and topic match."""

    def __init__(
        self,
        model_path: Path,
        meta_path: Path | None = None,
        *,
        default_threshold: float = 0.50,
    ):
        self.model_path = model_path
        self.meta_path = meta_path or model_path.with_name("duplicate_detector_meta.json")
        self._bundle: dict[str, Any] | None = None
        self.meta: dict[str, Any] = {}
        self.decision_threshold = default_threshold
        self.use_log_distance = True
        self._load_safe()

    @property
    def is_available(self) -> bool:
        return self._bundle is not None

    def _load_safe(self) -> None:
        if not self.model_path.is_file():
            logger.warning("Duplicate detector model not found at %s; using distance+topic fallback.", self.model_path)
            return
        try:
            bundle = joblib.load(self.model_path)
            if not isinstance(bundle, dict) or "vectorizer" not in bundle or "classifier" not in bundle:
                raise ValueError("Invalid duplicate detector bundle format")
            self._bundle = bundle
            self.use_log_distance = bool(bundle.get("use_log_distance", True))
            if self.meta_path.is_file():
                self.meta = json.loads(self.meta_path.read_text(encoding="utf-8"))
                if isinstance(self.meta.get("decision_threshold"), (int, float)):
                    self.decision_threshold = float(self.meta["decision_threshold"])
        except Exception as exc:
            logger.warning("Failed to load duplicate detector %s (%s); continuing without it.", self.model_path, exc)
            self._bundle = None
            self.meta = {}

    def score_pair(
        self,
        text_a: str,
        topic_a: str | None,
        text_b: str,
        topic_b: str | None,
        distance_m: float,
    ) -> float | None:
        if self._bundle is None:
            return None
        vec = self._bundle["vectorizer"]
        clf = self._bundle["classifier"]
        va = vec.transform([text_a or ""])
        vb = vec.transform([text_b or ""])
        text_cos = float(cosine_similarity(va, vb)[0, 0]) if (va.nnz > 0 and vb.nnz > 0) else 0.0
        topic_match = 1.0 if (topic_a and topic_b and topic_a == topic_b) else 0.0
        feats = build_pair_features(
            distance_m,
            text_cos,
            topic_match,
            use_log_distance=self.use_log_distance,
        )
        X = np.array([feats], dtype=np.float64)
        prob = float(clf.predict_proba(X)[0, 1])
        return round(prob, 4)
