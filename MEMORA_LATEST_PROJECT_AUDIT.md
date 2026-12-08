# MEMORA AI — Latest Project Re-Audit & Change Discovery Report

**Audit Date:** 2026-12-06  
**Scope:** Strictly read-only repository audit (no source code, configs, migrations, database records, or packages modified).  
**Reference Baseline Note:** `MEMORA_CURRENT_IMPLEMENTATION_AUDIT.md` is **not present** in the repository. However, `MEMORA_COMPLETE_WEBSITE_AUDIT.md` (dated **2026-12-05**), `MEMORA_CAREGIVER_REDESIGN_REPORT.md`, `MEMORA_REDESIGN_TEST_REPORT.md`, `MEMORA_FEATURE_MATRIX.csv`, and `MEMORA_UPDATED_FEATURE_MATRIX.csv` are present in the repository root and serve as the Dec 5 baseline reference.

---

## 1. Executive Summary

MEMORA AI (formerly **MemoryBridge**, still named `MemoryBridge` in `backend/app/core/config.py`, `render.yaml`, and `frontend/package.json`) is a caregiver-controlled, multilingual (English, Telugu, Tenglish/Mixed) AI memory companion and daily care platform for people living with Alzheimer's disease and dementia.

Since the Dec 5 `MEMORA_COMPLETE_WEBSITE_AUDIT.md` baseline (17 routed pages, 7 caregiver pages, 48 backend endpoints, 16 tables), the codebase has undergone **two major waves of expansion**:
1. **Caregiver Panel 2.0 Redesign & Memory Knowledge Graph (`860a014`)**: Replaced the older purple/lavender caregiver UI with the **Golden Memories** responsive shell (`CaregiverSidebar`, `CaregiverHeader`, `MobileNavigationDrawer`, `MobileBottomNav`), added 7 new caregiver workspaces (`FamilyManagementPage`, `LifeTimelinePage`, `ApprovalCenterPage`, `CompanionManagementPage`, `HelpAlertsPage`, `SettingsPage`, and `MemoryGraphPage`), and introduced the **Memora AI Memory Knowledge Graph & Intelligence Engine** (`008_memory_knowledge_graph.sql`, `MemoryGraphService`, `MemoryGraphExtractorAgent`, `pgvector` embeddings).
2. **Geetham's Merged Feature Set (Uncommitted Working Tree)**: Introduced the **Everyday Care** module (`everyday.py`, `EverydayCare.tsx`, `005_everyday_care.sql`), **Direct Caregiver Registration** (`POST /api/v1/auth/register` with pre-confirmed email), **Extended Patient Stage & Consent Preferences** (`stage`, `stop_signal`, `pinned_choice`, `consent_by`, `allow_cloud_voice`), **Evening Calm** 1-click session launch on `DashboardPage`, **Caregiver Night Mode CSS tokens** (`[data-caregiver-theme='night']`), **Localhost Dev CORS auto-expansion**, and **X-Session-Token** CORS header allowance.

### Key Audit Counts (Current State)
| Metric | Dec 5 Baseline (`MEMORA_COMPLETE_WEBSITE_AUDIT.md`) | Current State (2026-12-06) |
|---|---|---|
| **Routed Frontend Pages** | 17 (3 public, 7 caregiver, 7 patient) | **24** distinct pages / 25 route entries (3 public, 15 caregiver, 6 patient) |
| **Backend API Endpoints** | 48 (1 `/health` + 47 `/api/v1`) | **110** (1 `/health` + 109 `/api/v1` across 10 router modules) |
| **Database Tables** | 16 (migrations `001`–`007`) | **29** (migrations `001`–`008`, including colliding `005_*`) |
| **AI Agents** | 4 (`MemoryCurator`, `ConversationCompanion`, `VideoDirector`, `CaregiverInsights`) | **5** (+ `MemoryGraphExtractorAgent`) |
| **Automated Tests** | `pytest` 48 passed; `vitest` 4 passed | `pytest` **56 passed, 1 skipped**; `vitest` **17 passed** (7 files); `tsc`/`vite build` **passed**; `eslint` **0 errors** |
| **Git Merge State** | Clean | **20 `UU` (unmerged) files in git index** + 33 uncommitted working-tree changes |

---

## 2. Current Project Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│ Frontend (React 18 + Vite 5 + TypeScript + TanStack Query + Recharts)   │
│  ├── Public/Auth: /, /login, /register                                  │
│  ├── Caregiver Shell (15 routes, Golden Memories + Night CSS tokens)    │
│  │    └── Overview, Patients, Family, Memories, Graph, Timeline,        │
│  │        Films, Approvals, Everyday Care, Sessions, Companion,         │
│  │        Insights, Alerts, Settings                                    │
│  └── Patient Panel (6 pages, Warm Minimalism, EN/TE/Mixed)              │
│       └── /patient, /experience/:sessionId (+ memory/talk/family/journey)│
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ HTTPS + Bearer JWT / X-Session-Token
┌───────────────────────────────▼─────────────────────────────────────────┐
│ Backend API (FastAPI + Pydantic v2) — 110 Endpoints                     │
│  ├── Routers: auth, patients, memories, memory_graph, sessions,         │
│  │            conversation, family, videos, insights, everyday          │
│  ├── Bounded AI Orchestrator + 5 Agents (Gemini 2.5 Flash / Groq /      │
│  │   text-embedding-004 + local hash fallback)                          │
│  ├── Speech Pipeline (Azure AI Speech -> Groq Whisper -> Gemini)        │
│  └── Media Pipeline (Pillow + FFprobe + FFmpeg Composer)                │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
┌───────────────────────────────▼─────────────────────────────────────────┐
│ Background Worker & Data Layer                                          │
│  ├── Video Worker (backend/app/workers/video_worker.py)                 │
│  │    └── FFmpeg Slideshow + Magic Hour (ltx-2.5) + Replicate (wan-2.2) │
│  └── Supabase (Auth + PostgreSQL 29 tables + pgvector + 4 Private Buckets)│
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Current Technology Stack

| Layer | Technology / Version | Evidence |
|---|---|---|
| **Frontend** | React `^18.3.1`, Vite `^5.4.11`, TypeScript `~5.6.2`, `react-router-dom ^6.28.0`, `@tanstack/react-query ^5.61.5`, `zod ^3.23.8`, `lucide-react ^0.460.0`, `recharts ^2.13.3` | `frontend/package.json` |
| **Backend** | Python 3.12, FastAPI `>=0.115.0`, Uvicorn `>=0.32.0`, Pydantic Settings `>=2.6.0`, `PyJWT[crypto] >=2.10.0`, `Pillow >=11.0.0`, `httpx >=0.27.0` | `backend/requirements.txt` |
| **Database & Auth** | Supabase PostgreSQL (`supabase >=2.10.0`, `@supabase/supabase-js ^2.46.1`), `pgvector` extension | `backend/requirements.txt`, `supabase/migrations/008_memory_knowledge_graph.sql` |
| **AI / LLM** | Google Gemini (`google-genai >=1.0.0`, `gemini-2.5-flash`, `text-embedding-004`) + Groq fallback (`groq >=0.11.0`, `qwen/qwen3.8-27b`) | `backend/app/providers/gemini.py`, `backend/app/core/config.py` |
| **Speech (STT/TTS)** | Azure AI Speech (`te-IN` / `te-IN-ShrutiNeural`), Groq Whisper (`whisper-large-v3-turbo`), Gemini (`gemini-3.5-transcribe`, `gemini-3.8-flash-tts`) | `backend/app/core/config.py`, `backend/app/providers/speech.py` |
| **Video Generation** | FFmpeg / FFprobe local composer + Magic Hour (`ltx-2.5`) + Replicate (`wan-video/wan-2.2-i2v-fast`) | `backend/app/media/ffmpeg_composer.py`, `backend/app/workers/video_worker.py` |
| **Deployment** | Vercel (`frontend/vercel.json`) + Render (`render.yaml`: `memorybridge-api` web + `memorybridge-video-worker` worker) | `frontend/vercel.json`, `render.yaml` |

---

## 4. Complete Current Feature Inventory

| # | Feature | Paths | Status | Functional? |
|---|---|---|---|---|
| 1 | Landing, Login & Direct Registration | `LandingPage.tsx`, `LoginPage.tsx`, `RegisterPage.tsx`, `auth.py` | Implemented | **Yes** (registration via `POST /api/v1/auth/register` bypasses email confirm) |
| 2 | Caregiver Overview Dashboard & Evening Calm | `DashboardPage.tsx`, `sessions.py`, `insights.py` | Implemented | **Yes** (4 KPIs, alerts banner, clickable notifications, 1-click Evening Calm) |
| 3 | Patient Profiles, Panel Customizer & Collaboration Access | `PatientProfilePage.tsx`, `patients.py`, `patient_service.py` | Implemented | **Yes** (live preview + `caregiver_patient_access` owner/member sharing) |
| 4 | Family Recognition Album Management | `FamilyManagementPage.tsx`, `family.py` | Implemented | **Yes** (CRUD for `family_members`, visibility toggle for patient view) |
| 5 | Personal Memory Library & Story-Only Creation | `MemoryLibraryPage.tsx`, `memories.py` | Implemented | **Yes** (Grid/List, collection filter, 3-step signed upload, story-only support) |
| 6 | Memory Review Workspace & Owner Approval | `MemoryReviewPage.tsx`, `memories.py`, `003_memory_approval_rpcs.sql` | Implemented | **Yes** (multi-media gallery, story/date edit, AI curator suggestions, RPC approval) |
| 7 | Life Timeline | `LifeTimelinePage.tsx`, `memories.py` | Implemented | **Yes** (chronological grouping by `event_date`, category filters) |
| 8 | Unified Approval Center | `ApprovalCenterPage.tsx`, `memories.py`, `videos.py` | Implemented | **Yes** (owner-only unified queue for memories and ready films) |
| 9 | Memory Knowledge Graph & Intelligence Engine | `MemoryGraphPage.tsx`, `memory_graph.py`, `memory_graph_service.py`, `graph_extractor.py` | Implemented | **Yes** (8 graph modes, verification centre, AI extraction, semantic search, backfill) |
| 10 | AI Film Studio (FFmpeg + Magic Hour + Replicate) | `MemoryVideosPage.tsx`, `videos.py`, `video_worker.py`, `ffmpeg_composer.py` | Implemented | **Yes** (FFmpeg slideshow tested; cloud I2V requires live keys & worker) |
| 11 | Everyday Care Board (Caregiver) | `EverydayCare.tsx`, `everyday.py`, `005_everyday_care.sql` | **Partially Wired** | **Caregiver Yes / Patient No** (caregiver CRUD works; patient `/sessions/{id}/everyday` has no UI) |
| 12 | Guided Sessions & Caregiver Observations | `SessionsPage.tsx`, `sessions.py` | **Partially Wired** | **Mostly Yes** (`visitMode` dropdown in UI is disconnected/unused) |
| 13 | AI Companion Manager & Cloud Speech Consent | `CompanionManagementPage.tsx`, `conversation.py` | Implemented | **Yes** (`speech_cloud_consent` enforced in `/conversation/turn`) |
| 14 | Activity Insights & Recommendations | `InsightsPage.tsx`, `insights.py`, `caregiver_insights.py` | Implemented | **Yes** (deterministic metrics + Recharts trends + AI recommendations) |
| 15 | Help & Alerts Inbox | `HelpAlertsPage.tsx`, `family.py` | Implemented | **Yes** (Acknowledge & Resolve `caregiver_assistance_requests`) |
| 16 | Caregiver Settings & Night Theme | `SettingsPage.tsx`, `providers.tsx`, `tokens.css` | **Partially Wired** | **Partial** (`toggleCaregiverTheme` & Night CSS exist, but no UI button toggles it) |
| 17 | Patient Dashboard (`/patient`) | `PatientDashboardPage.tsx`, `sessions.py` | Implemented | **Yes** (caregiver-authenticated 1-click launch into 4 patient activities) |
| 18 | Patient Experience, Memory Viewer & Guided Journey | `PatientExperiencePage.tsx`, `MemoryViewerPage.tsx`, `GuidedMemoryJourneyPage.tsx` | Implemented | **Yes** (adaptive modes, Comfort Mode, Caregiver Help, `MemoryVideoPlayer`) |
| 19 | Multilingual Voice Companion (EN/TE/Mixed) | `VoiceCompanionPage.tsx`, `VoiceOrb.tsx`, `conversation.py`, `speech.py` | Implemented | **Yes** (8-state `VoiceOrb`, tap-to-ask & voice turn, graph context injection) |
| 20 | Patient Family Album | `FamilyAlbumPage.tsx`, `family.py` | Implemented | **Yes** (renders `visible_to_patient` family members) |

---

## 5. Newly Added Features (Since Dec 5 `MEMORA_COMPLETE_WEBSITE_AUDIT.md`)

1. **Everyday Care Module (`NEW FEATURE`)**:
   - **What it does:** Shared daily care board with 7 entry kinds (`event`, `object`, `handover`, `routine`, `cover`, `appointment`, `preference`), bilingual EN/TE labels, quick-record ("Record tea now"), routine `now`/`later`/`skip` state (`localStorage`), cover-request acceptance (`POST .../accept`), event correction (`PATCH`), and removal (`DELETE`).
   - **Files:** `backend/app/api/v1/everyday.py`, `supabase/migrations/005_everyday_care.sql`, `frontend/src/features/everyday/EverydayCare.tsx`, `frontend/src/features/everyday/everyday.css`.
   - **Status & Connections:** Caregiver UI (`/caregiver/everyday`) and `DashboardPage` quick-links work end-to-end against `everyday_entries` (note: gracefully returns `[]` or `503 EVERYDAY_TABLE_MISSING` if `005_everyday_care.sql` is not applied). **Gap:** `GET /api/v1/sessions/{session_id}/everyday` has no Patient Panel UI consumer.

2. **Memora AI Memory Knowledge Graph & Intelligence Engine (`NEW FEATURE`)**:
   - **What it does:** Patient-scoped knowledge graph of people, places, events, objects, photographs, and relationships with 8 visualization modes (`complete`, `family`, `life_journey`, `places`, `events`, `connections`, `focus`, `communities`), AI entity/relationship extraction (`MemoryGraphExtractorAgent`), Verification Centre (approve/reject/edit/merge duplicates), `pgvector` semantic search (`text-embedding-004` + local hash fallback), graph-grounded voice context injection (`conversation.py`), and graph-driven video/session creation.
   - **Files:** `supabase/migrations/008_memory_knowledge_graph.sql`, `backend/app/agents/graph_extractor.py`, `backend/app/repositories/memory_graph_repository.py`, `backend/app/services/memory_graph_service.py`, `backend/app/schemas/memory_graph.py`, `backend/app/api/v1/memory_graph.py`, `frontend/src/features/caregiver/memory-graph/*`.
   - **Status & Connections:** Fully implemented end-to-end; hooks into `memories.py` (create/update/delete), `conversation.py` (`retrieve_verified_context`), and `sessions.py` (`/memory-explorer`). Verified by 6 tests in `test_memory_graph.py` and 1 frontend test.

3. **Direct Caregiver Registration Endpoint (`NEW FEATURE`)**:
   - **What it does:** `POST /api/v1/auth/register` creates Supabase Auth users via `admin.auth.admin.create_user(..., email_confirm=True)` so caregivers can sign up and immediately sign in without email confirmation.
   - **Files:** `backend/app/api/v1/auth.py`, `backend/app/schemas/auth.py`, `frontend/src/features/auth/AuthProvider.tsx`.
   - **Status:** Implemented and wired in `AuthProvider.signUp`.

4. **Caregiver Panel 2.0 Pages (`NEW FEATURE` vs Dec 5 `MEMORA_COMPLETE_WEBSITE_AUDIT.md`)**:
   - **Family Management** (`FamilyManagementPage.tsx`)
   - **Life Timeline** (`LifeTimelinePage.tsx`)
   - **Unified Approval Center** (`ApprovalCenterPage.tsx`)
   - **AI Companion Manager** (`CompanionManagementPage.tsx`)
   - **Help & Alerts Inbox** (`HelpAlertsPage.tsx`)
   - **Caregiver Settings** (`SettingsPage.tsx`)
   - **Patient Collaboration Sharing UI** (`PatientProfilePage.tsx`)

5. **1-Click "Evening Calm" Session Launch (`NEW FEATURE`)**:
   - **What it does:** Button on `DashboardPage.tsx` creates an `"Evening Calm"` session and navigates directly to `/experience/{id}?mode=comfort&token=...`.
   - **Files:** `frontend/src/features/caregiver/dashboard/DashboardPage.tsx`.

6. **Extended Patient Stage, Stop Signal & Consent Schema (`NEW FEATURE` — Partially Wired)**:
   - **What it does:** Adds `stage` (`unsure|early|middle|late`), `stop_signal`, `pinned_choice`, `consent_by`, and `allow_cloud_voice` to `AccessibilityPreferences`.
   - **Files:** `backend/app/schemas/patient.py`, `backend/app/api/v1/sessions.py`, `frontend/src/types/index.ts`, `frontend/src/features/caregiver/sessions/SessionsPage.tsx`.
   - **Status:** `stop_signal` is displayed on `SessionsPage.tsx`; `sessions.py` strips sensitive fields (`stage`, `stop_signal`, `consent_by`, `allow_cloud_voice`) from `GET /sessions/{session_id}` patient payload; the remaining fields have no Caregiver/Patient UI controls yet.

7. **Caregiver Night Mode Theme Tokens (`NEW FEATURE` — Missing Toggle UI)**:
   - **What it does:** Adds `[data-caregiver-theme='night']` CSS variables in `tokens.css`, `caregiverTheme` state in `providers.tsx`, and `data-caregiver-theme={caregiverTheme}` on `CaregiverLayout.tsx`.
   - **Gap:** `toggleCaregiverTheme()` is never called in any UI component.

---

## 6. Enhanced Features (Since Dec 5 Baseline)

- **Golden Memories Design System & Responsive Caregiver Shell (`EXISTING FEATURE ENHANCED`)**: Replaced the fixed `260px` sidebar in `CaregiverLayout.tsx` with `CaregiverSidebar`, `CaregiverHeader`, `MobileNavigationDrawer`, `MobileBottomNav`, and `PageHeader`. Added `Fraunces` display font and supporting palette variables (`tokens.css`, `global.css`, `index.html`).
- **Dashboard (`DashboardPage.tsx`) (`EXISTING FEATURE ENHANCED`)**: Added unresolved help requests banner, clickable notification `link_path`, Evening Calm button, and Everyday Care quick-links.
- **Memory Library & Review (`MemoryLibraryPage.tsx`, `MemoryReviewPage.tsx`) (`EXISTING FEATURE ENHANCED`)**: Fixed collection filtering, added Grid/List toggle, story-only memory creation, graceful fallback if AI Curator fails during upload, and multi-media gallery + `story_text`/`event_date` editing.
- **Insights (`InsightsPage.tsx`) (`EXISTING FEATURE ENHANCED`)**: Chronological period sorting for Recharts trends, `categories_used`, and `observations`.
- **Voice Companion (`conversation.py`) (`EXISTING FEATURE ENHANCED`)**: Enforces `speech_cloud_consent` (`403 SPEECH_CONSENT_REQUIRED`) and injects verified Knowledge Graph context into companion prompts.
- **Backend Dev CORS & Headers (`config.py`, `main.py`) (`EXISTING FEATURE ENHANCED`)**: Auto-includes `localhost:5173`/`5174` and `127.0.0.1:5173`/`5174` in `development` mode; allows `X-Session-Token` in CORS `allow_headers`.

---

## 7. Modified Features

- **Caregiver Sign-Up Flow (`AuthProvider.tsx`, `auth.py`)**: Changed from `supabase.auth.signUp()` (with email confirmation) to `POST /api/v1/auth/register` followed by `supabase.auth.signInWithPassword()`.
- **Landing & Login Pages (`LandingPage.tsx`, `LoginPage.tsx`, `RegisterPage.tsx`)**: `LandingPage` switched header/hero `<Link>` wrappers to `useNavigate()` button handlers; `LoginPage` added Telugu (`te`) form labels; `RegisterPage` updated placeholder text.
- **Upload Intent Hook (`hooks.ts`, `MemoryLibraryPage.tsx`, `MemoryReviewPage.tsx`)**: `useUploadIntentMutation()` signature changed to take 0 arguments (removed unused `_patientId` parameter).
- **`Modal.tsx` & `Card.tsx`**: `Modal.tsx` restructured with flex column + scrollable inner body (`maxWidth: 640px`, `maxHeight: 90dvh`); `Card.tsx` uses `var(--color-border)`.
- **`usePatients.ts`**: `useCreatePatientMutation` and `useUpdatePatientMutation` optimistically update `PATIENTS_QUERY_KEY` cache before invalidation.

---

## 8. Removed Features

- **None removed.** All Dec 5 capabilities remain present; the fixed-width `260px` purple caregiver layout was replaced (enhanced) by the responsive Golden Memories shell.

---

## 9. Frontend Architecture

- **Framework:** React 18 + Vite 5 + TypeScript (`~5.6.2`), TanStack Query v5 (`staleTime: 30s`, `retry: 1`), React Router v6 (`createBrowserRouter`).
- **Routes (`frontend/src/app/router.tsx`):**
  - Public: `/`, `/login`, `/register`
  - Caregiver (`RequireCaregiver` + `CaregiverLayout`): `/caregiver/dashboard`, `/caregiver/patient`, `/caregiver/family`, `/caregiver/memories`, `/caregiver/memories/:id`, `/caregiver/memory-graph`, `/caregiver/timeline`, `/caregiver/videos`, `/caregiver/approvals`, `/caregiver/everyday`, `/caregiver/sessions`, `/caregiver/companion`, `/caregiver/insights`, `/caregiver/alerts`, `/caregiver/settings`
  - Patient (`PatientLayout` -> `MemoraPatientLayout`): `/patient` (`PatientDashboardPage`), `/experience/:sessionId` (`PatientExperiencePage`), `memory` (`MemoryViewerPage`), `talk` (`VoiceCompanionPage`), `family` (`FamilyAlbumPage`), `journey` (`GuidedMemoryJourneyPage`).
- **Note on `PatientLayout`:** `frontend/src/components/layout/PatientLayout.tsx` is a 5-line wrapper delegating to `MemoraPatientLayout` in `frontend/src/components/patient/layout/PatientLayout.tsx`.

---

## 10. Backend Architecture

- **Entrypoint:** `backend/app/main.py` (`FastAPI`, exception handlers, CORS middleware, `/health`, `/api/v1` router).
- **Routers (`backend/app/api/v1/`):** `auth.py`, `patients.py`, `memories.py`, `memory_graph.py`, `sessions.py`, `conversation.py`, `family.py`, `videos.py`, `insights.py`, `everyday.py`.
- **Services & Repositories:** `patient_service.py` / `patient_repository.py`, `memory_service.py` / `memory_repository.py`, `memory_graph_service.py` / `memory_graph_repository.py`.
- **Security (`backend/app/core/security.py`, `api/deps.py`):** Supabase JWT verification (JWKS + optional HS256 fallback), `require_patient_access`, owner-only guards for approvals/deletions/access sharing, and SHA-256 hashed `X-Session-Token` authorization for patient sessions.

---

## 11. AI and Agentic AI Architecture

1. **`AgentOrchestrator` (`backend/app/agents/orchestrator.py`)** routes 4 core bounded agents:
   - **`MemoryCuratorAgent` (`memory_curator.py`)**: Multimodal/text curation (`gemini-2.5-flash` -> Groq fallback), normalizes categories and outputs `CuratorSuggestionPayload` requiring caregiver approval.
   - **`ConversationCompanionAgent` (`conversation_companion.py`)**: Dementia-safe companion grounded strictly in approved memories + verified Knowledge Graph context; refuses to fabricate facts.
   - **`VideoDirectorAgent` (`video_director.py`)**: Conservative storyboard planner for approved photo memories.
   - **`CaregiverInsightsAgent` (`caregiver_insights.py`)**: Deterministic engagement metrics (`compute_deterministic_insights`) + AI recommendations.
2. **`MemoryGraphExtractorAgent` (`backend/app/agents/graph_extractor.py`)**: Extracts candidate entities and relationships from memory text/notes into `memory_graph_suggestions` (all AI extractions default to `pending` until caregiver verification; face recognition is explicitly prohibited in `SYSTEM_PROMPT`).
3. **Embeddings (`backend/app/providers/gemini.py:embed_text`)**: Uses Gemini `text-embedding-004` (768-d) with deterministic token-ngram SHA-256 local fallback.
4. **Speech (`backend/app/providers/speech.py`)**: Azure AI Speech (`te-IN`) -> Groq Whisper (`whisper-large-v3-turbo`) -> Gemini STT/TTS.

---

## 12. Database and Supabase

**29 Tables** across `supabase/migrations/`:
- **`001_auth_and_patients.sql` (3):** `caregiver_profiles`, `patients`, `caregiver_patient_access`
- **`002_memories_media_and_approvals.sql` (6):** `memories`, `memory_media`, `memory_ai_suggestions`, `approval_audit_logs`, `memory_collections`, `collection_items` (+ buckets `memory-originals`, `memory-thumbnails`)
- **`003_memory_approval_rpcs.sql`:** `rpc_set_memory_approval`, `rpc_review_suggestions`
- **`004_sessions_videos_insights_notifications.sql` (7):** `reminiscence_sessions`, `session_activities`, `conversation_turns`, `caregiver_observations`, `video_jobs`, `recommendations`, `notifications` (+ buckets `voice-recordings`, `generated-video`)
- **`005_everyday_care.sql` (1):** `everyday_entries` *(collides with `005_` prefix)*
- **`005_ffmpeg_memory_films.sql` (1):** `permitted_music_tracks` (+ `claim_video_job` RPC)
- **`006_telugu_voice_companion.sql` (2):** `memory_companion_answers`, `companion_audio_cache`
- **`007_memora_patient_panel.sql` (2):** `family_members`, `caregiver_assistance_requests`
- **`008_memory_knowledge_graph.sql` (7):** `memory_graph_nodes`, `memory_graph_edges`, `memory_graph_sources`, `memory_graph_suggestions`, `memory_graph_embeddings`, `memory_graph_audit_logs`, `memory_graph_processing_jobs` (+ `pgvector` extension)

---

## 13. API Inventory (110 Endpoints)

- **Root (`main.py` — 1):** `GET /health`
- **Auth (`auth.py` — 2):** `POST /api/v1/auth/register`, `GET /api/v1/me`
- **Patients (`patients.py` — 7):** `POST/GET /patients`, `GET/PATCH /patients/{id}`, `GET/POST /patients/{id}/access`, `PATCH /patients/{id}/access/{access_id}` *(mounted under `/api/v1/patients`)*
- **Memories & Collections (`memories.py` — 25):** CRUD, `approve`/`reject`/`unpublish`, media upload-intent/confirm/delete, AI curate & suggestion review/bulk-review, collections CRUD & item attach/detach
- **Memory Graph (`memory_graph.py` — 27):** Suggestions (`list`, `bulk-approve`, `approve`, `reject`, `edit`), Nodes (`create`, `merge`, `get`, `patch`, `delete`), Edges (`create`, `patch`, `delete`), Intelligence (`analyse`, `suggest-connections`, `detect-duplicates`, `search`, `retrieve-context`, `related-memories/{node_id}`, `generate-video`, `create-session`, `backfill/{patient_id}`, `summary`, `communities`, `timeline`, `export`, `/{patient_id}`)
- **Sessions (`sessions.py` — 10):** `POST /sessions`, `GET /patients/{id}/sessions`, `GET/PATCH /sessions/{id}`, `POST /sessions/{id}/activities`, `GET /sessions/{id}/memories`, `GET /sessions/{id}/videos/{job_id}/playback`, `GET/POST /patients/{id}/observations`, `GET /sessions/{id}/memory-explorer`
- **Conversation (`conversation.py` — 9):** Tap/voice companion endpoints, `POST /conversation/turn`, `GET /sessions/{id}/turns`, `POST /conversation/tts`, `GET/POST/DELETE .../companion-answers`
- **Family & Help (`family.py` — 8):** `GET/POST/PATCH/DELETE /patients/{id}/family`, `GET /sessions/{id}/family`, `POST /sessions/{id}/help`, `GET /patients/{id}/help-requests`, `PATCH /patients/{id}/help-requests/{id}`
- **Videos (`videos.py` — 9):** `GET /music-tracks`, `POST /videos`, `GET /patients/{id}/videos`, `GET /videos/{id}`, `POST /videos/{id}/approve|reject|retry|cancel`, `DELETE /videos/{id}`
- **Insights (`insights.py` — 6):** `GET /insights/{id}`, `GET /recommendations/{id}`, `POST /recommendations/{id}/generate`, `POST /recommendations/{id}/feedback`, `GET /notifications`, `POST /notifications/{id}/read`
- **Everyday Care (`everyday.py` — 6):** `GET/POST /patients/{id}/everyday`, `PATCH/DELETE /patients/{id}/everyday/{entry_id}`, `POST /patients/{id}/everyday/{entry_id}/accept`, `GET /sessions/{id}/everyday`

---

## 14. Caregiver Experience

The Caregiver Panel uses the **Golden Memories** theme (`#FFF9EF` canvas, `#855221` primary) across 15 routes organized into 4 navigation groups (`Workspace`, `Memory Studio`, `Care & Support`, `Preferences`). Caregivers can manage multiple patients, share access with collaborators, curate memories and family members, verify AI Knowledge Graph extractions, generate FFmpeg/AI memory films, log Everyday Care notes/routines/cover requests, launch guided sessions, and resolve patient help alerts.

---

## 15. Patient Experience

The Patient Panel uses **Warm Minimalism** (`patient.css`) with 3 languages (`en`, `te`, `mixed`) and adaptive modes. Patients can launch from `/patient` (caregiver-authenticated) or via an active session link `/experience/:sessionId?token=...`. Features include:
- **My Memories** (`MemoryViewerPage.tsx`) with `MemoryVideoPlayer` + AI disclosure
- **Let's Talk** (`VoiceCompanionPage.tsx`) with 8-state `VoiceOrb`
- **My Family** (`FamilyAlbumPage.tsx`)
- **Guided Memory Journey** (`GuidedMemoryJourneyPage.tsx`)
- **Safety Controls**: `ComfortMode` ("Take a Break") and `CaregiverHelp` ("I Need Help")

---

## 16. Memory Management

Supports photo, video, audio, and story-only memories (`memories` + `memory_media`). Media uploads use 3-step signed URLs (`upload-intent` -> Supabase Storage -> `confirm` with Pillow/FFprobe validation and thumbnail generation). Publishing requires owner approval via `rpc_set_memory_approval` with immutable `approval_audit_logs`. Creating, updating, or deleting memories automatically triggers `MemoryGraphService` synchronization.

---

## 17. Voice Companion

Implemented in `VoiceCompanionPage.tsx`, `conversation.py`, and `speech.py`. Supports tap-to-ask, voice recording upload, and text turns in English, Telugu, and Tenglish. Enforces `patients.speech_cloud_consent` (`403 SPEECH_CONSENT_REQUIRED` on audio turns without consent), caches TTS audio (`companion_audio_cache`), and grounds replies strictly in approved memories and verified Knowledge Graph entities.

---

## 18. Memory Video Generation

Implemented in `MemoryVideosPage.tsx`, `videos.py`, `video_worker.py`, and `ffmpeg_composer.py`. Supports local **FFmpeg slideshow films** (`ffmpeg_slideshow` with Ken Burns motion, optional TTS narration, and synthesized/permitted ambient music) as well as cloud I2V providers (**Magic Hour** `ltx-2.5` and **Replicate** `wan-video/wan-2.2-i2v-fast`). Includes cancel, delete, retry, and owner-only approval gates.

---

## 19. Other New Modules

- **Everyday Care (`everyday.py`, `EverydayCare.tsx`, `005_everyday_care.sql`)**: Caregiver daily log, object locator ("Find my things"), visit handover notes, routines, shift cover requests, doctor questions, and comfort preferences.
- **Memory Knowledge Graph (`memory_graph.py`, `MemoryGraphPage.tsx`, `008_memory_knowledge_graph.sql`)**: Full force-directed graph explorer, node intelligence panel, verification centre, community clustering, timeline, and semantic search.

---

## 20. Merge and Integration Analysis

Inspection of the git state and merged files revealed several concrete merge/integration issues:
1. **20 Unmerged Files in Git Index (`UU`)**: `git ls-files -u` lists 20 frontend files (`index.html`, `config.ts`, `CaregiverLayout.tsx`, `PatientLayout.tsx`, `Card.tsx`, `Modal.tsx`, `LandingPage.tsx`, `LoginPage.tsx`, `RegisterPage.tsx`, `DashboardPage.tsx`, `InsightsPage.tsx`, `MemoryLibraryPage.tsx`, `MemoryReviewPage.tsx`, `PatientProfilePage.tsx`, `SessionsPage.tsx`, `PatientExperiencePage.tsx`, `MemoryViewerPage.tsx`, `VoiceCompanionPage.tsx`, `global.css`, `tokens.css`) still at merge stages 1/2/3 in the git index. Working-tree conflict markers are clean (`git diff --check` returned 0), but `git add` was never run to stage the resolution.
2. **Duplicate `005_` Migration Prefix**: `supabase/migrations/005_everyday_care.sql` and `supabase/migrations/005_ffmpeg_memory_films.sql` share the `005_` prefix. Additionally, `005_everyday_care.sql` uses `create table public.everyday_entries` without `if not exists` (unlike `001`–`008`).
3. **Disconnected `visitMode` Control in `SessionsPage.tsx`**: `const [visitMode, setVisitMode] = useState("together")` renders a `<select>` (`explore`, `together`, `comfort`) in the session creation form, but `visitMode` is never passed to `createSession.mutateAsync` or appended to the session URL.
4. **Unwired `toggleCaregiverTheme` Night Mode**: `AppProviders` (`providers.tsx`) and `tokens.css` (`[data-caregiver-theme='night']`) implement Night Mode state and styling, and `CaregiverLayout.tsx` binds `data-caregiver-theme={caregiverTheme}`, but **no button or toggle** calls `toggleCaregiverTheme()`.
5. **Unwired Patient Everyday Care Endpoint**: `backend/app/api/v1/everyday.py` implements `GET /api/v1/sessions/{session_id}/everyday`, but no component in `frontend/src/features/patient/` fetches or displays it.
6. **Unwired Extended `AccessibilityPreferences` Fields**: `stage`, `pinned_choice`, `consent_by`, and `allow_cloud_voice` exist in `backend/app/schemas/patient.py` and `frontend/src/types/index.ts`, but have no UI controls in `PatientProfilePage.tsx` or Patient Panel pages.
7. **Corrupted `start-dev.bat` Line 1**: Reads `ho off` instead of `@echo off`.
8. **Empty `docs/PROJECT_DETAILS.md`**: File is 0 bytes (1 empty line).

---

## 21. Bugs and Regressions

- **No build/test regressions**: `tsc -b && vite build`, `vitest`, `eslint`, and `pytest` all pass on the current merged working tree.
- **Functional gaps / partial regressions from merge**:
  - `SessionsPage.tsx` `visitMode` selector has no effect on the created session.
  - `CaregiverNightMode` cannot be toggled from the UI.
  - `everyday_entries` migration (`005_everyday_care.sql`) lacks `if not exists` and collides with `005_ffmpeg_memory_films.sql` numbering.
  - `EverydayCare.tsx` routine status (`now`/`later`/`skip`) is stored only in browser `localStorage`, not persisted to the backend `everyday_entries` table.
  - `start-dev.bat` line 1 (`ho off`) will error on Windows CMD execution (`'ho' is not recognized`).

---

## 22. Testing Results

All checks were executed directly against the current repository state on 2026-12-06:
- **Backend (`backend\.venv\Scripts\python.exe -m pytest -v`)**: **56 passed, 1 skipped** (`test_rls_direct.py` skipped because `SUPABASE_DB_URL` is not configured).
- **Frontend Typecheck (`npx tsc --noEmit`)**: **Passed** (0 errors).
- **Frontend Production Build (`npm run build` / `tsc -b && vite build`)**: **Passed** (0 errors, `dist/assets/index-Dqv2fHOe.js` 1,245.82 kB).
- **Frontend Unit/Component Tests (`npm test -- --run`)**: **7 test files passed, 17 tests passed** (mocked API/Supabase clients).
- **Frontend Lint (`npm run lint`)**: **Passed** (0 errors, 4 `react-hooks/exhaustive-deps` warnings in `MemoryReviewPage.tsx`, `PatientProfilePage.tsx`, `MemoryViewerPage.tsx`, `VoiceCompanionPage.tsx`).

---

## 23. Deployment Status

- **Ready for staging/deployment** once the 20 `UU` git index entries are staged/committed and migrations `005_everyday_care.sql` (renamed to `009_` recommended before production), `007_memora_patient_panel.sql`, and `008_memory_knowledge_graph.sql` are applied in Supabase.
- **Render (`render.yaml`)** defines `memorybridge-api` (web) and `memorybridge-video-worker` (worker); note `008` `memory_graph_processing_jobs` runs synchronously/in-request or via `Backfill` API, not in `video_worker.py`.
- **Vercel (`frontend/vercel.json`)** SPA rewrite is intact.

---

## 24. Remaining Incomplete Features

1. **Patient-side Everyday Care UI** (`GET /api/v1/sessions/{session_id}/everyday` has no frontend view).
2. **Backend persistence for Routine statuses** (`now`/`later`/`skip` in `EverydayCare.tsx` is `localStorage`-only).
3. **Caregiver Night Mode toggle button** (CSS & context exist, UI trigger missing).
4. **Visit Mode wiring** (`SessionsPage.tsx` `visitMode` dropdown unused).
5. **UI for `stage`, `pinned_choice`, `consent_by`, `allow_cloud_voice`** in `PatientProfilePage.tsx`.
6. **Live E2E verification** with real Supabase Auth/Storage, Azure Speech, Magic Hour, and Replicate credentials.

---

## 25. Overall Project Readiness

**Assessment: Strong Functional Core (80–85% Production-Ready), Pending Merge Cleanup & Light Wiring.**  
The merged codebase compiles cleanly and passes all 56 backend unit/API tests and 17 frontend tests. The Caregiver Panel 2.0 redesign, Memory Knowledge Graph (`008`), Telugu Voice Companion (`006`), FFmpeg Memory Films (`005`), and Caregiver Everyday Care (`everyday.py` / `EverydayCare.tsx`) are all real, end-to-end implementations backed by Supabase schemas and FastAPI endpoints. Before committing and deploying, the team should resolve the 20 `UU` git index entries, rename `005_everyday_care.sql` to `009_everyday_care.sql`, fix `start-dev.bat`, and either wire or remove the 4 partially connected UI/schema hooks (`visitMode`, `toggleCaregiverTheme`, patient `/everyday`, and extended `AccessibilityPreferences`).
