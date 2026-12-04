# Complaint Evaluation & Training Datasets (`backend/eval/complaints/`)

> **Status:** `synthetic.csv`, `human_groups.json`, and `duplicate_pairs.csv` are marked **DRAFT** for manual review. `human_written.csv` contains the 160 human-written multilingual complaints supplied by the project author.

## Files

1. **`human_written.csv`** (`160` rows, `source="human"`):
   - Columns: `id, text, language, department_label, source`
   - Languages: `en` (67), `mr` (24), `marathi_roman` (24), `hinglish` (23), `hi` (22).
   - Departments: `solid_waste` (42), `roads_potholes` (38), `drainage` (33), `water_supply` (27), `streetlights` (20).
   - **Strict rule:** The final held-out **test set contains ONLY `human_written.csv` rows**. Never mix synthetic rows into test sets.
2. **`human_groups.json`** (`160` entries):
   - Maps each `human_written.csv` ID to an underlying semantic `text_group` (61 distinct scenario groups) so parallel translations across `en`/`hi`/`mr`/`hinglish`/`marathi_roman` never split across train and test.
3. **`synthetic.csv`** (`175` rows, `source="synthetic"`, `35` per department, `DRAFT`):
   - Distinct, non-templated complaints across `en`, `hi`, `mr`, `hinglish`, and `marathi_roman`, including ambiguous boundary cases (e.g. garbage dumped in a storm drain, potholes invisible due to broken streetlights), spelling errors (`streatlight`, `garbge`, `potehole`, `watr`, `nhai`), and Mumbai landmarks. Used for **training augmentation only**.
4. **`duplicate_pairs.csv`** (`100` pairs: `50` duplicates, `50` non-duplicates, `DRAFT`):
   - Columns: `pair_id, text_a, lat_a, lng_a, text_b, lat_b, lng_b, is_duplicate`
   - `D001–D050` (`is_duplicate=1`): nearby duplicates (`~20–60m`), including cross-lingual and paraphrased hard positives (`D006–D010`, `D019`, `D021–D023`, `D027`, `D030`, `D034`, `D041–D042`).
   - `D051–D100` (`is_duplicate=0`): hard negatives including same-department issues ~`150–220m` apart referring to different problems (`D051–D055`, `D061–D068`, `D076–D080`, `D085–D088`, `D091–D096`), cross-topic complaints at almost the same coordinate (`D056–D060`, `D069`, `D081–D083`, `D097–D100`), and similar complaints kilometres apart (`D071–D075`).

## Leak-Free Split Protocol

`StratifiedGroupShuffleSplit` (implemented via `StratifiedGroupKFold(n_splits=3)` fold 0 on `human_written.csv` grouped by `human_groups.json`) holds out **~1/3 (~52–56 rows)** of the human-written complaints as the fixed **human-only test set**, preserving class balance while guaranteeing that parallel translations of any scenario appear only in train or only in test.
- **Train split (CV):** Remaining ~2/3 human rows + (in augmented experiments) all `175` `synthetic.csv` rows, evaluated with **`StratifiedGroupKFold(n_splits=5)`** on the training data (where synthetic rows each have a unique group ID `syn:<id>`).
- **Final Held-Out Test:** Evaluated **once** on the held-out human-only test fold (~52–56 rows).
