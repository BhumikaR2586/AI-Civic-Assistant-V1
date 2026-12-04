# Duplicate Complaint Detection Summary (`DRAFT` datasets, text-grouped 5-fold CV)

- **Split / leakage guard:** `StratifiedGroupKFold(n_splits=5)` grouped by connected components of normalized `text_a`/`text_b` (`99` independent text groups across `100` pairs) so the same complaint text never appears in both train and test folds.
- **Threshold note:** Precision-Recall thresholds are selected **in-sample** on OOF probabilities (`100` pairs) and require external validation on unseen pairs.

| Dataset | Method | Precision | Recall | F1 | PR-AUC | Threshold |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| `v1_original` | `rule_same_topic_250m` | 0.6567 | 0.8800 | 0.7521 | — | dist<=250 & topic_match |
| `v1_original` | `distance_only_logreg` | 0.7937 | 1.0000 | 0.8850 | 0.5982 | 0.6133 (in-sample PR) |
| `v1_original` | `tfidf_cosine_only` | 0.6727 | 0.7400 | 0.7048 | 0.5655 | 0.4899 (in-sample PR) |
| `v1_original` | `embedding_cosine_only` | 0.9375 | 0.9000 | 0.9184 | 0.9659 | 0.6668 (in-sample PR) |
| `v1_original` | `combined_logreg` | 0.9167 | 0.8800 | 0.8980 | 0.8467 | 0.5686 (in-sample PR) |
| `v1_original` | `combined_rf` | 0.9800 | 0.9800 | 0.9800 | 0.9985 | 0.5713 (in-sample PR) |
| `v2_boundary_balanced` | `rule_same_topic_250m` | 0.6418 | 0.8600 | 0.7350 | — | dist<=250 & topic_match |
| `v2_boundary_balanced` | `distance_only_logreg` | 0.7042 | 1.0000 | 0.8264 | 0.5202 | 0.3899 (in-sample PR) |
| `v2_boundary_balanced` | `tfidf_cosine_only` | 0.6167 | 0.7400 | 0.6727 | 0.5602 | 0.4912 (in-sample PR) |
| `v2_boundary_balanced` | `embedding_cosine_only` | 0.9375 | 0.9000 | 0.9184 | 0.9625 | 0.6609 (in-sample PR) |
| `v2_boundary_balanced` | `combined_logreg` | 0.7458 | 0.8800 | 0.8073 | 0.7639 | 0.4306 (in-sample PR) |
| `v2_boundary_balanced` | `combined_rf` | 0.8846 | 0.9200 | 0.9020 | 0.9487 | 0.5139 (in-sample PR) |

## Learned Model Weights & Threshold Choice (`v2_boundary_balanced`)

- **Selected model (by text-grouped 5-fold CV PR-AUC):** `combined_rf` (in-sample PR threshold = **`0.5139`**).
- **Logistic Regression standardized coefficients (`log1p(distance_m)`, `tfidf_cosine`, `topic_match`):** `{'log1p_distance_m': -1.4854, 'tfidf_cosine': 0.6136, 'topic_match': 0.8746}` (intercept=`-0.1392`)
- **Logistic Regression raw feature weights:** `{'log1p_distance_m': -0.921153, 'tfidf_cosine': 3.451328, 'topic_match': 1.993883}`
- **Random Forest feature importances:** `{'distance_m': 0.5818, 'tfidf_cosine': 0.3186, 'topic_match': 0.0996}`
