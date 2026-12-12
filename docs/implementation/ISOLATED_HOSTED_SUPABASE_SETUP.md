# Isolated hosted Supabase setup

The clean hosted run completed on the standalone test project. Its schema remains installed and hosted opt-in is disabled. Use these setup instructions for a separately authorized empty target. [Hosted verification report](TASK_02B1_HOSTED_VERIFICATION_REPORT.md)

1. In the approved Supabase organization, create an empty standalone project named **memora-dev-test**. Confirm the plan, quota and cost limits before creation. Authorize SQL schema changes and creation and cleanup of synthetic Auth users, rows and tiny Storage objects. Avoid importing real data or copying an existing project.
2. Independently verify the 20-character reference for each project. Obtain the existing Memora reference from the maintainer or approved documentation. It serves only as a denylist identifier. Identify the authorized test project by its reference and provide approval for the exact fixture scenario and digest.
3. Copy `backend/.env.integration-test.example` to `backend/.env.integration-test` and edit the copy locally. Verify with `git check-ignore backend/.env.integration-test`. Keep credentials local and leave runtime environment files untouched.

| Field | Value to enter |
| --- | --- |
| `MEMORA_TEST_PROJECT_REF` | Approved test project reference |
| `MEMORA_EXISTING_PROJECT_REF` | Existing Memora project reference only |
| `MEMORA_TEST_SUPABASE_URL` | Exact `https://<test-ref>.supabase.co` without trailing slash |
| `MEMORA_TEST_SUPABASE_ANON_KEY` | Test project's legacy `anon` JWT |
| `MEMORA_TEST_SUPABASE_SERVICE_ROLE_KEY` | Test project's legacy `service_role` JWT |
| `MEMORA_TEST_DATABASE_URL` | Dashboard Connect direct or **session pooler** URL. Use port 5432 and database `postgres`. Percent-encode the password and omit URL queries/fragments. |
| `MEMORA_TEST_DATABASE_SSLROOTCERT` | Absolute path to the approved PEM trust anchor for the selected database endpoint. Use forward slashes in Windows dotenv paths. |
| `MEMORA_RUN_HOSTED_INTEGRATION` | Set to `1` after approval |

Direct connections require `db.<test-ref>.supabase.co` and username `postgres`. A shared session pooler must have the dashboard AWS pooler hostname and username `postgres.<test-ref>`. A hostname alone cannot bind a shared pooler to a project. The pure-Python driver checks the TLS chain and hostname. Direct connections can require IPv6. The harness's key preflight requires project-bound legacy JWTs and Supabase verifies their signatures. If the project lacks those keys or its TLS identity cannot be verified, leave hosted execution blocked pending review. [Supabase connection options](https://supabase.com/docs/guides/database/connecting-to-postgres)

## Execution

From the backend directory, use the existing venv. pg8000 1.31.5 requires the channel-binding helper provided by scramp 1.4.6, which is absent in scramp 1.5.0. Install the optional driver only for an approved hosted run. Plan generation and the ordinary suite need no driver.

```powershell
.venv/Scripts/python.exe -m pip install -r integration/requirements.txt
.venv/Scripts/python.exe -m integration.unit
.venv/Scripts/python.exe -m integration.fixtures clean
```

Review the ordered files and digest printed by the dry run. After the maintainer approves that exact bundle, reference and synthetic write/cleanup scope, run the commands below. Each asks the operator to type the approved project reference.

```powershell
.venv/Scripts/python.exe -m integration.fixtures clean --apply --approved-ref <test-ref> --approved-digest <digest>
.venv/Scripts/python.exe -m integration.hosted --approved-ref <test-ref> --approved-digest <digest>
```

Apply requires empty Auth, Storage and app schema. It uses one transaction and leaves a project-and-bundle installation marker that the suite checks before seeding. The suite opens only the approved API and database endpoints, ignores HTTP proxy settings and denies redirects in its scoped HTTP client. It attempts cleanup for generated IDs and object keys. Investigate interrupted-run leftovers only in the approved test project. Each alternate scenario requires a separately authorized empty environment.

CLI v3.6.0 uses a local target by default and explicit `--remote=<ref|branch|url>` for remote migration listing and queries. The guarded driver avoids linking the repository and requires no Docker. [CLI v3 migration guide](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3) · [Local and hosted targets](https://supabase.com/docs/guides/local-development/local-and-hosted-projects) · [CLI reference](https://supabase.com/docs/reference/cli/introduction)

## CI alternative

Propose a separately approved, manually triggered GitHub Actions workflow. Use a disposable Linux runner with Docker and pin CLI 3.6.0. Copy the reviewed sequence to a temporary runner workspace with unique timestamp prefixes and start the isolated stack there. Run schema, RLS and Storage assertions with loopback-generated keys and synthetic users. Add a separate loopback harness profile before running the current hosted cases in CI. Keep production secrets out of the workflow and retain only sanitized results. No workflow was installed, pushed or triggered.


### Proposed hosted-runner job

Keep this draft outside the active workflow directory until approved. It reconstructs the reviewed clean bundle on a disposable runner and exercises the ordinary suite. Genuine CI user/storage tests still require the loopback profile described above.

```yaml
name: Memora isolated database rehearsal
on: workflow_dispatch
permissions:
  contents: read
jobs:
  rehearse:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -r backend/requirements.txt
      - name: Render reviewed clean SQL
        working-directory: backend
        shell: bash
        run: |
          python - <<'PY'
          import os
          from pathlib import Path
          from integration.fixtures import bundle
          _, sql, digest = bundle("clean")
          path = Path(os.environ["RUNNER_TEMP"]) / "memora-fixture.sql"
          path.write_text("BEGIN;\n" + "\n".join(sql) + "\nCOMMIT;\n", encoding="utf-8")
          print("Reviewed fixture digest", digest)
          PY
      - name: Rehearse on runner only
        shell: bash
        run: |
          scratch="$RUNNER_TEMP/memora-supabase"
          mkdir -p "$scratch"
          cd "$scratch"
          npx --yes supabase@3.6.0 init
          npx --yes supabase@3.6.0 start
          npx --yes supabase@3.6.0 db query --file "$RUNNER_TEMP/memora-fixture.sql"
          npx --yes supabase@3.6.0 db query --read-only "select to_regclass('public.everyday_entries') as everyday_table"
      - name: Run offline backend checks
        working-directory: backend
        run: python -m integration.unit
```
