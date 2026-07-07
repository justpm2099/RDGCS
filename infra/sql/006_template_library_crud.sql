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

create table if not exists tag_templates (
  id uuid primary key default gen_random_uuid(),
  template_key text not null unique,
  name text not null,
  content_type text not null check (content_type in ('image', 'video', 'short_drama')),
  tags jsonb not null default '{}'::jsonb,
  dimensions jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_prompt_templates_category on prompt_templates(category);
create index if not exists idx_tag_templates_content_type on tag_templates(content_type);
