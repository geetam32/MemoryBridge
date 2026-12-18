# Task 04A — Caregiver Auth, Permissions & Invitations Backend Report

## 1. Existing Baseline & Repository Inspection
- **Branch**: `main` (at `85c5f18` prior to Task 04A local changes; `frontend/src/features/auth/AuthProvider.tsx` had a resolved local `supabaseConfig.isConfigured` guard).
- **Existing auth**: `verify_supabase_token` in [security.py](../../backend/app/core/security.py) already validated RS256/ES256 via Supabase JWKS (`exp`, `sub`, `aud='authenticated'`, `iss`) with opt-in `SUPABASE_ALLOW_HS256_FALLBACK` (disabled by default in production; needed only for local HS256 unit tests or legacy Supabase projects).

---

## 2. What Was Implemented

1. **Caregiver Profile & Account States**:
   - Extended [schemas/auth.py](../../backend/app/schemas/auth.py) with `CaregiverRead` (`preferred_language` independent of patient language, `caregiver_type`, `phone`, `photo_url`, `accepted_terms_version`, `accepted_privacy_version`, `terms_accepted_at`, `email_verified`, `account_state`, `can_create_patient`, counts) and `CaregiverProfileUpdate` (`extra="forbid"` to block role elevation).
   - Added `PATCH /api/v1/me` in [auth.py](../../backend/app/api/v1/auth.py) and `email_verified` extraction in [security.py](../../backend/app/core/security.py).
2. **Patient-Specific Permissions**:
   - Created [permissions.py](../../backend/app/core/permissions.py) mapping `owner`, `co_admin`, `care_provider`, `contributor` (and legacy `family` -> `contributor`).
   - Added `require_patient_permission(permission)` in [deps.py](../../backend/app/api/deps.py).
   - Enforced owner-only consent changes (`speech_cloud_consent`, `allow_cloud_voice`, `consent_by`) in `PatientService.update_patient` ([patient_service.py](../../backend/app/services/patient_service.py)) and restricted `co_admin` from granting/revoking `owner` or `co_admin`.
3. **Secure Invitations**:
   - Added SHA-256 token-hashed invitation creation, listing, cancellation, and atomic single-use acceptance in [patient_repository.py](../../backend/app/repositories/patient_repository.py), [patient_service.py](../../backend/app/services/patient_service.py), [auth.py](../../backend/app/api/v1/auth.py), and [patients.py](../../backend/app/api/v1/patients.py).
   - Graceful `503 INVITATIONS_SCHEMA_UNAVAILABLE` handling when migration `009` is not yet applied.
4. **Additive Migration Draft**:
   - Created [009_caregiver_auth_and_invitations.sql](../../supabase/migrations/009_caregiver_auth_and_invitations.sql) without touching historical migrations `001`–`008` or the hosted Supabase project.

---

## 3. Verification Results

- **Task 04A Isolated Security & Permission Suite (`pytest tests/test_task_04a_auth_permissions.py -v`)**:
  - **5 passed, 0 failed, 0 skipped** in 9.87s.
  - Verified: JWT expiry/issuer/audience/signature/HS256-disabled rejection; multi-patient A(owner)/B(contributor)/C(none) isolation + revocation; all account states + `PATCH /me` role-elevation rejection (`422`); non-owner consent change rejection (`403`); invitation hash storage, wrong-recipient (`403`), replay (`409`), cancel (`409`), expiry (`410`), and missing-schema (`503`).
- **Direct DB RLS Test (`backend/tests/test_rls_direct.py`)**:
  - **1 skipped** (`Live Supabase RLS test env vars not configured` — hosted project intentionally left untouched).
- **Backend Regression Suite**:
  - See final verification run summary in the assistant response (excluding only the long-running FFmpeg CPU rendering test `test_slideshow_lakshmi_terrace_garden_telugu_and_narration_uncut`).
