# Everyday Care publication schema proposal

**Verified on the isolated clean project.** Owner review, invited caregiver denial, edit invalidation, source withdrawal and deletion, and minimum projection passed. The production endpoint remains disabled. [Actual hosted verification](TASK_02B1_HOSTED_VERIFICATION_REPORT.md)

Task 2B1 left prototype SQL and the production HTTP 503 gate unchanged. Actual publication behavior awaits the approved isolated run. [Hosted verification update](TASK_02B1_HOSTED_VERIFICATION_REPORT.md)

**Status** Scratch SQL is prepared and parser-checked. Hosted execution is blocked. The production endpoint continues to return authenticated HTTP 503.

The [prototype SQL](../../supabase/test_fixtures/021_everyday_prototype.sql) keeps review data outside the exposed Data API. It represents audience, review state, record origin, current and reviewed revision, approver and approval time, source identity and revision, verification and effective times, validity deadline, time zone and information status. Existing and new rows without review stay private. A future service-mediated AI draft writer can explicitly set the origin. The audit table records approvals, restrictions, withdrawals and invalidations.

The approval function locks the entry and active owner access, checks the expected revision and writes the publication decision and history atomically. Changes to patient ownership, kind, text, aliases or the memory link invalidate review. A sticky dependency marker survives an evidence link being set to null. Legacy null links cannot establish that a historical row was standalone. Require explicit provenance review for those rows before rollout.

The service-only projection returns `id`, `kind`, `title`, `detail`, `aliases`, `memory_id` and `created_at`. It allows confirmed/completed events and usual/last-confirmed object locations during the reviewed validity window. Private, handover, unreviewed, restricted, withdrawn, stale, cancelled and unknown information stays out. It revalidates patient ownership, current approval and current source revision at read time. If they cannot be proved, it withholds the title and detail along with the rest of the entry. The future FastAPI caller must derive patient identity from the authorized session.

The prototype uses source `updated_at` as a conservative revision proxy. Dedicated immutable source revisions, concurrent-edit integration tests, and an owner-operated publication API are future work. Verify full provenance, time boundaries, role restrictions, field projection and race handling before patient activation.
