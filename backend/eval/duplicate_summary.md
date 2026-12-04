# Duplicate Complaint Detection Summary (`DRAFT` dataset, n=100 pairs)

| Method | Precision | Recall | F1 | PR-AUC | Threshold |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `rule_same_topic_250m` | 0.6418 | 0.8600 | 0.7350 | — | dist<=250 & topic_match |
| `distance_only_logreg` | 0.6957 | 0.9600 | 0.8067 | 0.5261 | 0.3969 |
| `tfidf_cosine_only` | 0.6429 | 0.7200 | 0.6792 | 0.5521 | 0.4968 |
| `combined_logreg` | 0.7593 | 0.8200 | 0.7885 | 0.7878 | 0.4808 |
| `combined_rf` | 0.8475 | 1.0000 | 0.9174 | 0.9505 | 0.3462 |

## Learned Model Weights & Threshold Choice

- **Selected model (by 5-fold CV PR-AUC):** `combined_rf` (decision threshold = **`0.3462`** from OOF PR curve maximizing F1).
- **Logistic Regression standardized coefficients (`log1p(distance_m)`, `tfidf_cosine`, `topic_match`):** `{'log1p_distance_m': -1.4854, 'tfidf_cosine': 0.6136, 'topic_match': 0.8746}` (intercept=`-0.1392`)
- **Logistic Regression raw feature weights:** `{'log1p_distance_m': -0.921153, 'tfidf_cosine': 3.451328, 'topic_match': 1.993883}`
- **Random Forest feature importances:** `{'distance_m': 0.5818, 'tfidf_cosine': 0.3186, 'topic_match': 0.0996}`
