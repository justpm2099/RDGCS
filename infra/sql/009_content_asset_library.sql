create table if not exists content_packs (
  id uuid primary key default gen_random_uuid(),
  pack_key text not null unique,
  name text not null,
  description text not null default '',
  source_type text not null default 'manual' check (source_type in ('built_in', 'github', 'local_file', 'manual')),
  source_url text,
  license text not null default 'unspecified',
  language text not null default 'zh',
  enabled boolean not null default true,
  review_status text not null default 'draft' check (review_status in ('draft', 'reviewed', 'rejected')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_content_packs_source_type on content_packs(source_type);
create index if not exists idx_content_packs_review_status on content_packs(review_status);
create index if not exists idx_content_packs_enabled on content_packs(enabled);

create table if not exists content_items (
  id uuid primary key default gen_random_uuid(),
  pack_id uuid not null references content_packs(id) on delete cascade,
  item_key text not null,
  type text not null check (type in (
    'scene',
    'character_archetype',
    'profession',
    'expression',
    'pose',
    'makeup',
    'outfit',
    'prop',
    'lighting',
    'camera',
    'composition',
    'mood',
    'style',
    'negative_constraint'
  )),
  name_zh text not null,
  name_en text,
  prompt_zh text not null,
  prompt_en text,
  tags jsonb not null default '[]'::jsonb,
  dimensions jsonb not null default '{}'::jsonb,
  applicable_content_types jsonb not null default '["image"]'::jsonb,
  risk_level text not null default 'safe' check (risk_level in ('safe', 'review', 'blocked')),
  enabled boolean not null default true,
  source_ref text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(pack_id, item_key)
);

create index if not exists idx_content_items_pack_id on content_items(pack_id);
create index if not exists idx_content_items_type on content_items(type);
create index if not exists idx_content_items_risk_level on content_items(risk_level);
create index if not exists idx_content_items_enabled on content_items(enabled);
create index if not exists idx_content_items_tags_gin on content_items using gin(tags);
create index if not exists idx_content_items_applicable_content_types_gin on content_items using gin(applicable_content_types);

create table if not exists content_usages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  content_item_id uuid not null references content_items(id) on delete cascade,
  target_type text not null check (target_type in (
    'tag_set',
    'prompt_artifact',
    'character',
    'comic_panel',
    'video_shot',
    'production_bible'
  )),
  target_id text,
  usage_context text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_by text not null default 'user',
  created_at timestamptz not null default now()
);

create index if not exists idx_content_usages_project_id on content_usages(project_id);
create index if not exists idx_content_usages_content_item_id on content_usages(content_item_id);
create index if not exists idx_content_usages_target on content_usages(target_type, target_id);
