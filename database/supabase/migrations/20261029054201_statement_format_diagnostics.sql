-- Anonymous structural diagnostics only: no source text, values or identifiers.
alter table public.statement_format_observations
 add column if not exists failure_stage text,
 add column if not exists profile_id text,
 add column if not exists profile_version integer,
 add column if not exists date_shape text;
alter table public.statement_format_observations
 add constraint statement_format_failure_stage_check check (failure_stage is null or failure_stage in ('odl_structured','native_gate','ocr_geometry','date_order','quality_gate')),
 add constraint statement_format_profile_id_check check (profile_id is null or profile_id ~ '^[a-z0-9_-]{1,64}$'),
 add constraint statement_format_profile_version_check check (profile_version is null or profile_version > 0),
 add constraint statement_format_date_shape_check check (date_shape is null or (length(date_shape) <= 48 and date_shape ~ '^[9A/. ,:()+-]+$'));
comment on column public.statement_format_observations.failure_stage is 'Bounded deterministic extraction stage; never an exception message.';
comment on column public.statement_format_observations.date_shape is 'Character-class date shape only. Never the printed source date.';
