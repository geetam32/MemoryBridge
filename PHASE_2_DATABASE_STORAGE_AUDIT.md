# MemoryBridge — Phase 2: Database & Storage Architecture Audit

**Document Date:** 26 November 2026  
**Auditor:** Senior Software Architect, Database Specialist & Full-Stack Auditor  
**Project:** MemoryBridge (Temporary Working Name)  
**Project Path:** `F:\Projects\MemoryBridge-main`  
**Phase Context:** Phase 1 (Security & Auth Hardening) Complete; Preparing Phase 2 (Database & Storage Foundation)

---

## 1. Executive Summary

A comprehensive, **read-only architectural audit** was conducted across the database migrations, Supabase client configurations, storage setups, FastAPI data-access layers, and frontend data-fetching hooks in the `MemoryBridge` repository.

### Key Audit Conclusions

1. **Phase 1 Database Foundation is Genuinely Implemented & Verified:**
   - The PostgreSQL schema defined in `supabase/migrations/001_auth_and_patients.sql` implements tables (`caregiver_profiles`, `patients`, `caregiver_patient_access`), lifecycle triggers, updated-at triggers, security-definer helper functions, and Row-Level Security (RLS) policies.
   - The FastAPI backend implements a clean Repository-Service pattern (`PatientRepository`, `PatientService`), strict Pydantic schemas, and JWT verification.
   - The frontend `PatientProfilePage` is fully integrated through `@tanstack/react-query` to `/api/v1/patients`, reading and writing real records in Supabase.

2. **Storage and Media Subsystems Are Currently 0% Implemented (Pure Mock):**
   - **Zero Supabase Storage buckets** exist in the repository migrations or local configuration.
   - Neither the backend nor the frontend contains a single call to `supabase.storage`.
   - The Memory Library UI displays static mock images from Unsplash (`SAMPLE_MEMORIES` in `sampleData.ts`).
   - The "Upload memory" modal only simulates a submission by showing a local React state banner; no binary upload, file validation, thumbnail generation, or storage path creation occurs.

3. **Core Memory, Session, Video, and Insight Subsystems Lack Database Tables:**
   - Tables for `memories`, `memory_ai_suggestions`, `memory_collections`, `collection_items`, `reminiscence_sessions`, `session_activities`, `caregiver_observations`, `video_jobs`, and `recommendations` **do not exist** in database migrations.
   - In the backend, `memories.py`, `sessions.py`, `conversation.py`, `videos.py`, and `insights.py` are single-line placeholder files not mounted in `app/api/v1/router.py`.

4. **Clear Architectural Separation of Privileges:**
   - The frontend communicates directly with Supabase **only for authentication** (`supabase.auth.*`) using public publishable keys (`VITE_SUPABASE_ANON_KEY`).
   - All database reads and writes flow through the FastAPI backend gateway, which validates authorization per patient before querying Supabase with `SUPABASE_SERVICE_ROLE_KEY`.

---

## 2. Current Supabase Architecture

```mermaid
flowchart TD
    subgraph Browser ["Frontend (React + Vite)"]
        ClientAuth["Supabase Client (Anon Key)"]
        ReactApp["UI Pages & React Query"]
    end

    subgraph BackendGateway ["Backend API (FastAPI)"]
        Deps["Auth & Access Dependencies (deps.py)"]
        Service["PatientService (patient_service.py)"]
        Repo["PatientRepository (patient_repository.py)"]
    end

    subgraph SupabasePlatform ["Supabase Managed Platform"]
        AuthSvc["GoTrue Auth Service (auth.users)"]
        PostgresDB[("PostgreSQL Database (RLS Enforced)")]
        StorageSvc[("Supabase Storage (0 Buckets Defined)")]
    end

    ClientAuth -->|1. Sign in / Sign up / Token| AuthSvc
    ReactApp -->|2. HTTP + Bearer Token| Deps
    Deps -->|3. Verify Token via JWKS| AuthSvc
    Deps --> Service
    Service --> Repo
    Repo -->|4. Service Role Key (Admin Bypass)| PostgresDB
    ClientAuth -.->|Direct table access NOT used| PostgresDB
    ClientAuth -.->|Storage calls NOT implemented| StorageSvc
```

### 1. Frontend Supabase Connection
- **File:** [frontend/src/lib/supabase/client.ts](file:///f:/Projects/MemoryBridge-main/frontend/src/lib/supabase/client.ts)
- **Library:** `@supabase/supabase-js` v2.46.1.
- **Initialization:**
  ```ts
  export const supabase = createClient(
    APP_CONFIG.SUPABASE_URL || 'https://placeholder.supabase.co',
    APP_CONFIG.SUPABASE_ANON_KEY || 'public-anon-placeholder',
  );
  ```
- **Configuration Source:** Loaded from Vite environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) via `frontend/src/app/config.ts`.
- **Scope of Use:** Exclusively used for authentication events:
  - `supabase.auth.signInWithPassword()`
  - `supabase.auth.signUp()`
  - `supabase.auth.signOut()`
  - `supabase.auth.getSession()`
  - `supabase.auth.onAuthStateChange()`
- **Confirmed Fact:** The frontend makes **zero** direct PostgreSQL queries (`supabase.from(...)` does not appear anywhere in `frontend/src`).

### 2. Backend Supabase Connection
- **File:** [backend/app/repositories/patient_repository.py](file:///f:/Projects/MemoryBridge-main/backend/app/repositories/patient_repository.py#L8-L13)
- **Library:** `supabase` Python SDK v2.10.0.
- **Initialization:**
  ```python
  @lru_cache(maxsize=1)
  def get_supabase_admin() -> Client:
      if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_ROLE_KEY:
          raise AppError(500, "INTERNAL_ERROR", "Supabase backend credentials are not configured.")
      return create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
  ```
- **Configuration Source:** Loaded via Pydantic `BaseSettings` from `backend/.env` in `backend/app/core/config.py`.
- **Security Implications:** Because the backend client uses `SUPABASE_SERVICE_ROLE_KEY`, queries execute with superuser privileges that bypass PostgreSQL RLS at the database driver level. The backend therefore enforces programmatic access control in FastAPI dependencies (`require_patient_access`, `require_patient_owner`).

### 3. Authentication Method
- **Protocol:** JWT Bearer Token issued by Supabase Auth (GoTrue).
- **Client Handling:** Stored in browser `localStorage` by `@supabase/supabase-js` and attached via `apiRequest` in `frontend/src/lib/api/client.ts`.
- **Backend Verification:** In [backend/app/core/security.py](file:///f:/Projects/MemoryBridge-main/backend/app/core/security.py), the token is verified cryptographically using PyJWKClient fetching public keys from the Supabase JWKS endpoint (`{SUPABASE_URL}/auth/v1/.well-known/jwks.json`) with `RS256`/`ES256`. An optional `HS256` symmetric fallback with `SUPABASE_JWT_SECRET` is gated behind `SUPABASE_ALLOW_HS256_FALLBACK=true`. Claims validated: `exp`, `sub`, `aud == "authenticated"`, and `iss == "{SUPABASE_URL}/auth/v1"`.

### 4. Supabase Capabilities in Use
- **Active:** Supabase Auth, PostgreSQL tables (`caregiver_profiles`, `patients`, `caregiver_patient_access`), PostgreSQL triggers and functions, Row Level Security.
- **Inactive / Unused:** Supabase Storage, Supabase Realtime, Supabase Edge Functions, Supabase Vector (`pgvector`).

---

## 3. Existing Database Schema

All confirmed database definitions are located in `supabase/migrations/`.

### Migration Inventory
1. `supabase/migrations/0001_placeholder.sql` — Obsolete 1-line comment stub.
2. `supabase/migrations/001_auth_and_patients.sql` — Complete Phase 1 PostgreSQL schema (226 lines).

---

### Table 1: `public.caregiver_profiles`
*Purpose:* Stores application profile data for authenticated caregivers, automatically synchronized with `auth.users`.

| Column | Data Type | Nullable? | Default | Constraints & References |
|---|---|---|---|---|
| `id` | `uuid` | No | None | `PRIMARY KEY`, `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `display_name` | `text` | No | `''` | None |
| `created_at` | `timestamptz` | No | `now()` | None |
| `updated_at` | `timestamptz` | No | `now()` | None |

- **Indexes:** Primary key index on `id`.
- **Triggers:**
  - `set_caregiver_profiles_updated_at`: `BEFORE UPDATE ON public.caregiver_profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()`
  - `on_auth_user_created` (on `auth.users`): `AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user()` (inserts initial profile using `raw_user_meta_data ->> 'display_name'`).

---

### Table 2: `public.patients`
*Purpose:* Stores individual patient profiles living with memory difficulties, including language and accessibility preferences.

| Column | Data Type | Nullable? | Default | Constraints & References |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `display_name` | `text` | No | None | `CHECK (char_length(trim(display_name)) > 0)` |
| `preferred_language` | `text` | No | `'en'` | `CHECK (preferred_language IN ('en', 'te', 'mixed'))` |
| `accessibility_preferences` | `jsonb` | No | `'{}'::jsonb` | Validated by backend schema (`large_text`, `high_contrast`, `reduced_motion`, `notes`) |
| `created_by` | `uuid` | No | None | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `created_at` | `timestamptz` | No | `now()` | None |
| `updated_at` | `timestamptz` | No | `now()` | None |

- **Indexes:** Primary key index on `id`.
- **Triggers:**
  - `set_patients_updated_at`: `BEFORE UPDATE ON public.patients FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()`
  - `on_patient_created`: `AFTER INSERT ON public.patients FOR EACH ROW EXECUTE FUNCTION public.handle_new_patient()` (automatically inserts an `owner` access row in `caregiver_patient_access`).

---

### Table 3: `public.caregiver_patient_access`
*Purpose:* Explicit many-to-many relationship mapping caregivers to patients with role-based access delegation (`owner` vs `family`) and revocation status.

| Column | Data Type | Nullable? | Default | Constraints & References |
|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `PRIMARY KEY` |
| `caregiver_id` | `uuid` | No | None | `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `patient_id` | `uuid` | No | None | `REFERENCES public.patients(id) ON DELETE CASCADE` |
| `role` | `text` | No | None | `CHECK (role IN ('owner', 'family'))` |
| `status` | `text` | No | `'active'` | `CHECK (status IN ('active', 'revoked'))` |
| `created_at` | `timestamptz` | No | `now()` | None |
| `updated_at` | `timestamptz` | No | `now()` | None |

- **Constraints:** `UNIQUE (caregiver_id, patient_id)`
- **Indexes:**
  - `idx_caregiver_patient_access_caregiver_id` on `caregiver_id`
  - `idx_caregiver_patient_access_patient_id` on `patient_id`
- **Triggers:**
  - `set_caregiver_patient_access_updated_at`: `BEFORE UPDATE ON public.caregiver_patient_access FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()`

---

### Database Functions
1. `public.set_updated_at()`: `RETURNS trigger, plpgsql, SECURITY INVOKER, search_path = public`. Updates `new.updated_at = now()`.
2. `public.handle_new_user()`: `RETURNS trigger, plpgsql, SECURITY DEFINER, search_path = public`. Trigger on `auth.users` to create a `caregiver_profiles` row.
3. `public.handle_new_patient()`: `RETURNS trigger, plpgsql, SECURITY DEFINER, search_path = public`. Trigger on `patients` to grant the creator `owner` access.
4. `public.has_patient_access(p_patient_id uuid)`: `RETURNS boolean, sql, STABLE, SECURITY DEFINER, search_path = public`. Returns `true` if `caregiver_patient_access` has an active record for `auth.uid()`.
5. `public.is_patient_owner(p_patient_id uuid)`: `RETURNS boolean, sql, STABLE, SECURITY DEFINER, search_path = public`. Returns `true` if `caregiver_patient_access` has an active `owner` record for `auth.uid()`.

---

## 4. Database Relationships (Existing Schema)

```mermaid
erDiagram
    auth_users ||--o| caregiver_profiles : "1-to-1 (profile)"
    auth_users ||--o{ patients : "creates"
    auth_users ||--o{ caregiver_patient_access : "granted access"
    patients ||--o{ caregiver_patient_access : "has authorized caregivers"

    auth_users {
        uuid id PK
        string email
    }

    caregiver_profiles {
        uuid id PK, FK
        string display_name
        timestamptz created_at
        timestamptz updated_at
    }

    patients {
        uuid id PK
        string display_name
        string preferred_language
        jsonb accessibility_preferences
        uuid created_by FK
        timestamptz created_at
        timestamptz updated_at
    }

    caregiver_patient_access {
        uuid id PK
        uuid caregiver_id FK
        uuid patient_id FK
        string role
        string status
        timestamptz created_at
        timestamptz updated_at
    }
```

---

## 5. Row Level Security (RLS) and Security Analysis

### Table RLS Configuration Matrix

| Table | RLS Status | Operation | Policy Name | Permitted Roles | Target / USING / WITH CHECK Clause |
|---|---|---|---|---|---|
| `caregiver_profiles` | **Enabled** | `SELECT` | `caregiver_profiles_select_own` | `authenticated` | `USING (id = auth.uid())` |
| `caregiver_profiles` | **Enabled** | `UPDATE` | `caregiver_profiles_update_own` | `authenticated` | `USING (id = auth.uid()) WITH CHECK (id = auth.uid())` |
| `caregiver_profiles` | **Enabled** | `INSERT` | None | None | Handled via `SECURITY DEFINER` trigger `handle_new_user` |
| `caregiver_profiles` | **Enabled** | `DELETE` | None | None | Handled via `ON DELETE CASCADE` from `auth.users` |
| `patients` | **Enabled** | `SELECT` | `patients_select_authorised` | `authenticated` | `USING (public.has_patient_access(id))` |
| `patients` | **Enabled** | `INSERT` | `patients_insert_own` | `authenticated` | `WITH CHECK (created_by = auth.uid())` |
| `patients` | **Enabled** | `UPDATE` | `patients_update_authorised` | `authenticated` | `USING (public.has_patient_access(id)) WITH CHECK (public.has_patient_access(id))` |
| `patients` | **Enabled** | `DELETE` | `patients_delete_owner` | `authenticated` | `USING (public.is_patient_owner(id))` |
| `caregiver_patient_access` | **Enabled** | `SELECT` | `access_select_own_or_owner` | `authenticated` | `USING (caregiver_id = auth.uid() OR public.is_patient_owner(patient_id))` |
| `caregiver_patient_access` | **Enabled** | `INSERT` | `access_insert_owner` | `authenticated` | `WITH CHECK (public.is_patient_owner(patient_id))` |
| `caregiver_patient_access` | **Enabled** | `UPDATE` | `access_update_owner` | `authenticated` | `USING (public.is_patient_owner(patient_id)) WITH CHECK (public.is_patient_owner(patient_id))` |
| `caregiver_patient_access` | **Enabled** | `DELETE` | `access_delete_owner` | `authenticated` | `USING (public.is_patient_owner(patient_id))` |

### Security Evaluation & Key Findings
1. **Protection Against RLS Infinite Recursion:**
   The policies on `patients` and `caregiver_patient_access` use dedicated SQL functions (`has_patient_access`, `is_patient_owner`) declared as `SECURITY DEFINER` with fixed `search_path = public`. This prevents PostgreSQL from evaluating recursive subqueries during policy checks.
2. **Cross-Tenant Isolation:**
   Verified by backend unit test `test_4_security_caregiver_a_cannot_access_caregiver_b_patient` in `backend/tests/test_auth_and_patients.py`. Caregiver A cannot list, view, update, or delete Caregiver B's patient (returns 404).
3. **Owner Protection:**
   The backend service strictly prohibits revoking the last active owner (`LAST_OWNER_PROTECTED`), preventing orphaned patients.
4. **Backend Privilege Model:**
   Because `backend/app/repositories/patient_repository.py` initializes with `SUPABASE_SERVICE_ROLE_KEY`, the backend operates as a trusted proxy. The RLS policies defend direct Supabase access, while FastAPI dependencies enforce identical rules in application code.

---

## 6. Supabase Storage Analysis

### Current Status: 🔴 NOT IMPLEMENTED

| Parameter | Documentation Requirement (Section 7.5) | Current Repository Status |
|---|---|---|
| **Buckets Configured** | `memory-originals`, `memory-thumbnails`, `voice-recordings`, `generated-video`, `video-temp` | **Zero buckets exist.** No SQL migration or script creates any bucket. |
| **Storage RLS Policies** | Access restricted to caregivers with active patient access | **None exist.** |
| **Frontend Storage Client** | Browser uploads binary files to private bucket | **None.** No `supabase.storage` calls exist in frontend code. |
| **Backend Storage Utilities** | Generates signed upload URLs, signed read URLs, and deletes objects | **None.** No storage helper modules exist in `backend/app/`. |
| **Current Media Source** | Supabase Storage private paths | External Unsplash stock URLs hardcoded in `frontend/src/data/sampleData.ts`. |
| **Remote Live Verification** | Live Supabase project buckets | **Unable to verify remotely.** Inspection is strictly limited to local repository files. |

---

## 7. Backend Database Integration

### Architectural Layering
- **Routers (`backend/app/api/v1/`):**
  - `auth.py`: `GET /api/v1/me` (Calls `PatientService.get_me()`) — **Working**
  - `patients.py`: `POST, GET, PATCH /api/v1/patients*` — **Working**
  - `memories.py`: **Placeholder** (`# Memory library and review routes (placeholder)`)
  - `sessions.py`: **Placeholder** (`# Reminiscence session routes (placeholder)`)
  - `conversation.py`: **Placeholder** (`# Voice companion conversation routes (placeholder)`)
  - `videos.py`: **Placeholder** (`# Memory video generation routes (placeholder)`)
  - `insights.py`: **Placeholder** (`# Caregiver insights and recommendations routes (placeholder)`)
- **Services (`backend/app/services/`):**
  - `patient_service.py`: Contains domain logic for profiles, patient validation, access delegation, and owner safeguards.
- **Repositories (`backend/app/repositories/`):**
  - `patient_repository.py`: Interacts directly with Supabase tables `caregiver_profiles`, `patients`, and `caregiver_patient_access`.
- **Schemas (`backend/app/schemas/`):**
  - `auth.py`: `CaregiverRead`
  - `patient.py`: `PatientCreate`, `PatientUpdate`, `PatientRead`, `PatientAccessCreate`, `PatientAccessUpdate`, `PatientAccessRead`, `AccessibilityPreferences`

---

## 8. Frontend Database Integration

| Screen / Feature | Component / File | Data Source | Classification |
|---|---|---|---|
| **Auth Session & Me** | `AuthProvider.tsx` | Supabase Auth + `GET /api/v1/me` | **A. Fully connected** |
| **Patient Profile Management** | `PatientProfilePage.tsx` | `usePatientsQuery` -> `/api/v1/patients` | **A. Fully connected** |
| **Caregiver Header (Patient Switcher)** | `CaregiverLayout.tsx` | `usePatientsQuery` (fallback to sample if unauthenticated) | **A. Fully connected** |
| **Caregiver Access Delegation** | Missing in UI | Endpoints exist in backend, no frontend modal | **B. Partially connected** |
| **Caregiver Dashboard** | `DashboardPage.tsx` | `SAMPLE_SESSIONS`, `SAMPLE_VIDEO_JOBS`, in-memory memories | **C. Frontend mock data** |
| **Personal Memory Library** | `MemoryLibraryPage.tsx` | `SAMPLE_MEMORIES` in `AppContext` | **C. Frontend mock data** |
| **Memory Review / Approval** | `MemoryReviewPage.tsx` | In-memory React state in `AppContext` | **C. Frontend mock data** |
| **Memory Videos Management** | `MemoryVideosPage.tsx` | `useState(SAMPLE_VIDEO_JOBS)` | **C. Frontend mock data** |
| **Sessions History** | `SessionsPage.tsx` | `SAMPLE_SESSIONS` in `sampleData.ts` | **C. Frontend mock data** |
| **Insights & Charts** | `InsightsPage.tsx` | `SAMPLE_INSIGHTS` in Recharts | **C. Frontend mock data** |
| **Patient Home / Experience** | `PatientExperiencePage.tsx` | Static routes (`/experience/demo/*`) | **C. Frontend mock data** |
| **Patient Memory Viewer** | `MemoryViewerPage.tsx` | In-memory memories; audio button toggles boolean | **C. Frontend mock data** |
| **Patient Voice Companion** | `VoiceCompanionPage.tsx` | State string toggle (English/Telugu hardcoded) | **C. Frontend mock data** |

---

## 9. Mock vs Real Functionality Summary

```
[Real / Functional / Verified]
├── Supabase Auth (Sign-in / Sign-up / Session refresh)
├── Backend Token Validation via JWKS
├── /api/v1/me Caregiver Profile Sync
├── /api/v1/patients CRUD & Access Delegation APIs
├── Supabase Tables: caregiver_profiles, patients, caregiver_patient_access
└── PatientProfilePage UI (React Query <-> FastAPI <-> Supabase)

[Mock / Prototype / Not Persisted]
├── Memory upload, listing, filtering, editing, and deletion
├── AI Curator suggestions and approval workflow
├── Voice companion turns, speech-to-text, and audio playback
├── Memory video storyboard, generation, composition, and playback
├── Session duration, activity logging, and caregiver notes
├── Insights charts and adaptive activity recommendations
└── Supabase Storage buckets, file uploads, and signed URLs
```

---

## 10. Missing Database Requirements for Later Phases

To progress beyond Phase 1, the database must store personal media, AI suggestions, collections, sessions, activities, video jobs, and recommendations:

```mermaid
erDiagram
    patients ||--o{ memories : "owns"
    patients ||--o{ memory_collections : "groups"
    patients ||--o{ reminiscence_sessions : "participates in"
    patients ||--o{ video_jobs : "generates"
    patients ||--o{ recommendations : "receives"

    memories ||--o{ memory_ai_suggestions : "has"
    memories ||--o{ collection_items : "included in"
    memories ||--o{ session_activities : "viewed in"

    memory_collections ||--o{ collection_items : "contains"
    memory_collections ||--o{ video_jobs : "source for"

    reminiscence_sessions ||--o{ session_activities : "records"
    reminiscence_sessions ||--o{ caregiver_observations : "annotated with"
```

### Table Specifications Required for Phase 2 Implementation

1. **`public.memories`**:
   - *Why needed:* Represents an uploaded photograph, audio story, home video clip, or written memory.
   - *Columns:* `id (uuid PK)`, `patient_id (uuid FK -> patients.id)`, `media_type (text: 'image'|'audio'|'video'|'story')`, `storage_path (text)`, `thumbnail_path (text, nullable)`, `title (text)`, `caption (text, nullable)`, `category (text: 'Family'|'Celebration'|'Travel'|'Daily life')`, `event_date (date, nullable)`, `people_notes (text, nullable)`, `approval_status (text: 'pending_review'|'approved'|'rejected')`, `created_by (uuid FK -> auth.users.id)`, `created_at (timestamptz)`, `updated_at (timestamptz)`.
   - *Security:* RLS must verify `has_patient_access(patient_id)`.
2. **`public.memory_ai_suggestions`**:
   - *Why needed:* Stores unverified model outputs from Agent 1 (Memory Curator) without corrupting the primary memory record.
   - *Columns:* `id (uuid PK)`, `memory_id (uuid FK -> memories.id)`, `provider (text)`, `model (text)`, `suggestion_json (jsonb)`, `review_status (text: 'pending_review'|'approved'|'rejected')`, `reviewed_by (uuid FK -> auth.users.id, nullable)`, `reviewed_at (timestamptz, nullable)`, `created_at (timestamptz)`.
3. **`public.memory_collections` & `public.collection_items`**:
   - *Why needed:* Groups approved memories into themed sets for reminiscence sessions or memory video projects.
   - *Columns (`memory_collections`):* `id (uuid PK)`, `patient_id (uuid FK -> patients.id)`, `title (text)`, `description (text, nullable)`, `created_by (uuid FK -> auth.users.id)`, `created_at (timestamptz)`, `updated_at (timestamptz)`.
   - *Columns (`collection_items`):* `id (uuid PK)`, `collection_id (uuid FK -> memory_collections.id)`, `memory_id (uuid FK -> memories.id)`, `sort_order (int default 0)`, `unique (collection_id, memory_id)`.
4. **`public.reminiscence_sessions` & `public.session_activities`**:
   - *Why needed:* Tracks session duration, language, and which memories were engaged with, fulfilling the factual engagement logging requirement.
   - *Columns (`reminiscence_sessions`):* `id (uuid PK)`, `patient_id (uuid FK -> patients.id)`, `started_at (timestamptz default now())`, `ended_at (timestamptz, nullable)`, `status (text: 'active'|'completed'|'paused'|'aborted')`, `language (text: 'en'|'te'|'mixed')`, `created_at (timestamptz)`.
   - *Columns (`session_activities`):* `id (uuid PK)`, `session_id (uuid FK -> reminiscence_sessions.id)`, `memory_id (uuid FK -> memories.id, nullable)`, `activity_type (text: 'view_image'|'listen_audio'|'voice_conversation'|'video_playback')`, `duration_seconds (int default 0)`, `created_at (timestamptz)`.
5. **`public.caregiver_observations`**:
   - *Why needed:* Stores subjective caregiver notes attributed strictly to the caregiver, cleanly separated from objective session data.
   - *Columns:* `id (uuid PK)`, `session_id (uuid FK -> reminiscence_sessions.id)`, `author_id (uuid FK -> auth.users.id)`, `note (text)`, `created_at (timestamptz)`, `updated_at (timestamptz)`.
6. **`public.video_jobs`**:
   - *Why needed:* Tracks the asynchronous lifecycle of AI memory video generation (Agent 3).
   - *Columns:* `id (uuid PK)`, `patient_id (uuid FK -> patients.id)`, `collection_id (uuid FK -> memory_collections.id, nullable)`, `provider (text)`, `status (text: 'queued'|'planning'|'generating'|'composing'|'review'|'approved'|'rejected'|'completed'|'failed'|'cancelled')`, `progress (int default 0)`, `error_code (text, nullable)`, `error_message (text, nullable)`, `output_path (text, nullable)`, `storyboard_json (jsonb, nullable)`, `created_by (uuid FK -> auth.users.id)`, `created_at (timestamptz)`, `updated_at (timestamptz)`.
7. **`public.recommendations`**:
   - *Why needed:* Stores optional activity suggestions from Agent 4 (Caregiver Insights) based on factual usage history.
   - *Columns:* `id (uuid PK)`, `patient_id (uuid FK -> patients.id)`, `basis_json (jsonb)`, `recommendation_text (text)`, `status (text: 'pending'|'accepted'|'dismissed'|'edited')`, `created_at (timestamptz)`, `updated_at (timestamptz)`.

---

## 11. Recommended Storage Architecture

### Bucket Configuration Matrix

| Bucket Name | Visibility | Allowed MIME Types | Max Size | Storage Path Convention | Purpose |
|---|---|---|---|---|---|
| `memory-originals` | **Private** | `image/jpeg`, `image/png`, `image/webp`, `audio/mpeg`, `audio/wav`, `audio/ogg`, `audio/webm`, `audio/mp4`, `video/mp4`, `video/webm`, `video/quicktime` | 50 MB | `patient/{patient_id}/memories/{memory_id}/original.{ext}` | Unaltered media uploaded by caregivers. |
| `memory-thumbnails` | **Private** | `image/webp`, `image/jpeg` | 2 MB | `patient/{patient_id}/memories/{memory_id}/thumb.webp` | Resized, web-optimized previews for fast library rendering. |
| `voice-recordings` | **Private** | `audio/webm`, `audio/wav`, `audio/ogg`, `audio/mp4` | 10 MB | `patient/{patient_id}/sessions/{session_id}/{turn_id}.{ext}` | Audio utterances recorded during patient companion turns. |
| `generated-video` | **Private** | `video/mp4` | 100 MB | `patient/{patient_id}/videos/{job_id}/final.mp4` | Finished MP4 videos composed by FFmpeg worker. |
| `video-temp` | **Private** | `video/mp4`, `image/png` | 25 MB | `jobs/{job_id}/clips/clip-{order}.mp4` | Intermediate clips returned by image-to-video API. |

### Access Control & URL Strategy
1. **Private by Default:** All buckets must be marked `public = false`.
2. **Signed Upload Intent Pattern:**
   - The frontend requests an upload permission: `POST /api/v1/memories/upload-intent { patient_id, filename, mime_type, file_size }`.
   - The backend verifies caregiver access via `require_patient_access(patient_id)`, validates file type and size bounds, generates an isolated UUID `memory_id`, and calls `supabase.storage.from('memory-originals').create_signed_upload_url(path)`.
   - The frontend uploads the binary bytes directly to the signed upload URL using `fetch(signedUrl, { method: 'PUT', body: file })`.
   - The frontend calls `POST /api/v1/memories` to confirm upload and create the database row.
3. **Signed Read URLs:**
   - Patient or caregiver views request media via the backend, which returns short-lived (e.g., 15-minute) signed URLs generated via `create_signed_url()`.
   - Private media URLs are never permanent or guessable.

---

## 12. Technical and Security Risks

| Risk Title | Severity | Impact | Mitigation Strategy |
|---|---|---|---|
| **Service Role Key Overreach** | **High** | Backend repository bypasses PostgreSQL RLS using `SUPABASE_SERVICE_ROLE_KEY`. A missing permission check in any future endpoint could leak patient data. | Mandate `require_patient_access` dependency injection on every patient-scoped endpoint; write negative multi-tenant tests for every new router. |
| **Direct Client Storage Manipulation** | **High** | If storage buckets were marked public or configured with loose client-write policies, an attacker could overwrite or delete other patients' family photos. | Keep all buckets strictly private (`public = false`); issue only scoped signed upload URLs through the backend. |
| **Unvalidated File Uploads** | **High** | Malicious or corrupt files uploaded to storage could crash the video worker or exhaust disk/bandwidth. | Validate MIME type and file magic bytes in FastAPI before issuing upload intent; enforce 50 MB hard limit. |
| **Orphaned Storage Objects** | **Medium** | Deleting a memory in the database without deleting the associated storage file leaves orphaned binary files incurring storage fees. | Implement transactional cleanup: when a memory record is deleted, delete `original` and `thumb` storage objects via repository. |
| **Lexicographical Migration Ambiguity** | **Low** | `0001_placeholder.sql` executes before `001_auth_and_patients.sql` under alphanumeric ordering. | Number subsequent migrations cleanly (e.g. `002_memories_and_media.sql`, `003_sessions_and_videos.sql`). |
| **Mock Data Illusion** | **Medium** | Caregivers or reviewers might mistake the currently interactive demo UI for working functionality. | Replace mock `SAMPLE_` data with real React Query hooks backed by real database endpoints as each module is implemented. |

---

## 13. Recommended Phase 2 Implementation Sequence

When authorized to implement Phase 2, execute in this strict vertical slice sequence:

```mermaid
flowchart LR
    S1[1. Storage Buckets & Policies] --> S2[2. Migration: Memories Schema]
    S2 --> S3[3. Backend Memory Repository & Service]
    S3 --> S4[4. Upload-Intent & Memory Endpoints]
    S4 --> S5[5. Frontend Upload & Library Integration]
```

1. **Step 1: Storage Bucket Provisioning**
   - Define and create private storage buckets (`memory-originals`, `memory-thumbnails`) with storage RLS policies.
2. **Step 2: Database Migration (`002_memories_and_media.sql`)**
   - Create tables `memories`, `memory_ai_suggestions`, `memory_collections`, and `collection_items`.
   - Add foreign keys, indexes, updated-at triggers, and RLS policies using `has_patient_access()`.
3. **Step 3: Backend Memory Repository & Schemas**
   - Create `backend/app/schemas/memory.py` (Pydantic models for `MemoryCreate`, `MemoryRead`, `MemoryUpdate`).
   - Create `backend/app/repositories/memory_repository.py` and `backend/app/services/memory_service.py`.
4. **Step 4: Memory Upload & Retrieval Endpoints**
   - Implement `POST /api/v1/memories/upload-intent` (generates signed upload URL).
   - Implement `POST /api/v1/memories` (persists metadata record).
   - Implement `GET /api/v1/patients/{id}/memories` (lists memories with signed thumbnail URLs).
   - Implement `PATCH, DELETE /api/v1/memories/{id}`.
   - Mount router in `backend/app/api/v1/router.py`.
5. **Step 5: Frontend Integration**
   - Replace `useState(SAMPLE_MEMORIES)` in `MemoryLibraryPage.tsx` with `useMemoriesQuery()`.
   - Connect the upload modal to the real upload-intent workflow.
   - Remove demo simulation controls from the memory library.

---

## 14. Files Inspected

- **Migrations:**
  - `supabase/migrations/0001_placeholder.sql`
  - `supabase/migrations/001_auth_and_patients.sql`
- **Backend Configuration & Core:**
  - `backend/app/core/config.py`
  - `backend/app/core/security.py`
  - `backend/app/core/errors.py`
  - `backend/app/api/deps.py`
  - `backend/app/api/v1/router.py`
  - `backend/app/api/v1/auth.py`
  - `backend/app/api/v1/patients.py`
  - `backend/app/api/v1/memories.py` (placeholder)
  - `backend/app/schemas/auth.py`
  - `backend/app/schemas/patient.py`
  - `backend/app/services/patient_service.py`
  - `backend/app/repositories/patient_repository.py`
  - `backend/tests/test_auth_and_patients.py`
  - `backend/tests/test_rls_direct.py`
- **Frontend Configuration & UI:**
  - `frontend/src/app/config.ts`
  - `frontend/src/app/router.tsx`
  - `frontend/src/app/providers.tsx`
  - `frontend/src/lib/supabase/client.ts`
  - `frontend/src/lib/api/client.ts`
  - `frontend/src/data/sampleData.ts`
  - `frontend/src/features/auth/AuthProvider.tsx`
  - `frontend/src/features/caregiver/patient-profile/PatientProfilePage.tsx`
  - `frontend/src/features/caregiver/patient-profile/usePatients.ts`
  - `frontend/src/features/caregiver/memory-library/MemoryLibraryPage.tsx`
  - `frontend/src/features/caregiver/memory-review/MemoryReviewPage.tsx`
  - `frontend/src/features/caregiver/memory-videos/MemoryVideosPage.tsx`
  - `frontend/src/features/caregiver/sessions/SessionsPage.tsx`
  - `frontend/src/features/caregiver/insights/InsightsPage.tsx`
  - `frontend/src/features/patient/experience/PatientExperiencePage.tsx`
  - `frontend/src/features/patient/memory-viewer/MemoryViewerPage.tsx`
  - `frontend/src/features/patient/voice-companion/VoiceCompanionPage.tsx`
  - `frontend/src/types/index.ts`

---

## 15. Questions & Manual Verification Required

1. **Live Remote Supabase Status:**
   - Because this audit was strictly local, we cannot see whether `001_auth_and_patients.sql` was applied to your remote Supabase instance via the Supabase Dashboard SQL Editor or via `supabase db push`.
   - *Action for Project Owner:* Verify in the Supabase Dashboard under **Table Editor** that `caregiver_profiles`, `patients`, and `caregiver_patient_access` appear.
2. **Storage Bucket Provisioning Method:**
   - Does the team prefer provisioning the private storage buckets via SQL migration scripts (inserting into `storage.buckets`), or manually creating them via the **Supabase Dashboard → Storage** tab?
   - *(Recommendation: Scripting them in an SQL migration ensures full reproducibility for all developers.)*
3. **Thumbnail Generation Strategy:**
   - Should image thumbnail generation happen client-side in the browser before upload (saves bandwidth and CPU), or on the backend via Pillow/FastAPI?
   - *(Recommendation: Client-side canvas/web-worker generation of a 400px WebP thumbnail before upload is fastest and eliminates backend image processing bottlenecks.)*
