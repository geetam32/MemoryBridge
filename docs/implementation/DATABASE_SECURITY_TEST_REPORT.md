# Database security test report

**Hosted verification completed.** The clean standalone suite passed all seven groups and cleanup was independently verified. The table below records preparation before the run. [Actual hosted results](TASK_02B1_HOSTED_VERIFICATION_REPORT.md)

Task 2B1 added two offline fixture-failure checks. The final offline result was 102 passed and one loopback RLS skip. Hosted security checks remain unexecuted. [Hosted verification update](TASK_02B1_HOSTED_VERIFICATION_REPORT.md)

**Hosted status** Prepared but not executed. No authorized target reference, dedicated connection details or exact-fixture approval were available.

| Check | Prepared assertions | Hosted result |
| --- | --- | --- |
| Catalog and Data API | 006 field types, 005–008 tables and RLS, vector dimensions, graph composite foreign keys and private buckets | Unexecuted |
| Genuine user roles | Generated hosted Auth users and actual access tokens. Test owner/invited visibility and revoked, unrelated and anonymous denial. Check Everyday Care service-only reads. | Unexecuted |
| Protected writes | Test consent, session state/hash visibility, memory approval, answer and family publication, and negative graph composite-FK checks. Inspect worker RPC privileges for authenticated, anon and service role. | Unexecuted |
| Publication | Use the authenticated SQL role/claim context to review private-schema records. Check default isolation, owner approval and invited-caregiver denial, minimal projection, edit invalidation, rejected sources and sticky deleted-source dependencies. This is separate from genuine HTTP user RLS. | Unexecuted |
| Storage | Generated WAV, backend-mediated upload, raw actor denial, signed retrieval and expiry, approved recordings, consent-gated audio cache, and FFmpeg film signing/withdrawal | Unexecuted |
| FastAPI | Active, invalid, conflicting, expired, completed and revoked-issuer sessions. Test text-only and generic TTS when consent is denied, granted or withdrawn. Providers are mocked or protected by the egress guard. | Unexecuted |

Historical 006 permits companion answer inserts through access-only RLS. Historical 007 uses broad caregiver access for family writes. The 004 session grants and 001 patient grants require reconciliation after adding consent fields. The isolated 020 draft narrows raw write and read surfaces while preserving service-mediated APIs. These findings come from checked-in SQL, with the deployed catalog outside the scope of verification.

Hosted coverage still needed includes approved graph evidence through patient-facing endpoints, missing consent schema, and previously issued signed URLs after source or consent changes. Existing unit tests exercise several of these with fakes. Signed URL expiry and immediate revocation are separate properties.

The loopback RLS test remains independently opt-in and was skipped. See the [implementation report](TASK_02B_DATABASE_REPORT.md) for offline counts.
