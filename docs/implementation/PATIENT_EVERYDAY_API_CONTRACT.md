# Patient Everyday Care API contract

**Activation is blocked.** Migration 005 creates caregiver records without patient approval, visibility, or freshness fields. The patient route authenticates the request and returns HTTP 503 with `PATIENT_EVERYDAY_UNAVAILABLE` in the standard error envelope. It reads zero Everyday Care rows. The caregiver endpoints continue to support their current workflows.

## Request and response

- `GET /api/v1/sessions/{session_id}/everyday`. Send `X-Session-Token: <patient-access-token>` for a patient visit. An independently authorized caregiver may preview with `Authorization: Bearer <Supabase JWT>`. The existing API client attaches a caregiver bearer automatically when signed in. When both are supplied, both must authorize access to the session's patient.
- Use the header directly in any future hook. The patient route has no consumer in Task 1A and requires no query-token compatibility. The proposed Task 1A hook should drop its token query parameter.
- HTTP 400 indicates conflicting or repeated credentials. HTTP 401 indicates missing or invalid credentials. HTTP 403 means the session is inactive, expired or revoked, or the caregiver lacks access. HTTP 404 indicates the session was unavailable. HTTP 503 means the patient feed is disabled. The client should display an unavailable state for 503.
- After activation, HTTP 200 will return an array. An empty array will indicate that no entries qualify for display. Use private, non-cacheable responses and clear patient data on exit.

| Future field | Type | Meaning |
| --- | --- | --- |
| `id` | UUID string | Everyday entry identifier |
| `kind` | `"event" \| "object"` | Initial patient allowlist |
| `title` | string | Approved title |
| `detail` | string | Approved detail, possibly empty |
| `aliases` | string | Approved text, possibly empty. The SQL column is text. |
| `memory_id` | UUID string or null | Currently approved, same-patient source when applicable |
| `created_at` | ISO 8601 timestamp string | Creation time |

The future projection excludes author and assignee identities, handover notes, cover requests, permissions, AI drafts and approval audit metadata.

## Proposed schema and publication rules

Use separate audience and review state. Default existing and new records to `caregiver_private` and `unreviewed`. The audience options are `caregiver_private`, `caregiver_handover`, and `patient`. Review state distinguishes `unreviewed`, `approved`, `restricted`, and `withdrawn`. Record origin for AI suggestions and caregiver entries. Add approver ID and timestamp, reviewed revision, and a revision identifier. Keep a history of approvals and corrections. Publish only an allowlisted kind with patient audience, approved current revision, and a currently valid source when applicable.

Put approval and withdrawal behind an owner-scoped, atomic backend operation. A writer may propose edits and AI may propose drafts. An edit affecting patient-visible content creates an unreviewed revision and withdraws the old projection. Invalidate any materialized copy in the same transaction. Preserve grants that keep the internal table off the authenticated and anonymous Data API.

Add an explicit distinction between standalone and source-derived content. Key evidence by patient and immutable source revision. On read, verify same-patient ownership, current memory approval, availability and the reviewed revision. Withhold the entire entry if its source is withdrawn, restricted, superseded, missing, or cannot be checked. The current `ON DELETE SET NULL` foreign key can erase the distinction between deleted evidence and a standalone entry. Preserve a dependency marker and prevent publication when a required link is null. A deleted link must invalidate the title and detail together.

## Freshness

Record verification time separately from creation time. Record effective time, validity window, timezone, status and confirmation source where applicable. A planned activity stays tentative until confirmed. Identify completed activities as historical and suppress cancelled or stale plans from current guidance. Say “usually kept” for an object’s usual location and “last confirmed at [time]” for a verified observation. Use an unknown state when evidence is absent or stale.

Schema reconciliation, isolated RLS tests, and endpoint tests for read-time revalidation and strict field projection must pass before the frontend uses this feed. See [Database reconciliation](DATABASE_RECONCILIATION_PLAN.md).
