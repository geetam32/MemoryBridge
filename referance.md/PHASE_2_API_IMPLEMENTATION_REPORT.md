# MemoryBridge — Phase 2 API Implementation Report

## 1. All Endpoints and HTTP Methods

All Phase 2 endpoints are mounted under `/api/v1` via [router.py](file:///F:/Projects/MemoryBridge-main/backend/app/api/v1/router.py) and implemented in [memories.py](file:///F:/Projects/MemoryBridge-main/backend/app/api/v1/memories.py).

| Area | Method | Path | Status | Summary |
| --- | --- | --- | --- | --- |
| Memories | `POST` | `/api/v1/memories` | `201` | Create draft memory (`pending_review`) |
| Memories | `GET` | `/api/v1/patients/{patient_id}/memories` | `200` | List patient memories (optional `category`, `approval_status` filters) |
| Memories | `GET` | `/api/v1/patients/{patient_id}/memories/{memory_id}` | `200` | Get memory with media & signed read URLs |
| Memories | `PATCH` | `/api/v1/patients/{patient_id}/memories/{memory_id}` | `200` | Update draft memory (`pending_review` only) |
| Approvals | `POST` | `/api/v1/patients/{patient_id}/memories/{memory_id}/approve` | `200` | Publish/approve memory (`owner` only, atomic audit) |
| Approvals | `POST` | `/api/v1/patients/{patient_id}/memories/{memory_id}/reject` | `200` | Reject memory (`owner` only, atomic audit) |
| Approvals | `POST` | `/api/v1/patients/{patient_id}/memories/{memory_id}/unpublish` | `200` | Return memory to `pending_review` (`owner` only, atomic audit) |
| Memories | `DELETE` | `/api/v1/patients/{patient_id}/memories/{memory_id}` | `204` | Delete memory after strict Storage asset cleanup (`owner` only) |
| Media | `POST` | `/api/v1/memories/upload-intent` | `201` | Create `pending` media row + signed Storage upload URL |
| Media | `POST` | `/api/v1/patients/{patient_id}/memories/{memory_id}/media/{media_id}/confirm` | `200` | Atomic `pending`→`verifying` claim, verify bytes, generate thumbnail |
| Media | `GET` | `/api/v1/patients/{patient_id}/memories/{memory_id}/media/{media_id}` | `200` | Get media metadata with signed read URLs |
| Media | `PATCH` | `/api/v1/patients/{patient_id}/memories/{memory_id}/media/{media_id}` | `200` | Update `alt_text` / `sort_order` |
| Media | `POST` | `/api/v1/patients/{patient_id}/memories/{memory_id}/media/{media_id}/thumbnail/retry` | `200` | Retry thumbnail generation for `failed` / `pending` image or video |
| Media | `DELETE` | `/api/v1/patients/{patient_id}/memories/{memory_id}/media/{media_id}` | `204` | Delete media after strict Storage asset cleanup (`owner` only) |
| Suggestions | `GET` | `/api/v1/patients/{patient_id}/memories/{memory_id}/suggestions` | `200` | List AI suggestions for a memory |
| Suggestions | `POST` | `/api/v1/patients/{patient_id}/suggestions/{suggestion_id}/approve` | `200` | Approve AI suggestion (`version` lock + atomic audit) |
| Suggestions | `POST` | `/api/v1/patients/{patient_id}/suggestions/{suggestion_id}/reject` | `200` | Reject AI suggestion (`version` lock + atomic audit) |
| Suggestions | `POST` | `/api/v1/patients/{patient_id}/suggestions/bulk-review` | `200` | Bulk approve/reject suggestions with shared `batch_id` & atomic audit |
| Collections | `POST` | `/api/v1/patients/{patient_id}/collections` | `201` | Create patient collection |
| Collections | `GET` | `/api/v1/patients/{patient_id}/collections` | `200` | List patient collections |
| Collections | `PATCH` | `/api/v1/patients/{patient_id}/collections/{collection_id}` | `200` | Update collection metadata |
| Collections | `DELETE` | `/api/v1/patients/{patient_id}/collections/{collection_id}` | `204` | Delete collection (`owner` only) |
| Collections | `POST` | `/api/v1/patients/{patient_id}/collections/{collection_id}/items` | `201` | Add memory to collection |
| Collections | `DELETE` | `/api/v1/patients/{patient_id}/collections/{collection_id}/items/{memory_id}` | `204` | Remove memory from collection |

---

## 2. Request and Response Schemas

Defined in [memory.py](file:///F:/Projects/MemoryBridge-main/backend/app/schemas/memory.py):

- **Memories:** `MemoryCreate`, `MemoryUpdate`, `MemoryApprovalRequest` (`note: str | None`), `MemoryRead` (includes `media: list[MemoryMediaRead]`).
- **Media:** `UploadIntentRequest`, `UploadIntentResponse`, `UploadConfirmResponse`, `MemoryMediaUpdate`, `MemoryMediaRead` (includes `signed_url` and `thumbnail_signed_url`).
- **AI Suggestions:** `SuggestionRead`, `SuggestionSingleReviewRequest` (`version`, optional `edited_value`, `note`), `SuggestionReviewItem` (`suggestion_id`, `action`, `version`, optional `edited_value`, `note`), `BulkSuggestionReviewRequest` (`items: list[SuggestionReviewItem]` with `min_length=1, max_length=100`).
- **Collections:** `CollectionCreate`, `CollectionUpdate`, `CollectionRead`, `CollectionItemCreate`, `CollectionItemRead`.

---

## 3. Authorization Rules

- Every endpoint requires a valid Bearer JWT via `get_current_user` in [deps.py](file:///F:/Projects/MemoryBridge-main/backend/app/api/deps.py) (missing/invalid tokens return `401`).
- Patient-scoped routes enforce `require_patient_access` (`owner` or `family` in `patient_access`, otherwise `404 PATIENT_NOT_FOUND` to avoid leaking patient existence).
- Body-scoped routes (`POST /api/v1/memories` and `POST /api/v1/memories/upload-intent`) enforce patient access inside `MemoryService` via `PatientRepository.get_access_role` (`404 PATIENT_NOT_FOUND` on unauthorized `patient_id`).
- **Owner-only operations** enforce `require_patient_owner` (`403 OWNER_REQUIRED` for `family` users):
  - `POST .../approve`, `POST .../reject`, `POST .../unpublish`
  - `DELETE .../memories/{memory_id}`
  - `DELETE .../media/{media_id}`
  - `DELETE .../collections/{collection_id}`
- **Draft-only editing:** `PATCH /api/v1/patients/{patient_id}/memories/{memory_id}` rejects non-`pending_review` memories with `409 MEMORY_NOT_EDITABLE`.

---

## 4. Upload Lifecycle

1. **Intent (`POST /api/v1/memories/upload-intent`):** Verifies patient access and memory ownership, validates MIME type (`ALLOWED_MIME_TYPES_BY_MEDIA_TYPE`) and size (`MAX_ORIGINAL_BYTES`), creates a `memory_media` row with `upload_status='pending'` and `thumbnail_status='pending'` (or `'not_applicable'` for `audio`), and returns a signed upload URL for the `memory-originals` bucket.
2. **Confirm (`POST .../media/{media_id}/confirm`):**
   - Atomically claims the row via `claim_media_for_verification` (`upload_status: 'pending' -> 'verifying'`, setting `verifying_started_at`). Concurrent or duplicate calls receive `409 UPLOAD_ALREADY_CONFIRMED`.
   - Checks Storage object existence and size (`get_object_size`) before downloading.
   - Downloads bytes and runs `verify_media_bytes` (magic-byte signature, Pillow dimension/pixel checks for images, explicit-demuxer FFprobe with `-protocol_whitelist file` and `-enable_drefs 0` for ISO BMFF audio/video).
   - Generates a WebP thumbnail (for `image` and `video`) via `generate_webp_thumbnail` and uploads it to `memory-thumbnails`. Thumbnail failure does not fail media confirmation: `upload_status` still becomes `'uploaded'`, while `thumbnail_status` is set to `'failed'` (with retry supported via `POST .../thumbnail/retry`).
   - Finalizes `memory_media` using `update_media_fields_if_status(..., expected_upload_status='verifying')`. Validation failures mark `upload_status='failed'`.

---

## 5. Approval and Audit Transaction Design

- Because PostgREST table updates and separate inserts are not atomic across HTTP calls, [003_memory_approval_rpcs.sql](file:///F:/Projects/MemoryBridge-main/supabase/migrations/003_memory_approval_rpcs.sql) defines two transactional PostgreSQL RPCs (local and unapplied):
  - `public.rpc_set_memory_approval(...)`: Verifies `owner` role in `patient_access`, locks and updates `public.memories` (`approval_status`, `approved_by`, `approved_at`), and inserts the corresponding `public.approval_audit_logs` row in the same database transaction.
  - `public.rpc_review_suggestions(...)`: Verifies `owner`/`family` role in `patient_access`, processes one or more `memory_ai_suggestions` items with `version` optimistic locking (`CONFLICT: STALE_SUGGESTION_VERSION` on mismatch), shares a single `batch_id` across bulk items, and inserts `public.approval_audit_logs` rows atomically in one transaction.
- Both functions revoke `EXECUTE` from `public`, `anon`, and `authenticated`, and grant `EXECUTE` only to `service_role`.
- In `MemoryService`, `set_memory_approval` and `review_suggestions` surface `STALE_SUGGESTION_VERSION` as `409` and any RPC/audit failure as `500 APPROVAL_AUDIT_FAILED` without partial state.

---

## 6. Thumbnail Workflow

Implemented in [thumbnails.py](file:///F:/Projects/MemoryBridge-main/backend/app/media/thumbnails.py):

- **Images:** Opened via Pillow, EXIF-transposed (`ImageOps.exif_transpose`), converted to `RGB`/`RGBA`, resized to fit within `400x400` (`Image.Resampling.LANCZOS`), and encoded as WebP (`quality=82`).
- **Videos:** Written to an isolated `tempfile.mkdtemp(prefix="mb_thumb_")` directory, frame-extracted using FFmpeg (`-protocol_whitelist file`, explicit `-f <demuxer>` from `_DEMUXER_BY_MIME`, `-enable_drefs 0` for `video/mp4` / `video/quicktime`, `-frames:v 1`, `scale='min(400,iw)':-2`, `shell=False`, `timeout=15`), and always cleaned up in `finally`.
- **Verification:** Generated thumbnail bytes are verified via `verify_media_bytes(..., expected_media_type="image", is_thumbnail=True)` before upload to `memory-thumbnails`.
- **Retry:** `POST .../media/{media_id}/thumbnail/retry` supports `image` and `video` media in `uploaded` state when `thumbnail_status` is `failed` or `pending`.

---

## 7. Files Created and Modified

**Created:**
- [003_memory_approval_rpcs.sql](file:///F:/Projects/MemoryBridge-main/supabase/migrations/003_memory_approval_rpcs.sql)
- [thumbnails.py](file:///F:/Projects/MemoryBridge-main/backend/app/media/thumbnails.py)
- [memories.py](file:///F:/Projects/MemoryBridge-main/backend/app/api/v1/memories.py)
- [test_memories_api.py](file:///F:/Projects/MemoryBridge-main/backend/tests/test_memories_api.py)
- [PHASE_2_API_IMPLEMENTATION_REPORT.md](file:///F:/Projects/MemoryBridge-main/PHASE_2_API_IMPLEMENTATION_REPORT.md)

**Modified:**
- [memory.py](file:///F:/Projects/MemoryBridge-main/backend/app/schemas/memory.py)
- [memory_repository.py](file:///F:/Projects/MemoryBridge-main/backend/app/repositories/memory_repository.py)
- [memory_service.py](file:///F:/Projects/MemoryBridge-main/backend/app/services/memory_service.py)
- [deps.py](file:///F:/Projects/MemoryBridge-main/backend/app/api/deps.py)
- [router.py](file:///F:/Projects/MemoryBridge-main/backend/app/api/v1/router.py)
- [test_memory_foundation.py](file:///F:/Projects/MemoryBridge-main/backend/tests/test_memory_foundation.py) (added `list_media_for_memory` and `create_signed_download_url` to `InMemoryMemoryRepo` test double)

Phase 1 migration (`001_auth_and_patients.sql`), Phase 1 auth/patient routers, core config/security, `.env*`, and frontend files were not modified.

---

## 8. Exact Test Results

Command run after final edits:

```powershell
& "backend\.venv\Scripts\python.exe" -m pytest -v
```

Observed output:
- **27 passed, 1 skipped, 0 failed** (`3 warnings` — `StarletteDeprecationWarning` for `HTTP_422_UNPROCESSABLE_ENTITY`).
- `test_auth_and_patients.py`: 7 passed
- `test_health.py`: 1 passed
- `test_media_validation.py`: 7 passed
- `test_memories_api.py`: 4 passed (using FastAPI `TestClient` with `InMemoryPatientRepo` and `InMemoryMemoryApiRepo` test doubles)
- `test_memory_foundation.py`: 8 passed (using `InMemoryMemoryRepo` and `InMemoryPatientAccessRepo` test doubles)
- `test_rls_direct.py`: 1 skipped (live Supabase RLS test requires live Supabase env vars)

---

## 9. Remaining Limitations

- All Phase 2 API and foundation tests use in-memory repository doubles rather than a live PostgreSQL/Supabase instance.
- `002_memories_media_and_approvals.sql` and `003_memory_approval_rpcs.sql` are local and unapplied; RPC behavior (`rpc_set_memory_approval`, `rpc_review_suggestions`) and database triggers/RLS policies have not been executed against live PostgreSQL yet.
- Video thumbnail generation requires `ffmpeg` on `PATH` in the runtime environment (tested locally via mocked subprocess/bytes in unit tests).

---

## 10. Live Supabase Integration Requirements

1. Apply [002_memories_media_and_approvals.sql](file:///F:/Projects/MemoryBridge-main/supabase/migrations/002_memories_media_and_approvals.sql) and [003_memory_approval_rpcs.sql](file:///F:/Projects/MemoryBridge-main/supabase/migrations/003_memory_approval_rpcs.sql) in order against the target Supabase PostgreSQL database.
2. Verify `memory-originals` and `memory-thumbnails` Storage buckets and RLS policies exist in Supabase Storage.
3. Run end-to-end integration tests with a live Supabase URL, `anon` key, and `service_role` key (including `test_rls_direct.py` and Phase 2 RPC atomicity/storage upload-delete checks).

---

## 11. Recommended Next Phase

- **Phase 2 Live Supabase Verification & Integration Suite:** Apply Migrations `002` and `003` to the Supabase staging/dev project, run live RLS/RPC/Storage integration tests (verifying rollback on audit failure, `verifying` upload race handling, and strict Storage deletion), and then proceed to **Phase 3 (AI Suggestion Generation Pipeline & Frontend Integration)**.
