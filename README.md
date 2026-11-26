# MemoryBridge (Temporary Working Name)

> **Note:** "MemoryBridge" is a temporary working name configured in `frontend/src/app/config.ts` and `backend/app/core/config.py` for easy renaming.

Caregiver-support and reminiscence web platform for people living with memory difficulties.

## Architecture

- **Frontend (`frontend/`):** React 18 + Vite + TypeScript + TanStack Query + Recharts + Supabase Auth.
- **Backend (`backend/`):** Python + FastAPI + Pydantic v2 + four bounded AI agents + central orchestrator.
- **Database & Storage (`supabase/`):** Supabase PostgreSQL (RLS enabled), Supabase Auth, and private Storage buckets (`memory-originals`, `memory-thumbnails`, `voice-recordings`, `generated-video`).
- **AI & Media Providers (backend-only):**
  - **LLM & Multimodal:** Google Gemini (`gemini-2.5-flash` / `gemini-3.8-flash`) with Groq (`qwen/qwen3.8-27b`) fallback.
  - **Speech-to-Text:** Gemini (`gemini-3.5-transcribe`) with Groq Whisper (`whisper-large-v3-turbo`) fallback for English, Telugu, and Tenglish.
  - **Text-to-Speech:** Gemini (`gemini-3.8-flash-tts`).
  - **Image-to-Video:** Magic Hour (`ltx-2.5`) and Replicate (`wan-video/wan-2.1-i2v-480p`).
  - **Video Composition:** FFmpeg + FFprobe worker (`backend/app/workers/video_worker.py`).

## Database Migration Order

Apply in **Supabase Dashboard → SQL Editor** (or `supabase db push`) in order:
1. `supabase/migrations/001_auth_and_patients.sql` (applied)
2. `supabase/migrations/002_memories_media_and_approvals.sql` (applied)
3. `supabase/migrations/003_memory_approval_rpcs.sql` (applied)
4. `supabase/migrations/004_sessions_videos_insights_notifications.sql` (sessions, activities, conversation turns, observations, video jobs, recommendations, notifications, and private storage policies)

## Local Development

### Backend
```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env   # Fill in Supabase & AI provider keys
uvicorn app.main:app --reload
```

### Video Background Worker (Optional Standalone Process)
```bash
cd backend
python -m app.workers.video_worker
```

### Frontend
```bash
cd frontend
npm install
cp .env.example .env.local   # Fill in VITE_API_BASE_URL, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
npm run dev
```

## Verification Commands

```bash
# Backend tests
cd backend && .venv\Scripts\python.exe -m pytest -v

# Frontend tests, typecheck & production build
cd frontend && npm run build && npm test -- --run
```

## Production Deployment (Vercel + Render + Supabase)

1. **Supabase:** Apply `004_sessions_videos_insights_notifications.sql` in SQL Editor; add your Vercel production domain to Auth Redirect URLs.
2. **Render (`render.yaml`):** Deploy `memorybridge-api` (Web Service, root `backend`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health `/health`) and `memorybridge-video-worker` (Background Worker, start `python -m app.workers.video_worker`). Ensure FFmpeg is available in the Render environment. Set `CORS_ORIGINS` to your Vercel URL.
3. **Vercel (`frontend/vercel.json`):** Connect repo with root directory `frontend`, build `npm run build`, output `dist`, and set `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
