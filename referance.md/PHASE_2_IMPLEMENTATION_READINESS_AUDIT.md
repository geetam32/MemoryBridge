# MemoryBridge — Phase 2 Implementation Readiness Audit

**Document Date:** 26 November 2026  
**Author:** Senior Software Architect  
**Project:** MemoryBridge (Temporary Working Name)  
**Target Milestone:** Migration `002_memories_media_and_approvals.sql` & Phase 2 Implementation  
**Audit Mode:** **Read-Only Inspection** (No code, SQL, or configuration modified)

---

## 1. Executive Summary

This readiness audit verifies the current state of `F:\Projects\MemoryBridge-main` against the approved specification in [PHASE_2_FINAL_DATABASE_DESIGN_FINAL.md](file:///f:/Projects/MemoryBridge-main/PHASE_2_FINAL_DATABASE_DESIGN_FINAL.md) prior to implementing Migration `002_memories_media_and_approvals.sql`.

### Readiness Verdict: **GO (with two environment prerequisites noted)**
1. **Phase 1 Foundation is Solid & Verified:**
   - Tables `caregiver_profiles`, `patients`, and `caregiver_patient_access`, along with helper functions `has_patient_access()`, `is_patient_owner()`, and `set_updated_at()`, are cleanly defined in `supabase/migrations/001_auth_and_patients.sql`.
   - Backend JWT verification (`RS256`/`ES256` JWKS + optional `HS256`), `require_patient_access`, `require_patient_owner`, and `PatientRepository` are implemented and passing tests (`8 passed, 1 skipped`).
   - Frontend route protection (`<RequireCaregiver>`), `/api/v1/me` profile sync, and `PatientProfilePage` CRUD are implemented and passing tests (`7 passed`).
2. **Zero Conflicts for Migration 002:**
   - No `002_*` migration exists yet. None of the 6 Phase 2 tables (`memories`, `memory_media`, `memory_ai_suggestions`, `approval_audit_logs`, `memory_collections`, `collection_items`) or 2 storage buckets (`memory-originals`, `memory-thumbnails`) exist in code or SQL.
   - `backend/app/api/v1/memories.py` is a 1-line placeholder comment and is not mounted in `backend/app/api/v1/router.py`.
3. **Environment Prerequisites Identified:**
   - **`Pillow` (`PIL`)** is not yet installed in `backend/.venv` or `backend/requirements.txt` (required for Layer 2 image verification).
   - **`ffprobe`** is already installed locally (`ffprobe 9.0.2`), but must also be ensured in the Render production container.
   - **`supabase/config.toml`** is absent; remote database migration state cannot be verified locally without linking or inspecting the Supabase Dashboard.

---

## 2. Verified Project Architecture

- **Frontend (`frontend/`):** React 18.3.1, Vite 5.4.11, TypeScript 5.6.2, React Router 6.28.0, TanStack Query 5.61.5, Zod 3.23.8, Recharts 2.13.3, `@supabase/supabase-js` 2.46.1.
  - Connects to Supabase **exclusively for Auth** (`frontend/src/lib/supabase/client.ts`) using `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
  - All data operations route through `apiRequest()` (`frontend/src/lib/api/client.ts`) to FastAPI with `Authorization: Bearer <token>`.
- **Backend (`backend/`):** Python 3.12, FastAPI, Uvicorn, Pydantic Settings, `PyJWT[crypto]`, `supabase` 2.10.0, `httpx`, `pytest`.
  - Connects to Supabase via `get_supabase_admin()` (`backend/app/repositories/patient_repository.py`) using `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (which bypasses RLS at the driver level).
  - Enforces authorization via `get_current_user`, `require_patient_access`, and `require_patient_owner` in `backend/app/api/deps.py`.
- **Environment Configuration:**
  - Backend loads from `backend/.env` via `Settings` in `backend/app/core/config.py`.
  - Frontend loads `VITE_` public variables from `frontend/.env.local` via `frontend/src/app/config.ts`.
  - `.gitignore` excludes `.env`, `*.env`, `*.env.txt`, `*env.txt`, and `*.local`.

---

## 3. Phase 1 Implementation Status

Verified directly in `supabase/migrations/001_auth_and_patients.sql`, `backend/app/`, and `frontend/src/`:

| Phase 1 Object | Exists in Migration? | Backend Depends On It? | Key Constraints / Behavior | Safe for Phase 2 Reference? |
|---|---|---|---|---|
| `public.caregiver_profiles` | Yes | Yes (`GET /api/v1/me`) | PK `id -> auth.users(id) ON DELETE CASCADE`; RLS: own `SELECT`/`UPDATE` | ✅ Yes (for actor display names) |
| `public.patients` | Yes | Yes (`/api/v1/patients*`) | PK `id`; `preferred_language IN ('en','te','mixed')`; trigger `on_patient_created` | ✅ Yes (root tenant FK `patient_id`) |
| `public.caregiver_patient_access` | Yes | Yes (`deps.py` & `PatientRepository`) | `UNIQUE (caregiver_id, patient_id)`; `role IN ('owner','family')`; `status IN ('active','revoked')` | ✅ Yes (role & access source of truth) |
| `public.has_patient_access(uuid)` | Yes | Mirrored in `require_patient_access` | `SECURITY DEFINER`, `search_path = public`, checks `auth.uid()` active access | ✅ Yes (reusable in all Phase 2 RLS) |
| `public.is_patient_owner(uuid)` | Yes | Mirrored in `require_patient_owner` | `SECURITY DEFINER`, `search_path = public`, checks `auth.uid()` active `owner` | ✅ Yes (reusable for Phase 2 delete/publish) |
| `public.set_updated_at()` | Yes | Implicit via `BEFORE UPDATE` triggers | `search_path = public`, sets `new.updated_at = now()` | ✅ Yes (reusable on mutable Phase 2 tables) |
| `handle_new_user()` / `handle_new_patient()` | Yes | Yes (lifecycle triggers) | Auto-creates caregiver profile & owner access row | ✅ Yes (no changes needed) |

---

## 4. Existing Migration Inventory

| File Path | Status in Repo | Remote DB Status | Contents & Observations |
|---|---|---|---|
| `supabase/migrations/0001_placeholder.sql` | Present | **Unknown** *(not verified remotely)* | 1-line SQL comment stub. Leave untouched to avoid migration history divergence. |
| `supabase/migrations/001_auth_and_patients.sql` | Present | **Unknown** *(not verified remotely)* | Complete Phase 1 schema, triggers, helper functions, and RLS policies. |
| `supabase/config.toml` | **Absent** | N/A | Project has no local Supabase CLI config; migrations are applied via Dashboard SQL Editor or externally linked CLI. |
| `002_memories_media_and_approvals.sql` | **Not present** | Not applied | Next migration to be created after readiness sign-off. |

---

## 5. Phase 2 Design-versus-Code Comparison

| Phase 2 Target (`PHASE_2_FINAL_DATABASE_DESIGN_FINAL.md`) | Current Codebase / Migration Status | Gap |
|---|---|---|
| `memories`, `memory_media`, `memory_ai_suggestions`, `approval_audit_logs`, `memory_collections`, `collection_items` | **0% implemented** | Tables, composite FKs, conditional `thumbnail_status` CHECKs, and `prevent_audit_log_mutation()` trigger do not exist. |
| `memory-originals` & `memory-thumbnails` private buckets + `storage.objects` RLS | **0% implemented** | No bucket definitions, no storage RLS, zero `supabase.storage` calls in backend or frontend. |
| Decoupled Memory vs. Suggestion approval + Owner-only publish/delete | **Prototype only** in `MemoryReviewPage.tsx` | Frontend mutates in-memory `AppContext` state; no backend endpoints or audit logging exist. |
| Signed upload URL (`upsert=false`) + 3-layer verification (Python magic bytes, Pillow, FFprobe) | **0% implemented** | `MemoryLibraryPage.tsx` modal has a "Simulate Upload" button; `backend/app/api/v1/memories.py` is a 1-line placeholder. |
| Independent `thumbnail_status` + retry + frontend fallbacks | **0% implemented** | `MemoryItem` uses static Unsplash URLs in `frontend/src/data/sampleData.ts`. |

---

## 6. Backend Implementation Plan (Exact File Paths)

*Note: Do not create these files during this audit.*

1. **Dependencies (`backend/requirements.txt`):**
   - Add `Pillow` (image verification & server-side thumbnail fallback if needed). `ffprobe` is already available on the host OS.
2. **Core / Media Validation (`backend/app/media/`):**
   - `backend/app/media/validation.py` *(new)*: Pure Python header-byte signature checker (no `libmagic`), Pillow verification with `MAX_IMAGE_PIXELS` limit, and hardened `ffprobe` subprocess wrapper (`timeout=10`, `shell=False`, `-protocol_whitelist file`, `try...finally` temp-file cleanup).
3. **Pydantic Schemas (`backend/app/schemas/`):**
   - `backend/app/schemas/memory.py` *(new)*: `UploadIntentRequest`, `UploadIntentResponse`, `MediaConfirmResponse`, `MemoryCreate`, `MemoryUpdate`, `MemoryRead`, `MemoryMediaRead`, `SuggestionRead`, `SuggestionApproveRequest`, `BulkSuggestionApproveRequest`, `CollectionCreate`, `CollectionRead`, `AuditLogRead`.
4. **Repositories (`backend/app/repositories/`):**
   - `backend/app/repositories/memory_repository.py` *(new)*: CRUD for `memories`, `memory_media`, `memory_ai_suggestions`, `approval_audit_logs` (insert-only), `memory_collections`, `collection_items`, and Supabase Storage signed URL / metadata / deletion helpers.
5. **Services (`backend/app/services/`):**
   - `backend/app/services/memory_service.py` *(new)*: Business logic for upload-intent (explicit `thumbnail_status`), zero-trust `/confirm` verification, independent thumbnail retry, individual & bulk suggestion approval (with optimistic `version` check), explicit owner-only memory publishing/deletion, and audit logging (`actor_type`, non-empty `actor_label`).
6. **Dependencies & Routers (`backend/app/api/`):**
   - `backend/app/api/deps.py` *(update)*: Add `get_memory_repository` and `get_memory_service` (reusing existing `require_patient_access` and `require_patient_owner`).
   - `backend/app/api/v1/memories.py` *(replace placeholder)*: Mount endpoints for `/memories/upload-intent`, `/memories/{memory_id}/media/{media_id}/confirm`, `/memories/{memory_id}/media/{media_id}/thumbnail/retry`, `/patients/{patient_id}/memories`, `/memories/{memory_id}`, `/memories/{memory_id}/approve`, `/memories/{memory_id}/reject`, `/suggestions/{id}/approve`, `/suggestions/{id}/reject`, `/suggestions/bulk-approve`, `/collections*`.
   - `backend/app/api/v1/router.py` *(update)*: Include `memories_router`.

---

## 7. Frontend Implementation Plan (Exact File Paths)

Preserve the existing UI design, layout, and colour palette (`tokens.css` / `global.css`):

1. **Types & API Hooks:**
   - `frontend/src/types/index.ts` *(update)*: Add API response types matching `backend/app/schemas/memory.py` (`ApiMemory`, `ApiMemoryMedia`, `ApiSuggestion`, `ApiCollection`).
   - `frontend/src/features/caregiver/memory-library/useMemories.ts` *(new)*: TanStack Query hooks (`useMemoriesQuery`, `useUploadMediaMutation`, `useConfirmMediaMutation`, `useRetryThumbnailMutation`, `usePublishMemoryMutation`, `useDeleteMemoryMutation`, `useReviewSuggestionMutation`, `useBulkReviewSuggestionsMutation`) using `apiRequest()`.
2. **Memory Library (`frontend/src/features/caregiver/memory-library/MemoryLibraryPage.tsx`):**
   - Replace `useAppContext().memories` (`SAMPLE_MEMORIES`) and `useAsyncState` demo bar with `useMemoriesQuery(selectedPatientId)`.
   - Replace the "Simulate Upload" modal with a real multi-file upload flow: call `/upload-intent` → client-side WebP thumbnail generation (optional/best-effort) → `PUT` to signed URL(s) → call `/confirm`.
   - Implement thumbnail fallback rendering (`thumbnail_status !== 'ready'`: original signed URL for images, calm icon card for video/audio) and a "Retry thumbnail" button for `failed` thumbnails.
3. **Memory Review (`frontend/src/features/caregiver/memory-review/MemoryReviewPage.tsx`):**
   - Connect to real memory + suggestion data and separate **Suggestion Approval** (individual/bulk) from **Owner-Only Memory Publishing** (`Approve & Publish for Patient`).
   - Display `owner`-only controls conditionally based on the caregiver's role, while backend enforces it authoritatively.
4. **Patient Memory Viewer (`frontend/src/features/patient/memory-viewer/MemoryViewerPage.tsx`):**
   - Keep read-only until Phase 4 session endpoints, or optionally source approved memories from `/patients/{id}/memories?approval_status=approved` once ready.

---

## 8. Testing Strategy

- **Existing Passing Tests:**
  - Backend (`backend/.venv/Scripts/python.exe -m pytest`): `test_health.py` (1 passed), `test_auth_and_patients.py` (7 passed), `test_rls_direct.py` (1 skipped without live test env vars).
  - Frontend (`npm run test` in `frontend/`): `RequireCaregiver.test.tsx` (3 passed), `router.test.tsx` (4 passed).
- **Required Phase 2 Tests:**
  1. **Database Constraints & RLS (`test_rls_memories.py`):** Cross-patient composite FK rejection; `thumbnail_status` conditional CHECKs; `approval_audit_logs` `UPDATE`/`DELETE` rejection even under `service_role`.
  2. **Permission Matrix (`test_memory_permissions.py`):** `family` caregiver can upload, edit drafts, manage collection items, and approve suggestions, but receives `403 FORBIDDEN_PATIENT` on memory publish/unpublish, collection delete, and memory delete; Caregiver B receives `404` on Caregiver A's patient.
  3. **Upload & 3-Layer Verification (`test_media_verification.py`):** Rejects spoofed MIME/extension (e.g., `.txt` renamed to `.jpg`), oversized files (>50 MB), Pillow decompression bombs, and corrupt/timeout FFprobe containers; deletes invalid objects from storage.
  4. **Thumbnail Independence (`test_thumbnail_lifecycle.py`):** Invalid/missing thumbnail leaves `upload_status = 'uploaded'` and sets `thumbnail_status = 'failed'`; `/thumbnail/retry` recovers to `'ready'`.
  5. **Approval & Audit (`test_approvals_and_audit.py`):** Approving a suggestion does **not** set `memories.approval_status = 'approved'`; bulk approval only affects explicitly listed IDs with shared `batch_id`; stale `version` returns `409 CONFLICT`; `actor_label` is never empty.

---

## 9. Security Risks & Blockers

| Item | Type | Severity | Details & Action Needed |
|---|---|---|---|
| **Unverified Remote Migration State** | Operational Blocker | **High** | `supabase/config.toml` is absent; confirm `001_auth_and_patients.sql` is applied on the target Supabase project before applying `002`. |
| **`Pillow` Not Installed** | Dependency Gap | **Medium** | `Pillow` is missing from `backend/.venv` and `backend/requirements.txt`; must be installed before implementing Layer 2 image verification. |
| **Service-Role RLS Bypass** | Security Risk | **High** | `get_supabase_admin()` uses `SUPABASE_SERVICE_ROLE_KEY`. Every new Phase 2 endpoint must enforce `require_patient_access` / `require_patient_owner` in FastAPI deps. |
| **FFprobe in Production (Render)** | Deployment Risk | **Medium** | `ffprobe` is present locally (`9.0.2`), but Render's native Python runtime may not include `ffmpeg`/`ffprobe` unless deployed via Docker or apt buildpack. |
| **Abandoned Upload Sweep** | Operational Risk | **Low** | Needs a periodic cleanup task to purge `upload_status = 'pending'` rows and partial storage objects older than 1 hour. |

---

## 10. Recommended Step-by-Step Implementation Sequence

1. **Step 1 — Verify Remote Phase 1 & Apply Migration 002:** Confirm `001_auth_and_patients.sql` is active in Supabase, then create and apply `supabase/migrations/002_memories_media_and_approvals.sql` (tables, composite FKs, audit trigger, RLS, and private buckets `memory-originals` & `memory-thumbnails`).
2. **Step 2 — Install Backend Media Dependency:** Add `Pillow` to `backend/requirements.txt` and install in `backend/.venv`.
3. **Step 3 — Backend Media Validation & Storage Layer:** Implement `backend/app/media/validation.py` (magic bytes, Pillow with `MAX_IMAGE_PIXELS`, hardened `ffprobe`).
4. **Step 4 — Backend Schemas, Repository & Service:** Implement `schemas/memory.py`, `repositories/memory_repository.py`, and `services/memory_service.py` with full unit tests.
5. **Step 5 — Backend API Router & Permission Tests:** Implement `api/v1/memories.py`, mount in `api/v1/router.py`, and run full `pytest` suite.
6. **Step 6 — Frontend Integration:** Add `useMemories.ts`, wire `MemoryLibraryPage.tsx` and `MemoryReviewPage.tsx` to real APIs while preserving the existing UI, and verify with `tsc -b`, `vitest`, and `vite build`.

---

## 11. Final Go / No-Go Recommendation for Migration 002

**Recommendation: GO — Ready to proceed to Migration `002_memories_media_and_approvals.sql`** once you confirm that `001_auth_and_patients.sql` has been applied to your target Supabase project. There are no schema conflicts, no duplicate tables, and no architectural blockers in the codebase.
