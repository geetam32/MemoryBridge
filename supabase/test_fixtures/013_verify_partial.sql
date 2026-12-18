-- Refuse to treat an arbitrary divergent schema as this specific fixture.
do $$
begin
  if not exists (
    select 1 from information_schema.columns where table_schema='public' and table_name='patients'
      and column_name='speech_cloud_consent' and data_type='boolean' and is_nullable='NO'
      and column_default='false'
  ) or not exists (
    select 1 from information_schema.columns where table_schema='public' and table_name='patients'
      and column_name='speech_consent_updated_at' and data_type='timestamp with time zone'
      and is_nullable='YES' and column_default is null
  ) or exists (
    select 1 from information_schema.columns where table_schema='public' and table_name='memories'
      and column_name in ('location_text','group_caption')
  ) or to_regclass('public.memory_companion_answers') is not null
    or to_regclass('public.companion_audio_cache') is not null then
    raise exception 'Unexpected partial 006 catalog';
  end if;
end $$;
