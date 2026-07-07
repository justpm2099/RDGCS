# RDGCS 第一版数据表 Schema

版本：MVP v0.1
日期：2026-07-06

## 1. 设计目标

第一版 schema 服务于 RDGCS MVP 的核心闭环：

```text
自然语言需求
-> AI 意图解析
-> 标签确认
-> Prompt 编译
-> 模型生成
-> 资产存储
-> 反馈与复用
```

同时预留视频 prompt pack 和短剧 production bible 的结构，避免后续大改。

## 2. 数据库建议

推荐第一版使用 PostgreSQL。

原因：

- `jsonb` 适合存储标签、prompt 参数、模型响应和 production bible。
- 后续可对标签字段建立 GIN 索引。
- 适合任务状态、资产记录和版本追踪。

如果 MVP 使用 SQLite：

- `jsonb` 替换为 `text`，由应用层做 JSON 序列化。
- `timestamptz` 替换为 `datetime`。
- `gen_random_uuid()` 替换为应用层生成 UUID。

## 3. 核心实体关系

```text
users
  -> projects
      -> intent_sessions
      -> tag_sets
      -> prompt_artifacts
      -> generation_jobs
      -> assets
      -> characters
      -> scenes
      -> shots
      -> production_bibles
      -> feedback_events

role_templates
prompt_templates
prompt_template_versions
model_providers
model_configs
workflow_runs
workflow_steps
```

## 4. 状态枚举建议

第一版可以用 `text + check constraint`，避免数据库 enum 修改麻烦。

### project.type

- `image`
- `video`
- `short_drama`

### project.status

- `draft`
- `active`
- `archived`

### workflow/generation status

- `pending`
- `running`
- `completed`
- `failed`
- `cancelled`

### asset.type

- `image`
- `video`
- `audio`
- `text`
- `json`
- `document`

### prompt_artifact.type

- `image_prompt`
- `video_prompt_pack`
- `production_bible`
- `negative_prompt`

## 5. PostgreSQL DDL

> 说明：DDL 使用 `gen_random_uuid()`，需要启用 `pgcrypto` 扩展。

```sql
create extension if not exists pgcrypto;
```

### 5.1 users

第一版可单用户运行，但保留用户表，避免后续迁移困难。

```sql
create table users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  display_name text,
  avatar_url text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

### 5.2 projects

项目是所有创作资产的根实体。

```sql
create table projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references users(id) on delete set null,
  type text not null check (type in ('image', 'video', 'short_drama')),
  title text not null,
  description text,
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  source_language text default 'zh',
  target_language text default 'en',
  cover_asset_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_projects_owner_id on projects(owner_id);
create index idx_projects_type on projects(type);
create index idx_projects_status on projects(status);
```

### 5.3 intent_sessions

保存用户自然语言需求、AI 解析结果和缺失字段。

```sql
create table intent_sessions (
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

create index idx_intent_sessions_project_id on intent_sessions(project_id);
create index idx_intent_sessions_content_type on intent_sessions(content_type);
```

### 5.4 intent_messages

保存 AI 交互过程，支持多轮需求澄清。

```sql
create table intent_messages (
  id uuid primary key default gen_random_uuid(),
  intent_session_id uuid not null references intent_sessions(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system', 'tool')),
  content text not null,
  structured_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_intent_messages_session_id on intent_messages(intent_session_id);
```

### 5.5 tag_sets

一次用户确认后的标签版本。标签是 RDGCS 的核心资产。

```sql
create table tag_sets (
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

create index idx_tag_sets_project_id on tag_sets(project_id);
create index idx_tag_sets_intent_session_id on tag_sets(intent_session_id);
create index idx_tag_sets_parent_id on tag_sets(parent_tag_set_id);
create index idx_tag_sets_tags_gin on tag_sets using gin(tags);
```

### 5.6 tag_items

可选的标签明细表，便于检索、统计和复用。

```sql
create table tag_items (
  id uuid primary key default gen_random_uuid(),
  tag_set_id uuid not null references tag_sets(id) on delete cascade,
  category text not null,
  value text not null,
  label text,
  source text not null default 'ai' check (source in ('user', 'ai', 'template', 'system')),
  confidence numeric(4,3),
  locked boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_tag_items_tag_set_id on tag_items(tag_set_id);
create index idx_tag_items_category on tag_items(category);
create index idx_tag_items_value on tag_items(value);
```

### 5.7 prompt_artifacts

保存编译后的 prompt 或生产包。

```sql
create table prompt_artifacts (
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

create index idx_prompt_artifacts_project_id on prompt_artifacts(project_id);
create index idx_prompt_artifacts_tag_set_id on prompt_artifacts(tag_set_id);
create index idx_prompt_artifacts_type on prompt_artifacts(type);
create index idx_prompt_artifacts_target on prompt_artifacts(target_provider, target_model);
```

### 5.8 model_providers

供应商级配置。

```sql
create table model_providers (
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
```

### 5.9 model_configs

模型级能力配置。API key 建议放环境变量或 secrets manager，不要明文入库。

```sql
create table model_configs (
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

create index idx_model_configs_provider_id on model_configs(provider_id);
create index idx_model_configs_modality on model_configs(modality);
```

### 5.10 generation_jobs

记录每次模型调用。

```sql
create table generation_jobs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
  tag_set_id uuid references tag_sets(id) on delete set null,
  provider_key text not null,
  model_key text not null,
  modality text not null check (modality in ('image', 'video', 'audio', 'text', 'multimodal')),
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'failed', 'cancelled')),
  request_payload jsonb not null default '{}'::jsonb,
  response_payload jsonb not null default '{}'::jsonb,
  external_job_id text,
  error_code text,
  error_message text,
  cost_estimate numeric(12,6),
  latency_ms integer,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_generation_jobs_project_id on generation_jobs(project_id);
create index idx_generation_jobs_prompt_id on generation_jobs(prompt_artifact_id);
create index idx_generation_jobs_status on generation_jobs(status);
create index idx_generation_jobs_external_job_id on generation_jobs(external_job_id);
```

### 5.11 assets

统一保存图片、视频、文本、JSON、上传文件等资产。

```sql
create table assets (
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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_assets_project_id on assets(project_id);
create index idx_assets_generation_job_id on assets(generation_job_id);
create index idx_assets_type on assets(type);
```

### 5.12 role_templates

角色库。

```sql
create table role_templates (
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

create index idx_role_templates_domain on role_templates(domain);
```

### 5.13 prompt_templates

提示词模板当前版本。

```sql
create table prompt_templates (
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

create index idx_prompt_templates_category on prompt_templates(category);
```

### 5.14 prompt_template_versions

提示词模板历史版本。

```sql
create table prompt_template_versions (
  id uuid primary key default gen_random_uuid(),
  prompt_template_id uuid not null references prompt_templates(id) on delete cascade,
  version integer not null,
  template_body text not null,
  variables_schema jsonb not null default '{}'::jsonb,
  output_schema jsonb not null default '{}'::jsonb,
  change_note text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(prompt_template_id, version)
);

create index idx_prompt_template_versions_template_id on prompt_template_versions(prompt_template_id);
```

### 5.15 workflow_runs

记录一次完整工作流执行，例如 intent analyze、image generation、video prompt pack。

```sql
create table workflow_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  workflow_type text not null,
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'failed', 'cancelled')),
  input_payload jsonb not null default '{}'::jsonb,
  output_payload jsonb not null default '{}'::jsonb,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_workflow_runs_project_id on workflow_runs(project_id);
create index idx_workflow_runs_type on workflow_runs(workflow_type);
create index idx_workflow_runs_status on workflow_runs(status);
```

### 5.16 workflow_steps

记录工作流内部步骤。

```sql
create table workflow_steps (
  id uuid primary key default gen_random_uuid(),
  workflow_run_id uuid not null references workflow_runs(id) on delete cascade,
  step_key text not null,
  step_name text,
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'failed', 'cancelled')),
  input_payload jsonb not null default '{}'::jsonb,
  output_payload jsonb not null default '{}'::jsonb,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_workflow_steps_run_id on workflow_steps(workflow_run_id);
create index idx_workflow_steps_status on workflow_steps(status);
```

### 5.17 characters

项目中的角色资产。图片项目也可以有角色资产，短剧项目会重点使用。

```sql
create table characters (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  role_type text,
  description text,
  visual_profile jsonb not null default '{}'::jsonb,
  personality_profile jsonb not null default '{}'::jsonb,
  reference_asset_id uuid references assets(id) on delete set null,
  reusable boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_characters_project_id on characters(project_id);
create index idx_characters_name on characters(name);
```

### 5.18 scenes

项目中的场景资产。

```sql
create table scenes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  location text,
  time_of_day text,
  mood text,
  description text,
  visual_profile jsonb not null default '{}'::jsonb,
  reference_asset_id uuid references assets(id) on delete set null,
  reusable boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_scenes_project_id on scenes(project_id);
create index idx_scenes_name on scenes(name);
```

### 5.19 shots

镜头表，用于视频 prompt pack 和短剧 production bible。

```sql
create table shots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  scene_id uuid references scenes(id) on delete set null,
  order_index integer not null,
  title text,
  duration_seconds numeric(10,3),
  shot_size text,
  camera_angle text,
  camera_movement text,
  lens text,
  lighting text,
  subject_action text,
  micro_actions jsonb not null default '[]'::jsonb,
  dialogue text,
  narration text,
  audio_notes text,
  first_frame_prompt text,
  last_frame_prompt text,
  video_prompt text,
  negative_prompt text,
  continuity_notes jsonb not null default '[]'::jsonb,
  prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
  status text not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_shots_project_id on shots(project_id);
create index idx_shots_scene_id on shots(scene_id);
create index idx_shots_order on shots(project_id, order_index);
```

### 5.20 shot_characters

镜头和角色的多对多关系。

```sql
create table shot_characters (
  shot_id uuid not null references shots(id) on delete cascade,
  character_id uuid not null references characters(id) on delete cascade,
  screen_role text,
  action_notes text,
  primary key (shot_id, character_id)
);

create index idx_shot_characters_character_id on shot_characters(character_id);
```

### 5.21 production_bibles

短剧/视频生产包的结构化总成。

```sql
create table production_bibles (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  tag_set_id uuid references tag_sets(id) on delete set null,
  version integer not null default 1,
  title text,
  bible_json jsonb not null default '{}'::jsonb,
  markdown text,
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(project_id, version)
);

create index idx_production_bibles_project_id on production_bibles(project_id);
```

### 5.22 feedback_events

用户反馈，用于后续优化标签和模板。

```sql
create table feedback_events (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  asset_id uuid references assets(id) on delete set null,
  prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
  tag_set_id uuid references tag_sets(id) on delete set null,
  event_type text not null,
  rating integer check (rating between 1 and 5),
  comment text,
  feedback_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_feedback_events_project_id on feedback_events(project_id);
create index idx_feedback_events_asset_id on feedback_events(asset_id);
create index idx_feedback_events_event_type on feedback_events(event_type);
```

### 5.23 reusable_presets

用户保存的可复用标签、风格、角色、场景、工作流预设。

```sql
create table reusable_presets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references users(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  preset_type text not null check (preset_type in ('tag_set', 'style', 'character', 'scene', 'prompt', 'workflow')),
  name text not null,
  description text,
  preset_payload jsonb not null default '{}'::jsonb,
  source_tag_set_id uuid references tag_sets(id) on delete set null,
  source_asset_id uuid references assets(id) on delete set null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_reusable_presets_owner_id on reusable_presets(owner_id);
create index idx_reusable_presets_type on reusable_presets(preset_type);
```

## 6. 核心 JSON Schema

以下是应用层应使用的核心结构。数据库中对应字段多存入 `jsonb`。

### 6.1 IntentAnalysis

```json
{
  "type": "object",
  "required": ["content_type", "intent_summary", "known_fields", "missing_fields", "confidence"],
  "properties": {
    "content_type": {
      "type": "string",
      "enum": ["image", "video", "short_drama"]
    },
    "user_goal": {
      "type": "string"
    },
    "intent_summary": {
      "type": "string"
    },
    "known_fields": {
      "type": "array",
      "items": { "type": "string" }
    },
    "missing_fields": {
      "type": "array",
      "items": { "type": "string" }
    },
    "suggested_questions": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "field": { "type": "string" },
          "question": { "type": "string" },
          "options": {
            "type": "array",
            "items": { "type": "string" }
          }
        }
      }
    },
    "confidence": {
      "type": "number",
      "minimum": 0,
      "maximum": 1
    }
  }
}
```

### 6.2 TagSet payload

```json
{
  "content_type": "image",
  "tags": {
    "subject": ["young woman"],
    "scene": ["rainy night", "neon street"],
    "style": ["cyberpunk", "cinematic"],
    "composition": ["medium shot"],
    "camera": ["50mm lens"],
    "lighting": ["neon rim light"],
    "mood": ["lonely", "mysterious"],
    "aspect_ratio": ["9:16"],
    "constraints": ["no watermark", "no text"]
  },
  "locked_fields": ["content_type", "aspect_ratio"],
  "unconfirmed_fields": [],
  "notes": ""
}
```

### 6.3 ImagePromptSpec

```json
{
  "type": "image_prompt",
  "target_provider": "openai",
  "target_model": "gpt-image",
  "positive_prompt": "A cinematic cyberpunk portrait...",
  "negative_prompt": "watermark, text, low quality...",
  "parameters": {
    "aspect_ratio": "9:16",
    "quality": "high",
    "style": "cinematic"
  },
  "explanation": {
    "zh": "该 prompt 强化了霓虹雨夜、电影光线和手机壁纸构图。"
  }
}
```

### 6.4 VideoPromptPack

```json
{
  "type": "video_prompt_pack",
  "title": "Tomorrow's Memories",
  "duration_seconds": 30,
  "director_brief": {
    "genre": "suspense sci-fi",
    "visual_style": "moody cinematic realism",
    "emotional_arc": ["ordinary", "uncanny", "shock", "hook"]
  },
  "characters": [
    {
      "character_id": "char_001",
      "name": "Man",
      "visual_profile": "late 30s, tired face, dark coat",
      "consistency_notes": ["same coat", "same old phone"]
    }
  ],
  "scenes": [
    {
      "scene_id": "scene_001",
      "name": "small apartment at night",
      "visual_profile": "dim lamp, cluttered desk, rain outside"
    }
  ],
  "shots": [
    {
      "shot_id": "shot_001",
      "order": 1,
      "duration_seconds": 5,
      "shot_size": "medium close-up",
      "camera_movement": "slow dolly in",
      "subject_action": "the man unlocks the old phone",
      "micro_actions": ["thumb hesitates", "eyes narrow"],
      "first_frame_prompt": "",
      "video_prompt": "",
      "negative_prompt": ""
    }
  ]
}
```

### 6.5 ProductionBible

```json
{
  "type": "production_bible",
  "title": "Short Drama Title",
  "logline": "",
  "episodes": [
    {
      "episode_number": 1,
      "title": "",
      "summary": "",
      "scenes": []
    }
  ],
  "characters": [],
  "scenes": [],
  "shots": [],
  "style_guide": {
    "visual_style": "",
    "color_palette": [],
    "camera_language": "",
    "editing_rhythm": ""
  },
  "continuity_rules": []
}
```

## 7. 种子数据建议

### 7.1 role_templates 初始角色

| role_key | name | domain |
|---|---|---|
| intent_analyst | Intent Analyst | intent |
| image_prompt_expert | Image Prompt Expert | image |
| video_director | Video Director | video |
| screenwriter | Screenwriter | video |
| storyboard_artist | Storyboard Artist | video |
| cinematographer | Cinematographer | video |
| performance_director | Performance Director | video |
| art_director | Art Director | video |
| continuity_critic | Continuity Critic | critic |

### 7.2 prompt_templates 初始模板

| template_key | category | 用途 |
|---|---|---|
| intent_analysis_v1 | intent | 自然语言意图解析 |
| image_tagging_v1 | tag | 图片标签生成 |
| image_prompt_compile_v1 | prompt | 图片 prompt 编译 |
| video_director_brief_v1 | video | 视频导演 brief |
| video_shot_split_v1 | video | 视频镜头拆分 |
| video_prompt_compile_v1 | prompt | 视频 prompt pack 编译 |
| continuity_check_v1 | critic | 连续性检查 |

### 7.3 model_providers 初始记录

| provider_key | display_name | capabilities |
|---|---|---|
| openai | OpenAI | text, image |
| grok | Grok | text, image |
| seedance | Seedance | video |
| kling | Kling | image, video |
| veo | Veo | video |

## 8. MVP 最小表集

如果要极限压缩第一版，最少需要这些表：

1. `projects`
2. `intent_sessions`
3. `tag_sets`
4. `prompt_artifacts`
5. `model_providers`
6. `model_configs`
7. `generation_jobs`
8. `assets`
9. `role_templates`
10. `prompt_templates`
11. `workflow_runs`
12. `workflow_steps`

视频/短剧扩展时再打开：

1. `characters`
2. `scenes`
3. `shots`
4. `shot_characters`
5. `production_bibles`

## 9. 版本与追溯规则

必须遵守：

- `tag_sets.version` 在同一个 project 内递增。
- `prompt_artifacts.version` 表示同一 tag set 下的 prompt 版本。
- 每个 `generation_jobs` 必须尽量关联 `prompt_artifact_id` 和 `tag_set_id`。
- 每个 `assets` 必须尽量关联 `generation_job_id`。
- 用户继续修改时，不覆盖旧 `tag_sets`，而是创建新版本，并设置 `parent_tag_set_id`。
- Prompt 模板修改不覆盖旧版本，写入 `prompt_template_versions`。

## 10. 安全与隐私

- API key 不进入 `model_configs` 明文字段。
- `request_payload` 入库前需要脱敏。
- 用户上传的小说、图片、视频默认仅项目内可见。
- 日志不得输出完整 API key、访问 token、私密 URL。
- 如果后续多用户，所有查询必须带 owner/project 权限校验。

## 11. 后续可扩展表

暂不进入 MVP，但后续可能需要：

- `teams`
- `team_members`
- `api_keys`
- `billing_events`
- `model_cost_records`
- `asset_versions`
- `style_guides`
- `brand_kits`
- `dataset_examples`
- `evaluation_runs`
- `vlm_reviews`
- `publishing_targets`

## 12. 第一版落地建议

实施顺序：

1. 先建 `projects`、`intent_sessions`、`tag_sets`。
2. 再建 `prompt_artifacts`、`generation_jobs`、`assets`。
3. 同步建 `role_templates`、`prompt_templates`、`model_providers`、`model_configs`。
4. 图片闭环跑通后，加入 `characters`、`scenes`、`shots`。
5. 短剧入口开始后，再启用 `production_bibles`。

这样既能快速做出图片 MVP，又不会堵死视频和短剧方向。
