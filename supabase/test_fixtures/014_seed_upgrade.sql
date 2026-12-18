-- Synthetic witness rows in the same transaction as the historical upgrade.
create temporary table task02b_witness(owner_id uuid, patient_id uuid, memory_id uuid, entry_id uuid, track_id text) on commit drop;
insert into task02b_witness (owner_id,patient_id,memory_id) values (gen_random_uuid(),gen_random_uuid(),gen_random_uuid());
insert into auth.users(id,email) select owner_id,owner_id::text || '@example.invalid' from task02b_witness;
insert into public.patients(id,display_name,created_by)
select patient_id,'Task 2B synthetic patient',owner_id from task02b_witness;
insert into public.memories(id,patient_id,title,created_by)
select memory_id,patient_id,'Task 2B synthetic memory',owner_id from task02b_witness;


do $$
begin
  if to_regclass('public.everyday_entries') is not null then
    update task02b_witness set entry_id=gen_random_uuid();
    insert into public.everyday_entries(id,patient_id,kind,title,author_id,author_name)
    select entry_id,patient_id,'event','Task 2B synthetic event',owner_id,'Synthetic author'
    from task02b_witness;
  end if;
  if to_regclass('public.permitted_music_tracks') is not null then
    update task02b_witness set track_id='task02b-' || gen_random_uuid()::text;
    insert into public.permitted_music_tracks(id,title,is_active)
    select track_id,'Task 2B synthetic track',false from task02b_witness;
  end if;
end $$;
