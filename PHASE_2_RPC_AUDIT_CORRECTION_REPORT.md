# MemoryBridge — Phase 2 RPC Audit Integrity & Contract Correction Report

## 1. Summary of Corrections

All fixes were applied locally without connecting to Supabase or executing SQL against any live database. Phase 1 files and frontend files were not modified.

### Fix 1 — Preserve Original Audit Snapshot (`rpc_review_suggestions`)
- **File:** [003_memory_approval_rpcs.sql](file:///F:/Projects/MemoryBridge-main/supabase/migrations/003_memory_approval_rpcs.sql)
- Captured `v_prev_json := v_sug.suggestion_json;` **before** `UPDATE public.memory_ai_suggestions ... RETURNING * INTO v_sug;`.
- Recorded `'before', v_prev_json` and `'after', v_updated_json` in `approval_audit_logs.changes_json` so `RETURNING *` no longer overwrites the `before` snapshot.

### Fix 2 — Explicit NULL, Empty, and Malformed Input Validation
- **File:** [003_memory_approval_rpcs.sql](file:///F:/Projects/MemoryBridge-main/supabase/migrations/003_memory_approval_rpcs.sql)
- Added explicit `IS NULL` checks in both RPCs for `p_patient_id`, `p_memory_id`, `p_actor_id`, `p_new_status`, `p_action`, and `p_items` instead of relying on SQL three-valued logic (`NULL NOT IN (...)`).
- Used `jsonb_typeof(p_items) IS DISTINCT FROM 'array'` and `jsonb_array_length(p_items) = 0` to reject null, non-array, and empty arrays.

### Fix 3 — Enforce Suggestion Reviewer Roles
- **File:** [003_memory_approval_rpcs.sql](file:///F:/Projects/MemoryBridge-main/supabase/migrations/003_memory_approval_rpcs.sql), [memory_service.py](file:///F:/Projects/MemoryBridge-main/backend/app/services/memory_service.py)
- Added `if v_role not in ('owner', 'family') then raise exception 'FORBIDDEN_PATIENT: ...'; end if;` in `rpc_review_suggestions`.
- Mapped `FORBIDDEN_PATIENT` in `MemoryService.review_suggestions` to HTTP `403`.

### Fix 4 — Distinct `unpublish_memory` Audit Semantics
- **Files:** [002_memories_media_and_approvals.sql](file:///F:/Projects/MemoryBridge-main/supabase/migrations/002_memories_media_and_approvals.sql), [003_memory_approval_rpcs.sql](file:///F:/Projects/MemoryBridge-main/supabase/migrations/003_memory_approval_rpcs.sql)
- Added `'unpublish_memory'` to the `approval_audit_logs.action` `CHECK` constraint in Migration 002 without weakening the allowlist.
- Updated `rpc_set_memory_approval` to record `v_action := 'unpublish_memory'` when transitioning to `'pending_review'`.

### Fix 5 — Uniform Bulk Review Contract
- **File:** [memory.py](file:///F:/Projects/MemoryBridge-main/backend/app/schemas/memory.py)
- Added optional `action: Literal["approve", "reject"] | None = None` to `SuggestionReviewItem` and made `BulkSuggestionReviewRequest.action` optional when uniform item-level actions are supplied.
- Added `@model_validator(mode="after")` (`validate_uniform_bulk_action`) on `BulkSuggestionReviewRequest` to reject mixed-action batches, mismatched top-level/item actions, missing actions, or `edits` on `reject` requests with HTTP `422`, while resolving the validated common `action` onto `payload.action` for `MemoryService.review_suggestions`.

### Fix 6 — Additional Validation & `SECURITY DEFINER` Hardening
- **Files:** [003_memory_approval_rpcs.sql](file:///F:/Projects/MemoryBridge-main/supabase/migrations/003_memory_approval_rpcs.sql), [memory_service.py](file:///F:/Projects/MemoryBridge-main/backend/app/services/memory_service.py)
- Validated each element of `p_items` is a JSON object (`jsonb_typeof(v_item) is distinct from 'object'`), contains a valid UUID `suggestion_id`, and contains a positive integer `version >= 1`.
- Validated `edits` (when present and non-null) is a JSON object and rejected `edits` when `p_action = 'reject'`.
- Added no-op transition guards (`if v_prev_status = p_new_status` and `if v_prev_status = v_new_status`) raising `INVALID_TRANSITION` (mapped to HTTP `409 INVALID_STATUS_TRANSITION`) so repeated transitions do not create misleading audit entries.
- Hardened both `SECURITY DEFINER` functions with `set search_path = pg_catalog, public` and qualified `pg_catalog.now()` / `pg_catalog.gen_random_uuid()`.

---

## 2. Files Modified & Created

- Modified: [002_memories_media_and_approvals.sql](file:///F:/Projects/MemoryBridge-main/supabase/migrations/002_memories_media_and_approvals.sql)
- Modified: [003_memory_approval_rpcs.sql](file:///F:/Projects/MemoryBridge-main/supabase/migrations/003_memory_approval_rpcs.sql)
- Modified: [memory.py](file:///F:/Projects/MemoryBridge-main/backend/app/schemas/memory.py)
- Modified: [memory_service.py](file:///F:/Projects/MemoryBridge-main/backend/app/services/memory_service.py)
- Modified: [test_memories_api.py](file:///F:/Projects/MemoryBridge-main/backend/tests/test_memories_api.py)
- Created: [test_migration_003_rpc_contract.py](file:///F:/Projects/MemoryBridge-main/backend/tests/test_migration_003_rpc_contract.py)
- Created: [PHASE_2_RPC_AUDIT_CORRECTION_REPORT.md](file:///F:/Projects/MemoryBridge-main/PHASE_2_RPC_AUDIT_CORRECTION_REPORT.md)

---

## 3. Regression Tests & Exact Results

Command executed after all edits:

```powershell
& "backend\.venv\Scripts\python.exe" -m pytest -v
```

Observed result: **32 passed, 1 skipped, 0 failed** (`6 warnings`).

Coverage of the 9 requested regression scenarios:
- **API & In-Memory Repo Tests** ([test_memories_api.py](file:///F:/Projects/MemoryBridge-main/backend/tests/test_memories_api.py)):
  - Before/after `changes_json` snapshots on edited suggestion approval.
  - Empty (`[]`) and malformed (`["not-an-object"]`) suggestion arrays returning `422`.
  - Mixed-action bulk review batches returning `422` without mutating any suggestion.
  - Stale suggestion version returning `409`.
  - Unauthorized reviewer role mapped to `403`.
  - `unpublish` recording `'unpublish_memory'` audit action and repeated `approve` returning `409`.
  - Audit/RPC failure (`500`) leaving both suggestion and memory state unchanged.
- **SQL Static Contract Tests** ([test_migration_003_rpc_contract.py](file:///F:/Projects/MemoryBridge-main/backend/tests/test_migration_003_rpc_contract.py)):
  - Verifies `v_prev_json := v_sug.suggestion_json` precedes `UPDATE ... RETURNING *` and `INSERT INTO approval_audit_logs`.
  - Verifies explicit `IS NULL`, `IS DISTINCT FROM 'array'`, `jsonb_array_length = 0`, object/UUID/version/`edits` validation, `v_role not in ('owner', 'family')`, and no-op transition guards in `003_memory_approval_rpcs.sql`.
  - Verifies `'unpublish_memory'` consistency across `002` and `003`, `set search_path = pg_catalog, public`, and `REVOKE`/`GRANT EXECUTE` privileges.
- **Skipped:** `backend/tests/test_rls_direct.py::test_rls_blocks_caregiver_b_from_caregiver_a_patients` (requires live Supabase environment variables).

---

## 4. Remaining Limitations

- Neither `psql`, `postgres`, `initdb`, nor `docker` is installed in this local environment, so `002_memories_media_and_approvals.sql` and `003_memory_approval_rpcs.sql` have **not** been executed against a live PostgreSQL 17 engine.
- Mocked API tests and static SQL contract tests verify the API contract and SQL source invariants, **not** live PostgreSQL PL/pgSQL execution or real database transaction rollback behavior. Live verification against Supabase/PostgreSQL is still required once Migrations `002` and `003` are applied.
