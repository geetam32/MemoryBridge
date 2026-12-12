-- Isolated prototype. Keep the schema off the Data API exposed-schema list.
create schema memora_publication;
revoke all on schema memora_publication from public, anon, authenticated;
grant usage on schema memora_publication to authenticated, service_role;

create table memora_publication.entry_review (
  entry_id uuid primary key references public.everyday_entries(id) on delete cascade,
  audience text not null default 'caregiver_private'
    check (audience in ('caregiver_private', 'caregiver_handover', 'patient')),
  review_state text not null default 'unreviewed'
    check (review_state in ('unreviewed', 'approved', 'restricted', 'withdrawn')),
  origin text not null default 'caregiver' check (origin in ('caregiver', 'ai')),
  revision bigint not null default 1 check (revision > 0),
  reviewed_revision bigint,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  source_required boolean not null default false,
  source_memory_id uuid,
  source_revision timestamptz,
  verified_at timestamptz,
  effective_at timestamptz,
  valid_until timestamptz,
  timezone text not null default 'UTC',
  information_status text not null default 'unknown'
    check (information_status in ('planned', 'confirmed', 'completed', 'cancelled', 'usual', 'last_confirmed', 'unknown')),
  check (valid_until is null or effective_at is null or valid_until > effective_at),
  check (review_state <> 'approved' or (
    reviewed_revision is not null and reviewed_revision = revision and
    approved_at is not null and verified_at is not null
  ))
);
revoke all on memora_publication.entry_review from public, anon, authenticated;
grant select, insert, update, delete on memora_publication.entry_review to service_role;

create table memora_publication.review_history (
  id bigint generated always as identity primary key,
  entry_id uuid not null,
  patient_id uuid not null,
  revision bigint not null,
  actor uuid,
  decision text not null check (decision in ('approved','withdrawn','restricted','invalidated')),
  decided_at timestamptz not null default clock_timestamp()
);
revoke all on memora_publication.review_history from public, anon, authenticated;
grant select on memora_publication.review_history to service_role;

create function memora_publication.invalidate_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into memora_publication.review_history (entry_id,patient_id,revision,actor,decision)
  select old.id,old.patient_id,revision,auth.uid(),'invalidated'
  from memora_publication.entry_review where entry_id = old.id and review_state = 'approved';
  insert into memora_publication.entry_review (entry_id,source_required,source_memory_id)
  values (old.id, old.memory_id is not null or new.memory_id is not null, coalesce(new.memory_id, old.memory_id))
  on conflict (entry_id) do update
  set revision = entry_review.revision + 1, audience = 'caregiver_private', review_state = 'unreviewed',
      reviewed_revision = null, approved_by = null, approved_at = null, verified_at = null,
      source_required = entry_review.source_required or excluded.source_required,
      source_memory_id = coalesce(excluded.source_memory_id, entry_review.source_memory_id),
      source_revision = null;
  return new;
end $$;
revoke all on function memora_publication.invalidate_entry() from public, anon, authenticated;
create trigger invalidate_everyday_publication
after update on public.everyday_entries
for each row when ((old.patient_id,old.kind,old.title,old.detail,old.aliases,old.memory_id)
                  is distinct from (new.patient_id,new.kind,new.title,new.detail,new.aliases,new.memory_id))
execute function memora_publication.invalidate_entry();

create function memora_publication.review_entry(
  p_entry uuid, p_revision bigint, p_decision text, p_effective timestamptz,
  p_until timestamptz, p_timezone text, p_status text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  item public.everyday_entries%rowtype;
  review memora_publication.entry_review%rowtype;
  evidence_revision timestamptz;
begin
  select * into item from public.everyday_entries where id = p_entry for update;
  if not found or auth.uid() is null or not exists (
    select 1 from public.caregiver_patient_access
    where patient_id=item.patient_id and caregiver_id=auth.uid() and status='active' and role='owner'
    for share
  ) then
    raise exception 'Owner approval required' using errcode='42501';
  end if;

  insert into memora_publication.entry_review (entry_id,source_required,source_memory_id)
  values (item.id,item.memory_id is not null,item.memory_id) on conflict do nothing;
  select * into review from memora_publication.entry_review where entry_id=item.id for update;
  if review.revision is distinct from p_revision then
    raise exception 'Entry revision changed' using errcode='40001';
  end if;
  if p_decision = 'approved' then
    if item.kind not in ('event','object') or p_status is null or
        (item.kind = 'event' and p_status not in ('confirmed','completed')) or
        (item.kind = 'object' and p_status not in ('usual','last_confirmed')) or
        p_effective is null or p_until is null or p_until <= greatest(p_effective,statement_timestamp()) or
        not exists (select 1 from pg_catalog.pg_timezone_names where name=p_timezone) then
      raise exception 'Entry lacks publishable status or freshness' using errcode='22023';
    end if;
    if review.source_required or item.memory_id is not null then
      select updated_at into evidence_revision from public.memories
      where id=item.memory_id and patient_id=item.patient_id and approval_status='approved' for share;
      if not found then
        raise exception 'Approved source unavailable' using errcode='22023';
      end if;
    end if;
    update memora_publication.entry_review set audience='patient',review_state='approved',
      reviewed_revision=revision,approved_by=auth.uid(),approved_at=clock_timestamp(),
      source_required=review.source_required or item.memory_id is not null,source_memory_id=item.memory_id,
      source_revision=evidence_revision,verified_at=clock_timestamp(),effective_at=p_effective,
      valid_until=p_until,timezone=p_timezone,information_status=p_status where entry_id=item.id;
  elsif p_decision in ('restricted','withdrawn') then
    update memora_publication.entry_review set audience='caregiver_private',review_state=p_decision
    where entry_id=item.id;
  else
    raise exception 'Unknown review decision' using errcode='22023';
  end if;
  insert into memora_publication.review_history(entry_id,patient_id,revision,actor,decision)
  values(item.id,item.patient_id,review.revision,auth.uid(),p_decision);
end $$;
revoke all on function memora_publication.review_entry(uuid,bigint,text,timestamptz,timestamptz,text,text)
  from public, anon, authenticated;
grant execute on function memora_publication.review_entry(uuid,bigint,text,timestamptz,timestamptz,text,text)
  to authenticated;

create function memora_publication.patient_entries(p_patient uuid)
returns table(id uuid, kind text, title text, detail text, aliases text, memory_id uuid, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.id,e.kind,e.title,e.detail,e.aliases,e.memory_id,e.created_at
  from public.everyday_entries e
  join memora_publication.entry_review r on r.entry_id=e.id
  where e.patient_id=p_patient and e.kind in ('event','object')
    and r.audience='patient' and r.review_state='approved' and r.reviewed_revision=r.revision
    and r.approved_by is not null and r.verified_at <= statement_timestamp()
    and r.effective_at <= statement_timestamp() and statement_timestamp() < r.valid_until
    and ((e.kind='event' and r.information_status in ('confirmed','completed'))
      or (e.kind='object' and r.information_status in ('usual','last_confirmed')))
    and (
      (not r.source_required and e.memory_id is null and r.source_memory_id is null)
      or (r.source_required and e.memory_id=r.source_memory_id and exists (
        select 1 from public.memories m where m.id=e.memory_id and m.patient_id=e.patient_id
          and m.approval_status='approved' and m.updated_at=r.source_revision
      ))
    )
  order by e.created_at desc,e.id
  limit 500
$$;
revoke all on function memora_publication.patient_entries(uuid) from public, anon, authenticated;
grant execute on function memora_publication.patient_entries(uuid) to service_role;
