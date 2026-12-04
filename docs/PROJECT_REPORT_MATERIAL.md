# Mumbai Civic & Document AI Assistant — Factual Project Report Material

> **Document Purpose:** Verified, factual engineering reference material for preparing a final-year academic project report on `mumbai-civic-assistant` (**Mumbai Civic & Document AI Assistant**). Every architectural detail, database column, file path, test count, and experimental table below is taken directly from the repository code, configuration, git history, and committed evaluation outputs as of commit `7a71ef9`. Where evidence is not present in the repository, it is explicitly marked `NOT AVAILABLE: <what you need to provide>`.

---

## Metadata & Report Identification

| Item | Verified Status |
| :--- | :--- |
| **Project Name** | Mumbai Civic & Document AI Assistant (`mumbai-civic-assistant`) |
| **Application Version** | `0.1.0` (`backend/app/config.py`, `package.json`) |
| **Student Author(s) / Roll Numbers** | NOT AVAILABLE: provide author name(s) and university roll/seat number(s) |
| **Institution / Department / Guide** | NOT AVAILABLE: provide college, university, department, and project guide name |
| **Academic Year / Submission Term** | NOT AVAILABLE: provide academic year and semester |

---

## 1. Project Overview

### 1.1 Problem Statement
Indian urban citizens—particularly residents of Mumbai served by the Brihanmumbai Municipal Corporation (BMC)—navigate fragmented, portal-specific workflows across central government portals (UIDAI for Aadhaar, Income Tax/Protean/UTIITSL for PAN, Passport Seva, ECI, Parivahan, DigiLocker), Maharashtra state portals (Aaple Sarkar), and municipal systems (BMC portals and helpline `1916`). Citizens often struggle with:
1. Finding accurate required documents, fees, and portal URLs in English, Hindi, or Marathi without falling for unofficial third-party sites.
2. Knowing whether a query is informational (e.g., how to apply for a PAN card) or an actionable municipal grievance (e.g., an overflowing drain or pothole) that needs routing to a BMC engineering department.
3. Reporting civic faults with accurate geolocation, checking whether neighbours already reported the same issue, and tracking repair progress.
4. On the administrative side, department officers need a single triaged queue with automatic complaint routing, duplicate merging, Service-Level Agreement (SLA) breach visibility, and hotspot analysis rather than manually sorting unlabelled multilingual free-text complaints.

### 1.2 Objectives
1. Provide a curated, domain-allow-listed **Document & Service Guides Directory** covering Central India IDs, Maharashtra state certificates, and Mumbai BMC services in English (`en`), Marathi (`mr`), and Hindi (`hi`).
2. Build a grounded, multilingual **Hybrid RAG Chatbot** (`/ask` and `/ask/stream`) that retrieves verified catalog/markdown chunks, rewrites conversational follow-up queries, verifies generated numeric figures/fees against retrieved sources, blocks prompt injections and low-score out-of-scope queries, and falls back deterministically offline when an LLM API is unavailable.
3. Build a **Civic Complaint Registration & Tracking Portal** (`/complaints`, `/complaints/:id`) with an interactive Leaflet pin picker, approximate Mumbai ward detection (`24` wards), an offline multilingual TF-IDF complaint classifier (`5` BMC departments) paired with Gemini fallback and rule fallback, learned duplicate scoring within `250m`, and persistent one-vote-per-client **+1 Support** auto-escalation.
4. Build a role- and department-scoped **Officer Workbench** (`/officer`) featuring JWT authentication, SLA tracking, department reassignment audit logging (`complaint_corrections`), active-learning retrain evaluation (`retrain_from_corrections.py`), duplicate cluster linking, CSV export, live URL checking, and Haversine DBSCAN hotspot analytics.
5. Evaluate every AI/ML subsystem honestly using reproducible scripts, explicit `DRAFT`/in-sample disclosures, leak-free group splits, and automated tests.

### 1.3 Target Users
- **Citizens of Mumbai (and Indian document applicants):** Seeking step-by-step official document instructions in English, Hindi, or Marathi, or submitting and tracking local civic issues without mandatory login.
- **BMC Department Officers:** Department-scoped staff (`solid_waste`, `roads_potholes`, `drainage`, `water_supply`, `streetlights`) managing assigned queues, updating status/priority, linking duplicates, and correcting misrouted categories.
- **Civic Nodal Administrators (`admin` role):** Cross-department supervisors viewing system-wide queues, analytics, ward breakdowns, and hotspots.

### 1.4 Scope
- **In Scope:**
  - Read-only curated guidance across `15` official services (`6` BMC, `2` Maharashtra State, `7` Central Govt) and `4` Markdown guide files, strictly restricted to `13` allow-listed HTTPS domains.
  - Conversational multi-turn Q&A (`en`, `hi`, `mr`, plus Hinglish/Romanized Marathi understanding in complaint classification and chatbot retrieval stopwords).
  - Civic complaint filing, coordinate picking, automated ward tagging, 5-department ML routing (`solid_waste`, `roads_potholes`, `drainage`, `water_supply`, `streetlights`), duplicate similarity scoring, upvoting, and public status tracking by non-sequential reference ID.
  - Officer login, queue filtering, status/priority/assignee/department updates, duplicate cluster linking, analytics, and Haversine DBSCAN clustering.
- **Out of Scope:**
  - Direct submission of grievances or document applications into live BMC, Aaple Sarkar, UIDAI, Passport Seva, or Protean/UTIITSL backend servers.
  - Citizen user accounts, OTP/Aadhaar eKYC verification, or payment gateway integration.
  - Image/photo upload on complaints, push/SMS/email notifications to citizens.
  - Real-time automated web scraping of government portals (link verification uses explicit manual check metadata `checked_on` plus on-demand HTTP/robots probing via `check_sources.py` / `POST /api/v1/officer/sources/check`).
  - Official GIS polygon boundary shapefiles from BMC (ward lookup and UI overlays use centroid approximations and 7 coarse rectangular regional zones).

### 1.5 Independence Disclaimer
Every API metadata response (`/api/v1/meta`), health check (`independent_tool: true`), Ask response (`disclaimer`), complaint draft, and UI banner (`DisclaimerBanner.tsx`) includes or flags the text defined in `backend/app/config.py`:
> *"This is an independent guidance tool. It is NOT an official service of the Brihanmumbai Municipal Corporation or any government body. It does not submit complaints on your behalf. Always confirm information and submit complaints through official channels."*

---

## 2. Requirements

### 2.1 Functional Requirements
Derived directly from implemented routers (`backend/app/api/*.py`) and UI routes (`src/router/routes.tsx`):

| ID | Requirement | Implementing Files |
| :--- | :--- | :--- |
| FR-01 | Browse, search, and filter verified service guides across Central, Maharashtra, and BMC jurisdictions with documents, fees, timelines, steps, and official links. | `backend/app/api/topics.py`, `backend/app/data/services.yaml`, `src/pages/HomePage.tsx`, `src/components/ServiceGuideDetail.tsx` |
| FR-02 | Conduct multi-turn Q&A via REST (`POST /api/v1/ask`) and Server-Sent Events (`POST /api/v1/ask/stream`) with session persistence (`GET /api/v1/ask/history/{session_id}`). | `backend/app/api/ask.py`, `backend/app/services/gemini_ask.py`, `src/pages/AskPage.tsx` |
| FR-03 | Rewrite conversational follow-up queries into standalone search queries before retrieval, using Gemini when available or rule-based history topic/service appending offline. | `backend/app/services/gemini_ask.py` |
| FR-04 | Verify numeric figures, dates, and currency amounts in generated chatbot answers against retrieved chunks/service metadata; redact unverified fee figures and flag unverified other numbers. | `backend/app/services/verification.py`, `backend/app/services/gemini_ask.py` |
| FR-05 | Refuse prompt-injection attempts and low-relevance out-of-scope questions politely in the user's language (`en`, `hi`, `mr`), while pre-routing civic problems directly toward the complaint portal. | `backend/app/services/verification.py`, `backend/app/services/gemini_ask.py`, `backend/app/domain/matching.py` |
| FR-06 | Pre-analyze complaint text (`POST /api/v1/complaints/analyze`) to classify into one of 5 BMC departments, compute confidence, return top contributing terms, identify missing location/description, and generate editable official drafts (`POST /api/v1/complaints/draft`). | `backend/app/api/complaints.py`, `backend/app/services/gemini_complaints.py`, `backend/app/services/complaint_classifier.py`, `backend/app/services/rule_based.py` |
| FR-07 | Pick GPS or map coordinates, search addresses via Nominatim, detect duplicate open complaints within radius (default `200m` API / `250m` UI call) ranked by learned duplicate score, and submit complaints (`POST /api/v1/complaints`). | `backend/app/api/complaints.py`, `backend/app/services/complaint_store.py`, `backend/app/services/duplicate_detector.py`, `src/components/map/LocationPickerMap.tsx`, `src/pages/ComplaintPage.tsx` |
| FR-08 | Support public tracking by non-sequential reference number (`MCA-YYYY-XXXXXX`), one-vote-per-client/IP upvoting (`POST /api/v1/complaints/{id}/upvote`), and automatic priority escalation to `high` at `>= 5` citizen supports. | `backend/app/api/complaints.py`, `backend/app/services/complaint_store.py`, `src/pages/TrackComplaintPage.tsx` |
| FR-09 | Authenticate officers/admins (`POST /api/v1/auth/login`, `GET /api/v1/auth/me`) and enforce strict department isolation for `officer` accounts while permitting cross-department access for `admin`. | `backend/app/api/auth.py`, `backend/app/auth.py`, `backend/app/api/officer.py`, `src/pages/officer/OfficerLoginPage.tsx` |
| FR-10 | Allow officers to filter, view on a clustered map, export CSV, reassign departments (recording `complaint_corrections`), update status/priority/assignee, link/unlink duplicate complaints, run live URL checks, and inspect analytics + DBSCAN hotspots. | `backend/app/api/officer.py`, `src/pages/officer/OfficerDashboardPage.tsx`, `src/pages/officer/OfficerComplaintDetailPage.tsx`, `src/components/map/ComplaintsMapView.tsx` |
| FR-11 | Collect optional answer helpfulness feedback (`POST /api/v1/feedback`) and list trust/allow-listed source metadata (`GET /api/v1/meta`, `GET /api/v1/sources`). | `backend/app/api/feedback.py`, `backend/app/api/meta.py`, `src/pages/AboutPage.tsx` |

### 2.2 Non-Functional Requirements
- **Strict Grounding & URL Trust Boundary:** Every external link in catalogs must be `https://`, omit embedded credentials/non-443 ports, and match a host + path prefix in `sources.yaml` (`backend/app/domain/sources.py`). Unverified entries can be globally hidden via `ALLOW_UNVERIFIED_DATA=false`.
- **Offline & API-Fault Resilience:** All core APIs (`/ask`, `/complaints/analyze`, `/complaints/nearby`, `/complaints`, `/officer/*`) operate when `GEMINI_API_KEY` is unset or Gemini raises HTTP `404`/`429`/`503` errors by falling back to local joblib ML models (`linearsvc_norm`, `combined_rf`) and deterministic rules.
- **Startup Fail-Fast Validation:** Invalid YAML catalogs or disallowed URLs raise `ConfigurationError` at application creation (`create_app()`).
- **Privacy-Safe Structured Logging:** `JsonFormatter` logs JSON metadata (`request_id`, `method`, `path`, `status`, `duration_ms`, model/stage latencies) and intentionally omits HTTP request bodies and query strings (`backend/app/logging_config.py`, `backend/app/main.py`).
- **Response Latency & Startup Caching:** Document chunk embeddings (`gemini-embedding-001`) are SHA-256 cached to `.embedding_cache.json` on disk and warmed at startup so restarts avoid re-embedding unchanged chunks (`backend/app/rag/retriever.py`).
- **Validation & Security:** Passwords hashed via `bcrypt`; officer tokens signed with `HS256` JWT (default `480` min expiry); validation errors return structured JSON (`{"error": {"code", "message", "request_id", "details"}}`) without echoing submitted personal values (`backend/app/errors.py`).
- **Accessibility & Localization:** UI supports `en`, `hi`, and `mr` language switching with skip-to-content navigation (`SkipToContent.tsx`), mobile bottom navigation (`BottomNav.tsx`), and strict TypeScript checking (`tsc --noEmit`).

---

## 3. System Architecture

### 3.1 Component Architecture

```mermaid
flowchart LR
    Citizen["Citizen Browser (React 18 + Leaflet)"] -->|HTTP / SSE / JSON| API["FastAPI Backend (/api/v1)"]
    Officer["Officer Browser (JWT Bearer)"] -->|HTTP + Bearer Token| API

    subgraph BackendCore["Backend Core (backend/app/)"]
        MW["CORS + X-Request-ID Middleware"] --> Routers["API Routers (ask, complaints, officer, auth, topics, meta, feedback, health)"]
        Routers --> AskSvc["GeminiAskService (Rewrite, Verify, Refusal, Model Chain)"]
        AskSvc --> RAG["HybridRetriever (Lexical IDF + Disk-Cached Embeddings)"]
        AskSvc --> RuleAsk["RuleBasedAskService (Offline Fallback)"]
        Routers --> CompAna["GeminiComplaintAnalyzer (Cascade: LinearSVC -> Gemini -> Rules)"]
        Routers --> DupDet["TrainedDuplicateDetector (Random Forest + Haversine 250m)"]
        Routers --> Store["Complaint Store, Ward Lookup & SLA Engine"]
        Routers --> Auth["bcrypt + HS256 JWT + Dept Isolation"]
        Routers --> Analytics["Officer Analytics & Haversine DBSCAN"]
    end

    AskSvc -->|Persists Turns| DB[("PostgreSQL / SQLite via SQLAlchemy 2.0")]
    Store -->|Persists Complaints, Upvotes, Updates, Corrections| DB
    Auth -->|Reads Users & Depts| DB
    YAML["YAML Catalogs & Markdown Guides (backend/app/data/)"] --> RAG
    YAML --> AskSvc
    YAML --> CompAna
    Joblib["Saved ML Artifacts (backend/app/models/*.joblib)"] --> CompAna
    Joblib --> DupDet
    RAG -->|Optional API Calls| Gemini["Google Gemini API"]
    AskSvc -->|Optional API Calls| Gemini
    CompAna -->|Optional API Calls| Gemini
```

**Files involved:** `backend/app/main.py`, `backend/app/api/*.py`, `backend/app/services/*.py`, `backend/app/rag/retriever.py`, `backend/app/domain/*.py`, `backend/app/db/*.py`, `src/api/client.ts`.

### 3.2 Data Flow 1 — Chatbot Question (`/ask` or `/ask/stream`)
**What it does:** Answers citizen document/civic queries concisely with source citations, follow-up suggestions, and numeric fact checking, while saving conversation turns per session.
**Why it exists:** Prevents hallucinated government procedures/fees and supports multi-turn follow-ups without losing scope boundaries.
**Step-by-step:**
1. Client sends `POST /api/v1/ask` or `/api/v1/ask/stream` with `question`, optional `language`, `session_id`, and `history`.
2. Endpoint loads up to `8` prior turns from `chat_messages` if `history` is omitted (`backend/app/api/ask.py`).
3. `GeminiAskService` checks `is_prompt_injection(question)` (`verification.py`). If matched, returns immediate `unsupported_topic` refusal (`guard_refusal`).
4. If `GEMINI_API_KEY` is unset, delegates to deterministic `RuleBasedAskService` (`is_simplified=true`).
5. On `/ask/stream` (or `/ask` intent routing), checks `best_topic(..., complaint_only=True)` + `has_complaint_signal()` to pre-route civic grievances directly (`complaint_preroute`) so the UI offers **"Report & Pin on Map"**.
6. If history exists and `_looks_like_followup()` triggers, `_rewrite_followup()` generates a standalone search query (via Gemini model chain or rule-based service/topic suffixing).
7. `HybridRetriever.retrieve_with_scores(retrieval_query)` computes IDF-weighted lexical overlap + cosine similarity over `35` chunks (`0.6` semantic / `0.4` lexical default; lexical-only if embeddings unavailable).
8. If `top_score < score_threshold` (`0.50` hybrid / `0.27` lexical-only) AND neither keyword `best_topic` nor `_rank_services` matched, returns `retrieval_refusal` (`unsupported_topic`).
9. Otherwise builds prompt with top chunks (`k=6` on `/ask`, `k=5` on `/ask/stream`) and iterates `GEMINI_MODEL` + `GEMINI_FALLBACK_MODELS` on retryable errors (`404`, `429`, `500`, `502`, `503`, `504`). If all fail, uses `RuleBasedAskService`.
10. `verify_answer_numbers()` checks every fee/number/date against retrieved chunks + matched service catalog entry: unverified fees are redacted (`[unverified fee removed — check official portal]`) and other unmatched figures are flagged `(unverified)` with a `verification_note`.
11. User + assistant messages are saved to `chat_messages` and latency stage metrics (`rewrite_ms`, `embed_ms`, `retrieval_ms`, `ttft_ms`, `latency_ms`) are logged via `JsonFormatter`.

```mermaid
sequenceDiagram
    actor U as "Citizen (AskPage)"
    participant API as "FastAPI /ask/stream"
    participant Guard as "Injection & Complaint Pre-Check"
    participant RW as "Follow-Up Rewriter"
    participant RAG as "HybridRetriever (35 Chunks)"
    participant LLM as "Gemini Model Chain / Fallback"
    participant Ver as "Number & Fee Verifier"
    participant DB as "PostgreSQL / SQLite"

    U->>API: "POST /api/v1/ask/stream (question, session_id)"
    API->>DB: "Load recent ChatMessage history (if omitted)"
    API->>Guard: "Check prompt injection & complaint signal"
    alt "Injection detected"
        Guard-->>U: "Refusal response (guard_refusal)"
    else "Civic complaint detected"
        Guard-->>U: "Pre-routed complaint response + Map CTA"
    else "Informational query"
        API->>RW: "Rewrite follow-up if needed"
        RW->>RAG: "retrieve_with_scores(standalone_query)"
        alt "Score < threshold and no catalog match"
            RAG-->>U: "Out-of-scope refusal (retrieval_refusal)"
        else "Sufficient evidence"
            RAG->>LLM: "Stream grounded prompt (try primary then fallbacks)"
            alt "Gemini API quota/error"
                LLM->>LLM: "Fallback to RuleBasedAskService"
            end
            LLM->>Ver: "Check currency fees, numbers, and dates vs chunks"
            Ver-->>U: "SSE deltas + verified metadata"
            API->>DB: "Persist user & assistant ChatMessage rows"
        end
    end
```

### 3.3 Data Flow 2 — Complaint Submission (`/complaints`)
**What it does:** Helps citizens classify, geolocate, check duplicates, and file municipal complaints with a persistent tracking ID.
**Step-by-step:**
1. Citizen describes an issue on `ComplaintPage.tsx`; UI calls `POST /api/v1/complaints/analyze`.
2. `GeminiComplaintAnalyzer.analyze()` runs a non-complaint keyword guard (`"birth certificate"`, `"aadhaar"`, etc.), then cascades: offline `TrainedComplaintClassifier` (if confidence `>= 0.45`) -> Gemini JSON classifier (if key set) -> `RuleBasedComplaintService`. Returns `category_id`, `confidence`, `classification_source`, `explanation_terms`, and missing fields.
3. Citizen picks or searches coordinates in `LocationPickerMap.tsx` (Nominatim or browser GPS). Whenever lat/lng or topic changes, UI queries `GET /api/v1/complaints/nearby` (`radius_m=250`).
4. Backend filters open master complaints (`submitted`, `assigned`, `in_progress`, `linked_to_complaint_id IS NULL`) within Haversine radius, scores pairs using `TrainedDuplicateDetector.score_pair()`, and sorts highest similarity first so the citizen can click **+1 Support** (`POST /api/v1/complaints/{id}/upvote`) instead of creating a duplicate.
5. If submitting a new complaint (`POST /api/v1/complaints`), backend runs `TrainedComplaintClassifier` again on the final description to record `predicted_topic_id`, `prediction_confidence`, and `needs_review` (`confidence < 0.45`).
6. `complaint_store.create_complaint()` infers `ward` via `detect_ward()` (`24` Mumbai wards), generates a random cryptographic non-sequential reference (`MCA-YYYY-XXXXXX`), inserts `Complaint` + initial `"submitted"` `ComplaintUpdate`, and returns `ComplaintOut`.

```mermaid
sequenceDiagram
    actor C as "Citizen (ComplaintPage)"
    participant API as "FastAPI /complaints/*"
    participant Clf as "TrainedComplaintClassifier (LinearSVC)"
    participant Dup as "TrainedDuplicateDetector (Random Forest)"
    participant Ward as "Ward & Ref Engine"
    participant DB as "PostgreSQL / SQLite"

    C->>API: "POST /complaints/analyze (description, location)"
    API->>Clf: "Predict department & top contributing terms"
    alt "Confidence >= 0.45"
        Clf-->>C: "Category, confidence, explanation_terms (trained_model)"
    else "Low confidence or non-complaint fallback"
        API-->>C: "Gemini or RuleBasedComplaintService result"
    end
    C->>API: "GET /complaints/nearby (lat, lng, q, radius_m=250)"
    API->>DB: "Fetch open master complaints in radius"
    API->>Dup: "Score pairs (distance_m, TF-IDF cosine, topic_match)"
    Dup-->>C: "Sorted nearby complaints for optional +1 Support"
    C->>API: "POST /complaints (category_id, coords, description)"
    API->>Clf: "Tag predicted_topic_id, confidence, needs_review"
    API->>Ward: "detect_ward() + generate MCA-YYYY-XXXXXX"
    API->>DB: "Insert Complaint + initial ComplaintUpdate"
    API-->>C: "201 Created (tracking reference)"
```

### 3.4 Data Flow 3 — Officer Update & Feedback Loop (`/officer`)
**What it does:** Lets authenticated officers/admins inspect department queues, update case status/priority/assignment, link duplicates, and correct misclassified departments (capturing training feedback).
**Step-by-step:**
1. Officer logs in (`POST /api/v1/auth/login`) -> receives HS256 JWT.
2. Dashboard loads scoped summary stats, complaint table, map pins, and analytics (`GET /api/v1/officer/stats`, `/complaints`, `/complaints/map`, `/analytics`). Non-admin `officer` users are server-enforced to `user.department_id`.
3. When viewing a case (`/officer/complaints/:id`), officer can inspect nearby duplicate candidates (`radius_m=250`) and link/unlink duplicates (`POST`/`DELETE /api/v1/officer/complaints/{id}/link-duplicate`).
4. When submitting `PATCH /api/v1/officer/complaints/{id}`: if `department_id` changes, backend moves `complaint.department_id` and `topic_id`, clears mismatched `assigned_officer_id`, and inserts a `ComplaintCorrection` audit row storing `original_department_id` (`predicted_topic_id or old_dept`), `corrected_department_id`, officer identity, and `text_snapshot`. It also clears `needs_review = False`, updates `resolved_at` when transitioning to/from `resolved`, and appends a `ComplaintUpdate` audit row.
5. Offline, administrators can run `backend/scripts/retrain_from_corrections.py` to incorporate deduplicated DB corrections into `linearsvc_norm` while gating against held-out test leakage.

```mermaid
sequenceDiagram
    actor O as "Officer (Detail Page)"
    participant Auth as "JWT Guard & Dept Scope"
    participant API as "FastAPI /officer/complaints/{id}"
    participant DB as "PostgreSQL / SQLite"
    participant Retrain as "retrain_from_corrections.py"

    O->>API: "PATCH /officer/complaints/{id} (Bearer JWT)"
    API->>Auth: "Verify HS256 JWT + assert department match (or admin)"
    alt "Department changed"
        API->>DB: "Update department_id & topic_id + insert ComplaintCorrection"
    end
    API->>DB: "Update status, priority, resolved_at, needs_review=False"
    API->>DB: "Append ComplaintUpdate audit trail"
    API-->>O: "Updated ComplaintOut"
    Note over DB,Retrain: "Offline batch script reads ComplaintCorrection rows"
    Retrain->>DB: "Query officer-corrected descriptions & labels"
    Retrain->>Retrain: "Deduplicate, strip held-out texts, compare Before/After on n=53"
```

---

## 4. Technology Stack

Exact installed versions were verified in the active `.venv` Python environment and `package.json`.

| Layer | Tool / Library | Verified Version | Rationale in This Project |
| :--- | :--- | :--- | :--- |
| **Language (Backend)** | Python | `3.12.10` | Ecosystem support for FastAPI, scikit-learn, Google GenAI SDK, and typing. |
| **Web Framework** | FastAPI | `0.165.0` | Async SSE streaming (`/ask/stream`), automatic OpenAPI docs, Pydantic v2 dependency injection. |
| **ASGI Server** | Uvicorn | `0.55.0` | Standard ASGI server for running FastAPI in development and evaluation. |
| **Validation / Config** | Pydantic / pydantic-settings | `2.14.4` / `2.16.3` | Strict schema validation, `.env` binding, fail-fast YAML catalog verification. |
| **ORM / Database** | SQLAlchemy | `2.1.9` | Dual support for PostgreSQL (production/dev) and SQLite (tests/portable dev). |
| **DB Drivers** | `psycopg` / `aiosqlite` / `alembic` | `3.3.9` / `0.22.1` / `1.20.1` | PostgreSQL v3 driver (`psycopg[binary]`) and SQLite/migration tooling (`alembic` installed in venv; schema currently managed via `Base.metadata.create_all` + `ensure_schema_columns`). |
| **Auth & Crypto** | PyJWT / `bcrypt` | `2.15.1` / `5.1.0` | Stateless HS256 officer session tokens and salted password hashing (`bcrypt`). |
| **LLM & Embeddings SDK** | `google-genai` | `3.7.0` | Official SDK for Gemini text/JSON generation, streaming, and `gemini-embedding-001`. |
| **HTTP Client / YAML** | `httpx` / `PyYAML` | `0.29.0` / `6.0.4` | Async source URL/robots checks and human-editable civic data catalogs. |
| **ML & Data** | `scikit-learn`, `joblib`, `pandas`, `numpy` | `1.9.1`, `1.6.0`, `3.1.2`, `2.5.5` | Lightweight offline TF-IDF classifiers, Random Forest duplicate scoring, Platt scaling, Haversine DBSCAN clustering, and CSV dataset pipelines without needing heavy PyTorch GPU dependencies. |
| **Charting & Testing** | `matplotlib`, `pytest` | `3.11.2`, `9.2.0` | Automated generation of 8 PNG evaluation plots and 125 backend integration/unit tests. |
| **Language (Frontend)** | TypeScript | `^5.5.4` (locked/dev) | Compile-time API contract checking (`tsc --noEmit`). |
| **UI Framework** | React / React DOM | `^18.3.1` | Component UI with hooks for streaming chat state and interactive dashboards. |
| **Build Tool & CSS** | Vite / Tailwind CSS / PostCSS / Autoprefixer | `^5.4.6` / `^3.4.13` / `^8.4.47` / `^10.4.20` | Fast HMR bundling (`vite v5.4.21` built in `17.12s`) and utility-first responsive styling. |
| **Routing & Maps** | React Router DOM / Leaflet / `react-leaflet` / `leaflet.markercluster` | `^6.26.2` / `^1.9.4` / `^4.2.1` / `^2.0.0` | Client-side routing plus OpenStreetMap pin picker, marker clustering, ward GeoJSON overlay, and hotspot circles without paid Google Maps API billing. |

---

## 5. Database Design

Defined in `backend/app/db/models.py` across **9 SQLAlchemy ORM tables**.

### 5.1 Entity-Relationship Diagram

```mermaid
erDiagram
    DEPARTMENTS ||--o{ USERS : "employs"
    DEPARTMENTS ||--o{ COMPLAINTS : "receives"
    USERS ||--o{ COMPLAINTS : "assigned_to"
    COMPLAINTS ||--o{ COMPLAINTS : "linked_to_complaint_id"
    COMPLAINTS ||--o{ COMPLAINT_UPDATES : "has_history"
    COMPLAINTS ||--o{ COMPLAINT_UPVOTES : "has_votes"
    COMPLAINTS ||--o{ COMPLAINT_CORRECTIONS : "has_reassignments"
    USERS ||--o{ COMPLAINT_UPDATES : "actor_user_id"
    USERS ||--o{ COMPLAINT_CORRECTIONS : "corrected_by_user_id"
    CHAT_SESSIONS ||--o{ CHAT_MESSAGES : "contains"

    DEPARTMENTS {
        string id PK
        string name
        json names
        text description
    }
    USERS {
        int id PK
        string email UK
        string password_hash
        string full_name
        string role
        string department_id FK
        string ward
        boolean is_active
        datetime created_at
    }
    COMPLAINTS {
        int id PK
        string reference_no UK
        string topic_id
        string department_id FK
        string title
        text description
        string location_text
        string landmark
        string ward
        float latitude
        float longitude
        string status
        string priority
        int upvotes
        string language
        string citizen_name
        string citizen_contact
        int assigned_officer_id FK
        int linked_to_complaint_id FK
        string predicted_topic_id
        float prediction_confidence
        boolean needs_review
        boolean is_demo
        datetime created_at
        datetime updated_at
        datetime resolved_at
    }
    COMPLAINT_UPDATES {
        int id PK
        int complaint_id FK
        string actor_name
        string actor_role
        int actor_user_id FK
        string old_status
        string new_status
        text note
        datetime created_at
    }
    COMPLAINT_UPVOTES {
        int id PK
        int complaint_id FK
        string voter_key
        datetime created_at
    }
    COMPLAINT_CORRECTIONS {
        int id PK
        int complaint_id FK
        string original_department_id
        string corrected_department_id
        int corrected_by_user_id FK
        string corrected_by_name
        text text_snapshot
        string language
        datetime created_at
    }
    FEEDBACK_ENTRIES {
        int id PK
        string rating
        string request_id
        text comment
        datetime created_at
    }
    CHAT_SESSIONS {
        string id PK
        string language
        datetime created_at
        datetime updated_at
    }
    CHAT_MESSAGES {
        int id PK
        string session_id FK
        string role
        text content
        string intent
        string topic_id
        datetime created_at
    }
```

### 5.2 Table-by-Table Column Specification

1. **`departments`**
   - `id`: `String(64)` PK (`solid_waste`, `roads_potholes`, `drainage`, `water_supply`, `streetlights`)
   - `name`: `String(120)`, NOT NULL
   - `names`: `JSON`, NOT NULL, default `{}` (`mr`, `hi` translations)
   - `description`: `Text`, NOT NULL, default `""`
2. **`users`**
   - `id`: `Integer` PK autoincrement
   - `email`: `String(160)`, UNIQUE, indexed, NOT NULL
   - `password_hash`: `String(255)`, NOT NULL (`bcrypt` hash)
   - `full_name`: `String(120)`, NOT NULL
   - `role`: `String(32)`, NOT NULL, default `"officer"` (`officer` or `admin`)
   - `department_id`: `String(64)` FK -> `departments.id`, nullable, indexed (`NULL` for `admin`)
   - `ward`: `String(64)`, nullable
   - `is_active`: `Boolean`, NOT NULL, default `True`
   - `created_at`: `DateTime(timezone=True)`, NOT NULL
3. **`complaints`**
   - `id`: `Integer` PK autoincrement
   - `reference_no`: `String(32)`, UNIQUE, indexed, NOT NULL (`MCA-YYYY-XXXXXX`)
   - `topic_id`: `String(64)`, indexed, NOT NULL
   - `department_id`: `String(64)` FK -> `departments.id`, indexed, NOT NULL
   - `title`: `String(240)`, NOT NULL
   - `description`: `Text`, NOT NULL
   - `location_text`: `String(300)`, NOT NULL
   - `landmark`: `String(200)`, nullable
   - `ward`: `String(64)`, indexed, nullable
   - `latitude`: `Float`, nullable; `longitude`: `Float`, nullable
   - `status`: `String(32)`, indexed, NOT NULL, default `"submitted"` (`submitted`, `assigned`, `in_progress`, `resolved`, `rejected`)
   - `priority`: `String(16)`, indexed, NOT NULL, default `"medium"` (`low`, `medium`, `high`)
   - `upvotes`: `Integer`, NOT NULL, default `0`
   - `language`: `String(8)`, NOT NULL, default `"en"`
   - `citizen_name`: `String(120)`, nullable; `citizen_contact`: `String(120)`, nullable *(stored in DB, omitted from public `ComplaintOut`)*
   - `assigned_officer_id`: `Integer` FK -> `users.id`, indexed, nullable
   - `linked_to_complaint_id`: `Integer` FK -> `complaints.id`, indexed, nullable *(self-referencing duplicate master pointer)*
   - `predicted_topic_id`: `String(64)`, nullable
   - `prediction_confidence`: `Float`, nullable
   - `needs_review`: `Boolean`, NOT NULL, default `False`
   - `is_demo`: `Boolean`, NOT NULL, default `False`
   - `created_at`: `DateTime(timezone=True)`, NOT NULL; `updated_at`: `DateTime(timezone=True)`, NOT NULL; `resolved_at`: `DateTime(timezone=True)`, nullable
4. **`complaint_updates`**
   - `id`: `Integer` PK autoincrement
   - `complaint_id`: `Integer` FK -> `complaints.id` (`ondelete="CASCADE"`), indexed, NOT NULL
   - `actor_name`: `String(120)`, NOT NULL
   - `actor_role`: `String(32)`, NOT NULL (`citizen`, `officer`, `admin`, `system`)
   - `actor_user_id`: `Integer` FK -> `users.id`, nullable
   - `old_status`: `String(32)`, nullable
   - `new_status`: `String(32)`, NOT NULL
   - `note`: `Text`, NOT NULL, default `""`
   - `created_at`: `DateTime(timezone=True)`, NOT NULL
5. **`complaint_upvotes`**
   - `id`: `Integer` PK autoincrement
   - `complaint_id`: `Integer` FK -> `complaints.id` (`ondelete="CASCADE"`), indexed, NOT NULL
   - `voter_key`: `String(128)`, NOT NULL (`client:<X-Support-Client>` or `ip:<client_host>`)
   - `created_at`: `DateTime(timezone=True)`, NOT NULL
   - Constraint: `UniqueConstraint("complaint_id", "voter_key", name="uq_complaint_upvote_voter")`
6. **`complaint_corrections`**
   - `id`: `Integer` PK autoincrement
   - `complaint_id`: `Integer` FK -> `complaints.id` (`ondelete="CASCADE"`), indexed, NOT NULL
   - `original_department_id`: `String(64)`, NOT NULL
   - `corrected_department_id`: `String(64)`, NOT NULL
   - `corrected_by_user_id`: `Integer` FK -> `users.id`, nullable
   - `corrected_by_name`: `String(120)`, NOT NULL
   - `text_snapshot`: `Text`, NOT NULL, default `""`
   - `language`: `String(8)`, NOT NULL, default `"en"`
   - `created_at`: `DateTime(timezone=True)`, NOT NULL
7. **`feedback_entries`**
   - `id`: `Integer` PK autoincrement
   - `rating`: `String(16)`, NOT NULL (`helpful` | `not_helpful`)
   - `request_id`: `String(64)`, nullable
   - `comment`: `Text`, nullable
   - `created_at`: `DateTime(timezone=True)`, NOT NULL
8. **`chat_sessions`**
   - `id`: `String(64)` PK
   - `language`: `String(8)`, NOT NULL, default `"en"`
   - `created_at`, `updated_at`: `DateTime(timezone=True)`, NOT NULL
9. **`chat_messages`**
   - `id`: `Integer` PK autoincrement
   - `session_id`: `String(64)` FK -> `chat_sessions.id` (`ondelete="CASCADE"`), indexed, NOT NULL
   - `role`: `String(16)`, NOT NULL (`user` | `assistant`)
   - `content`: `Text`, NOT NULL
   - `intent`: `String(24)`, nullable
   - `topic_id`: `String(64)`, nullable
   - `created_at`: `DateTime(timezone=True)`, NOT NULL

### 5.3 Migrations Implemented
- On startup (when `AUTO_CREATE_TABLES=true`), `create_app()` executes `Base.metadata.create_all(bind=engine)` followed by idempotent `ensure_schema_columns(engine)` (`backend/app/db/base.py`) and `sync_departments()`.
- `ensure_schema_columns()` inspects `complaints` columns and issues `ALTER TABLE complaints ADD COLUMN ...` across both SQLite and PostgreSQL only when missing for:
  1. `upvotes INTEGER NOT NULL DEFAULT 0`
  2. `linked_to_complaint_id INTEGER REFERENCES complaints(id)`
  3. `predicted_topic_id VARCHAR(64)`
  4. `prediction_confidence FLOAT`
  5. `needs_review BOOLEAN NOT NULL DEFAULT FALSE`
- Note: Full versioned `alembic` migrations are not yet generated (`alembic` is installed in the environment, while DDL evolution currently uses `ensure_schema_columns()`).

---

## 6. Chatbot & Hybrid RAG Pipeline

### 6.1 Knowledge Base Contents
1. **Topics (`backend/app/data/topics.yaml`, `16` topics):**
   - `5` complaint-enabled BMC topics: `solid_waste`, `roads_potholes`, `drainage`, `water_supply`, `streetlights`.
   - `11` informational/document topics: `contacts_helplines`, `birth_death_certificates`, `marriage_registration`, `revenue_certificates`, `property_tax`, `licenses_permits`, `aadhaar_card`, `pan_card`, `passport`, `voter_id`, `driving_license`.
2. **Official Source Allow-List (`backend/app/data/sources.yaml`, `13` domain rules):**
   - **Verified (`8` Central rules, `verified: true`):** `uidai` (`uidai.gov.in`), `incometax` (`www.incometax.gov.in`), `protean_pan` (`www.onlineservices.nsdl.com`), `utiitsl_pan` (`www.pan.utiitsl.com`), `passport_seva` (`www.passportindia.gov.in`), `eci_voters` (`voters.eci.gov.in`), `parivahan` (`parivahan.gov.in`), `digilocker` (`www.digilocker.gov.in`).
   - **Pending manual verification (`5` Mumbai/Maharashtra rules, `verified: false`):** `bmc_portal` (`portal.mcgm.gov.in`), `bmc_main_site` (`www.mcgm.gov.in`), `aaple_sarkar` (`aaplesarkar.mahaonline.gov.in`), `mumbai_police` (`mumbaipolice.gov.in`), `mumbai_city_district` (`mumbaicity.gov.in`).
3. **Channels (`backend/app/data/channels.yaml`, `4` entries, all `verified: true`):**
   - `mybmc_whatsapp` (`MyBMC Assist (WhatsApp chatbot)`), `bmc_helpline_1916` (`BMC civic helpline`), `bmc_helpline_landline` (`BMC helpline (landline)`), `bmc_portal_web` (`MCGM / BMC portal`).
4. **Services Catalog (`backend/app/data/services.yaml`, `15` services, all `verified: true`):**

| Service ID | Topic | Jurisdiction | `checked_on` |
| :--- | :--- | :--- | :--- |
| `birth_death_certificate` | `birth_death_certificates` | `bmc` | `2026-11-15` |
| `marriage_registration` | `marriage_registration` | `bmc` | `2026-11-15` |
| `property_tax` | `property_tax` | `bmc` | `2026-11-15` |
| `water_connection_bills` | `water_supply` | `bmc` | `2026-11-15` |
| `trade_license` | `licenses_permits` | `bmc` | `2026-11-15` |
| `hawker_license` | `licenses_permits` | `bmc` | `2026-11-15` |
| `revenue_certificates` | `revenue_certificates` | `maharashtra` | `2026-11-15` |
| `shops_establishments` | `licenses_permits` | `maharashtra` | `2026-11-15` |
| `aadhaar_card` | `aadhaar_card` | `central` | `2026-11-20` |
| `pan_card` | `pan_card` | `central` | `2026-11-20` |
| `instant_epan` | `pan_card` | `central` | `2026-11-20` |
| `passport` | `passport` | `central` | `2026-11-20` |
| `voter_id` | `voter_id` | `central` | `2026-11-20` |
| `driving_license` | `driving_license` | `central` | `2026-11-20` |
| `digilocker` | `contacts_helplines` | `central` | `2026-11-20` |

5. **Markdown Guides (`backend/app/data/guides/*.md`, `4` files):** `aadhaar.md`, `central_ids_other.md`, `mumbai_and_maharashtra.md`, `pan_card.md`.

### 6.2 Chunking & Disk-Cached Retrieval (`backend/app/rag/retriever.py`)
- **Chunk Construction (`35` total chunks verified):**
  - `15` `service:<id>` chunks serialized directly from `services.yaml` (names, localized names/summaries, authority, URL, keywords, sub-services, required documents, fees, processing time, steps).
  - `20` `guide:<stem>:<idx>` chunks produced by splitting each Markdown file at `## ` headings (`mumbai_and_maharashtra`: `6`, `aadhaar`: `5`, `pan_card`: `5`, `central_ids_other`: `4`), inheriting the top `Source:` URL.
- **Lexical Tokenization & Scoring:**
  - Token regex `[\w\u0900-\u097F]+` preserves Devanagari combining marks (`matras`), removes English, Hinglish, and Marathi stopwords (e.g., `kaise`, `kya`, `banaye`, `sathi`, `क्या`, `कैसे`, `साठी`), and weights matched query tokens by corpus IDF ($\log((N+1)/(df+1))+1$) with a `0.5x` title match bonus normalized by `1.5 * q_weight_total`.
- **Embedding Cache & Startup Warm-Up:**
  - Chunks (title + up to `1500` chars) are keyed by `<embedding_model>:<sha256(model + \0 + text)>` in `backend/app/data/.embedding_cache.json` (using atomic `.tmp` rename). `HybridRetriever.warmup()` runs inside FastAPI `lifespan()` outside tests. Query embeddings use an in-memory cache capped at `512` entries.
- **Hybrid Scoring Weights:**
  - Runtime default in `retrieve_with_scores()`: `semantic_weight = 0.6` (`cosine` using `gemini-embedding-001`), `lexical_weight = 0.4`. Falls back cleanly to lexical-only (`1.0 * lex`) if `GEMINI_API_KEY` is unset or an embedding call fails. *(In Section 10, a weight sweep showed `0.8` cosine / `0.2` lexical tied with `0.6`/`0.4` at `Recall@3=1.0000`, `MRR=0.9708` on 40 in-scope questions.)*

### 6.3 Query Rewriting, Number Verification & Refusal Logic
- **Follow-Up Query Rewriting (`GeminiAskService._rewrite_followup`):**
  - Triggered when conversation history exists and `_looks_like_followup()` detects either no direct catalog/topic hit or short queries (`<= 10` words) with cues (`what about`, `fees`, `documents`, `iska`, `शुल्क`, `कागदपत्रे`, etc.).
  - With Gemini active, uses the last `4` turns at `temperature=0.0` to emit a single standalone search question; offline or if Gemini errors, `_rule_based_followup_rewrite()` scans recent history for the most recent service/topic name (or last user message) and appends it.
- **Number, Date & Fee Verification (`backend/app/services/verification.py`):**
  - `verify_answer_numbers(answer, source_corpus)` normalizes Devanagari digits (`०-९` -> `0-9`), strips URLs and numbered list prefixes (`1.`), expands hyphen ranges (`3-5` -> `3`, `5`), and checks currency/fee expressions (`₹`, `Rs.`, `INR`, fee context words), ISO/named dates, and all remaining numbers against the union of retrieved chunks, matched `ServiceInfo` fields, and matched `Channel`.
  - **Action:** Any unverified fee figure is **redacted inline** (`[unverified fee removed — check official portal]`); any other unmatched number/date is **tagged `(unverified)`** and surfaced in `AskResponse.verification_note` (localized in `en`/`hi`/`mr`).
- **Two-Layer Refusal Logic:**
  1. **Prompt Injection Guard (`is_prompt_injection`):** Regex patterns catch instruction overrides (`ignore instructions`, `system prompt`, `jailbreak`, `pretend`, `bypass rules`, `override`) and immediately return a safe scope refusal (`guard_refusal`).
  2. **Retrieval Score Gate:** Requires `top_score >= min_retrieval_score` (`0.50` when vectors are loaded; `0.27` when lexical-only) unless catalog/topic keyword matching finds a direct match; otherwise returns a localized out-of-scope refusal listing supported topics and 3 starter examples (`retrieval_refusal`).

### 6.4 Model Fallback Chain, Offline Fallback & Prompts
- **Model Fallback Chain (`GEMINI_MODEL` + `GEMINI_FALLBACK_MODELS`):**
  - Iterates configured models in order. On HTTP `404`, `429`, `500`, `502`, `503`, `504` (or rate-limit/quota strings), logs warning + `fallback_errors` trace dict (`model`, `status_code`, `error`) and tries the next model. Before falling back to `RuleBasedAskService` on `/ask/stream`, buffers stream output per attempt and commits to SSE streaming once the first chunk arrives.
  - Current defaults in `backend/app/config.py`: `gemini_model = "gemini-2.5-flash"`, `gemini_fallback_models = "gemini-3.5-flash-lite,gemini-3.5-flash"` (overridden at runtime by `backend/.env`).
- **Offline Fallback (`RuleBasedAskService`):**
  - Handles complaint pre-routing, direct service card synthesis (`en`/`hi`/`mr`), insufficient-evidence message, and unsupported-topic refusal (`0.0029s` average eval latency), setting `is_simplified=true`.
- **Prompt Summaries (no secrets):**
  1. **Follow-up rewrite prompt:** Instructs Gemini (`temp=0.0`) to rewrite the latest message into a standalone search question in the same language/service scope using the last `4` turns, outputting only the question.
  2. **Structured JSON Q&A prompt (`/ask`, `temp=0.2`):** Grounds Gemini on the `16` topic IDs, `15` catalog service IDs, last `8` turns, and top `6` retrieved chunks; asks strictly for JSON (`intent`, `status`, `topic_id`, `service_ids`, `answer`, `steps`, `follow_up_suggestions`) in target language `en`/`hi`/`mr` without inventing URLs or fees.
  3. **Streaming Markdown Q&A prompt (`/ask/stream`, `temp=0.2`):** Grounds Gemini on the last `8` turns and top `5` chunks; instructs concise Markdown answers focusing *only* on what the user asked (not dumping full document checklists unless requested), hiding chunk IDs, and responding in `en`/`hi`/`mr`.
- **Languages Supported:** Explicit UI & backend templates for **English (`en`)**, **Marathi Devanagari (`mr`)**, and **Hindi Devanagari (`hi`)**, with bilingual/Hinglish/Romanized stopword & normalizer coverage in retrieval and classification.

---

## 7. Complaint Module

### 7.1 Complaint Analysis & Submission Cascade
Implemented in `backend/app/services/gemini_complaints.py` and `backend/app/api/complaints.py`:
1. **Non-Complaint Guard (`analyze`):** If `best_topic(..., complaint_only=False)` matches an informational topic (e.g. `birth_death_certificates`, `aadhaar_card`) with `0` complaint-topic hits, skips the 5-class complaint ML model so document questions are never forced into civic departments.
2. **Cascade Priority Order (`/api/v1/complaints/analyze`):**
   - **Stage 1 — `TrainedComplaintClassifier` (`trained_model`):** Runs offline `complaint_classifier.joblib`. Accepted immediately when calibrated confidence `>= 0.45`, returning `category_id`, `confidence`, and `explanation_terms` (`top_n=5` positive linear contributing terms shown in the UI as `"Why this category"`).
   - **Stage 2 — `GeminiComplaintAnalyzer` (`gemini`):** Runs if Stage 1 skipped or fell below `0.45` and `GEMINI_API_KEY` is configured; extracts category JSON plus `location`, `landmark`, and `suggested_priority` (`temp=0.1`).
   - **Stage 3 — `RuleBasedComplaintService` (`rule_based`):** Runs if Gemini is unavailable or fails; performs bilingual keyword counting + heuristic high/low priority extraction.
3. **Final Submission Tagging (`POST /api/v1/complaints`):** Always runs `TrainedComplaintClassifier.predict(description)` to store `predicted_topic_id`, `prediction_confidence`, and `needs_review` (`confidence < 0.45` or unavailable) in the DB for officer triage. *(Note: the user's chosen/confirmed `category_id` remains the routed `department_id` unless later reassigned by an officer.)*

### 7.2 Classifier Architecture, Features & Selection Rationale (`backend/app/services/text_normalizer.py`, `evaluate_classifier.py`)
- **Target Classes (`5`):** `drainage`, `roads_potholes`, `solid_waste`, `streetlights`, `water_supply`.
- **Text Normalizer (`normalize_complaint_text`):** NFKC Unicode normalization, lowercasing, punctuation removal preserving Devanagari range `\u0900-\u097F`, regex domain variant mapping (`streatlight`->`streetlight`, `potehole`->`pothole`, `garbge`->`garbage`, `khadda`/`gaddha`->`khadda`, `paani`->`pani`, `batti`->`light`, etc.), and repeated-vowel compression (`aa`->`a`, `ee`->`i`, `oo`->`u`) on unmapped ASCII tokens.
- **Vectorizer:** `FeatureUnion` combining:
  - Word TF-IDF (`ngram_range=(1, 2)`, `min_df=1`, `sublinear_tf=True`, `token_pattern=r"(?u)\b[\w\u0900-\u097F][\w\u0900-\u097F]+\b"`).
  - Character TF-IDF (`analyzer="char_wb"`, `ngram_range=(3, 5)`, `min_df=2`, `sublinear_tf=True`).
- **Model Chosen & Why:** `CalibratedClassifierCV(LinearSVC(C=1.0, class_weight="balanced"), cv=3, method="sigmoid")` over normalized text (**`linearsvc_norm`**). Selected strictly via 5-fold `StratifiedGroupKFold` CV on the training split (`n=282`), where it achieved the highest offline CV Macro-F1 (**`0.7500 ± 0.0305`**) and normalized probability outputs suited to the `0.45` low-confidence `needs_review` threshold. Saved to `backend/app/models/complaint_classifier.joblib` (`model_version: 1.0.0`).
- **Limits:** Cannot classify topics outside the 5 BMC departments; offline TF-IDF struggles with unseen Romanized Marathi phrasing (`marathi_roman` F1 = `0.6167`) and multi-topic overlap such as *"drain cover broken on footpath"*.

### 7.3 Learned Duplicate Detection (`backend/app/services/duplicate_detector.py`, `api/complaints.py`)
- **What it does:** Checks nearby open master complaints (`submitted`/`assigned`/`in_progress`, `linked_to_complaint_id IS NULL`) within `radius_m` (default `200m` endpoint / `250m` UI) using Haversine great-circle distance (`backend/app/domain/geo.py`), then computes a duplicate probability `similarity_score` (`0..1`).
- **Features & Model:** `combined_rf` (`RandomForestClassifier` bundled with complaint-corpus `TfidfVectorizer` in `backend/app/models/duplicate_detector.joblib`) taking 3 features: `[distance_m, tfidf_cosine(text_a, text_b), topic_match (0|1)]`. Saved decision threshold `0.5139` (in-sample OOF PR-curve calibration on `duplicate_pairs.csv`). Feature importances: `distance_m=0.5818`, `tfidf_cosine=0.3186`, `topic_match=0.0996`.
- **Fallback:** If model bundle is missing or query text is empty, falls back to Haversine proximity + optional `topic_id` match sorted by distance.
- **Limits:** Lexical TF-IDF cosine (`tfidf_cosine`) misses cross-script duplicates (e.g., Devanagari Marathi vs English) compared to `gemini-embedding-001` (`F1=0.9020` vs `0.9184` in CV, `Section 10`).

### 7.4 Upvotes, Reference Numbers & Escalation (`backend/app/services/complaint_store.py`)
- **Non-sequential Reference IDs:** `_generate_reference()` selects 6 random characters from unambiguous `32`-char alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` formatted as `MCA-<YEAR>-<6CHARS>` (e.g. `MCA-2026-K7M4P9`) and verifies DB uniqueness (up to `16` retries), eliminating enumeration of complaint sequence IDs. *(Seeded demo rows still use `MCA-YYYY-1001..1020` with `is_demo=true`.)*
- **Persistent Double-Vote Guard:** `POST /api/v1/complaints/{id}/upvote` extracts `client:<X-Support-Client>` UUID (persisted in `localStorage`) or `ip:<client_host>` fallback and inserts a row into `complaint_upvotes` (`UniqueConstraint(complaint_id, voter_key)`). Duplicate votes raise `409 already_supported`; closed complaints (`resolved`/`rejected`) raise `422 already_closed`.
- **Auto-Escalation:** Once `complaint.upvotes >= 5` and priority is not already `"high"`, `upvote_complaint()` automatically promotes `priority` to `"high"` and logs a `"Civic Assistant"` (`system`) entry in `complaint_updates`.

### 7.5 Ward Detection, SLA Rules & Location Picker
- **Ward Detection (`backend/app/domain/mumbai_wards.py`):** Matches locality aliases first against **`24` Mumbai BMC wards** (`A` through `T`, e.g., `G/North (Dadar / Mahim / Dharavi)`); if no alias matches and coordinates fall inside the Mumbai metro box (`18.85–19.35°N`, `72.75–73.05°E`), assigns the nearest representative centroid using Euclidean `hypot()`.
  - **Limits:** Alias lookup stops at the first matching ward in list order and uses centroid approximations rather than official municipal boundary polygons. *(Verification note: a pre-commit test in dev checked 30 landmark coordinates and reported 27/30; no persistent evaluation CSV is committed for ward accuracy, so formal benchmark score is marked `NOT AVAILABLE` unless re-run and saved.)*
- **SLA Rules (`backend/app/domain/geo.py`):** Open statuses (`submitted`, `assigned`, `in_progress`) are marked `sla_overdue=True` when `complaint_age_hours(created_at) > SLA_HOURS[priority]`:
  - `high`: **`24` hours**
  - `medium`: **`72` hours**
  - `low`: **`120` hours**
  - Closed statuses (`resolved`, `rejected`) are never SLA overdue.
- **Location Picker (`src/components/map/LocationPickerMap.tsx`):** Interactive Leaflet map (`OpenStreetMap` tiles) supporting click-to-pin, draggable marker, browser `navigator.geolocation` GPS lock, and free Nominatim search constrained near Mumbai, reverse-geocoding street/landmark names back into the form.

---

## 8. Officer Portal

Implemented in `backend/app/api/auth.py`, `backend/app/api/officer.py`, `src/pages/officer/*.tsx`, and `src/components/map/ComplaintsMapView.tsx`:

### 8.1 Authentication & Role / Department Isolation
- **Password & Token Security (`backend/app/auth.py`):** Uses `bcrypt` password hashes and `HS256` JWTs containing claims `sub` (user ID), `email`, `role`, `dept`, `iat`, `exp` (`480` min default).
- **Roles:**
  - `officer`: Must have a non-null `department_id`. Server helper `_scoped_dept()` ignores any `?department_id=` query override, and `_assert_can_access()` raises `403 forbidden` if attempting to view, edit, or link a complaint from another department. Cross-department assignee IDs are rejected with `422 invalid_assignee`.
  - `admin`: `department_id` is `NULL`; can view all departments or filter by any `department_id`.
- **Seeded Demo Accounts (`backend/app/db/seed.py`):** `6` pre-configured accounts (`roads.officer@civic.local`, `waste.officer@civic.local`, `drainage.officer@civic.local`, `water.officer@civic.local`, `lights.officer@civic.local`, and `admin@civic.local`). Initial dev credential is defined in `backend/app/db/seed.py` (omitted here by security policy) and seeded via `backend/scripts/seed_db.py`.

### 8.2 Officer Workflows
- **Dashboard (`OfficerDashboardPage.tsx`):** Live KPI summary cards (`total`, `submitted`, `assigned`, `in_progress`, `resolved`, `rejected`, `high_priority`, `overdue_sla`, `needs_review`), filter controls (status, priority, `overdue_only`, `needs_review`, free-text search across ref/title/description/location, admin department filter), `split` / `map` / `list` views, CSV download (`GET /api/v1/officer/complaints/export.csv`, up to `200` rows), and on-demand live source URL validation (`POST /api/v1/officer/sources/check`).
- **Complaint Detail (`OfficerComplaintDetailPage.tsx`):**
  - Update `status`, `priority`, `assigned_officer_id`, `department_id`, and `note` via `PATCH /api/v1/officer/complaints/{id}`; clears `needs_review` and appends audit entries.
  - **Department Reassignment & Feedback Capture:** Changing `department_id` creates a `ComplaintCorrection` row (`GET /api/v1/officer/corrections` restricted to authenticated officer/admin).
  - **Duplicate Cluster Merge View:** Queries nearby complaints (`radius_m=250`), displays similarity badges (`>= 51.39%` learned threshold or distance), and lets officers click **Link as Duplicate** (`POST /link-duplicate`) or **Unlink** (`DELETE /link-duplicate`). Guards block self-linking and chaining onto a complaint that is itself a duplicate (`422 master_is_duplicate`).

### 8.3 Analytics, DBSCAN & Clustered Map
- **Analytics Endpoint (`GET /api/v1/officer/analytics`):** Computes `status_breakdown`, `ward_counts`, `department_resolution` (`resolved_count`, `avg_hours`, `median_hours`), `linked_duplicates_count`, `needs_review_count`, `corrections_count`, and **`hotspots`** via `sklearn.cluster.DBSCAN(eps=cluster_radius_m/6371000.0, min_samples=2, metric="haversine")` (`default radius = 500m`). Includes `includes_demo_data` flag so the UI displays an explicit notice when metrics reflect seeded demo complaints rather than live citizen traffic.
- **Map (`ComplaintsMapView.tsx`):** Uses `MarkerClusterGroup` (chunked loading, `maxClusterRadius: 45`), status-colored pins (pulsing indicator on open high-priority cases), XSS-escaped popup cards, optional **Hotspot overlay** circles, and **Ward Zones (Approximate Regions)** overlay rendering `7` coarse GeoJSON bounding zones from `src/components/map/mumbaiWardsGeo.ts`.

---

## 9. Datasets

All evaluation and training datasets are stored in `backend/eval/` and `backend/eval/complaints/`.

### 9.1 Dataset Inventory

| File | Records | Languages | Labels / Classes | Author / Source | Status & Limitations |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `backend/eval/complaints/human_written.csv` | `160` complaints | `en` (`67`), `mr` (`24`), `marathi_roman` (`24`), `hinglish` (`23`), `hi` (`22`) | `solid_waste` (`42`), `roads_potholes` (`38`), `drainage` (`33`), `water_supply` (`27`), `streetlights` (`20`) | Human-written CSV provided by project author (`source="human"`) | Small sample (~`62` underlying scenarios across `160` translations); `human_groups.json` created to stop cross-script leakage. |
| `backend/eval/complaints/human_groups.json` | `160` mappings (`62` semantic groups verified in `METHODOLOGY.md`) | — | Semantic `text_group` keys | Project team curation | **DRAFT** grouping audit recommended before final publication. |
| `backend/eval/complaints/synthetic.csv` | `175` complaints (`35`/dept) | `en` (`55`), `hi` (`30`), `mr` (`30`), `hinglish` (`30`), `marathi_roman` (`30`) | `35` each across the 5 BMC departments | Handcrafted/AI-assisted synthetic training examples (`source="synthetic"`) | **DRAFT**; used strictly for **training augmentation only** (`n=107+175=282`), never in test sets. |
| `backend/eval/complaints/duplicate_pairs_v1_original.csv` | `100` pairs (`50` dup / `50` non-dup) | Multilingual (`en`, `hi`, `mr`, etc.) | Binary `is_duplicate` (`1`/`0`) | Synthetic/curated benchmark pairs (`v1`) | Contains spatial shortcut (~`20-65m` pos vs `150-220m` neg); preserved alongside `v2`. |
| `backend/eval/complaints/duplicate_pairs.csv` | `100` pairs (`50` dup / `50` non-dup) | Multilingual | Binary `is_duplicate` (`1`/`0`), `99` connected text groups | Curated `v2` boundary-balanced pairs (`16` boundary pairs adjusted) | **DRAFT**; self-constructed pairs; thresholds tuned in-sample on OOF PR curves. |
| `backend/eval/questions.json` | `55` questions (`50` main + `5` complaint) | `en` (`45`), `mr` (`5`), `hi` (`5`) | `direct` (`20`), `followup` (`10`), `multilingual` (`10`), `out_of_scope` (`10`), `complaint` (`5`) | Project-constructed evaluation bank | **DRAFT**; hybrid refusal threshold (`0.50`) was calibrated **in-sample** on this set. |
| `backend/eval/questions_heldout.json` | `0` questions | — | Empty template (`questions: []`) | Template for unseen peer/classmate questions | **DRAFT / EMPTY**: real unseen held-out chatbot evaluation has not been run yet. |
| `backend/eval/answers_for_manual_scoring.csv` | `50` main chatbot answers | `en`, `mr`, `hi` | Blank `manual_score` and `notes` columns | Generated by `evaluate_chatbot.py` | **UNSCORED (`0/50` manually graded)**; human answer-accuracy grading pending. |

### 9.2 Leak-Free Split Method
- **Complaint Classifier (`evaluate_classifier.py`):** `StratifiedGroupKFold(n_splits=3, shuffle=True, random_state=42)` on `human_written.csv` grouped by `human_groups.json`. Fold `0` forms the fixed **`53`-row human-only held-out test set** (`solid_waste=14, roads_potholes=13, drainage=11, water_supply=9, streetlights=6`; `en=22, hi=8, hinglish=8, mr=8, marathi_roman=7`). The remaining `107` human rows + `175` synthetic rows (`n=282`) are evaluated via 5-fold `StratifiedGroupKFold` during CV model selection, with zero shared scenario groups between train and test.
- **Duplicate Detector (`evaluate_duplicates.py`):** `StratifiedGroupKFold(n_splits=5)` grouped by connected components of normalized `text_a` and `text_b` (`99` text groups across `100` pairs) so identical or reused complaint texts never straddle train and test folds.

---

## 10. Evaluation and Results

> **Transparency Rule:** Every table below matches committed result files word-for-word. Sample sizes, tuning conditions (**in-sample** vs **held-out**), `DRAFT` statuses, and quota-affected runs are stated explicitly.

### 10.1 Chatbot & Hybrid RAG Evaluation (`backend/eval/summary.md`, `backend/eval/results.csv`)
- **Method:** `backend/scripts/evaluate_chatbot.py` runs `50` main questions from `questions.json` (`DRAFT`) across `5` modes (`rule_based`, `gemini_no_retrieval`, `lexical_only`, `vector_only`, `hybrid`) plus `5` complaint pre-route checks (`N=250` rows in `results.csv` + `5` pre-route checks). Charts exported to `backend/eval/charts/setup_comparison.png`, `weight_sweep.png`, `latency_breakdown.png`.
- **Tuning Scope:** Retrieval score thresholds (`0.50` hybrid, `0.27` runtime lexical / `0.15` eval check / `0.30` optimal lexical check) were **calibrated in-sample** on these same `50` questions (`in-scope separation accuracy = 96.0%` for hybrid at `0.50`; `92.0%` best lexical at `0.30`). Held-out accuracy on `questions_heldout.json` is **`NOT AVAILABLE`** (`0` questions in file).
- **QUOTA NOTICE (`hybrid` setup):** During `evaluate_chatbot.py`, Gemini free-tier daily quota exhausted (`429 RESOURCE_EXHAUSTED`), causing **`14` of `50` hybrid main queries to fall back to `rule_based`** (`gemini-3.5-flash-lite:23, gemini-3.5-flash:4, rule_based:14, retrieval_refusal:6, guard_refusal:3`) and elevating mean hybrid latency (`4304.1 ms` / TTFT `4007.2 ms` due to API retry backoff before fallback). Unexpired `lexical_only` (`2746.1 ms`) and `vector_only` (`3206.2 ms`) runs occurred before quota exhaustion.

**Exact Setup Comparison (`backend/eval/summary.md`):**

| Setup | Recall@3 | MRR | OOS Refusal Acc | In-Scope False-Refusal Rate | Raw Figures Not Found in Sources (%) | Final Unverified Fee (%) | Avg Latency (ms) | Avg TTFT (ms) | Models Used |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| `gemini_no_retrieval` | — | — | 100.0% | 7.5% | 13.5% | 5.4% | 2498.1 | — | `gemini-3.5-flash-lite:50` |
| `rule_based` | — | — | 80.0% | 0.0% | 0.0% | 0.0% | 2.9 | — | `rule_based:50` |
| `vector_only` | 1.000 | 0.975 | 100.0% | 0.0% | 0.0% | 0.0% | 3206.2 | — | `gemini-3.5-flash:3, gemini-3.5-flash-lite:43, guard_refusal:3, retrieval_refusal:1` |
| `lexical_only` | 1.000 | 0.963 | 100.0% | 0.0% | 0.0% | 0.0% | 2746.1 | — | `gemini-3.5-flash-lite:43, gemini-3.5-flash:2, retrieval_refusal:2, guard_refusal:3` |
| `hybrid` *(quota-affected)* | 1.000 | 0.988 | 90.0% | 0.0% | 0.0% | 0.0% | 4304.1 | 4007.2 | `gemini-3.5-flash-lite:23, gemini-3.5-flash:4, rule_based:14, retrieval_refusal:6, guard_refusal:3` |

*Key finding:* Without RAG grounding (`gemini_no_retrieval`), **`13.5%` of answers introduced figures not matched verbatim in retrieved sources** and **`5.4%` contained unverified fee amounts**, plus `7.5%` false refusals on in-scope queries. Grounding + `verify_answer_numbers()` reduced final unverified fee rate to **`0.0%`**.

**Hybrid Latency Stage Breakdown (`backend/eval/summary.md`, answered queries, quota-affected on `ttft_ms`/`total_ms`):**

| Stage | Mean (ms) | Median (ms) |
| :--- | ---: | ---: |
| `rewrite_ms` | 1610.8 | 0.0 |
| `embed_ms` | 559.8 | 561.8 |
| `retrieval_ms` | 634.7 | 642.9 |
| `ttft_ms` | 4812.1 | 1631.6 |
| `total_ms` | 5174.2 | 2203.4 |

**Hybrid Weighting Sweep (`backend/eval/summary.md`, `40` in-scope questions, in-sample):**

| Cosine Weight | Lexical Weight | Recall@3 | MRR |
| ---: | ---: | ---: | ---: |
| 0.8 | 0.2 | 1.0000 | 0.9708 |
| 0.7 | 0.3 | 1.0000 | 0.9708 |
| 0.6 | 0.4 | 1.0000 | 0.9708 |
| 0.5 | 0.5 | 1.0000 | 0.9708 |
| 0.4 | 0.6 | 1.0000 | 0.9708 |
| 0.2 | 0.8 | 1.0000 | 0.9583 |

**Lexical-Only Refusal Threshold Check (`backend/eval/summary.md`, `GEMINI_API_KEY` unset, in-sample `n=50`):**
- At `0.15`: OOS refusal accuracy = `30.0%`, false-refusal rate = `0.0%` (`in-scope min=0.275, median=0.597`; `OOS max=0.519, median=0.246`). Best in-sample lexical threshold was `0.3` (`92.0%` separation); runtime lexical gate was set to `0.27`.

**Complaint Pre-Routing (`backend/eval/summary.md`, `n=5`):**
- Correctly pre-routed **`5/5`** (`roads_potholes` `1.2 ms`, `solid_waste` `1.7 ms`, `drainage` `2.0 ms`, `water_supply` `1.5 ms`, `streetlights` `4.2 ms`).

### 10.2 Complaint Classifier Evaluation (`backend/eval/classifier_results.csv`, `docs/METHODOLOGY.md`)
- **Method:** `backend/scripts/evaluate_classifier.py` (offline ML + rules) and `evaluate_classifier_gemini.py` (cached Gemini / `gemini-embedding-001`). Model selection used 5-fold `StratifiedGroupKFold` CV (`n=282`); final scoring ran once on held-out human-only test (`n=53`, `~20` scenario groups). Charts: `classifier_macro_f1.png`, `classifier_per_language_f1.png`, `classifier_confusion_matrices.png`.
- **Tuning Scope:** Held-out `n=53` test was **not** used to pick `linearsvc_norm` (chosen by CV `0.7500`), whereas `confidence_threshold=0.45` was selected from the coverage/accuracy tradeoff sweep on `n=53`. **Statistical caveat:** With `n=53` rows from ~`20` scenario groups, differences under `~10` percentage points (`1–5` examples) are within sampling noise.

**Exact Model Comparison Table (`backend/eval/classifier_results.csv`):**

| Method | Training Data | CV Acc (Mean ± Std) | CV Macro-F1 (Mean ± Std) | Test Acc (`n=53`) | Test Macro-F1 (`n=53`) | `en` F1 | `hi` F1 | `mr` F1 | `hinglish` F1 | `marathi_roman` F1 | Unclassified |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `rule_based` | handwritten rules | — | — | 0.7547 | 0.7667 | 0.8236 | 0.6667 | 0.7333 | 0.6933 | 0.6167 | 9 |
| `logreg_human_only_raw` | `human_train (n=107)` | 0.3760 ± 0.1473 | 0.3490 ± 0.1658 | 0.6038 | 0.5802 | 0.6171 | 0.3667 | 0.7200 | 0.4667 | 0.7000 | 0 |
| `logreg_raw` | `human_train+synthetic (n=282)` | 0.7305 ± 0.0537 | 0.7312 ± 0.0523 | 0.8491 | 0.8442 | 0.8510 | 0.8933 | 0.8933 | 0.8933 | 0.6667 | 0 |
| `logreg_norm` | `human_train+synthetic (n=282)` | 0.7304 ± 0.0418 | 0.7309 ± 0.0407 | 0.8302 | 0.8243 | 0.8510 | 0.7933 | 0.8933 | 0.8933 | 0.6167 | 0 |
| `linearsvc_raw` | `human_train+synthetic (n=282)` | 0.7375 ± 0.0410 | 0.7353 ± 0.0394 | 0.8113 | 0.8112 | 0.8183 | 0.7933 | 0.8933 | 0.8933 | 0.6167 | 0 |
| **`linearsvc_norm`** *(saved)* | `human_train+synthetic (n=282)` | **0.7516 ± 0.0308** | **0.7500 ± 0.0305** | **0.8302** | **0.8344** | 0.8596 | 0.7933 | 0.8933 | 0.8933 | 0.6167 | 0 |
| `complement_nb_raw` | `human_train+synthetic (n=282)` | 0.7056 ± 0.0498 | 0.7054 ± 0.0515 | 0.8302 | 0.8318 | 0.8692 | 0.7667 | 0.8933 | 0.8933 | 0.6167 | 0 |
| `complement_nb_norm` | `human_train+synthetic (n=282)` | 0.7161 ± 0.0497 | 0.7155 ± 0.0481 | 0.8113 | 0.8160 | 0.8338 | 0.7667 | 0.8933 | 0.8933 | 0.6167 | 0 |
| `embedding_logreg` *(cached API)* | `gemini-embedding-001 (n=282)` | 0.9612 ± 0.0358 | 0.9626 ± 0.0342 | 0.9057 | 0.9089 | 0.9418 | 0.8933 | 0.8933 | 0.8933 | 0.8667 | 0 |
| `gemini_analyzer` *(cached API)* | zero-shot prompt (`gemini-3.5-flash-lite`) | — | — | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 0 |

**Saved Model (`linearsvc_norm`) Confusion Matrix on Held-Out Test (`n=53`, verified directly):**

| True \ Predicted | `drainage` | `roads_potholes` | `solid_waste` | `streetlights` | `water_supply` | Support | Class F1 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `drainage` | **5** | 5 | 0 | 0 | 1 | 11 | 0.5556 |
| `roads_potholes` | 0 | **13** | 0 | 0 | 0 | 13 | 0.8387 |
| `solid_waste` | 2 | 0 | **12** | 0 | 0 | 14 | 0.8889 |
| `streetlights` | 0 | 0 | 0 | **6** | 0 | 6 | 1.0000 |
| `water_supply` | 0 | 0 | 1 | 0 | **8** | 9 | 0.8889 |

- **Drainage Error Analysis (`docs/METHODOLOGY.md`):** `5` of the `6` missed `drainage` rows (`C80100`, `C17519`, `C36150`, `C38205`, `C58827`) were parallel translations of *"drain cover broken on footpath"* misclassified as `roads_potholes` due to `footpath` correlation; the `6th` (`C88575`, Romanized Marathi) fell to `water_supply` at `0.402` confidence (below `0.45`, hence caught by `needs_review`).

**Cascade Evaluation (`backend/eval/classifier_cascade_results.csv`, `n=53`):**

| Strategy | Answered | Total | Coverage | Accuracy on Answered | Overall Accuracy | Overall Macro-F1 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `rules_only` | 44 | 53 | 0.8302 | 0.9091 | 0.7547 | 0.7667 |
| `model_only (linearsvc_norm)` | 53 | 53 | 1.0000 | 0.8302 | 0.8302 | 0.8344 |
| `cascade_rules_then_linearsvc_norm` | 53 | 53 | 1.0000 | 0.8868 | 0.8868 | 0.8934 |

**Low-Confidence Coverage Sweep (`backend/eval/classifier_coverage.csv`, `linearsvc_norm`, `n=53`, threshold chosen in-sample on test curve):**

| Confidence Threshold | Flagged `needs_review` | Unflagged Count | Coverage | Unflagged Accuracy |
| ---: | ---: | ---: | ---: | ---: |
| 0.35 | 2 | 51 | 0.9623 | 0.8431 |
| **0.45** *(configured)* | **6** | **47** | **0.8868** | **0.8723** |
| 0.55 | 13 | 40 | 0.7547 | 0.8500 |
| 0.65 | 20 | 33 | 0.6226 | 0.9394 |
| 0.75 | 29 | 24 | 0.4528 | 0.9167 |
| 0.85 | 44 | 9 | 0.1698 | 1.0000 |

### 10.3 Duplicate Detection Evaluation (`backend/eval/duplicate_results.csv`, `docs/METHODOLOGY.md`)
- **Method:** 5-fold text-grouped CV (`StratifiedGroupKFold`, `99` connected text groups) across `100` `DRAFT` pairs on both `v1_original` and `v2_boundary_balanced` (`evaluate_duplicates.py`, `evaluate_duplicates_gemini.py`). Charts: `duplicate_comparison.png`, `duplicate_pr_curves.png`.
- **Tuning Scope:** Every ML threshold below was selected **in-sample** from out-of-fold Precision-Recall curves over the `100` `DRAFT` pairs.

**Exact Results Table (`backend/eval/duplicate_results.csv`):**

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
| `v2_boundary_balanced` | **`combined_rf`** *(saved)* | **0.8846** | **0.9200** | **0.9020** | **0.9487** | **`0.5139` *(in-sample PR)*** |

### 10.4 Other Checks & Pending / Unavailable Measurements
- **Automated Test Suite (`pytest`), Typecheck, Build:** Directly verified passing (`125 passed` in `101.50s`, `tsc --noEmit` & `vite build` clean — Section 11).
- **Retrain Loop (`retrain_from_corrections.py`):** Covered end-to-end by automated unit tests (`test_feedback_loop_part3.py`), verifying before/after evaluation, held-out deduplication, and `complaint_corrections` DB reads; **real officer production retraining metrics: `NOT AVAILABLE` (no production traffic deployed)**.
- **Ward Detection Accuracy & Embedding Cold/Warm Cache Speedup:** Tested via unit tests (`test_officer_and_persistence.py`, `test_enhancements.py`), with an ad-hoc developer console check earlier in the project not saved to a committed CSV file — formal benchmark CSV/report: **`NOT AVAILABLE`**.

---

## 11. Testing

Verified live via `pytest backend/tests --collect-only -q`, `pytest backend/tests -q`, `npm run typecheck`, and `npm run build` at commit `7a71ef9`.

### 11.1 Backend Test Modules (`125` total tests across `21` files — `125 passed`, `0` skipped, `0` failed)

| Test File | Tests | What It Covers |
| :--- | ---: | :--- |
| `backend/tests/test_analytics_part4.py` | 3 | Officer analytics endpoint, department scoping, resolution stats, Haversine DBSCAN hotspots, demo banner flag. |
| `backend/tests/test_ask.py` | 18 | Core `/ask` REST & `/ask/stream` SSE behavior, language localization, fallback rules, session persistence, follow-ups. |
| `backend/tests/test_catalogs.py` | 5 | YAML catalog loading, schema rules, `topics.yaml`/`services.yaml`/`channels.yaml` invariants. |
| `backend/tests/test_chatbot_part1.py` | 6 | Standalone follow-up rewriting (Gemini & rule fallback), figure/fee verification & redaction, refusal threshold. |
| `backend/tests/test_complaint_classifier.py` | 4 | Offline classifier loading, prediction + confidence + explanation terms, analyze cascade ordering, non-complaint guard. |
| `backend/tests/test_complaints.py` | 10 | Complaint draft, submit, validation, nearby filtering, tracking, upvotes, department lookup. |
| `backend/tests/test_config.py` | 2 | Settings defaults, environment variable parsing, fail-fast YAML checks. |
| `backend/tests/test_cors.py` | 1 | CORS allow-origin header enforcement. |
| `backend/tests/test_document_guides_and_rag.py` | 9 | Markdown guide loading, chunk splitting, hybrid lexical+vector retrieval, embedding cache reuse. |
| `backend/tests/test_duplicates_part2.py` | 4 | Learned duplicate similarity scoring, nearby ranking order, officer link/unlink master validation, idempotent schema columns. |
| `backend/tests/test_enhancements.py` | 4 | Ward detection, upvoting idempotency, tracking reference privacy, model logging. |
| `backend/tests/test_errors.py` | 3 | Standard JSON error envelope (`AppError`, HTTP 404/405, Pydantic 422 hiding submitted PII). |
| `backend/tests/test_feedback.py` | 2 | `POST /api/v1/feedback` storage and validation. |
| `backend/tests/test_feedback_loop_part3.py` | 3 | Officer department reassignment creating `complaint_corrections`, `needs_review` queue filter, leak-free `retrain_from_corrections` test. |
| `backend/tests/test_gemini_fallback.py` | 7 | Model fallback chains on `404`/`429`/`503`, streaming rollback to rules, trace logging. |
| `backend/tests/test_health.py` | 3 | `/api/v1/health` and `/api/v1/meta` disclaimer & independence flags. |
| `backend/tests/test_matching.py` | 4 | Multilingual keyword matching, complaint signal heuristics, boundary token rules. |
| `backend/tests/test_officer_and_persistence.py` | 4 | Seeded DB accounts, bcrypt login, JWT expiration/department isolation, SLA overdue checks, CSV export. |
| `backend/tests/test_robustness_part3.py` | 3 | Prompt injection defense, out-of-scope refusals, `verify_answer_numbers()` edge cases. |
| `backend/tests/test_sources.py` | 25 | HTTPS-only source allow-list, path traversal normalization, subdomain/port rejection, unverified filtering. |
| `backend/tests/test_topics.py` | 5 | `/api/v1/topics`, `/api/v1/services`, jurisdiction/search filters, 404 handling. |

### 11.2 Commands to Run Tests & Frontend Checks (Windows PowerShell)
```powershell
# Backend full suite (from repo root or backend/)
.\.venv\Scripts\python.exe -m pytest backend\tests -q

# Frontend strict TypeScript check
npm run typecheck

# Frontend production bundle check (tsc -b + vite build)
npm run build
```
*(Latest observed run: `125 passed in 101.50s`; `tsc --noEmit` exit `0`; `vite build` transformed `118` modules cleanly in `17.12s`.)*

---

## 12. Security and Privacy

### 12.1 Implemented Controls
- **Authentication & Passwords:** Salted `bcrypt` hashes (`backend/app/auth.py`); stateless `HS256` JWT bearer tokens (`480` min expiry) validated on every `/api/v1/officer/*` and `/api/v1/auth/me` call against active `users` rows (`user.is_active`).
- **Role-Based & Department Access Control:** Non-admin `officer` tokens cannot inspect, export, update, assign, or view corrections outside `officer.department_id` (`_assert_can_access` -> `403 forbidden`).
- **Source & Output Sanitization:**
  - `SourceAllowList` enforces HTTPS, bans embedded userinfo (`user:pass@`), strips path traversals via `posixpath.normpath`, and bans non-443 ports.
  - `ComplaintsMapView.tsx` escapes all complaint titles/locations via `escapeHtml()` before assembling Leaflet popup DOM strings to prevent stored XSS on officer maps.
  - `ChatMarkdown.tsx` renders controlled Markdown safely without raw HTML injection.
- **Privacy-Safe Logging & Validation Errors:** Request middleware and `JsonFormatter` log paths, status codes, timings, and model names, **never** request bodies or query parameters. Pydantic validation errors (`422`) strip user input values.

### 12.2 Security & Privacy Fixes Completed During Project Development
1. **Tracking Citizen PII Leak (`ComplaintOut` masking):** Public `GET /api/v1/complaints/track/{reference_no}` and `POST /upvote` serialize with `mask_citizen=True` so `citizen_name` on `"submitted"` updates is masked as `"Citizen"`, and `citizen_name`/`citizen_contact` DB columns are never included in `ComplaintOut` (`backend/app/services/complaint_store.py`, `backend/app/api/complaints.py`).
2. **Double-Vote Guard (`complaint_upvotes` table):** Replaced trust-client incrementing with a DB `complaint_upvotes` table and unique `(complaint_id, voter_key)` constraint backed by `X-Support-Client` UUID or client IP, returning HTTP `409`.
3. **Non-Sequential Reference IDs:** Replaced predictable sequential numbers with `MCA-YYYY-<6_CRYPTO_CHARS>` via Python `secrets.choice()` (`_generate_reference`), stopping reference-ID enumeration.
4. **Officer-Only Feedback Text Snapshots:** Restricted `ComplaintCorrection.text_snapshot` exposure strictly to authenticated `/api/v1/officer/corrections` (`backend/app/api/officer.py`), never on public endpoints.

### 12.3 Known Residual Security Risks
- **Unauthenticated Chat Session History (`GET /api/v1/ask/history/{session_id}`):** Anyone guessing or obtaining a `session_id` (16 hex chars) could read messages in that session because citizen sessions do not require login.
- **Default Dev Secret & Shared Demo Password:** `backend/app/config.py` includes a fallback development `JWT_SECRET` string and `seed.py` seeds all demo officers with one shared dev password; production deployments **must** override `JWT_SECRET` and rotate passwords.
- **IP Fallback on Upvotes Behind Proxies:** If `X-Support-Client` is stripped and the app runs behind a reverse proxy without `X-Forwarded-For` parsing, `request.client.host` reflects the proxy IP, causing shared IP collisions on upvotes.
- **No Rate Limiting:** API endpoints do not currently enforce per-IP HTTP rate limiting against spam submissions or Gemini quota exhaustion.

---

## 13. Limitations and Risks

1. **Small Self-Constructed `DRAFT` Datasets:** `human_written.csv` contains `160` rows (~`62` scenario groups; `53` test rows across ~`20` groups), `synthetic.csv` has `175` `DRAFT` rows, `duplicate_pairs.csv` has `100` `DRAFT` pairs, and `questions.json` has `55` `DRAFT` queries. Results reflect controlled project benchmarks rather than live municipal traffic.
2. **Empty Held-Out Chatbot Set & Unscored Manual Answers:** `backend/eval/questions_heldout.json` currently holds `0` questions, and `backend/eval/answers_for_manual_scoring.csv` has `0/50` human-graded scores (`manual_score` column blank).
3. **In-Sample Calibration on Several Thresholds:** Chatbot hybrid refusal score (`0.50`), duplicate RF threshold (`0.5139`), and classifier review threshold (`0.45`) were selected on the same benchmark datasets they are scored against.
4. **Quota-Affected Hybrid Evaluation:** Free-tier Gemini API exhaustion (`429 RESOURCE_EXHAUSTED`) forced `14/50` hybrid chatbot eval queries onto `rule_based` fallback and inflated mean hybrid latency (`4304.1 ms`).
5. **Cross-Lingual Offline Classifier Gap:** Offline TF-IDF (`linearsvc_norm`) drops to `0.6167` F1 on held-out `marathi_roman` vs `0.8667` with `gemini-embedding-001` and `1.0000` with `gemini-3.5-flash-lite`, because unseen Romanized spelling variants lack exact token/char overlap offline.
6. **Approximate Ward & Map Geometry:** Both backend `detect_ward()` centroids and frontend `MUMBAI_WARD_ZONES` (`7` coarse rectangles) are approximations rather than official BMC GIS polygons.
7. **Simulated Officer Analytics:** Metrics and `DBSCAN` clusters currently showcase seeded demo data (`is_demo=true`), not real municipal backlog or demand forecasts.
8. **Static Verification Dates:** `services.yaml` entries were manually verified on `2026-11-15` (BMC/Maharashtra) and `2026-11-20` (Central), while `5` regional source domain rules in `sources.yaml` still carry `verified: false`.

---

## 14. Challenges and How They Were Solved

Verified from `git log`, commit diffs, `DATASET_NOTES.md`, and `METHODOLOGY.md`:

| Challenge Encountered | Root Cause Observed | Implemented Solution |
| :--- | :--- | :--- |
| **Officer map crash (`TypeError: L.markerClusterGroup is not a function`)** | `leaflet.markercluster` v2 ESM bundling in Vite exposed `MarkerClusterGroup` as a named constructor rather than augmenting `L.markerClusterGroup` (captured in session bug screenshot on `localhost:5173/officer`). | Updated `ComplaintsMapView.tsx` to import `{ MarkerClusterGroup } from "leaflet.markercluster"` directly and instantiate `new MarkerClusterGroup(...)`. |
| **Gemini model deprecations & `429` Free-Tier Quota Exhaustion** | Single hardcoded model failed completely on `404` or `429` rate limits, breaking chatbot answers and benchmarks (`gemini-2.0`/`3.x` churn). | Added `_build_model_chain()`, `_should_try_next_model()` (`404`/`429`/`5xx`), `fallback_errors` structured trace logging, disk caching of embeddings/Gemini benchmark outputs, and paced standalone Gemini eval scripts (`evaluate_classifier_gemini.py`, `evaluate_duplicates_gemini.py`). |
| **Slow cold first `/ask` latency (~3s+) due to lazy embedding** | `HybridRetriever` embedded all `35` chunks lazily on the first HTTP query on every restart. | Added SHA-256 disk embedding cache (`backend/app/data/.embedding_cache.json`) and `retriever.warmup()` in FastAPI `lifespan()`. |
| **Duplicate Dataset Spatial Shortcut (`v1` -> `v2`)** | In `duplicate_pairs_v1_original.csv`, all positives were `~20-65m` apart and all hard negatives `~150-220m` apart, letting pure `<90m` distance solve duplicates without reading text. | Created `v2` (`duplicate_pairs.csv`) shifting `16` boundary pairs (`110-160m` true duplicates, `30-50m` same-topic hard negatives), implemented text-grouped CV (`99` components), and kept both `v1` and `v2` results side by side. |
| **Cross-script translation leakage in classifier splits** | Random row splitting placed Hindi/Marathi/English translations of the same complaint scenario in both train and test. | Built `human_groups.json` (`62` semantic groups) and switched splits & CV to `StratifiedGroupKFold`. |
| **`drainage` vs `roads_potholes` ambiguity & non-complaint leakage** | *"Drain cover broken on footpath"* triggers strong `footpath` road features (`5/11` drainage test misses), while *"birth certificate"* queries have no matching class among 5 BMC departments. | Added pre-classifier informational-topic guard in `GeminiComplaintAnalyzer`, surfaced `needs_review` queue (`< 0.45` confidence) to officers, and captured officer fixes into `complaint_corrections`. |
| **Public complaint privacy & double-upvoting** | Sequential `MCA-YYYY-1001` IDs were enumerable, public `/track` exposed citizen submitter name, and upvotes lacked server-side duplicate protection. | Switched to cryptographic `MCA-YYYY-XXXXXX` IDs, set `mask_citizen=True` on public serializer calls, and added `complaint_upvotes` table + unique `(complaint_id, voter_key)` constraint. |

---

## 15. Future Work

1. **Collect Real & Held-Out Ground Truth:** Populate `backend/eval/questions_heldout.json` with independent classmate/user queries, complete `manual_score` grading in `answers_for_manual_scoring.csv`, and collect genuine municipal complaint logs with verified officer labels.
2. **Multilingual Local Embeddings (Offline):** Replace or augment TF-IDF with a compact multilingual sentence-embedding model (e.g., ONNX/quantized Indic/multilingual encoder) to close the `marathi_roman` offline gap (`0.6167` vs `0.90+`) without Gemini quota limits.
3. **Official BMC GIS Shapefiles:** Replace `MUMBAI_WARDS` centroids and 7 rectangular `mumbaiWardsGeo.ts` boxes with official BMC 24-ward GeoJSON boundaries (`point-in-polygon` lookup).
4. **Citizen Image Attachments & Notifications:** Support photo attachments on complaints, multimodal pothole/garbage verification, and optional SMS/WhatsApp/email status alerts.
5. **Production Hardening:** Configure formal Alembic migration scripts, per-IP rate limiting, session-scoped tokens or auth on `/ask/history/{session_id}`, and `ALLOW_UNVERIFIED_DATA=false` after completing manual review of the `5` pending Mumbai/Maharashtra rules in `sources.yaml`.

---

## 16. User Guide

### 16.1 Citizen Flows
1. **Browse Document & Service Guides (`/` — `HomePage.tsx`):**
   - Filter by jurisdiction chips (`All`, `Central`, `Maharashtra`, `BMC`) or search by keyword (`Aadhaar`, `PAN`, `Gumasta`, etc.).
   - Click any guide card to inspect `ServiceGuideModal`: summary, required documents, fees, processing time, numbered steps, sub-services, `checked_on` date, and direct official `.gov.in` link.
2. **Ask the AI Assistant (`/ask` — `AskPage.tsx`):**
   - Switch UI/answer language (`English`, `मराठी`, `हिन्दी`) in the header or pick a starter question (`All`, `Documents & IDs`, `Mumbai Civic`).
   - Send multi-turn follow-ups (e.g., *"How do I apply for PAN?"* -> *"what are the fees?"*); view **Official Guide Reference** cards, verified source badges, copyable responses, and **Report & Pin on Map ->** button when civic trouble is detected.
3. **Raise or Track a Civic Complaint (`/complaints` & `/complaints/:id` — `ComplaintPage.tsx`, `TrackComplaintPage.tsx`):**
   - **Tab 1 — Raise a Complaint:** Enter issue description -> AI/ML suggests issue department, confidence, and `"Why this category"` keywords -> set pin via map click, Nominatim address search, or GPS -> inspect nearby open complaints within `250m` and click **+1 Support** if already reported -> optionally enter name/contact -> **Submit & Get Tracking ID** (receives `MCA-YYYY-XXXXXX`) or **Prepare official draft**.
   - **Tab 2 / Route `/complaints/:id` — Track Your Complaint:** Enter reference ID -> view status badge, SLA age, map pin, support count (+1 Support button), and chronological `ComplaintUpdate` timeline.
4. **Trust & Sources (`/about` — `AboutPage.tsx`):**
   - Read independence disclaimer, grounding methodology, privacy guarantees, and the live status table of all `13` allow-listed official domains.

### 16.2 Officer & Admin Flows
1. **Sign In (`/officer/login` — `OfficerLoginPage.tsx`):**
   - Enter seeded officer email (e.g., `roads.officer@civic.local`, `waste.officer@civic.local`, `drainage.officer@civic.local`, `water.officer@civic.local`, `lights.officer@civic.local`, or `admin@civic.local`) and password from `backend/app/db/seed.py`.
2. **Triage Workbench (`/officer` — `OfficerDashboardPage.tsx`):**
   - Inspect status KPIs, SLA overdue count, `Needs Review` low-confidence count, and Analytics/DBSCAN Hotspot panel (noting demo warning banner when seeded complaints are present).
   - Filter by status, priority, `Overdue SLA`, `Needs Review`, search text, or (`admin` only) department; switch between **Split**, **Map**, and **List** views; export CSV or run **Check Official Links**.
3. **Case Resolution & Duplicate Linking (`/officer/complaints/:id` — `OfficerComplaintDetailPage.tsx`):**
   - Review nearby duplicate candidates (`250m`) and click **Link as Duplicate** (or **Unlink**).
   - Reassign misclassified department (logs `ComplaintCorrection`), update `status`/`priority`/`assigned_officer_id`, add officer resolution notes, and save.

### 16.3 Recommended Screenshots Checklist for Your Final Report
- **Citizen Flow:**
  1. HomePage (`/`) showing Jurisdiction filters + Service Guide Modal open (Aadhaar or PAN).
  2. AskPage (`/ask`) showing a multi-turn conversation + follow-up rewriting + verified source card (plus an out-of-scope refusal or complaint pre-route CTA).
  3. ComplaintPage (`/complaints`) showing `"Why this category"` ML explanation tags, Leaflet pin picker, and nearby `250m` duplicate warning card with similarity score.
  4. TrackComplaintPage (`/complaints/:id`) showing non-sequential `MCA-...` reference, map pin, `+1 Support`, and update timeline.
- **Officer Flow & Eval Charts:**
  5. OfficerDashboardPage (`/officer`) in Split View with clustered Leaflet map, Ward Zones overlay, and Analytics + DBSCAN Hotspot summary.
  6. OfficerComplaintDetailPage (`/officer/complaints/:id`) showing duplicate cluster link table and department reassignment dropdown.
  7. Generated evaluation plots in `backend/eval/charts/*.png` (`setup_comparison.png`, `latency_breakdown.png`, `classifier_macro_f1.png`, `classifier_confusion_matrices.png`, `duplicate_comparison.png`, `duplicate_pr_curves.png`).

---

## 17. Setup and Deployment

> **Security Note:** Environment variable **names** only are listed below. Never commit real database passwords, `JWT_SECRET` values, or `GEMINI_API_KEY` tokens into documentation or Git.

### 17.1 Environment Variables (`backend/.env.example` & `backend/app/config.py`)

| Variable Name | Default (`config.py`) | Purpose |
| :--- | :--- | :--- |
| `ENVIRONMENT` | `development` | `development` \| `test` \| `production` (skips warmup/disk embedding cache in `test`). |
| `LOG_LEVEL` | `INFO` | Structured JSON logger level (`DEBUG`, `INFO`, `WARNING`, `ERROR`). |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Comma-separated allowed browser origins. |
| `DATABASE_URL` | `sqlite:///./civic_assistant.db` | SQLAlchemy connection URI (PostgreSQL `postgresql+psycopg://<user>:<password>@host:5432/db` or SQLite). |
| `AUTO_CREATE_TABLES` | `True` | Auto-runs `create_all`, `ensure_schema_columns`, and `sync_departments` on startup. |
| `JWT_SECRET` | *(dev fallback in code)* | Secret key (`>= 32` random bytes recommended) for signing HS256 JWTs. |
| `JWT_ALGORITHM` | `HS256` | JWT signing algorithm. |
| `JWT_EXPIRE_MINUTES` | `480` | Officer token lifetime in minutes (8 hours). |
| `GEMINI_API_KEY` | `""` | Google Gemini API key (optional; leaves system in offline/rule/ML mode if empty). |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Primary Gemini chat/classification model. |
| `GEMINI_FALLBACK_MODELS` | `gemini-3.5-flash-lite,gemini-3.5-flash` | Ordered comma-separated fallback model list. |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` | Embedding model for hybrid RAG and cached benchmarks. |
| `MIN_RETRIEVAL_SCORE` | `0.50` | Hybrid retrieval score cutoff below which un-matched queries are refused. |
| `COMPLAINT_CLASSIFIER_THRESHOLD` | `0.45` | Calibrated confidence cutoff for trained ML cascade vs `needs_review`. |
| `ALLOW_UNVERIFIED_DATA` | `True` | Controls whether `verified: false` YAML entries are shown. |

### 17.2 Local Install, Seed & Run (Windows PowerShell)
```powershell
# 1. Backend virtual environment & dependencies
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements-dev.txt

# 2. Configure backend/.env from backend/.env.example (set DATABASE_URL, JWT_SECRET, optional GEMINI_API_KEY)
Copy-Item backend\.env.example backend\.env

# 3. Seed departments, officer accounts, and optional demo complaints
cd backend
..\.venv\Scripts\python.exe scripts\seed_db.py

# 4. Run FastAPI server (must run from backend/ so relative .env resolves)
..\.venv\Scripts\uvicorn.exe app.main:app --reload
```

In a second terminal at repo root:
```powershell
# 5. Frontend install & dev server (http://localhost:5173)
npm install
npm run dev
```

### 17.3 Exact Commands to Reproduce All Measurements
From `backend/`:
```powershell
# Offline complaint classifier benchmark + confusion matrix + model export
..\.venv\Scripts\python.exe -u scripts\evaluate_classifier.py

# Offline duplicate detector benchmark (v1 & v2) + PR curves + model export
..\.venv\Scripts\python.exe -u scripts\evaluate_duplicates.py

# Optional Gemini / gemini-embedding-001 cached benchmarks (needs GEMINI_API_KEY)
..\.venv\Scripts\python.exe -u scripts\evaluate_classifier_gemini.py
..\.venv\Scripts\python.exe -u scripts\evaluate_duplicates_gemini.py

# Active-learning retrain simulation / DB corrections check
..\.venv\Scripts\python.exe -u scripts\retrain_from_corrections.py

# Chatbot RAG evaluation (DRAFT benchmark & frozen held-out template)
..\.venv\Scripts\python.exe -u scripts\evaluate_chatbot.py
..\.venv\Scripts\python.exe -u scripts\evaluate_chatbot.py --frozen --questions eval\questions_heldout.json

# Official source URL HTTP + robots.txt check
..\.venv\Scripts\python.exe scripts\check_sources.py
```

---

## 18. Glossary of Technical Terms

- **RAG (Retrieval-Augmented Generation):** Pattern where relevant facts are retrieved from a curated local corpus first and supplied inside an LLM prompt so answers stay grounded in verified sources.
- **Hybrid Retrieval:** Combining dense semantic similarity (`gemini-embedding-001` cosine) with sparse lexical matching (IDF-weighted keyword overlap) into one ranked score.
- **BM25 / IDF Weighting:** Statistical term-weighting scheme (`IDF = log((N+1)/(df+1)) + 1`) that gives rare domain terms (like *"gumasta"* or *"tatkaal"*) higher importance than common words.
- **Recall@3 & MRR:** Retrieval metrics; `Recall@3` measures whether the expected target document appears in the top 3 results, and **Mean Reciprocal Rank (MRR)** averages `1 / rank` of the first correct hit.
- **SSE (Server-Sent Events):** Standard HTTP one-way streaming protocol used by `/ask/stream` to push answer tokens incrementally to React (`delta` + final `meta` event).
- **TF-IDF (Term Frequency–Inverse Document Frequency):** Text vectorization turning words and character n-grams into weighted numeric features for fast offline classification.
- **LinearSVC & Platt Scaling (`CalibratedClassifierCV`):** Linear Support Vector Machine classifier wrapped with cross-validated sigmoid calibration so raw margin distances become `0.0–1.0` probability estimates (`confidence`).
- **StratifiedGroupKFold:** Cross-validation split that preserves class ratios (**stratified**) while ensuring all related items from one `text_group` stay together (**grouped**) to prevent data leakage.
- **Haversine Distance:** Great-circle spherical distance in meters between two latitude/longitude coordinates on Earth.
- **DBSCAN (`metric="haversine"`):** Density-based spatial clustering algorithm (`Density-Based Spatial Clustering of Applications with Noise`) that groups dense geographic complaint points within radius `eps` without pre-specifying cluster count.
- **PR-AUC (Precision-Recall Area Under Curve):** Summary metric across all classification thresholds suited to imbalanced or boundary-sensitive binary tasks like duplicate detection.
- **SLA (Service-Level Agreement):** Target resolution deadline (`24h` high, `72h` medium, `120h` low) beyond which an open complaint is flagged overdue.
- **JWT (JSON Web Token, HS256) & `bcrypt`:** Signed compact authentication token (`HS256` HMAC-SHA256) paired with slow salted password hashing (`bcrypt`).

---

## 19. Viva Preparation (25 Likely Questions & Honest Project-Grounded Answers)

1. **Why build a hybrid RAG chatbot instead of calling Gemini directly?**
   Direct prompting (`gemini_no_retrieval`) hallucinated unverified figures in `13.5%` of test answers, produced `5.4%` unverified fee amounts, and falsely refused `7.5%` of valid civic questions. Grounding Gemini on curated chunks + `verify_answer_numbers()` reduced unverified fees to `0.0%` and raised out-of-scope handling clarity.
2. **How do you guarantee the chatbot does not show fake government fees or unofficial links?**
   Links are validated at startup against `sources.yaml` (`SourceAllowList`, HTTPS-only), and generated answers pass through `verify_answer_numbers()` (`verification.py`), which redacts any fee figure missing from the retrieved context and flags unmatched numbers/dates `(unverified)`.
3. **What happens if `GEMINI_API_KEY` is missing or the API hits a `429` quota limit?**
   `GeminiAskService` iterates `GEMINI_FALLBACK_MODELS` on HTTP `404`/`429`/`5xx`, then falls back to `RuleBasedAskService` (`is_simplified=true`). `HybridRetriever` switches cleanly to IDF lexical matching, and complaint analysis still runs the offline `linearsvc_norm` model (`83.0%` test accuracy) + keyword rules (`88.7%` cascade accuracy).
4. **Why did you add a follow-up query rewriter before retrieval?**
   Short follow-ups like *"and what are the fees?"* lack entity keywords, causing vector/lexical search to fail or drift. `_rewrite_followup()` resolves pronouns against the last `4` turns (via Gemini or rule-based history topic appending) before retrieving.
5. **Why pick `0.6` semantic / `0.4` lexical weight if `0.8 / 0.2` tied in the sweep?**
   In the sweep over `40` in-scope queries (`questions.json`), all weights from `0.4/0.6` to `0.8/0.2` tied at `Recall@3=1.0000` and `MRR=0.9708`, while lexical overlap remains essential when exact Hindi/Marathi/acronym keywords (*"49A"*, *"Gumasta"*, *"1916"*) appear or embeddings fail. *(And on `/ask`, `retrieve_with_scores()` keeps the `0.6/0.4` default).*
6. **How are the RAG score cutoffs (`0.50` and `0.27`) justified, and what is their main limitation?**
   They were calibrated in-sample on `questions.json` (`96.0%` separation at `0.50` hybrid; `92.0%` best lexical at `0.30`). Their limitation is that they are in-sample thresholds and have not yet been validated on `questions_heldout.json` (`0` questions currently).
7. **Why was the `hybrid` chatbot latency (`4304.1 ms`) higher than `lexical_only` (`2746.1 ms`) in `summary.md`?**
   During that benchmark run, Gemini free-tier daily quota ran out (`429 RESOURCE_EXHAUSTED`), forcing `14` hybrid queries to fail/retry through the fallback chain onto `rule_based`, inflating the mean (`median total_ms = 2203.4 ms`, `median embed_ms = 561.8 ms`).
8. **How did disk embedding caching change startup/first-request behavior?**
   Instead of re-embedding all `35` chunks via the Gemini API lazily on the first HTTP request after every server restart, `HybridRetriever` hashes each chunk + model name with SHA-256 into `.embedding_cache.json` and warms up in FastAPI `lifespan()`.
9. **Why add synthetic complaints (`175` rows) if the test set is human-written (`53` rows)?**
   With only `107` human training rows, `logreg_human_only_raw` achieved only `0.3490` CV Macro-F1 (`0.5802` test Macro-F1). Augmenting training with diverse `synthetic.csv` raised CV Macro-F1 to `0.73–0.75` (`0.81–0.84` test) while strictly excluding synthetic rows from test evaluation.
10. **How did you prevent data leakage between train and test when translating complaints across 5 scripts?**
    Parallel translations share a semantic key in `human_groups.json` (`62` groups). Using `StratifiedGroupKFold` ensures all language variants of a scenario stay solely in train or solely in test (`0` shared groups).
11. **Why choose `linearsvc_norm` (`0.8344` test F1) over `logreg_raw` (`0.8442` test F1)?**
    Model choice was frozen from 5-fold CV on the training set (`n=282`), where `linearsvc_norm` had the highest offline CV Macro-F1 (`0.7500 ± 0.0305` vs `0.7312 ± 0.0523`). Switching models by peeking at a small `n=53` test set would constitute test-set overfitting.
12. **Why did `linearsvc_norm` miss `6` of `11` `drainage` test complaints?**
    `5` of the `6` were cross-lingual translations of *"drain cover broken on footpath"*, where `footpath` strongly fired `roads_potholes` features. The `6th` was an unseen Romanized Marathi sentence scored at `0.402` confidence (caught by `needs_review`).
13. **Why use a classification cascade instead of only ML or only rules?**
    Handwritten rules alone have high precision on answered items (`0.9091`) but leave `9/53` (`17%`) unclassified (`0.7547` overall acc). Rules -> `linearsvc_norm` fallback achieves `100%` coverage and `0.8868` overall accuracy / `0.8934` Macro-F1 (`classifier_cascade_results.csv`). In the live `/analyze` endpoint, running `TrainedComplaintClassifier` first gives calibrated probabilities + `"Why this category"` explanation terms while cascading low-confidence cases (`< 0.45`) to Gemini/rules.
14. **Why is `marathi_roman` F1 lower (`0.6167`) in offline TF-IDF compared to `gemini-embedding-001` (`0.8667`)?**
    Marathi written in Latin script (*"paani"*, *"gatar"*, *"batti"*) varies widely in spelling across users; without pre-trained semantic embeddings, rare unseen Romanized n-grams miss exact lexical weights despite `normalize_complaint_text()`.
15. **How does `"Why this category"` explainability work mathematically?**
    For a predicted class, `TrainedComplaintClassifier._top_contributing_terms()` extracts positive feature weights (`coef_` averaged across `CalibratedClassifierCV` folds) multiplied by the input's TF-IDF feature values and surfaces the top `5` readable word n-grams (`complaint_classifier.py`).
16. **How did you fix the duplicate dataset shortcut in `duplicate_pairs.csv`?**
    In `v1`, all duplicates were `~20–65m` apart and negatives `~150–220m`, so distance alone gave `0.8850` F1 (`PR-AUC 0.5982`). In `v2`, `16` boundary pairs were balanced (`110–160m` positives, `30–50m` same-topic negatives), proving `combined_rf` (`F1=0.9020`, `PR-AUC=0.9487`) genuinely needs both distance (`0.5818` importance) and text/topic similarity (`0.3186` + `0.0996`).
17. **Why choose Random Forest (`combined_rf`) over Logistic Regression (`combined_logreg`) for offline duplicate scoring?**
    On boundary-balanced `v2`, non-linear `combined_rf` achieved `0.9020` F1 (`0.9487` PR-AUC) vs `0.8073` F1 (`0.7639` PR-AUC) for `combined_logreg`, because duplicate decisions have non-linear threshold interactions (same block + high text overlap vs adjacent block + unrelated issue).
18. **Why do you not chain duplicates onto another duplicate complaint?**
    Allowing `B -> A` while `A -> M` creates multi-hop trees that complicate aggregation and unlinking. `POST /officer/complaints/{id}/link-duplicate` explicitly rejects master candidates with `linked_to_complaint_id IS NOT NULL` (`422 master_is_duplicate`).
19. **How does the officer feedback loop avoid overfitting or data leakage during retraining?**
    When an officer changes `department_id`, `ComplaintCorrection` logs the text snapshot. `retrain_from_corrections.py` deduplicates rows, strips any text matching held-out `h_test`, retrains `linearsvc_norm`, and prints Before vs After metrics on the unchanged `n=53` human test set before saving (`--save`).
20. **How is DB schema migration handled safely across SQLite tests and PostgreSQL dev?**
    `ensure_schema_columns()` (`backend/app/db/base.py`) inspects existing columns on `complaints` via SQLAlchemy `inspect(engine)` and runs `ALTER TABLE` idempotently only for missing columns (`upvotes`, `linked_to_complaint_id`, `predicted_topic_id`, `prediction_confidence`, `needs_review`).
21. **How does Haversine DBSCAN hotspot detection differ from marker clustering on the map?**
    Frontend `MarkerClusterGroup` clusters visual pins by screen pixel radius (`45px`) purely for readability at current zoom. Backend `DBSCAN` runs on real spherical coordinates (`eps=500m / 6371000` radians, `min_samples=2`) to compute persistent geographic hotspot centroids and counts in `/analytics`.
22. **What security fixes were made for citizen privacy and voting integrity?**
    Public endpoints mask submitter names (`mask_citizen=True`) and omit `citizen_contact`; reference numbers use random cryptographic characters (`MCA-YYYY-XXXXXX`); upvotes enforce uniqueness via `complaint_upvotes(complaint_id, voter_key)`; and correction `text_snapshot` values require officer/admin JWT auth.
23. **How do you stop an officer from one department modifying another department's complaints?**
    FastAPI dependencies `get_current_officer()` + `_scoped_dept()` + `_assert_can_access()` compare `complaint.department_id == officer.department_id` unless `officer.role == "admin"`, returning `403 forbidden` otherwise.
24. **Why show a demo banner on the Officer Analytics panel?**
    Seeded complaints (`is_demo=true`) populate the map and stats for demonstration. Because `GET /officer/analytics` returns `includes_demo_data=true`, the UI warns assessors that metrics do not represent real citizen civic volume.
25. **If deployed to real citizens tomorrow, what are the top three improvements needed first?**
    (1) Replace centroid ward detection and coarse geo boxes with official BMC 24-ward GIS polygons; (2) collect unseen held-out evaluation questions (`questions_heldout.json`) and score the `50` chatbot answers manually; (3) add reverse-proxy rate limiting, Alembic migrations, rotated secrets, and local multilingual embeddings.

---

## 20. Gaps Summary (`NOT AVAILABLE` Items & Weakly Supported Claims)

### 20.1 Items Requiring User Input (`NOT AVAILABLE`)
1. `NOT AVAILABLE: Student author name(s), roll/seat numbers, college/university name, department, supervisor/guide name, and academic year/semester` for the title/declaration pages.
2. `NOT AVAILABLE: Target test machine hardware specs (CPU, RAM, OS build)` if your university report requires an experimental environment hardware table.
3. `NOT AVAILABLE: Manual answer-accuracy scores (0/50 graded)` in `backend/eval/answers_for_manual_scoring.csv` (`manual_score` column is currently blank).
4. `NOT AVAILABLE: Held-out chatbot evaluation results` (`backend/eval/questions_heldout.json` contains `0` questions; `--frozen` held-out run has no metrics yet).
5. `NOT AVAILABLE: Formal persisted benchmark CSV/logs for` (a) official ward polygon vs `detect_ward()` accuracy across landmarks, (b) exact cold vs warm embedding startup latency table, (c) live `check_sources.py` HTTP probe run output table, and (d) real officer production retraining improvement from `retrain_from_corrections.py`.
6. `NOT AVAILABLE: Real citizen UAT survey, SUS usability scores, or live BMC municipal traffic analytics` (system currently demonstrates behavior on seeded `is_demo` data and `DRAFT` benchmarks).

### 20.2 Weakly Supported Claims (Do Not Overstate in Report Text)
- **Ranking TF-IDF classifier variants (`logreg_raw` vs `linearsvc_norm` vs `complement_nb`):** With `n=53` test rows (`~20` scenario groups), differences under `~10` percentage points (`1–5` samples) are statistically indistinguishable. Report `linearsvc_norm` as selected via 5-fold training CV (`0.7500`), not as strictly superior to `logreg_raw` on test accuracy.
- **In-sample tuned cutoffs:** Report chatbot refusal separation (`96.0%` hybrid at `0.50`, `92.0%` lexical at `0.30`), duplicate RF decision threshold (`0.5139`), and classifier review threshold (`0.45`) explicitly as **in-sample** operating points on `DRAFT` datasets.
- **Quota-affected `hybrid` latency & fallback count:** State openly that `14/50` hybrid chatbot eval queries hit Gemini `429` daily limits and fell back to `rule_based`, skewing mean `hybrid` latency (`4304.1 ms`).
- **Ward detection & map overlay:** Describe both backend `detect_ward()` and frontend `MUMBAI_WARD_ZONES` strictly as **approximate centroid/zone lookups**, not official BMC ward boundaries.
