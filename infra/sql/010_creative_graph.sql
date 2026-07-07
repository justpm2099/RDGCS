create table if not exists creative_graph_edges (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  source_type text not null,
  source_id text not null,
  target_type text not null,
  target_id text not null,
  relation_type text not null,
  confidence numeric(4,3) not null default 1,
  metadata jsonb not null default '{}'::jsonb,
  created_by text not null default 'system',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_creative_graph_edges_unique
  on creative_graph_edges(project_id, source_type, source_id, target_type, target_id, relation_type);

create index if not exists idx_creative_graph_edges_project_id on creative_graph_edges(project_id);
create index if not exists idx_creative_graph_edges_source on creative_graph_edges(source_type, source_id);
create index if not exists idx_creative_graph_edges_target on creative_graph_edges(target_type, target_id);
create index if not exists idx_creative_graph_edges_relation on creative_graph_edges(relation_type);
