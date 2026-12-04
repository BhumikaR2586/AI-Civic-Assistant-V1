# Mumbai Civic & Document AI Assistant

An independent, multilingual (`English`, `Hindi`, `Marathi`, plus `Hinglish` and Romanized Marathi support) citizen-facing assistant and municipal complaint workbench. It helps citizens explore official document procedures (Aadhaar, PAN, Passport, Voter ID, Driving Licence, Maharashtra certificates, and Mumbai BMC services), chat with a grounded hybrid-RAG assistant, submit & track civic complaints with ML classification and duplicate detection, and lets department officers manage, merge, reassign, and analyze complaints.

> **Disclaimer:** This is an independent civic guidance and student project tool—not an official Brihanmumbai Municipal Corporation (BMC) or Government of India portal. Always confirm fees and procedures on the official linked `.gov.in` portals.

---

## Features

- **Document & Civic Guides Directory (`/`)**: Searchable, filterable directory across Central India IDs (`Aadhaar`, `PAN`, `Instant e-PAN`, `Passport`, `Voter ID`, `Driving Licence`, `DigiLocker`), Maharashtra State (`Aaple Sarkar` Caste/Income/Domicile/Gumasta), and Mumbai BMC services with required document checklists, fees, timelines, and step-by-step instructions.
- **Conversational Hybrid-RAG Chatbot (`/ask`)**:
  - Multi-turn SSE streaming backed by disk-cached `gemini-embedding-001` + lexical BM25/IDF retrieval, automatic Gemini model fallback logging, standalone follow-up rewriting, inline number/fee verification, prompt-injection + score refusal, and deterministic rule-based fallback.
- **Civic Complaint Portal, Offline Classifier & Duplicate Detection (`/complaints`, `/complaints/:id`)**:
  - **Analyze cascade:** Offline calibrated TF-IDF + `LinearSVC` classifier (`backend/app/models/complaint_classifier.joblib`, returning confidence & `"Why this category"` explanation terms) → Gemini (if available) → keyword rules. Starts cleanly with fallback even if model files are absent.
  - **Interactive Leaflet + OpenStreetMap pin picker** (GPS/Nominatim search auto-fills address & landmark) + non-sequential tracking references (`MCA-YYYY-XXXXXX`).
  - **ML Duplicate Detection:** `GET /api/v1/complaints/nearby` ranks open complaints within `250m` using a learned Random Forest combining spatial distance, TF-IDF cosine similarity, and topic match (`duplicate_detector.joblib`), supporting persistent one-vote-per-client/IP **+1 Support**.
- **Department Officer Workbench, Feedback Loop & Analytics (`/officer/login`, `/officer`, `/officer/complaints/:id`)**:
  - JWT-authenticated role & department isolation (`officer` / `admin`), low-confidence `needs_review` queue, cluster merge view (`Link as Duplicate` to master complaint), department reassignment audit trail (`complaint_corrections`), clustered Leaflet map with approximate Ward Zones overlay, CSV export, and **Analytics & Haversine DBSCAN Spatial Clusters** (`GET /api/v1/officer/analytics`, clearly labeled when demo data is included).

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS 3, React Router 6, Leaflet (`react-leaflet` + `leaflet.markercluster`)
- **Backend:** FastAPI, Pydantic v2, SQLAlchemy 2.0, `psycopg` (PostgreSQL) / SQLite, PyJWT, `bcrypt`, `google-genai`, `scikit-learn`, `joblib`, `pandas`, `numpy`, `matplotlib`, `httpx`, PyYAML

---

## Local Setup (Windows PowerShell)

### 1. Database (PostgreSQL in WSL2 or SQLite)
Ensure PostgreSQL is running and create the database/user (or set `DATABASE_URL` in `backend/.env`):

```powershell
wsl -u root -e bash -c "service postgresql start; sleep infinity"
```

### 2. Backend

```powershell
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements-dev.txt
```

Configure `backend/.env` (copy from `backend/.env.example`):
- `DATABASE_URL=postgresql+psycopg://civic:civic_dev_pass@localhost:5432/civic_assistant`
- `JWT_SECRET=<your-32+-byte-secret>`
- `GEMINI_API_KEY=<optional-gemini-api-key>` (all core classifier, duplicate, and rule paths also work offline without a key)

Seed departments and officer accounts:
```powershell
cd backend
..\.venv\Scripts\python.exe scripts\seed_db.py
```

Start the API server (`http://localhost:8000`):
```powershell
..\.venv\Scripts\uvicorn.exe app.main:app --reload
```

### 3. Frontend

```powershell
npm install
npm run dev      # http://localhost:5173
```

---

## Evaluation, Retraining & Testing (Windows PowerShell)

All evaluation tables, datasets, thresholds, and limitations are documented in [docs/METHODOLOGY.md](docs/METHODOLOGY.md).

- **Offline complaint classifier evaluation & model export (`complaint_classifier.joblib`):**
  ```powershell
  cd backend
  ..\.venv\Scripts\python.exe -u scripts\evaluate_classifier.py
  ```
- **Offline duplicate detection evaluation & PR curves (`duplicate_detector.joblib`):**
  ```powershell
  cd backend
  ..\.venv\Scripts\python.exe -u scripts\evaluate_duplicates.py
  ```
- **Optional cached Gemini & `gemini-embedding-001` benchmarks (paced under Free Tier rate limits):**
  ```powershell
  cd backend
  ..\.venv\Scripts\python.exe -u scripts\evaluate_classifier_gemini.py
  ..\.venv\Scripts\python.exe -u scripts\evaluate_duplicates_gemini.py
  ```
- **Retrain classifier from officer corrections (reports before/after on held-out human test):**
  ```powershell
  cd backend
  ..\.venv\Scripts\python.exe -u scripts\retrain_from_corrections.py
  ```
- **Chatbot RAG evaluation (`DRAFT` set and `--frozen` held-out evaluation):**
  ```powershell
  cd backend
  ..\.venv\Scripts\python.exe -u scripts\evaluate_chatbot.py
  ..\.venv\Scripts\python.exe -u scripts\evaluate_chatbot.py --frozen --questions eval\questions_heldout.json
  ```
- **Full automated backend tests & frontend build:**
  ```powershell
  cd backend
  ..\.venv\Scripts\pytest.exe tests
  cd ..
  npm run typecheck
  npm run build
  ```
- **Official source URL check:**
  ```powershell
  cd backend
  ..\.venv\Scripts\python.exe scripts\check_sources.py
  ```
