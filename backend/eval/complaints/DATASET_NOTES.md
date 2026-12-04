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
   - Companion original snapshot preserved at `duplicate_pairs_v1_original.csv` (`v1`, commit `58fe3a4`).
   - **Why `duplicate_pairs.csv` (`v2`) was refined from `v1`:** In `v1`, all 50 duplicate pairs had coordinates within `~20–65m` (`0.0002–0.0004°`) while all same-topic hard negatives were `~150–220m` (`0.0014°`) apart, allowing a pure distance rule (`<90m`) to achieve near-perfect separation without using text similarity. In `v2`, 16 boundary pairs were adjusted so 8 true duplicates span `110–160m` (`D003`, `D004`, `D011`, `D012`, `D020`, `D021`, `D035`, `D036`: same street/block issue reported from two nearby points) and 8 same-topic hard negatives sit `30–50m` apart (`D051–D055`, `D061–D063`: distinct issues within the same department on the same block). Both `v1` and `v2` are evaluated side-by-side in `evaluate_duplicates.py`.
   - Columns: `pair_id, text_a, lat_a, lng_a, text_b, lat_b, lng_b, is_duplicate`
   - Note: Evaluation folds in `evaluate_duplicates.py` group pairs by connected text components so the same complaint sentence never appears in both train and test folds. Decision thresholds selected from OOF Precision-Recall curves are **in-sample** on these 100 pairs.

## Leak-Free Split Protocol

`StratifiedGroupShuffleSplit` (implemented via `StratifiedGroupKFold(n_splits=3)` fold 0 on `human_written.csv` grouped by `human_groups.json`) holds out **~1/3 (~52–56 rows)** of the human-written complaints as the fixed **human-only test set**, preserving class balance while guaranteeing that parallel translations of any scenario appear only in train or only in test.
- **Train split (CV):** Remaining ~2/3 human rows + (in augmented experiments) all `175` `synthetic.csv` rows, evaluated with **`StratifiedGroupKFold(n_splits=5)`** on the training data (where synthetic rows each have a unique group ID `syn:<id>`).
- **Final Held-Out Test:** Evaluated **once** on the held-out human-only test fold (~52–56 rows).
