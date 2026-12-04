# MemoryBridge — Phase 2 Migration 002 Review (Final)

**Document Date:** 26 November 2026  
**Migration File:** [002_memories_media_and_approvals.sql](file:///f:/Projects/MemoryBridge-main/supabase/migrations/002_memories_media_and_approvals.sql)  
**Design Reference:** [PHASE_2_FINAL_DATABASE_DESIGN_FINAL.md](file:///f:/Projects/MemoryBridge-main/PHASE_2_FINAL_DATABASE_DESIGN_FINAL.md)  
**Target Environment:** PostgreSQL 17.12 (Phase 1 verified live; Phase 2 not yet applied)  
**Database Application Status:** **NOT APPLIED — Migration file remains local and unapplied; no SQL was executed against Supabase.**

---

## 1. Exact List of Final Security Fixes Applied

Preserving both previous `INSERT` revocations (`memory_media`, `memory_ai_suggestions`), the following three final fixes were applied:

| # | Area | Change Applied | Rationale |
|---|---|---|---|
| **1** | **Prevent direct memory approval without audit logging** | Removed `approval_status` from `GRANT UPDATE (...) ON public.memories TO authenticated;` and restricted `memories_insert_authorised` to `approval_status = 'pending_review'` for both `owner` and `family`. Retained `enforce_memory_approval_owner_only()` trigger as defense-in-depth. | Ensures `authenticated` clients can only create `'pending_review'` memories and edit draft fields (`title`, `caption`, `story_text`, `category`, `event_date`, `people_notes`, `language`). All `approval_status` transitions must go through FastAPI (`service_role`), which atomically updates `memories.approval_status` and inserts an `approval_audit_logs` row in one transaction. |
| **2** | **Remove direct authenticated Storage `INSERT`** | Removed `memory_storage_insert_authorised` policy on `storage.objects` (replaced with `DROP POLICY IF EXISTS`). Preserved `SELECT` (`has_patient_access`) and `DELETE` (`is_patient_owner`). | Prevents authenticated clients from uploading arbitrary files directly via `supabase.storage.from(...).upload()` bypassing `/upload-intent`. |
| **3** | **Non-destructive bucket creation** | Changed `ON CONFLICT (id) DO UPDATE` to `ON CONFLICT (id) DO NOTHING` on `storage.buckets`. | Prevents silently overwriting existing bucket settings if `memory-originals` or `memory-thumbnails` already exist. |
| **4** | **Revoke `TRUNCATE` on `approval_audit_logs`** | Added `REVOKE TRUNCATE ON public.approval_audit_logs FROM anon, authenticated, service_role;` alongside `UPDATE`, `DELETE`, and `INSERT` revocations. | Prevents bulk truncation of the immutable audit trail even by `service_role`. |
| **5** | **Restrict memory & media `UPDATE` to drafts (`pending_review`)** | Updated `memories_update_authorised` and `memory_media_update_authorised` (`USING` and `WITH CHECK`) to require `approval_status = 'pending_review'` on the memory. | Prevents caregivers from modifying title, caption, `alt_text`, or `sort_order` on already-approved or rejected memories. |
| **6** | **Backend-controlled memory, media & Storage `DELETE`** | Revoked `DELETE` on `public.memories` and `public.memory_media` from `anon, authenticated`; dropped `memories_delete_owner`, `memory_media_delete_owner`, and `memory_storage_delete_owner` on `storage.objects`. | Ensures deletion goes through FastAPI (`service_role` + `require_patient_owner`) so Storage objects in `memory-originals` and `memory-thumbnails` are removed before DB rows (with retry/partial-failure handling to be implemented in the backend), without allowing direct client Storage deletion. |

---

## 2. Supabase Signed Upload Flow & Provider Requirements

Removing the broad `authenticated` `INSERT` policy on `storage.objects` is **fully compatible** with the signed upload URL architecture:
- FastAPI (`service_role`) calls `supabase.storage.from_(bucket).create_signed_upload_url(path)` during `POST /api/v1/memories/upload-intent`.
- Supabase `storage-api` issues a short-lived JWT upload token scoped exclusively to that exact `bucket` and `path` (with `x-upsert: false` / `upsert=false`).
- The browser uploads directly to that signed upload URL (`PUT` / `uploadToSignedUrl`), which `storage-api` authorizes via the signed token itself—**no broad `authenticated` `INSERT` RLS policy on `storage.objects` is required**.
- FastAPI then verifies the uploaded object during `POST /api/v1/memories/{memory_id}/media/{media_id}/confirm` using `service_role`.

---

## 3. Bucket Verification Query & Checklist

Because `ON CONFLICT (id) DO NOTHING` will not alter pre-existing buckets, run this **read-only** verification query in the Supabase Dashboard SQL Editor after applying Migration 002 to confirm both buckets match the approved specification:

```sql
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id in ('memory-originals', 'memory-thumbnails');
```

Expected values:
- **`memory-originals`:** `public = false`, `file_size_limit = 52428800` (50 MB), `allowed_mime_types = {image/jpeg, image/png, image/webp, audio/mpeg, audio/wav, audio/ogg, audio/mp4, audio/webm, video/mp4, video/webm, video/quicktime}`.
- **`memory-thumbnails`:** `public = false`, `file_size_limit = 2097152` (2 MB), `allowed_mime_types = {image/webp}`.

If an existing bucket has different settings, **report and reconcile it manually** rather than silently overwriting it.

---

## 4. Complete Security Verification Checklist

- [ ] **Phase 1 Untouched:** `001_auth_and_patients.sql`, `caregiver_profiles`, `patients`, `caregiver_patient_access`, `has_patient_access()`, `is_patient_owner()`, `set_updated_at()` unmodified.
- [ ] **6 Phase 2 Tables & Composite FKs:** `memories`, `memory_media`, `memory_ai_suggestions`, `approval_audit_logs`, `memory_collections`, `collection_items` present with same-patient composite FKs.
- [ ] **Immutable Audit Logs:** `prevent_audit_log_mutation()` blocks `UPDATE`/`DELETE` even from `service_role`; `validate_approval_audit_insert()` validates hierarchy on `INSERT`; `REVOKE INSERT` from `anon, authenticated`; `REVOKE UPDATE, DELETE, TRUNCATE` from `anon, authenticated, service_role`.
- [ ] **Direct Client `INSERT` Blocked / Restricted:** `memory_media`, `memory_ai_suggestions`, `approval_audit_logs`, and `storage.objects` all block direct `authenticated` `INSERT`; `memories_insert_authorised` requires `approval_status = 'pending_review'` for both `owner` and `family`.
- [ ] **Draft-Only `UPDATE` & Blocked `approval_status`:** `authenticated` can update `memories` draft fields and `memory_media` (`alt_text`, `sort_order`) **only** when `approval_status = 'pending_review'`; `memories.approval_status`, `approved_by`, and `approved_at` cannot be updated by `authenticated`.
- [ ] **Backend-Controlled Memory, Media & Storage Deletion:** `DELETE` on `memories` and `memory_media` is revoked from `anon, authenticated`, and no `authenticated` `DELETE` policy exists on `storage.objects` for `memory-originals` / `memory-thumbnails` (deletions enforced via FastAPI `service_role` + `require_patient_owner`).
- [ ] **No Storage Overwrites:** No `authenticated` `UPDATE` policy on `storage.objects`.
- [ ] **Safe UUID Parsing:** `storage.objects` `SELECT` policy uses `public.storage_object_patient_id(name)`.
- [ ] **Owner vs. Family Matrix Preserved:** `owner` & `family` can view, edit drafts, manage collection items; only `owner` can delete entire collections (and delete/publish memories & media via FastAPI).

---

## 5. Confirmation

**Migration `supabase/migrations/002_memories_media_and_approvals.sql` remains local and unapplied. No SQL was executed, no Phase 1 files were modified, and no application code was changed.**
