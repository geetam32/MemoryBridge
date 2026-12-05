# MEMORA AI — Complete Website & Codebase Audit Report

**Audit Date:** 2026-12-05  
**Scope:** Audit-only inspection of the entire repository (no source code, schemas, or configurations modified).  
**Companion Artifact:** [MEMORA_FEATURE_MATRIX.csv](file:///c:/Users/TADEPALLI%20JACOBRAJU/OneDrive/Desktop/hackoverflow/memorybridge/MEMORA_FEATURE_MATRIX.csv)  
**Screenshots Directory:** `audit/screenshots/` (12 captures across desktop, tablet, and mobile)

---

## Executive Summary & Audit Counts

| Metric | Count / Value | Notes |
|---|---|---|
| **Total application pages (routed)** | **17** | 3 public/auth, 7 caregiver, 7 patient/experience routes (`frontend/src/app/router.tsx`) |
| **Total caregiver pages** | **7** | `/caregiver/dashboard`, `/caregiver/patient`, `/caregiver/memories`, `/caregiver/memories/:id`, `/caregiver/videos`, `/caregiver/sessions`, `/caregiver/insights` |
| **Total patient pages** | **7** | `/patient`, `/experience/:sessionId`, `/experience/:sessionId/memory`, `/experience/:sessionId/talk`, `/experience/:sessionId/family`, `/experience/:sessionId/journey` (plus `/experience/:sessionId` index) — 6 distinct page components across 7 route entries |
| **Total implemented features** | **26** | Tracked in `MEMORA_FEATURE_MATRIX.csv` (excluding missing roadmap items) |
| **Total fully verified features** | **13** | Verified via passing unit/component tests (`pytest` 48 passed, `vitest` patient tests 4 passed) |
| **Total partially implemented features** | **4** | Collections filtering, In-app notifications, Caregiver assistance inbox, Telugu companion tap/voice UI wiring |
| **Total missing features** | **6** | Caregiver Family Management UI, Caregiver Access Sharing UI, Life Timeline, Interactive Family Tree, Semantic Search/Embeddings, Caregiver Help Inbox |
| **Total backend endpoints** | **48** | 1 root `/health` + 47 endpoints under `/api/v1` across 8 router modules |
| **Total database tables** | **16** | Defined across `supabase/migrations/001` through `007` |
| **Total storage buckets** | **4** | `memory-originals`, `memory-thumbnails`, `voice-recordings`, `generated-video` (all private) |
| **Total supported languages** | **3** | English (`en`), Telugu (`te`), and Tenglish / Mixed (`mixed`) |
| **Total identified bugs & tech debt** | **16** | Documented in Section 17 with severity, file paths, and line numbers |
| **Total security concerns** | **9** | Documented in Section 15 (0 Critical, 2 High, 4 Medium, 3 Low) |
| **Total responsive design issues** | **10** | Primarily in Caregiver Panel (`CaregiverLayout` fixed 260px sidebar, `minmax(320px, 1fr)` grids, non-scrollable `Modal`); 0 overflow on tested public/patient routes |

---

## 1. Executive Summary

Memora AI (formerly **MemoryBridge**, still named `MemoryBridge` in `render.yaml`, `backend/app/core/config.py`, and `frontend/package.json`) is a **caregiver-controlled, multilingual AI memory companion** for people living with Alzheimer's disease and other forms of dementia.

- **Patient Panel State**: Recently redesigned into the **Memora AI** Warm Minimalism experience (`frontend/src/components/patient/`, `frontend/src/styles/patient.css`, `frontend/src/lib/i18n/patientTranslations.ts`), featuring adaptive interface modes (Independent, Simplified, Assisted), media-first memory album, accessible video player with AI disclosures, 8-state `VoiceOrb`, Comfort Mode ("Take a Break"), Caregiver Help ("I Need Help"), Family Recognition Album, and Guided Memory Journey.
- **Caregiver Panel State**: Functional and well-structured around a React + TanStack Query + FastAPI + Supabase architecture, using the older **Calm Wellness** purple/lavender theme (`#4e3fa3`, `frontend/src/styles/tokens.css`). It provides strong **safety and approval gates** (owner-only memory & video approval RPCs, immutable audit logs, 3-layer media verification, FFmpeg slideshow film rendering), **but** has significant UI/UX, mobile responsiveness, and feature gaps:
  1. **No mobile responsiveness in `CaregiverLayout.tsx`**: A fixed `260px` left `<aside>` sidebar has no mobile drawer or collapse breakpoint, breaking `<640px` viewports.
  2. **Missing Caregiver UIs for existing backend capabilities**: `family_members` CRUD (`backend/app/api/v1/family.py`), `caregiver_patient_access` sharing (`backend/app/api/v1/patients.py`), `memory_companion_answers` (`backend/app/api/v1/conversation.py`), and `caregiver_assistance_requests` (`007_memora_patient_panel.sql`) have no caregiver management screens.
  3. **Incomplete Collection & Notification workflows**: Selecting a collection in `MemoryLibraryPage.tsx` does not filter the grid; `videos.py:178` queries a non-existent `memory_collection_items` table instead of `collection_items`; notification `link_path` is not clickable on `DashboardPage.tsx`.
  4. **Theme divergence**: Caregiver pages use `#4e3fa3` purple/lavender gradients, whereas the Patient Panel uses Warm Minimalism (`#315D49` / `#FAF8F2`) and the upcoming target direction specifies **Golden Memories** (`#FFF9EF` / `#855221`).

---

## 2. Current Project Architecture & Technology Stack

Verified directly from `frontend/package.json`, `backend/requirements.txt`, `render.yaml`, `frontend/vercel.json`, and `backend/app/core/config.py`:

| Layer | Technology / Version | Source Evidence |
|---|---|---|
| **Product Branding** | `Memora AI` ("Every Memory Matters.", Team Spirit) on frontend; `MemoryBridge` still in backend `APP_NAME`, `render.yaml`, `package.json` | `frontend/src/app/config.ts:5-11`, `backend/app/core/config.py:7`, `render.yaml:3,11` |
| **Frontend Framework** | **React `^18.3.1` + Vite `^5.4.11` + TypeScript `~5.6.2`** *(Note: Not Next.js)* | `frontend/package.json:17-37` |
| **Routing & State** | `react-router-dom ^6.28.0`, `@tanstack/react-query ^5.61.5`, `zod ^3.23.8` | `frontend/package.json:15-21`, `frontend/src/app/router.tsx` |
| **UI & Charts** | Custom CSS (`tokens.css`, `global.css`, `patient.css`), `lucide-react ^0.460.0`, `recharts ^2.13.3` | `frontend/package.json:16,20`, `frontend/src/styles/` |
| **Backend Framework** | **Python 3.12 + FastAPI `>=0.115.0` + Uvicorn `>=0.32.0` + Pydantic Settings `>=2.6.0`** | `backend/requirements.txt:1-3`, `backend/app/main.py:8` |
| **Database & Auth** | **Supabase PostgreSQL + Supabase Auth** (`@supabase/supabase-js ^2.46.1`, `supabase >=2.10.0`, `PyJWT[crypto] >=2.10.0`) | `frontend/package.json:14`, `backend/requirements.txt:4-5` |
| **AI / LLM Providers** | **Google Gemini** (`google-genai >=1.0.0`, `gemini-2.5-flash`) + **Groq** (`groq >=0.11.0`, `qwen/qwen3.8-27b`) | `backend/app/providers/gemini.py:18-68`, `backend/app/core/config.py:17-20` |
| **Speech (STT & TTS)** | **Azure AI Speech** (`te-IN` / `en-IN` primary when configured) -> **Groq Whisper** (`whisper-large-v3-turbo` STT) -> **Gemini** (`gemini-3.5-transcribe` STT / `gemini-3.8-flash-tts` TTS) | `backend/app/providers/speech.py:156-418`, `backend/app/core/config.py:23-31` |
| **Video Generation** | **FFmpeg / ffprobe** (`ffmpeg_slideshow` local composer) + **Magic Hour** (`ltx-2.5`) + **Replicate** (`wan-video/wan-2.2-i2v-fast`) | `backend/app/media/ffmpeg_composer.py`, `backend/app/providers/image_to_video.py`, `backend/app/workers/video_worker.py` |
| **Storage** | **Supabase Storage** (4 private buckets with 900s signed URLs) | `supabase/migrations/002:629-682`, `004:298-334` |
| **Deployment** | **Vercel** (SPA rewrite in `frontend/vercel.json`) + **Render** (`memorybridge-api` web + `memorybridge-video-worker` worker in `render.yaml`) | `frontend/vercel.json:1-8`, `render.yaml:1-53` |
| **Testing** | Frontend: `vitest ^2.1.5`, `@testing-library/react ^16.0.1`; Backend: `pytest >=8.3.0` | `frontend/package.json:25-36`, `backend/requirements.txt:11` |

---

## 3. Complete Website Page Inventory

Defined in `frontend/src/app/router.tsx:20-60`:

### 3.1 Public & Authentication Pages
| Page | Route | Target User | Source File | Auth Required | Status |
|---|---|---|---|---|---|
| **Landing Page** | `/` | Public / Caregiver | `frontend/src/features/auth/LandingPage.tsx` | No | Implemented; `MemoryBridge` replaced by `APP_CONFIG.BRAND_NAME` (`Memora AI`), still uses purple/cyan theme |
| **Login Page** | `/login` | Caregiver | `frontend/src/features/auth/LoginPage.tsx` | No (redirects if signed in) | Implemented; Zod email/password validation, show/hide password |
| **Register Page** | `/register` | Caregiver | `frontend/src/features/auth/RegisterPage.tsx` | No | Implemented; Zod validation, handles email confirmation |

### 3.2 Caregiver Pages (Protected by `RequireCaregiver` -> `CaregiverLayout`)
| Page | Route | Source File | Key Backend APIs | Status |
|---|---|---|---|---|
| **Caregiver Index Redirect** | `/caregiver` | `frontend/src/app/router.tsx:32` | None | Redirects to `/caregiver/dashboard` |
| **Caregiver Dashboard** | `/caregiver/dashboard` | `frontend/src/features/caregiver/dashboard/DashboardPage.tsx` | `memories`, `sessions`, `videos`, `insights`, `recommendations`, `notifications` | Implemented; notification `link_path` non-clickable |
| **Patient Profiles & Preferences** | `/caregiver/patient` | `frontend/src/features/caregiver/patient-profile/PatientProfilePage.tsx` | `GET/POST /patients`, `PATCH /patients/{id}` | Implemented; modal clips on mobile; no delete patient |
| **Personal Memory Library** | `/caregiver/memories` | `frontend/src/features/caregiver/memory-library/MemoryLibraryPage.tsx` | `memories`, `upload-intent`, `confirm`, `organise`, `collections` | Implemented; collection filter & story-only modal upload incomplete |
| **Memory Review & Curator** | `/caregiver/memories/:id` | `frontend/src/features/caregiver/memory-review/MemoryReviewPage.tsx` | `memories/{id}`, `suggestions`, `approve`, `reject`, `unpublish`, `organise` | Implemented; only renders `media[0]`, cannot edit `story_text` |
| **Memory Videos** | `/caregiver/videos` | `frontend/src/features/caregiver/memory-videos/MemoryVideosPage.tsx` | `videos`, `music-tracks`, `approve`, `reject`, `retry` | Implemented; no delete/cancel job; mutation errors hidden |
| **Sessions & Observations** | `/caregiver/sessions` | `frontend/src/features/caregiver/sessions/SessionsPage.tsx` | `sessions`, `observations` | Implemented; no end/delete session; no collection selector |
| **Insights & Recommendations** | `/caregiver/insights` | `frontend/src/features/caregiver/insights/InsightsPage.tsx` | `insights/{id}`, `recommendations/{id}`, `generate`, `feedback` | Implemented; omits `categories_used` & `observations` list |

### 3.3 Patient Pages (Wrapped in `PatientLayout` -> `MemoraPatientLayout`)
| Page | Route | Source File | Auth Required | Status |
|---|---|---|---|---|
| **Patient Dashboard** | `/patient` | `frontend/src/features/patient/experience/PatientDashboardPage.tsx` | Caregiver JWT (shows sign-in prompt if unauthenticated) | Redesigned (Memora AI) |
| **Patient Home (Session)** | `/experience/:sessionId` | `frontend/src/features/patient/experience/PatientExperiencePage.tsx` | Caregiver JWT OR `?token=` | Redesigned (Memora AI + Adaptive Modes A/B/C) |
| **My Memories** | `/experience/:sessionId/memory` | `frontend/src/features/patient/memory-viewer/MemoryViewerPage.tsx` | Caregiver JWT OR `?token=` | Redesigned (media-first + narration + `MemoryVideoPlayer`) |
| **Talk with Memora** | `/experience/:sessionId/talk` | `frontend/src/features/patient/voice-companion/VoiceCompanionPage.tsx` | Caregiver JWT OR `?token=` | Redesigned (8-state `VoiceOrb`, audio meter, suggestions) |
| **My Family** | `/experience/:sessionId/family` | `frontend/src/features/patient/family-album/FamilyAlbumPage.tsx` | Caregiver JWT OR `?token=` | Implemented; requires migration `007` & caregiver UI to populate |
| **Guided Memory Journey** | `/experience/:sessionId/journey` | `frontend/src/features/patient/guided-journey/GuidedMemoryJourneyPage.tsx` | Caregiver JWT OR `?token=` | Implemented |

### 3.4 Administrative, Hidden, or Unfinished Pages
- **Administrative pages**: None exist.
- **Hidden / Unfinished**: None routed, though backend endpoints for `/sessions/{id}/memories/{id}/companion` (Telugu tap-question companion) and `/patients/{id}/family` have no caregiver UI yet.

---

## 4. Detailed Caregiver Panel Audit

### 4.1 Caregiver Dashboard (`DashboardPage.tsx:1-261`)
- **Layout**: Top header with `"Upload Memory"` (`/caregiver/memories`) and `"Start Patient Session"` (`/caregiver/sessions`), 4 KPI cards (`Approved Memories`, `Pending Reviews`, `Guided Sessions`, `Memory Videos`), 2-column row (`Pending Memory Reviews`, `In-App Notifications & Alerts`), and 3-column row (`Recent Reminiscence Sessions`, `Recent Video Jobs`, `Activity Recommendations`).
- **Working**: Live React Query counts, `"Review"` links to `/caregiver/memories/:id`, `"Dismiss"` button calls `POST /api/v1/notifications/{id}/read`.
- **Gaps / Broken**:
  - `n.link_path` on notifications is never rendered as a link (`lines 169-192`).
  - `insightsQuery.refetch()` is omitted from the error banner's `onRetry` (`lines 75-84`).
  - `recsQuery.error` and `notificationsQuery.error` are silently ignored.

### 4.2 Patient Management (`PatientProfilePage.tsx:1-483` & `patients.py:1-81`)
- **Implemented**: Create & edit patient profiles (`display_name`, `preferred_language`, `large_text`, `high_contrast`, `reduced_motion`, `interface_mode`, `text_scale`, `speech_speed`, `show_orientation`, `enable_family_album`, `enable_guided_journey`, `caregiver_contact_name`, `caregiver_contact_phone`, `notes`). Multi-patient switching via `CaregiverLayout.tsx:174-191`.
- **Missing**:
  - **No delete or archive patient** UI or backend endpoint (`patients.py` has only `POST`, `GET`, `PATCH`).
  - **No secondary caregiver sharing UI**: `POST /patients/{id}/access` and `PATCH /patients/{id}/access/{access_id}` exist in `patients.py:59-81`, but have no frontend UI.
  - **Card summary omission**: Patient cards only display `preferred_language`, `large_text`, and `high_contrast` badges (`lines 193-201`), hiding `interface_mode`, `text_scale`, and caregiver contact info.

### 4.3 Memory Management (`MemoryLibraryPage.tsx:1-540`, `MemoryReviewPage.tsx:1-385`)
- **Workflow**: Caregiver creates memory (`POST /api/v1/memories`) -> requests signed upload URL (`POST /api/v1/memories/upload-intent`) -> uploads bytes directly via `PUT` to Supabase Storage -> confirms & validates (`POST .../confirm`, 3-layer `verify_media_bytes` + WebP thumbnail) -> optionally runs AI Memory Curator (`POST .../organise`) -> reviews & edits metadata (`PATCH .../memories/{id}`) -> owner-only approval (`POST .../approve` via `rpc_set_memory_approval`) -> becomes visible in `/api/v1/sessions/{id}/memories`.
- **Gaps**:
  - `MemoryLibraryPage.tsx:109-112` requires `selectedFiles.length > 0`, blocking creation of story-only memories from the modal even though written stories are supported in the backend and filter dropdown (`'story'`).
  - Selecting a collection pill (`selectedCollectionId`, `line 291`) does **not** filter the memories grid; no edit/delete collection UI exists.
  - `MemoryReviewPage.tsx` only displays `mem.media[0]` (`line 65`), cannot add more media once `mem.media.length > 0`, and cannot edit `story_text` or `event_date`.

### 4.4 AI Memory Intelligence
- **Supported**:
  - Image understanding & scene description (`MemoryCuratorAgent`, `memory_curator.py:12-63`, Gemini `gemini-2.5-flash`).
  - Automatic metadata suggestions (`title`, `caption`, `category`, `possible_event_date`, `uncertainty_note`).
  - Memory-grounded conversation (`ConversationCompanionAgent`, `conversation_companion.py:19-98`).
  - Deterministic activity insights + AI next-activity recommendations (`CaregiverInsightsAgent`, `caregiver_insights.py`).
- **Not Implemented (Missing)**:
  - Semantic search, vector embeddings (`pgvector`), entity extraction, interactive family relationship extraction, memory summarization, and AI-generated follow-up questions in caregiver UI.

### 4.5 Memory Video Generation (`MemoryVideosPage.tsx:1-282`, `videos.py:1-545`, `video_worker.py:1-450`, `ffmpeg_composer.py:1-742`)
- **Two Distinct Pipelines**:
  1. **FFmpeg Photo-Based Memory Films (`ffmpeg_slideshow`)**: Renders 1280×720 (`16:9`) or 720×1280 (`9:16`) H.264 MP4s from up to 5 approved photos with 0.5s `xfade` transitions, libass Telugu/English captions (`NotoSansTelugu`), optional caregiver narration (`adelay`/`amix`), and sidechain-ducked background music (or FFmpeg-synthesized ambient WAV).
  2. **AI Image-to-Video Recreations (`magichour` / `replicate`)**: Calls `VideoDirectorAgent` (`video_director.py`) for subtle motion prompts (<25 words), submits clips to Magic Hour (`ltx-2.5`, 480p) or Replicate (`wan-2.2-i2v-fast`), polls up to 60 times, then composes via `compose_memory_video` with burned-in `"AI-generated recreation — not authentic historical video"` `drawtext` overlay.
- **Approval & Playback**: Caregiver previews in `<video controls>`, owner approves (`POST /api/v1/videos/{id}/approve`, which re-verifies `are_source_memories_approved`), and patient views via 900s signed URL.
- **Gaps**: No delete/cancel video job, no collection-based video UI, hardcoded 3-track fallback in `MemoryVideosPage.tsx:63-67`, silent 5-photo cap replacement (`prev.slice(0, 4)` at `line 165`), and `videos.py:178` queries wrong table `memory_collection_items`.

### 4.6 AI Voice Companion Management
- **Caregiver Controls**: Only `preferred_language` (`en`, `te`, `mixed`) and `speech_speed` (`slow`, `normal`, `gentle`) in `PatientProfilePage.tsx`.
- **Missing Caregiver Controls**: No UI for `speech_cloud_consent` toggle (`006_telugu_voice_companion.sql:9`), no caregiver management UI for `memory_companion_answers` (tap questions/aliases/recordings), no voice selection UI, and no conversation transcript viewer in the caregiver portal.

### 4.7 Family Management
- **Backend & DB**: `007_memora_patient_panel.sql` + `backend/app/api/v1/family.py` implement `family_members` CRUD (`/api/v1/patients/{id}/family`) and patient session view (`/api/v1/sessions/{id}/family`).
- **Caregiver UI**: **Missing** — no caregiver page or modal exists yet to add, edit, upload photos/voice for, or toggle visibility of family members.

### 4.8 Guided Memory Sessions (`SessionsPage.tsx:1-190`, `sessions.py:1-393`)
- **Implemented**: Create session (`POST /api/v1/sessions`) returning one-time `patient_access_token` (`access_token_hash` stored as SHA-256), view session history, log caregiver observations.
- **Gaps**: No collection picker in UI, no button to end/pause/delete existing sessions, no activity sequencing builder.

### 4.9 Safety and Emergency Assistance
- **Patient Side**: `ComfortMode` ("Take a Break"), `StopSession` ("Stop & Exit" stopping mic, audio, video, and `speechSynthesis`), and `CaregiverHelp` ("I Need Help" calling `POST /api/v1/sessions/{id}/help` and displaying configured caregiver phone).
- **Caregiver Side**: **Missing** — no caregiver inbox/UI to view or acknowledge `caregiver_assistance_requests` rows, and no real-time push/SMS/email escalation.

### 4.10 Caregiver Settings
- **Implemented**: Only patient-level settings in `PatientProfilePage.tsx` and sign-out in `CaregiverLayout.tsx`.
- **Missing**: Caregiver account profile editing, password change, notification preferences, consent management UI (`speech_cloud_consent`), data export, and account deletion.

---

## 5. Complete Patient Panel Audit

The patient panel (`/patient` and `/experience/:sessionId/*`) **has been redesigned** into **Memora AI** (`Every Memory Matters.`) using the **Warm Minimalism** palette (`#FAF8F2` / `#315D49`), `Noto Sans` & `Noto Sans Telugu` fonts, `>=64px` touch targets, and centralized `en`/`te`/`mixed` i18n (`patientTranslations.ts`):
- **Implemented**: `PatientLayout` (`PatientHeader` + `PatientSafetyBar` + `ComfortMode` + `CaregiverHelp`), `PatientExperiencePage` (Mode A Independent / Mode B Simplified / Mode C Assisted + `PatientGreeting` with hideable date), `MemoryViewerPage` (media-first + narration + `MemoryVideoPlayer` with AI disclosure), `FamilyAlbumPage`, `GuidedMemoryJourneyPage`, and `VoiceCompanionPage` (8-state `VoiceOrb` + Web Audio meter + suggestions + text fallback).
- **Gaps / Caregiver Dependencies**:
  1. Caregiver UI cannot yet populate `family_members` for `FamilyAlbumPage`.
  2. `speech_cloud_consent` has no caregiver toggle, though `/api/v1/conversation/turn` does not check it (only `/companion/voice` does).
  3. Backend `006_telugu_voice_companion.sql` tap-questions (`/companion`, `/companion/tap`, `/companion/voice`) are not wired into `VoiceCompanionPage.tsx`.

---

## 6. Complete Feature Matrix

See full CSV in [MEMORA_FEATURE_MATRIX.csv](file:///c:/Users/TADEPALLI%20JACOBRAJU/OneDrive/Desktop/hackoverflow/memorybridge/MEMORA_FEATURE_MATRIX.csv) (26 tracked features: 13 Fully implemented and verified, 9 Implemented but not live-tested, 4 Partially implemented, plus 6 Missing roadmap items).

---

## 7. Backend API Documentation

All endpoints are mounted under `/api/v1` (`backend/app/api/v1/router.py:11-19`) except `/health` (`backend/app/main.py:23`).

| Group | Method & URL | Auth | DB Tables / External Services | Source |
|---|---|---|---|---|
| **Health** | `GET /health` | None | None | `main.py:23-25` |
| **Auth** | `GET /api/v1/me` | Caregiver JWT | `caregiver_profiles` | `auth.py:11-16` |
| **Patients** | `POST /api/v1/patients`, `GET /api/v1/patients`, `GET /api/v1/patients/{id}`, `PATCH /api/v1/patients/{id}` | Caregiver JWT + `require_patient_access` | `patients`, `caregiver_patient_access` | `patients.py:23-56` |
| **Access** | `POST /api/v1/patients/{id}/access`, `PATCH /api/v1/patients/{id}/access/{access_id}` | Caregiver Owner JWT | `caregiver_patient_access` (Unused in frontend) | `patients.py:59-81` |
| **Memories** | `POST /api/v1/memories`, `GET/PATCH/DELETE /api/v1/patients/{id}/memories[/{mid}]` | Caregiver JWT (Owner for DELETE) | `memories`, `memory_media`, Storage | `memories.py:43-173` |
| **Approvals** | `POST /api/v1/patients/{id}/memories/{mid}/{approve\|reject\|unpublish}` | Caregiver Owner JWT | `rpc_set_memory_approval`, `approval_audit_logs` | `memories.py:101-155` |
| **Media** | `POST /api/v1/memories/upload-intent`, `POST .../media/{id}/confirm`, `GET/PATCH/DELETE .../media/{id}`, `POST .../thumbnail/retry` | Caregiver JWT (Owner for DELETE) | `memory_media`, `memory-originals`, `memory-thumbnails`, Pillow/`ffprobe` | `memories.py:181-296` |
| **AI Curator** | `POST .../memories/{mid}/organise`, `GET .../suggestions`, `POST .../suggestions/{sid}/{approve\|reject}`, `POST .../suggestions/bulk-review` | Caregiver JWT | `memory_ai_suggestions`, `rpc_review_suggestions`, Gemini/Groq | `memories.py:304-584` |
| **Collections** | `POST/GET /patients/{id}/collections`, `PATCH/DELETE .../collections/{cid}`, `POST/DELETE .../items` | Caregiver JWT (Owner for DELETE) | `memory_collections`, `collection_items` | `memories.py:405-510` |
| **Videos** | `GET /music-tracks`, `POST /videos`, `GET /patients/{id}/videos`, `GET /videos/{jid}`, `POST /videos/{jid}/{approve\|reject\|retry}` | Caregiver JWT (Owner for approve/reject) | `video_jobs`, `permitted_music_tracks`, `generated-video`, MagicHour/Replicate/FFmpeg | `videos.py:79-545` |
| **Sessions** | `POST /sessions`, `GET /patients/{id}/sessions`, `GET/PATCH /sessions/{sid}`, `POST /sessions/{sid}/activities`, `GET /sessions/{sid}/memories`, `GET /sessions/{sid}/videos/{jid}/playback` | Caregiver JWT OR Patient Session Token | `reminiscence_sessions`, `session_activities`, `memories`, `video_jobs`, Storage | `sessions.py:91-357` |
| **Observations** | `GET/POST /api/v1/patients/{id}/observations` | Caregiver JWT | `caregiver_observations` | `sessions.py:360-393` |
| **Conversation** | `POST /conversation/turn`, `GET /sessions/{sid}/turns`, `POST /conversation/tts` | Caregiver JWT OR Patient Session Token | `conversation_turns`, `memories`, Gemini/Groq, SpeechProvider | `conversation.py:521-707` |
| **Telugu Companion** | `GET /sessions/{sid}/memories/{mid}/companion`, `POST .../tap`, `POST .../voice` | Caregiver JWT OR Patient Session Token | `memory_companion_answers`, `companion_audio_cache`, `voice-recordings` (Unused in frontend) | `conversation.py:294-518` |
| **Family & Help** | `GET/POST/PATCH/DELETE /patients/{id}/family`, `GET /sessions/{sid}/family`, `POST /sessions/{sid}/help` | Caregiver JWT (CRUD) / Session Token (session) | `family_members`, `caregiver_assistance_requests` (Caregiver CRUD unused in frontend) | `family.py:55-270` |
| **Insights** | `GET /insights/{id}`, `GET/POST /recommendations/{id}[/generate]`, `POST /recommendations/{rid}/feedback`, `GET /notifications`, `POST /notifications/{nid}/read` | Caregiver JWT | `reminiscence_sessions`, `session_activities`, `recommendations`, `notifications`, Gemini/Groq | `insights.py:23-190` |

---

## 8. Database and Storage Audit

### 8.1 Database Schema (16 Tables across Migrations `001`–`007`)
1. `caregiver_profiles` (`001`) — Caregiver profile linked to `auth.users`.
2. `patients` (`001`, `006`) — `display_name`, `preferred_language`, `accessibility_preferences` (jsonb), `speech_cloud_consent`.
3. `caregiver_patient_access` (`001`) — `owner` / `family` role mapping with `active` / `revoked` status.
4. `memories` (`002`, `006`) — `approval_status` (`pending_review`/`approved`/`rejected`), `location_text`, `group_caption`.
5. `memory_media` (`002`) — `storage_bucket`, `storage_path`, `thumbnail_path`, `upload_status`.
6. `memory_ai_suggestions` (`002`) — Versioned AI metadata suggestions (`pending`/`approved`/`rejected`).
7. `approval_audit_logs` (`002`) — Append-only immutable audit log (UPDATE/DELETE/TRUNCATE revoked even from `service_role`).
8. `memory_collections` (`002`) — Named memory collections.
9. `collection_items` (`002`) — Join table between `memory_collections` and `memories`. *(Bug: `videos.py:178` & `conversation.py:67` query `memory_collection_items` instead of `collection_items`!)*
10. `reminiscence_sessions` (`004`) — Patient sessions with SHA-256 `access_token_hash`.
11. `session_activities` (`004`) — Activity events (`view_memory`, `play_audio`, `voice_turn`, `watch_video`, `pause`, `resume`).
12. `conversation_turns` (`004`) — Patient & companion turns with `referenced_memory_ids`.
13. `caregiver_observations` (`004`) — Caregiver session notes.
14. `video_jobs` (`004`, `005`) — Video generation jobs, versions (`film_version_id`), worker claims (`claim_token`).
15. `recommendations` (`004`) — AI/deterministic activity recommendations.
16. `notifications` (`004`) — Caregiver in-app notifications.
17. `permitted_music_tracks` (`005`) — Seeded with `gentle_morning`, `warm_evening`, `soft_flute`.
18. `memory_companion_answers` (`006`) — Caregiver-approved answers & question aliases.
19. `companion_audio_cache` (`006`) — Revision-keyed TTS audio cache.
20. `family_members` (`007`) — Caregiver-managed family recognition profiles.
21. `caregiver_assistance_requests` (`007`) — Patient "I Need Help" requests.

*(Exact table count: **21 tables** across migrations `001`–`007` — note: updated from initial estimate of 16 after inspecting all 7 migration files.)*

```mermaid
erDiagram
  auth_users ||--o| caregiver_profiles : has
  auth_users ||--o{ caregiver_patient_access : has
  patients ||--o{ caregiver_patient_access : grants
  patients ||--o{ memories : owns
  memories ||--o{ memory_media : contains
  memories ||--o{ memory_ai_suggestions : receives
  memories ||--o{ memory_companion_answers : has
  patients ||--o{ memory_collections : owns
  memory_collections ||--o{ collection_items : groups
  memories ||--o{ collection_items : belongs_to
  patients ||--o{ reminiscence_sessions : has
  reminiscence_sessions ||--o{ session_activities : logs
  reminiscence_sessions ||--o{ conversation_turns : records
  patients ||--o{ caregiver_observations : has
  patients ||--o{ video_jobs : generates
  patients ||--o{ recommendations : receives
  patients ||--o{ notifications : triggers
  patients ||--o{ family_members : includes
  patients ||--o{ caregiver_assistance_requests : logs
```

### 8.2 Storage Buckets (4 Private Buckets)
All 4 buckets are `public = false` with 50 MB limit (2 MB for thumbnails) and short-lived 900s signed URLs:
- `memory-originals` (`002`): Photos, videos, audio; `memory_storage_select_authorised` RLS.
- `memory-thumbnails` (`002`): 400px WebP thumbnails.
- `voice-recordings` (`004`): Cached TTS & voice recordings.
- `generated-video` (`004`): Rendered MP4 memory films.
- **Orphaned media risk**: Failed/abandoned uploads leave `pending` rows in `memory_media` (`idx_memory_media_pending_cleanup` exists, but no scheduled cleanup worker runs).

---

## 9. AI Architecture

- **Primary LLM**: Google Gemini `gemini-2.5-flash` (`backend/app/providers/gemini.py:59`).
- **Text-only Fallback**: Groq `qwen/qwen3.8-27b` (`gemini.py:63-68`) activated automatically on 503/429/60s cooldown **only when `image_bytes is None`**.
- **Grounding & Safety Evaluation**:
  - *Can it invent personal memories?* Mitigated by `conversation_companion.py:47-60` (hard guardrail when `approved_memories` is empty) and `SYSTEM_PROMPT` rules (`lines 19-35`), though LLM output is probabilistic when memories are present.
  - *Can it retrieve unapproved or another patient's memories?* **No** — backend queries enforce `.eq("patient_id", patient_id).eq("approval_status", "approved")` (`conversation.py:560-563`).
  - *Can it continue speaking after session termination?* Mitigated on frontend (`PatientContext.stopAndExit` + `requestSeqRef` cancellation), though in-flight backend HTTP requests are not aborted via `AbortController`.

---

## 10. Multilingual System Audit

| Language | Interface | Speech Recognition | AI Conversation | Voice Output (TTS) | Memory Narration | Video Narration | Verified Status |
|---|---|---|---|---|---|---|---|
| **English (`en`)** | Full (`patientTranslations.ts`, `translations.ts`) | Azure `en-IN` / Groq Whisper `en` / Gemini | Gemini / Groq (`en` mode) | Azure `en-IN-NeerjaNeural` / Gemini `Aoede` / Web Speech | Audio asset -> `/conversation/tts` -> Web Speech | FFmpeg + `adelay`/`amix` | Interface & tests verified; live cloud speech not tested |
| **Telugu (`te`)** | Full Patient Panel (`patientTranslations.ts`); Partial Caregiver (`translations.ts`) | Azure `te-IN` / Groq Whisper `te` / Gemini | Gemini / Groq (`te` mode) | Azure `te-IN-ShrutiNeural` / Gemini `Aoede` | Audio asset -> `/conversation/tts` -> Web Speech | FFmpeg libass (`NotoSansTelugu`) + audio | Interface & FFmpeg Telugu fonts verified; live cloud speech not tested |
| **Tenglish (`mixed`)** | Full Patient Panel (`patientTranslations.ts`); Missing Caregiver UI | Groq auto-detect / Gemini `mixed` prompt | Gemini / Groq (`mixed` mode) | Falls back to `te-IN` Azure voice or Gemini | Same as `te` | Same as `te` | Interface verified; TTS pronunciation relies on `te-IN` fallback |

---

## 11. UI/UX Design Audit

- **Caregiver Panel**: Uses `tokens.css` (`#4e3fa3` accent, lavender/cyan/mint/peach gradients, `Plus Jakarta Sans` + `Inter`).
  - **Issues**: Fixed `260px` sidebar breaks mobile; `MemoryLibraryPage.tsx:453` uses undefined `--color-danger-text`; `SessionsPage.tsx:111` uses undefined `--color-mint-green`; `Modal.tsx` lacks `maxHeight`/`overflowY: auto`; inconsistent error handling across pages.
- **Target Theme Alignment**: Patient Panel uses **Warm Minimalism** (`#FAF8F2` / `#315D49`), while the proposed **Golden Memories** theme (`#FFF9EF` bg, `#855221` primary, `#F3E5CC` secondary, `#EAD2A8` accent, `#382C20` text) is not yet applied anywhere (as instructed, not applied during this audit).

---

## 12. Desktop & Mobile Screenshot Inventory

Captured via headless Chromium (Playwright) against `vite preview` on accessible public & patient shell routes:

| Route | Desktop (`1440×900`) | Tablet (`768×1024`) | Mobile (`390×844`) | Overflow |
|---|---|---|---|---|
| `/` (Landing) | `audit/screenshots/landing-desktop.png` | `audit/screenshots/landing-tablet.png` | `audit/screenshots/landing-mobile.png` | `False` |
| `/login` | `audit/screenshots/login-desktop.png` | `audit/screenshots/login-tablet.png` | `audit/screenshots/login-mobile.png` | `False` |
| `/register` | `audit/screenshots/register-desktop.png` | `audit/screenshots/register-tablet.png` | `audit/screenshots/register-mobile.png` | `False` |
| `/patient` | `audit/screenshots/patient-space-desktop.png` | `audit/screenshots/patient-space-tablet.png` | `audit/screenshots/patient-space-mobile.png` | `False` |

**Blocker for Caregiver & Session Screenshots**: `/caregiver/*` routes redirect to `/login` without a live Supabase Auth session, and `/experience/:sessionId/*` routes require a live FastAPI + Supabase session token.

---

## 13. User Journey & Architecture Diagrams

### System & Deployment Architecture
```mermaid
flowchart LR
  User["Caregiver / Patient Browser"] -->|HTTPS SPA| Vercel["Vercel (React + Vite)"]
  Vercel -->|REST + JWT / Session Token| RenderAPI["Render Web (FastAPI)"]
  RenderAPI -->|SQL + Auth + Storage| Supabase["Supabase (Postgres + Auth + 4 Private Buckets)"]
  RenderAPI -->|Multimodal / Text LLM| Gemini["Google Gemini 2.5 Flash"]
  RenderAPI -->|Text Fallback| Groq["Groq (Qwen / Whisper)"]
  RenderAPI -->|STT / TTS| Azure["Azure AI Speech"]
  RenderWorker["Render Worker (video_worker.py)"] -->|Poll & Claim RPC| Supabase
  RenderWorker -->|I2V Clips| I2V["Magic Hour / Replicate"]
  RenderWorker -->|Render MP4| FFmpeg["FFmpeg + libass"]
```

### Memory Creation & Approval Flow
```mermaid
flowchart TD
  C1["Caregiver: Add Memory"] -->|POST /memories| DB1["memories (pending_review)"]
  C1 -->|POST /upload-intent| S1["Signed PUT URL"]
  S1 -->|Direct PUT| Bucket["memory-originals (private)"]
  C1 -->|POST /confirm| Val["3-Layer Verify + WebP Thumb"]
  C1 -->|Optional: POST /organise| AI["Gemini Curator -> memory_ai_suggestions"]
  Owner["Caregiver Owner: Approve"] -->|POST /approve -> rpc_set_memory_approval| DB2["memories (approved) + approval_audit_logs"]
  DB2 -->|GET /sessions/id/memories| Patient["Patient Memory Album"]
```

### AI Conversation Pipeline
```mermaid
flowchart LR
  Mic["Patient Mic / Text"] -->|POST /conversation/turn| Auth["authorize_session_access"]
  Auth -->|Audio| STT["Azure / Groq Whisper / Gemini STT"]
  Auth -->|Text| Prompt["Fetch <=8 Approved Memories + 12 Turns"]
  STT --> Prompt
  Prompt --> LLM["Gemini 2.5 Flash (or Groq fallback)"]
  LLM --> Log["Save conversation_turns + session_activities"]
  Log --> TTS["Azure / Gemini TTS"]
  TTS --> Play["Patient Audio Playback + Transcript"]
```

---

## 14. Mobile Responsiveness Audit

- **Tested via Playwright** across `320, 360, 390, 430, 768, 1024, 1440, 1920` px on `/`, `/login`, `/register`, `/patient`: **0 horizontal overflow detected**.
- **Code-Audited Caregiver Panel Issues**:
  1. `CaregiverLayout.tsx:56-68`: Fixed `width: '260px'` sidebar has no mobile drawer/collapse — unusable at `320px`–`480px`.
  2. `DashboardPage.tsx:130, 198`, `MemoryReviewPage.tsx:140`, `SessionsPage.tsx:122`, `InsightsPage.tsx:82`: CSS Grid `minmax(320px, 1fr)` and `minmax(300px, 1fr)` exceed `320px`–`360px` viewports when combined with page/card padding.
  3. `Modal.tsx:25-70`: Lacks `maxHeight: '90vh'` and `overflowY: 'auto'`, clipping `MemoryLibraryPage` and `PatientProfilePage` modals on mobile.

---

## 15. Security, Privacy and Safety Audit

- **High**:
  1. **Cross-endpoint table mismatch (`videos.py:178`, `conversation.py:67`)**: Queries `memory_collection_items` instead of `collection_items`, breaking collection-scoped video generation and collection-scoped companion checks.
  2. **Caregiver Help lacks delivery/inbox**: `caregiver_assistance_requests` (`007`) logs to DB, but caregivers have no UI or notification alert to see open requests.
- **Medium**:
  3. **`/conversation/turn` does not enforce `speech_cloud_consent`** (`conversation.py:521-554`), unlike `/companion/voice` (`conversation.py:425`).
  4. **In-flight AI requests not aborted** via `AbortController` on patient Stop & Exit (response is ignored on client, but backend still executes).
  5. **Orphaned pending media**: No scheduled cleanup job for abandoned `upload_status='pending'` objects.
  6. **Mock/fallback music tracks** silently returned if `permitted_music_tracks` query fails (`videos.py:88-92`).
- **Low**:
  7. `VITE_DEV_AUTO_LOGIN_*` in `AuthProvider.tsx:53-61` (guarded by `import.meta.env.DEV`, safe in prod).
  8. `SUPABASE_ALLOW_HS256_FALLBACK` flag exists in `config.py:14` (default `False`).
  9. `PatientLayout` / `CaregiverLayout` brand mismatch (`MemoryBridge` vs `Memora AI` in backend `APP_NAME` & `render.yaml`).

---

## 16. Deployment and Infrastructure Audit

- **Frontend (Vercel)**: `frontend/vercel.json` rewrites all routes to `/index.html`. Build: `tsc -b && vite build`. Env vars: `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- **Backend (Render Web + Worker)**: `render.yaml` defines `memorybridge-api` (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health check `/health`) and `memorybridge-video-worker` (`python -m app.workers.video_worker`).
- **Env Vars (names only)**: `APP_NAME`, `APP_ENV`, `CORS_ORIGINS`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `GEMINI_STT_API_KEY`, `GEMINI_STT_MODEL`, `GEMINI_TTS_MODEL`, `MAGIC_HOUR_API_KEY`, `REPLICATE_API_TOKEN`.
- **Render Free-Tier Risks**: Cold starts on `memorybridge-api`; FFmpeg rendering in `BackgroundTasks` or single worker shares CPU/RAM; no Redis/Celery queue (uses Postgres polling every 5s).

---

## 17. Existing Bugs and Technical Debt

| # | Severity | Issue | File & Line | Complexity |
|---|---|---|---|---|
| 1 | **High** | `videos.py` & `conversation.py` query `memory_collection_items` instead of `collection_items` | `backend/app/api/v1/videos.py:178`, `conversation.py:67` | Low |
| 2 | **High** | `CaregiverLayout` fixed `260px` sidebar breaks mobile `<640px` | `frontend/src/components/layout/CaregiverLayout.tsx:59` | Medium |
| 3 | **Medium** | `Modal` lacks `maxHeight` / `overflowY: auto`, clipping tall forms on mobile | `frontend/src/components/ui/Modal.tsx:25-70` | Low |
| 4 | **Medium** | `MemoryLibraryPage` collection pills don't filter memories grid | `frontend/src/features/caregiver/memory-library/MemoryLibraryPage.tsx:291` | Low |
| 5 | **Medium** | `MemoryLibraryPage` modal blocks story-only memories (`selectedFiles.length === 0`) | `frontend/src/features/caregiver/memory-library/MemoryLibraryPage.tsx:109` | Low |
| 6 | **Medium** | `MemoryReviewPage` only displays `mem.media[0]` and cannot edit `story_text` | `frontend/src/features/caregiver/memory-review/MemoryReviewPage.tsx:65` | Medium |
| 7 | **Medium** | `MemoryVideosPage` photo cap silently overwrites 5th photo (`slice(0, 4)`) | `frontend/src/features/caregiver/memory-videos/MemoryVideosPage.tsx:165` | Low |
| 8 | **Medium** | `router.test.tsx` fails 1 test due to jsdom/undici `AbortSignal` mismatch | `frontend/src/app/__tests__/router.test.tsx:58-64` | Low |
| 9 | **Low** | Undefined CSS vars `--color-danger-text` and `--color-mint-green` | `MemoryLibraryPage.tsx:453`, `SessionsPage.tsx:111` | Low |
| 10 | **Low** | `memories.py:560` hardcodes `provider="gemini"` even on Groq fallback | `backend/app/api/v1/memories.py:560` | Low |
| 11 | **Low** | `DashboardPage` notification `link_path` is not clickable | `frontend/src/features/caregiver/dashboard/DashboardPage.tsx:169` | Low |
| 12 | **Low** | Unhandled mutation/query errors in `MemoryVideosPage`, `SessionsPage`, `InsightsPage` | Various caregiver pages | Low |

---

## 18. Opportunities for New Caregiver Features (Roadmap)

| Proposed Feature | Current Status | Priority | Complexity | Key Notes |
|---|---|---|---|---|
| **Caregiver Family Album Manager** | Backend & DB Ready (`family.py`, `007`) | **Essential** | Low | Build Caregiver UI for `family_members` CRUD + photo/voice upload |
| **Caregiver Assistance Request Inbox** | Backend POST & DB Ready (`007`) | **Essential** | Low | Add `GET/PATCH /patients/{id}/help-requests` + Dashboard/Layout alert |
| **Responsive Caregiver Shell & Golden Memories / Unified Theme** | Missing | **Essential** | Medium | Collapsible mobile drawer, responsive grids, scrollable modals |
| **Patient Personalization & Live Preview** | Preferences DB/Form Ready | **Essential** | Medium | Add live desktop/tablet/mobile patient preview in Caregiver Portal |
| **Caregiver Access Sharing UI** | Backend Ready (`patients.py:59-81`) | **High-value** | Low | UI to invite/revoke secondary `family` caregivers |
| **Memory Approval Center & Story/Audio Editor** | Partial (`MemoryReviewPage`) | **High-value** | Medium | Multi-media gallery, `story_text` editing, `memory_companion_answers` UI |
| **Guided Memory Session Builder** | Partial (`SessionsPage`) | **High-value** | Medium | Collection/memory sequencing & session termination controls |
| **AI Story Builder & Storyboard Editor** | Partial (`VideoDirectorAgent`) | **High-value** | Medium | Preview/edit motion prompts, narration & music before rendering |
| **Life Timeline & Memory Collections Manager** | Partial (`memory_collections`) | **Optional** | Medium | Fix `collection_items` query, add chronological timeline view |
| **Interactive Family Tree** | Missing | **Optional** | High | Visual graph built on `family_members` |
| **Semantic Memory Search (`pgvector`)** | Missing | **Future roadmap** | High | Requires embedding pipeline & `pgvector` extension |

---

## 19. Verification & Known Blockers

- **Backend `pytest`**: `48 passed, 1 skipped` (`test_rls_direct.py` skipped without live DB URL).
- **Frontend `npm run build`**: Passed (`tsc -b && vite build`).
- **Frontend `vitest`**: Patient panel suite `4 passed (4)`; `router.test.tsx` has 1 pre-existing jsdom `AbortSignal` failure.
- **Live Screenshots**: 12 screenshots captured in `audit/screenshots/`; authenticated caregiver and active patient session pages were not live-screenshotted because no live Supabase session credentials were used in this audit.
