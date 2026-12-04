# MemoryBridge — Codebase Audit & Implementation Gap Analysis Report

**Document Date:** 26 November 2026  
**Auditor:** Senior Software Architect & Full-Stack Code Auditor  
**Project:** MemoryBridge (Temporary Working Name)  
**Target Milestone:** Hackathon — 18 December 2026  
**Repository Working Path:** `F:\Projects\MemoryBridge-main`

---

## 1. Executive Summary

A comprehensive, read-only code audit and implementation gap analysis was performed on the `MemoryBridge` repository. The goal was to verify the actual implementation status of all frontend components, backend endpoints, database migrations, Supabase configurations, and AI services against the official **MemoryBridge Technical Learning & Build Guide (v1.0)**.

### Key Takeaway
The repository represents a **high-quality, cleanly designed Phase 1 foundation**, but the majority of user-facing features currently running in the UI are **visual prototypes relying on hardcoded sample data and in-memory mock state**.

1. **What is genuinely working (Phase 1 Foundation):**
   - **Supabase Database & RLS:** `supabase/migrations/001_auth_and_patients.sql` implements PostgreSQL schema, triggers, and robust Row-Level Security (RLS) for `caregiver_profiles`, `patients`, and `caregiver_patient_access`.
   - **FastAPI Core & Patient API:** Full token verification (JWKS RS256/ES256 with HS256 fallback), tenant isolation, patient CRUD, and caregiver access delegation endpoints (`/health`, `/api/v1/me`, `/api/v1/patients*`) are fully functional with passing unit tests.
   - **Caregiver Auth & Patient Profile UI:** Supabase Auth registration, login, and the `PatientProfilePage` are genuinely integrated with the backend API and database.
   - **UI Design System:** The light presentation colour palette (White, Light Grey, Soft Lavender, Pastel Cyan, Mint Green, Peach), responsive typography, layout shell, and accessibility styling match the guide specifications.

2. **What is currently simulated / prototype-only:**
   - **Caregiver Dashboard, Sessions, Insights, and Memory Videos:** All data displayed on these pages comes from `frontend/src/data/sampleData.ts`. Interactive demo bars (`AsyncStateBar`) simulate network latency and states via `setTimeout()`.
   - **Personal Memory Library & Curator Review:** Uploading a memory does not upload a file to Supabase Storage or create database records; it displays a simulation banner. Reviewing and approving/rejecting a memory only mutates React in-memory state in `AppProviders`.
   - **All Four AI Agents:** The `backend/app/agents/` files (`orchestrator.py`, `memory_curator.py`, `conversation_companion.py`, `video_director.py`, `caregiver_insights.py`) and provider adapters (`gemini.py`, `speech.py`, `image_to_video.py`) are **single-line placeholder comment files**. No Google GenAI SDK, speech SDK, or image-to-video API is integrated.
   - **Patient Experience:** The voice companion page displays hardcoded strings upon button toggles with no Web Audio recording, Speech-to-Text, LLM grounding, or Text-to-Speech. The memory viewer plays no audio.
   - **Backend Route Inclusion:** `backend/app/api/v1/router.py` only mounts `auth` and `patients`. Routes for `memories.py`, `sessions.py`, `conversation.py`, `videos.py`, and `insights.py` are placeholder files.

3. **Critical Security Finding:**
   - A plain text configuration file `memorybridgebackend.env.txt` exists in the repository root directory.
   - The React route `/caregiver` in `frontend/src/app/router.tsx` is **not protected** by `RequireCaregiver`. Any unauthenticated user can access the Caregiver Dashboard.

---

## 2. Existing Technology Stack

| Layer | Component | Specified in Documentation | Actual Repository Implementation | Verification Details |
|---|---|---|---|---|
| **Frontend** | Framework & Runtime | React + Vite (TypeScript) | **React 18.3.1**, **Vite 5.4.11**, **TypeScript 5.6.2** | Verified in `frontend/package.json` |
| **Frontend** | Router | React Router DOM v6 | **react-router-dom 6.28.0** | Verified in `frontend/package.json` |
| **Frontend** | Data Fetching | TanStack React Query v5 | **@tanstack/react-query 5.61.5** | Verified in `frontend/package.json` |
| **Frontend** | Validation | Zod | **zod 3.23.8** | Used in auth & patient forms |
| **Frontend** | Visualisations | Recharts | **recharts 2.13.3** | Used in `InsightsPage.tsx` |
| **Frontend** | Icons | Lucide React | **lucide-react 0.460.0** | Verified in `frontend/package.json` |
| **Backend** | Framework | Python 3.11+ / FastAPI | **FastAPI >= 0.115.0**, **Uvicorn >= 0.32.0** | Verified in `backend/requirements.txt` |
| **Backend** | Validation & Config | Pydantic / Pydantic Settings | **pydantic-settings >= 2.6.0** | Verified in `backend/app/core/config.py` |
| **Backend** | Authentication / JWT | PyJWT | **PyJWT[crypto] >= 2.10.0** | Verified in `backend/app/core/security.py` |
| **Backend** | HTTP Client | HTTPX | **httpx >= 0.27.0** | Used for testing & external calls |
| **Backend** | Testing | Pytest | **pytest >= 8.3.0** | 8 passed, 1 skipped in test suite |
| **Database** | PostgreSQL & Auth | Supabase | **supabase >= 2.10.0** (Python), **@supabase/supabase-js 2.46.1** | Configured in both backend and frontend |
| **AI Integration** | Primary LLM | Gemini SDK (`google-genai`) | 🔴 **Missing from requirements.txt** | File `gemini.py` is a 1-line placeholder |
| **AI Media** | Image-to-Video | Runway / Veo adapter | 🔴 **Missing** | File `image_to_video.py` is a placeholder |
| **AI Audio** | Speech-to-Text / TTS | Multilingual STT & TTS | 🔴 **Missing** | File `speech.py` is a placeholder |
| **Worker / Media** | Video Composition | FFmpeg | 🔴 **Missing** | File `ffmpeg_composer.py` is a placeholder |

---

## 3. Existing Project Folder Structure

```
MemoryBridge-main/
├── .gitignore
├── README.md                                # Setup instructions for Phase 1
├── memorybridgebackend.env.txt              # ⚠️ Sensitive file in root (needs removal)
├── docs/
│   └── PROJECT_DETAILS.md                   # Empty placeholder file
├── supabase/
│   └── migrations/
│       ├── 0001_placeholder.sql            # Empty initial placeholder
│       └── 001_auth_and_patients.sql        # ✅ COMPLETE Phase 1 PostgreSQL schema, RLS & triggers
├── backend/
│   ├── .env.example                         # Environment template
│   ├── requirements.txt                     # 7 core packages (FastAPI, Supabase, PyJWT, etc.)
│   ├── app/
│   │   ├── main.py                          # FastAPI initialization, CORS, error handling
│   │   ├── core/
│   │   │   ├── config.py                    # Pydantic Settings (APP_NAME, Supabase, CORS)
│   │   │   ├── errors.py                    # AppError envelope formatting & exception handlers
│   │   │   └── security.py                  # JWKS RS256/ES256 & fallback HS256 JWT validation
│   │   ├── api/
│   │   │   ├── deps.py                      # FastAPI dependency injection (get_current_user, require_patient_access)
│   │   │   └── v1/
│   │   │       ├── router.py                # Mounts auth and patients routers only
│   │   │       ├── auth.py                  # GET /api/v1/me endpoint
│   │   │       ├── patients.py              # Patient CRUD & access control endpoints
│   │   │       ├── memories.py              # 🔴 Placeholder: single comment line
│   │   │       ├── sessions.py              # 🔴 Placeholder: single comment line
│   │   │       ├── conversation.py          # 🔴 Placeholder: single comment line
│   │   │       ├── videos.py                # 🔴 Placeholder: single comment line
│   │   │       └── insights.py              # 🔴 Placeholder: single comment line
│   │   ├── schemas/
│   │   │   ├── auth.py                      # CaregiverRead schema
│   │   │   └── patient.py                   # PatientCreate, Update, Read, Access schemas
│   │   ├── services/
│   │   │   └── patient_service.py           # Patient business rules & access checks
│   │   ├── repositories/
│   │   │   └── patient_repository.py        # Supabase table queries for profiles & patients
│   │   ├── agents/
│   │   │   ├── orchestrator.py              # 🔴 Placeholder: single comment line
│   │   │   ├── memory_curator.py            # 🔴 Placeholder: single comment line
│   │   │   ├── conversation_companion.py    # 🔴 Placeholder: single comment line
│   │   │   ├── video_director.py            # 🔴 Placeholder: single comment line
│   │   │   └── caregiver_insights.py        # 🔴 Placeholder: single comment line
│   │   ├── providers/
│   │   │   ├── gemini.py                    # 🔴 Placeholder: single comment line
│   │   │   ├── speech.py                    # 🔴 Placeholder: single comment line
│   │   │   └── image_to_video.py            # 🔴 Placeholder: single comment line
│   │   ├── media/
│   │   │   └── ffmpeg_composer.py           # 🔴 Placeholder: single comment line
│   │   └── workers/
│   │       └── video_worker.py              # 🔴 Placeholder: single comment line
│   └── tests/
│       ├── test_health.py                   # Tests /health endpoint (passed)
│       ├── test_auth_and_patients.py        # 7 comprehensive security & CRUD tests (passed)
│       └── test_rls_direct.py               # Live Supabase RLS test (skipped without env vars)
└── frontend/
    ├── package.json
    ├── vite.config.ts
    ├── index.html
    ├── src/
    │   ├── main.tsx
    │   ├── app/
    │   │   ├── App.tsx                      # Root component with AppProviders & RouterProvider
    │   │   ├── config.ts                    # BRAND_NAME constant and API endpoints
    │   │   ├── providers.tsx                # AppProviders (Language, QueryClient, Mock In-Memory State)
    │   │   └── router.tsx                   # React Router routing configuration
    │   ├── components/
    │   │   ├── layout/
    │   │   │   ├── CaregiverLayout.tsx      # Sidebar + Header layout (with mock fallback)
    │   │   │   └── PatientLayout.tsx        # High-contrast patient layout with Pause/Stop
    │   │   └── ui/                          # Card, Button, Badge, Modal, EmptyState, AsyncStateBar
    │   ├── data/
    │   │   └── sampleData.ts                # Hardcoded patients, memories, sessions, video jobs, insights
    │   ├── features/
    │   │   ├── auth/
    │   │   │   ├── AuthProvider.tsx         # Supabase Auth session listener & sign-in/up actions
    │   │   │   ├── LandingPage.tsx          # Public marketing & preview entry
    │   │   │   ├── LoginPage.tsx            # Email/password login with Supabase
    │   │   │   ├── RegisterPage.tsx         # Registration with Supabase
    │   │   │   ├── RequireCaregiver.tsx     # Route protection guard (currently NOT used in router)
    │   │   │   └── useAuth.ts               # Hook for AuthContext
    │   │   ├── caregiver/
    │   │   │   ├── dashboard/DashboardPage.tsx       # 🧪 Prototype using sampleData
    │   │   │   ├── patient-profile/                  # ✅ CONNECTED: uses usePatientsQuery to API
    │   │   │   ├── memory-library/MemoryLibraryPage.tsx # 🧪 Prototype using sampleData & in-memory state
    │   │   │   ├── memory-review/MemoryReviewPage.tsx   # 🧪 Prototype: review updates in-memory React state
    │   │   │   ├── memory-videos/MemoryVideosPage.tsx   # 🧪 Prototype: approve updates local component state
    │   │   │   ├── sessions/SessionsPage.tsx         # 🧪 Prototype: displays SAMPLE_SESSIONS
    │   │   │   └── insights/InsightsPage.tsx         # 🧪 Prototype: displays SAMPLE_INSIGHTS in Recharts
    │   │   └── patient/
    │   │       ├── experience/PatientExperiencePage.tsx # 🧪 Prototype: links to /experience/demo/*
    │   │       ├── memory-viewer/MemoryViewerPage.tsx   # 🧪 Prototype: slides sample memories, no audio
    │   │       └── voice-companion/VoiceCompanionPage.tsx # 🧪 Prototype: toggles mock Telugu/English strings
    │   ├── hooks/
    │   │   └── useAsyncDemo.ts              # Simulates async loading/error/empty via setTimeout
    │   ├── lib/
    │   │   ├── api/client.ts                # Typed apiRequest wrapper with Supabase auth token
    │   │   ├── i18n/translations.ts         # English and Telugu localization dictionary
    │   │   └── supabase/client.ts           # Supabase client instantiation
    │   ├── styles/
    │   │   ├── global.css                   # Responsive layout, resets, focus rings
    │   │   └── tokens.css                   # Color tokens (#ffffff, #e9eaf0, #e9e0ff, #ddf4f8, #ddf1e2, #fce9d9)
    │   └── types/
    │       └── index.ts                     # TypeScript definitions for entities
```

---

## 4. Frontend Implementation Audit

### A. Public and Authentication

| Feature | Present? | UI Complete? | Functional? | Connected to Backend? | Real or Mock Data? | Missing Items |
|---|---|---|---|---|---|---|
| **Landing Page (`/`)** | Yes (`LandingPage.tsx`) | Complete | Functional links | N/A (Static) | Static text & i18n | "Open Caregiver Dashboard" bypasses auth directly into demo mode |
| **Login (`/login`)** | Yes (`LoginPage.tsx`) | Complete | Functional form & validation | Connected to Supabase Auth | Real Supabase Auth | Password reset / magic link flows; backend `/api/v1/me` call on login |
| **Register (`/register`)** | Yes (`RegisterPage.tsx`) | Complete | Functional form & validation | Connected to Supabase Auth | Real Supabase Auth | Email verification handling is basic banner |
| **Authentication Flow** | Yes (`AuthProvider.tsx`) | Complete | Functional | Connected to Supabase Auth | Real Supabase Session | Auto-redirect from login if already signed in |
| **Protected Routes** | Component exists (`RequireCaregiver.tsx`) | Complete | Component works in unit tests | **NOT CONNECTED** in router | N/A | **`router.tsx` does not wrap `/caregiver` in `RequireCaregiver`!** Any visitor can access `/caregiver/dashboard` |

### B. Caregiver Experience

| Feature | Present? | UI Complete? | Functional? | Connected to Backend? | Real or Mock Data? | Missing Items |
|---|---|---|---|---|---|---|
| **Caregiver Dashboard (`/caregiver/dashboard`)** | Yes (`DashboardPage.tsx`) | Complete visual layout | Interactive state switcher | 🔴 No | 🧪 Mock (`SAMPLE_SESSIONS`, `SAMPLE_VIDEO_JOBS`, in-memory memories) | Real API integration for pending count, session logs, and video jobs |
| **Patient Profile Management (`/caregiver/patient`)** | Yes (`PatientProfilePage.tsx`) | Complete | **Fully functional CRUD** | **✅ YES (Connected to `/api/v1/patients`)** | **Real API / Supabase Data** | Caregiver access delegation UI (backend has endpoints, frontend has no modal for it yet) |
| **Personal Memory Library (`/caregiver/memories`)** | Yes (`MemoryLibraryPage.tsx`) | Complete | Filter pills work; modal opens | 🔴 No | 🧪 Mock (`SAMPLE_MEMORIES` in `AppContext`) | File picker, upload to Supabase Storage, thumbnail creation, API upload-intent |
| **Memory Details & Metadata Review (`/caregiver/memories/:id`)** | Yes (`MemoryReviewPage.tsx`) | Complete | Approve, Edit, Reject buttons work | 🔴 No | 🧪 Mock (updates in-memory React state) | Real API endpoints (`/api/v1/memories/{id}/organise`, `/approve`, `/reject`) |
| **AI Suggestion Review & Approval** | Yes (inside `MemoryReviewPage.tsx`) | Complete layout | Updates in-memory state | 🔴 No | 🧪 Mock (shows hardcoded `uncertaintyNote`) | Real AI curator suggestions; audit trail of who approved/edited |
| **Memory Video Management (`/caregiver/videos`)** | Yes (`MemoryVideosPage.tsx`) | Complete | "Approve Video" button mutates local state | 🔴 No | 🧪 Mock (`SAMPLE_VIDEO_JOBS`) | Video generation wizard, real job creation API, polling, video player |
| **Sessions & History (`/caregiver/sessions`)** | Yes (`SessionsPage.tsx`) | Complete | List layout rendered | 🔴 No | 🧪 Mock (`SAMPLE_SESSIONS`) | Real session fetching API, pagination, add observation note form |
| **Caregiver Insights & Analytics (`/caregiver/insights`)** | Yes (`InsightsPage.tsx`) | Complete | Recharts render bar & line charts | 🔴 No | 🧪 Mock (`SAMPLE_INSIGHTS`) | Backend SQL aggregation API (`/api/v1/insights/{patient_id}`), date range picker, adaptive recommendations |
| **Settings & Preferences** | Handled inside `PatientProfilePage` | Form complete | Updates patient preferences | **✅ YES** | **Real API** | Multi-caregiver invite management UI |

### C. Patient Experience

| Feature | Present? | UI Complete? | Functional? | Connected to Backend? | Real or Mock Data? | Missing Items |
|---|---|---|---|---|---|---|
| **Patient Home Screen (`/experience/:sessionId`)** | Yes (`PatientExperiencePage.tsx`) | Complete | Card clicks navigate | 🔴 No (links hardcoded to `/experience/demo/*`) | 🧪 Mock | Session authorization check; dynamic sessionId in URLs; real patient greeting |
| **Memory Viewing (`/experience/:sessionId/memory`)** | Yes (`MemoryViewerPage.tsx`) | Complete | Next/Previous slides work | 🔴 No | 🧪 Mock (reads approved from `AppContext`) | Real approved memories query from backend; signed media URLs |
| **Photo and Video Playback** | Photo only | Image tag rendered | Static image | 🔴 No | 🧪 Mock Unsplash URLs | Video player component; multi-format support |
| **Audio Playback** | Button rendered | "Play Story Audio" button exists | Toggles boolean state only; **no sound plays** | 🔴 No | 🧪 Mock | Real HTML5 Audio / Web Audio player; storage audio stream URL |
| **Voice Companion Interface (`/experience/:sessionId/talk`)** | Yes (`VoiceCompanionPage.tsx`) | Complete layout | Big button toggles `isListening` state | 🔴 No | 🧪 Mock (swaps 2 hardcoded strings) | Push-to-talk Web Audio recorder, STT backend integration, Gemini grounded response, TTS audio response |
| **Guided Reminiscence Interaction** | UI card only | Renders prompt text | Static prompt text | 🔴 No | 🧪 Mock | Dynamic memory-grounded prompt sequence; gentle hints |
| **Pause and Stop Controls** | Yes (in `PatientLayout.tsx`) | Complete | Functional modal/screen pause & exit | N/A (Frontend layout) | State works | Session activity timing paused/resumed on backend |
| **Accessibility & Simplified Navigation** | Yes | Complete | Large buttons, high contrast, no caregiver nav | N/A | Local styling works | Respecting patient's stored accessibility preferences from database |

---

## 5. Backend Implementation Audit

| Backend Subsystem / Endpoint Group | Documentation Specification | Actual Implementation Status | Detailed Verification & File References |
|---|---|---|---|
| **Health Check** | `GET /health` | **✅ Fully implemented** | [backend/app/main.py#L23-L25](file:///f:/Projects/MemoryBridge-main/backend/app/main.py#L23-L25). Tested in `tests/test_health.py`. |
| **Auth / Caregiver Profile API** | `GET /api/v1/me` | **✅ Fully implemented** | [backend/app/api/v1/auth.py#L11-L16](file:///f:/Projects/MemoryBridge-main/backend/app/api/v1/auth.py#L11-L16). Returns `CaregiverRead` via Supabase table lookup. |
| **Patient Profile APIs** | `POST, GET /api/v1/patients`, `GET, PATCH /api/v1/patients/{id}` | **✅ Fully implemented** | [backend/app/api/v1/patients.py#L23-L57](file:///f:/Projects/MemoryBridge-main/backend/app/api/v1/patients.py#L23-L57). Strict Pydantic validation, checks active owner/family relationship. Tested in `tests/test_auth_and_patients.py`. |
| **Caregiver Access Delegation APIs** | `POST, PATCH /api/v1/patients/{id}/access*` | **✅ Fully implemented** | [backend/app/api/v1/patients.py#L59-L81](file:///f:/Projects/MemoryBridge-main/backend/app/api/v1/patients.py#L59-L81). Restricts management to `owner` role; prevents revoking the last active owner (`LAST_OWNER_PROTECTED`). |
| **Memory Upload & Retrieval APIs** | `POST /upload-intent`, `POST /memories`, `GET /patients/{id}/memories` | 🔴 **Placeholder only** | [backend/app/api/v1/memories.py#L1](file:///f:/Projects/MemoryBridge-main/backend/app/api/v1/memories.py#L1) is a 1-line `# Memory library... (placeholder)` comment. Not mounted in `router.py`. |
| **Memory Metadata & Approval APIs** | `POST /memories/{id}/organise`, `POST /suggestions/{id}/approve` | 🔴 **Not implemented** | No router, schema, service, or repository code exists. |
| **Session Management APIs** | `POST /sessions`, `POST /sessions/{id}/activities` | 🔴 **Placeholder only** | [backend/app/api/v1/sessions.py#L1](file:///f:/Projects/MemoryBridge-main/backend/app/api/v1/sessions.py#L1) is a 1-line placeholder. Not mounted. |
| **Conversation APIs** | `POST /api/v1/conversation/turn` | 🔴 **Placeholder only** | [backend/app/api/v1/conversation.py#L1](file:///f:/Projects/MemoryBridge-main/backend/app/api/v1/conversation.py#L1) is a 1-line placeholder. Not mounted. |
| **Video Generation APIs** | `POST /videos`, `GET /videos/{id}`, `POST /videos/{id}/approve` | 🔴 **Placeholder only** | [backend/app/api/v1/videos.py#L1](file:///f:/Projects/MemoryBridge-main/backend/app/api/v1/videos.py#L1) is a 1-line placeholder. Not mounted. |
| **Insights & Recommendation APIs** | `GET /insights/{id}`, `GET /recommendations/{id}`, `POST /feedback` | 🔴 **Placeholder only** | [backend/app/api/v1/insights.py#L1](file:///f:/Projects/MemoryBridge-main/backend/app/api/v1/insights.py#L1) is a 1-line placeholder. Not mounted. |
| **Database Repositories & Services** | `PatientRepository`, `PatientService` | **✅ Fully implemented (Patient only)** | [backend/app/repositories/patient_repository.py](file:///f:/Projects/MemoryBridge-main/backend/app/repositories/patient_repository.py). No repositories exist for memories, sessions, videos, or insights. |
| **Background Workers & Job Processing** | Async video generation worker | 🔴 **Placeholder only** | [backend/app/workers/video_worker.py](file:///f:/Projects/MemoryBridge-main/backend/app/workers/video_worker.py) is a 1-line placeholder. |
| **FFmpeg Media Utilities** | Clip normalization & concat | 🔴 **Placeholder only** | [backend/app/media/ffmpeg_composer.py](file:///f:/Projects/MemoryBridge-main/backend/app/media/ffmpeg_composer.py) is a 1-line placeholder. |
| **Error Handling & Validation** | Standard error envelope (`error.code`, `message`, `request_id`) | **✅ Fully implemented** | [backend/app/core/errors.py](file:///f:/Projects/MemoryBridge-main/backend/app/core/errors.py). Middleware attaches `X-Request-Id` and catches `AppError`, `RequestValidationError`, `HTTPException`. |

---

## 6. Database and Supabase Audit

### Migration Files
The directory `supabase/migrations/` contains two files:
1. `0001_placeholder.sql` — 1-line placeholder.
2. `001_auth_and_patients.sql` — **Active, production-grade migration (226 lines)**.

### Existing Tables & Schema Verification (`001_auth_and_patients.sql`)

| Table Name | Primary Key | Foreign Keys | Columns | Triggers & Indexes | RLS Status |
|---|---|---|---|---|---|
| `caregiver_profiles` | `id uuid` | `references auth.users(id) ON DELETE CASCADE` | `display_name`, `created_at`, `updated_at` | Trigger `set_updated_at`; trigger `on_auth_user_created` creates profile on signup. | **Enabled.** Users can SELECT and UPDATE only their own profile (`id = auth.uid()`). |
| `patients` | `id uuid` | `created_by uuid references auth.users(id)` | `display_name`, `preferred_language`, `accessibility_preferences`, `created_by`, `created_at`, `updated_at` | Triggers `set_updated_at`, `on_patient_created` (auto-creates owner access). | **Enabled.** Authenticated users can SELECT/UPDATE via `has_patient_access(id)`. Owner can DELETE. |
| `caregiver_patient_access` | `id uuid` | `caregiver_id -> auth.users`, `patient_id -> patients` | `caregiver_id`, `patient_id`, `role` ('owner'\|'family'), `status` ('active'\|'revoked'), timestamps | Unique `(caregiver_id, patient_id)`. B-tree indexes on both FKs. | **Enabled.** Uses helper `is_patient_owner(patient_id)` to avoid recursion. Only owner can INSERT/UPDATE/DELETE. |

### Helper SQL Functions
- `public.has_patient_access(p_patient_id uuid)`: `SECURITY DEFINER` function with fixed `search_path = public` to check active access row for `auth.uid()`.
- `public.is_patient_owner(p_patient_id uuid)`: `SECURITY DEFINER` function checking role `owner` and status `active`.

### Missing Tables (Not Yet in Database Migrations)
According to Section 7.2 of the technical guide, the following tables are **completely missing**:
1. `memories` (id, patient_id, media_type, storage_path, title, description, event_date, category, approval_status, created_by, timestamps)
2. `memory_ai_suggestions` (id, memory_id, provider, model, suggestion_json, review_status, reviewed_by, reviewed_at)
3. `memory_collections` (id, patient_id, title, description, created_by)
4. `collection_items` (id, collection_id, memory_id, sort_order)
5. `reminiscence_sessions` (id, patient_id, started_at, ended_at, status, language)
6. `session_activities` (id, session_id, memory_id, activity_type, duration_seconds)
7. `caregiver_observations` (id, session_id, author_id, note, created_at)
8. `video_jobs` (id, patient_id, collection_id, provider, status, progress, error_code, output_path, created_by)
9. `recommendations` (id, patient_id, basis_json, recommendation_text, status, created_at)

### Supabase Storage Buckets
According to Section 7.5 of the guide, the following private storage buckets are specified:
- `memory-originals`
- `memory-thumbnails`
- `voice-recordings`
- `generated-video`
- `video-temp` (optional)

**Current Status:** **None of these buckets or their storage RLS policies have been created in migration SQL or code.**

---

## 7. AI Integration and Agent Audit

| Agent / System Component | Documentation Purpose | Implemented Code | Actual Capability | Deficiencies & Gaps |
|---|---|---|---|---|
| **Central Orchestrator** | Receives request, enforces permissions, routes to agent workflow, records audit. | [backend/app/agents/orchestrator.py](file:///f:/Projects/MemoryBridge-main/backend/app/agents/orchestrator.py) | **0% (1-line comment)** | No routing logic, no tool bounds, no execution graph. |
| **Agent 1: Memory Curator** | Multimodal analysis of uploaded photo/story; suggests title, caption, category, date hints, uncertainty note; keeps status `pending_review`. | [backend/app/agents/memory_curator.py](file:///f:/Projects/MemoryBridge-main/backend/app/agents/memory_curator.py) | **0% (1-line comment)** | `google-genai` is not installed. No prompt template, no Pydantic suggestion schema, no media ingestion. |
| **Agent 2: Conversation Companion** | Speech-to-text; retrieves caregiver-approved memories; generates grounded gentle responses in English/Telugu/Tenglish; text-to-speech. | [backend/app/agents/conversation_companion.py](file:///f:/Projects/MemoryBridge-main/backend/app/agents/conversation_companion.py) | **0% (1-line comment)** | No STT/TTS adapter. No memory retrieval logic. Frontend `VoiceCompanionPage.tsx` just toggles two hardcoded strings. |
| **Agent 3: Memory Video Director** | Creates storyboard from approved photos; triggers image-to-video API; tracks job; runs FFmpeg concatenation/audio; sets status `review`. | [backend/app/agents/video_director.py](file:///f:/Projects/MemoryBridge-main/backend/app/agents/video_director.py) | **0% (1-line comment)** | No Runway/Veo adapter. `image_to_video.py`, `ffmpeg_composer.py`, and `video_worker.py` are all empty placeholders. |
| **Agent 4: Caregiver Insights** | Deterministic SQL/Python aggregation of sessions/durations; uses Gemini only for natural-language activity recommendations. | [backend/app/agents/caregiver_insights.py](file:///f:/Projects/MemoryBridge-main/backend/app/agents/caregiver_insights.py) | **0% (1-line comment)** | No aggregation queries. `InsightsPage.tsx` displays static hardcoded JSON. |

---

## 8. Frontend–Backend Integration Audit

| Frontend Feature | API Client Call | Backend Route | Status | Notes |
|---|---|---|---|---|
| **Auth Sign Up / Sign In** | `supabase.auth.signInWithPassword()` / `signUp()` | Supabase Auth API directly | **Connected** | Works with Supabase Auth |
| **Auth Session Sync** | Bearer token in `apiRequest()` | `GET /api/v1/me` | **Partially Connected** | Backend endpoint exists and is tested, but frontend `AuthProvider` does not call `/api/v1/me` to sync caregiver profile. |
| **Patient Profile List** | `usePatientsQuery()` (`/api/v1/patients`) | `GET /api/v1/patients` | **Connected** | Loads real patients when authenticated; falls back to sample patients when signed out. |
| **Patient Profile Create** | `useCreatePatientMutation()` | `POST /api/v1/patients` | **Connected** | Creates real patient; DB trigger creates owner access. |
| **Patient Profile Update** | `useUpdatePatientMutation()` | `PATCH /api/v1/patients/{id}` | **Connected** | Updates language & accessibility preferences in Supabase. |
| **Caregiver Access Delegation** | None in frontend | `POST, PATCH /api/v1/patients/{id}/access*` | **Disconnected** | Backend has endpoints; frontend has no UI buttons or forms to invite family caregivers. |
| **Memory Upload** | None (Modal calls `setUploadSuccess(true)`) | 🔴 Missing (`POST /upload-intent`) | **Disconnected** | Pure mock simulation. |
| **Memory List** | None (Reads `memories` from `AppContext`) | 🔴 Missing (`GET /patients/{id}/memories`) | **Disconnected** | Pure mock data (`SAMPLE_MEMORIES`). |
| **Memory Review & Approval** | None (calls `updateMemoryStatus` in `AppContext`) | 🔴 Missing (`POST /suggestions/{id}/approve`) | **Disconnected** | Mutates in-memory React state only; refreshed page loses edits. |
| **Video Job List & Approval** | None (Local `useState(SAMPLE_VIDEO_JOBS)`) | 🔴 Missing (`GET /videos`, `POST /videos/{id}/approve`) | **Disconnected** | Pure mock simulation. |
| **Session History** | None (Reads `SAMPLE_SESSIONS`) | 🔴 Missing (`GET /sessions`) | **Disconnected** | Pure mock data. |
| **Insights & Charts** | None (Reads `SAMPLE_INSIGHTS`) | 🔴 Missing (`GET /insights/{patient_id}`) | **Disconnected** | Pure mock data in Recharts. |
| **Patient Memory Viewer** | None (Reads approved from `AppContext`) | 🔴 Missing | **Disconnected** | Pure mock data; hardcoded demo URL. |
| **Patient Voice Companion** | None (Local `useState` string toggle) | 🔴 Missing (`POST /conversation/turn`) | **Disconnected** | Pure mock simulation. |

---

## 9. Security and Privacy Audit

### 1. Plaintext Secret File in Repository Root
- **Finding:** A file named `memorybridgebackend.env.txt` exists in the repository root (`F:\Projects\MemoryBridge-main\memorybridgebackend.env.txt`).
- **Risk:** If pushed to a public or team Git remote, it could expose sensitive project configuration.
- **Remedy:** Ensure `.gitignore` ignores `*.env*` and `*.txt` containing configuration, and delete or move `memorybridgebackend.env.txt` outside the repository tree.

### 2. Missing Route Protection Guard on Caregiver Routes
- **Finding:** In `frontend/src/app/router.tsx`:
  ```tsx
  {
    path: '/caregiver',
    element: <CaregiverLayout />,
    children: [ ... ]
  }
  ```
  The layout is NOT wrapped with `<RequireCaregiver>`.
- **Behavior:** When an unauthenticated visitor clicks "Open Caregiver Dashboard" on the Landing Page, `CaregiverLayout` detects `!user` and silently switches to displaying `samplePatients` and mock data.
- **Risk:** Confusing UX and violation of the principle that protected caregiver areas require authentication.
- **Remedy:** Wrap `CaregiverLayout` inside `<RequireCaregiver>` in `router.tsx`.

### 3. Service Role Key Isolation
- **Verification:** `SUPABASE_SERVICE_ROLE_KEY` is present only in `backend/.env` and referenced in `backend/app/repositories/patient_repository.py`.
- **Status:** **PASS.** The service-role key is never imported or exposed in `frontend/src/`. Frontend only accesses `VITE_SUPABASE_ANON_KEY`.

### 4. JWT Verification & Tenant Isolation
- **Verification:** In `backend/app/core/security.py`, `verify_supabase_token()` verifies signature via JWKS (`RS256`/`ES256`) and checks `aud == "authenticated"`, `iss == settings.supabase_issuer`, and expiration.
- In `backend/app/api/deps.py`, `require_patient_access()` and `require_patient_owner()` query the repository to ensure the calling `current_user.id` has an active access record for the requested `patient_id`.
- **Status:** **PASS.** Security unit tests (`test_4_security_caregiver_a_cannot_access_caregiver_b_patient`) confirm Caregiver A cannot view or update Caregiver B's patient (returns 404).

### 5. Patient Data Privacy & Consent Rules
- The technical guide explicitly forbids face recognition, GPS tracking, medical diagnosis, cognitive scoring, and continuous microphone monitoring.
- The existing code currently complies with these non-goals. The database schema stores only `display_name`, `preferred_language`, and `accessibility_preferences`.

---

## 10. Bugs, Incomplete Work and Technical Risks

1. **`google-genai` Not Installed:**
   The backend environment does not have the Google GenAI SDK in `requirements.txt`. Any attempt to import Gemini will fail until installed.
2. **Missing Python Dependencies for Video & Multipart:**
   `python-multipart` (required for file uploads in FastAPI) is missing from `requirements.txt`.
3. **Hardcoded `/experience/demo` Links:**
   `CaregiverLayout.tsx` and `LandingPage.tsx` contain hardcoded links to `/experience/demo`. When a real session flow is implemented, it must navigate to `/experience/:sessionId` with an authorized session token.
4. **Interactive Demo State Bar in Production UI:**
   The component `AsyncStateBar.tsx` (using `useAsyncState`) adds visual buttons ("Loading", "Error", "Empty", "Success") to every page header so testers can simulate states. This is a prototype artifact and must eventually be replaced by real TanStack Query state indicators.
5. **No Database Migrations for Media & Sessions:**
   Phase 2 through 6 cannot store data until PostgreSQL migrations are written for `memories`, `video_jobs`, `reminiscence_sessions`, etc.
6. **No Supabase Storage Bucket Configuration:**
   Without storage buckets and storage policies, media upload cannot function.
7. **Starlette Deprecation Warning:**
   Backend tests show: `StarletteDeprecationWarning: 'HTTP_422_UNPROCESSABLE_ENTITY' is deprecated. Use 'HTTP_422_UNPROCESSABLE_CONTENT' instead` in `backend/app/core/errors.py`.

---

## 11. Feature-by-Feature Documentation Comparison

Statuses:
- ✅ **Implemented and verified**
- 🟡 **Partially implemented**
- 🧪 **UI or prototype only**
- 🔴 **Not implemented**
- ⚪ **Unable to verify**

| Feature Area | Documented Requirement | Status | Evidence / Code Reference |
|---|---|---|---|
| **Branding / Naming** | Temporary name configurable in single location | ✅ | `APP_CONFIG.BRAND_NAME` in [frontend/src/app/config.ts](file:///f:/Projects/MemoryBridge-main/frontend/src/app/config.ts#L5) & `settings.APP_NAME` in [backend/app/core/config.py](file:///f:/Projects/MemoryBridge-main/backend/app/core/config.py#L7). |
| **Color Theme & UI Design** | Light presentation palette (White, Grey, Lavender, Cyan, Mint, Peach) | ✅ | Defined in [frontend/src/styles/tokens.css](file:///f:/Projects/MemoryBridge-main/frontend/src/styles/tokens.css#L1-L40) and used across all pages. |
| **Caregiver Authentication** | Supabase Auth sign in / sign up | ✅ | [frontend/src/features/auth/AuthProvider.tsx](file:///f:/Projects/MemoryBridge-main/frontend/src/features/auth/AuthProvider.tsx). Works with Supabase Auth. |
| **Caregiver Route Guarding** | Protected caregiver routes require valid session | 🟡 | `RequireCaregiver.tsx` is built and unit-tested, but omitted from `router.tsx`. |
| **Patient Profile CRUD** | Create, read, update patient profile with language & accessibility | ✅ | Full stack implemented: UI -> React Query -> FastAPI -> Repository -> Supabase DB. |
| **Caregiver Access Control** | Invite family, revoke access, protect last owner | 🟡 | Backend API & DB triggers complete; frontend UI controls missing. |
| **Personal Memory Library (Listing)** | Browse memories by category | 🧪 | [frontend/src/features/caregiver/memory-library/MemoryLibraryPage.tsx](file:///f:/Projects/MemoryBridge-main/frontend/src/features/caregiver/memory-library/MemoryLibraryPage.tsx) renders mock data from `SAMPLE_MEMORIES`. |
| **Memory Upload Pipeline** | Authorised upload path, Supabase Storage, metadata creation | 🔴 | Modal has fake "Simulate Upload" button; backend `memories.py` is empty. |
| **Memory Curator (Agent 1)** | Gemini multimodal metadata suggestions (title, caption, category) | 🔴 | [backend/app/agents/memory_curator.py](file:///f:/Projects/MemoryBridge-main/backend/app/agents/memory_curator.py) is empty placeholder. |
| **Caregiver Memory Review** | Side-by-side view, edit suggestions, approve/reject | 🧪 | [frontend/src/features/caregiver/memory-review/MemoryReviewPage.tsx](file:///f:/Projects/MemoryBridge-main/frontend/src/features/caregiver/memory-review/MemoryReviewPage.tsx) mutates in-memory React state. |
| **Memory Video Generation (Agent 3)** | Storyboard planning, Runway/Veo image-to-video API, job tracking | 🔴 | `video_director.py`, `image_to_video.py`, `video_worker.py` are empty placeholders. |
| **Video Composition Worker** | FFmpeg normalisation, crossfade, audio muxing | 🔴 | [backend/app/media/ffmpeg_composer.py](file:///f:/Projects/MemoryBridge-main/backend/app/media/ffmpeg_composer.py) is empty placeholder. |
| **Memory Video Caregiver Review** | Preview generated video, approve before patient view | 🧪 | [frontend/src/features/caregiver/memory-videos/MemoryVideosPage.tsx](file:///f:/Projects/MemoryBridge-main/frontend/src/features/caregiver/memory-videos/MemoryVideosPage.tsx) mutates local React state. |
| **Patient Experience Shell** | High-contrast, large touch targets, no caregiver nav, pause/stop | ✅ | [frontend/src/components/layout/PatientLayout.tsx](file:///f:/Projects/MemoryBridge-main/frontend/src/components/layout/PatientLayout.tsx). |
| **Patient Memory Viewer** | Large image, title, caption, simple next/prev controls | 🧪 | [frontend/src/features/patient/memory-viewer/MemoryViewerPage.tsx](file:///f:/Projects/MemoryBridge-main/frontend/src/features/patient/memory-viewer/MemoryViewerPage.tsx) views mock data in memory. |
| **Patient Audio Playback** | Listen to family recording or companion story narration | 🧪 | Button toggles boolean state; no audio element or audio stream attached. |
| **Voice Companion (Agent 2)** | STT transcription, Gemini memory-grounded turns, TTS speech | 🔴 | [backend/app/agents/conversation_companion.py](file:///f:/Projects/MemoryBridge-main/backend/app/agents/conversation_companion.py) is empty; frontend toggles mock text strings. |
| **English / Telugu / Tenglish Support** | Multilingual voice companion & UI localization | 🟡 | UI strings localized in `translations.ts`; AI conversational multilingual model not implemented. |
| **Reminiscence Sessions Logging** | Record session duration, memories viewed, caregiver observations | 🧪 | [frontend/src/features/caregiver/sessions/SessionsPage.tsx](file:///f:/Projects/MemoryBridge-main/frontend/src/features/caregiver/sessions/SessionsPage.tsx) displays mock data. Backend endpoint empty. |
| **Caregiver Insights (Agent 4)** | Deterministic SQL charts for weekly sessions & durations | 🧪 | [frontend/src/features/caregiver/insights/InsightsPage.tsx](file:///f:/Projects/MemoryBridge-main/frontend/src/features/caregiver/insights/InsightsPage.tsx) renders Recharts with `SAMPLE_INSIGHTS`. |
| **Adaptive Activity Recommendations** | Suggest next activity from session history without clinical claims | 🔴 | Not implemented in backend or frontend. |
| **Deployment Configuration** | Vercel (frontend) + Render (backend/worker) | 🔴 | No `render.yaml` or `vercel.json` present yet. Local development scripts only. |

---

## 12. Completed Features

The following features are **fully built, integrated, and verified with tests**:
1. **Repository & Architecture Skeleton:** Monorepo with separated `frontend/`, `backend/`, and `supabase/migrations/`.
2. **Design System & Palette:** Full implementation of the specified light presentation palette (`#ffffff`, `#e9eaf0`, `#e9e0ff`, `#ddf4f8`, `#ddf1e2`, `#fce9d9`) in CSS tokens.
3. **Single-Point Brand Renaming:** Configured via `APP_CONFIG.BRAND_NAME` in frontend and `Settings.APP_NAME` in backend.
4. **Supabase Database Phase 1:** Tables `caregiver_profiles`, `patients`, `caregiver_patient_access` with security-definer helper functions, lifecycle triggers, and RLS policies.
5. **Backend Authentication & JWT Security:** Verification of Supabase Bearer tokens via JWKS RS256/ES256 (and HS256 fallback), audience and issuer verification.
6. **Backend Patient CRUD & Permissions:** Complete endpoints (`POST`, `GET`, `PATCH` on `/api/v1/patients`) with tenant isolation, input validation, and role checks.
7. **Frontend Caregiver Authentication:** Sign in and sign up pages communicating with Supabase Auth.
8. **Frontend Patient Profile Management:** `PatientProfilePage` connected to FastAPI backend with TanStack React Query, form validation with Zod, and loading/error states.
9. **Automated Test Suites:**
   - 8 passing backend tests in `test_auth_and_patients.py` and `test_health.py`.
   - 2 passing frontend tests in `RequireCaregiver.test.tsx`.
   - TypeScript compilation passes with zero errors (`tsc -b`).

---

## 13. Partially Completed Features

1. **Caregiver Route Guarding:** `RequireCaregiver.tsx` component is implemented and passes tests, but is not attached to the `/caregiver` route in `router.tsx`.
2. **Caregiver Access Delegation:** Backend endpoints for granting and revoking caregiver access (`POST/PATCH /api/v1/patients/{id}/access`) are complete and tested, but the frontend has no UI to invite other caregivers.
3. **Patient Experience Layout:** `PatientLayout.tsx` has complete layout and functional pause/stop UI states, but links navigate to hardcoded demo URLs rather than dynamic authorized sessions.
4. **Localization (i18n):** `translations.ts` provides complete English and Telugu translations for all static UI labels, but multilingual conversational AI is not yet connected.

---

## 14. Features Not Yet Implemented

1. **Supabase Storage Buckets & Policies:** Private buckets (`memory-originals`, etc.) and storage access policies.
2. **Database Migrations for Phases 2–6:** Tables for `memories`, `memory_ai_suggestions`, `video_jobs`, `reminiscence_sessions`, `session_activities`, `caregiver_observations`, `recommendations`.
3. **Memory Library Backend APIs:** Endpoints for upload intent, metadata creation, listing, updating, deleting memories.
4. **Agent 1 (Memory Curator):** Gemini integration for analyzing uploaded photos and generating structured metadata suggestions.
5. **Real Memory Upload & Review Frontend:** File uploader to Supabase Storage, and real API calls for approving/rejecting suggestions.
6. **Agent 2 (Conversation Companion):** Backend STT, approved-memory retrieval, Gemini conversational prompt, and TTS voice response.
7. **Patient Real Voice Interaction:** Push-to-talk browser audio capture and playback of generated audio.
8. **Agent 3 (Memory Video Director):** Storyboard generation, image-to-video API adapter (Runway/Veo), asynchronous job polling.
9. **FFmpeg Video Composition Worker:** Background worker process assembling animated clips, transitions, and audio.
10. **Agent 4 & Insights Backend:** SQL aggregation of session duration and memory categories; API endpoint for insights.
11. **Adaptive Activity Recommendations:** Recommendation engine based on factual session history.
12. **Production Deployment Config:** Vercel frontend build configuration, Render web service & worker setup, production CORS policies.

---

## 15. Features That Could Not Be Verified

1. **Live Supabase RLS Direct Test (`test_rls_direct.py`):**
   This test requires two distinct live Supabase test user credentials (`TEST_CAREGIVER_A_EMAIL`, `TEST_CAREGIVER_B_EMAIL`) which were not populated in the local environment; the test was skipped by pytest as designed.
2. **Live Supabase Project Connectivity from Frontend:**
   The frontend `.env.local` contains a valid Supabase project URL (`https://pcxjvohcujjvyzhlmdzn.supabase.co`) and public anon key. The live tables and auth work, but we did not execute remote database schema inspections or modifications to prevent altering database state.

---

## 16. Prioritised Development Roadmap

Based on the actual state of the codebase, the remaining work is organized into logical, incremental phases where each phase builds on tested foundations.

```mermaid
flowchart TD
    P1[Phase 1: Security & Route Hardening] --> P2[Phase 2: Database Schema & Storage Buckets]
    P2 --> P3[Phase 3: Memory Library & Memory Curator]
    P3 --> P4[Phase 4: Multilingual Voice Companion]
    P4 --> P5[Phase 5: AI-Generated Memory Video Pipeline]
    P5 --> P6[Phase 6: Session Logging & Caregiver Insights]
    P6 --> P7[Phase 7: Production Deployment & Hardening]
```

---

### Phase 1: Security, Route Hardening & Caregiver Invite UI
*Goal: Fix immediate security and routing gaps before expanding features.*

- **What needs to be built:**
  1. Remove `memorybridgebackend.env.txt` from repository root and update `.gitignore`.
  2. Protect `/caregiver` in `frontend/src/app/router.tsx` using `<RequireCaregiver>`.
  3. Wire `/api/v1/me` into `AuthProvider` so the authenticated caregiver's profile is loaded on startup.
  4. Add a modal in `PatientProfilePage.tsx` to invite family members using the existing `/api/v1/patients/{id}/access` endpoints.
- **Files involved:**
  - `frontend/src/app/router.tsx`
  - `frontend/src/features/auth/AuthProvider.tsx`
  - `frontend/src/features/caregiver/patient-profile/PatientProfilePage.tsx`
  - `memorybridgebackend.env.txt` (delete/relocate)
- **Dependencies:** None; uses already completed Phase 1 backend code.
- **Verification:** Unauthenticated access to `/caregiver/dashboard` redirects to `/login`. Inviting a secondary caregiver grants access.

---

### Phase 2: Database Schema & Supabase Storage for Media
*Goal: Establish database tables and private storage buckets for memories, sessions, and video jobs.*

- **What needs to be built:**
  1. Migration `002_memories_and_media.sql`: Tables for `memories`, `memory_ai_suggestions`, `memory_collections`, `collection_items`.
  2. Migration `003_sessions_and_videos.sql`: Tables for `reminiscence_sessions`, `session_activities`, `caregiver_observations`, `video_jobs`, `recommendations`.
  3. Storage Bucket Configuration: Create private buckets `memory-originals`, `memory-thumbnails`, `voice-recordings`, `generated-video` with RLS policies allowing access only via `has_patient_access()`.
- **Files involved:**
  - `supabase/migrations/002_memories_and_media.sql`
  - `supabase/migrations/003_sessions_and_videos.sql`
- **Dependencies:** Phase 1 migrations.
- **Verification:** Run SQL migrations in Supabase; verify tables and buckets exist with RLS enabled; verify Caregiver B cannot read Caregiver A's bucket objects.

---

### Phase 3: Personal Memory Library & Agent 1 (Memory Curator)
*Goal: Enable real media uploading, AI-assisted metadata suggestion, and caregiver review.*

- **What needs to be built:**
  1. Backend: Add `google-genai` and `python-multipart` to `requirements.txt`.
  2. Backend: Implement `backend/app/providers/gemini.py` adapter with structured Pydantic output.
  3. Backend: Implement `backend/app/agents/memory_curator.py` to analyze images and generate title, caption, category, date hints, and uncertainty notes.
  4. Backend: Implement `backend/app/api/v1/memories.py` (`POST /upload-intent`, `POST /memories`, `GET /patients/{id}/memories`, `POST /memories/{id}/organise`, `POST /suggestions/{id}/approve`, `POST /suggestions/{id}/reject`).
  5. Frontend: Replace mock upload modal in `MemoryLibraryPage.tsx` with real file picker uploading directly to Supabase Storage.
  6. Frontend: Connect `MemoryReviewPage.tsx` to approve/reject endpoints, removing in-memory state manipulation.
- **Files involved:**
  - Backend: `requirements.txt`, `app/providers/gemini.py`, `app/agents/memory_curator.py`, `app/api/v1/memories.py`, `app/repositories/memory_repository.py`, `app/services/memory_service.py`
  - Frontend: `features/caregiver/memory-library/MemoryLibraryPage.tsx`, `features/caregiver/memory-review/MemoryReviewPage.tsx`, `lib/api/memories.ts`
- **Verification:** Upload a test photo; verify record appears in `memories` table; verify Gemini returns suggestions marked `pending_review`; approve memory and confirm status changes to `approved`.

---

### Phase 4: Multilingual Voice Companion & Guided Reminiscence (Agent 2)
*Goal: Enable speech input, grounded conversation using approved memories, and spoken responses in English, Telugu, and Tenglish.*

- **What needs to be built:**
  1. Backend: Implement `backend/app/providers/speech.py` (STT and TTS provider adapter supporting English, Telugu, and code-mixed Tenglish).
  2. Backend: Implement approved-memory retrieval query in `MemoryRepository` (filtering strictly by `approval_status = 'approved'`).
  3. Backend: Implement `backend/app/agents/conversation_companion.py` with strict grounding prompt (never invent family facts; gentle uncertainty handling; no quizzing).
  4. Backend: Implement `POST /api/v1/conversation/turn` in `conversation.py`.
  5. Frontend: Implement Web Audio push-to-talk recording in `VoiceCompanionPage.tsx`.
  6. Frontend: Stream/play returned TTS audio and display captions.
- **Files involved:**
  - Backend: `app/providers/speech.py`, `app/agents/conversation_companion.py`, `app/api/v1/conversation.py`, `app/services/conversation_service.py`
  - Frontend: `features/patient/voice-companion/VoiceCompanionPage.tsx`, `features/patient/memory-viewer/MemoryViewerPage.tsx`
- **Verification:** Record a 5-second Telugu utterance; verify STT transcript; verify companion response cites only approved memories; verify TTS plays audio response in browser.

---

### Phase 5: AI-Generated Memory Video Pipeline (Agent 3)
*Goal: Recreate memories as subtle animated clips using an external image-to-video API and FFmpeg composition worker.*

- **What needs to be built:**
  1. Backend: Implement `backend/app/providers/image_to_video.py` (Runway or Google Veo adapter).
  2. Backend: Implement `backend/app/media/ffmpeg_composer.py` (normalize dimensions to 1280x720, crossfade transitions, audio muxing).
  3. Backend: Implement `backend/app/workers/video_worker.py` (polls provider status, downloads clips, runs FFmpeg, stores final MP4 in Supabase Storage).
  4. Backend: Endpoints in `videos.py` (`POST /videos`, `GET /videos/{id}`, `POST /videos/{id}/approve`).
  5. Frontend: Connect `MemoryVideosPage.tsx` to display real job status, progress bars, video preview player, and caregiver approval action.
- **Files involved:**
  - Backend: `app/providers/image_to_video.py`, `app/media/ffmpeg_composer.py`, `app/workers/video_worker.py`, `app/api/v1/videos.py`
  - Frontend: `features/caregiver/memory-videos/MemoryVideosPage.tsx`
- **Verification:** Select 2 approved photos; trigger video job; worker generates 2 clips; FFmpeg stitches into playable MP4 labelled "AI-generated recreation"; caregiver approves video.

---

### Phase 6: Session Logging, Caregiver Insights & Recommendations (Agent 4)
*Goal: Track factual engagement and provide non-clinical recommendations.*

- **What needs to be built:**
  1. Backend: Implement `backend/app/api/v1/sessions.py` to record session start, end, duration, and memories viewed.
  2. Backend: Implement `backend/app/api/v1/insights.py` to calculate weekly session counts and average durations via SQL queries.
  3. Backend: Implement `backend/app/agents/caregiver_insights.py` to draft suggestions (e.g. "You haven't viewed the celebration collection recently").
  4. Frontend: Connect `SessionsPage.tsx` to real session logs and add caregiver observation form.
  5. Frontend: Connect `InsightsPage.tsx` to real API insights, removing `SAMPLE_INSIGHTS`.
- **Files involved:**
  - Backend: `app/api/v1/sessions.py`, `app/api/v1/insights.py`, `app/agents/caregiver_insights.py`, `app/repositories/session_repository.py`
  - Frontend: `features/caregiver/sessions/SessionsPage.tsx`, `features/caregiver/insights/InsightsPage.tsx`
- **Verification:** Complete a patient session; verify session row created; open Insights and verify Recharts displays exact database metrics matching the session.

---

### Phase 7: Hardening, Security Evaluation & Deployment
*Goal: Prepare the application for hackathon demonstration and production hosting.*

- **What needs to be built:**
  1. Frontend deployment to Vercel (`vercel.json` SPA rewrite rules).
  2. Backend web service & background worker deployment on Render.
  3. Production CORS configuration restricting origins to the Vercel domain.
  4. Removal of prototype `useAsyncDemo` simulation controls from UI.
  5. End-to-end testing with sample consented test media.
- **Files involved:**
  - Root: `vercel.json`, `render.yaml`
  - Frontend: cleanup of `AsyncStateBar.tsx` simulation controls
  - Backend: `app/core/config.py` (CORS allowlist)
- **Verification:** Full end-to-end user journey tested live over HTTPS between Vercel, Render, and Supabase.

---

## 17. Recommended First Implementation Task

### Task 1: Secure Configuration & Route Protection (Phase 1 Cleanup)
Before creating any database tables or installing new AI libraries:
1. **Clean up Root Secret File:** Remove or move `memorybridgebackend.env.txt` out of the project root and verify `.gitignore`.
2. **Apply Route Guarding:** In `frontend/src/app/router.tsx`, wrap the `/caregiver` route in `<RequireCaregiver>` so unauthenticated users cannot open the Caregiver Dashboard.
3. **Connect Caregiver Profile on Login:** Update `frontend/src/features/auth/AuthProvider.tsx` to query `GET /api/v1/me` after Supabase sign-in, establishing a verified session with the backend.
4. **Remove Unused Placeholder in Supabase:** Delete `supabase/migrations/0001_placeholder.sql` to keep migrations clean.

**Why this is first:** It eliminates immediate security risks, establishes the real authentication boundary required by all subsequent phases, and requires zero new external dependencies.

---

## 18. Questions and Decisions Requiring Team Input

1. **Official Brand Name:**
   The codebase currently uses the placeholder name `MemoryBridge`. Has the team selected a final product name, or should we continue using `MemoryBridge` through development?
2. **Speech-to-Text and Text-to-Speech Provider Selection:**
   For English, Telugu, and Tenglish code-switching:
   - Does the team prefer using **Google Cloud Speech-to-Text v2 / Gemini Live API**, or an alternative provider such as **OpenAI Whisper** or **Azure Speech Services**?
   - For Telugu speech synthesis, does the team have a preferred TTS voice provider (e.g. Google Cloud Text-to-Speech neural voices for `te-IN`)?
3. **Image-to-Video Model Provider:**
   The technical guide outlines Runway and Google Veo as candidate providers for animating still photos.
   - Which provider does the team currently have API access and budget/credits for?
   - Should a local development fallback (e.g. gentle pan-and-zoom / Ken Burns motion effect using FFmpeg) be supported for testing when video API credits are conserved?
4. **Patient Experience Authentication Flow:**
   How should a patient enter the `/experience/:sessionId` experience?
   - Option A: Caregiver clicks "Launch Patient Session" from their dashboard, which generates an authorized temporary session link.
   - Option B: A simplified PIN / QR-code login for the participant device.
5. **Video Worker Hosting Strategy on Render:**
   Will the team run the background video worker as a separate Render Background Worker process (requiring a paid plan), or as a background task within the FastAPI web service during the hackathon phase?
