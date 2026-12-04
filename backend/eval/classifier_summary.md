# Complaint Classifier Evaluation Summary

- **Human dataset:** `160` rows (`107` train, `53` held-out test via `StratifiedGroupKFold(n_splits=3, random_state=42)` grouped by semantic translation ID `human_groups.json` so near-identical parallel sentences never cross splits).
- **Synthetic training augmentation (`DRAFT`):** `175` rows (`source="synthetic"`, never mixed into test).
- **Model selected for deployment (chosen by 5-fold CV Macro-F1 on training set only):** `linearsvc_norm` (CV Macro-F1=`0.7500`) saved to `backend/app/models/complaint_classifier.joblib`.

## Held-Out Human Test Set Comparison (`n=53`)

| Method | Train Data | 5-Fold CV Macro-F1 | Test Acc | Test Macro-F1 | en F1 | hi F1 | mr F1 | hinglish F1 | marathi_roman F1 | Unclassified |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `rule_based` | handwritten rules | — | 0.7547 | 0.7667 | 0.8236 | 0.6667 | 0.7333 | 0.6933 | 0.6167 | 9 |
| `logreg_human_only_raw` | human_train (n=107) | 0.3490 ± 0.1658 | 0.6038 | 0.5802 | 0.6171 | 0.3667 | 0.7200 | 0.4667 | 0.7000 | 0 |
| `logreg_raw` | human_train+synthetic (n=282) | 0.7312 ± 0.0523 | 0.8491 | 0.8442 | 0.8510 | 0.8933 | 0.8933 | 0.8933 | 0.6667 | 0 |
| `logreg_norm` | human_train+synthetic (n=282) | 0.7309 ± 0.0407 | 0.8302 | 0.8243 | 0.8510 | 0.7933 | 0.8933 | 0.8933 | 0.6167 | 0 |
| `linearsvc_raw` | human_train+synthetic (n=282) | 0.7353 ± 0.0394 | 0.8113 | 0.8112 | 0.8183 | 0.7933 | 0.8933 | 0.8933 | 0.6167 | 0 |
| `linearsvc_norm` | human_train+synthetic (n=282) | 0.7500 ± 0.0305 | 0.8302 | 0.8344 | 0.8596 | 0.7933 | 0.8933 | 0.8933 | 0.6167 | 0 |
| `complement_nb_raw` | human_train+synthetic (n=282) | 0.7054 ± 0.0515 | 0.8302 | 0.8318 | 0.8692 | 0.7667 | 0.8933 | 0.8933 | 0.6167 | 0 |
| `complement_nb_norm` | human_train+synthetic (n=282) | 0.7155 ± 0.0481 | 0.8113 | 0.8160 | 0.8338 | 0.7667 | 0.8933 | 0.8933 | 0.6167 | 0 |
| `gemini_analyzer` | zero-shot prompt | — | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 0 |
| `embedding_logreg` | human_train+synthetic (gemini-embedding-001) | 0.9626 ± 0.0342 | 0.9057 | 0.9089 | 0.9418 | 0.8933 | 0.8933 | 0.8933 | 0.8667 | 0 |

## Romanized Normalization Ablation

- `logreg_raw`: 5-fold CV Macro-F1=`0.7312 ± 0.0523`, Romanized CV F1=`0.7307`, Test Macro-F1=`0.8442`, Test Hinglish F1=`0.8933`, Test Marathi-Roman F1=`0.6667`
- `logreg_norm`: 5-fold CV Macro-F1=`0.7309 ± 0.0407`, Romanized CV F1=`0.7754`, Test Macro-F1=`0.8243`, Test Hinglish F1=`0.8933`, Test Marathi-Roman F1=`0.6167`
- `linearsvc_raw`: 5-fold CV Macro-F1=`0.7353 ± 0.0394`, Romanized CV F1=`0.7103`, Test Macro-F1=`0.8112`, Test Hinglish F1=`0.8933`, Test Marathi-Roman F1=`0.6167`
- `linearsvc_norm`: 5-fold CV Macro-F1=`0.7500 ± 0.0305`, Romanized CV F1=`0.7839`, Test Macro-F1=`0.8344`, Test Hinglish F1=`0.8933`, Test Marathi-Roman F1=`0.6167`
- `complement_nb_raw`: 5-fold CV Macro-F1=`0.7054 ± 0.0515`, Romanized CV F1=`0.6778`, Test Macro-F1=`0.8318`, Test Hinglish F1=`0.8933`, Test Marathi-Roman F1=`0.6167`
- `complement_nb_norm`: 5-fold CV Macro-F1=`0.7155 ± 0.0481`, Romanized CV F1=`0.7605`, Test Macro-F1=`0.8160`, Test Hinglish F1=`0.8933`, Test Marathi-Roman F1=`0.6167`

## Per-Class Precision / Recall / F1 (`linearsvc_norm` on Held-Out Test)

| Department | Precision | Recall | F1 | Support |
| :--- | ---: | ---: | ---: | ---: |
| `drainage` | 0.7143 | 0.4545 | 0.5556 | 11 |
| `roads_potholes` | 0.7222 | 1.0000 | 0.8387 | 13 |
| `solid_waste` | 0.9231 | 0.8571 | 0.8889 | 14 |
| `streetlights` | 1.0000 | 1.0000 | 1.0000 | 6 |
| `water_supply` | 0.8889 | 0.8889 | 0.8889 | 9 |

## Confusion Matrix (`linearsvc_norm` on Held-Out Test, n=53)

| True \ Predicted | drainage | roads_potholes | solid_waste | streetlights | water_supply |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `drainage` | 5 | 5 | 0 | 0 | 1 |
| `roads_potholes` | 0 | 13 | 0 | 0 | 0 |
| `solid_waste` | 2 | 0 | 12 | 0 | 0 |
| `streetlights` | 0 | 0 | 0 | 6 | 0 |
| `water_supply` | 0 | 0 | 1 | 0 | 8 |

## Misclassified `drainage` Test Complaints (`linearsvc_norm`: 6 missed of 11)

| ID | Lang | Text | Predicted | Confidence |
| :--- | :--- | :--- | :--- | ---: |
| C80100 | hi | फुटपाथ के पास नाली का ढक्कन टूटा हुआ है। | `roads_potholes` | 0.618 |
| C88575 | marathi_roman | Building baherchya nalya madhun khup durgandhi yete. | `water_supply` | 0.402 |
| C17519 | en | The drain cover is broken and the opening is exposed on the footpath. | `roads_potholes` | 0.592 |
| C36150 | hinglish | Footpath ke paas gutter ka cover toot gaya hai. | `roads_potholes` | 0.786 |
| C38205 | marathi_roman | Footpath javalchya gatarch zakan tutla aahe. | `roads_potholes` | 0.586 |
| C58827 | mr | फुटपाथजवळच्या गटाराचं झाकण तुटलं आहे. | `roads_potholes` | 0.623 |

## Cascade Evaluation (Rules First vs Trained Model vs Cascade)

| Strategy | Answered / Total | Coverage | Accuracy on Answered | Overall Accuracy | Overall Macro-F1 |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `rules_only` | 44/53 | 83.0% | 0.9091 | 0.7547 | 0.7667 |
| `model_only (linearsvc_norm)` | 53/53 | 100.0% | 0.8302 | 0.8302 | 0.8344 |
| `cascade_rules_then_linearsvc_norm` | 53/53 | 100.0% | 0.8868 | 0.8868 | 0.8934 |

## Low-Confidence Queue: Coverage vs Accuracy (`linearsvc_norm`, n=53)

| Threshold | Flagged `needs_review` | Unflagged | Auto-Routed Coverage | Unflagged Accuracy |
| ---: | ---: | ---: | ---: | ---: |
| 0.35 | 2 | 51 | 96.2% | 0.8431 |
| 0.45 | 6 | 47 | 88.7% | 0.8723 |
| 0.55 | 13 | 40 | 75.5% | 0.8500 |
| 0.65 | 20 | 33 | 62.3% | 0.9394 |
| 0.75 | 29 | 24 | 45.3% | 0.9167 |
| 0.85 | 44 | 9 | 17.0% | 1.0000 |

## Statistical Note

- Because the held-out human test set has **`n=53` rows drawn from ~20 scenario groups**, small accuracy differences (`~2–10` percentage points, i.e., `1–5` test rows) are within sampling noise and **cannot reliably rank models against one another**. Accordingly, deployment model selection remains strictly anchored to **5-fold cross-validation (`linearsvc_norm`)** and is never switched based on test-set scores.
