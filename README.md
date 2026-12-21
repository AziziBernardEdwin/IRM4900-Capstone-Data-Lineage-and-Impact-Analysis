# DataLine — Data Lineage & Impact Analysis (IRM4900 Capstone)

First working draft of our web-based **Data Lineage & Proactive Impact Analysis** application.

## Project Structure
- `Python Scripts/Graphing.py` — SQLGlot + NetworkX SQL lineage parser
- `Python Scripts/GuardRail.py` — 4-step What-If deletion guardrail & risk scoring engine
- `database/supabase_schema.sql` — Supabase PostgreSQL schema + baseline RLS & RBAC roles
- `backend/database.py` — Local SQLite persistence mirroring the Supabase schema (with optional `.env` Supabase client) + realistic seed dataset
- `backend/main.py` — FastAPI API wiring `Graphing.py`, `GuardRail.py`, and `database.py` with CORS and basic PII masking
- `Interface/` — React 19 + TypeScript + `@xyflow/react` + `shadcn/ui` (Tailwind CSS v4) interactive frontend
- `tests/test_backend.py` — `pytest` suite testing the parser, guardrails, DB layer, and API endpoints

## Quick Start

### Backend (Python 3.12)
```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt pytest httpx
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

### Frontend (Vite + React Flow + shadcn/ui)
```powershell
cd Interface
npm install --legacy-peer-deps
npm run dev
```

Or launch both together with `.\start_demo.ps1` and open `http://localhost:5173`.

### Run Tests
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```
