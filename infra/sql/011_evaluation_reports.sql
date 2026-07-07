create table if not exists evaluation_reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  asset_id uuid references assets(id) on delete set null,
  generation_job_id uuid references generation_jobs(id) on delete set null,
  prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
  evaluator_provider text not null default 'mock',
  evaluator_model text not null default 'mock-evaluator-v1',
  status text not null default 'completed' check (status in ('completed', 'failed')),
  score_overall numeric(5,2) not null default 0,
  scores jsonb not null default '{}'::jsonb,
  problem_tags jsonb not null default '[]'::jsonb,
  strengths jsonb not null default '[]'::jsonb,
  issues jsonb not null default '[]'::jsonb,
  improvement_suggestions jsonb not null default '[]'::jsonb,
  recommended_strategy text not null default 'none' check (
    recommended_strategy in ('none', 'retry_same_prompt', 'revise_prompt', 'new_variation', 'manual_review')
  ),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (asset_id is not null or generation_job_id is not null or prompt_artifact_id is not null)
);

create index if not exists idx_evaluation_reports_project_id on evaluation_reports(project_id);
create index if not exists idx_evaluation_reports_asset_id on evaluation_reports(asset_id);
create index if not exists idx_evaluation_reports_generation_job_id on evaluation_reports(generation_job_id);
create index if not exists idx_evaluation_reports_prompt_artifact_id on evaluation_reports(prompt_artifact_id);
create index if not exists idx_evaluation_reports_status on evaluation_reports(status);
