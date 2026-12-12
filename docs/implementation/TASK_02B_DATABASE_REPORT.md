# Memora Task 2B database report

## Final hosted verification

The clean bundle committed on standalone Supabase project `derujjjhwwfdxzkkwwwz` in Seoul. The empty-project preflight and installation-marker check passed. The approved SHA-256 bundle digest was `ab491acf0e280ffc77d55f5ae20b752f5cc231a071cd4cea1a972c58293d3441`.

| Verification | Final result |
| --- | --- |
| Hosted integration | 7 groups passed, 0 failed, 0 skipped |
| Ordinary backend regression | 102 passed, 0 failed, 1 skipped. The direct loopback RLS test remained opt-in. Six existing Starlette deprecation warnings. |
| Synthetic cleanup | Separate read-only verification found zero remaining synthetic users, records, audio cache rows, video jobs and Storage objects. The schema and installation marker remain. |
| Hosted opt-in | Disabled after verification |

All seven hosted groups passed: schema catalog, row isolation, protected writes, Everyday Care publication, private Storage, recording and cache, and session and consent. The suite used real synthetic Auth users, ordinary-user JWTs and the hosted PostgREST and Storage APIs. External generation providers were mocked or blocked. Production Everyday Care remains disabled, and the frontend, runtime application code and historical migrations were preserved. See the [hosted verification report](TASK_02B1_HOSTED_VERIFICATION_REPORT.md) for the procedure and coverage.

## Historical preparation

Preparation started from checkpoint `68cb383` on `feat/frontend-foundation`. It used Supabase CLI 3.6.0, Node 22.19.0 and Python 3.12.10. The environment was Docker-free. The first offline run had 75 passes and one skip. The preparation suite later reached 100 passes and one skip. At that checkpoint the hosted target and credentials were unavailable, so hosted execution was blocked. Those counts and that blocker describe preparation. The final results are above.

All five checksum-pinned fixture bundles passed offline PostgreSQL syntax validation with pglast 8.9. CLI v3.6.0 treats `0001` and `001` as distinct literal identifiers. The two `005` scripts share a version and are represented independently in the fixture manifest. [Migration reconciliation matrix](MIGRATION_RECONCILIATION_MATRIX.md)

## Reproduce the integration environment

From the backend directory, install the pinned hosted dependencies into the existing venv.

```powershell
.venv/Scripts/python.exe -m pip install -r integration/requirements.txt
.venv/Scripts/python.exe -m integration.unit
```

The hosted pins are **pg8000 1.31.5** and **scramp 1.4.6**. scramp 1.5.0 lacks the channel-binding helper required by this pg8000 release. The hosted setup uses project-bound legacy API keys, a project-specific session-pooler username, the Supabase CA, TLS hostname verification, an exact endpoint allowlist and a digest-bound fixture. Credentials belong only in the ignored local configuration. [Hosted setup](ISOLATED_HOSTED_SUPABASE_SETUP.md)

## Pending work

- The `everyday-only`, `ffmpeg-only`, `both-005` and `partial-006` upgrade scenarios are prepared and syntax-checked. They still require separately authorized disposable targets and actual execution.
- Production ledger, schema, grants and Storage reconciliation remains pending separate maintainer authorization. Isolated results describe the standalone project.
- Previously issued signed URLs may remain usable until expiry. Persistent per-token revocation still needs schema work. The current session check uses a 24-hour limit from `started_at` and rechecks issuer access.
