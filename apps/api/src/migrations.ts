import { query } from "./db";

export async function ensureDatabaseSchema() {
  await ensureGenerationQueueSchema();
  await ensureAssetStatusSchema();
  await ensureCharacterLibrarySchema();
  await ensureFeedbackSchema();
  await ensureWorkflowAuditSchema();
  await ensureContentAssetLibrarySchema();
  await ensureCreativeGraphSchema();
  await ensureEvaluationReportsSchema();
  await ensureImprovementPlansSchema();
  await ensureDualEngineSoftDeleteSchema();
}

async function ensureAssetStatusSchema() {
  await query(`
    alter table assets
      add column if not exists status text not null default 'active'
  `);

  await query(`
    do $$
    begin
      if not exists (
        select 1
        from pg_constraint
        where conname = 'assets_status_check'
      ) then
        alter table assets
          add constraint assets_status_check
          check (status in ('active', 'archived', 'deleted'));
      end if;
    end $$
  `);

  await query("create index if not exists idx_assets_status on assets(status)");
}

async function ensureGenerationQueueSchema() {
  await query(`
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
    )
  `);

  await query("create index if not exists idx_generation_batches_project_id on generation_batches(project_id)");
  await query("create index if not exists idx_generation_batches_status on generation_batches(status)");
  await query("alter table generation_batches add column if not exists cost_estimate numeric(12,6)");

  await query(`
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
      add column if not exists locked_until timestamptz
  `);

  await query("create index if not exists idx_generation_jobs_batch_id on generation_jobs(batch_id)");
  await query(
    "create index if not exists idx_generation_jobs_queue on generation_jobs(status, scheduled_at, priority desc, created_at)"
  );
}

async function ensureCharacterLibrarySchema() {
  await query(`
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
    )
  `);

  await query("create index if not exists idx_characters_project_id on characters(project_id)");
  await query("create index if not exists idx_characters_status on characters(status)");

  await query(`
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
    )
  `);

  await query("create index if not exists idx_character_versions_character_id on character_versions(character_id)");
  await query("create index if not exists idx_character_versions_project_id on character_versions(project_id)");
}

async function ensureFeedbackSchema() {
  await query(`
    create table if not exists feedback_items (
      id uuid primary key default gen_random_uuid(),
      project_id uuid not null references projects(id) on delete cascade,
      asset_id uuid references assets(id) on delete set null,
      generation_job_id uuid references generation_jobs(id) on delete set null,
      prompt_artifact_id uuid references prompt_artifacts(id) on delete set null,
      rating text not null check (rating in ('up', 'down', 'neutral')),
      problem_tags jsonb not null default '[]'::jsonb,
      note text,
      regenerate_strategy text not null default 'none' check (regenerate_strategy in ('none', 'retry_same_prompt', 'revise_prompt', 'new_variation', 'manual_review')),
      metadata jsonb not null default '{}'::jsonb,
      created_by text not null default 'user',
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      check (asset_id is not null or generation_job_id is not null or prompt_artifact_id is not null)
    )
  `);

  await query("create index if not exists idx_feedback_items_project_id on feedback_items(project_id)");
  await query("create index if not exists idx_feedback_items_asset_id on feedback_items(asset_id)");
  await query("create index if not exists idx_feedback_items_generation_job_id on feedback_items(generation_job_id)");
  await query("create index if not exists idx_feedback_items_prompt_artifact_id on feedback_items(prompt_artifact_id)");
  await query("create index if not exists idx_feedback_items_rating on feedback_items(rating)");
}

async function ensureWorkflowAuditSchema() {
  await query(`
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
    )
  `);

  await query("create index if not exists idx_workflow_runs_project_id on workflow_runs(project_id)");
  await query("create index if not exists idx_workflow_runs_status on workflow_runs(status)");
  await query("create index if not exists idx_workflow_runs_type on workflow_runs(run_type)");
  await query("create index if not exists idx_workflow_runs_batch_id on workflow_runs(generation_batch_id)");
  await query("create index if not exists idx_workflow_runs_prompt_artifact_id on workflow_runs(prompt_artifact_id)");
  await query("create index if not exists idx_workflow_runs_tag_set_id on workflow_runs(tag_set_id)");
  await query("create index if not exists idx_workflow_runs_intent_session_id on workflow_runs(intent_session_id)");

  await query(`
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
    )
  `);

  await query("create index if not exists idx_workflow_steps_run_id on workflow_steps(run_id)");
  await query("create index if not exists idx_workflow_steps_project_id on workflow_steps(project_id)");
  await query("create index if not exists idx_workflow_steps_generation_job_id on workflow_steps(generation_job_id)");
  await query("create index if not exists idx_workflow_steps_prompt_artifact_id on workflow_steps(prompt_artifact_id)");
  await query("create index if not exists idx_workflow_steps_created_at on workflow_steps(created_at)");
}

async function ensureContentAssetLibrarySchema() {
  await query(`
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
    )
  `);

  await query("create index if not exists idx_content_packs_source_type on content_packs(source_type)");
  await query("create index if not exists idx_content_packs_review_status on content_packs(review_status)");
  await query("create index if not exists idx_content_packs_enabled on content_packs(enabled)");

  await query(`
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
    )
  `);

  await query("create index if not exists idx_content_items_pack_id on content_items(pack_id)");
  await query("create index if not exists idx_content_items_type on content_items(type)");
  await query("create index if not exists idx_content_items_risk_level on content_items(risk_level)");
  await query("create index if not exists idx_content_items_enabled on content_items(enabled)");
  await query("create index if not exists idx_content_items_tags_gin on content_items using gin(tags)");
  await query(
    "create index if not exists idx_content_items_applicable_content_types_gin on content_items using gin(applicable_content_types)"
  );

  await query(`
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
    )
  `);

  await query("create index if not exists idx_content_usages_project_id on content_usages(project_id)");
  await query("create index if not exists idx_content_usages_content_item_id on content_usages(content_item_id)");
  await query("create index if not exists idx_content_usages_target on content_usages(target_type, target_id)");
}

async function ensureCreativeGraphSchema() {
  await query(`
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
    )
  `);

  await query(`
    create unique index if not exists idx_creative_graph_edges_unique
      on creative_graph_edges(project_id, source_type, source_id, target_type, target_id, relation_type)
  `);
  await query("create index if not exists idx_creative_graph_edges_project_id on creative_graph_edges(project_id)");
  await query("create index if not exists idx_creative_graph_edges_source on creative_graph_edges(source_type, source_id)");
  await query("create index if not exists idx_creative_graph_edges_target on creative_graph_edges(target_type, target_id)");
  await query("create index if not exists idx_creative_graph_edges_relation on creative_graph_edges(relation_type)");
}

async function ensureEvaluationReportsSchema() {
  await query(`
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
    )
  `);

  await query("create index if not exists idx_evaluation_reports_project_id on evaluation_reports(project_id)");
  await query("create index if not exists idx_evaluation_reports_asset_id on evaluation_reports(asset_id)");
  await query("create index if not exists idx_evaluation_reports_generation_job_id on evaluation_reports(generation_job_id)");
  await query("create index if not exists idx_evaluation_reports_prompt_artifact_id on evaluation_reports(prompt_artifact_id)");
  await query("create index if not exists idx_evaluation_reports_status on evaluation_reports(status)");
}

async function ensureImprovementPlansSchema() {
  await query(`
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
    )
  `);

  await query("create index if not exists idx_improvement_plans_project_id on improvement_plans(project_id)");
  await query("create index if not exists idx_improvement_plans_evaluation_report_id on improvement_plans(evaluation_report_id)");
  await query("create index if not exists idx_improvement_plans_asset_id on improvement_plans(asset_id)");
  await query("create index if not exists idx_improvement_plans_prompt_artifact_id on improvement_plans(prompt_artifact_id)");
  await query("create index if not exists idx_improvement_plans_status on improvement_plans(status)");
}

async function ensureDualEngineSoftDeleteSchema() {
  const tables = ["projects", "prompt_artifacts", "generation_jobs", "assets", "characters", "content_items"];
  for (const table of tables) {
    await query(`
      alter table ${table}
        add column if not exists deleted_at timestamptz default null,
        add column if not exists version integer not null default 1,
        add column if not exists lane text not null default 'human'
    `);
    await query(`create index if not exists idx_${table}_deleted_at on ${table}(deleted_at)`);
    await query(`create index if not exists idx_${table}_lane on ${table}(lane)`);
  }
}
