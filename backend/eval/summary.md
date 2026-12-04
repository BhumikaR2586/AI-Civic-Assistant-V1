# Chatbot Evaluation Summary (questions.json)

- Dataset status: **DRAFT** (50 main questions, 5 complaint pre-route questions)
- Hybrid refusal score threshold used: **0.5** (IN-SAMPLE calibrated on this set)
  - In-sample hybrid score range: in-scope min=`0.531`, median=`0.706`; out-of-scope max=`0.584`, median=`0.386` (in-sample separation accuracy=`96.0%`)
- Lexical-only (`GEMINI_API_KEY` unset) threshold check at `0.15` (in-sample): out-of-scope refusal acc=`30.0%`, in-scope false-refusal rate=`0.0%` (in-scope min=`0.275`, median=`0.597`; out-of-scope max=`0.519`, median=`0.246`; best in-sample lexical threshold=`0.3` at `92.0%`)
- Charts generated (matplotlib): **Yes (backend/eval/charts/*.png)**

## Setup Comparison

| Setup | Recall@3 | MRR | OOS Refusal Acc | In-Scope False-Refusal Rate | Raw Figures Not Found in Sources (%) | Final Unverified Fee (%) | Avg Latency (ms) | Avg TTFT (ms) | Models Used |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| gemini_no_retrieval | — | — | 100.0% | 7.5% | 13.5% | 5.4% | 2498.1 | — | `gemini-3.5-flash-lite:50` |
| rule_based | — | — | 80.0% | 0.0% | 0.0% | 0.0% | 2.9 | — | `rule_based:50` |
| vector_only | 1.000 | 0.975 | 100.0% | 0.0% | 0.0% | 0.0% | 3206.2 | — | `gemini-3.5-flash:3, gemini-3.5-flash-lite:43, guard_refusal:3, retrieval_refusal:1` |
| lexical_only | 1.000 | 0.963 | 100.0% | 0.0% | 0.0% | 0.0% | 2746.1 | — | `gemini-3.5-flash-lite:43, gemini-3.5-flash:2, retrieval_refusal:2, guard_refusal:3` |
| hybrid | 1.000 | 0.988 | 90.0% | 0.0% | 0.0% | 0.0% | 4304.1 | 4007.2 | `gemini-3.5-flash-lite:23, gemini-3.5-flash:4, rule_based:14, retrieval_refusal:6, guard_refusal:3` |

## Hybrid Latency Stage Breakdown (Answered Queries)

| Stage | Mean (ms) | Median (ms) |
| :--- | ---: | ---: |
| rewrite_ms | 1610.8 | 0.0 |
| embed_ms | 559.8 | 561.8 |
| retrieval_ms | 634.7 | 642.9 |
| ttft_ms | 4812.1 | 1631.6 |
| total_ms | 5174.2 | 2203.4 |

## Hybrid Weighting Sweep

| Cosine Weight | Lexical Weight | Recall@3 | MRR |
| ---: | ---: | ---: | ---: |
| 0.8 | 0.2 | 1.0000 | 0.9708 |
| 0.7 | 0.3 | 1.0000 | 0.9708 |
| 0.6 | 0.4 | 1.0000 | 0.9708 |
| 0.5 | 0.5 | 1.0000 | 0.9708 |
| 0.4 | 0.6 | 1.0000 | 0.9708 |
| 0.2 | 0.8 | 1.0000 | 0.9583 |

**Best weighting on this set:** `0.8 cosine / 0.2 lexical` (Recall@3=1.0000, MRR=0.9708).

## Complaint Pre-Routing (Reported Separately)

Correctly pre-routed: **5/5**

| ID | Expected Topic | Actual Intent | Actual Topic | Correct | Latency (ms) |
| :--- | :--- | :--- | :--- | :--- | ---: |
| C01 | roads_potholes | complaint | roads_potholes | True | 1.2 |
| C02 | solid_waste | complaint | solid_waste | True | 1.7 |
| C03 | drainage | complaint | drainage | True | 2.0 |
| C04 | water_supply | complaint | water_supply | True | 1.5 |
| C05 | streetlights | complaint | streetlights | True | 4.2 |
