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
