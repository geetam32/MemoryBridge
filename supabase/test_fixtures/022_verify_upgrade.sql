do $$
begin
  if not exists (
    select 1 from task02b_witness w join public.memories m on m.id=w.memory_id and m.patient_id=w.patient_id
    join public.patients p on p.id=w.patient_id and p.created_by=w.owner_id
    where m.title='Task 2B synthetic memory' and p.display_name='Task 2B synthetic patient'
  ) then raise exception 'Upgrade failed to preserve witness records'; end if;
  if exists (
    select 1 from task02b_witness w where w.entry_id is not null and not exists (
      select 1 from public.everyday_entries e where e.id=w.entry_id and e.patient_id=w.patient_id
        and e.title='Task 2B synthetic event'
    )
  ) or exists (
    select 1 from task02b_witness w where w.track_id is not null and not exists (
      select 1 from public.permitted_music_tracks t where t.id=w.track_id
        and t.title='Task 2B synthetic track' and not t.is_active
    )
  ) then raise exception 'Upgrade failed to preserve historical 005 witnesses'; end if;
end $$;
delete from public.patients p using task02b_witness w where p.id=w.patient_id;
delete from auth.users u using task02b_witness w where u.id=w.owner_id;
delete from public.permitted_music_tracks t using task02b_witness w where t.id=w.track_id;
