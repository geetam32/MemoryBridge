-- Phase 2 Extension: Transactional RPCs for Memory Publishing & AI Suggestion Reviews.
-- Ensures memory/suggestion status updates and approval_audit_logs inserts
-- execute atomically inside a single PostgreSQL transaction.
-- Depends on 001_auth_and_patients.sql and 002_memories_media_and_approvals.sql.
-- LOCAL AND UNAPPLIED — DO NOT EXECUTE AUTOMATICALLY.

begin;

-- 1. Atomic memory-level approval / rejection / unpublish (owner-only)
create or replace function public.rpc_set_memory_approval(
  p_patient_id uuid,
  p_memory_id uuid,
  p_actor_id uuid,
  p_actor_label text,
  p_new_status text,
  p_note text default null
)
returns public.memories
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role text;
  v_memory public.memories;
  v_prev_status text;
  v_action text;
  v_approved_by uuid;
  v_approved_at timestamptz;
begin
  if p_patient_id is null or p_memory_id is null or p_actor_id is null then
    raise exception 'INVALID_ARGUMENT: Required UUID arguments must not be null';
  end if;

  if p_new_status is null or p_new_status not in ('approved', 'rejected', 'pending_review') then
    raise exception 'INVALID_STATUS: Unsupported target status %', p_new_status;
  end if;

  if char_length(trim(coalesce(p_actor_label, ''))) = 0 then
    raise exception 'INVALID_ACTOR: actor_label must not be empty';
  end if;

  select role into v_role
  from public.caregiver_patient_access
  where caregiver_id = p_actor_id
    and patient_id = p_patient_id
    and status = 'active'
  limit 1;

  if v_role is null then
    raise exception 'PATIENT_NOT_FOUND';
  end if;

  if v_role <> 'owner' then
    raise exception 'FORBIDDEN_PATIENT: Only a patient owner can publish or unpublish memories';
  end if;

  select * into v_memory
  from public.memories
  where id = p_memory_id
    and patient_id = p_patient_id
  for update;

  if not found then
    raise exception 'MEMORY_NOT_FOUND';
  end if;

  v_prev_status := v_memory.approval_status;

  if v_prev_status = p_new_status then
    raise exception 'INVALID_TRANSITION: Memory is already in status %', p_new_status;
  end if;

  if p_new_status = 'approved' then
    v_action := 'approve_memory';
    v_approved_by := p_actor_id;
    v_approved_at := pg_catalog.now();
  elsif p_new_status = 'rejected' then
    v_action := 'reject_memory';
    v_approved_by := null;
    v_approved_at := null;
  else
    v_action := 'unpublish_memory';
    v_approved_by := null;
    v_approved_at := null;
  end if;

  update public.memories
  set
    approval_status = p_new_status,
    approved_by = v_approved_by,
    approved_at = v_approved_at
  where id = p_memory_id
    and patient_id = p_patient_id
  returning * into v_memory;

  insert into public.approval_audit_logs (
    patient_id,
    memory_id,
    suggestion_id,
    target_type,
    target_id,
    actor_type,
    actor_id,
    actor_label,
    action,
    previous_status,
    new_status,
    changes_json
  ) values (
    p_patient_id,
    p_memory_id,
    null,
    'memory',
    p_memory_id,
    'caregiver',
    p_actor_id,
    trim(p_actor_label),
    v_action,
    v_prev_status,
    p_new_status,
    jsonb_build_object(
      'before', jsonb_build_object('approval_status', v_prev_status),
      'after', jsonb_build_object('approval_status', p_new_status),
      'note', p_note
    )
  );

  return v_memory;
end;
$$;

-- 2. Atomic single or bulk AI suggestion review (owner & family)
create or replace function public.rpc_review_suggestions(
  p_patient_id uuid,
  p_actor_id uuid,
  p_actor_label text,
  p_action text, -- 'approve' | 'reject'
  p_items jsonb  -- [{"suggestion_id": uuid, "version": int, "edits": {...}, "review_note": "..."}]
)
returns setof public.memory_ai_suggestions
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role text;
  v_item jsonb;
  v_sug_id uuid;
  v_expected_ver int;
  v_edits jsonb;
  v_note text;
  v_sug public.memory_ai_suggestions;
  v_prev_status text;
  v_prev_json jsonb;
  v_new_status text;
  v_audit_action text;
  v_batch_id uuid;
  v_is_bulk boolean;
  v_has_edits boolean;
  v_updated_json jsonb;
begin
  if p_patient_id is null or p_actor_id is null then
    raise exception 'INVALID_ARGUMENT: Required UUID arguments must not be null';
  end if;

  if p_action is null or p_action not in ('approve', 'reject') then
    raise exception 'INVALID_ACTION: Unsupported review action %', p_action;
  end if;

  if p_items is null
     or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'INVALID_ITEMS: At least one suggestion must be explicitly selected';
  end if;

  if char_length(trim(coalesce(p_actor_label, ''))) = 0 then
    raise exception 'INVALID_ACTOR: actor_label must not be empty';
  end if;

  select role into v_role
  from public.caregiver_patient_access
  where caregiver_id = p_actor_id
    and patient_id = p_patient_id
    and status = 'active'
  limit 1;

  if v_role is null then
    raise exception 'PATIENT_NOT_FOUND';
  end if;

  if v_role not in ('owner', 'family') then
    raise exception 'FORBIDDEN_PATIENT: Only owner or family caregivers can review suggestions';
  end if;

  v_is_bulk := jsonb_array_length(p_items) > 1;
  v_batch_id := case when v_is_bulk then pg_catalog.gen_random_uuid() else null end;
  v_new_status := case when p_action = 'approve' then 'approved' else 'rejected' end;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if v_item is null or jsonb_typeof(v_item) is distinct from 'object' then
      raise exception 'INVALID_ITEMS: Each suggestion item must be a JSON object';
    end if;

    if not (v_item ? 'suggestion_id') or (v_item ->> 'suggestion_id') is null then
      raise exception 'INVALID_ITEMS: suggestion_id is required';
    end if;

    v_sug_id := public.try_parse_uuid(v_item ->> 'suggestion_id');
    if v_sug_id is null then
      raise exception 'INVALID_ITEMS: suggestion_id must be a valid UUID';
    end if;

    if not (v_item ? 'version')
       or jsonb_typeof(v_item -> 'version') is distinct from 'number'
       or (v_item ->> 'version') !~ '^[0-9]+$' then
      raise exception 'INVALID_ITEMS: version must be a positive integer';
    end if;

    v_expected_ver := (v_item ->> 'version')::int;
    if v_expected_ver < 1 then
      raise exception 'INVALID_ITEMS: version must be >= 1';
    end if;

    v_edits := v_item -> 'edits';
    v_has_edits := false;
    if v_edits is not null and jsonb_typeof(v_edits) <> 'null' then
      if jsonb_typeof(v_edits) is distinct from 'object' then
        raise exception 'INVALID_EDITS: edits must be a JSON object';
      end if;
      if p_action = 'reject' then
        raise exception 'INVALID_EDITS: edits are not permitted when rejecting a suggestion';
      end if;
      v_has_edits := true;
    end if;

    v_note := v_item ->> 'review_note';

    select * into v_sug
    from public.memory_ai_suggestions
    where id = v_sug_id
      and patient_id = p_patient_id
    for update;

    if not found then
      raise exception 'SUGGESTION_NOT_FOUND: %', v_sug_id;
    end if;

    if v_sug.version <> v_expected_ver then
      raise exception 'CONFLICT: Suggestion % has stale version', v_sug_id;
    end if;

    v_prev_status := v_sug.status;
    if v_prev_status = v_new_status then
      raise exception 'INVALID_TRANSITION: Suggestion % is already %', v_sug_id, v_new_status;
    end if;

    v_prev_json := v_sug.suggestion_json;
    v_updated_json := case
      when p_action = 'approve' and v_has_edits
        then v_prev_json || v_edits
      else v_prev_json
    end;

    if v_is_bulk then
      v_audit_action := case
        when p_action = 'approve' then 'bulk_approve_suggestions'
        else 'bulk_reject_suggestions'
      end;
    else
      v_audit_action := case
        when p_action = 'approve' and v_has_edits
          then 'edit_and_approve_suggestion'
        when p_action = 'approve' then 'approve_suggestion'
        else 'reject_suggestion'
      end;
    end if;

    update public.memory_ai_suggestions
    set
      status = v_new_status,
      suggestion_json = v_updated_json,
      reviewed_by = p_actor_id,
      reviewed_at = pg_catalog.now(),
      review_note = coalesce(v_note, review_note),
      version = version + 1
    where id = v_sug_id
      and patient_id = p_patient_id
      and version = v_expected_ver
    returning * into v_sug;

    insert into public.approval_audit_logs (
      patient_id,
      memory_id,
      suggestion_id,
      target_type,
      target_id,
      actor_type,
      actor_id,
      actor_label,
      action,
      previous_status,
      new_status,
      batch_id,
      changes_json
    ) values (
      p_patient_id,
      v_sug.memory_id,
      v_sug_id,
      'suggestion',
      v_sug_id,
      'caregiver',
      p_actor_id,
      trim(p_actor_label),
      v_audit_action,
      v_prev_status,
      v_new_status,
      v_batch_id,
      jsonb_build_object(
        'before', v_prev_json,
        'after', v_updated_json,
        'note', v_note
      )
    );

    return next v_sug;
  end loop;

  return;
end;
$$;

revoke execute on function public.rpc_set_memory_approval(uuid, uuid, uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.rpc_set_memory_approval(uuid, uuid, uuid, text, text, text)
  to service_role;

revoke execute on function public.rpc_review_suggestions(uuid, uuid, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.rpc_review_suggestions(uuid, uuid, text, text, jsonb)
  to service_role;

commit;
