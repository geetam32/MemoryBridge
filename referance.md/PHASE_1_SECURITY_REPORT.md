# MemoryBridge — Phase 1: Security & Authentication Hardening Report

**Execution Date:** 26 November 2026  
**Auditor / Architect:** Senior Software Architect, Full-Stack Code Auditor  
**Project:** MemoryBridge (Temporary Working Name)  
**Location:** `F:\Projects\MemoryBridge-main`

---

## 1. Issues Identified

During the audit and implementation of Phase 1 hardening, the following specific security, routing, and configuration issues were identified and addressed:

1. **Unprotected Caregiver Routes (Critical Routing & Access Control Gap):**
   - In `frontend/src/app/router.tsx`, the parent `/caregiver` route rendered `<CaregiverLayout />` directly without the `<RequireCaregiver>` route guard.
   - Any unauthenticated visitor who directly navigated to `/caregiver/dashboard` or clicked "Open Caregiver Dashboard" on the public landing page was allowed into caregiver views, where the layout defaulted to fallback mock data.
2. **Disconnected Caregiver Profile Sync (`/api/v1/me`):**
   - `frontend/src/features/auth/AuthProvider.tsx` listened to Supabase Auth sessions, but never called the backend endpoint `/api/v1/me`.
   - The frontend was oblivious to the authenticated caregiver's database profile and could not verify whether the active session had a valid backend record.
3. **Inadequate `.gitignore` Pattern for Environment & Configuration Files:**
   - The root `.gitignore` previously contained only `.env` and `.env.*`.
   - Files with alternate extensions (such as `*.env.txt`, `*env.txt`, `memorybridgebackend.env.txt`) were not ignored. If Git is initialized and files staged, sensitive credential files would be committed.
4. **Presence of Sensitive Configuration File in Repository Root:**
   - A file named `memorybridgebackend.env.txt` exists in the repository root containing real Supabase service-role keys and JWT secrets.
   - Inspection confirmed that this directory does not currently have a `.git` repository folder (`Test-Path .git` returned `False`), meaning the file is not currently tracked by local Git history in this specific directory. However, if this directory was downloaded from a remote Git repository (e.g. GitHub), those credentials may have been committed remotely.
5. **Placeholder Migration (`0001_placeholder.sql`):**
   - The migration file `supabase/migrations/0001_placeholder.sql` contains only a 1-line SQL comment stub. Investigation showed it is not referenced in code, but due to Supabase CLI lexicographical ordering, it executes before `001_auth_and_patients.sql`.

---

## 2. Files Changed

| File Path | Nature of Change | Purpose |
|---|---|---|
| [frontend/src/app/router.tsx](file:///f:/Projects/MemoryBridge-main/frontend/src/app/router.tsx) | Modified | Imported and wrapped `CaregiverLayout` with `<RequireCaregiver>`. |
| [frontend/src/features/auth/AuthProvider.tsx](file:///f:/Projects/MemoryBridge-main/frontend/src/features/auth/AuthProvider.tsx) | Modified | Integrated `/api/v1/me` fetching, profile caching, safe error handling, token-refresh deduplication, and `refreshProfile` hook. |
| [frontend/src/types/index.ts](file:///f:/Projects/MemoryBridge-main/frontend/src/types/index.ts) | Modified | Added `CaregiverProfile` interface matching the backend `CaregiverRead` schema. |
| [frontend/src/features/auth/__tests__/RequireCaregiver.test.tsx](file:///f:/Projects/MemoryBridge-main/frontend/src/features/auth/__tests__/RequireCaregiver.test.tsx) | Modified | Updated test mock values for `caregiver` and `refreshProfile`; added test for resolving loading indicator. |
| [frontend/src/app/__tests__/router.test.tsx](file:///f:/Projects/MemoryBridge-main/frontend/src/app/__tests__/router.test.tsx) | Added | Added integration tests verifying route protection for `/caregiver/*`, unauthenticated redirection to `/login`, and public access to `/` and `/experience/:sessionId`. |
| [.gitignore](file:///f:/Projects/MemoryBridge-main/.gitignore) | Modified | Broadened environment ignore patterns to exclude `*.env`, `*.env.txt`, `*env.txt`, `memorybridgebackend.env.txt`, and `*.local`. |

---

## 3. Security Improvements Completed

1. **Strict Client-Side Route Protection:**
   - All `/caregiver` routes (`/caregiver/dashboard`, `/caregiver/patient`, `/caregiver/memories`, `/caregiver/memories/:id`, `/caregiver/videos`, `/caregiver/sessions`, `/caregiver/insights`) now sit behind `<RequireCaregiver>`.
   - If `loading === true`, the application renders an accessible `AsyncLoadingBlock` rather than leaking route content.
   - If `!user`, the user is immediately redirected to `/login`, preserving `location.pathname` in `state.from` for automatic post-login redirection.
   - Patient routes (`/experience/:sessionId/*`) and public routes (`/`, `/login`, `/register`) remain accessible as designed.
2. **Environment & Secret File Shielding:**
   - `.gitignore` was updated with patterns:
     ```gitignore
     # Environment files and sensitive configuration
     .env
     .env.*
     *.env
     *.env.*
     *.env.txt
     *env.txt
     memorybridgebackend.env.txt
     *.local
     !.env.example
     ```
   - This ensures that accidental `git add .` operations will never track or commit `memorybridgebackend.env.txt` or any local environment file.
3. **Prevention of Credential Exposure:**
   - Verified that no secret values (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, or API keys) are imported, leaked, or referenced in any client-side bundle or report.

---

## 4. Authentication Improvements Completed

1. **Connected Backend Caregiver Profile (`GET /api/v1/me`):**
   - On initial load with an active Supabase session or upon a `SIGNED_IN` event, `AuthProvider` calls `apiRequest<CaregiverProfile>('/api/v1/me')`.
   - The returned profile (`id`, `display_name`, `email`, `created_at`) is stored in `caregiver` state and exposed through `useAuth()`.
2. **Safe Error & Session Expiration Handling:**
   - If the session token is expired or revoked, `apiRequest` catches the `401 UNAUTHENTICATED` response, signs out of Supabase, triggers `onAuthStateChange('SIGNED_OUT')`, clears `caregiver` state, and gracefully redirects the user to `/login`.
   - If the backend server is temporarily unreachable (network timeout or offline), the error is caught safely without leaving `loading` in an infinite state. `loading` is guaranteed to resolve to `false` in all code paths.
3. **Deduplication of API Calls:**
   - Using a ref (`currentCaregiverIdRef`), `AuthProvider` skips redundant `/api/v1/me` calls when Supabase emits `TOKEN_REFRESHED` events for the already-authenticated caregiver.
4. **Clean Sign-Out Lifecycle:**
   - Calling `signOut()` resets both `session` and `caregiver` state before invoking `supabase.auth.signOut()`, preventing stale profile flash.

---

## 5. Review of the Placeholder Migration (`0001_placeholder.sql`)

### Inspection Findings
- **File location:** `supabase/migrations/0001_placeholder.sql`
- **Contents:** Exactly 1 line: `-- Placeholder for initial Supabase PostgreSQL schema and RLS policies.`
- **References:** Searched entire repository. The file is not referenced by any backend model, migration script, test, or documentation file.
- **Supabase CLI Behavior:** When running `supabase db push`, migrations are applied in lexicographical order. `0001_placeholder.sql` will be recorded as applied in Supabase's `supabase_migrations.schema_migrations` table before `001_auth_and_patients.sql`.
- **Impact:** Because it contains only a comment, executing it does no harm to the database.

### Recommendation
- **Safe Action:** **Leave the file intact for now.** Do not delete it if your remote Supabase instance has already applied migration `0001_placeholder` (deleting a recorded migration locally can cause checksum/history divergence with `supabase db push`).
- When standardizing migration numbers for Phase 2 (e.g. using timestamps `20261126...` or sequential numbering `002_...`), you can safely archive or consolidate it if your team does a clean migration reset.

---

## 6. Tests Executed & Actual Results

Every test command was executed locally and passed with zero errors:

### Test 1: Frontend TypeScript Verification
- **Command:** `cd frontend; npx tsc -b`
- **Result:** **Exit Code 0.** Zero compiler errors.

### Test 2: Frontend Unit & Integration Tests (Vitest)
- **Command:** `cd frontend; npm run test`
- **Result:** **Exit Code 0.** All 7 tests passed across 2 test suites.
  - `RequireCaregiver > redirects unauthenticated users to /login` (Passed)
  - `RequireCaregiver > renders protected content when authenticated` (Passed)
  - `RequireCaregiver > renders loading indicator while authentication is resolving` (Passed)
  - `Route Protection & Accessibility > redirects unauthenticated user accessing /caregiver/dashboard to /login` (Passed)
  - `Route Protection & Accessibility > allows authenticated caregiver accessing /caregiver/dashboard` (Passed)
  - `Route Protection & Accessibility > allows unauthenticated access to public patient experience at /experience/demo` (Passed)
  - `Route Protection & Accessibility > allows unauthenticated access to public landing page at /` (Passed)

### Test 3: Frontend Production Build
- **Command:** `cd frontend; npm run build`
- **Result:** **Exit Code 0.** Vite bundled 2,307 modules successfully in 10.89 seconds.

### Test 4: Backend API & Security Test Suite (Pytest)
- **Command:** `backend\.venv\Scripts\python.exe -m pytest`
- **Result:** **Exit Code 0.** 8 passed, 1 skipped in 1.22 seconds.
  - `test_health.py::test_health` (Passed)
  - `test_auth_and_patients.py::test_1_missing_token_returns_401` (Passed)
  - `test_auth_and_patients.py::test_2_invalid_or_expired_token_returns_401` (Passed)
  - `test_auth_and_patients.py::test_3_caregiver_a_can_create_and_read_own_patient` (Passed)
  - `test_auth_and_patients.py::test_4_security_caregiver_a_cannot_access_caregiver_b_patient` (Passed)
  - `test_auth_and_patients.py::test_5_revoked_access_removes_access_immediately` (Passed)
  - `test_auth_and_patients.py::test_6_only_owner_can_add_or_revoke_access_and_last_owner_protected` (Passed)
  - `test_auth_and_patients.py::test_7_validation_rejects_bad_language_and_empty_name` (Passed)
  - `test_rls_direct.py::test_rls_blocks_caregiver_b_from_caregiver_a_patients` (Skipped - expected in local test mode without live test account credentials)

---

## 7. Remaining Manual Actions Required from the Project Owner

Because sensitive credentials were found in `memorybridgebackend.env.txt`, you must perform the following manual checks and actions:

1. **Check Remote Git Repository History:**
   - If this project was cloned from or pushed to GitHub, check whether `memorybridgebackend.env.txt` was ever committed to the remote repository.
   - If it was committed, anyone with repository read access may have seen the Supabase service-role key and JWT secret.
2. **Rotate Supabase Credentials (If Pushed to Remote):**
   - Go to **Supabase Dashboard → Project Settings → API**.
   - Under **Project API Keys**, rotate the **service_role (secret)** key.
   - Under **JWT Settings**, regenerate the **JWT Secret**.
   - Update `backend/.env` with the newly generated keys.
3. **Store `memorybridgebackend.env.txt` Securely:**
   - Move or delete `memorybridgebackend.env.txt` from the project directory. The actual application only reads configuration from `backend/.env` and `frontend/.env.local`.

---

## 8. Summary of Unresolved Risks

1. **Supabase Schema for Subsequent Phases:**
   - The current database only contains tables for Phase 1 (`caregiver_profiles`, `patients`, `caregiver_patient_access`).
   - Starting Phase 2 will require writing and applying migrations for `memories`, `memory_ai_suggestions`, and creating private storage buckets.
2. **FastAPI Warning:**
   - `StarletteDeprecationWarning: 'HTTP_422_UNPROCESSABLE_ENTITY' is deprecated. Use 'HTTP_422_UNPROCESSABLE_CONTENT' instead` in `backend/app/core/errors.py`. This is a non-breaking deprecation warning from Starlette/FastAPI that can be updated in a routine cleanup.
