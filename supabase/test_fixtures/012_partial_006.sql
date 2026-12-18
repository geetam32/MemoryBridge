-- Fixture-only known partial 006 shape. This exact DDL is a subset of 006.
alter table public.patients
  add column speech_cloud_consent boolean not null default false,
  add column speech_consent_updated_at timestamptz;
