create table if not exists improvement_plans (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  evaluation_report_id uuid not null references evaluation_reports(id) on delete cascade,
  asset_id uuid references assets(id) on delete set null,
  generation_job_id uuid references generation_jobs(id) on delete set null,
  prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'applied', 'rejected')),
  title text not null,
  summary text not null default '',
  strategy text not null default 'revise_prompt' check (
    strategy in ('none', 'retry_same_prompt', 'revise_prompt', 'new_variation', 'manual_review')
  ),
  problem_tags jsonb not null default '[]'::jsonb,
  prompt_delta jsonb not null default '{}'::jsonb,
  matrix_delta jsonb not null default '{}'::jsonb,
  applied_prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  applied_at timestamptz
);

create index if not exists idx_improvement_plans_project_id on improvement_plans(project_id);
create index if not exists idx_improvement_plans_evaluation_report_id on improvement_plans(evaluation_report_id);
create index if not exists idx_improvement_plans_asset_id on improvement_plans(asset_id);
create index if not exists idx_improvement_plans_prompt_artifact_id on improvement_plans(prompt_artifact_id);
create index if not exists idx_improvement_plans_status on improvement_plans(status);
