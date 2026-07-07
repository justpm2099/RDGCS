create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  display_name text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references users(id) on delete set null,
  type text not null check (type in ('image', 'video', 'short_drama')),
  title text not null,
  description text,
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  source_language text default 'zh',
  target_language text default 'en',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_owner_id on projects(owner_id);
create index if not exists idx_projects_type on projects(type);

create table if not exists intent_sessions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  raw_input text not null,
  content_type text not null check (content_type in ('image', 'video', 'short_drama')),
  user_goal text,
  intent_summary text,
  known_fields jsonb not null default '[]'::jsonb,
  missing_fields jsonb not null default '[]'::jsonb,
  suggested_questions jsonb not null default '[]'::jsonb,
  confidence numeric(4,3),
  ai_model text,
  ai_response jsonb not null default '{}'::jsonb,
  status text not null default 'completed' check (status in ('pending', 'running', 'completed', 'failed', 'cancelled')),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_intent_sessions_project_id on intent_sessions(project_id);

create table if not exists tag_sets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  intent_session_id uuid references intent_sessions(id) on delete set null,
  parent_tag_set_id uuid references tag_sets(id) on delete set null,
  version integer not null default 1,
  name text,
  tags jsonb not null default '{}'::jsonb,
  missing_fields jsonb not null default '[]'::jsonb,
  confirmed_by_user boolean not null default false,
  confirmation_summary text,
  created_by text default 'ai',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(project_id, version)
);

create index if not exists idx_tag_sets_project_id on tag_sets(project_id);
create index if not exists idx_tag_sets_tags_gin on tag_sets using gin(tags);

create table if not exists prompt_artifacts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  tag_set_id uuid references tag_sets(id) on delete set null,
  type text not null check (type in ('image_prompt', 'video_prompt_pack', 'production_bible', 'negative_prompt')),
  target_provider text,
  target_model text,
  version integer not null default 1,
  title text,
  positive_prompt text,
  negative_prompt text,
  prompt_json jsonb not null default '{}'::jsonb,
  parameters jsonb not null default '{}'::jsonb,
  compiler_version text,
  created_by text default 'ai',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_prompt_artifacts_project_id on prompt_artifacts(project_id);

create table if not exists model_providers (
  id uuid primary key default gen_random_uuid(),
  provider_key text not null unique,
  display_name text not null,
  base_url text,
  auth_type text not null default 'api_key',
  capabilities jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists model_configs (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references model_providers(id) on delete cascade,
  model_key text not null,
  display_name text not null,
  modality text not null check (modality in ('text', 'image', 'video', 'audio', 'multimodal')),
  capabilities jsonb not null default '{}'::jsonb,
  default_parameters jsonb not null default '{}'::jsonb,
  cost_config jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(provider_id, model_key)
);

create table if not exists generation_batches (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text,
  modality text not null check (modality in ('image', 'video', 'audio', 'text', 'multimodal')),
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'failed', 'cancelled')),
  priority integer not null default 0,
  total_jobs integer not null default 0,
  completed_jobs integer not null default 0,
  failed_jobs integer not null default 0,
  cancelled_jobs integer not null default 0,
  cost_estimate numeric(12,6),
  request_payload jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  estimated_ready_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_generation_batches_project_id on generation_batches(project_id);
create index if not exists idx_generation_batches_status on generation_batches(status);

create table if not exists generation_jobs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  batch_id uuid references generation_batches(id) on delete set null,
  prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
  tag_set_id uuid references tag_sets(id) on delete set null,
  provider_key text not null,
  model_key text not null,
  modality text not null check (modality in ('image', 'video', 'audio', 'text', 'multimodal')),
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'failed', 'cancelled')),
  priority integer not null default 0,
  request_payload jsonb not null default '{}'::jsonb,
  response_payload jsonb not null default '{}'::jsonb,
  external_job_id text,
  error_code text,
  error_message text,
  cost_estimate numeric(12,6),
  latency_ms integer,
  progress numeric(5,2) not null default 0,
  result_asset_count integer not null default 0,
  attempt_count integer not null default 0,
  max_attempts integer not null default 2,
  scheduled_at timestamptz not null default now(),
  estimated_ready_at timestamptz,
  locked_by text,
  locked_until timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_generation_jobs_project_id on generation_jobs(project_id);
create index if not exists idx_generation_jobs_batch_id on generation_jobs(batch_id);
create index if not exists idx_generation_jobs_status on generation_jobs(status);
create index if not exists idx_generation_jobs_queue on generation_jobs(status, scheduled_at, priority desc, created_at);

create table if not exists assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  generation_job_id uuid references generation_jobs(id) on delete set null,
  prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
  type text not null check (type in ('image', 'video', 'audio', 'text', 'json', 'document')),
  title text,
  uri text not null,
  mime_type text,
  file_size_bytes bigint,
  width integer,
  height integer,
  duration_seconds numeric(10,3),
  checksum text,
  metadata jsonb not null default '{}'::jsonb,
  is_favorite boolean not null default false,
  status text not null default 'active' check (status in ('active', 'archived', 'deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_assets_project_id on assets(project_id);
create index if not exists idx_assets_type on assets(type);
create index if not exists idx_assets_status on assets(status);

create table if not exists role_templates (
  id uuid primary key default gen_random_uuid(),
  role_key text not null unique,
  name text not null,
  domain text not null check (domain in ('intent', 'image', 'video', 'short_drama', 'critic', 'system')),
  description text,
  system_prompt text not null,
  input_schema jsonb not null default '{}'::jsonb,
  output_schema jsonb not null default '{}'::jsonb,
  default_model_key text,
  version integer not null default 1,
  enabled boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists prompt_templates (
  id uuid primary key default gen_random_uuid(),
  template_key text not null unique,
  name text not null,
  category text not null,
  description text,
  template_body text not null,
  variables_schema jsonb not null default '{}'::jsonb,
  output_schema jsonb not null default '{}'::jsonb,
  current_version integer not null default 1,
  enabled boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into model_providers (provider_key, display_name, capabilities)
values
  ('openai', 'OpenAI', '{"text": true, "image": true}'::jsonb),
  ('grok', 'Grok', '{"text": true, "image": true}'::jsonb),
  ('seedance', 'Seedance', '{"video": true}'::jsonb),
  ('kling', 'Kling', '{"image": true, "video": true}'::jsonb)
on conflict (provider_key) do nothing;
