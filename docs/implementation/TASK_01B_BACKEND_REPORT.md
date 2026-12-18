# Memora Task 1B backend report

**Date** 2026-12-11  
**Workspace** `F:\Projects\MemoryBridge-main`  
**Branch** `feat/frontend-foundation`, HEAD `547442f`

The index and working tree started clean. Recent commits cover Task 1A, Everyday Care, the Memory Knowledge Graph, and FFmpeg/Telugu companion work. The branch and HEAD were kept. The changes cover backend code, tests, this documentation, and the startup script. Frontend source, historical SQL, and deployment configuration are unchanged.

## Scope and status

| Scope | Classification | Result |
| --- | --- | --- |
| A · Repository and isolated backend baseline | IMPLEMENTED AND VERIFIED | Reviewed Git state and current architecture. The credential-isolated HEAD suite passed 56 tests. Direct RLS was skipped. See the initial-run caveat below. |
| B · Session authorization | IMPLEMENTED AND VERIFIED | One authorizer checks token hash, active status, end timestamp, expiry and issuer access. Caregiver bearer authorization is independently verified. |
| C · Speech consent | IMPLEMENTED BUT INTEGRATION UNVERIFIED | Local tests cover STT, generic and companion TTS gating, cache withdrawal, missing schema and text-only fallback. Live consent columns, answer grants and cache policies remain unverified. |
| D · Graph evidence | IMPLEMENTED BUT INTEGRATION UNVERIFIED | Verified graph projections require current same-patient textual evidence. Tests cover withdrawal, rejection, missing and conflicting evidence and independent sources. Existing deployed provenance coverage is unknown. |
| E · Patient Everyday Care activation | BLOCKED | The security gate is active and tested. The endpoint returns 503 after authentication and reads no caregiver records. Activation, linked-memory revalidation and the success projection depend on an approved publication schema. |
| F · Companion claim verification | IMPLEMENTED AND VERIFIED | Free-form patient responses use fixed localized replies and a narrowly scoped exact approved quotation. Memory-specific answers remain deterministic. |
| G · Migration reconciliation | BLOCKED | Static dependencies, version collision, catalog checks and forward correction are documented. Ledger, schema and RLS require a separate isolated verification. |
| H · Provider readiness | PARTIALLY IMPLEMENTED | Configuration failures and synthetic media verified. Live STT/TTS, external video and hosted rendering remain unverified. |
| I · Startup script | IMPLEMENTED AND VERIFIED | Corrected the first line to `@echo off` and reviewed the launcher targets. The launcher was not run because the local backend has a configured environment file. |
| J · Interaction architecture | IMPLEMENTED AND VERIFIED | No interaction modes were written into the backend contract or database. See the architecture notes below. |
| K · Safe regression suite | IMPLEMENTED AND VERIFIED | Backend, in-process health, synthetic media, and frontend suites ran. Direct RLS requires opt-in to isolated loopback Supabase. |
| L · File ownership | IMPLEMENTED AND VERIFIED | Git diff is limited to authorized scopes. No branch, commit, deployment or migration operation was performed. |
| M · Reports and integration handoff | IMPLEMENTED AND VERIFIED | This report, the [database plan](DATABASE_RECONCILIATION_PLAN.md) and the [patient API contract](PATIENT_EVERYDAY_API_CONTRACT.md). |

## Session authorization and compatibility

The previous helper compared the token hash without checking age, active state or issuer revocation. Some routes checked status independently, and Memory Explorer passed an unsupported keyword to the helper. Session status comes from migration 004. For patient credentials this patch uses a **24-hour absolute lifetime** derived from timezone-aware `started_at`, a policy choice made for Task 1B. Missing, malformed and future start times fail closed. Paused and completed visits and any visit with an end timestamp are inaccessible with a patient token. A caregiver-only request can manage a paused visit, and a patient can complete an active visit using the existing Stop-and-exit flow. Completion is terminal through the API. The update checks the previously authorized state and, for a patient request, the token hash.

Revocation is enforced through completion, hash rotation if performed by a trusted administrator, or the session issuer losing active patient access. A dedicated per-token revocation field is absent. Regranting issuer access can restore a still-active token within the lifetime window. Persistent revocation and atomic access checks require verified schema work.

The existing frontend appends `?token=` on patient requests and attaches the Supabase bearer for signed-in caregivers. Legacy routes still accept the query parameter. Requests with both credentials must independently authorize the same patient; the bearer cannot rescue a rejected token. Different header/query token values or repeated fields are rejected. API responses use no-store/no-referrer headers on these routes and Uvicorn access records strip query strings. Hosted proxies, client history and frontend routes are separate exposure surfaces. A follow-up should exchange a short-lived one-time link code, discard it from the URL, and use headers for API access.

Collection ownership is checked on session creation. Patient-facing memory, voice, film and family-related memory lookups stay within patient scope and honor the selected collection. Activity writes check linked memory approval and ownership. Family media signing accepts dedicated patient family paths in private buckets. Existing family assets outside that path convention need inventory before restoring playback. The patient Memory Explorer uses the same evidence gate as graph context and returns an empty projection for collection visits until graph provenance can be scoped more precisely.

## Consent and speech providers

The previous generic TTS route skipped consent, and the cache lookup preceded consent enforcement. Every cloud speech entry point now checks current consent for the authorized patient and requires literal true. Missing columns or unavailable consent data fail closed. Text-only turns can work without consent or migration 006. Memory taps can still use local deterministic text and uploaded recordings when the answers table is missing. Approved-memory recordings are kept separate from generated speech. The API offers no cloning or family voice selection. Only a patient owner can update consent through FastAPI.

Synthesized cache access requires current consent, a consent update timestamp, patient and approved memory scope, and the current answer/text/voice key. A new grant does not select files generated under a prior grant. Previously issued signed URLs can remain usable until expiry, and cached bytes are retained. Hosted storage policies, retention and deletion need verification. The API checks the current database at request time. A withdrawal racing an already authorized call can still leave that call in flight.

| Provider selection | STT | TTS |
| --- | --- | --- |
| `azure` with Azure key and region | Azure regional speech endpoint, normalized WAV, locale by language | Azure regional neural voice, SSML, MP3 |
| `azure` missing credentials or configured `gemini` | Groq Whisper if its key is set, then Gemini if its effective STT key is set. Gemini uses the STT-specific key or general Gemini key. | Gemini with the general Gemini key and a prebuilt voice. Groq is not a TTS fallback. |
| `disabled`, unknown provider or no usable credentials | Safe 503 before audio normalization | Safe 503 for direct TTS, text fallback in companion |

Azure operation failures do not automatically trigger another provider. Azure, Groq and Gemini model/locale/voice compatibility, particularly Telugu and mixed-language speech, still needs a credentialed smoke test. After authorization, use an isolated synthetic patient with consent and pre-recorded synthetic English, Telugu, and mixed-language clips. Check STT and TTS independently with the selected region/model/voice, verify output format, recognition and natural pronunciation, then withdraw consent and verify denial. Keep the provider selection unchanged until the test is planned. For video, the local FFmpeg/FFprobe tests exercised synthetic renders, versioning, approval, playback gating and source withdrawal. A future hosted test should verify worker claim RPC, private storage round trip, FFmpeg/FFprobe with `libx264`, AAC, `libass`, and Telugu font availability. Test external Magic Hour or Replicate separately with authorized sandbox credentials, synthetic assets and an approved spend budget.

## Graph, derivatives and companion

A verified node or edge formerly qualified on its status alone. Patient retrieval now checks a current approved memory and exact evidence text, including both verified endpoints for each relationship. Names and descriptions qualify independently and unsupported descriptions are omitted. A relationship requires an explicit directed fact in approved text. Ambiguous same-label descriptions and edges marked conflicting are suppressed. A valid independent source can support the same fact after another source is withdrawn. Missing, altered or inaccessible sources cannot publish derived graph facts. This deliberately omits legacy facts backed only by profile links, unstructured extracted excerpts, or unverifiable prose. The caregiver graph editing and audit history are retained.

The companion formerly allowed free-form answers once a cited ID matched. The patient conversation now keeps unknown personal facts unknown, quotes approved historical story text for an explicit story request when exactly one memory is in scope, and responds to stop/pause with a fixed reply. Memory-specific voice queries match approved labels or conservative phrases instead of broad keywords such as “where.” Retrieved text is never passed as model instructions in these paths. Prior assistant turns are excluded from patient history and prompts because stored IDs cannot reliably verify old text. Film delivery requires source IDs and all sources still approved. There is no comprehensive version cascade for edited source content, revocation of previously issued URLs, or historical derivative deletion. An eventual orchestrator needs typed facts, source revision and audience records, conflict and effective-time handling, and an audited response policy. Existing free text can itself contain inaccuracies, so an approved quotation is not a guarantee of factual correctness.

## Interaction architecture

The Task 1A mapping of `explore` to `independent`, `together` to `simplified`, and `comfort` to `assisted` is transitional UI behavior. The approved feature-level interaction modes are Independent, AI-Guided, Caregiver-Assisted (including Memora Together), and Caregiver-Operated. Future MAIE and personalization should treat interaction mode, UI complexity, selected activity, and Comfort Mode as separate inputs. No `visit_mode` column is required for Task 1B.

## Verification

| Command | Passed | Failed | Skipped | Notes |
| --- | ---: | ---: | ---: | --- |
| HEAD archive in a temporary workspace · backend venv `python -X utf8 -` invoking `pytest.main(['-q', '-ra', '--tb=short'])` | 56 | 0 | 1 | Synthetic settings and loopback guard. Eight Starlette/Supabase deprecation warnings. |
| Working tree via backend venv `python -X utf8 -` invoking `pytest.main(['-q', '-ra', '--tb=short', absolute_tests_path])` | 75 | 0 | 1 | Clean temporary working directory, synthetic settings, no backend .env loaded, loopback guard. Six Starlette deprecation warnings. FastAPI import and health run in-process. |
| `npm test` from `frontend` | 22 | 0 | 0 | React act warnings, React Router future flags, and jsdom's unimplemented media pause diagnostic. |
| `git diff --check` | — | — | — | Passed. No whitespace errors. |

The first baseline launch used `python -m pytest -q --ignore=tests/test_rls_direct.py` from the backend directory. It loaded the local environment and was interrupted. Existing graph hooks and a graph retrieval test could reach configured services with synthetic fixtures. Outbound calls and effects from that attempt were not independently verified. The guarded reruns used a temporary working directory and placeholder configuration. Two intermediate baseline attempts surfaced Windows event-loop socket restrictions and a missing placeholder Supabase key. Correcting the harness yielded the 56-test baseline above. One post-edit collection attempt found a test importing the removed prompt constant. That assertion was replaced with a response-behavior check. The test suite now blocks off-loopback connections and mocks memory graph hooks at the memory API test boundary. The direct RLS test requires explicit opt-in and a loopback target.

## Files and next step

- API and authorization changes in `backend/app/api/v1/{sessions,conversation,everyday,family,memory_graph,patients}.py` and `backend/app/main.py`.
- Evidence, companion and provider changes in `backend/app/services/memory_graph_service.py`, `backend/app/repositories/memory_graph_repository.py`, `backend/app/agents/conversation_companion.py`, and `backend/app/providers/speech.py`.
- Regression coverage in `backend/tests/`, including `test_patient_security.py` and the network guard in `conftest.py`.
- Startup fix in `start-dev.bat` and three Task 1B reports in `docs/implementation/`.

Before activating patient Everyday Care, an authorized maintainer needs to obtain the ledger and schema-only inventory, provision disposable Supabase, run direct RLS and Storage tests, and approve the forward-only publication schema. That isolated reconciliation is the recommended next implementation task. The provider smoke test is a separate integration check.
