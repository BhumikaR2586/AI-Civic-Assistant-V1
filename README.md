# Mumbai Civic & Document AI Assistant

An independent, multilingual (`English`, `Hindi`, `Marathi`) citizen-facing assistant and municipal complaint workbench. It helps citizens explore official document procedures (Aadhaar, PAN, Passport, Voter ID, Driving Licence, Maharashtra certificates, and Mumbai BMC services), chat with a grounded Gemini RAG assistant, report & track civic complaints on an interactive map, and lets department officers manage complaints assigned to their department.

> **Disclaimer:** This is an independent civic guidance and student project tool—not an official Brihanmumbai Municipal Corporation (BMC) or Government of India portal. Always confirm fees and procedures on the official linked `.gov.in` portals.

---

## Features

- **Document & Civic Guides Directory (`/`)**: Searchable, filterable directory across Central India IDs (`Aadhaar`, `PAN`, `Instant e-PAN`, `Passport`, `Voter ID`, `Driving Licence`, `DigiLocker`), Maharashtra State (`Aaple Sarkar` Caste/Income/Domicile/Gumasta), and Mumbai BMC services with required document checklists, fees, timelines, and step-by-step instructions.
- **Conversational Gemini RAG Chatbot (`/ask`)**: Multi-turn chat with Server-Sent Events (SSE) token streaming, hybrid lexical + Gemini embedding retrieval over verified guides, PostgreSQL session history, follow-up suggestions, and feedback tracking. Falls back cleanly to deterministic rule-based matching when `GEMINI_API_KEY` is unset.
- **Civic Complaint Reporting, Nearby Duplicate Detection & Tracking (`/complaints`, `/complaints/:id`)**:
  - AI-assisted issue classification, location extraction, and editable BMC complaint drafts.
  - Interactive Leaflet + OpenStreetMap pin picker (click/drag pin, address search via Nominatim, or GPS).
  - Automatic detection of similar open complaints within 250m with **+1 Support** upvotes (auto-escalating priority to `high` at 5 supports) and live tracking by reference number (`MCA-YYYY-XXXX`).
- **Department-Level Officer Workbench & Map (`/officer/login`, `/officer`, `/officer/complaints/:id`)**:
  - JWT-authenticated role & department isolation (Roads & Traffic, Solid Waste, Storm Water Drains, Hydraulic Engineering, Streetlights, plus Admin).
  - Clustered Leaflet complaint map (`leaflet.markercluster`), Ward Zones overlay, Hotspot intensity view, SLA overdue tracking, CSV export, and live `.gov.in` source link verification.
- **About & Trust (`/about`)**: Displays the independence notice, grounding/privacy model, and allow-listed official government domains.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS 3, React Router 6, Leaflet (`react-leaflet` + `leaflet.markercluster`)
- **Backend:** FastAPI, Pydantic v2, SQLAlchemy 2.0, `psycopg` (PostgreSQL), PyJWT, `bcrypt`, `google-genai`, `httpx`, PyYAML

---

## Local Setup

### 1. Database (PostgreSQL in WSL or local)
Ensure PostgreSQL is running and create the database/user (or update `DATABASE_URL` in `backend/.env`):

```bash
psql -c "CREATE ROLE civic WITH LOGIN PASSWORD 'civic_dev_pass';"
createdb -O civic civic_assistant
```

If using PostgreSQL inside WSL2 on Windows, keep WSL running while developing:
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
- `GEMINI_API_KEY=<optional-gemini-api-key>` (optional; uses rule-based fallback if empty)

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

## Testing & Verification

- **Backend tests:**
  ```powershell
  cd backend
  ..\.venv\Scripts\pytest.exe tests
  ```
- **Frontend typecheck & production build:**
  ```powershell
  npm run typecheck
  npm run build
  ```
- **Official source URL check:**
  ```powershell
  cd backend
  ..\.venv\Scripts\python.exe scripts\check_sources.py
  ```
