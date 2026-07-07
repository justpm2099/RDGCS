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

alter table generation_jobs
  add column if not exists batch_id uuid references generation_batches(id) on delete set null,
  add column if not exists priority integer not null default 0,
  add column if not exists progress numeric(5,2) not null default 0,
  add column if not exists result_asset_count integer not null default 0,
  add column if not exists attempt_count integer not null default 0,
  add column if not exists max_attempts integer not null default 2,
  add column if not exists scheduled_at timestamptz not null default now(),
  add column if not exists estimated_ready_at timestamptz,
  add column if not exists locked_by text,
  add column if not exists locked_until timestamptz;

create index if not exists idx_generation_jobs_batch_id on generation_jobs(batch_id);
create index if not exists idx_generation_jobs_queue on generation_jobs(status, scheduled_at, priority desc, created_at);

alter table generation_batches
  add column if not exists cost_estimate numeric(12,6);
