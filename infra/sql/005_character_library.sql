create table if not exists characters (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  description text not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  current_version integer not null default 1,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_characters_project_id on characters(project_id);
create index if not exists idx_characters_status on characters(status);

create table if not exists character_versions (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references characters(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  version integer not null,
  name text not null,
  description text not null,
  age_identity text,
  facial_features jsonb not null default '[]'::jsonb,
  hairstyle text,
  visual_traits jsonb not null default '[]'::jsonb,
  wardrobe jsonb not null default '[]'::jsonb,
  color_palette jsonb not null default '[]'::jsonb,
  body_type text,
  expression text,
  consistency_notes jsonb not null default '[]'::jsonb,
  forbidden_changes jsonb not null default '[]'::jsonb,
  source_asset_id uuid references assets(id) on delete set null,
  source_prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(character_id, version)
);

create index if not exists idx_character_versions_character_id on character_versions(character_id);
create index if not exists idx_character_versions_project_id on character_versions(project_id);
