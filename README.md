# MemoryBridge (Temporary Name)

> **Note:** "MemoryBridge" is a temporary working name configured in `frontend/src/app/config.ts` and `backend/app/core/config.py` for easy renaming.

Caregiver-support and reminiscence web platform for people living with memory difficulties.

## Structure

- `docs/` — Project documentation (`PROJECT_DETAILS.md`).
- `frontend/` — React + Vite + TypeScript web application.
- `backend/` — Python + FastAPI backend service.
- `supabase/migrations/` — PostgreSQL & RLS migrations.

## Phase 1 Setup (Auth, Patient Profiles & Access Control)

### 1. Apply Database Migration
Apply `supabase/migrations/001_auth_and_patients.sql` in the **Supabase Dashboard → SQL Editor** (or via `supabase db push`).
Verify that `caregiver_profiles`, `patients`, and `caregiver_patient_access` exist with Row Level Security enabled.

### 2. Backend (`backend/`)
Copy `backend/.env.example` to `backend/.env` and fill in your Supabase credentials:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (backend only; never expose to frontend)
- `SUPABASE_JWT_SECRET` (optional HS256 fallback)
- `SUPABASE_ALLOW_HS256_FALLBACK` (`false` by default; JWKS `RS256`/`ES256` is used)
- `CORS_ORIGINS` (e.g., `http://localhost:5173`)

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Run backend tests:
```bash
cd backend
python -m pytest -v
```

### 3. Frontend (`frontend/`)
Copy `frontend/.env.example` to `frontend/.env.local` and fill in public `VITE_` variables only:
- `VITE_API_BASE_URL=http://localhost:8000`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

```bash
cd frontend
npm install
npm run dev
```

Verify frontend:
```bash
cd frontend
npm run lint
npx tsc --noEmit
npm run test
npm run build
```
