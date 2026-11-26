# MemoryBridge — Phase 2 Memory Library Frontend Integration Plan

**Type:** Read-Only Pre-Implementation Audit & Integration Plan (No project source files modified)  
**Date:** 2026-11-26  

---

## 1. Current Frontend Architecture

- **Stack:** React `18.3.1`, TypeScript `~5.6.2`, Vite `5.4.11`, React Router `6.28.0`, TanStack React Query `^5.61.5`, Supabase JS `^2.46.1`, Zod `^3.23.8`, Vitest `2.1.5` (`frontend/package.json`).
- **Providers (`frontend/src/app/providers.tsx`):**
  - `QueryClientProvider` (`staleTime: 30_000`, `retry: 1`, L8-15).
  - `AuthProvider` (`frontend/src/features/auth/AuthProvider.tsx`): manages Supabase `session`, `user`, `caregiver` (`/api/v1/me`), `signIn`, `signUp`, `signOut`.
  - `AppContext`: holds `language`, `patients` (`SAMPLE_PATIENTS`), `selectedPatientId` (defaults to `'pat-1'`), `memories` (`SAMPLE_MEMORIES`), and `updateMemoryStatus`.
- **API Client (`frontend/src/lib/api/client.ts`):**
  - `apiRequest<T>(path, init)` fetches `supabase.auth.getSession()`, injects `Authorization: Bearer <access_token>` and `Content-Type: application/json`, signs out on `401`, and throws `ApiError(status, code, message, requestId)` parsed from `{ error: { code, message, request_id } }`.
- **Phase 1 Pattern (`frontend/src/features/caregiver/patient-profile/usePatients.ts`):**
  - Uses `useQuery` (`enabled: Boolean(user)`), `useMutation`, and `queryClient.invalidateQueries` with `apiRequest`.

---

## 2. Current Memory Library Behavior

Inspected `frontend/src/features/caregiver/memory-library/MemoryLibraryPage.tsx` (L1-176) and its imported components (`AsyncStateBar.tsx`, `Badge.tsx`, `Button.tsx`, `Card.tsx`, `EmptyState.tsx`, `Modal.tsx`, `useAsyncDemo.ts`):

- **Component Hierarchy:** `CaregiverLayout` → `MemoryLibraryPage` → header (`AsyncStateBar` + `"Upload memory"` button) → category filter pills (`All`, `Family`, `Celebration`, `Travel`, `Daily life`) → 3-column `Card` grid → `"Upload Personal Memory"` `Modal`.
- **Data Loading:** Reads `memories` and `selectedPatient` from `useAppContext()` (`SAMPLE_MEMORIES`), filtered client-side by `m.patientId === selectedPatient.id` and `categoryFilter` (L27-31). No backend API calls are made.
- **Card Rendering:** Renders `memory.imageUrl` (`<img>`), category & approval `Badge` (`pending_review` vs `Approved`), `memory.title`, `memory.caption`, and a `<Link to="/caregiver/memories/${memory.id}">` button (L99-130).
- **Upload Modal:** Single text input (`"Optional caregiver note"`) + `"Simulate Upload"` submit button that closes the modal and sets `uploadSuccess = true` (`"Sample upload queued!..."`, L61-63, L135-173). No file input, no media type selector, no real upload.
- **Functional vs Simulated:** Category filter pills and navigation links work locally; `AsyncStateBar`, `memories` list, and `"Simulate Upload"` are simulated. Search, sorting, collections UI, and delete/retry buttons do not exist on `MemoryLibraryPage` yet.

---

## 3. Backend Endpoint Inventory (Memory Library Scope)

All endpoints are in `backend/app/api/v1/memories.py` (mounted under `/api/v1` via `router.py`), require `Authorization: Bearer <jwt>` (`get_current_user`), and enforce `require_patient_access` / `require_patient_owner`.

| Method | Endpoint | Auth / Role | Request | Response Schema | Errors | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| `POST` | `/api/v1/memories` | `Bearer` + patient access | `MemoryCreate` | `MemoryRead` (`201`) | `401, 404, 422` | Create `pending_review` draft memory |
| `GET` | `/api/v1/patients/{patient_id}/memories` | `Bearer` + patient access | Query: `category?`, `approval_status?` | `list[MemoryRead]` (`200`) | `401, 404, 422` | List memories with media & signed URLs |
| `GET` | `/api/v1/patients/{patient_id}/memories/{memory_id}` | `Bearer` + patient access | Path params | `MemoryRead` (`200`) | `401, 404` | Get single memory + media + signed URLs |
| `PATCH` | `/api/v1/patients/{patient_id}/memories/{memory_id}` | `Bearer` + patient access | `MemoryUpdate` | `MemoryRead` (`200`) | `401, 404, 409, 422` | Edit draft (`pending_review` only) |
| `DELETE` | `/api/v1/patients/{patient_id}/memories/{memory_id}` | `Bearer` + **owner** | Path params | `204 No Content` | `401, 403, 404, 502` | Delete Storage objects then memory row |
| `POST` | `/api/v1/memories/upload-intent` | `Bearer` + patient access | `UploadIntentRequest` | `UploadIntentResponse` (`201`) | `401, 404, 409, 422` | Create `pending` media row + signed upload URL |
| `POST` | `/api/v1/patients/{patient_id}/memories/{memory_id}/media/{media_id}/confirm` | `Bearer` + patient access | `UploadConfirmRequest` (`{ has_thumbnail }`) | `UploadConfirmResponse` (`200`) | `401, 404, 409, 422, 500` | Claim `verifying`, validate bytes/signature, update status |
| `GET` | `/api/v1/patients/{patient_id}/memories/{memory_id}/media/{media_id}` | `Bearer` + patient access | Path params | `MemoryMediaRead` (`200`) | `401, 404` | Get media metadata + signed read URLs |
| `PATCH` | `/api/v1/patients/{patient_id}/memories/{memory_id}/media/{media_id}` | `Bearer` + patient access | `MemoryMediaMetadataUpdate` | `MemoryMediaRead` (`200`) | `401, 404, 409, 422` | Update `alt_text` / `sort_order` (draft memory only) |
| `POST` | `/api/v1/patients/{patient_id}/memories/{memory_id}/media/{media_id}/thumbnail/retry` | `Bearer` + patient access | Path params | `MemoryMediaRead` (`200`) | `401, 404, 409, 422, 500` | Generate & upload WebP thumbnail |
| `DELETE` | `/api/v1/patients/{patient_id}/memories/{memory_id}/media/{media_id}` | `Bearer` + **owner** | Path params | `204 No Content` | `401, 403, 404, 502` | Delete Storage objects then media row |
| `POST` | `/api/v1/patients/{patient_id}/collections` | `Bearer` + patient access | `CollectionCreate` | `CollectionRead` (`201`) | `401, 404, 422` | Create collection |
| `GET` | `/api/v1/patients/{patient_id}/collections` | `Bearer` + patient access | Path param | `list[CollectionRead]` (`200`) | `401, 404` | List patient collections |
| `PATCH` | `/api/v1/patients/{patient_id}/collections/{collection_id}` | `Bearer` + patient access | `CollectionUpdate` | `CollectionRead` (`200`) | `401, 404, 422` | Update collection |
| `DELETE` | `/api/v1/patients/{patient_id}/collections/{collection_id}` | `Bearer` + **owner** | Path params | `204 No Content` | `401, 403, 404` | Delete collection |
| `POST` | `/api/v1/patients/{patient_id}/collections/{collection_id}/items` | `Bearer` + patient access | `CollectionItemCreate` | `CollectionItemRead` (`201`) | `401, 404, 422` | Add memory to collection |
| `DELETE` | `/api/v1/patients/{patient_id}/collections/{collection_id}/items/{memory_id}` | `Bearer` + patient access | Path params | `204 No Content` | `401, 404` | Remove memory from collection |

---

## 4. Frontend-to-Backend Mapping

| Operation | Existing UI Component | Backend Endpoint | Proposed Hook | Status |
| --- | --- | --- | --- | --- |
| Load memories | `MemoryLibraryPage` | `GET /api/v1/patients/{patient_id}/memories` | `useMemoriesQuery(patientId, filters)` | Simulated (`SAMPLE_MEMORIES`) |
| Load single memory | `MemoryReviewPage` | `GET /api/v1/patients/{patient_id}/memories/{memory_id}` | `useMemoryQuery(patientId, memoryId)` | Simulated |
| Create draft memory | Upload `Modal` in `MemoryLibraryPage` | `POST /api/v1/memories` | `useCreateMemoryMutation()` | Simulated (`Simulate Upload`) |
| Edit draft metadata | `MemoryReviewPage` (draft fields) | `PATCH /api/v1/patients/{patient_id}/memories/{memory_id}` | `useUpdateMemoryMutation(patientId)` | Simulated |
| Upload image / video / audio | Upload `Modal` in `MemoryLibraryPage` | `POST /api/v1/memories/upload-intent` + direct `PUT` to `upload_url` | `useMediaUpload(patientId)` | Missing |
| Confirm media upload | Upload `Modal` in `MemoryLibraryPage` | `POST .../media/{media_id}/confirm` | `useMediaUpload(patientId)` | Missing |
| Retry thumbnail | Card / detail retry action | `POST .../media/{media_id}/thumbnail/retry` | `useRetryThumbnailMutation(patientId)` | Missing |
| Delete media | Detail / media item action | `DELETE .../media/{media_id}` | `useDeleteMediaMutation(patientId)` | Missing |
| Delete memory | Card / detail delete action | `DELETE .../memories/{memory_id}` | `useDeleteMemoryMutation(patientId)` | Missing |
| Collections & items | Not yet in UI | `GET/POST/PATCH/DELETE .../collections*` | `useCollectionsQuery` / mutations | Backend ready, UI missing |

*(Note: Backend has no separate server-side search or sort query params on `GET /memories` beyond `category` and `approval_status`; client-side search/sort can filter the returned `MemoryRead[]`.)*

---

## 5. TypeScript Contract Differences

Backend schemas (`backend/app/schemas/memory.py`) vs `frontend/src/types/index.ts`:

- **Naming & Shape:** Frontend `MemoryItem` (L54-73) uses camelCase (`patientId`, `mediaType`, `eventDate`, `imageUrl`, `altText`, `approvalStatus`), whereas backend `MemoryRead` (L80-96) uses snake_case (`patient_id`, `event_date`, `approval_status`, `approved_by`, `approved_at`, `created_by`, `created_at`, `updated_at`) and nests `media: MemoryMediaRead[]` instead of top-level `mediaType` / `imageUrl` / `altText`.
- **`MediaType`:** Frontend allows `'image' | 'audio' | 'video' | 'story'`; backend `MediaType` is `'image' | 'video' | 'audio'` (a text-only story is a `MemoryRead` with `story_text` and `media: []`).
- **Missing Frontend Types:** `MemoryCreate`, `MemoryUpdate`, `MemoryMediaRead` (`id`, `memory_id`, `patient_id`, `media_type`, `original_filename`, `mime_type`, `file_size_bytes`, `upload_status`, `thumbnail_status`, `alt_text`, `sort_order`, `metadata`, `signed_url`, `thumbnail_url`, `created_at`, `updated_at`), `UploadIntentRequest`, `UploadIntentResponse`, `UploadConfirmRequest`, `UploadConfirmResponse`, `CollectionRead`, `CollectionCreate`, `CollectionUpdate`, `CollectionItemCreate`, `CollectionItemRead`.

---

## 6. Real Upload Architecture

1. **File Selection & Client Pre-Check:** User picks `File` (`image/*`, `video/*`, `audio/*`) in the upload modal. Frontend checks `file.size > 0 && file.size <= 52_428_800` (50 MB) and supported MIME hint before any network call.
2. **Create Draft Memory (if new):** `POST /api/v1/memories` with `{ patient_id, title, caption, category, language }` → returns `MemoryRead` (`id`).
3. **Request Upload Intent:** `POST /api/v1/memories/upload-intent` with `{ patient_id, memory_id, media_type, original_filename, mime_type_hint, file_size_hint }` → returns `UploadIntentResponse` (`media_id`, `upload_url`, `upload_status: "pending"`, `thumbnail_status`).
4. **Direct Upload to Supabase Storage:** `PUT` (or `XMLHttpRequest` for upload progress events + `abort()` cancellation) directly to `upload_url` with `Content-Type: file.type`. **No Supabase service-role key is ever used or exposed in the frontend.**
5. **Confirm Upload:** `POST /api/v1/patients/{patient_id}/memories/{memory_id}/media/{media_id}/confirm` with `{ has_thumbnail: false }` → backend atomically claims `verifying`, verifies bytes/signature, and returns `UploadConfirmResponse` (`media`, `thumbnail_verified`).
6. **Thumbnail Generation / Retry:** If `media.thumbnail_status === 'failed'` (for `image`/`video`), frontend can call `POST .../thumbnail/retry` (or surface a non-blocking retry button while keeping the verified original visible).
7. **Refresh & Display:** Invalidate `['memories', patientId]` so `MemoryLibraryPage` renders `media[0].thumbnail_url ?? media[0].signed_url`.
8. **Failure & Retry:**
   - Pre-upload or `PUT` failure: allow retry/abort without leaving orphan `uploaded` state.
   - `422 UPLOAD_VERIFICATION_FAILED`: display backend `ApiError.message` and require selecting a valid file.
   - `409 INVALID_UPLOAD_STATE`: refresh memory query to show current server state.

---

## 7. React Query Architecture

Proposed modular structure under `frontend/src/features/caregiver/memory-library/`:
- `memoryTypes.ts`: TypeScript interfaces matching `backend/app/schemas/memory.py`.
- `memoryApi.ts`: Thin wrappers around `apiRequest` + direct `PUT`/XHR upload to `upload_url`.
- `useMemories.ts`: `useMemoriesQuery(patientId, filters)` and `useMemoryQuery(patientId, memoryId)`.
- `useMemoryMutations.ts`: `useCreateMemoryMutation`, `useUpdateMemoryMutation`, `useDeleteMemoryMutation`, `useDeleteMediaMutation`, `useRetryThumbnailMutation`.
- `useMediaUpload.ts`: Orchestrates draft creation → `upload-intent` → Storage `PUT` (progress/abort) → `confirm` → optional `thumbnail/retry`, with per-step status (`idle | creating | uploading | confirming | done | error`).

**Cache & Auth Conventions:**
- **Query Keys:** `['memories', patientId, { category, approval_status }]` and `['memory', patientId, memoryId]`, isolated per `patientId` and `enabled: Boolean(user && patientId)`.
- **Invalidation:** All mutations invalidate `['memories', patientId]` (and `['memory', patientId, memoryId]` when applicable).
- **Signed URLs:** Backend signs read URLs for `900s`; `staleTime: 30_000` (existing `QueryClient` default) + `refetchOnWindowFocus` keeps signed URLs fresh.
- **Auth:** `apiRequest` attaches the Supabase JWT and calls `supabase.auth.signOut()` on `401`.

---

## 8. Authentication and Patient-Context Findings

- **CRITICAL / HIGH Integration Bug Found:** In `frontend/src/app/providers.tsx` (L38), `selectedPatientId` initializes to `SAMPLE_PATIENTS[0].id` (`'pat-1'`). In `frontend/src/components/layout/CaregiverLayout.tsx` (L162), the `<select>` visually falls back to `apiPatients[0].id` when `selectedPatientId` is not in `apiPatients`, **without updating `AppContext.selectedPatientId`**. If `MemoryLibraryPage` uses `selectedPatient.id` from `useAppContext()`, it will pass `'pat-1'` (invalid UUID) to `/api/v1/patients/{patient_id}/memories` and fail with `404`/`422` until the user manually switches patients!
- **Resolution:** Introduce an `activePatientId` resolution helper (`user && apiPatients?.length ? (apiPatients.some(p => p.id === selectedPatientId) ? selectedPatientId : apiPatients[0].id) : null`) or sync `selectedPatientId` in `CaregiverLayout` / `AppProviders` when `apiPatients` loads.
- **Token Expiry:** `apiRequest` handles `401` by signing out, which triggers `RequireCaregiver` to redirect to `/login`.

---

## 9. Missing Functionality

- Backend migrations `002` and `003` are not yet applied to live Supabase.
- No React Query hooks, API client functions, or TypeScript DTOs for memories/media/collections exist in `frontend/src/`.
- `MemoryLibraryPage.tsx` upload modal lacks file picker, media type, title/category inputs, progress bar, and error display.
- No delete memory/media or thumbnail retry controls exist in the UI yet.

---

## 10. Prioritized Implementation Stages (Preserving Existing Design)

1. **Stage 1 — TypeScript API Types (`memoryTypes.ts`):** Define `MemoryRead`, `MemoryMediaRead`, `MemoryCreate`, `MemoryUpdate`, `UploadIntentRequest/Response`, `UploadConfirmResponse`, `CollectionRead` matching `schemas/memory.py`. *Depends on:* none. *Criteria:* `tsc -b` passes.
2. **Stage 2 — Memory API Client (`memoryApi.ts`):** Implement `fetchMemories`, `fetchMemory`, `createMemory`, `updateMemory`, `deleteMemory`, `createUploadIntent`, `uploadFileToSignedUrl`, `confirmMediaUpload`, `retryThumbnail`, `deleteMedia`. *Depends on:* Stage 1, `apiRequest`. *Criteria:* unit-tested with mocked `fetch`.
3. **Stage 3 — Active Patient Resolution + React Query Hooks (`useMemories.ts`, `useMemoryMutations.ts`, `useMediaUpload.ts`):** Fix `pat-1` fallback when `apiPatients` is loaded; isolate cache by `patientId`. *Depends on:* Stage 2. *Criteria:* hook tests pass.
4. **Stage 4 — Connect Read Operations (`MemoryLibraryPage.tsx`):** Replace `useAppContext().memories` with `useMemoriesQuery(activePatientId, { category })`, map `media[0]?.thumbnail_url ?? media[0]?.signed_url`, and wire real `isLoading`/`isError` states to existing `AsyncLoadingBlock`/`AsyncErrorBlock`/`EmptyState` without changing visual layout. *Depends on:* Stage 3.
5. **Stage 5 — Connect Draft Creation & Editing:** Wire upload modal fields (title, caption, category) to `useCreateMemoryMutation`. *Depends on:* Stage 4.
6. **Stage 6 — Real Media Upload Integration:** Add `<input type="file">`, size/MIME validation, upload progress, and `useMediaUpload` (`upload-intent` → Storage `PUT` → `confirm`) inside the existing upload `Modal`. *Depends on:* Stage 5.
7. **Stage 7 — Delete & Thumbnail Retry Operations:** Add owner-safe delete & thumbnail-retry actions with `403`/`502` error feedback. *Depends on:* Stage 4 & 6.
8. **Stage 8 — Testing & Regression Verification:** Add Vitest + Testing Library tests for `MemoryLibraryPage`, upload flow, patient switching, and error states; run `npm test`, `npm run build`, and `pytest -v`.

---

## 11. Testing Strategy

- **Frontend Unit & Component Tests (Vitest + React Testing Library):**
  - Mock `apiRequest` and Storage `PUT` to test `MemoryLibraryPage` loading/empty/error states, category filtering, active patient switching (`apiPatients[0].id` resolution, not `'pat-1'`), full upload sequence (`POST /memories` → `upload-intent` → `PUT` → `confirm`), `422`/`409`/`403`/`502` error handling, thumbnail retry, and delete invalidation.
- **Live Integration Verification (after Migrations `002` & `003` are applied):**
  - Verify real Supabase signed upload `PUT` from browser/Vite origin (CORS + `upsert=false`), FFprobe/Pillow confirmation, and signed read URL rendering.

---

## 12. Risks and Dependencies

- **Unapplied Migrations (`002` & `003`):** Live API calls from the frontend will fail until `002` and `003` are applied to Supabase.
- **Supabase Storage CORS:** Direct browser `PUT` to `upload_url` requires Supabase Storage CORS to allow the frontend origin (`http://localhost:5173`).
- **`pat-1` Default Patient ID Mismatch:** Must be resolved in Stage 3 before any Memory Library query runs.
- **Role Visibility:** Backend restricts `DELETE` to `owner` (`403` for `family`), so UI must handle `403 FORBIDDEN_PATIENT` gracefully.

---

### Audit Sign-Off Summary

- **Exact Files Inspected:** `frontend/package.json`, `frontend/src/app/providers.tsx`, `frontend/src/app/router.tsx`, `frontend/src/lib/api/client.ts`, `frontend/src/types/index.ts`, `frontend/src/data/sampleData.ts`, `frontend/src/features/auth/AuthProvider.tsx`, `frontend/src/features/caregiver/patient-profile/usePatients.ts`, `frontend/src/features/caregiver/patient-profile/PatientProfilePage.tsx`, `frontend/src/features/caregiver/memory-library/MemoryLibraryPage.tsx`, `frontend/src/features/caregiver/memory-review/MemoryReviewPage.tsx`, `frontend/src/features/patient/memory-viewer/MemoryViewerPage.tsx`, `frontend/src/components/layout/CaregiverLayout.tsx`, `frontend/src/components/ui/AsyncStateBar.tsx`, `frontend/src/components/ui/Modal.tsx`, `backend/app/api/v1/memories.py`, `backend/app/api/deps.py`, `backend/app/schemas/memory.py`, `backend/app/services/memory_service.py`, `backend/app/repositories/memory_repository.py`.
- **Exact API Endpoints Found:** 17 Memory Library/Media/Collection endpoints in `backend/app/api/v1/memories.py` (plus 7 approval/suggestion endpoints).
- **Missing or Incomplete Functionality:** Frontend Memory Library API types/client/hooks, real file upload flow, `activePatientId` sync from `apiPatients`, thumbnail retry/delete UI, and live-applied Migrations `002` & `003`.
- **Recommended First Implementation Task:** **Stage 1 + Active Patient Resolution** — create `frontend/src/features/caregiver/memory-library/memoryTypes.ts` matching `backend/app/schemas/memory.py` and fix `activePatientId` resolution so authenticated sessions never send `'pat-1'` to `/api/v1/patients/{patient_id}/memories`.
