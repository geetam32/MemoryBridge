# Memora Workspace Development Rules

## 1. Architecture & Stack
- **Reuse existing working implementation.** Do not rebuild the application or create parallel independent apps.
- **Stack:** React 18 + TypeScript + Vite (`frontend/`), FastAPI + Python 3.12 (`backend/`), Supabase (Auth, PostgreSQL + `pgvector`, Private Storage, RLS), FFmpeg/FFprobe (`backend/app/media/`, `backend/app/workers/video_worker.py`).
- **Modular monolith:** Keep frontend and backend responsibilities separated, use shared typed API contracts (`backend/app/schemas/` & `frontend/src/types/`), and avoid duplicated business logic.

## 2. Frontend & Accessibility
- Use installed design & React skills (`frontend-design`, `ui-ux-pro-max`, `vercel-react-best-practices`, `vercel-composition-patterns`, `web-design-guidelines`, `webapp-testing`).
- Use `21st-dev` MCP (`find`, `check`) for UI component discovery when beneficial.
- Use `juice` (`tryjuice.ai`) ONLY when explicitly approved by the user; treat generated HTML as design reference material and adapt it into Memora's React component architecture.
- **One adaptive patient experience:** All patient interaction modes must live in one adaptive patient UI (`frontend/src/features/patient/`), never four separate apps.
- **Patient-first predictability:** Respect approved personalized configurations (`language`, `text_scale`, `high_contrast`, `reduced_motion`, `voice_guidance`), keep `Stop`, `Help`, `Skip`, and `Home` accessible, and avoid unnecessary animations in patient views.

## 3. Artificial Intelligence & Safety
- AI suggestions (Memory Curator, Knowledge Graph Extractor, Caregiver Insights) are **never** verified personal facts until approved by an authorized caregiver.
- Personal information in patient-facing responses must come strictly from authorized, caregiver-approved sources. Unknown information remains unknown.
- Never fabricate relationships, appointments, memories, or visits.
- Never infer dementia stages, clinical diagnoses, or provide autonomous medical advice.
- Maintain evidence/source references, information freshness, and caregiver review workflows. Use structured model outputs where practical.

## 4. Patient Autonomy & Dignity
- Support patient choices and preferences.
- Never introduce memory scores, compulsory recall tests, or performance pressure.
- Do not automatically reduce patient independence.
- Do not continuously monitor microphones or cameras.
- Do not introduce automatic facial recognition or family voice impersonation.

## 5. Privacy & Security
- Never print, commit, or expose API credentials, tokens, or `SUPABASE_SERVICE_ROLE_KEY`. Keep service-role keys strictly on the backend; never place secrets in `VITE_*` variables.
- Enforce patient isolation, `require_patient_access`, owner-only approval/sharing guards, and `speech_cloud_consent` checks.
- Use private Supabase storage buckets (`memory-originals`, `memory-thumbnails`, `voice-recordings`, `generated-video`) with signed URLs.
- Use synthetic data during development. Never send real patient photos, recordings, medical info, or personal memories to external design services (e.g., Juice).
- Never apply production database changes without explicit user approval.

## 6. Bounded Task Workflow
For each implementation task:
1. Explain intended work and identify any required manual actions.
2. Inspect relevant existing implementation and select applicable installed skills.
3. Define a bounded plan and implement only the requested scope.
4. Run relevant checks (`tsc`, `vite build`, `eslint`, `vitest`, `pytest`) and report actual observed results without concealing failures or mocking passes.
5. Identify remaining blockers and stop at the requested task boundary.
