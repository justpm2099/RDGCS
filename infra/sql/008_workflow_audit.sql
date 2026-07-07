create table if not exists workflow_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  run_type text not null,
  title text,
  status text not null default 'running' check (status in ('pending', 'running', 'completed', 'failed', 'cancelled')),
  actor_type text not null default 'system' check (actor_type in ('user', 'system', 'worker', 'agent')),
  actor_id text,
  intent_session_id uuid references intent_sessions(id) on delete set null,
  tag_set_id uuid references tag_sets(id) on delete set null,
  prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
  generation_batch_id uuid references generation_batches(id) on delete set null,
  generation_job_id uuid unique references generation_jobs(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_workflow_runs_project_id on workflow_runs(project_id);
create index if not exists idx_workflow_runs_status on workflow_runs(status);
create index if not exists idx_workflow_runs_type on workflow_runs(run_type);
create index if not exists idx_workflow_runs_batch_id on workflow_runs(generation_batch_id);
create index if not exists idx_workflow_runs_prompt_artifact_id on workflow_runs(prompt_artifact_id);
create index if not exists idx_workflow_runs_tag_set_id on workflow_runs(tag_set_id);
create index if not exists idx_workflow_runs_intent_session_id on workflow_runs(intent_session_id);

create table if not exists workflow_steps (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references workflow_runs(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  step_key text not null,
  step_type text not null default 'event',
  status text not null check (status in ('pending', 'running', 'completed', 'failed', 'cancelled')),
  actor_type text not null default 'system' check (actor_type in ('user', 'system', 'worker', 'agent')),
  actor_id text,
  intent_session_id uuid references intent_sessions(id) on delete set null,
  tag_set_id uuid references tag_sets(id) on delete set null,
  prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
  generation_batch_id uuid references generation_batches(id) on delete set null,
  generation_job_id uuid references generation_jobs(id) on delete set null,
  asset_id uuid references assets(id) on delete set null,
  provider_key text,
  model_key text,
  input_summary text,
  output_summary text,
  error_code text,
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  latency_ms integer,
  created_at timestamptz not null default now()
);

create index if not exists idx_workflow_steps_run_id on workflow_steps(run_id);
create index if not exists idx_workflow_steps_project_id on workflow_steps(project_id);
create index if not exists idx_workflow_steps_generation_job_id on workflow_steps(generation_job_id);
create index if not exists idx_workflow_steps_prompt_artifact_id on workflow_steps(prompt_artifact_id);
create index if not exists idx_workflow_steps_created_at on workflow_steps(created_at);
