# Auth Schema Migration Plan (Task 04A)

## 1. Migration Strategy

- **Historical migrations (`001`–`008`)**: Preserved untouched.
- **Additive draft**: [009_caregiver_auth_and_invitations.sql](../../supabase/migrations/009_caregiver_auth_and_invitations.sql).
- **Hosted safety**: The original Supabase project is left untouched until explicit approval is granted for `009_caregiver_auth_and_invitations.sql`.

---

## 2. Changes in `009_caregiver_auth_and_invitations.sql`

1. **`public.caregiver_profiles` (additive columns)**:
   - `preferred_language text not null default 'en'` (supports any 2–16 char language code, independent of patient language).
   - `caregiver_type text` (optional)
   - `phone text` (optional)
   - `photo_url text` (optional)
   - `accepted_terms_version text` (optional)
   - `accepted_privacy_version text` (optional)
   - `terms_accepted_at timestamptz` (optional)
2. **`public.caregiver_patient_access` (role check extension)**:
   - Replaces `caregiver_patient_access_role_check` to allow `('owner', 'co_admin', 'care_provider', 'contributor', 'family')`, preserving all existing `'owner'` and `'family'` rows.
3. **`public.is_patient_admin(p_patient_id uuid)`**:
   - `SECURITY DEFINER` (`set search_path = public`) helper checking `role in ('owner', 'co_admin') and status = 'active'`.
4. **`public.patient_invitations` (new table)**:
   - Bound to `patient_id`, lowercased `invited_email`, `role in ('co_admin', 'care_provider', 'contributor')`, SHA-256 `token_hash` (64 hex chars, unique), `status in ('pending', 'accepted', 'cancelled', 'expired')`, `expires_at`, and audit timestamps/actors.
   - RLS enabled: `is_patient_admin(patient_id)` for admins, plus `SELECT` on pending invitations matching `lower(auth.jwt() ->> 'email')` for recipients.
5. **`public.accept_patient_invitation(p_token_hash, p_accepting_user_id, p_accepting_email)`**:
   - Atomic `FOR UPDATE` row lock, expiry check, email match check, single-use status transition to `'accepted'`, and idempotent upsert into `caregiver_patient_access` (never downgrades an existing `'owner'`).
   - Execute revoked from `public, anon, authenticated`; granted only to `service_role`.

---

## 3. Graceful Degradation Before Migration 009 is Applied

- `GET /api/v1/me` and `GET /api/v1/invitations/mine` handle missing `patient_invitations` table gracefully (returning `0` / `[]`).
- `POST /api/v1/patients/{patient_id}/invitations` and `POST /api/v1/invitations/accept` return `503 INVITATIONS_SCHEMA_UNAVAILABLE` if `009` has not yet been applied to the active database.

---

## 4. Policies Requiring Hosted Verification After Applying `009`

- `invitations_select_admin_or_recipient`, `invitations_insert_admin`, `invitations_update_admin` on `public.patient_invitations` using a live Supabase `authenticated` client.
- `access_select_own_or_owner` on `public.caregiver_patient_access` for `co_admin` visibility.
- `accept_patient_invitation` RPC execution via `service_role` under concurrent requests.
