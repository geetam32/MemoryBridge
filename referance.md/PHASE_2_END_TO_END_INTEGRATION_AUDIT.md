# MemoryBridge — Phase 2 End-to-End Integration Audit

**Audit Type:** Strict Read-Only Technical Audit (No files modified, no SQL executed, no remote connections made)  
**Date:** 2026-11-26  

---

## 1. Executive Summary

The **backend and database architecture** for MemoryBridge Phase 2 are well-structured, security-hardened, and internally consistent across schemas, routers, dependencies, services, repositories, media validation, thumbnail generation, and transactional approval RPCs.

However, **two major integration gaps** prevent an unconditional GO:
1. **Frontend Phase 2 pages are not connected to the backend API.** `MemoryLibraryPage.tsx`, `MemoryReviewPage.tsx`, and `MemoryViewerPage.tsx` still read `SAMPLE_MEMORIES` from `AppProviders` (`sampleData.ts`) and simulate uploads/approvals in local React state, with TypeScript models (`MemoryItem`) that do not match backend Pydantic schemas (`MemoryRead`, `MemoryMediaRead`).
2. **Migrations `002` and `003` remain local and unapplied**, and no local PostgreSQL/Docker runtime is available in this environment. All Phase 2 backend tests (13 tests across `test_memories_api.py` and `test_memory_foundation.py`) use in-memory repository doubles, and `test_rls_direct.py` is skipped.

**Final Readiness Verdict:** **GO WITH CONDITIONS** (Backend & SQL design are ready for live Supabase integration testing; frontend Phase 2 API wiring and live PostgreSQL/Storage verification are required before Phase 2 end-to-end sign-off).

---

## 2. Repository Inventory

| Area | Key Files Inspected | Responsibility |
| --- | --- | --- |
| **Migrations** | `supabase/migrations/001_auth_and_patients.sql`, `002_memories_media_and_approvals.sql`, `003_memory_approval_rpcs.sql` | Phase 1 auth/patients; Phase 2 tables, triggers, RLS, Storage buckets; Phase 2 atomic approval RPCs |
| **Core & Deps** | `backend/app/main.py`, `core/config.py`, `core/errors.py`, `core/security.py`, `api/deps.py`, `api/v1/router.py` | FastAPI app, CORS, error envelope, JWKS JWT verification, auth/patient/service DI |
| **Schemas** | `backend/app/schemas/memory.py` | Pydantic v2 request/response contracts & uniform bulk-review validator |
| **API Router** | `backend/app/api/v1/memories.py` | 24 REST endpoints for memories, approvals, media, suggestions, and collections |
| **Services** | `backend/app/services/memory_service.py` | Authorization defense-in-depth, upload lifecycle, strict storage cleanup, RPC error mapping |
| **Repositories** | `backend/app/repositories/memory_repository.py`, `patient_repository.py` | PostgREST table queries, RPC calls, Supabase Storage signed URLs & IO |
| **Media Engine** | `backend/app/media/validation.py`, `backend/app/media/thumbnails.py` | Magic-byte signature check, Pillow & FFprobe verification, WebP thumbnail generation |
| **Backend Tests** | `backend/tests/test_auth_and_patients.py`, `test_health.py`, `test_media_validation.py`, `test_memories_api.py`, `test_memory_foundation.py`, `test_migration_003_rpc_contract.py`, `test_rls_direct.py` | Auth/patient tests, media validation unit tests, mocked API/service tests, SQL static contract tests, skipped live RLS test |
| **Frontend** | `frontend/package.json`, `src/app/providers.tsx`, `src/lib/api/client.ts`, `src/types/index.ts`, `src/data/sampleData.ts`, `src/features/caregiver/patient-profile/usePatients.ts`, `src/features/caregiver/memory-library/MemoryLibraryPage.tsx`, `src/features/caregiver/memory-review/MemoryReviewPage.tsx`, `src/features/patient/memory-viewer/MemoryViewerPage.tsx` | Phase 1 `apiRequest` + React Query (`usePatients.ts`), Phase 2 UI still backed by `SAMPLE_MEMORIES` |

---

## 3. Database Migration Audit

### Schema Integrity (`002_memories_media_and_approvals.sql`)
- **All 6 Phase 2 tables present:** `memories` (L14), `memory_media` (L43), `memory_ai_suggestions` (L112), `approval_audit_logs` (L152), `memory_collections` (L201), `collection_items` (L216).
- **Same-patient composite FK integrity:**
  - `memories` defines `unique (id, patient_id)` (L33); `memory_media` references `(memory_id, patient_id)` (L73-76).
  - `memory_media` defines `unique (id, memory_id, patient_id)` (L77-78); `memory_ai_suggestions` references both `memories(id, patient_id)` (L130-133) and `memory_media(id, memory_id, patient_id) on delete set null (media_id)` (L134-137).
  - `collection_items` references both `memory_collections(id, patient_id)` and `memories(id, patient_id)` with `on delete cascade` (L224-231).
- **Coupling & domain constraints:** `chk_memory_media_thumb_by_type` (L79-83) and `chk_memory_media_thumb_path_coupling` (L84-97) enforce audio vs image/video thumbnail invariants. `file_size_bytes` bounded to `1..52428800` (50 MB, L62-63).
- **Indexes:** Cover `(patient_id, approval_status)`, `(patient_id, category)`, `(memory_id, sort_order)`, partial unique `thumbnail_path`, partial pending/verifying cleanup index (L107-109), audit `(patient_id, created_at desc)`, `(target_type, target_id, created_at desc)`, and partial `batch_id`.
- **Triggers:** `set_updated_at()` attached to `memories`, `memory_media`, `memory_ai_suggestions`, and `memory_collections` (L242-260). `validate_approval_audit_insert()` (L288-348) validates `patient_id`, `memory_id`, `suggestion_id`, and `actor_id` at insert time without mutable `ON DELETE SET NULL` FKs. `prevent_audit_log_mutation()` (L351-364) blocks `UPDATE`/`DELETE` on `approval_audit_logs`.

### RLS & Privileges (`001` & `002`)
- RLS enabled on all 3 Phase 1 tables (`001` L145-147) and all 6 Phase 2 tables (`002` L401-406).
- Direct `INSERT` revoked from `anon, authenticated` on `memory_media` (L466), `memory_ai_suggestions` (L515), and `approval_audit_logs` (L547).
- Direct `DELETE` revoked from `anon, authenticated` on `memories` (L446) and `memory_media` (L504).
- `memories` `INSERT` policy (`memories_insert_authorised`, L417-428) forces `created_by = auth.uid()`, `approval_status = 'pending_review'`, `approved_by is null`, `approved_at is null`.
- `memories` `UPDATE` restricted to `approval_status = 'pending_review'` (L431-442) and column-level granted only for `(title, caption, story_text, category, event_date, people_notes, language)` (L452-461).
- `approval_audit_logs` has `REVOKE UPDATE, DELETE, TRUNCATE ... FROM anon, authenticated, service_role` (L546).
- Storage buckets `memory-originals` (50 MB, `public=false`) and `memory-thumbnails` (2 MB, `image/webp`, `public=false`) have `SELECT` only for `authenticated` via `storage_object_patient_id(name)` + `has_patient_access(...)` (L669-677); direct `INSERT`/`UPDATE`/`DELETE` policies are explicitly dropped (L680-682).

---

## 4. RLS and Authorization Audit

- Every route in `backend/app/api/v1/memories.py` uses `Depends(get_current_user)` (JWKS RS256/ES256 verification in `core/security.py` L23-78).
- Patient-scoped routes enforce `Depends(require_patient_access)` (`deps.py` L41-49) or `Depends(require_patient_owner)` (`deps.py` L52-66).
- Body-scoped routes (`POST /api/v1/memories` L43, `POST /api/v1/memories/upload-intent` L181) enforce `self._require_patient_access(user_id, patient_id)` inside `MemoryService` (`memory_service.py` L137, L280).
- Service-role client (`get_supabase_admin()`) never relies solely on RLS; `MemoryService` checks `PatientRepository.get_active_access` on every call and `003` RPCs re-verify `caregiver_patient_access` inside PostgreSQL.

---

## 5. RPC Contract Audit (`003_memory_approval_rpcs.sql`)

| Aspect | `rpc_set_memory_approval` | `rpc_review_suggestions` |
| --- | --- | --- |
| **Python → SQL Params** | `p_patient_id`, `p_memory_id`, `p_actor_id`, `p_actor_label`, `p_new_status`, `p_note` (`memory_repository.py` L260-270) — **exact match** | `p_patient_id`, `p_actor_id`, `p_actor_label`, `p_action`, `p_items` (`memory_repository.py` L284-293) — **exact match** |
| **NULL Validation** | Explicit `IS NULL` checks for UUIDs and `p_new_status` (`003` L31-37) | Explicit `IS NULL`, `IS DISTINCT FROM 'array'`, `jsonb_array_length = 0` (`003` L160-172) |
| **Role Enforcement** | `v_role <> 'owner'` -> `FORBIDDEN_PATIENT` (`003` L54-56) | `v_role not in ('owner', 'family')` -> `FORBIDDEN_PATIENT` (`003` L190-192) |
| **Locking & No-Op Guard** | `FOR UPDATE` (`003` L62); `v_prev_status = p_new_status` -> `INVALID_TRANSITION` (`003` L72-74) | `FOR UPDATE` (`003` L241); `v_sug.version <> v_expected_ver` -> `CONFLICT` (`003` L251); `v_prev_status = v_new_status` -> `INVALID_TRANSITION` (`003` L256) |
| **Audit Snapshot & Action** | Uses `'approve_memory'`, `'reject_memory'`, `'unpublish_memory'` (consistent with `002` L166-176) | Captures `v_prev_json := v_sug.suggestion_json` **before** `UPDATE ... RETURNING *` (`003` L260-319); writes `'before': v_prev_json`, `'after': v_updated_json` |
| **Bulk Contract** | N/A | `BulkSuggestionReviewRequest.validate_uniform_bulk_action` (`schemas/memory.py` L214-233) guarantees uniform `action` matching SQL `p_action` and rejects mixed-action batches with HTTP `422` |
| **`SECURITY DEFINER` & Grants** | `set search_path = pg_catalog, public`; `EXECUTE` granted only to `service_role` (`003` L20, L333-341) | `set search_path = pg_catalog, public`; `EXECUTE` granted only to `service_role` (`003` L138, L338-341) |

---

## 6. Backend Architecture Audit

- **Traceability:** Router (`memories.py`) → Dependencies (`deps.py`) → Service (`memory_service.py`) → Repository (`memory_repository.py`) → Supabase PostgREST / Storage / RPC.
- **Exception Mapping:** `AppError` (`core/errors.py`) maps domain errors to `{ "error": { "code", "message", "request_id" } }`. `MemoryService` maps RPC exceptions (`FORBIDDEN_PATIENT` → `403`, `CONFLICT` / `INVALID_TRANSITION` → `409`, `*_NOT_FOUND` → `404`, `INVALID_*` → `422`, other RPC failures → `500 APPROVAL_TRANSACTION_FAILED`) without leaking DB internals.
- **Minor TOCTOU Gap (LOW):** `MemoryRepository.update_memory` (`memory_repository.py` L78-86) does not include `.eq("approval_status", "pending_review")` in its `UPDATE` predicate; `MemoryService.update_draft_memory` checks `approval_status` beforehand (`memory_service.py` L198).

---

## 7. Media Upload Lifecycle Audit

1. `POST /api/v1/memories/upload-intent` validates patient access, draft status (`pending_review`), MIME hint, and size (`<= 50 MB`), inserts `pending` row, and signs upload URL (`upsert="false"`).
2. `POST .../confirm` atomically claims `pending -> verifying` (`claim_media_for_verification`, `memory_repository.py` L181-198), checks object size, downloads bytes, runs `verify_media_bytes` (`validation.py` L334-391):
   - Magic-byte signature check (`detect_signature`, L45-123).
   - Pillow `verify()` + `load()` + `MAX_IMAGE_PIXELS` (`25M`) + `MAX_IMAGE_DIMENSION` (`10000px`) (L142-197).
   - FFprobe with `-protocol_whitelist file`, explicit `-f <demuxer>` from `_DEMUXER_BY_MIME`, `-enable_drefs 0` for ISO BMFF, `shell=False`, `timeout=12s`, isolated `mkdtemp` cleaned in `finally` (L200-331, L368-391).
3. Thumbnail failures during `confirm` or `POST .../thumbnail/retry` (`thumbnails.py` L25-157) are isolated from original upload verification (`upload_status='uploaded'`, `thumbnail_status='failed'`).
4. `GET` endpoints attach short-lived (`900s`) signed read URLs via `_attach_signed_urls` (`memory_service.py` L96-129).
5. **Gap (MEDIUM):** No stale-`verifying` / stale-`pending` cleanup job exists yet to recover rows if the worker crashes mid-verification (though `idx_memory_media_pending_cleanup` exists in `002` L107-109).
6. **Gap (LOW):** In `confirm_media_upload` (`memory_service.py` L446-450), when `has_thumbnail=False` for image/video, `thumbnail_status` is set to `'failed'` rather than generating the thumbnail inline, requiring an extra `POST .../thumbnail/retry` call.

---

## 8. Memory Lifecycle Audit

| Workflow | Status | Notes |
| --- | --- | --- |
| Create draft memory | Implemented (Mock-tested, unverified live) | `POST /api/v1/memories` (`201`) |
| Edit draft metadata | Implemented (Mock-tested, unverified live) | `PATCH .../memories/{id}` (`pending_review` only; `409` otherwise) |
| Attach multiple media assets | Implemented (Mock-tested, unverified live) | `memory_media` 1-to-many with `sort_order` |
| Publish / Reject / Unpublish | Implemented (Mock-tested, unverified live) | Owner-only via `rpc_set_memory_approval` |
| Delete memory & media assets | Implemented (Mock-tested, unverified live) | Owner-only; `_delete_storage_assets_strict` deletes Storage before DB (`502` on Storage failure) |

---

## 9. Suggestion Approval Workflow Audit

| Workflow | Status | Notes |
| --- | --- | --- |
| Create AI suggestion | **Missing endpoint/pipeline** | `memory_ai_suggestions` table & `memory_curator.py` exist, but no Phase 2 curator trigger inserts rows yet |
| Single approve / reject / edit+approve | Implemented (Mock-tested, unverified live) | `POST .../suggestions/{id}/approve` & `/reject` via `rpc_review_suggestions` |
| Bulk approve / reject | Implemented (Mock-tested, unverified live) | `POST .../suggestions/bulk-review` with shared `batch_id` |
| Reject mixed-action batches | Implemented (Mock-tested) | `BulkSuggestionReviewRequest` validator returns `422` |
| Stale version & unauthorized role | Implemented (Mock-tested, unverified live) | `409 SUGGESTION_VERSION_CONFLICT`; `403 FORBIDDEN_PATIENT` |

---

## 10. Collection Workflow Audit

- `POST`, `GET`, `PATCH`, `DELETE` on `/api/v1/patients/{patient_id}/collections` and `POST`, `DELETE` on `.../items` are implemented in `memories.py` (L405-510), `memory_service.py` (L668-751), and `memory_repository.py` (L300-394).
- `DELETE /collections/{id}` enforces `require_patient_owner` (`403` for family). Cross-patient access is blocked via `require_patient_access` + `patient_id` scoping (`404`).

---

## 11. Frontend Integration Audit

- **Phase 1 works via API:** `frontend/src/lib/api/client.ts` (`apiRequest` with Supabase Bearer token) and `frontend/src/features/caregiver/patient-profile/usePatients.ts` (`usePatientsQuery`, `useCreatePatientMutation`, `useUpdatePatientMutation`) are wired to `/api/v1/patients`.
- **Phase 2 is NOT wired (HIGH):**
  - `MemoryLibraryPage.tsx` (L21, L135-173): Uses `useAppContext().memories` (`SAMPLE_MEMORIES`) and a `"Simulate Upload"` modal.
  - `MemoryReviewPage.tsx` (L20, L49-63): Uses `updateMemoryStatus` in React state instead of backend approval/suggestion endpoints.
  - `MemoryViewerPage.tsx` (L16, L21-23): Uses `SAMPLE_MEMORIES` and static Unsplash URLs.
  - `frontend/src/types/index.ts` (L54-73): `MemoryItem` schema mismatches backend `MemoryRead` / `MemoryMediaRead` (missing `media[]`, `signed_url`, `thumbnail_url`, `upload_status`, `thumbnail_status`, `SuggestionRead`).
  - No React Query hooks exist yet for memories, media upload-intent/PUT/confirm, suggestions, or collections.

---

## 12. Test Results

- **Backend (`& "backend\.venv\Scripts\python.exe" -m pytest -v`):** **32 passed, 1 skipped, 0 failed** (`6 warnings` from `HTTP_422_UNPROCESSABLE_ENTITY` deprecation).
  - `test_auth_and_patients.py`: 7 passed
  - `test_health.py`: 1 passed
  - `test_media_validation.py`: 7 passed (unit tests with real Pillow/FFprobe checks and mocked subprocess error paths)
  - `test_memories_api.py`: 5 passed (FastAPI `TestClient` with `InMemoryPatientRepo` & `InMemoryMemoryApiRepo`)
  - `test_memory_foundation.py`: 8 passed (service tests with `InMemoryMemoryRepo` & `InMemoryPatientAccessRepo`)
  - `test_migration_003_rpc_contract.py`: 4 passed (static SQL source assertions)
  - `test_rls_direct.py`: 1 skipped (requires live Supabase env vars)
- **Frontend (`npm test` / `vitest run`):** **7 passed, 0 failed** (`router.test.tsx`: 4 passed; `RequireCaregiver.test.tsx`: 3 passed). No Phase 2 memory/upload/review frontend tests exist.

---

## 13. Security Findings

| Severity | Finding | Location | Recommendation |
| --- | --- | --- | --- |
| **HIGH** | Migrations `002` & `003` unapplied; live RLS, RPC transaction rollback, and Storage bucket policies unverified | `002_memories_media_and_approvals.sql`, `003_memory_approval_rpcs.sql`, `test_rls_direct.py` | Apply `002` & `003` to staging Supabase and run live RLS/RPC/Storage integration tests |
| **HIGH** | Frontend Memory Library, Review, and Viewer still use `SAMPLE_MEMORIES` and simulated upload/approval | `MemoryLibraryPage.tsx` L21/L135, `MemoryReviewPage.tsx` L20/L49, `MemoryViewerPage.tsx` L16 | Replace `SAMPLE_MEMORIES` flows with React Query hooks calling `/api/v1/memories*` & signed URLs |
| **MEDIUM** | No stale `pending`/`verifying` cleanup worker; crashed confirmations leave `memory_media` stuck in `verifying` | `memory_service.py` L349, `002` L107 | Add scheduled/background cleanup for `verifying_started_at` older than threshold |
| **MEDIUM** | `create_signed_upload_url(path, options={"upsert": "false"})` kwargs untested against live `storage3` client | `memory_repository.py` L401-403 | Verify exact `storage3` method signature against live Supabase Storage |
| **LOW** | Minor TOCTOU window in `MemoryRepository.update_memory` (doesn't filter `approval_status = 'pending_review'` in `UPDATE`) | `memory_repository.py` L78-86, `memory_service.py` L198 | Add `.eq("approval_status", "pending_review")` in `MemoryRepository.update_memory` |
| **LOW** | `confirm_media_upload` sets `thumbnail_status='failed'` when `has_thumbnail=False` instead of generating thumbnail inline | `memory_service.py` L446-450 | Optionally invoke `generate_webp_thumbnail` during `confirm` for images/videos |
| **INFO** | `HTTP_422_UNPROCESSABLE_ENTITY` deprecation warnings | `backend/app/core/errors.py` L53 | Update to `status.HTTP_422_UNPROCESSABLE_CONTENT` |

---

## 14. Missing Implementation

1. Frontend Phase 2 integration (`useMemories` / `useSuggestions` / `useCollections` React Query hooks, real file upload flow, `MemoryRead`/`MemoryMediaRead` TypeScript types).
2. Live Supabase integration test suite for Phase 2 (RPC atomicity/rollback, `storage.objects` RLS, signed upload/read URLs).
3. AI Suggestion generation trigger/endpoint wiring `backend/app/agents/memory_curator.py` to `memory_ai_suggestions`.
4. Stale `pending`/`verifying` media cleanup job.

---

## 15. External Dependencies & Environment Prerequisites

- Live Supabase project with PostgreSQL 17, Auth, and Storage enabled.
- `ffmpeg` and `ffprobe` on runtime `PATH` (verified present locally via WinGet).
- Python 3.12 venv with `backend/requirements.txt` (`fastapi`, `supabase`, `PyJWT[crypto]`, `Pillow`, `pytest`).
- Node.js + npm dependencies in `frontend/package.json`.

---

## 16. Prioritized Correction Plan

1. **P0:** Apply `002_memories_media_and_approvals.sql` and `003_memory_approval_rpcs.sql` to the staging Supabase database and run live PostgreSQL/Storage integration tests (verifying RPC rollback, RLS, and `storage3` signed upload/read URLs).
2. **P1:** Update `frontend/src/types/index.ts` and wire `MemoryLibraryPage.tsx`, `MemoryReviewPage.tsx`, and `MemoryViewerPage.tsx` to the Phase 2 FastAPI endpoints via React Query.
3. **P2:** Add stale-`verifying` media cleanup and wire the `memory_curator.py` suggestion generation flow.
4. **P3:** Add `.eq("approval_status", "pending_review")` to `MemoryRepository.update_memory` and update `HTTP_422_UNPROCESSABLE_ENTITY` in `errors.py`.

---

## 17. Final Readiness Verdicts

- **Overall Phase 2 Verdict:** **GO WITH CONDITIONS**
- **Database Readiness:** **GO WITH CONDITIONS** (SQL & RPCs are sound; unapplied to live Supabase)
- **Backend Readiness:** **GO WITH CONDITIONS** (All endpoints, services, and error handling complete; live `storage3` & RPC integration unverified)
- **Frontend Readiness:** **NO-GO** (Phase 2 pages still use `SAMPLE_MEMORIES` and simulated upload/approval)
- **Media Pipeline Readiness:** **GO WITH CONDITIONS** (Validation & WebP thumbnails hardened; stale-`verifying` cleanup missing and live Storage IO unverified)
- **Security Readiness:** **GO WITH CONDITIONS** (Strong defense-in-depth & RPC hardening; live RLS/RPC execution unverified)
- **Testing Readiness:** **GO WITH CONDITIONS** (32/32 local backend & 7/7 frontend tests pass; 1 live RLS test skipped, Phase 2 DB/Storage mocked)
