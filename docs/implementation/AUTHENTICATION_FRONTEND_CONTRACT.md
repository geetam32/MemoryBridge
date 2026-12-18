# Authentication & Caregiver Frontend Contract (For Task 04B)

## 1. Supabase SDK vs. FastAPI Responsibilities

| Operation | Mechanism | Notes |
|---|---|---|
| Login | Supabase SDK (`supabase.auth.signInWithPassword`) | Returns session JWT (`access_token`, `refresh_token`). |
| Logout | Supabase SDK (`supabase.auth.signOut`) | Clears local session. |
| Session refresh | Supabase SDK (`supabase.auth.getSession` / `onAuthStateChange`) | Auto-refreshes JWT before expiry. |
| Password recovery | Supabase SDK (`supabase.auth.resetPasswordForEmail` / `updateUser`) | Email link flow handled by Supabase Auth. |
| Email confirmation | Supabase SDK (`signUp` with email redirect or `resend`) | Sets `email_verified` in JWT. |
| Pre-confirmed registration (optional) | FastAPI `POST /api/v1/auth/register` | Creates confirmed user via Admin API; followed by `signInWithPassword`. |
| Account state & profile | FastAPI `GET /api/v1/me`, `PATCH /api/v1/me` | Authoritative `account_state`, language, legal consent, optional fields. |
| Patient & member permissions | FastAPI `/api/v1/patients/*` | Role-enforced server-side + RLS. |
| Invitations | FastAPI `/api/v1/invitations/*` & `/api/v1/patients/{id}/invitations*` | Token hashing, email verification, atomic acceptance. |

---

## 2. Endpoints & Request/Response Shapes

### `GET /api/v1/me`
**Headers**: `Authorization: Bearer <supabase_access_token>`

**Response (`200 OK`)**:
```json
{
  "id": "uuid",
  "display_name": "Priya",
  "email": "priya@example.com",
  "preferred_language": "te",
  "caregiver_type": "family",
  "phone": null,
  "photo_url": null,
  "accepted_terms_version": "1.0",
  "accepted_privacy_version": "1.0",
  "terms_accepted_at": "2026-12-17T11:40:00Z",
  "email_verified": true,
  "account_state": "authorized_workspace",
  "can_create_patient": true,
  "active_patient_count": 1,
  "pending_invitation_count": 0,
  "revoked_patient_count": 0,
  "created_at": "2026-12-01T10:00:00Z"
}
```

### `PATCH /api/v1/me`
**Request**: Any subset of:
```json
{
  "display_name": "Priya",
  "preferred_language": "hi",
  "caregiver_type": "nurse",
  "phone": "+91-9000000000",
  "photo_url": "https://...",
  "accepted_terms_version": "1.0",
  "accepted_privacy_version": "1.0"
}
```
> **Security**: Extra fields (`role`, `patient_id`, `status`) are strictly rejected with `422`.

### Account States (`account_state`)
- `awaiting_email_verification`: Show email verification prompt.
- `incomplete_profile`: Prompt for `display_name` and Terms/Privacy acceptance via `PATCH /api/v1/me`.
- `pending_invitation`: Fetch `GET /api/v1/invitations/mine` and show Accept Invitation flow.
- `no_linked_patients`: Show onboarding to create a patient (`POST /api/v1/patients`) or await an invitation.
- `authorized_workspace`: Route to `/caregiver/dashboard`.
- `revoked_access`: Inform caregiver their access was revoked; allow creating a new patient or accepting a new invitation.

### Invitations
- `POST /api/v1/patients/{patient_id}/invitations` (`owner` or `co_admin`):
  - Body: `{ "invited_email": "...", "role": "co_admin" | "care_provider" | "contributor", "expires_in_hours": 72 }`
  - Response (`201`): includes one-time `invitation_token` for delivery (not stored in DB).
- `GET /api/v1/patients/{patient_id}/invitations` (`owner` or `co_admin`)
- `POST /api/v1/patients/{patient_id}/invitations/{invitation_id}/cancel` (`owner` or `co_admin`)
- `GET /api/v1/invitations/mine` (returns pending invitations for authenticated verified email)
- `POST /api/v1/invitations/accept`:
  - Body: `{ "token": "<raw_invitation_token>" }`
  - Response (`200`): `PatientAccessRead`

---

## 3. Standard Error Codes

| HTTP | Code | Meaning |
|---|---|---|
| `401` | `UNAUTHENTICATED` | Missing, expired, invalid signature, wrong `iss`, or wrong `aud` JWT |
| `403` | `FORBIDDEN_PATIENT` | Role lacks required permission for this patient |
| `403` | `FORBIDDEN_CONSENT_CHANGE` | Non-owner attempted to modify patient consent settings |
| `403` | `EMAIL_NOT_VERIFIED` | Unverified email attempted to accept invitation |
| `403` | `INVITATION_EMAIL_MISMATCH` | Token belongs to a different email |
| `404` | `PATIENT_NOT_FOUND` | No active membership for requested patient |
| `409` | `INVITATION_ALREADY_USED` | Invitation was already accepted or cancelled |
| `410` | `INVITATION_EXPIRED` | Invitation past `expires_at` |
| `422` | `VALIDATION_ERROR` | Invalid payload or forbidden extra fields on `PATCH /me` |
| `503` | `INVITATIONS_SCHEMA_UNAVAILABLE` | Migration `009` not yet applied to active DB |

---

## 4. Unavailable Capabilities in Active Environment
- Until [009_caregiver_auth_and_invitations.sql](../../supabase/migrations/009_caregiver_auth_and_invitations.sql) is applied to the hosted Supabase project, invitation creation/acceptance will return `503 INVITATIONS_SCHEMA_UNAVAILABLE`, and `GET /api/v1/invitations/mine` returns `[]`.
