# Memora Task 2B1 hosted verification

**Workspace** Memora on `feat/frontend-foundation`, checkpoint `68cb383`. The earlier Task 2B workspace changes and untracked `supabase/.temp/` were preserved.

**Outcome** Clean reconstruction and hosted integration checks passed on the standalone test project `derujjjhwwfdxzkkwwwz` (Seoul). CLI project metadata verified that its reference differs from the previously verified existing Memora reference. No project was created, no plan was upgraded, and no production database connection, migration, or deployment was made.

## Executed checks

| Workstream | Classification | Evidence |
| --- | --- | --- |
| Test configuration and identity | IMPLEMENTED AND VERIFIED | Project-scoped legacy API keys and session pooler DSN were stored in the ignored environment file. Directly verified the installation marker's reference and exact digest. |
| TLS and driver | IMPLEMENTED AND VERIFIED | Downloaded the CA from the same source used by the Supabase dashboard. pg8000 verified the CA chain and session-pooler hostname. |
| Clean reconstruction | IMPLEMENTED AND VERIFIED | Applied the approved fixture sequence in one transaction. Digest `ab491acf0e280ffc77d55f5ae20b752f5cc231a071cd4cea1a972c58293d3441`. The empty-project preflight passed. The commit and installation marker were verified. |
| Hosted Auth and direct RLS | IMPLEMENTED AND VERIFIED | Real synthetic Auth users and ordinary-user tokens. Owner and invited access, revoked and unrelated denial, anonymous restrictions and protected writes passed. |
| Catalog, Memory and Knowledge Graph | IMPLEMENTED AND VERIFIED | Catalog check passed for migration 006 column types, selected 005–008 table RLS flags, vector dimensions, graph composite ownership constraints and private buckets. Verified memory approval restrictions, protected graph ownership and worker RPC grants. |
| Everyday Care prototype | IMPLEMENTED AND VERIFIED | Private projection, owner approval and invited caregiver denial, exact reviewed revision, edit invalidation, source rejection and sticky source dependency passed. Production FastAPI still returns HTTP 503. |
| Private Storage, recording and film | IMPLEMENTED AND VERIFIED | Backend-mediated upload, raw reads/writes denied, signed retrieval and expiry, recording and cache consent distinctions, and film signing/source withdrawal passed. Immediate revocation of an already signed URL remains unverified. |
| FastAPI sessions and consent | IMPLEMENTED AND VERIFIED | Active, invalid, conflicting, expired, completed and revoked-issuer cases passed. Generic TTS grant and withdrawal, cache consent, and text-only interaction passed using mocked speech providers. |
| Synthetic cleanup | IMPLEMENTED AND VERIFIED | A separate read-only query found zero Auth users, patients, memories, Everyday records, sessions, Storage objects, cache rows and video jobs. The schema and marker remain. Hosted opt-in is disabled. |
| Four historical upgrades | PREPARED BUT NOT EXECUTED | The alternate fixtures need separately approved disposable targets. No test project was reset. |
| Existing Memora reconciliation | BLOCKED | Requires separate production authorization and a read-only ledger, schema, and grants comparison. Isolated results establish only the test project's behavior. |

## Commands and results

| Command | Result |
| --- | --- |
| `python -m integration.fixtures clean --apply --approved-ref <test-ref> --approved-digest <digest>` | Committed on the standalone test project |
| `python -m integration.hosted --approved-ref <test-ref> --approved-digest <digest>` | 7 groups passed, 0 failed, 0 skipped |
| `python -m integration.unit` | 102 passed, 0 failed, 1 skipped. The direct loopback RLS test remained skipped by design. Six existing Starlette deprecation warnings. |
| Guarded read-only check after the suite | Marker matched and all eight cleanup counts were zero |

The first apply attempt stopped during TLS setup, before SQL. pg8000 1.31.5 calls a channel-binding helper unavailable in scramp 1.5.0. Installing scramp 1.4.6 restored that helper and the same approved SQL bundle then committed. The setup guide records both versions. No approved fixture content changed. No external generation provider was called.

The test database password was shared in chat. Rotate the **test project's** database password before future use and update the ignored local file. Production credentials remain outside this task.
