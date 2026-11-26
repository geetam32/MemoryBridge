"""Static SQL contract tests for Migrations 002 & 003 (local, unapplied)."""

from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
MIGRATION_002 = (ROOT / "supabase" / "migrations" / "002_memories_media_and_approvals.sql").read_text(
    encoding="utf-8"
)
MIGRATION_003 = (ROOT / "supabase" / "migrations" / "003_memory_approval_rpcs.sql").read_text(
    encoding="utf-8"
)


def test_migration_003_preserves_original_suggestion_snapshot_before_update():
    # v_prev_json must be captured from v_sug.suggestion_json BEFORE update ... returning * into v_sug
    rpc_section = MIGRATION_003[MIGRATION_003.index("create or replace function public.rpc_review_suggestions"):]
    capture_idx = rpc_section.index("v_prev_json := v_sug.suggestion_json;")
    update_idx = rpc_section.index("update public.memory_ai_suggestions")
    audit_idx = rpc_section.index("insert into public.approval_audit_logs")
    assert capture_idx < update_idx < audit_idx
    assert "'before', v_prev_json" in rpc_section
    assert "'after', v_updated_json" in rpc_section


def test_migration_003_explicit_null_empty_malformed_and_role_guards():
    # Explicit NULL checks instead of relying on SQL 3VL
    assert "if p_patient_id is null or p_memory_id is null or p_actor_id is null then" in MIGRATION_003
    assert "if p_new_status is null or p_new_status not in" in MIGRATION_003
    assert "if p_action is null or p_action not in" in MIGRATION_003
    assert "if p_items is null" in MIGRATION_003
    assert "jsonb_typeof(p_items) is distinct from 'array'" in MIGRATION_003
    assert "jsonb_array_length(p_items) = 0" in MIGRATION_003

    # Malformed item & edits checks
    assert "jsonb_typeof(v_item) is distinct from 'object'" in MIGRATION_003
    assert "not (v_item ? 'suggestion_id')" in MIGRATION_003
    assert "not (v_item ? 'version')" in MIGRATION_003
    assert "jsonb_typeof(v_edits) is distinct from 'object'" in MIGRATION_003

    # Explicit reviewer role enforcement in rpc_review_suggestions
    assert "if v_role not in ('owner', 'family') then" in MIGRATION_003

    # No-op transition guards
    assert "if v_prev_status = p_new_status then" in MIGRATION_003
    assert "if v_prev_status = v_new_status then" in MIGRATION_003


def test_unpublish_memory_audit_action_consistent_between_002_and_003():
    assert "'unpublish_memory'" in MIGRATION_002
    assert "v_action := 'unpublish_memory';" in MIGRATION_003


def test_security_definer_search_path_and_execute_privileges():
    matches = re.findall(r"set search_path = ([^\n]+)", MIGRATION_003)
    assert len(matches) == 2
    assert all(m.strip() == "pg_catalog, public" for m in matches)
    assert "revoke execute on function public.rpc_set_memory_approval" in MIGRATION_003
    assert "revoke execute on function public.rpc_review_suggestions" in MIGRATION_003
    assert "from public, anon, authenticated;" in MIGRATION_003
    assert "to service_role;" in MIGRATION_003
