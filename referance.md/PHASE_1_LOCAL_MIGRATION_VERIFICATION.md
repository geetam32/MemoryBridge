# MemoryBridge — Phase 1 Local Migration Verification Report

**Document Date:** 26 November 2026  
**Project Path:** `F:\Projects\MemoryBridge-main`  
**Verification Mode:** Local Read-Only Inspection (No Supabase Dashboard access, no remote queries, no file/config changes)

---

## 1. Verification Status Summary

| Verification Category | Status | Findings |
|---|---|---|
| **Confirmed from local migration files** | ✅ **Verified** | `supabase/migrations/001_auth_and_patients.sql` (226 lines) is complete and defines all 3 Phase 1 tables, 2 helper RLS functions, 3 lifecycle/timestamp functions, triggers, indexes, and RLS policies. |
| **Confirmed from local configuration** | ✅ **Verified** | Supabase CLI is **not** installed; `supabase/config.toml`, `supabase/.temp`, and `supabase/.branches` do **not** exist. No local CLI link to a remote project exists. |
| **Confirmed from local database** | ❌ **Not Available** | Docker is not installed, and no local Supabase instance is running on ports `54321–54323`. No local migration-history records exist. |
| **Remote Supabase application status** | ⚪ **UNKNOWN** | Cannot be verified locally. Local tests (`test_auth_and_patients.py`) run against `InMemoryPatientRepository`, and `test_rls_direct.py` is skipped. |

---

## 2. Migration Directory Inspection (`supabase/migrations/`)

Only two files exist under `supabase/`:
1. [supabase/migrations/0001_placeholder.sql](file:///f:/Projects/MemoryBridge-main/supabase/migrations/0001_placeholder.sql) — 1-line SQL comment stub (`-- Placeholder for initial Supabase PostgreSQL schema and RLS policies.`).
2. [supabase/migrations/001_auth_and_patients.sql](file:///f:/Projects/MemoryBridge-main/supabase/migrations/001_auth_and_patients.sql) — Complete Phase 1 schema (226 lines).

---

## 3. Verified Phase 1 Schema Objects (`001_auth_and_patients.sql`)

| Object | Type | Verified Definition in `001_auth_and_patients.sql` |
|---|---|---|
| `public.caregiver_profiles` | Table | `id uuid PK` (`REFERENCES auth.users(id) ON DELETE CASCADE`), `display_name text NOT NULL DEFAULT ''`, `created_at`, `updated_at`. RLS enabled (`SELECT`/`UPDATE` own row). |
| `public.patients` | Table | `id uuid PK DEFAULT gen_random_uuid()`, `display_name text NOT NULL` (non-empty check), `preferred_language text NOT NULL DEFAULT 'en'` (`'en'\|'te'\|'mixed'`), `accessibility_preferences jsonb NOT NULL DEFAULT '{}'::jsonb`, `created_by uuid NOT NULL` (`REFERENCES auth.users(id)`), timestamps. RLS enabled (`has_patient_access` / `is_patient_owner`). |
| `public.caregiver_patient_access` | Table | `id uuid PK`, `caregiver_id uuid NOT NULL`, `patient_id uuid NOT NULL`, `role` (`'owner'\|'family'`), `status` (`'active'\|'revoked'`), `UNIQUE (caregiver_id, patient_id)`, FK indexes `idx_caregiver_patient_access_caregiver_id` and `idx_caregiver_patient_access_patient_id`. RLS enabled. |
| `public.has_patient_access(p_patient_id uuid)` | Function | `RETURNS boolean`, `LANGUAGE sql`, `STABLE`, `SECURITY DEFINER`, `SET search_path = public`. Checks active row in `caregiver_patient_access` for `auth.uid()`. |
| `public.is_patient_owner(p_patient_id uuid)` | Function | `RETURNS boolean`, `LANGUAGE sql`, `STABLE`, `SECURITY DEFINER`, `SET search_path = public`. Checks active `'owner'` row in `caregiver_patient_access` for `auth.uid()`. |
| `public.set_updated_at()` | Trigger Function | `RETURNS trigger`, `LANGUAGE plpgsql`, `SET search_path = public`. Sets `new.updated_at = now()` on `BEFORE UPDATE` triggers across all three tables. |
| `public.handle_new_user()` | Lifecycle Trigger | `AFTER INSERT ON auth.users` (`on_auth_user_created`), `SECURITY DEFINER`. Auto-inserts `caregiver_profiles` row. |
| `public.handle_new_patient()` | Lifecycle Trigger | `AFTER INSERT ON public.patients` (`on_patient_created`), `SECURITY DEFINER`. Auto-inserts `'owner'` row in `caregiver_patient_access`. |

---

## 4. Backend Dependencies on Phase 1 Objects

Verified in `backend/app/`:
- **`backend/app/repositories/patient_repository.py`:**
  - Queries `caregiver_profiles`, `patients`, and `caregiver_patient_access` directly via `get_supabase_admin()`.
  - `create_patient()` explicitly relies on the PostgreSQL trigger `on_patient_created` (`handle_new_patient()`) to create the initial `'owner'` row in `caregiver_patient_access` rather than inserting it from Python.
- **`backend/app/api/deps.py` & `backend/app/services/patient_service.py`:**
  - `require_patient_access` and `require_patient_owner` mirror the exact logic of `has_patient_access()` and `is_patient_owner()` in Python because `get_supabase_admin()` uses the service-role key.
- **`backend/app/api/v1/auth.py` & `patients.py`:**
  - `GET /api/v1/me` reads from `caregiver_profiles`; `/api/v1/patients*` endpoints depend on `patients` and `caregiver_patient_access`.
- **Tests:**
  - `backend/tests/test_auth_and_patients.py` uses `InMemoryPatientRepository` (does not verify the remote Supabase database).
  - `backend/tests/test_rls_direct.py` targets live Supabase RLS, but is skipped locally because test user credentials are not configured.

---

## 5. Local CLI, Configuration & Database State

1. **Supabase CLI:** Not installed (`supabase` command not found).
2. **Project Config (`supabase/config.toml`):** Does **not** exist (`False`).
3. **Remote Project Link (`supabase/.temp`, `supabase/.branches`):** Neither exists (`False`). No local migration-history records are present.
4. **Local Supabase Instance:** Docker is not installed (`docker` command not found) and ports `54321`, `54322`, and `54323` have no active listeners.

---

## 6. Safest Next Step

Before creating or applying Migration `002_memories_media_and_approvals.sql`:
1. **Confirm Remote Phase 1 State in Supabase Dashboard:** Log in to your Supabase Dashboard → **Table Editor** (or **SQL Editor**) and confirm that `caregiver_profiles`, `patients`, `caregiver_patient_access`, and functions `has_patient_access`, `is_patient_owner`, `set_updated_at` are already present.
2. **If not yet applied:** Run `supabase/migrations/001_auth_and_patients.sql` in the **Supabase Dashboard → SQL Editor** first.
3. **Once confirmed:** Proceed to implement `supabase/migrations/002_memories_media_and_approvals.sql` per `PHASE_2_FINAL_DATABASE_DESIGN_FINAL.md`.
