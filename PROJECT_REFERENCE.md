# Mumbai Civic & Document AI Assistant — Complete Project Reference

> **Purpose:** Technical reference covering the architecture, data models, AI/RAG pipeline, API endpoints, frontend views, configuration, seeded credentials, and recent customizations of the **Mumbai Civic & Document AI Assistant** (`mumbai-civic-assistant`).  
> **Disclaimer:** Independent student & civic guidance tool — **not** an official Brihanmumbai Municipal Corporation (BMC) or Government of India portal.

---

## 1. High-Level Overview

The application is a multilingual (**English `en`**, **Marathi `mr`**, **Hindi `hi`**) citizen guidance platform and municipal complaint management system with four core pillars:

1. **Document & Service Guides Directory (`/`)** — Searchable, jurisdiction-filtered catalog covering **15 verified services** across Central India IDs (`Aadhaar`, `PAN`, `Instant e-PAN`, `Passport`, `Voter ID`, `Driving Licence`, `DigiLocker`), Maharashtra State (`Aaple Sarkar` Caste/Income/Domicile, Shops & Establishments/Gumasta), and Mumbai BMC services (Birth/Death, Marriage, Property Tax, Water Connection, Trade/Hawker Licenses).
2. **Conversational Gemini RAG Chatbot (`/ask`)** — Multi-turn SSE-streaming assistant backed by hybrid lexical + `gemini-embedding-001` retrieval over curated catalogs and markdown guides (`aadhaar.md`, `pan_card.md`, `central_ids_other.md`, `mumbai_and_maharashtra.md`), automatic Gemini model fallback (e.g., `503`/`404`/`429` fallback chain), compact collapsible guide references, Markdown rendering, PostgreSQL/SQLite session persistence, and deterministic rule-based fallback when Gemini is unavailable.
3. **Civic Complaint Registration, Duplicate Detection & Live Tracking (`/complaints`, `/complaints/:id`)** — Two-mode citizen portal (**Raise a Complaint** vs **Track Your Complaint**) featuring AI-assisted category/location extraction, interactive Leaflet/OpenStreetMap pin picker with GPS/search auto-fill, 250m nearby duplicate detection with **+1 Support** upvotes (auto-escalating priority to `high` at 5 supports), and live timeline tracking (`MCA-YYYY-XXXX`).
4. **Department Officer Workbench & Map (`/officer/login`, `/officer`, `/officer/complaints/:id`)** — JWT-authenticated workbench with department-level access control (`officer` scoped to one department; `admin` across all departments), clustered Leaflet complaint map (`MarkerClusterGroup`), Ward Zones overlay, Hotspot intensity view, SLA overdue tracking, CSV export, and live `.gov.in` source verification.

---

## 2. Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18 (`^18.3.1`), TypeScript (`^5.5.4`), Vite (`^5.4.6`), Tailwind CSS 3 (`^3.4.13`), React Router 6 (`^6.26.2`), Leaflet (`^1.9.4`), `react-leaflet` (`^4.2.1`), `leaflet.markercluster` (`^2.0.0`) |
| **Backend** | Python 3.12, FastAPI (`>=0.110`), Pydantic v2 (`>=2.6`) + `pydantic-settings`, SQLAlchemy 2.0 (`>=2.0`), PostgreSQL (`psycopg[binary]>=3.2`) / SQLite (`aiosqlite`), PyJWT (`>=2.8`), `bcrypt` (`>=4.1`), `google-genai` (`>=1.0`), `httpx`, PyYAML (`>=6.0`) |
| **Testing & Tooling** | `pytest` (100 backend tests across 15 test modules), `tsc --noEmit`, `vite build`, `scripts/check_sources.py` |

---

## 3. System Architecture

```mermaid
flowchart LR
    UI["React + Vite Frontend\n(Home, Ask, Complaints, Track, Officer)"] -->|HTTP / SSE| API["FastAPI App (/api/v1)\nCORS + X-Request-ID Middleware"]
    API --> RAG["HybridRetriever\n(Lexical + gemini-embedding-001)"]
    API --> AskSvc["GeminiAskService\n(Model Fallback -> RuleBasedAskService)"]
    API --> CompSvc["GeminiComplaintAnalyzer\n(-> RuleBasedComplaintService)"]
    API --> Store["Complaint Store & Ward/Geo Engine\n(24 BMC Wards, 250m Nearby, SLA)"]
    API --> Auth["JWT + bcrypt Auth\n(Officer Dept Isolation / Admin)"]
    AskSvc --> DB[("PostgreSQL / SQLite\nSQLAlchemy 2.0")]
    Store --> DB
    Auth --> DB
    Catalog["YAML + Markdown Data\n(topics, sources, services, channels, guides/)"] --> RAG
    Catalog --> AskSvc
    Catalog --> CompSvc
```

---

## 4. Repository Structure

```text
e:\College\major\
├── README.md
├── PROJECT_REFERENCE.md
├── package.json / tsconfig.json / tailwind.config.ts / vite.config.ts
├── requirements.txt / requirements-dev.txt
├── src/                                  # React + TypeScript Frontend
│   ├── api/
│   │   ├── client.ts                     # Typed fetch wrapper, SSE reader, JWT storage
│   │   └── types.ts                      # Shared TypeScript interfaces
│   ├── components/
│   │   ├── AppShell.tsx / AppHeader.tsx / BottomNav.tsx / AppFooter.tsx
│   │   ├── ChatMarkdown.tsx              # Safe Markdown renderer + streaming cursor
│   │   ├── DisclaimerBanner.tsx / LanguageSwitcher.tsx / icons.tsx
│   │   ├── ServiceGuideDetail.tsx        # ServiceGuideCard + ServiceGuideModal
│   │   ├── map/
│   │   │   ├── ComplaintsMapView.tsx     # MarkerClusterGroup + Ward Zones + Hotspots
│   │   │   ├── LocationPickerMap.tsx     # Nominatim search, GPS, draggable pin
│   │   │   ├── mapIcons.ts               # Pin icons, status colors, priority badges
│   │   │   └── mumbaiWardsGeo.ts         # Ward boundary GeoJSON overlay
│   │   ├── states/                       # EmptyState, ErrorState, LoadingState
│   │   └── ui/                           # Button, Card, Chip, TextField, SkipToContent
│   ├── i18n/                             # I18nProvider, dictionaries/{en,hi,mr}.json
│   ├── pages/
│   │   ├── HomePage.tsx                  # Service directory & guide modal
│   │   ├── AskPage.tsx                   # Conversational Gemini RAG chatbot
│   │   ├── ComplaintPage.tsx             # 2-mode Raise / Track complaint portal
│   │   ├── TrackComplaintPage.tsx        # Live status, map & action timeline
│   │   ├── AboutPage.tsx                 # Independence notice & allow-listed domains
│   │   ├── PlaceholderPage.tsx
│   │   └── officer/
│   │       ├── OfficerLoginPage.tsx
│   │       ├── OfficerDashboardPage.tsx
│   │       └── OfficerComplaintDetailPage.tsx
│   └── router/routes.tsx
└── backend/
    ├── .env / .env.example
    ├── scripts/
    │   ├── seed_db.py                    # Seed departments, officers, optional sample complaints
    │   └── check_sources.py              # Polite HTTP + robots.txt verifier for official URLs
    ├── tests/                            # 15 pytest suites (100 tests)
    └── app/
        ├── main.py                       # FastAPI factory, lifespan, middleware, routers
        ├── config.py                     # Pydantic Settings (.env)
        ├── auth.py                       # bcrypt + HS256 JWT + RBAC dependencies
        ├── errors.py / logging_config.py / messages.py
        ├── api/                          # health, meta, topics, ask, auth, complaints, officer, feedback
        ├── data/
        │   ├── topics.yaml               # 16 topics (5 complaint-enabled)
        │   ├── sources.yaml              # 13 allow-listed official domains
        │   ├── services.yaml             # 15 detailed service guides
        │   ├── channels.yaml             # 4 official BMC channels
        │   └── guides/*.md               # Curated RAG markdown guides
        ├── db/
        │   ├── base.py                   # Engine, session factory, ensure_schema_columns()
        │   ├── models.py                 # 7 ORM models
        │   └── seed.py                   # sync_departments & seed_demo_data
        ├── domain/                       # Catalog loaders, matching, geo/SLA, mumbai_wards, source_checker
        ├── rag/retriever.py              # HybridRetriever (lexical + Gemini embeddings)
        ├── schemas/                      # Pydantic v2 request/response models
        └── services/
            ├── gemini_ask.py             # GeminiAskService + model fallback + dynamic follow-ups
            ├── gemini_complaints.py      # GeminiComplaintAnalyzer
            ├── rule_based.py             # Deterministic fallback for Ask & Complaints
            └── complaint_store.py        # Complaint creation, ref IDs, nearby search, upvotes
```

---

## 5. Backend Deep Dive (`backend/app/`)

### 5.1 Configuration (`app/config.py`)
`Settings` loads `env_file=".env"` (relative to `backend/`, so `uvicorn` must be run from `backend/`):

| Variable | Default / Current Role |
| :--- | :--- |
| `ENVIRONMENT` | `development` \| `test` \| `production` |
| `LOG_LEVEL` | `INFO` (also `DEBUG`, `WARNING`, `ERROR`) |
| `CORS_ORIGINS` | Comma-separated origins (`http://localhost:5173,http://localhost:3000`) |
| `DATABASE_URL` | `sqlite:///./civic_assistant.db` by default; `postgresql+psycopg://...` in `.env` |
| `AUTO_CREATE_TABLES` | `True` — runs `Base.metadata.create_all`, `ensure_schema_columns`, and `sync_departments` on startup |
| `JWT_SECRET` / `JWT_ALGORITHM` / `JWT_EXPIRE_MINUTES` | HS256 signing secret, 480 minutes (8 hours) |
| `GEMINI_API_KEY` | Optional; if empty, `GeminiAskService`, `GeminiComplaintAnalyzer`, and embeddings fall back cleanly |
| `GEMINI_MODEL` | Primary model (`.env.example` / default: `gemini-2.5-flash`; `.env` currently uses `gemini-3.8-flash`) |
| `GEMINI_FALLBACK_MODELS` | Comma-separated fallback chain (`"gemini-3.5-flash-lite,gemini-3.5-flash"`) |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` (3072-dim vectors) |
| `ALLOW_UNVERIFIED_DATA` | `True` — hides unverified entries when set to `False` |

### 5.2 Curated Data & Grounding (`app/data/` & `app/domain/`)
At startup, `create_app()` fails fast (`ConfigurationError`) if any YAML catalog fails validation:
- **`topics.yaml` (16 topics)**:
  - **Complaint-enabled (`complaint_enabled: true`, 5 departments)**: `solid_waste`, `roads_potholes`, `drainage`, `water_supply`, `streetlights`.
  - **Informational / Services (11 topics)**: `contacts_helplines`, `birth_death_certificates`, `marriage_registration`, `revenue_certificates`, `property_tax`, `licenses_permits`, `aadhaar_card`, `pan_card`, `passport`, `voter_id`, `driving_license`.
- **`sources.yaml` (13 allow-listed domains)**: `portal.mcgm.gov.in`, `www.mcgm.gov.in`, `aaplesarkar.mahaonline.gov.in`, `mumbaipolice.gov.in`, `mumbaicity.gov.in`, `uidai.gov.in`, `www.incometax.gov.in`, `www.onlineservices.nsdl.com`, `www.pan.utiitsl.com`, `www.passportindia.gov.in`, `voters.eci.gov.in`, `parivahan.gov.in`, `www.digilocker.gov.in`. Every URL in `services.yaml` and `channels.yaml` must belong to an allow-listed host for its topic.
- **`services.yaml` (15 guides)**:
  - **BMC (6)**: `birth_death_certificate`, `marriage_registration`, `property_tax`, `water_connection_bills`, `trade_license`, `hawker_license`.
  - **Maharashtra State (2)**: `revenue_certificates`, `shops_establishments`.
  - **Central Govt (7)**: `aadhaar_card`, `pan_card`, `instant_epan`, `passport`, `voter_id`, `driving_license`, `digilocker`.
- **`guides/*.md` (4 markdown docs)**: `aadhaar.md`, `pan_card.md`, `central_ids_other.md`, `mumbai_and_maharashtra.md` — chunked by `##` headings for RAG retrieval.

### 5.3 Hybrid RAG & Gemini AI Pipeline (`app/rag/retriever.py`, `app/services/gemini_ask.py`)
1. **`HybridRetriever`**:
   - Indexes both catalog services (`service:<id>`) and markdown sections (`guide:<stem>:<idx>`).
   - Computes normalized lexical overlap (including Devanagari Unicode tokens `[\w\u0900-\u097F]+` and title-hit weighting `1.5x`).
   - If `GEMINI_API_KEY` is configured, lazily embeds all chunks with `gemini-embedding-001` and ranks using **`0.6 * cosine_similarity + 0.4 * normalized_lexical`**; if embedding fails, gracefully falls back to lexical-only scoring.
2. **`GeminiAskService`**:
   - **Automatic Model Fallback**: Builds a deduplicated chain `[GEMINI_MODEL, *gemini_fallback_model_list]` via `_build_model_chain()`. On `google.genai.errors.APIError` with status codes `404`, `429`, `500`, `502`, `503`, `504` (`_should_try_next_model`), both `ask()` and `ask_stream()` automatically try the next model in the chain (e.g., `gemini-3.8-flash` on `503` → `gemini-3.5-flash-lite`) before falling back to `RuleBasedAskService`. Auth errors like `401` do not retry other models. In `ask_stream()`, fallback retries only occur if no tokens have been streamed yet.
   - **Complaint Pre-Routing in Streaming**: If `req.question` matches a complaint topic + complaint signal (`has_complaint_signal`), `ask_stream()` delegates to `RuleBasedAskService` so the UI displays the **Report & Pin on Map →** action button.
   - **Focused Guide Matching & `guide_display`**:
     - Matches `req.question` directly before falling back to the last `user` turn in history.
     - Attaches **1** focused service unless comparison/multi-option hints (`compare`, `difference`, `vs`, `options`, etc.) are present.
     - Sets `guide_display` on `AskResponse`: `"none"` (no matched services / unsupported / complaint), `"full"` (explicit full-guide/overview request, or `RuleBasedAskService` default), or `"compact"` (normal/follow-up Gemini answers).
   - **Dynamic Multilingual Follow-ups (`_build_follow_ups`)**: Tracks whether documents, fees/timeline, steps, or sub-services were already discussed in recent user turns and returns up to 3 unasked follow-up questions in `en`, `hi`, or `mr`.
3. **`GeminiComplaintAnalyzer` (`app/services/gemini_complaints.py`)**:
   - Uses Gemini JSON mode (`temperature=0.1`) to extract `category_id`, `location`, `landmark`, `priority`, and `confidence`, falling back to `RuleBasedComplaintService` when `GEMINI_API_KEY` is unset or an API error occurs.

### 5.4 Database Schema (`app/db/models.py`)
7 SQLAlchemy ORM tables:
- **`departments`**: `id` (PK), `name`, `names` (JSON), `description`.
- **`users`**: `id`, `email` (unique), `password_hash` (`bcrypt`), `full_name`, `role` (`officer` | `admin`), `department_id` (FK nullable for admin), `ward`, `is_active`, `created_at`.
- **`complaints`**: `id`, `reference_no` (`MCA-YYYY-XXXX`), `topic_id`, `department_id` (FK), `title`, `description`, `location_text`, `landmark`, `ward`, `latitude`, `longitude`, `status` (`submitted` | `assigned` | `in_progress` | `resolved` | `rejected`), `priority` (`low` | `medium` | `high`), `upvotes` (int), `language`, `citizen_name`, `citizen_contact`, `assigned_officer_id` (FK), `is_demo`, `created_at`, `updated_at`, `resolved_at`.
- **`complaint_updates`**: Audit trail (`actor_name`, `actor_role`, `actor_user_id`, `old_status`, `new_status`, `note`, `created_at`) with cascade delete.
- **`chat_sessions` & `chat_messages`**: Persistent multi-turn conversation history (`session_id`, `role`, `content`, `intent`, `topic_id`).
- **`feedback_entries`**: `rating` (`up` | `down`), `request_id`, `comment`, `created_at`.

### 5.5 Geospatial, Ward Detection, Upvotes & SLA (`app/domain/`, `app/services/complaint_store.py`)
- **24 Mumbai BMC Wards (`mumbai_wards.py`)**: `detect_ward()` matches locality aliases first (e.g., `andheri west` → `K/West`), then falls back to nearest representative ward centroid if coordinates fall within the Mumbai bounding box (`18.85 <= lat <= 19.32` and `72.75 <= lng <= 73.02`).
- **Nearby Duplicate Detection**: `GET /api/v1/complaints/nearby` uses Haversine distance (`haversine_meters`) over open complaints (`submitted`, `assigned`, `in_progress`) within `radius_m` (default `200m`; UI queries `250m`).
- **+1 Support & Auto-Escalation**: `POST /api/v1/complaints/{id}/upvote` increments `upvotes` on open complaints; reaching **`5` supports** automatically escalates priority to **`high`** and records a system `ComplaintUpdate`.
- **SLA Overdue Calculation (`geo.py`)**: Open complaints exceed SLA when `complaint_age_hours > limit`: `high` = **24h**, `medium` = **72h**, `low` = **120h**.

### 5.6 API Endpoints Summary

| Group | Method & Path | Purpose / Auth |
| :--- | :--- | :--- |
| **System** | `GET /health` | Health & version check (public) |
| | `GET /api/v1/meta`, `GET /api/v1/sources` | App disclaimer, languages, allow-listed source rules (public) |
| | `POST /api/v1/feedback` | Store thumbs up/down feedback (`202`, public) |
| **Guides** | `GET /api/v1/topics` | Localized topics + example questions (`?lang=en\|mr\|hi`) |
| | `GET /api/v1/services`, `GET /api/v1/services/{id}` | Filterable service guides (`jurisdiction`, `topic`, `q`) |
| **Chatbot** | `POST /api/v1/ask` | Non-streaming RAG/fallback answer + DB persistence |
| | `POST /api/v1/ask/stream` | SSE stream (`event: chunk`, `event: meta`, `event: done`) + DB persistence |
| | `GET /api/v1/ask/history/{session_id}` | Stored conversation transcript |
| **Complaints** | `GET /api/v1/complaints/departments` | List complaint departments |
| | `GET /api/v1/complaints/nearby` | Open complaints within radius (`lat`, `lng`, `topic_id`, `radius_m`) |
| | `POST /api/v1/complaints/analyze` | AI/rule-based category & location extraction |
| | `POST /api/v1/complaints/draft` | Editable BMC complaint draft + official channels |
| | `POST /api/v1/complaints` | Submit complaint (`201`, generates `MCA-YYYY-XXXX`) |
| | `POST /api/v1/complaints/{id}/upvote` | Increment `+1 Support` (auto-escalates at 5) |
| | `GET /api/v1/complaints/track/{reference_no}` | Public status & timeline lookup |
| **Auth** | `POST /api/v1/auth/login` | Email + password → Bearer JWT |
| | `GET /api/v1/auth/me` | Current authenticated user (`Bearer` required) |
| **Officer** | `GET /api/v1/officer/stats` | Status counts, high-priority count, SLA overdue count (`officer`/`admin`) |
| | `GET /api/v1/officer/officers` | Active officers in department (`officer`/`admin`) |
| | `GET /api/v1/officer/complaints` | Filtered & searched complaints (`status`, `priority`, `ward`, `overdue_only`, `q`) |
| | `GET /api/v1/officer/complaints/export.csv` | UTF-8 CSV download (up to 200 rows) |
| | `GET /api/v1/officer/complaints/map` | Geo-pinned complaints for map view |
| | `GET /api/v1/officer/complaints/{id}` | Single complaint detail (department-scoped) |
| | `PATCH /api/v1/officer/complaints/{id}` | Update `status`, `priority`, `assigned_officer_id`, `note` + audit entry |
| | `POST /api/v1/officer/sources/check` | Live HTTP + `robots.txt` check of all catalog URLs |

---

## 6. Frontend Deep Dive (`src/`)

### 6.1 Routing (`src/router/routes.tsx`) & Shell (`src/components/AppShell.tsx`)
- `/` → `HomePage` (Directory + `ServiceGuideModal`)
- `/ask` → `AskPage` (Gemini RAG Chatbot)
- `/complaints` (and `/report`) → `ComplaintPage` (Raise / Track Complaint)
- `/complaints/:id` → `TrackComplaintPage` (Live Tracker + Map + Timeline)
- `/officer/login` → `OfficerLoginPage`
- `/officer` → `OfficerDashboardPage` (Stats, Split/Map/List views, Filters, CSV Export, Live Source Check)
- `/officer/complaints/:id` → `OfficerComplaintDetailPage` (Status/Priority/Assignee/Note Workbench)
- `/about` → `AboutPage`

`AppHeader` provides desktop navigation and a menu drawer; `BottomNav` provides mobile navigation; `LanguageSwitcher` persists `en` / `mr` / `hi` across pages via `I18nProvider`.

### 6.2 Chatbot UI (`src/pages/AskPage.tsx` & `src/components/ChatMarkdown.tsx`)
- **Starter Experience**: Displays **6 curated starter questions** across distinct fields (`aadhaar_card`, `pan_card`, `passport`, `revenue_certificates`, `birth_death_certificates`, `roads_potholes`) without cluttering category tabs.
- **Streaming Bubble & Markdown**: Streams SSE tokens directly into the assistant bubble with a 3-dot `"Thinking…"` indicator before the first token, renders Markdown safely (`**bold**`, `*italic*`, `` `code` ``, lists, `https://` links) via `ChatMarkdown`, and shows a pulsing cursor while streaming.
- **Collapsible Guide Reference**: Respects `guide_display` (`"compact"` shows a sleek reference bar with `Official portal ↗` + `Full guide ▾` expand toggle; `"full"` expands `ServiceGuideCard` inline; `"none"` hides it).
- **Active Context Strip**: Shows the active topic/service at the top of the conversation with a `View full guide ↗` button opening `ServiceGuideModal`.
- **Actions**: `Copy` button (`Copied ✓`), `👍` / `👎` feedback buttons, and dynamic `follow_up_suggestions` pills.

### 6.3 Citizen Complaint Portal (`src/pages/ComplaintPage.tsx` & `LocationPickerMap.tsx`)
- **2-Option Mode Switcher**: Clean top tabs for **Raise a Complaint** vs **Track Your Complaint** (with recent browser-submitted `MCA-YYYY-XXXX` chips stored in `sessionStorage`).
- **3-Section Raise Flow**:
  1. **Describe the issue**: Problem textarea + fallback category selector if AI classification needs clarification.
  2. **Location & map pin**: Upper `Where is it? (area, street)` and `Nearby landmark` fields paired with `LocationPickerMap` (Nominatim address search, **Use GPS**, clickable/draggable pin). Picking via GPS or search automatically populates the upper area/street and landmark fields (showing an `"Auto-filled from GPS"` / `"Auto-filled from map"` badge) and falls back to `GPS (lat, lng)` if reverse geocoding fails. Displays similar open complaints within **250m** with **+1 Support**.
  3. **Contact details (optional)**: Single aligned 2-column row (`Your name` and `Phone or email`, without repetitive `(optional)` labels). Citizen-facing priority selection was removed so complaints submit with **`priority: "medium"`** by default for officer triage.
- Supports both **Submit & Get Tracking ID** (direct DB submission) and **Prepare official draft** (editable draft + official BMC channels).

### 6.4 Officer Map (`src/components/map/ComplaintsMapView.tsx`)
- Uses `MarkerClusterGroup` from `leaflet.markercluster@2.0.0` (imported as a named ESM export and instantiated via `new MarkerClusterGroup(...)` for compatibility with Vite + Leaflet 1.9.4).
- Includes status/high-priority legend, **Ward Zones** GeoJSON toggle, **Hotspot Intensity** circle overlay toggle, and popup action links to `/officer/complaints/:id`.

---

## 7. Seeded Accounts & Demo Data (`backend/app/db/seed.py`)

All seeded officer/admin accounts share the password **`xxxxxxx`**:

| Email | Role | Department | Ward |
| :--- | :--- | :--- | :--- |
| `roads.officer@civic.local` | `officer` | `roads_potholes` (Roads & Traffic Engineering) | G/North (Dadar / Mahim / Dharavi) |
| `waste.officer@civic.local` | `officer` | `solid_waste` (Solid Waste Management) | K/West (Andheri West / Juhu / Versova) |
| `drainage.officer@civic.local` | `officer` | `drainage` (Storm Water Drains) | H/East (Bandra East / BKC / Santacruz East) |
| `water.officer@civic.local` | `officer` | `water_supply` (Hydraulic Engineering) | K/East (Andheri East / Jogeshwari East) |
| `lights.officer@civic.local` | `officer` | `streetlights` (Street Lighting & Electrical) | F/North (Matunga / Sion) |
| `admin@civic.local` | `admin` | All departments (`None`) | — |

Running `seed_db.py --with-samples` also seeds 20 sample Mumbai complaints across all 5 departments (`MCA-YYYY-1001` through `1020`).

---

## 8. Running, Seeding & Verifying

### Start Backend (`http://localhost:8000`)
Must be run from `backend/` so `Settings` loads `backend/.env`:
```powershell
cd backend
..\.venv\Scripts\python.exe scripts\seed_db.py
..\.venv\Scripts\uvicorn.exe app.main:app --reload
```
*(Optional: append `--with-samples` to `seed_db.py` to seed 20 sample complaints.)*

### Start Frontend (`http://localhost:5173`)
```powershell
npm install
npm run dev
```

### Verification Commands
- **Backend test suite (100 tests)**:
  ```powershell
  cd backend
  ..\.venv\Scripts\pytest.exe tests
  ```
- **Frontend TypeScript check & production build**:
  ```powershell
  npm run typecheck
  npm run build
  ```
- **Live official source URL verification**:
  ```powershell
  cd backend
  ..\.venv\Scripts\python.exe scripts\check_sources.py
  ```
