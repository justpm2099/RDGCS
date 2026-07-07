create table if not exists feedback_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  asset_id uuid references assets(id) on delete set null,
  generation_job_id uuid references generation_jobs(id) on delete set null,
  prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
  rating text not null check (rating in ('up', 'down', 'neutral')),
  problem_tags jsonb not null default '[]'::jsonb,
  note text,
  regenerate_strategy text not null default 'none' check (
    regenerate_strategy in ('none', 'retry_same_prompt', 'revise_prompt', 'new_variation', 'manual_review')
  ),
  metadata jsonb not null default '{}'::jsonb,
  created_by text not null default 'user',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (asset_id is not null or generation_job_id is not null or prompt_artifact_id is not null)
);

create index if not exists idx_feedback_items_project_id on feedback_items(project_id);
create index if not exists idx_feedback_items_asset_id on feedback_items(asset_id);
create index if not exists idx_feedback_items_generation_job_id on feedback_items(generation_job_id);
create index if not exists idx_feedback_items_prompt_artifact_id on feedback_items(prompt_artifact_id);
create index if not exists idx_feedback_items_rating on feedback_items(rating);
