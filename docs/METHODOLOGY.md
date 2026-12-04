# Methodology, Experimental Results & Limitations

> **Project:** Mumbai Civic & Document AI Assistant (`mumbai-civic-assistant`)  
> **Scope of this document:** Datasets, train/test split protocol, trained complaint classification, learned duplicate detection, officer feedback loop, analytics/DBSCAN clustering, reproducibility commands (Windows PowerShell), and honest limitations.

---

## 1. Datasets (`backend/eval/complaints/`)

1. **`human_written.csv` (`160` rows, `source="human"`)**:
   - **Departments (5):** `solid_waste` (`42`), `roads_potholes` (`38`), `drainage` (`33`), `water_supply` (`27`), `streetlights` (`20`).
   - **Languages (5):** English `en` (`67`), Marathi Devanagari `mr` (`24`), Romanized Marathi `marathi_roman` (`24`), Hinglish `hinglish` (`23`), Hindi Devanagari `hi` (`22`).
2. **`human_groups.json` (`62` semantic scenario groups across `160` human rows)**:
   - Several complaints in `human_written.csv` are parallel translations of the same scenario across scripts (e.g. a broken footpath drain cover in `en`, `hi`, `mr`, `hinglish`, `marathi_roman`). Mapping all `160` IDs to semantic `text_group` keys prevents cross-lingual data leakage.
   - **Leak-free split:** `StratifiedGroupKFold(n_splits=3, shuffle=True, random_state=42)` on `human_written.csv` grouped by `human_groups.json` produces **`107` human train rows** and **`53` held-out human test rows** (`0` shared groups). Test composition: `solid_waste=14, roads_potholes=13, drainage=11, water_supply=9, streetlights=6`; `en=22, hi=8, hinglish=8, mr=8, marathi_roman=7`.
3. **`synthetic.csv` (`175` rows, `source="synthetic"`, `DRAFT`)**:
   - Handcrafted diverse Mumbai complaints (`35` per department) spanning all 5 languages/scripts, mixed multi-topic boundary cases (e.g. garbage inside drains, unlit potholes), and real spelling mistakes (`streatlight`, `garbge`, `potehole`, `watr`, `nhai`).
   - **Strict rule:** Synthetic rows augment **training only** (`107 human + 175 synthetic = 282`), never the held-out test set.
4. **`duplicate_pairs_v1_original.csv` & `duplicate_pairs.csv` (`100` pairs each: `50` duplicate, `50` non-duplicate, `DRAFT`)**:
   - Originally (`v1`), duplicate coordinates fell within `~20–65m` while same-topic hard negatives fell within `~150–220m`. To prevent a pure `<90m` distance shortcut from hiding text signal, `16` boundary pairs were adjusted in `v2` (`duplicate_pairs.csv`) so 8 true duplicates span `110–160m` (`D003–D004`, `D011–D012`, `D020–D021`, `D035–D036`) and 8 same-topic hard negatives sit `30–50m` apart (`D051–D055`, `D061–D063`). Both `v1` and `v2` are reported side-by-side.
   - **Split / leakage guard:** Duplicate CV uses `StratifiedGroupKFold(n_splits=5)` grouped by connected components of normalized `text_a`/`text_b` (`99` independent text groups) so identical sentences never cross train/test folds.

---

## 2. Complaint Classification (`evaluate_classifier.py`)

### 2.1 Feature Pipeline & Normalizer
- **Features:** `FeatureUnion` of word 1–2 n-grams (`token_pattern` preserving Devanagari combining matras `\u0900-\u097F`) and `char_wb` 3–5 n-grams with sublinear TF scaling.
- **Romanized Text Normalizer (`normalize_complaint_text`):** NFKC Unicode normalization, lowercasing, punctuation stripping without clipping Devanagari vowel signs, a general variant/typo table (e.g. `streatlight`→`streetlight`, `potehole`→`pothole`, `khadda`/`gaddha`→`khadda`), and repeated-vowel collapsing (`aa`→`a`, `ee`→`i`, `oo`→`u`) on unmapped ASCII words.
- **Model selection rule:** Models were compared with 5-fold `StratifiedGroupKFold` on training data (`n=282`), choosing **`linearsvc_norm`** (`CalibratedClassifierCV(LinearSVC)` with Platt sigmoid calibration, CV Macro-F1 = **`0.7500 ± 0.0305`**). Model choice was **not** switched based on held-out test scores.

### 2.2 Held-Out Human Test Results (`n=53`)

| Method | Training Data | 5-Fold CV Macro-F1 | Test Acc | Test Macro-F1 | en F1 | hi F1 | mr F1 | hinglish F1 | marathi_roman F1 |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `rule_based` | handwritten rules (9 unclassified) | — | 0.7547 | 0.7667 | 0.8236 | 0.6667 | 0.7333 | 0.6933 | 0.6167 |
| `logreg_human_only_raw` | `human_train` (`n=107`) | 0.3490 ± 0.1658 | 0.6038 | 0.5802 | 0.6171 | 0.3667 | 0.7200 | 0.4667 | 0.7000 |
| `logreg_raw` | `human_train+synthetic` (`n=282`) | 0.7312 ± 0.0523 | 0.8491 | 0.8442 | 0.8510 | 0.8933 | 0.8933 | 0.8933 | 0.6667 |
| `logreg_norm` | `human_train+synthetic` (`n=282`) | 0.7309 ± 0.0407 | 0.8302 | 0.8243 | 0.8510 | 0.7933 | 0.8933 | 0.8933 | 0.6167 |
| `linearsvc_raw` | `human_train+synthetic` (`n=282`) | 0.7353 ± 0.0394 | 0.8113 | 0.8112 | 0.8183 | 0.7933 | 0.8933 | 0.8933 | 0.6167 |
| **`linearsvc_norm`** (saved) | `human_train+synthetic` (`n=282`) | **0.7500 ± 0.0305** | **0.8302** | **0.8344** | 0.8596 | 0.7933 | 0.8933 | 0.8933 | 0.6167 |
| `complement_nb_raw` | `human_train+synthetic` (`n=282`) | 0.7054 ± 0.0515 | 0.8302 | 0.8318 | 0.8692 | 0.7667 | 0.8933 | 0.8933 | 0.6167 |
| `complement_nb_norm` | `human_train+synthetic` (`n=282`) | 0.7155 ± 0.0481 | 0.8113 | 0.8160 | 0.8338 | 0.7667 | 0.8933 | 0.8933 | 0.6167 |
| `embedding_logreg` (cached) | `gemini-embedding-001` (`n=282`) | **0.9626 ± 0.0342** | **0.9057** | **0.9089** | 0.9418 | 0.8933 | 0.8933 | 0.8933 | **0.8667** |
| `gemini_analyzer` (cached) | zero-shot `gemini-3.5-flash-lite` | — | **1.0000** | **1.0000** | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 |

- **Romanized normalization takeaway:** Normalization improved Romanized 5-fold CV F1 (`linearsvc`: `0.7103` → `0.7839`; `logreg`: `0.7307` → `0.7754`), though on the small held-out `n=53` set `logreg_raw` scored slightly higher than `logreg_norm` (`0.8442` vs `0.8243`).
- **Drainage error analysis (`linearsvc_norm`):** `drainage` had `0.7143` precision and `0.4545` recall (`5/11` correct, `6` missed). **5 of the 6 misses** (`C80100`, `C17519`, `C36150`, `C38205`, `C58827`) were parallel translations of *"drain cover broken on footpath"* predicted as `roads_potholes` (`footpath` feature bias); the remaining miss (`C88575`, Romanized Marathi) was predicted `water_supply` at low confidence (`0.402`).
- **Statistical caveat:** With **`n=53` test rows from ~20 scenario groups**, differences under `~10` percentage points (`1–5` examples) lie within sampling variance and cannot reliably rank TF-IDF variants against each other.

### 2.3 Cascade & Low-Confidence Review Queue (`n=53`)

1. **Cascade (`rules_only` → fallback `linearsvc_norm` for unclassified inputs):**
   - `rules_only`: `44/53` (`83.0%` coverage), **`0.9091` accuracy on answered**, `0.7547` overall accuracy, `0.7667` Macro-F1.
   - `model_only (linearsvc_norm)`: `53/53` (`100%` coverage), `0.8302` overall accuracy, `0.8344` Macro-F1.
   - `cascade_rules_then_linearsvc_norm`: `53/53` (`100%` coverage), **`0.8868` overall accuracy**, **`0.8934` Macro-F1**.
   - Production `/api/v1/complaints/analyze` runs: **trained model (if confident `>= 0.45`) → Gemini (if key valid) → keyword rules** (guarded against non-complaint queries such as *"birth certificate"*).
2. **Low-confidence review sweep (`linearsvc_norm`, `needs_review` queue):**

| Confidence Threshold | Flagged `needs_review` | Unflagged (`coverage`) | Unflagged Accuracy |
| ---: | ---: | ---: | ---: |
| 0.35 | 2 | 51 (`96.2%`) | 0.8431 |
| **0.45** *(configured)* | **6** | **47 (`88.7%`)** | **0.8723** |
| 0.55 | 13 | 40 (`75.5%`) | 0.8500 |
| 0.65 | 20 | 33 (`62.3%`) | 0.9394 |
| 0.75 | 29 | 24 (`45.3%`) | 0.9167 |
| 0.85 | 44 | 9 (`17.0%`) | 1.0000 |

---

## 3. Learned Duplicate Detection (`evaluate_duplicates.py`)

Features for each complaint pair: `distance_m` (`log1p(distance_m)` for Logistic Regression), TF-IDF cosine similarity (fitted on complaint training corpus), and classifier `topic_match` (`0`/`1`). Evaluated with **text-grouped 5-fold CV** (`99` groups across `100` pairs):

| Dataset | Method | Precision | Recall | F1 | PR-AUC | Threshold |
| :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| `v1_original` | `rule_same_topic_250m` | 0.6567 | 0.8800 | 0.7521 | — | `dist<=250 & topic_match` |
| `v1_original` | `distance_only_logreg` | 0.7937 | 1.0000 | 0.8850 | 0.5982 | `0.6133` *(in-sample PR)* |
| `v1_original` | `tfidf_cosine_only` | 0.6727 | 0.7400 | 0.7048 | 0.5655 | `0.4899` *(in-sample PR)* |
| `v1_original` | `embedding_cosine_only` *(cached)* | 0.9375 | 0.9000 | 0.9184 | 0.9659 | `0.6668` *(in-sample PR)* |
| `v1_original` | `combined_logreg` | 0.9167 | 0.8800 | 0.8980 | 0.8467 | `0.5686` *(in-sample PR)* |
| `v1_original` | `combined_rf` | 0.9800 | 0.9800 | 0.9800 | 0.9985 | `0.5713` *(in-sample PR)* |
| `v2_boundary_balanced` | `rule_same_topic_250m` | 0.6418 | 0.8600 | 0.7350 | — | `dist<=250 & topic_match` |
| `v2_boundary_balanced` | `distance_only_logreg` | 0.7042 | 1.0000 | 0.8264 | 0.5202 | `0.3899` *(in-sample PR)* |
| `v2_boundary_balanced` | `tfidf_cosine_only` | 0.6167 | 0.7400 | 0.6727 | 0.5602 | `0.4912` *(in-sample PR)* |
| `v2_boundary_balanced` | `embedding_cosine_only` *(cached)* | **0.9375** | 0.9000 | **0.9184** | **0.9625** | `0.6609` *(in-sample PR)* |
| `v2_boundary_balanced` | `combined_logreg` | 0.7458 | 0.8800 | 0.8073 | 0.7639 | `0.4306` *(in-sample PR)* |
| `v2_boundary_balanced` | **`combined_rf`** *(saved offline model)* | **0.8846** | **0.9200** | **0.9020** | **0.9487** | **`0.5139` *(in-sample PR)*** |

- **Learned Logistic Regression standardized weights (`v2`):** `log1p_distance_m = -1.4854`, `tfidf_cosine = +0.6136`, `topic_match = +0.8746` (`intercept = -0.1392`).
- **Random Forest feature importances (`v2`):** `distance_m = 0.5818`, `tfidf_cosine = 0.3186`, `topic_match = 0.0996`.
- **In-sample calibration notice:** All duplicate decision thresholds (`0.5139`, `0.4306`, `0.6609`, etc.) were selected from OOF Precision-Recall curves over the `100` `DRAFT` pairs rather than an unseen held-out pair set.

---

## 4. Officer Feedback Loop, Schema Extensions & Analytics

- **Idempotent DB Schema (`ensure_schema_columns()` + `Base.metadata.create_all()`):**
  - `complaints`: added `upvotes`, `linked_to_complaint_id`, `predicted_topic_id`, `prediction_confidence`, `needs_review`.
  - `complaint_corrections`: logs department reassignments (`original_department_id`, `corrected_department_id`, `corrected_by_user_id`, `corrected_by_name`, `text_snapshot`, `language`); `text_snapshot` is exposed **strictly on authenticated officer/admin endpoints** (`/api/v1/officer/corrections`) and never on public `/complaints` or `/track`.
- **Analytics & DBSCAN Hotspots (`GET /api/v1/officer/analytics`):** Computes ward counts, status breakdown, avg/median resolution hours per department, linked-duplicate counts, and Haversine `DBSCAN` spatial clusters (`eps=500m`, `min_samples=2`). When demo rows are present (`includes_demo_data=true`), the UI prominently warns that metrics and clusters do not reflect real citizen complaint traffic.

---

## 5. Reproducibility Commands (Windows PowerShell)

All Python commands run from `backend/` using the project `.venv`:

```powershell
cd backend

# 1. Offline classifier evaluation + model export (no Gemini key required)
..\.venv\Scripts\python.exe -u scripts\evaluate_classifier.py

# 2. Offline duplicate evaluation + PR curves + model export (no Gemini key required)
..\.venv\Scripts\python.exe -u scripts\evaluate_duplicates.py

# 3. Optional: Paced & cached Gemini / gemini-embedding-001 benchmarks (requires GEMINI_API_KEY)
..\.venv\Scripts\python.exe -u scripts\evaluate_classifier_gemini.py
..\.venv\Scripts\python.exe -u scripts\evaluate_duplicates_gemini.py

# 4. Officer correction retraining check (compares before/after on held-out n=53 human test set)
..\.venv\Scripts\python.exe -u scripts\retrain_from_corrections.py

# 5. Chatbot evaluation (held-out frozen evaluation template)
..\.venv\Scripts\python.exe -u scripts\evaluate_chatbot.py
..\.venv\Scripts\python.exe -u scripts\evaluate_chatbot.py --frozen --questions eval\questions_heldout.json

# 6. Full automated test suite
..\.venv\Scripts\pytest.exe tests
```

Frontend verification from repository root:
```powershell
npm run typecheck
npm run build
```

---

## 6. Limitations

1. **Small self-built datasets (`DRAFT`):** `human_written.csv` has `160` rows (`~62` scenario groups; `53` test rows across ~20 groups) and `duplicate_pairs.csv` has `100` self-constructed `DRAFT` pairs. Real BMC complaint phrasing, abbreviations, and code-mixing may vary more widely.
2. **Five departments only:** The complaint classifier predicts exclusively among `solid_waste`, `roads_potholes`, `drainage`, `water_supply`, and `streetlights`. Non-civic queries rely on a pre-classifier keyword guard and confidence thresholding.
3. **In-sample threshold selection:** Both the duplicate PR threshold (`0.5139`), the low-confidence `needs_review` operating point (`0.45`), and chatbot RAG retrieval thresholds (`0.50` / `0.27`) were calibrated on the project's evaluation datasets and need unseen held-out validation (`questions_heldout.json`, real officer labels).
4. **Simulated officer portal & seeded demo traffic:** No real municipal citizen traffic has used the portal yet. Any analytics counts or `DBSCAN` clusters shown on seeded data illustrate software behaviour rather than Mumbai civic trends, and no predictive demand model is trained on seeded rows.
5. **Cross-lingual gap in TF-IDF:** Offline TF-IDF models achieve `0.6167` F1 on held-out `marathi_roman` vs `0.8667` with `gemini-embedding-001` (`embedding_logreg`) and `1.0000` with zero-shot `gemini-3.5-flash-lite`, because unseen Romanized spelling variants lack lexical overlap when Gemini is unavailable.
