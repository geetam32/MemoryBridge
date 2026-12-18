# Caregiver Role & Permission Matrix (Task 04A)

## 1. Role Normalization & Legacy Mapping

Existing records in `public.caregiver_patient_access` use `role in ('owner', 'family')`.
Task 04A preserves all historical rows and maps them explicitly via `app/core/permissions.py`:

| Database / Legacy Value | Canonical Role | Display Name | Notes |
|---|---|---|---|
| `owner` | `owner` | Owner / Administrator | Full control; last active owner cannot be revoked. |
| `co_admin` | `co_admin` | Co-Administrator | Manages care team & non-owner members; no publishing/consent/delete. |
| `care_provider` | `care_provider` | Care Provider | Edits patient profile, runs sessions, views insights. |
| `contributor` | `contributor` | Contributor | Contributes draft memories, media, and graph entities. |
| `family` (legacy) | `contributor` | Contributor (Legacy Family) | Mapped automatically to `contributor` permissions. |

---

## 2. Permission Matrix

| Capability / Permission | `owner` | `co_admin` | `care_provider` | `contributor` (`family`) | Enforcement |
|---|:---:|:---:|:---:|:---:|---|
| `view_patient` | Yes | Yes | Yes | Yes | `require_patient_access` / RLS `has_patient_access` |
| `edit_patient_profile` (name, language, non-consent prefs) | Yes | Yes | Yes | No | `require_patient_permission("edit_patient_profile")` |
| `manage_consent` (`speech_cloud_consent`, `allow_cloud_voice`, `consent_by`) | **Yes** | **No** | **No** | **No** | `PatientService.update_patient` (`403 FORBIDDEN_CONSENT_CHANGE`) |
| `delete_patient` | **Yes** | No | No | No | `is_patient_owner` (RLS) |
| `list_access` (view care team) | Yes | Yes | No | No | `require_patient_permission("list_access")` |
| `manage_members` (non-owner/non-co_admin) | Yes | Yes | No | No | `require_patient_permission("manage_members")` |
| Grant/revoke `owner` or `co_admin` | **Yes** | **No** | No | No | `PatientService.grant_access` / `update_access` (`403`) |
| `manage_invitations` (create, list, cancel) | Yes | Yes | No | No | `require_patient_permission("manage_invitations")` |
| `contribute_memories` (drafts, upload media, observations) | Yes | Yes | Yes | Yes | `require_patient_access` |
| `publish_memories` (approve/reject/unpublish/delete memories, approve videos/answers) | **Yes** | **No** | **No** | **No** | `require_patient_owner` (`403 FORBIDDEN_PATIENT`) |
| `manage_sessions` (create/update reminiscence sessions) | Yes | Yes | Yes | No | `require_patient_access` / service checks |
| `view_insights` | Yes | Yes | Yes | No | `require_patient_access` |
| `edit_knowledge_graph` (create/edit nodes & edges) | Yes | Yes | Yes | Yes | `require_patient_access` |
| Delete Knowledge Graph nodes/edges | **Yes** | No | No | No | `require_patient_owner` |

---

## 3. Patient-Device Sessions Isolation

- Patient-facing sessions (`/experience/{sessionId}?token=...`) authenticate via `reminiscence_sessions.access_token_hash` (`authorize_session_access`).
- Patient-device tokens are scoped strictly to a single `session_id` and `patient_id`, and **never** grant caregiver privileges, profile edits, publishing, consent changes, or membership management.
