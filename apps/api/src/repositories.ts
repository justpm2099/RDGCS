import { CreativeDetailMatrixSchema, ImagePromptSpecSchema } from "@rdgcs/core";
import type {
  AssetStatus,
  CreativeDetailMatrix,
  ComicCharacterLock,
  ContentItemType,
  ContentPackSourceType,
  ContentReviewStatus,
  ContentRiskLevel,
  ContentType,
  ContentUsageTargetType,
  FeedbackRating,
  FeedbackRegenerateStrategy,
  EvaluationRecommendedStrategy,
  EvaluationScores,
  EvaluationStatus,
  ImagePromptSpec,
  ImprovementPlanStatus,
  IntentAnalysis,
  TagSet
} from "@rdgcs/core";
import type pg from "pg";
import { query, queryOne, withTransaction } from "./db";
import { NotFoundError } from "./http";

export interface ProjectDto {
  id: string;
  type: ContentType;
  title: string;
  description: string | null;
  status: string;
  sourceLanguage: string | null;
  targetLanguage: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

interface ProjectRow extends pg.QueryResultRow {
  id: string;
  type: ContentType;
  title: string;
  description: string | null;
  status: string;
  source_language: string | null;
  target_language: string | null;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

export async function createProject(input: {
  type: ContentType;
  title: string;
  description?: string;
  metadata?: Record<string, unknown>;
}): Promise<ProjectDto> {
  const row = await queryOne<ProjectRow>(
    `
      insert into projects (type, title, description, metadata)
      values ($1, $2, $3, $4::jsonb)
      returning *
    `,
    [input.type, input.title, input.description ?? null, JSON.stringify(input.metadata ?? {})]
  );

  if (!row) throw new Error("project_insert_failed");
  return mapProject(row);
}

export async function listProjects(): Promise<ProjectDto[]> {
  const rows = await query<ProjectRow>(`
    select *
    from projects
    order by created_at desc
    limit 100
  `);
  return rows.map(mapProject);
}

export async function getProject(projectId: string): Promise<ProjectDto> {
  const row = await queryOne<ProjectRow>("select * from projects where id = $1", [projectId]);
  if (!row) throw new NotFoundError("Project not found.");
  return mapProject(row);
}

export async function updateProject(
  projectId: string,
  input: {
    title?: string;
    description?: string | null;
    status?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<ProjectDto> {
  const row = await queryOne<ProjectRow>(
    `
      update projects
      set
        title = coalesce($2, title),
        description = case when $3::boolean then $4 else description end,
        status = coalesce($5, status),
        metadata = metadata || $6::jsonb,
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      projectId,
      input.title ?? null,
      Object.prototype.hasOwnProperty.call(input, "description"),
      input.description ?? null,
      input.status ?? null,
      JSON.stringify(input.metadata ?? {})
    ]
  );
  if (!row) throw new NotFoundError("Project not found.");
  return mapProject(row);
}

export interface CreativeGraphEdgeDto {
  id: string;
  projectId: string;
  sourceType: string;
  sourceId: string;
  targetType: string;
  targetId: string;
  relationType: string;
  confidence: number;
  metadata: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreativeGraphNodeDto {
  id: string;
  type: string;
  label: string;
  incoming: number;
  outgoing: number;
  metadata: Record<string, unknown>;
}

export interface CreativeGraphProjectionDto {
  projectId: string;
  nodes: CreativeGraphNodeDto[];
  edges: CreativeGraphEdgeDto[];
  summary: {
    nodeCount: number;
    edgeCount: number;
    nodesByType: Record<string, number>;
    edgesByRelation: Record<string, number>;
    recentEdges: CreativeGraphEdgeDto[];
  };
}

interface CreativeGraphEdgeRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  source_type: string;
  source_id: string;
  target_type: string;
  target_id: string;
  relation_type: string;
  confidence: string;
  metadata: Record<string, unknown>;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export async function createCreativeGraphEdge(input: {
  projectId: string;
  sourceType: string;
  sourceId: string;
  targetType: string;
  targetId: string;
  relationType: string;
  confidence?: number;
  metadata?: Record<string, unknown>;
  createdBy?: string;
}): Promise<CreativeGraphEdgeDto> {
  await getProject(input.projectId);
  const row = await queryOne<CreativeGraphEdgeRow>(
    `
      insert into creative_graph_edges (
        project_id,
        source_type,
        source_id,
        target_type,
        target_id,
        relation_type,
        confidence,
        metadata,
        created_by
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
      on conflict (project_id, source_type, source_id, target_type, target_id, relation_type)
      do update
      set
        confidence = greatest(creative_graph_edges.confidence, excluded.confidence),
        metadata = creative_graph_edges.metadata || excluded.metadata,
        updated_at = now()
      returning *
    `,
    [
      input.projectId,
      input.sourceType,
      input.sourceId,
      input.targetType,
      input.targetId,
      input.relationType,
      input.confidence ?? 1,
      JSON.stringify(input.metadata ?? {}),
      input.createdBy ?? "system"
    ]
  );

  if (!row) throw new Error("creative_graph_edge_insert_failed");
  return mapCreativeGraphEdge(row);
}

export async function listCreativeGraphEdges(projectId: string): Promise<CreativeGraphEdgeDto[]> {
  await getProject(projectId);
  const rows = await query<CreativeGraphEdgeRow>(
    `
      select *
      from creative_graph_edges
      where project_id = $1
      order by created_at asc, updated_at asc
      limit 1000
    `,
    [projectId]
  );
  return rows.map(mapCreativeGraphEdge);
}

export async function getCreativeGraphProjection(projectId: string): Promise<CreativeGraphProjectionDto> {
  const edges = await listCreativeGraphEdges(projectId);
  const nodes = new Map<string, CreativeGraphNodeDto>();
  const nodesByType: Record<string, number> = {};
  const edgesByRelation: Record<string, number> = {};

  for (const edge of edges) {
    const source = ensureCreativeGraphNode(nodes, edge.sourceType, edge.sourceId);
    source.outgoing += 1;
    const target = ensureCreativeGraphNode(nodes, edge.targetType, edge.targetId);
    target.incoming += 1;
    edgesByRelation[edge.relationType] = (edgesByRelation[edge.relationType] ?? 0) + 1;
  }

  const nodeList = Array.from(nodes.values()).sort((left, right) => {
    if (left.type !== right.type) return left.type.localeCompare(right.type);
    return left.id.localeCompare(right.id);
  });
  for (const node of nodeList) {
    nodesByType[node.type] = (nodesByType[node.type] ?? 0) + 1;
  }

  return {
    projectId,
    nodes: nodeList,
    edges,
    summary: {
      nodeCount: nodeList.length,
      edgeCount: edges.length,
      nodesByType,
      edgesByRelation,
      recentEdges: [...edges]
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
        .slice(0, 20)
    }
  };
}

async function recordCreativeGraphEdges(
  edges: Array<Parameters<typeof createCreativeGraphEdge>[0]>
): Promise<void> {
  await Promise.all(
    edges.map(async (edge) => {
      try {
        await createCreativeGraphEdge(edge);
      } catch (error) {
        console.warn("Failed to record creative graph edge", error);
      }
    })
  );
}

export type WorkflowStatus = "pending" | "running" | "completed" | "failed" | "cancelled";
export type WorkflowActorType = "user" | "system" | "worker" | "agent";

export interface WorkflowStepDto {
  id: string;
  runId: string;
  projectId: string;
  stepKey: string;
  stepType: string;
  status: WorkflowStatus;
  actorType: WorkflowActorType;
  actorId: string | null;
  intentSessionId: string | null;
  tagSetId: string | null;
  promptArtifactId: string | null;
  generationBatchId: string | null;
  generationJobId: string | null;
  assetId: string | null;
  providerKey: string | null;
  modelKey: string | null;
  inputSummary: string | null;
  outputSummary: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  metadata: Record<string, unknown>;
  startedAt: string;
  completedAt: string | null;
  latencyMs: number | null;
  createdAt: string;
}

export interface WorkflowRunDto {
  id: string;
  projectId: string;
  runType: string;
  title: string | null;
  status: WorkflowStatus;
  actorType: WorkflowActorType;
  actorId: string | null;
  intentSessionId: string | null;
  tagSetId: string | null;
  promptArtifactId: string | null;
  generationBatchId: string | null;
  generationJobId: string | null;
  metadata: Record<string, unknown>;
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  steps?: WorkflowStepDto[];
}

interface WorkflowRunRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  run_type: string;
  title: string | null;
  status: WorkflowStatus;
  actor_type: WorkflowActorType;
  actor_id: string | null;
  intent_session_id: string | null;
  tag_set_id: string | null;
  prompt_artifact_id: string | null;
  generation_batch_id: string | null;
  generation_job_id: string | null;
  metadata: Record<string, unknown>;
  started_at: Date;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface WorkflowStepRow extends pg.QueryResultRow {
  id: string;
  run_id: string;
  project_id: string;
  step_key: string;
  step_type: string;
  status: WorkflowStatus;
  actor_type: WorkflowActorType;
  actor_id: string | null;
  intent_session_id: string | null;
  tag_set_id: string | null;
  prompt_artifact_id: string | null;
  generation_batch_id: string | null;
  generation_job_id: string | null;
  asset_id: string | null;
  provider_key: string | null;
  model_key: string | null;
  input_summary: string | null;
  output_summary: string | null;
  error_code: string | null;
  error_message: string | null;
  metadata: Record<string, unknown>;
  started_at: Date;
  completed_at: Date | null;
  latency_ms: number | null;
  created_at: Date;
}

export async function createWorkflowRun(input: {
  projectId: string;
  runType: string;
  title?: string | null;
  status?: WorkflowStatus;
  actorType?: WorkflowActorType;
  actorId?: string | null;
  intentSessionId?: string | null;
  tagSetId?: string | null;
  promptArtifactId?: string | null;
  generationBatchId?: string | null;
  generationJobId?: string | null;
  metadata?: Record<string, unknown>;
  completedAt?: string | null;
}): Promise<WorkflowRunDto> {
  const row = await queryOne<WorkflowRunRow>(
    `
      insert into workflow_runs (
        project_id,
        run_type,
        title,
        status,
        actor_type,
        actor_id,
        intent_session_id,
        tag_set_id,
        prompt_artifact_id,
        generation_batch_id,
        generation_job_id,
        metadata,
        completed_at
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13)
      on conflict (generation_job_id) do update
      set
        status = excluded.status,
        title = coalesce(workflow_runs.title, excluded.title),
        metadata = workflow_runs.metadata || excluded.metadata,
        updated_at = now()
      returning *
    `,
    [
      input.projectId,
      input.runType,
      input.title ?? null,
      input.status ?? "running",
      input.actorType ?? "system",
      input.actorId ?? null,
      input.intentSessionId ?? null,
      input.tagSetId ?? null,
      input.promptArtifactId ?? null,
      input.generationBatchId ?? null,
      input.generationJobId ?? null,
      JSON.stringify(input.metadata ?? {}),
      input.completedAt ?? null
    ]
  );

  if (!row) throw new Error("workflow_run_insert_failed");
  return mapWorkflowRun(row);
}

export async function updateWorkflowRunStatus(
  runId: string,
  input: {
    status: WorkflowStatus;
    metadata?: Record<string, unknown>;
    completedAt?: string | null;
  }
): Promise<WorkflowRunDto> {
  const row = await queryOne<WorkflowRunRow>(
    `
      update workflow_runs
      set
        status = $2,
        metadata = metadata || $3::jsonb,
        completed_at = case
          when $2 in ('completed', 'failed', 'cancelled') then coalesce($4, now())
          else $4
        end,
        updated_at = now()
      where id = $1
      returning *
    `,
    [runId, input.status, JSON.stringify(input.metadata ?? {}), input.completedAt ?? null]
  );

  if (!row) throw new NotFoundError("Workflow run not found.");
  return mapWorkflowRun(row);
}

export async function createWorkflowStep(input: {
  runId: string;
  projectId: string;
  stepKey: string;
  stepType?: string;
  status: WorkflowStatus;
  actorType?: WorkflowActorType;
  actorId?: string | null;
  intentSessionId?: string | null;
  tagSetId?: string | null;
  promptArtifactId?: string | null;
  generationBatchId?: string | null;
  generationJobId?: string | null;
  assetId?: string | null;
  providerKey?: string | null;
  modelKey?: string | null;
  inputSummary?: string | null;
  outputSummary?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  metadata?: Record<string, unknown>;
  startedAt?: string;
  completedAt?: string | null;
  latencyMs?: number | null;
}): Promise<WorkflowStepDto> {
  const row = await queryOne<WorkflowStepRow>(
    `
      insert into workflow_steps (
        run_id,
        project_id,
        step_key,
        step_type,
        status,
        actor_type,
        actor_id,
        intent_session_id,
        tag_set_id,
        prompt_artifact_id,
        generation_batch_id,
        generation_job_id,
        asset_id,
        provider_key,
        model_key,
        input_summary,
        output_summary,
        error_code,
        error_message,
        metadata,
        started_at,
        completed_at,
        latency_ms
      )
      values (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18,
        $19, $20::jsonb, coalesce($21, now()), $22, $23
      )
      returning *
    `,
    [
      input.runId,
      input.projectId,
      input.stepKey,
      input.stepType ?? "event",
      input.status,
      input.actorType ?? "system",
      input.actorId ?? null,
      input.intentSessionId ?? null,
      input.tagSetId ?? null,
      input.promptArtifactId ?? null,
      input.generationBatchId ?? null,
      input.generationJobId ?? null,
      input.assetId ?? null,
      input.providerKey ?? null,
      input.modelKey ?? null,
      input.inputSummary ?? null,
      input.outputSummary ?? null,
      input.errorCode ?? null,
      input.errorMessage ?? null,
      JSON.stringify(input.metadata ?? {}),
      input.startedAt ?? null,
      input.completedAt ?? (input.status === "running" || input.status === "pending" ? null : new Date().toISOString()),
      input.latencyMs ?? null
    ]
  );

  if (!row) throw new Error("workflow_step_insert_failed");
  return mapWorkflowStep(row);
}

export async function getWorkflowRun(runId: string): Promise<WorkflowRunDto> {
  const row = await queryOne<WorkflowRunRow>("select * from workflow_runs where id = $1", [runId]);
  if (!row) throw new NotFoundError("Workflow run not found.");
  const steps = await listWorkflowSteps(runId);
  return { ...mapWorkflowRun(row), steps };
}

export async function listWorkflowRuns(input: {
  projectId?: string;
  generationJobId?: string;
  generationBatchId?: string;
  promptArtifactId?: string;
  limit?: number;
  includeSteps?: boolean;
} = {}): Promise<WorkflowRunDto[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (input.projectId) {
    values.push(input.projectId);
    conditions.push(`project_id = $${values.length}`);
  }
  if (input.generationJobId) {
    values.push(input.generationJobId);
    conditions.push(`generation_job_id = $${values.length}`);
  }
  if (input.generationBatchId) {
    values.push(input.generationBatchId);
    conditions.push(`generation_batch_id = $${values.length}`);
  }
  if (input.promptArtifactId) {
    values.push(input.promptArtifactId);
    conditions.push(`prompt_artifact_id = $${values.length}`);
  }

  const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
  values.push(limit);
  const rows = await query<WorkflowRunRow>(
    `
      select *
      from workflow_runs
      ${conditions.length > 0 ? `where ${conditions.join(" and ")}` : ""}
      order by updated_at desc, created_at desc
      limit $${values.length}
    `,
    values
  );

  const runs = rows.map(mapWorkflowRun);
  if (!input.includeSteps || runs.length === 0) return runs;

  const stepRows = await query<WorkflowStepRow>(
    `
      select *
      from workflow_steps
      where run_id = any($1::uuid[])
      order by created_at asc
    `,
    [runs.map((run) => run.id)]
  );
  const stepsByRun = new Map<string, WorkflowStepDto[]>();
  for (const step of stepRows.map(mapWorkflowStep)) {
    stepsByRun.set(step.runId, [...(stepsByRun.get(step.runId) ?? []), step]);
  }
  return runs.map((run) => ({ ...run, steps: stepsByRun.get(run.id) ?? [] }));
}

export async function listWorkflowSteps(runId: string): Promise<WorkflowStepDto[]> {
  const rows = await query<WorkflowStepRow>(
    `
      select *
      from workflow_steps
      where run_id = $1
      order by created_at asc
    `,
    [runId]
  );
  return rows.map(mapWorkflowStep);
}

async function getOrCreateGenerationJobWorkflowRun(
  job: Pick<
    GenerationJobDto,
    | "id"
    | "projectId"
    | "batchId"
    | "promptArtifactId"
    | "tagSetId"
    | "providerKey"
    | "modelKey"
    | "modality"
    | "status"
  >
): Promise<WorkflowRunDto> {
  const existing = await queryOne<WorkflowRunRow>(
    "select * from workflow_runs where generation_job_id = $1",
    [job.id]
  );
  if (existing) return mapWorkflowRun(existing);

  return createWorkflowRun({
    projectId: job.projectId,
    runType: "generation_job",
    title: `${job.modality} generation job`,
    status: job.status === "pending" ? "pending" : (job.status as WorkflowStatus),
    actorType: "system",
    promptArtifactId: job.promptArtifactId,
    tagSetId: job.tagSetId,
    generationBatchId: job.batchId,
    generationJobId: job.id,
    metadata: {
      providerKey: job.providerKey,
      modelKey: job.modelKey,
      modality: job.modality
    }
  });
}

async function auditGenerationJobEvent(
  job: Pick<
    GenerationJobDto,
    | "id"
    | "projectId"
    | "batchId"
    | "promptArtifactId"
    | "tagSetId"
    | "providerKey"
    | "modelKey"
    | "modality"
    | "status"
  >,
  input: {
    stepKey: string;
    status: WorkflowStatus;
    actorType?: WorkflowActorType;
    actorId?: string | null;
    outputSummary?: string;
    errorCode?: string | null;
    errorMessage?: string | null;
    metadata?: Record<string, unknown>;
    latencyMs?: number | null;
  }
) {
  const run = await getOrCreateGenerationJobWorkflowRun(job);
  await createWorkflowStep({
    runId: run.id,
    projectId: job.projectId,
    stepKey: input.stepKey,
    stepType: "generation_job",
    status: input.status,
    actorType: input.actorType ?? "system",
    actorId: input.actorId ?? null,
    tagSetId: job.tagSetId,
    promptArtifactId: job.promptArtifactId,
    generationBatchId: job.batchId,
    generationJobId: job.id,
    providerKey: job.providerKey,
    modelKey: job.modelKey,
    outputSummary: input.outputSummary,
    errorCode: input.errorCode ?? null,
    errorMessage: input.errorMessage ?? null,
    metadata: {
      modality: job.modality,
      ...(input.metadata ?? {})
    },
    latencyMs: input.latencyMs ?? null
  });
  await updateWorkflowRunStatus(run.id, {
    status: input.status,
    metadata: {
      lastStepKey: input.stepKey,
      providerKey: job.providerKey,
      modelKey: job.modelKey,
      modality: job.modality
    }
  });
}

function truncateSummary(value: string, maxLength = 500) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength)}...` : normalized;
}

export type CharacterStatus = "active" | "archived";

export interface CharacterVersionDto extends ComicCharacterLock {
  id: string;
  characterId: string;
  projectId: string;
  version: number;
  sourceAssetId: string | null;
  sourcePromptArtifactId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface CharacterDto {
  id: string;
  projectId: string;
  name: string;
  description: string;
  status: CharacterStatus;
  currentVersion: number;
  metadata: Record<string, unknown>;
  latestVersion: CharacterVersionDto | null;
  createdAt: string;
  updatedAt: string;
}

interface CharacterRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  name: string;
  description: string;
  status: CharacterStatus;
  current_version: number;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
  latest_version: CharacterVersionRow | null;
}

interface CharacterVersionRow extends pg.QueryResultRow {
  id: string;
  character_id: string;
  project_id: string;
  version: number;
  name: string;
  description: string;
  age_identity: string | null;
  facial_features: string[];
  hairstyle: string | null;
  visual_traits: string[];
  wardrobe: string[];
  color_palette: string[];
  body_type: string | null;
  expression: string | null;
  consistency_notes: string[];
  forbidden_changes: string[];
  source_asset_id: string | null;
  source_prompt_artifact_id: string | null;
  metadata: Record<string, unknown>;
  created_at: Date;
}

export async function listCharacters(projectId: string): Promise<CharacterDto[]> {
  await getProject(projectId);
  const rows = await query<CharacterRow>(
    `
      select
        c.*,
        to_jsonb(cv.*) as latest_version
      from characters c
      left join lateral (
        select *
        from character_versions cv
        where cv.character_id = c.id
        order by cv.version desc
        limit 1
      ) cv on true
      where c.project_id = $1
      order by c.updated_at desc
    `,
    [projectId]
  );
  return rows.map(mapCharacter);
}

export async function getCharacter(characterId: string): Promise<CharacterDto> {
  const row = await queryOne<CharacterRow>(
    `
      select
        c.*,
        to_jsonb(cv.*) as latest_version
      from characters c
      left join lateral (
        select *
        from character_versions cv
        where cv.character_id = c.id
        order by cv.version desc
        limit 1
      ) cv on true
      where c.id = $1
    `,
    [characterId]
  );
  if (!row) throw new NotFoundError("Character not found.");
  return mapCharacter(row);
}

export async function getCharacterVersion(characterVersionId: string): Promise<CharacterVersionDto> {
  const row = await queryOne<CharacterVersionRow>("select * from character_versions where id = $1", [
    characterVersionId
  ]);
  if (!row) throw new NotFoundError("Character version not found.");
  return mapCharacterVersion(row);
}

export async function listCharacterVersions(characterId: string): Promise<CharacterVersionDto[]> {
  await getCharacter(characterId);
  const rows = await query<CharacterVersionRow>(
    `
      select *
      from character_versions
      where character_id = $1
      order by version desc
    `,
    [characterId]
  );
  return rows.map(mapCharacterVersion);
}

export async function createCharacter(input: {
  projectId: string;
  character: Omit<ComicCharacterLock, "characterId" | "characterVersionId">;
  sourceAssetId?: string;
  sourcePromptArtifactId?: string;
  metadata?: Record<string, unknown>;
}): Promise<CharacterDto> {
  await getProject(input.projectId);

  const created = await withTransaction(async (client) => {
    const characterResult = await client.query<CharacterRow>(
      `
        insert into characters (project_id, name, description, metadata)
        values ($1, $2, $3, $4::jsonb)
        returning *
      `,
      [
        input.projectId,
        input.character.name,
        input.character.description,
        JSON.stringify(input.metadata ?? {})
      ]
    );
    const character = characterResult.rows[0]!;

    const versionResult = await client.query<CharacterVersionRow>(
      `
        insert into character_versions (
          character_id,
          project_id,
          version,
          name,
          description,
          age_identity,
          facial_features,
          hairstyle,
          visual_traits,
          wardrobe,
          color_palette,
          body_type,
          expression,
          consistency_notes,
          forbidden_changes,
          source_asset_id,
          source_prompt_artifact_id,
          metadata
        )
        values (
          $1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9::jsonb, $10::jsonb,
          $11::jsonb, $12, $13, $14::jsonb, $15::jsonb, $16, $17, $18::jsonb
        )
        returning *
      `,
      buildCharacterVersionParams({
        characterId: character.id,
        projectId: input.projectId,
        version: 1,
        character: input.character,
        sourceAssetId: input.sourceAssetId,
        sourcePromptArtifactId: input.sourcePromptArtifactId,
        metadata: input.metadata
      })
    );

    return mapCharacter({
      ...character,
      latest_version: versionResult.rows[0]!
    });
  });
  await recordCreativeGraphEdges([
    ...(created.latestVersion?.sourceAssetId
      ? [
          {
            projectId: created.projectId,
            sourceType: "asset",
            sourceId: created.latestVersion.sourceAssetId,
            targetType: "character_version",
            targetId: created.latestVersion.id,
            relationType: "derived_from",
            metadata: {
              characterId: created.id,
              version: created.latestVersion.version
            }
          }
        ]
      : []),
    ...(created.latestVersion?.sourcePromptArtifactId
      ? [
          {
            projectId: created.projectId,
            sourceType: "prompt_artifact",
            sourceId: created.latestVersion.sourcePromptArtifactId,
            targetType: "character_version",
            targetId: created.latestVersion.id,
            relationType: "derived_from",
            metadata: {
              characterId: created.id,
              version: created.latestVersion.version
            }
          }
        ]
      : [])
  ]);
  return created;
}

export async function updateCharacter(
  characterId: string,
  input: {
    character?: Partial<Omit<ComicCharacterLock, "characterId" | "characterVersionId">>;
    status?: CharacterStatus;
    sourceAssetId?: string;
    sourcePromptArtifactId?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<CharacterDto> {
  const current = await getCharacter(characterId);
  const base = current.latestVersion;
  if (!base) throw new NotFoundError("Character version not found.");

  const nextCharacter: Omit<ComicCharacterLock, "characterId" | "characterVersionId"> = {
    name: input.character?.name ?? base.name,
    description: input.character?.description ?? base.description,
    ageIdentity: input.character?.ageIdentity ?? base.ageIdentity,
    facialFeatures: input.character?.facialFeatures ?? base.facialFeatures,
    hairstyle: input.character?.hairstyle ?? base.hairstyle,
    visualTraits: input.character?.visualTraits ?? base.visualTraits,
    wardrobe: input.character?.wardrobe ?? base.wardrobe,
    colorPalette: input.character?.colorPalette ?? base.colorPalette,
    bodyType: input.character?.bodyType ?? base.bodyType,
    expression: input.character?.expression ?? base.expression,
    consistencyNotes: input.character?.consistencyNotes ?? base.consistencyNotes,
    forbiddenChanges: input.character?.forbiddenChanges ?? base.forbiddenChanges
  };
  const nextVersion = current.currentVersion + 1;

  const updated = await withTransaction(async (client) => {
    const versionResult = await client.query<CharacterVersionRow>(
      `
        insert into character_versions (
          character_id,
          project_id,
          version,
          name,
          description,
          age_identity,
          facial_features,
          hairstyle,
          visual_traits,
          wardrobe,
          color_palette,
          body_type,
          expression,
          consistency_notes,
          forbidden_changes,
          source_asset_id,
          source_prompt_artifact_id,
          metadata
        )
        values (
          $1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9::jsonb, $10::jsonb,
          $11::jsonb, $12, $13, $14::jsonb, $15::jsonb, $16, $17, $18::jsonb
        )
        returning *
      `,
      buildCharacterVersionParams({
        characterId,
        projectId: current.projectId,
        version: nextVersion,
        character: nextCharacter,
        sourceAssetId: input.sourceAssetId ?? base.sourceAssetId ?? undefined,
        sourcePromptArtifactId: input.sourcePromptArtifactId ?? base.sourcePromptArtifactId ?? undefined,
        metadata: input.metadata ?? base.metadata
      })
    );
    const latestVersion = versionResult.rows[0]!;

    const characterResult = await client.query<CharacterRow>(
      `
        update characters
        set
          name = $2,
          description = $3,
          status = $4,
          current_version = $5,
          metadata = $6::jsonb,
          updated_at = now()
        where id = $1
        returning *
      `,
      [
        characterId,
        nextCharacter.name,
        nextCharacter.description,
        input.status ?? current.status,
        nextVersion,
        JSON.stringify(input.metadata ?? current.metadata)
      ]
    );

    return mapCharacter({
      ...characterResult.rows[0]!,
      latest_version: latestVersion
    });
  });
  await recordCreativeGraphEdges([
    {
      projectId: updated.projectId,
      sourceType: "character_version",
      sourceId: base.id,
      targetType: "character_version",
      targetId: updated.latestVersion!.id,
      relationType: "supersedes",
      metadata: {
        characterId: updated.id,
        fromVersion: base.version,
        toVersion: updated.latestVersion!.version
      }
    },
    ...(updated.latestVersion?.sourceAssetId
      ? [
          {
            projectId: updated.projectId,
            sourceType: "asset",
            sourceId: updated.latestVersion.sourceAssetId,
            targetType: "character_version",
            targetId: updated.latestVersion.id,
            relationType: "derived_from",
            metadata: {
              characterId: updated.id,
              version: updated.latestVersion.version
            }
          }
        ]
      : []),
    ...(updated.latestVersion?.sourcePromptArtifactId
      ? [
          {
            projectId: updated.projectId,
            sourceType: "prompt_artifact",
            sourceId: updated.latestVersion.sourcePromptArtifactId,
            targetType: "character_version",
            targetId: updated.latestVersion.id,
            relationType: "derived_from",
            metadata: {
              characterId: updated.id,
              version: updated.latestVersion.version
            }
          }
        ]
      : [])
  ]);
  return updated;
}

export interface IntentSessionDto {
  id: string;
  projectId: string;
  rawInput: string;
  contentType: ContentType;
  userGoal: string | null;
  intentSummary: string | null;
  knownFields: string[];
  missingFields: string[];
  suggestedQuestions: unknown[];
  confidence: number | null;
  aiModel: string | null;
  aiResponse: IntentAnalysis;
  status: string;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

interface IntentSessionRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  raw_input: string;
  content_type: ContentType;
  user_goal: string | null;
  intent_summary: string | null;
  known_fields: string[];
  missing_fields: string[];
  suggested_questions: unknown[];
  confidence: string | null;
  ai_model: string | null;
  ai_response: IntentAnalysis;
  status: string;
  error_message: string | null;
  created_at: Date;
  updated_at: Date;
}

export async function createIntentSession(input: {
  projectId: string;
  rawInput: string;
  analysis: IntentAnalysis;
  aiModel?: string;
}): Promise<IntentSessionDto> {
  await getProject(input.projectId);

  const row = await queryOne<IntentSessionRow>(
    `
      insert into intent_sessions (
        project_id,
        raw_input,
        content_type,
        user_goal,
        intent_summary,
        known_fields,
        missing_fields,
        suggested_questions,
        confidence,
        ai_model,
        ai_response,
        status
      )
      values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9, $10, $11::jsonb, 'completed')
      returning *
    `,
    [
      input.projectId,
      input.rawInput,
      input.analysis.content_type,
      input.analysis.user_goal ?? null,
      input.analysis.intent_summary,
      JSON.stringify(input.analysis.known_fields),
      JSON.stringify(input.analysis.missing_fields),
      JSON.stringify(input.analysis.suggested_questions),
      input.analysis.confidence,
      input.aiModel ?? "rdgcs-agent",
      JSON.stringify(input.analysis)
    ]
  );

  if (!row) throw new Error("intent_session_insert_failed");
  const intentSession = mapIntentSession(row);
  const run = await createWorkflowRun({
    projectId: intentSession.projectId,
    runType: "intent_analysis",
    title: "Intent analysis",
    status: "completed",
    actorType: input.aiModel?.startsWith("client/") ? "user" : "agent",
    intentSessionId: intentSession.id,
    metadata: {
      aiModel: intentSession.aiModel,
      contentType: intentSession.contentType,
      confidence: intentSession.confidence
    },
    completedAt: intentSession.updatedAt
  });
  await createWorkflowStep({
    runId: run.id,
    projectId: intentSession.projectId,
    stepKey: "intent_session.created",
    stepType: "intent",
    status: "completed",
    actorType: run.actorType,
    intentSessionId: intentSession.id,
    inputSummary: truncateSummary(input.rawInput),
    outputSummary: truncateSummary(intentSession.intentSummary ?? ""),
    metadata: {
      knownFields: intentSession.knownFields,
      missingFields: intentSession.missingFields
    },
    completedAt: intentSession.updatedAt
  });
  return intentSession;
}

export async function listIntentSessions(projectId: string): Promise<IntentSessionDto[]> {
  await getProject(projectId);
  const rows = await query<IntentSessionRow>(
    `
      select *
      from intent_sessions
      where project_id = $1
      order by created_at desc
    `,
    [projectId]
  );
  return rows.map(mapIntentSession);
}

export async function getIntentSession(intentSessionId: string): Promise<IntentSessionDto> {
  const row = await queryOne<IntentSessionRow>("select * from intent_sessions where id = $1", [
    intentSessionId
  ]);
  if (!row) throw new NotFoundError("Intent session not found.");
  return mapIntentSession(row);
}

export interface TagSetDto {
  id: string;
  projectId: string;
  intentSessionId: string | null;
  parentTagSetId: string | null;
  version: number;
  name: string | null;
  tags: TagSet["tags"];
  missingFields: string[];
  confirmedByUser: boolean;
  confirmationSummary: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

interface TagSetRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  intent_session_id: string | null;
  parent_tag_set_id: string | null;
  version: number;
  name: string | null;
  tags: TagSet["tags"];
  missing_fields: string[];
  confirmed_by_user: boolean;
  confirmation_summary: string | null;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export async function createTagSet(input: {
  projectId: string;
  intentSessionId?: string;
  parentTagSetId?: string;
  name?: string;
  tags: TagSet["tags"];
  missingFields?: string[];
  confirmedByUser?: boolean;
  confirmationSummary?: string;
  createdBy?: string;
}): Promise<TagSetDto> {
  await getProject(input.projectId);

  const tagSet = await withTransaction(async (client) => {
    const versionResult = await client.query<{ next_version: number }>(
      "select coalesce(max(version), 0) + 1 as next_version from tag_sets where project_id = $1",
      [input.projectId]
    );
    const nextVersion = versionResult.rows[0]?.next_version ?? 1;

    const result = await client.query<TagSetRow>(
      `
        insert into tag_sets (
          project_id,
          intent_session_id,
          parent_tag_set_id,
          version,
          name,
          tags,
          missing_fields,
          confirmed_by_user,
          confirmation_summary,
          created_by
        )
        values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10)
        returning *
      `,
      [
        input.projectId,
        input.intentSessionId ?? null,
        input.parentTagSetId ?? null,
        nextVersion,
        input.name ?? null,
        JSON.stringify(input.tags),
        JSON.stringify(input.missingFields ?? []),
        input.confirmedByUser ?? false,
        input.confirmationSummary ?? null,
        input.createdBy ?? "user"
      ]
    );

    return mapTagSet(result.rows[0]!);
  });

  const run = await createWorkflowRun({
    projectId: tagSet.projectId,
    runType: input.parentTagSetId ? "tag_set.derive" : "tag_set.create",
    title: tagSet.name ?? `Tag Set v${tagSet.version}`,
    status: "completed",
    actorType: input.createdBy === "user" ? "user" : "system",
    intentSessionId: tagSet.intentSessionId,
    tagSetId: tagSet.id,
    metadata: {
      version: tagSet.version,
      confirmedByUser: tagSet.confirmedByUser,
      parentTagSetId: tagSet.parentTagSetId,
      tagDimensions: Object.keys(tagSet.tags)
    },
    completedAt: tagSet.updatedAt
  });
  await createWorkflowStep({
    runId: run.id,
    projectId: tagSet.projectId,
    stepKey: input.parentTagSetId ? "tag_set.derived" : "tag_set.created",
    stepType: "tag_set",
    status: "completed",
    actorType: run.actorType,
    intentSessionId: tagSet.intentSessionId,
    tagSetId: tagSet.id,
    inputSummary: tagSet.parentTagSetId ? `Derived from ${tagSet.parentTagSetId}` : undefined,
    outputSummary: `Tag Set v${tagSet.version} · ${Object.keys(tagSet.tags).length} dimensions`,
    metadata: {
      missingFields: tagSet.missingFields,
      confirmationSummary: tagSet.confirmationSummary
    },
    completedAt: tagSet.updatedAt
  });
  return tagSet;
}

export async function listTagSets(projectId: string): Promise<TagSetDto[]> {
  await getProject(projectId);
  const rows = await query<TagSetRow>(
    `
      select *
      from tag_sets
      where project_id = $1
      order by version desc
    `,
    [projectId]
  );
  return rows.map(mapTagSet);
}

export async function getTagSet(tagSetId: string): Promise<TagSetDto> {
  const row = await queryOne<TagSetRow>("select * from tag_sets where id = $1", [tagSetId]);
  if (!row) throw new NotFoundError("Tag set not found.");
  return mapTagSet(row);
}

export async function updateTagSet(
  tagSetId: string,
  input: {
    name?: string;
    tags?: TagSet["tags"];
    missingFields?: string[];
    confirmedByUser?: boolean;
    confirmationSummary?: string;
  }
): Promise<TagSetDto> {
  const current = await getTagSet(tagSetId);
  const row = await queryOne<TagSetRow>(
    `
      update tag_sets
      set
        name = $2,
        tags = $3::jsonb,
        missing_fields = $4::jsonb,
        confirmed_by_user = $5,
        confirmation_summary = $6,
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      tagSetId,
      input.name ?? current.name,
      JSON.stringify(input.tags ?? current.tags),
      JSON.stringify(input.missingFields ?? current.missingFields),
      input.confirmedByUser ?? current.confirmedByUser,
      input.confirmationSummary ?? current.confirmationSummary
    ]
  );

  if (!row) throw new NotFoundError("Tag set not found.");
  const tagSet = mapTagSet(row);
  const becameConfirmed = !current.confirmedByUser && tagSet.confirmedByUser;
  const run = await createWorkflowRun({
    projectId: tagSet.projectId,
    runType: becameConfirmed ? "tag_set.confirm" : "tag_set.update",
    title: tagSet.name ?? `Tag Set v${tagSet.version}`,
    status: "completed",
    actorType: "user",
    intentSessionId: tagSet.intentSessionId,
    tagSetId: tagSet.id,
    metadata: {
      version: tagSet.version,
      confirmedByUser: tagSet.confirmedByUser,
      changedFields: Object.keys(input)
    },
    completedAt: tagSet.updatedAt
  });
  await createWorkflowStep({
    runId: run.id,
    projectId: tagSet.projectId,
    stepKey: becameConfirmed ? "tag_set.confirmed" : "tag_set.updated",
    stepType: "tag_set",
    status: "completed",
    actorType: "user",
    intentSessionId: tagSet.intentSessionId,
    tagSetId: tagSet.id,
    inputSummary: input.confirmationSummary ?? undefined,
    outputSummary: becameConfirmed ? "User confirmed tag set" : "User updated tag set",
    metadata: {
      changedFields: Object.keys(input)
    },
    completedAt: tagSet.updatedAt
  });
  return tagSet;
}

export async function deriveTagSet(
  tagSetId: string,
  input: {
    name?: string;
    tags?: TagSet["tags"];
    missingFields?: string[];
    confirmationSummary?: string;
  }
): Promise<TagSetDto> {
  const source = await getTagSet(tagSetId);
  return createTagSet({
    projectId: source.projectId,
    intentSessionId: source.intentSessionId ?? undefined,
    parentTagSetId: source.id,
    name: input.name ?? `${source.name ?? "Tag Set"} copy`,
    tags: input.tags ?? source.tags,
    missingFields: input.missingFields ?? source.missingFields,
    confirmedByUser: false,
    confirmationSummary: input.confirmationSummary,
    createdBy: "user"
  });
}

export interface PromptArtifactDto {
  id: string;
  projectId: string;
  tagSetId: string | null;
  type: string;
  targetProvider: string | null;
  targetModel: string | null;
  version: number;
  title: string | null;
  positivePrompt: string | null;
  negativePrompt: string | null;
  promptJson: Record<string, unknown>;
  parameters: Record<string, unknown>;
  compilerVersion: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

interface PromptArtifactRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  tag_set_id: string | null;
  type: string;
  target_provider: string | null;
  target_model: string | null;
  version: number;
  title: string | null;
  positive_prompt: string | null;
  negative_prompt: string | null;
  prompt_json: Record<string, unknown>;
  parameters: Record<string, unknown>;
  compiler_version: string | null;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export async function createPromptArtifact(input: {
  projectId: string;
  tagSetId: string;
  title?: string;
  spec: ImagePromptSpec;
  compilerVersion?: string;
}): Promise<PromptArtifactDto> {
  await getTagSet(input.tagSetId);

  return createGenericPromptArtifact({
    projectId: input.projectId,
    tagSetId: input.tagSetId,
    type: "image_prompt",
    targetProvider: input.spec.target_provider,
    targetModel: input.spec.target_model,
    title: input.title ?? "Image Prompt",
    positivePrompt: input.spec.positive_prompt,
    negativePrompt: input.spec.negative_prompt,
    promptJson: input.spec,
    parameters: input.spec.parameters,
    compilerVersion: input.compilerVersion ?? "image_prompt_compiler_v1",
    createdBy: "system"
  });
}

export async function createGenericPromptArtifact(input: {
  projectId: string;
  tagSetId?: string | null;
  type: string;
  targetProvider?: string | null;
  targetModel?: string | null;
  title?: string;
  positivePrompt?: string | null;
  negativePrompt?: string | null;
  promptJson: Record<string, unknown>;
  parameters?: Record<string, unknown>;
  compilerVersion?: string;
  createdBy?: string;
}): Promise<PromptArtifactDto> {
  await getProject(input.projectId);
  if (input.tagSetId) await getTagSet(input.tagSetId);

  const row = await queryOne<PromptArtifactRow>(
    `
      insert into prompt_artifacts (
        project_id,
        tag_set_id,
        type,
        target_provider,
        target_model,
        version,
        title,
        positive_prompt,
        negative_prompt,
        prompt_json,
        parameters,
        compiler_version,
        created_by
      )
      values (
        $1,
        $2,
        $3,
        $4,
        $5,
        (
          select coalesce(max(version), 0) + 1
          from prompt_artifacts
          where
            project_id = $1
            and type = $3
            and (
              ($2::uuid is null and tag_set_id is null)
              or tag_set_id = $2::uuid
            )
        ),
        $6,
        $7,
        $8,
        $9::jsonb,
        $10::jsonb,
        $11,
        $12
      )
      returning *
    `,
    [
      input.projectId,
      input.tagSetId ?? null,
      input.type,
      input.targetProvider ?? null,
      input.targetModel ?? null,
      input.title ?? null,
      input.positivePrompt ?? null,
      input.negativePrompt ?? null,
      JSON.stringify(input.promptJson),
      JSON.stringify(input.parameters ?? {}),
      input.compilerVersion ?? null,
      input.createdBy ?? "system"
    ]
  );

  if (!row) throw new Error("prompt_artifact_insert_failed");
  const promptArtifact = mapPromptArtifact(row);
  const run = await createWorkflowRun({
    projectId: promptArtifact.projectId,
    runType: `prompt_artifact.${promptArtifact.type}`,
    title: promptArtifact.title ?? promptArtifact.type,
    status: "completed",
    actorType: promptArtifact.createdBy === "user" ? "user" : "system",
    tagSetId: promptArtifact.tagSetId,
    promptArtifactId: promptArtifact.id,
    metadata: {
      type: promptArtifact.type,
      version: promptArtifact.version,
      compilerVersion: promptArtifact.compilerVersion,
      targetProvider: promptArtifact.targetProvider,
      targetModel: promptArtifact.targetModel
    },
    completedAt: promptArtifact.updatedAt
  });
  await createWorkflowStep({
    runId: run.id,
    projectId: promptArtifact.projectId,
    stepKey: "prompt_artifact.created",
    stepType: "prompt",
    status: "completed",
    actorType: run.actorType,
    tagSetId: promptArtifact.tagSetId,
    promptArtifactId: promptArtifact.id,
    providerKey: promptArtifact.targetProvider,
    modelKey: promptArtifact.targetModel,
    outputSummary: `${promptArtifact.type} v${promptArtifact.version}`,
    metadata: {
      title: promptArtifact.title,
      positivePromptLength: promptArtifact.positivePrompt?.length ?? 0,
      negativePromptLength: promptArtifact.negativePrompt?.length ?? 0
    },
    completedAt: promptArtifact.updatedAt
  });
  await recordCreativeGraphEdges([
    ...(promptArtifact.tagSetId
      ? [
          {
            projectId: promptArtifact.projectId,
            sourceType: "tag_set",
            sourceId: promptArtifact.tagSetId,
            targetType: "prompt_artifact",
            targetId: promptArtifact.id,
            relationType: "compiled_from",
            metadata: {
              promptType: promptArtifact.type,
              compilerVersion: promptArtifact.compilerVersion
            }
          }
        ]
      : []),
    ...sourcePromptIdsForPromptArtifact(promptArtifact).map((sourcePromptId) => ({
      projectId: promptArtifact.projectId,
      sourceType: "prompt_artifact",
      sourceId: sourcePromptId,
      targetType: "prompt_artifact",
      targetId: promptArtifact.id,
      relationType: "derived_from",
      metadata: {
        promptType: promptArtifact.type,
        compilerVersion: promptArtifact.compilerVersion
      }
    })),
    ...sourceAssetIdsForPromptArtifact(promptArtifact).map((sourceAssetId) => ({
      projectId: promptArtifact.projectId,
      sourceType: "asset",
      sourceId: sourceAssetId,
      targetType: "prompt_artifact",
      targetId: promptArtifact.id,
      relationType: "derived_from",
      metadata: {
        promptType: promptArtifact.type,
        compilerVersion: promptArtifact.compilerVersion
      }
    }))
  ]);
  return promptArtifact;
}

export async function createRefinedImagePromptArtifact(input: {
  source: PromptArtifactDto;
  targetProvider: string;
  targetModel: string;
  title?: string;
  refinementInstruction: string;
  sourceAssetId?: string;
}): Promise<PromptArtifactDto> {
  const sourceSpec = input.source.promptJson as ImagePromptSpec;
  const refinedSpec: ImagePromptSpec = {
    ...sourceSpec,
    target_provider: input.targetProvider,
    target_model: input.targetModel,
    positive_prompt: [
      sourceSpec.positive_prompt,
      "refine from approved draft",
      input.refinementInstruction
    ]
      .filter(Boolean)
      .join(", "),
    parameters: {
      ...sourceSpec.parameters,
      refinement_instruction: input.refinementInstruction,
      source_asset_id: input.sourceAssetId,
      source_prompt_artifact_id: input.source.id,
      generation_mode: "final"
    },
    explanation: {
      ...sourceSpec.explanation,
      zh: "基于已确认草图复制原始参数，并加入用户二次优化要求，用于高清正式图生成。"
    }
  };

  return createGenericPromptArtifact({
    projectId: input.source.projectId,
    tagSetId: input.source.tagSetId,
    type: "image_prompt",
    targetProvider: refinedSpec.target_provider,
    targetModel: refinedSpec.target_model,
    title: input.title ?? "Refined Image Prompt",
    positivePrompt: refinedSpec.positive_prompt,
    negativePrompt: refinedSpec.negative_prompt,
    promptJson: refinedSpec,
    parameters: refinedSpec.parameters,
    compilerVersion: "image_prompt_refiner_v1",
    createdBy: "system"
  });
}

export async function listPromptArtifacts(projectId: string): Promise<PromptArtifactDto[]> {
  await getProject(projectId);
  const rows = await query<PromptArtifactRow>(
    `
      select *
      from prompt_artifacts
      where project_id = $1
      order by created_at desc
      limit 100
    `,
    [projectId]
  );
  return rows.map(mapPromptArtifact);
}

export async function getPromptArtifact(promptArtifactId: string): Promise<PromptArtifactDto> {
  const row = await queryOne<PromptArtifactRow>("select * from prompt_artifacts where id = $1", [
    promptArtifactId
  ]);
  if (!row) throw new NotFoundError("Prompt artifact not found.");
  return mapPromptArtifact(row);
}

export interface FeedbackDto {
  id: string;
  projectId: string;
  assetId: string | null;
  generationJobId: string | null;
  promptArtifactId: string | null;
  rating: FeedbackRating;
  problemTags: string[];
  note: string | null;
  regenerateStrategy: FeedbackRegenerateStrategy;
  metadata: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackSummaryDto {
  projectId: string;
  total: number;
  up: number;
  down: number;
  neutral: number;
  ratingScore: number;
  targetCounts: {
    assets: number;
    generationJobs: number;
    promptArtifacts: number;
  };
  problemTags: Array<{ tag: string; count: number }>;
  recent: FeedbackDto[];
}

interface FeedbackRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  asset_id: string | null;
  generation_job_id: string | null;
  prompt_artifact_id: string | null;
  rating: FeedbackRating;
  problem_tags: string[];
  note: string | null;
  regenerate_strategy: FeedbackRegenerateStrategy;
  metadata: Record<string, unknown>;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export async function createFeedbackItem(input: {
  projectId: string;
  assetId?: string;
  generationJobId?: string;
  promptArtifactId?: string;
  rating: FeedbackRating;
  problemTags?: string[];
  note?: string;
  regenerateStrategy?: FeedbackRegenerateStrategy;
  metadata?: Record<string, unknown>;
  createdBy?: string;
}): Promise<FeedbackDto> {
  await getProject(input.projectId);

  const targets = await resolveFeedbackTargets(input);
  const row = await queryOne<FeedbackRow>(
    `
      insert into feedback_items (
        project_id,
        asset_id,
        generation_job_id,
        prompt_artifact_id,
        rating,
        problem_tags,
        note,
        regenerate_strategy,
        metadata,
        created_by
      )
      values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9::jsonb, $10)
      returning *
    `,
    [
      input.projectId,
      targets.assetId,
      targets.generationJobId,
      targets.promptArtifactId,
      input.rating,
      JSON.stringify(uniqueStrings(input.problemTags ?? [])),
      input.note ?? null,
      input.regenerateStrategy ?? "none",
      JSON.stringify(input.metadata ?? {}),
      input.createdBy ?? "user"
    ]
  );

  if (!row) throw new Error("feedback_insert_failed");
  const feedback = mapFeedback(row);
  await recordCreativeGraphEdges([
    ...(feedback.assetId
      ? [
          {
            projectId: feedback.projectId,
            sourceType: "asset",
            sourceId: feedback.assetId,
            targetType: "feedback_item",
            targetId: feedback.id,
            relationType: "reviewed_by",
            metadata: {
              rating: feedback.rating,
              problemTags: feedback.problemTags,
              regenerateStrategy: feedback.regenerateStrategy
            }
          }
        ]
      : []),
    ...(feedback.generationJobId
      ? [
          {
            projectId: feedback.projectId,
            sourceType: "generation_job",
            sourceId: feedback.generationJobId,
            targetType: "feedback_item",
            targetId: feedback.id,
            relationType: "reviewed_by",
            metadata: {
              rating: feedback.rating,
              problemTags: feedback.problemTags,
              regenerateStrategy: feedback.regenerateStrategy
            }
          }
        ]
      : []),
    ...(feedback.promptArtifactId
      ? [
          {
            projectId: feedback.projectId,
            sourceType: "prompt_artifact",
            sourceId: feedback.promptArtifactId,
            targetType: "feedback_item",
            targetId: feedback.id,
            relationType: "reviewed_by",
            metadata: {
              rating: feedback.rating,
              problemTags: feedback.problemTags,
              regenerateStrategy: feedback.regenerateStrategy
            }
          }
        ]
      : [])
  ]);
  return feedback;
}

export async function listFeedbackItems(projectId: string): Promise<FeedbackDto[]> {
  await getProject(projectId);
  const rows = await query<FeedbackRow>(
    `
      select *
      from feedback_items
      where project_id = $1
      order by created_at desc
      limit 100
    `,
    [projectId]
  );
  return rows.map(mapFeedback);
}

export async function getProjectFeedbackSummary(projectId: string): Promise<FeedbackSummaryDto> {
  await getProject(projectId);
  const rows = await query<FeedbackRow>(
    `
      select *
      from feedback_items
      where project_id = $1
      order by created_at desc
      limit 100
    `,
    [projectId]
  );
  const items = rows.map(mapFeedback);
  const tagCounts = new Map<string, number>();
  for (const item of items) {
    for (const tag of item.problemTags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  }
  const up = items.filter((item) => item.rating === "up").length;
  const down = items.filter((item) => item.rating === "down").length;
  const neutral = items.filter((item) => item.rating === "neutral").length;

  return {
    projectId,
    total: items.length,
    up,
    down,
    neutral,
    ratingScore: items.length === 0 ? 0 : Number(((up - down) / items.length).toFixed(3)),
    targetCounts: {
      assets: items.filter((item) => item.assetId).length,
      generationJobs: items.filter((item) => item.generationJobId).length,
      promptArtifacts: items.filter((item) => item.promptArtifactId).length
    },
    problemTags: Array.from(tagCounts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((left, right) => right.count - left.count || left.tag.localeCompare(right.tag))
      .slice(0, 12),
    recent: items.slice(0, 8)
  };
}

export interface EvaluationReportDto {
  id: string;
  projectId: string;
  assetId: string | null;
  generationJobId: string | null;
  promptArtifactId: string | null;
  evaluatorProvider: string;
  evaluatorModel: string;
  status: EvaluationStatus;
  scoreOverall: number;
  scores: EvaluationScores;
  problemTags: string[];
  strengths: string[];
  issues: string[];
  improvementSuggestions: string[];
  recommendedStrategy: EvaluationRecommendedStrategy;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

interface EvaluationReportRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  asset_id: string | null;
  generation_job_id: string | null;
  prompt_artifact_id: string | null;
  evaluator_provider: string;
  evaluator_model: string;
  status: EvaluationStatus;
  score_overall: string;
  scores: EvaluationScores;
  problem_tags: string[];
  strengths: string[];
  issues: string[];
  improvement_suggestions: string[];
  recommended_strategy: EvaluationRecommendedStrategy;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

export async function createMockAssetEvaluationReport(input: {
  assetId: string;
  metadata?: Record<string, unknown>;
}): Promise<EvaluationReportDto> {
  const asset = await getAsset(input.assetId);
  const job = asset.generationJobId ? await getGenerationJob(asset.generationJobId) : null;
  const prompt = asset.promptArtifactId ? await getPromptArtifact(asset.promptArtifactId) : null;
  const draftMode =
    readStringField(asset.metadata, "generationMode") === "draft" || readStringField(job?.requestPayload, "mode") === "draft";
  const promptText = [prompt?.positivePrompt, prompt?.negativePrompt].filter(Boolean).join(" ");
  const hasCharacterContinuity = /character|角色|一致|same|continuity/i.test(promptText);
  const hasCameraLanguage = /camera|镜头|composition|构图|shot|lighting|光/i.test(promptText);
  const hasBriefContext = Boolean(readNestedStringField(prompt?.parameters, ["creative_profile", "usage"]));
  const mockAsset = asset.metadata.mock === true;

  const scores: EvaluationScores = {
    briefAlignment: clampScore(72 + (hasBriefContext ? 12 : 0) + (mockAsset ? 2 : 0)),
    visualQuality: clampScore(draftMode ? 68 : 82),
    characterConsistency: clampScore(hasCharacterContinuity ? 84 : 66),
    narrativeClarity: clampScore(hasCameraLanguage ? 80 : 70),
    promptAdherence: clampScore(prompt ? 82 : 60),
    commercialUsability: clampScore(draftMode ? 62 : hasBriefContext ? 80 : 72)
  };
  const scoreOverall = averageScore(Object.values(scores));
  const problemTags = uniqueStrings([
    ...(scores.briefAlignment < 75 ? ["定位匹配不足"] : []),
    ...(scores.visualQuality < 75 ? ["画面完成度不足"] : []),
    ...(scores.characterConsistency < 75 ? ["角色一致性风险"] : []),
    ...(scores.narrativeClarity < 75 ? ["叙事不够清晰"] : []),
    ...(scores.promptAdherence < 75 ? ["Prompt 遵循不足"] : []),
    ...(scores.commercialUsability < 75 ? ["交付可用性不足"] : [])
  ]);
  const strengths = uniqueStrings([
    scores.briefAlignment >= 80 ? "作品用途与发布场景较清楚。" : "",
    scores.visualQuality >= 80 ? "画面完成度适合进入候选资产池。" : "",
    scores.characterConsistency >= 80 ? "角色一致性约束较完整。" : "",
    scores.narrativeClarity >= 80 ? "镜头和叙事方向较明确。" : ""
  ]);
  const issues = problemTags.length > 0 ? problemTags.map((tag) => `${tag}，建议在下一版生产包中明确控制。`) : ["未发现阻塞级问题。"];
  const improvementSuggestions = uniqueStrings([
    scores.briefAlignment < 75 ? "补充 Creative Profile 中的受众、平台和用途目标。" : "",
    scores.visualQuality < 75 ? "提高成片质量要求，强化光影、材质和主体清晰度。" : "",
    scores.characterConsistency < 75 ? "在 Prompt/角色库中补充固定面部、发型、服装和禁用变化项。" : "",
    scores.narrativeClarity < 75 ? "补充镜头景别、主体动作、画面重点和前后景关系。" : "",
    scores.promptAdherence < 75 ? "减少冲突词，保留最关键的主体、场景、风格和负向约束。" : "",
    scores.commercialUsability < 75 ? "按发布场景调整比例、留白、主体大小和可读性。" : ""
  ]);
  const recommendedStrategy: EvaluationRecommendedStrategy =
    scoreOverall >= 84 ? "none" : scoreOverall >= 74 ? "new_variation" : "revise_prompt";

  return createEvaluationReport({
    projectId: asset.projectId,
    assetId: asset.id,
    generationJobId: asset.generationJobId,
    promptArtifactId: asset.promptArtifactId,
    evaluatorProvider: "mock",
    evaluatorModel: "mock-evaluator-v1",
    status: "completed",
    scoreOverall,
    scores,
    problemTags,
    strengths: strengths.length > 0 ? strengths : ["资产已具备基础可审稿信息。"],
    issues,
    improvementSuggestions:
      improvementSuggestions.length > 0 ? improvementSuggestions : ["当前结果可保留为候选版本，后续可尝试轻量变体。"],
    recommendedStrategy,
    metadata: {
      source: "mock_evaluator",
      assetType: asset.type,
      draftMode,
      hasBriefContext,
      hasCharacterContinuity,
      hasCameraLanguage,
      ...(input.metadata ?? {})
    }
  });
}

export async function createEvaluationReport(input: {
  projectId: string;
  assetId?: string | null;
  generationJobId?: string | null;
  promptArtifactId?: string | null;
  evaluatorProvider: string;
  evaluatorModel: string;
  status: EvaluationStatus;
  scoreOverall: number;
  scores: EvaluationScores;
  problemTags?: string[];
  strengths?: string[];
  issues?: string[];
  improvementSuggestions?: string[];
  recommendedStrategy?: EvaluationRecommendedStrategy;
  metadata?: Record<string, unknown>;
}): Promise<EvaluationReportDto> {
  await getProject(input.projectId);
  const row = await queryOne<EvaluationReportRow>(
    `
      insert into evaluation_reports (
        project_id,
        asset_id,
        generation_job_id,
        prompt_artifact_id,
        evaluator_provider,
        evaluator_model,
        status,
        score_overall,
        scores,
        problem_tags,
        strengths,
        issues,
        improvement_suggestions,
        recommended_strategy,
        metadata
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11::jsonb, $12::jsonb, $13::jsonb, $14, $15::jsonb)
      returning *
    `,
    [
      input.projectId,
      input.assetId ?? null,
      input.generationJobId ?? null,
      input.promptArtifactId ?? null,
      input.evaluatorProvider,
      input.evaluatorModel,
      input.status,
      input.scoreOverall,
      JSON.stringify(input.scores),
      JSON.stringify(uniqueStrings(input.problemTags ?? [])),
      JSON.stringify(uniqueStrings(input.strengths ?? [])),
      JSON.stringify(uniqueStrings(input.issues ?? [])),
      JSON.stringify(uniqueStrings(input.improvementSuggestions ?? [])),
      input.recommendedStrategy ?? "none",
      JSON.stringify(input.metadata ?? {})
    ]
  );

  if (!row) throw new Error("evaluation_report_insert_failed");
  const report = mapEvaluationReport(row);
  await recordCreativeGraphEdges([
    ...(report.assetId
      ? [
          {
            projectId: report.projectId,
            sourceType: "asset",
            sourceId: report.assetId,
            targetType: "evaluation_report",
            targetId: report.id,
            relationType: "reviewed_by",
            metadata: {
              scoreOverall: report.scoreOverall,
              recommendedStrategy: report.recommendedStrategy
            }
          }
        ]
      : []),
    ...(report.generationJobId
      ? [
          {
            projectId: report.projectId,
            sourceType: "generation_job",
            sourceId: report.generationJobId,
            targetType: "evaluation_report",
            targetId: report.id,
            relationType: "reviewed_by",
            metadata: {
              scoreOverall: report.scoreOverall,
              recommendedStrategy: report.recommendedStrategy
            }
          }
        ]
      : []),
    ...(report.promptArtifactId
      ? [
          {
            projectId: report.projectId,
            sourceType: "prompt_artifact",
            sourceId: report.promptArtifactId,
            targetType: "evaluation_report",
            targetId: report.id,
            relationType: "reviewed_by",
            metadata: {
              scoreOverall: report.scoreOverall,
              recommendedStrategy: report.recommendedStrategy
            }
          }
        ]
      : [])
  ]);
  return report;
}

export async function listProjectEvaluationReports(projectId: string): Promise<EvaluationReportDto[]> {
  await getProject(projectId);
  const rows = await query<EvaluationReportRow>(
    `
      select *
      from evaluation_reports
      where project_id = $1
      order by created_at desc
      limit 200
    `,
    [projectId]
  );
  return rows.map(mapEvaluationReport);
}

export async function listAssetEvaluationReports(assetId: string): Promise<EvaluationReportDto[]> {
  const asset = await getAsset(assetId);
  const rows = await query<EvaluationReportRow>(
    `
      select *
      from evaluation_reports
      where asset_id = $1
      order by created_at desc
      limit 50
    `,
    [asset.id]
  );
  return rows.map(mapEvaluationReport);
}

export type ImprovementPlanPromptDelta = {
  positiveAdditions: string[];
  negativeAdditions: string[];
  editSummary: string;
};

export type ImprovementPlanMatrixDelta = {
  visualLanguage?: Partial<Pick<CreativeDetailMatrix["visualLanguage"], "composition" | "lighting" | "camera" | "texture">>;
  characterDetail?: Partial<Pick<CreativeDetailMatrix["characterDetail"], "consistency" | "microExpression" | "action">>;
  narrativeSymbol?: Partial<Pick<CreativeDetailMatrix["narrativeSymbol"], "themeKeywords" | "emotionArc">>;
  negative?: Partial<Pick<CreativeDetailMatrix["negative"], "avoid" | "qualityRisks" | "platformRisks">>;
};

export interface ImprovementPlanDto {
  id: string;
  projectId: string;
  evaluationReportId: string;
  assetId: string | null;
  generationJobId: string | null;
  promptArtifactId: string | null;
  status: ImprovementPlanStatus;
  title: string;
  summary: string;
  strategy: EvaluationRecommendedStrategy;
  problemTags: string[];
  promptDelta: ImprovementPlanPromptDelta;
  matrixDelta: ImprovementPlanMatrixDelta;
  appliedPromptArtifactId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  appliedAt: string | null;
}

interface ImprovementPlanRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  evaluation_report_id: string;
  asset_id: string | null;
  generation_job_id: string | null;
  prompt_artifact_id: string | null;
  status: ImprovementPlanStatus;
  title: string;
  summary: string;
  strategy: EvaluationRecommendedStrategy;
  problem_tags: string[];
  prompt_delta: ImprovementPlanPromptDelta;
  matrix_delta: ImprovementPlanMatrixDelta;
  applied_prompt_artifact_id: string | null;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
  applied_at: Date | null;
}

export async function createImprovementPlanFromEvaluation(input: {
  evaluationReportId: string;
  metadata?: Record<string, unknown>;
}): Promise<ImprovementPlanDto> {
  const evaluation = await getEvaluationReport(input.evaluationReportId);
  const promptDelta = buildPromptDeltaFromEvaluation(evaluation);
  const matrixDelta = buildMatrixDeltaFromEvaluation(evaluation);
  return createImprovementPlan({
    projectId: evaluation.projectId,
    evaluationReportId: evaluation.id,
    assetId: evaluation.assetId,
    generationJobId: evaluation.generationJobId,
    promptArtifactId: evaluation.promptArtifactId,
    title: `改稿方案 · ${Math.round(evaluation.scoreOverall)}分`,
    summary: buildImprovementPlanSummary(evaluation),
    strategy: evaluation.recommendedStrategy === "none" ? "new_variation" : evaluation.recommendedStrategy,
    problemTags: evaluation.problemTags,
    promptDelta,
    matrixDelta,
    metadata: {
      source: "evaluation_report",
      scoreOverall: evaluation.scoreOverall,
      ...(input.metadata ?? {})
    }
  });
}

export async function createImprovementPlan(input: {
  projectId: string;
  evaluationReportId: string;
  assetId?: string | null;
  generationJobId?: string | null;
  promptArtifactId?: string | null;
  title: string;
  summary: string;
  strategy: EvaluationRecommendedStrategy;
  problemTags?: string[];
  promptDelta: ImprovementPlanPromptDelta;
  matrixDelta: ImprovementPlanMatrixDelta;
  metadata?: Record<string, unknown>;
}): Promise<ImprovementPlanDto> {
  await getProject(input.projectId);
  const row = await queryOne<ImprovementPlanRow>(
    `
      insert into improvement_plans (
        project_id,
        evaluation_report_id,
        asset_id,
        generation_job_id,
        prompt_artifact_id,
        title,
        summary,
        strategy,
        problem_tags,
        prompt_delta,
        matrix_delta,
        metadata
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11::jsonb, $12::jsonb)
      returning *
    `,
    [
      input.projectId,
      input.evaluationReportId,
      input.assetId ?? null,
      input.generationJobId ?? null,
      input.promptArtifactId ?? null,
      input.title,
      input.summary,
      input.strategy,
      JSON.stringify(uniqueStrings(input.problemTags ?? [])),
      JSON.stringify(input.promptDelta),
      JSON.stringify(input.matrixDelta),
      JSON.stringify(input.metadata ?? {})
    ]
  );
  if (!row) throw new Error("improvement_plan_insert_failed");
  const plan = mapImprovementPlan(row);
  await recordCreativeGraphEdges([
    {
      projectId: plan.projectId,
      sourceType: "evaluation_report",
      sourceId: plan.evaluationReportId,
      targetType: "improvement_plan",
      targetId: plan.id,
      relationType: "improves",
      metadata: {
        strategy: plan.strategy,
        problemTags: plan.problemTags
      }
    }
  ]);
  return plan;
}

export async function getEvaluationReport(evaluationReportId: string): Promise<EvaluationReportDto> {
  const row = await queryOne<EvaluationReportRow>("select * from evaluation_reports where id = $1", [
    evaluationReportId
  ]);
  if (!row) throw new NotFoundError("Evaluation report not found.");
  return mapEvaluationReport(row);
}

export async function getImprovementPlan(improvementPlanId: string): Promise<ImprovementPlanDto> {
  const row = await queryOne<ImprovementPlanRow>("select * from improvement_plans where id = $1", [
    improvementPlanId
  ]);
  if (!row) throw new NotFoundError("Improvement plan not found.");
  return mapImprovementPlan(row);
}

export async function listAssetImprovementPlans(assetId: string): Promise<ImprovementPlanDto[]> {
  const asset = await getAsset(assetId);
  const rows = await query<ImprovementPlanRow>(
    `
      select *
      from improvement_plans
      where asset_id = $1
      order by created_at desc
      limit 50
    `,
    [asset.id]
  );
  return rows.map(mapImprovementPlan);
}

export async function applyImprovementPlan(
  improvementPlanId: string,
  input: {
    applyPromptDelta?: boolean;
    applyMatrixDelta?: boolean;
    metadata?: Record<string, unknown>;
  } = {}
): Promise<{ improvementPlan: ImprovementPlanDto; promptArtifact: PromptArtifactDto | null; project: ProjectDto }> {
  const plan = await getImprovementPlan(improvementPlanId);
  if (plan.status === "applied") {
    return {
      improvementPlan: plan,
      promptArtifact: plan.appliedPromptArtifactId ? await getPromptArtifact(plan.appliedPromptArtifactId) : null,
      project: await getProject(plan.projectId)
    };
  }
  const project = await getProject(plan.projectId);
  const sourcePrompt = plan.promptArtifactId ? await getPromptArtifact(plan.promptArtifactId) : null;
  const promptArtifact =
    input.applyPromptDelta !== false && sourcePrompt
      ? await createImprovedPromptArtifactFromPlan(sourcePrompt, plan)
      : null;
  const updatedProject =
    input.applyMatrixDelta !== false
      ? await updateProject(plan.projectId, {
          metadata: {
            creativeDetailMatrix: mergeMatrixDelta(project.metadata.creativeDetailMatrix, plan.matrixDelta),
            latestImprovementPlanId: plan.id
          }
        })
      : project;
  const row = await queryOne<ImprovementPlanRow>(
    `
      update improvement_plans
      set
        status = 'applied',
        applied_prompt_artifact_id = $2,
        metadata = metadata || $3::jsonb,
        updated_at = now(),
        applied_at = now()
      where id = $1
      returning *
    `,
    [
      plan.id,
      promptArtifact?.id ?? null,
      JSON.stringify({
        applied: true,
        applyPromptDelta: input.applyPromptDelta !== false,
        applyMatrixDelta: input.applyMatrixDelta !== false,
        ...(input.metadata ?? {})
      })
    ]
  );
  if (!row) throw new Error("improvement_plan_apply_failed");
  const appliedPlan = mapImprovementPlan(row);
  await recordCreativeGraphEdges([
    ...(promptArtifact
      ? [
          {
            projectId: appliedPlan.projectId,
            sourceType: "improvement_plan",
            sourceId: appliedPlan.id,
            targetType: "prompt_artifact",
            targetId: promptArtifact.id,
            relationType: "improves",
            metadata: {
              strategy: appliedPlan.strategy
            }
          }
        ]
      : []),
    {
      projectId: appliedPlan.projectId,
      sourceType: "improvement_plan",
      sourceId: appliedPlan.id,
      targetType: "creative_detail_matrix",
      targetId: `project:${appliedPlan.projectId}:matrix`,
      relationType: "improves",
      metadata: {
        applied: input.applyMatrixDelta !== false
      }
    }
  ]);
  return { improvementPlan: appliedPlan, promptArtifact, project: updatedProject };
}

export async function markImprovementPlanRegeneration(input: {
  improvementPlanId: string;
  generationJobId: string;
  metadata?: Record<string, unknown>;
}): Promise<ImprovementPlanDto> {
  const plan = await getImprovementPlan(input.improvementPlanId);
  const job = await getGenerationJob(input.generationJobId);
  if (job.projectId !== plan.projectId) throw new Error("improvement_plan_job_project_mismatch");
  const row = await queryOne<ImprovementPlanRow>(
    `
      update improvement_plans
      set
        metadata = metadata || $2::jsonb,
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      plan.id,
      JSON.stringify({
        latestRegenerationJobId: job.id,
        regeneratedAt: new Date().toISOString(),
        ...(input.metadata ?? {})
      })
    ]
  );
  if (!row) throw new Error("improvement_plan_regeneration_update_failed");
  const updated = mapImprovementPlan(row);
  await recordCreativeGraphEdges([
    {
      projectId: updated.projectId,
      sourceType: "improvement_plan",
      sourceId: updated.id,
      targetType: "generation_job",
      targetId: job.id,
      relationType: "improves",
      metadata: {
        promptArtifactId: job.promptArtifactId,
        status: job.status
      }
    }
  ]);
  return updated;
}

export interface PromptTemplateDto {
  id: string;
  templateKey: string;
  name: string;
  category: string;
  description: string;
  templateBody: string;
  variablesSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  currentVersion: number;
  enabled: boolean;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface TagTemplateDto {
  id: string;
  templateKey: string;
  name: string;
  contentType: ContentType;
  tags: TagSet["tags"];
  dimensions: Record<string, unknown>;
  enabled: boolean;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

interface PromptTemplateRow extends pg.QueryResultRow {
  id: string;
  template_key: string;
  name: string;
  category: string;
  description: string | null;
  template_body: string;
  variables_schema: Record<string, unknown>;
  output_schema: Record<string, unknown>;
  current_version: number;
  enabled: boolean;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

interface TagTemplateRow extends pg.QueryResultRow {
  id: string;
  template_key: string;
  name: string;
  content_type: ContentType;
  tags: TagSet["tags"];
  dimensions: Record<string, unknown>;
  enabled: boolean;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

export async function listPromptTemplates(input: { includeDisabled?: boolean } = {}): Promise<PromptTemplateDto[]> {
  await ensureContentLibrarySchema();
  const rows = await query<PromptTemplateRow>(
    `
      select *
      from prompt_templates
      where $1::boolean = true or enabled = true
      order by enabled desc, category, template_key
    `,
    [input.includeDisabled ?? false]
  );
  return rows.map(mapPromptTemplate);
}

export async function getPromptTemplate(templateId: string): Promise<PromptTemplateDto> {
  await ensureContentLibrarySchema();
  const row = await queryOne<PromptTemplateRow>(
    "select * from prompt_templates where id::text = $1 or template_key = $1",
    [templateId]
  );
  if (!row) throw new NotFoundError("Prompt template not found.");
  return mapPromptTemplate(row);
}

export async function createPromptTemplate(input: {
  templateKey: string;
  name: string;
  category: string;
  description?: string;
  templateBody: string;
  variablesSchema?: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  enabled?: boolean;
  metadata?: Record<string, unknown>;
}): Promise<PromptTemplateDto> {
  await ensureContentLibrarySchema();
  const row = await queryOne<PromptTemplateRow>(
    `
      insert into prompt_templates (
        template_key,
        name,
        category,
        description,
        template_body,
        variables_schema,
        output_schema,
        enabled,
        metadata
      )
      values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9::jsonb)
      returning *
    `,
    [
      input.templateKey,
      input.name,
      input.category,
      input.description ?? "",
      input.templateBody,
      JSON.stringify(input.variablesSchema ?? {}),
      JSON.stringify(input.outputSchema ?? {}),
      input.enabled ?? true,
      JSON.stringify(input.metadata ?? {})
    ]
  );
  if (!row) throw new Error("prompt_template_insert_failed");
  return mapPromptTemplate(row);
}

export async function updatePromptTemplate(
  templateId: string,
  input: Partial<{
    templateKey: string;
    name: string;
    category: string;
    description: string;
    templateBody: string;
    variablesSchema: Record<string, unknown>;
    outputSchema: Record<string, unknown>;
    enabled: boolean;
    metadata: Record<string, unknown>;
  }>
): Promise<PromptTemplateDto> {
  const current = await getPromptTemplate(templateId);
  const row = await queryOne<PromptTemplateRow>(
    `
      update prompt_templates
      set
        template_key = $2,
        name = $3,
        category = $4,
        description = $5,
        template_body = $6,
        variables_schema = $7::jsonb,
        output_schema = $8::jsonb,
        enabled = $9,
        metadata = $10::jsonb,
        current_version = case
          when $6 <> template_body then current_version + 1
          else current_version
        end,
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      current.id,
      input.templateKey ?? current.templateKey,
      input.name ?? current.name,
      input.category ?? current.category,
      input.description ?? current.description,
      input.templateBody ?? current.templateBody,
      JSON.stringify(input.variablesSchema ?? current.variablesSchema),
      JSON.stringify(input.outputSchema ?? current.outputSchema),
      input.enabled ?? current.enabled,
      JSON.stringify(input.metadata ?? current.metadata)
    ]
  );
  if (!row) throw new NotFoundError("Prompt template not found.");
  return mapPromptTemplate(row);
}

export async function listTagTemplates(input: { includeDisabled?: boolean } = {}): Promise<TagTemplateDto[]> {
  await ensureContentLibrarySchema();
  const rows = await query<TagTemplateRow>(
    `
      select *
      from tag_templates
      where $1::boolean = true or enabled = true
      order by enabled desc, content_type, template_key
    `,
    [input.includeDisabled ?? false]
  );
  return rows.map(mapTagTemplate);
}

export async function getTagTemplate(templateId: string): Promise<TagTemplateDto> {
  await ensureContentLibrarySchema();
  const row = await queryOne<TagTemplateRow>(
    "select * from tag_templates where id::text = $1 or template_key = $1",
    [templateId]
  );
  if (!row) throw new NotFoundError("Tag template not found.");
  return mapTagTemplate(row);
}

export async function createTagTemplate(input: {
  templateKey: string;
  name: string;
  contentType: ContentType;
  tags: TagSet["tags"];
  dimensions?: Record<string, unknown>;
  enabled?: boolean;
  metadata?: Record<string, unknown>;
}): Promise<TagTemplateDto> {
  await ensureContentLibrarySchema();
  const row = await queryOne<TagTemplateRow>(
    `
      insert into tag_templates (
        template_key,
        name,
        content_type,
        tags,
        dimensions,
        enabled,
        metadata
      )
      values ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7::jsonb)
      returning *
    `,
    [
      input.templateKey,
      input.name,
      input.contentType,
      JSON.stringify(input.tags),
      JSON.stringify(input.dimensions ?? {}),
      input.enabled ?? true,
      JSON.stringify(input.metadata ?? {})
    ]
  );
  if (!row) throw new Error("tag_template_insert_failed");
  return mapTagTemplate(row);
}

export async function updateTagTemplate(
  templateId: string,
  input: Partial<{
    templateKey: string;
    name: string;
    contentType: ContentType;
    tags: TagSet["tags"];
    dimensions: Record<string, unknown>;
    enabled: boolean;
    metadata: Record<string, unknown>;
  }>
): Promise<TagTemplateDto> {
  const current = await getTagTemplate(templateId);
  const row = await queryOne<TagTemplateRow>(
    `
      update tag_templates
      set
        template_key = $2,
        name = $3,
        content_type = $4,
        tags = $5::jsonb,
        dimensions = $6::jsonb,
        enabled = $7,
        metadata = $8::jsonb,
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      current.id,
      input.templateKey ?? current.templateKey,
      input.name ?? current.name,
      input.contentType ?? current.contentType,
      JSON.stringify(input.tags ?? current.tags),
      JSON.stringify(input.dimensions ?? current.dimensions),
      input.enabled ?? current.enabled,
      JSON.stringify(input.metadata ?? current.metadata)
    ]
  );
  if (!row) throw new NotFoundError("Tag template not found.");
  return mapTagTemplate(row);
}

export interface ContentPackDto {
  id: string;
  packKey: string;
  name: string;
  description: string;
  sourceType: ContentPackSourceType;
  sourceUrl: string | null;
  license: string;
  language: string;
  enabled: boolean;
  reviewStatus: ContentReviewStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ContentItemDto {
  id: string;
  packId: string;
  itemKey: string;
  type: ContentItemType;
  nameZh: string;
  nameEn: string | null;
  promptZh: string;
  promptEn: string | null;
  tags: string[];
  dimensions: Record<string, unknown>;
  applicableContentTypes: ContentType[];
  riskLevel: ContentRiskLevel;
  enabled: boolean;
  sourceRef: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ContentUsageDto {
  id: string;
  projectId: string;
  contentItemId: string;
  targetType: ContentUsageTargetType;
  targetId: string | null;
  usageContext: string;
  metadata: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
}

interface BuiltInContentItemSeed {
  itemKey: string;
  type: ContentItemType;
  nameZh: string;
  nameEn: string;
  promptZh: string;
  promptEn: string;
  tags: string[];
  dimensions: Record<string, unknown>;
  applicableContentTypes: ContentType[];
}

interface ContentPackRow extends pg.QueryResultRow {
  id: string;
  pack_key: string;
  name: string;
  description: string;
  source_type: ContentPackSourceType;
  source_url: string | null;
  license: string;
  language: string;
  enabled: boolean;
  review_status: ContentReviewStatus;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

interface ContentItemRow extends pg.QueryResultRow {
  id: string;
  pack_id: string;
  item_key: string;
  type: ContentItemType;
  name_zh: string;
  name_en: string | null;
  prompt_zh: string;
  prompt_en: string | null;
  tags: string[];
  dimensions: Record<string, unknown>;
  applicable_content_types: ContentType[];
  risk_level: ContentRiskLevel;
  enabled: boolean;
  source_ref: string | null;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

interface ContentUsageRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  content_item_id: string;
  target_type: ContentUsageTargetType;
  target_id: string | null;
  usage_context: string;
  metadata: Record<string, unknown>;
  created_by: string;
  created_at: Date;
}

export async function listContentPacks(input: {
  includeDisabled?: boolean;
  sourceType?: ContentPackSourceType;
  reviewStatus?: ContentReviewStatus;
} = {}): Promise<ContentPackDto[]> {
  const conditions = ["($1::boolean = true or enabled = true)"];
  const values: unknown[] = [input.includeDisabled ?? false];

  if (input.sourceType) {
    values.push(input.sourceType);
    conditions.push(`source_type = $${values.length}`);
  }
  if (input.reviewStatus) {
    values.push(input.reviewStatus);
    conditions.push(`review_status = $${values.length}`);
  }

  const rows = await query<ContentPackRow>(
    `
      select *
      from content_packs
      where ${conditions.join(" and ")}
      order by enabled desc, source_type, pack_key
    `,
    values
  );
  return rows.map(mapContentPack);
}

export async function getContentPack(packId: string): Promise<ContentPackDto> {
  const row = await queryOne<ContentPackRow>(
    "select * from content_packs where id::text = $1 or pack_key = $1",
    [packId]
  );
  if (!row) throw new NotFoundError("Content pack not found.");
  return mapContentPack(row);
}

export async function createContentPack(input: {
  packKey: string;
  name: string;
  description?: string;
  sourceType?: ContentPackSourceType;
  sourceUrl?: string | null;
  license?: string;
  language?: string;
  enabled?: boolean;
  reviewStatus?: ContentReviewStatus;
  metadata?: Record<string, unknown>;
}): Promise<ContentPackDto> {
  const row = await queryOne<ContentPackRow>(
    `
      insert into content_packs (
        pack_key,
        name,
        description,
        source_type,
        source_url,
        license,
        language,
        enabled,
        review_status,
        metadata
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
      returning *
    `,
    [
      input.packKey,
      input.name,
      input.description ?? "",
      input.sourceType ?? "manual",
      input.sourceUrl ?? null,
      input.license ?? "unspecified",
      input.language ?? "zh",
      input.enabled ?? true,
      input.reviewStatus ?? "draft",
      JSON.stringify(input.metadata ?? {})
    ]
  );
  if (!row) throw new Error("content_pack_insert_failed");
  return mapContentPack(row);
}

export async function updateContentPack(
  packId: string,
  input: Partial<{
    packKey: string;
    name: string;
    description: string;
    sourceType: ContentPackSourceType;
    sourceUrl: string | null;
    license: string;
    language: string;
    enabled: boolean;
    reviewStatus: ContentReviewStatus;
    metadata: Record<string, unknown>;
  }>
): Promise<ContentPackDto> {
  const current = await getContentPack(packId);
  const row = await queryOne<ContentPackRow>(
    `
      update content_packs
      set
        pack_key = $2,
        name = $3,
        description = $4,
        source_type = $5,
        source_url = $6,
        license = $7,
        language = $8,
        enabled = $9,
        review_status = $10,
        metadata = $11::jsonb,
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      current.id,
      input.packKey ?? current.packKey,
      input.name ?? current.name,
      input.description ?? current.description,
      input.sourceType ?? current.sourceType,
      Object.prototype.hasOwnProperty.call(input, "sourceUrl") ? input.sourceUrl ?? null : current.sourceUrl,
      input.license ?? current.license,
      input.language ?? current.language,
      input.enabled ?? current.enabled,
      input.reviewStatus ?? current.reviewStatus,
      JSON.stringify(input.metadata ?? current.metadata)
    ]
  );
  if (!row) throw new NotFoundError("Content pack not found.");
  return mapContentPack(row);
}

export async function listContentItems(input: {
  packId?: string;
  type?: ContentItemType;
  applicableContentType?: ContentType;
  riskLevel?: ContentRiskLevel;
  includeDisabled?: boolean;
  query?: string;
  limit?: number;
} = {}): Promise<ContentItemDto[]> {
  const conditions = ["($1::boolean = true or content_items.enabled = true)"];
  const values: unknown[] = [input.includeDisabled ?? false];

  if (input.packId) {
    values.push(input.packId);
    conditions.push(`content_items.pack_id = $${values.length}`);
  }
  if (input.type) {
    values.push(input.type);
    conditions.push(`content_items.type = $${values.length}`);
  }
  if (input.applicableContentType) {
    values.push(input.applicableContentType);
    conditions.push(`content_items.applicable_content_types ? $${values.length}`);
  }
  if (input.riskLevel) {
    values.push(input.riskLevel);
    conditions.push(`content_items.risk_level = $${values.length}`);
  }
  if (input.query?.trim()) {
    values.push(`%${input.query.trim()}%`);
    conditions.push(`(
      content_items.item_key ilike $${values.length}
      or content_items.name_zh ilike $${values.length}
      or coalesce(content_items.name_en, '') ilike $${values.length}
      or content_items.prompt_zh ilike $${values.length}
      or coalesce(content_items.prompt_en, '') ilike $${values.length}
    )`);
  }

  const limit = Math.min(Math.max(input.limit ?? 200, 1), 500);
  values.push(limit);
  const rows = await query<ContentItemRow>(
    `
      select content_items.*
      from content_items
      join content_packs on content_packs.id = content_items.pack_id
      where ${conditions.join(" and ")}
      order by content_packs.source_type, content_items.type, content_items.item_key
      limit $${values.length}
    `,
    values
  );
  return rows.map(mapContentItem);
}

export async function getContentItem(itemId: string): Promise<ContentItemDto> {
  const row = await queryOne<ContentItemRow>(
    "select * from content_items where id::text = $1 or item_key = $1",
    [itemId]
  );
  if (!row) throw new NotFoundError("Content item not found.");
  return mapContentItem(row);
}

export async function createContentItem(input: {
  packId: string;
  itemKey: string;
  type: ContentItemType;
  nameZh: string;
  nameEn?: string;
  promptZh: string;
  promptEn?: string;
  tags?: string[];
  dimensions?: Record<string, unknown>;
  applicableContentTypes?: ContentType[];
  riskLevel?: ContentRiskLevel;
  enabled?: boolean;
  sourceRef?: string;
  metadata?: Record<string, unknown>;
}): Promise<ContentItemDto> {
  await getContentPack(input.packId);
  const row = await queryOne<ContentItemRow>(
    `
      insert into content_items (
        pack_id,
        item_key,
        type,
        name_zh,
        name_en,
        prompt_zh,
        prompt_en,
        tags,
        dimensions,
        applicable_content_types,
        risk_level,
        enabled,
        source_ref,
        metadata
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11, $12, $13, $14::jsonb)
      returning *
    `,
    [
      input.packId,
      input.itemKey,
      input.type,
      input.nameZh,
      input.nameEn ?? null,
      input.promptZh,
      input.promptEn ?? null,
      JSON.stringify(input.tags ?? []),
      JSON.stringify(input.dimensions ?? {}),
      JSON.stringify(input.applicableContentTypes ?? ["image"]),
      input.riskLevel ?? "safe",
      input.enabled ?? true,
      input.sourceRef ?? null,
      JSON.stringify(input.metadata ?? {})
    ]
  );
  if (!row) throw new Error("content_item_insert_failed");
  return mapContentItem(row);
}

export async function updateContentItem(
  itemId: string,
  input: Partial<{
    itemKey: string;
    type: ContentItemType;
    nameZh: string;
    nameEn: string;
    promptZh: string;
    promptEn: string;
    tags: string[];
    dimensions: Record<string, unknown>;
    applicableContentTypes: ContentType[];
    riskLevel: ContentRiskLevel;
    enabled: boolean;
    sourceRef: string;
    metadata: Record<string, unknown>;
  }>
): Promise<ContentItemDto> {
  const current = await getContentItem(itemId);
  const row = await queryOne<ContentItemRow>(
    `
      update content_items
      set
        item_key = $2,
        type = $3,
        name_zh = $4,
        name_en = $5,
        prompt_zh = $6,
        prompt_en = $7,
        tags = $8::jsonb,
        dimensions = $9::jsonb,
        applicable_content_types = $10::jsonb,
        risk_level = $11,
        enabled = $12,
        source_ref = $13,
        metadata = $14::jsonb,
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      current.id,
      input.itemKey ?? current.itemKey,
      input.type ?? current.type,
      input.nameZh ?? current.nameZh,
      input.nameEn ?? current.nameEn,
      input.promptZh ?? current.promptZh,
      input.promptEn ?? current.promptEn,
      JSON.stringify(input.tags ?? current.tags),
      JSON.stringify(input.dimensions ?? current.dimensions),
      JSON.stringify(input.applicableContentTypes ?? current.applicableContentTypes),
      input.riskLevel ?? current.riskLevel,
      input.enabled ?? current.enabled,
      input.sourceRef ?? current.sourceRef,
      JSON.stringify(input.metadata ?? current.metadata)
    ]
  );
  if (!row) throw new NotFoundError("Content item not found.");
  return mapContentItem(row);
}

export async function createContentUsage(input: {
  projectId: string;
  contentItemId: string;
  targetType: ContentUsageTargetType;
  targetId?: string;
  usageContext?: string;
  metadata?: Record<string, unknown>;
  createdBy?: string;
}): Promise<ContentUsageDto> {
  await Promise.all([getProject(input.projectId), getContentItem(input.contentItemId)]);
  const row = await queryOne<ContentUsageRow>(
    `
      insert into content_usages (
        project_id,
        content_item_id,
        target_type,
        target_id,
        usage_context,
        metadata,
        created_by
      )
      values ($1, $2, $3, $4, $5, $6::jsonb, $7)
      returning *
    `,
    [
      input.projectId,
      input.contentItemId,
      input.targetType,
      input.targetId ?? null,
      input.usageContext ?? "",
      JSON.stringify(input.metadata ?? {}),
      input.createdBy ?? "user"
    ]
  );
  if (!row) throw new Error("content_usage_insert_failed");
  const usage = mapContentUsage(row);
  if (usage.targetId) {
    await recordCreativeGraphEdges([
      {
        projectId: usage.projectId,
        sourceType: "content_item",
        sourceId: usage.contentItemId,
        targetType: usage.targetType,
        targetId: usage.targetId,
        relationType: "uses_content_item",
        metadata: {
          contentUsageId: usage.id,
          usageContext: usage.usageContext
        },
        createdBy: usage.createdBy
      }
    ]);
  }
  return usage;
}

export async function listContentUsages(input: {
  projectId: string;
  contentItemId?: string;
  targetType?: ContentUsageTargetType;
  targetId?: string;
  limit?: number;
}): Promise<ContentUsageDto[]> {
  await getProject(input.projectId);
  const conditions = ["project_id = $1"];
  const values: unknown[] = [input.projectId];

  if (input.contentItemId) {
    values.push(input.contentItemId);
    conditions.push(`content_item_id = $${values.length}`);
  }
  if (input.targetType) {
    values.push(input.targetType);
    conditions.push(`target_type = $${values.length}`);
  }
  if (input.targetId) {
    values.push(input.targetId);
    conditions.push(`target_id = $${values.length}`);
  }

  const limit = Math.min(Math.max(input.limit ?? 100, 1), 500);
  values.push(limit);
  const rows = await query<ContentUsageRow>(
    `
      select *
      from content_usages
      where ${conditions.join(" and ")}
      order by created_at desc
      limit $${values.length}
    `,
    values
  );
  return rows.map(mapContentUsage);
}

const BUILT_IN_CONTENT_PACK = {
  packKey: "rdgcs_builtin_content_basics_v1",
  name: "RDGCS 基础创作素材包",
  description: "覆盖场景、角色原型、职业、微表情、动作、妆造、服装、道具、灯光、镜头、构图、风格和负面约束的首批内置素材。",
  sourceType: "built_in" as const,
  license: "RDGCS built-in",
  language: "zh",
  metadata: {
    seed: "rdgcs_content_basics_v1",
    curatedBy: "rdgcs",
    itemPolicy: "safe_first_local_seed",
    version: 1
  }
};

const BUILT_IN_CONTENT_ITEMS: BuiltInContentItemSeed[] = [
  {
    itemKey: "scene_neon_rain_street",
    type: "scene",
    nameZh: "霓虹雨街",
    nameEn: "neon rain street",
    promptZh: "夜晚城市街道，霓虹招牌倒映在湿润路面，细雨、路灯和行人剪影形成电影感氛围。",
    promptEn: "night city street, neon signs reflected on wet pavement, light rain, street lamps and pedestrian silhouettes, cinematic mood",
    tags: ["scene", "urban", "rain", "neon"],
    dimensions: { time: "night", weather: "rain", location: "city_street", mood: "lonely" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "scene_old_apartment_corridor",
    type: "scene",
    nameZh: "旧公寓楼道",
    nameEn: "old apartment corridor",
    promptZh: "狭窄旧公寓楼道，斑驳墙面、昏黄感应灯、堆放的纸箱和安静压抑的生活痕迹。",
    promptEn: "narrow old apartment corridor, peeling walls, dim warm sensor light, stacked cardboard boxes, quiet lived-in tension",
    tags: ["scene", "apartment", "corridor", "suspense"],
    dimensions: { location: "interior_corridor", light: "warm_dim", mood: "suspense" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "scene_school_rooftop_dusk",
    type: "scene",
    nameZh: "校园黄昏天台",
    nameEn: "school rooftop at dusk",
    promptZh: "校园天台黄昏，铁丝网、远处教学楼、橘色天空和微风吹动的校服衣角。",
    promptEn: "school rooftop at dusk, chain-link fence, distant classroom building, orange sky, school uniform hem moved by breeze",
    tags: ["scene", "school", "rooftop", "dusk"],
    dimensions: { location: "school_rooftop", time: "dusk", mood: "youthful" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "character_archetype_quiet_observer",
    type: "character_archetype",
    nameZh: "沉默观察者",
    nameEn: "quiet observer",
    promptZh: "安静克制、善于观察细节的人物原型，表情少但眼神敏锐，行动前会先判断局势。",
    promptEn: "quiet restrained observer archetype, minimal expression but sharp eyes, evaluates the situation before acting",
    tags: ["character", "archetype", "reserved", "observant"],
    dimensions: { temperament: "reserved", agency: "reactive_strategic" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "character_archetype_reckless_helper",
    type: "character_archetype",
    nameZh: "冲动帮手",
    nameEn: "reckless helper",
    promptZh: "热心但容易冲动的人物原型，会主动卷入事件，动作直接，情绪外露。",
    promptEn: "warm-hearted but impulsive helper archetype, steps into trouble, direct movement, expressive emotion",
    tags: ["character", "archetype", "impulsive", "helper"],
    dimensions: { temperament: "warm_impulsive", role: "support" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "character_archetype_hidden_antagonist",
    type: "character_archetype",
    nameZh: "隐藏对手",
    nameEn: "hidden antagonist",
    promptZh: "表面可靠、实际隐藏目的的人物原型，笑容得体，细节中带有控制欲和压迫感。",
    promptEn: "apparently trustworthy but secretly motivated antagonist archetype, polite smile, subtle control and pressure",
    tags: ["character", "archetype", "antagonist", "secret"],
    dimensions: { temperament: "controlled", role: "antagonist" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "profession_delivery_courier",
    type: "profession",
    nameZh: "城市快递员",
    nameEn: "urban courier",
    promptZh: "城市快递员身份，轻便外套、斜挎包、手机导航和快速穿行街巷的生活感。",
    promptEn: "urban courier identity, lightweight jacket, crossbody bag, phone navigation, moving quickly through streets and alleys",
    tags: ["profession", "courier", "urban"],
    dimensions: { field: "service", mobility: "high" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "profession_private_detective",
    type: "profession",
    nameZh: "私家侦探",
    nameEn: "private detective",
    promptZh: "私家侦探身份，低调风衣、旧笔记本、敏锐观察和不张扬的调查气质。",
    promptEn: "private detective identity, understated trench coat, old notebook, keen observation, discreet investigative aura",
    tags: ["profession", "detective", "mystery"],
    dimensions: { field: "investigation", mood: "noir" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "profession_mecha_pilot",
    type: "profession",
    nameZh: "机甲驾驶员",
    nameEn: "mecha pilot",
    promptZh: "机甲驾驶员身份，贴身驾驶服、通讯耳机、紧张专注的眼神和科幻座舱氛围。",
    promptEn: "mecha pilot identity, fitted pilot suit, communication headset, focused tense eyes, sci-fi cockpit atmosphere",
    tags: ["profession", "pilot", "sci_fi"],
    dimensions: { field: "sci_fi", environment: "cockpit" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "expression_controlled_smile",
    type: "expression",
    nameZh: "克制微笑",
    nameEn: "controlled smile",
    promptZh: "角色轻轻微笑但情绪克制，眼神保持警觉，嘴角幅度很小。",
    promptEn: "subtle restrained smile, alert eyes, very small movement at the corners of the mouth",
    tags: ["expression", "micro_expression", "smile"],
    dimensions: { emotion: "restrained", intensity: "low" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "expression_avoiding_eye_contact",
    type: "expression",
    nameZh: "眼神闪躲",
    nameEn: "avoiding eye contact",
    promptZh: "角色视线短暂躲开对方，眉眼紧张，像在隐瞒或犹豫。",
    promptEn: "eyes briefly avoiding contact, tense brows, as if hiding something or hesitating",
    tags: ["expression", "micro_expression", "avoidance"],
    dimensions: { emotion: "hesitation", intensity: "medium" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "expression_holding_back_tears",
    type: "expression",
    nameZh: "强忍泪水",
    nameEn: "holding back tears",
    promptZh: "角色眼眶湿润但努力不哭，嘴唇微微用力，情绪压在脸部细节里。",
    promptEn: "moist eyes while trying not to cry, lips pressed slightly, emotion held in facial details",
    tags: ["expression", "micro_expression", "tears"],
    dimensions: { emotion: "sadness", intensity: "high" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "pose_looking_back_while_running",
    type: "pose",
    nameZh: "回头奔跑",
    nameEn: "looking back while running",
    promptZh: "角色奔跑中回头，肩膀扭转，衣摆和头发有明显动态。",
    promptEn: "character running while looking back, shoulders twisted, clothing hem and hair showing motion",
    tags: ["pose", "action", "running"],
    dimensions: { movement: "running", energy: "high" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "pose_adjusting_sleeve",
    type: "pose",
    nameZh: "低头整理袖口",
    nameEn: "adjusting sleeve",
    promptZh: "角色低头整理袖口，动作细腻克制，适合表现冷静、准备或隐藏紧张。",
    promptEn: "character looking down and adjusting sleeve, delicate restrained gesture, suggesting calm preparation or hidden tension",
    tags: ["pose", "gesture", "sleeve"],
    dimensions: { movement: "small_gesture", energy: "low" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "pose_clutching_phone",
    type: "pose",
    nameZh: "攥紧手机",
    nameEn: "clutching phone",
    promptZh: "角色用力攥紧手机，手指关节紧绷，手机成为画面情绪焦点。",
    promptEn: "character tightly clutching a phone, tense knuckles, the phone as emotional focal point",
    tags: ["pose", "hand", "phone", "tension"],
    dimensions: { movement: "hand_focus", prop: "phone" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "makeup_clean_daily",
    type: "makeup",
    nameZh: "清透日常妆",
    nameEn: "clean everyday makeup",
    promptZh: "清透自然的日常妆容，皮肤质感干净，淡眉淡唇，适合生活化角色。",
    promptEn: "clean natural everyday makeup, clear skin texture, soft brows and lips, suitable for slice-of-life characters",
    tags: ["makeup", "natural", "daily"],
    dimensions: { style: "natural", intensity: "low" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "makeup_cool_silver_eyeshadow",
    type: "makeup",
    nameZh: "冷感银灰眼影",
    nameEn: "cool silver gray eyeshadow",
    promptZh: "冷感银灰色眼影，干净锐利的眼部轮廓，带一点未来感和距离感。",
    promptEn: "cool silver gray eyeshadow, clean sharp eye contour, slightly futuristic and distant aura",
    tags: ["makeup", "silver", "cool"],
    dimensions: { color: "silver_gray", mood: "cool" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "makeup_stage_glitter",
    type: "makeup",
    nameZh: "舞台亮片妆",
    nameEn: "stage glitter makeup",
    promptZh: "舞台感亮片妆，眼角和颧骨有细闪，高对比灯光下有表演张力。",
    promptEn: "stage glitter makeup, fine sparkles around eyes and cheekbones, dramatic under high-contrast light",
    tags: ["makeup", "stage", "glitter"],
    dimensions: { style: "stage", intensity: "high" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "outfit_translucent_raincoat",
    type: "outfit",
    nameZh: "透明雨衣",
    nameEn: "translucent raincoat",
    promptZh: "透明或半透明雨衣，雨滴附着在材质表面，内层服装若隐若现。",
    promptEn: "transparent or translucent raincoat, raindrops on the material surface, inner clothing subtly visible",
    tags: ["outfit", "raincoat", "rain"],
    dimensions: { weather: "rain", material: "translucent_plastic" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "outfit_blue_white_school_uniform",
    type: "outfit",
    nameZh: "蓝白校服",
    nameEn: "blue and white school uniform",
    promptZh: "蓝白配色校服，干净简洁，适合校园青春、回忆或成长题材。",
    promptEn: "blue and white school uniform, clean and simple, suited for youth, memory or coming-of-age scenes",
    tags: ["outfit", "school_uniform", "youth"],
    dimensions: { setting: "school", color: "blue_white" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "outfit_dark_gray_suit",
    type: "outfit",
    nameZh: "深灰西装",
    nameEn: "dark gray suit",
    promptZh: "合身深灰西装，线条利落，适合商务、权力关系或冷静反派角色。",
    promptEn: "well-fitted dark gray suit, clean lines, suited for business, power dynamics or composed antagonist characters",
    tags: ["outfit", "suit", "business"],
    dimensions: { setting: "business", color: "dark_gray" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "prop_glowing_old_phone",
    type: "prop",
    nameZh: "发光旧手机",
    nameEn: "glowing old phone",
    promptZh: "一部旧手机屏幕微微发光，机身有磨损，像藏着关键讯息或未来记忆。",
    promptEn: "an old phone with a softly glowing screen and worn body, suggesting a key message or future memory",
    tags: ["prop", "phone", "mystery"],
    dimensions: { story_role: "clue", era: "near_past" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "prop_old_notebook",
    type: "prop",
    nameZh: "旧笔记本",
    nameEn: "old notebook",
    promptZh: "旧笔记本，边角磨损，夹着便签和票据，适合作为调查线索。",
    promptEn: "old notebook with worn corners, sticky notes and receipts tucked inside, useful as an investigation clue",
    tags: ["prop", "notebook", "clue"],
    dimensions: { story_role: "evidence", texture: "paper" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "prop_silver_cufflink",
    type: "prop",
    nameZh: "银色袖扣",
    nameEn: "silver cufflink",
    promptZh: "精致银色袖扣，反光冷淡，可作为身份、阶层或隐藏线索。",
    promptEn: "polished silver cufflink with cool reflection, usable as identity, class or hidden clue detail",
    tags: ["prop", "cufflink", "clue"],
    dimensions: { story_role: "identity_clue", material: "metal" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "lighting_neon_reflection",
    type: "lighting",
    nameZh: "霓虹反光",
    nameEn: "neon reflection",
    promptZh: "彩色霓虹光在潮湿表面形成反射，面部边缘有青紫色轮廓光。",
    promptEn: "colorful neon light reflected on wet surfaces, cyan and magenta rim light along the face",
    tags: ["lighting", "neon", "reflection"],
    dimensions: { color: "cyan_magenta", surface: "wet" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "lighting_warm_street_lamp",
    type: "lighting",
    nameZh: "路灯暖光",
    nameEn: "warm street lamp",
    promptZh: "暖黄色路灯从上方洒下，人物边缘柔和，背景略暗，形成安静夜景。",
    promptEn: "warm yellow street lamp from above, soft character edges, darker background, quiet night atmosphere",
    tags: ["lighting", "warm", "street_lamp"],
    dimensions: { color: "warm_yellow", direction: "top_down" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "lighting_morning_fog_diffusion",
    type: "lighting",
    nameZh: "晨雾漫射光",
    nameEn: "morning fog diffusion",
    promptZh: "晨雾中的漫射光，阴影柔和，画面带有朦胧、回忆和新开始的感觉。",
    promptEn: "diffused light in morning fog, soft shadows, hazy mood of memory and new beginnings",
    tags: ["lighting", "fog", "morning"],
    dimensions: { time: "morning", atmosphere: "fog" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "camera_over_shoulder_closeup",
    type: "camera",
    nameZh: "过肩近景",
    nameEn: "over-the-shoulder close-up",
    promptZh: "过肩近景，前景肩部虚化，聚焦对面角色的表情和反应。",
    promptEn: "over-the-shoulder close-up, blurred foreground shoulder, focus on the opposite character's expression and reaction",
    tags: ["camera", "close_up", "over_shoulder"],
    dimensions: { shot_size: "close_up", perspective: "over_shoulder" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "camera_low_angle",
    type: "camera",
    nameZh: "低机位仰拍",
    nameEn: "low angle shot",
    promptZh: "低机位仰拍，让角色显得有压迫感、决心或力量，背景向上延伸。",
    promptEn: "low angle shot, making the character feel imposing, determined or powerful, background extending upward",
    tags: ["camera", "low_angle", "power"],
    dimensions: { angle: "low", effect: "power" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "camera_hand_detail_closeup",
    type: "camera",
    nameZh: "手部特写",
    nameEn: "hand detail close-up",
    promptZh: "手部特写，强调手指、道具和细小动作，让线索或情绪集中在局部。",
    promptEn: "hand detail close-up, emphasizing fingers, props and small actions, concentrating clue or emotion in a detail",
    tags: ["camera", "close_up", "hand"],
    dimensions: { shot_size: "detail", focus: "hand" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "composition_rule_of_thirds",
    type: "composition",
    nameZh: "三分法构图",
    nameEn: "rule of thirds",
    promptZh: "三分法构图，主体放在画面三分线交点，留出环境和叙事空间。",
    promptEn: "rule of thirds composition, subject placed near an intersection, leaving room for environment and story context",
    tags: ["composition", "rule_of_thirds"],
    dimensions: { layout: "thirds", balance: "asymmetric" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "composition_center_symmetry",
    type: "composition",
    nameZh: "中心对称",
    nameEn: "center symmetry",
    promptZh: "中心对称构图，主体位于画面中心，两侧环境形成稳定或压迫的秩序感。",
    promptEn: "centered symmetrical composition, subject in the middle, both sides creating stable or oppressive order",
    tags: ["composition", "symmetry", "center"],
    dimensions: { layout: "centered", balance: "symmetrical" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "composition_foreground_frame",
    type: "composition",
    nameZh: "前景遮挡框景",
    nameEn: "foreground frame",
    promptZh: "用门框、窗框或物体前景形成框景，增强窥视感、距离感和叙事层次。",
    promptEn: "door frame, window frame or foreground object used as a frame, adding voyeurism, distance and narrative depth",
    tags: ["composition", "foreground", "frame"],
    dimensions: { layout: "framed", depth: "layered" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "mood_quiet_tension",
    type: "mood",
    nameZh: "安静紧张",
    nameEn: "quiet tension",
    promptZh: "安静但紧张的氛围，人物动作很轻，环境细节暗示危险正在靠近。",
    promptEn: "quiet but tense mood, subtle character movement, environmental details suggesting danger approaching",
    tags: ["mood", "tension", "quiet"],
    dimensions: { emotion: "tension", intensity: "medium" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "mood_soft_memory",
    type: "mood",
    nameZh: "柔和回忆感",
    nameEn: "soft memory mood",
    promptZh: "柔和回忆感，低对比、浅色光线、轻微朦胧，像正在回想过去。",
    promptEn: "soft memory mood, low contrast, pale light, slight haze, as if recalling the past",
    tags: ["mood", "memory", "soft"],
    dimensions: { emotion: "nostalgia", intensity: "low" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "mood_urgent_escape",
    type: "mood",
    nameZh: "急迫逃离",
    nameEn: "urgent escape",
    promptZh: "急迫逃离的氛围，运动模糊、呼吸紧张、背景快速掠过，强调危险和速度。",
    promptEn: "urgent escape mood, motion blur, tense breathing, background rushing by, emphasizing danger and speed",
    tags: ["mood", "escape", "urgent"],
    dimensions: { emotion: "fear", intensity: "high" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "style_cinematic_realism",
    type: "style",
    nameZh: "电影感写实",
    nameEn: "cinematic realism",
    promptZh: "电影感写实风格，真实材质、自然光影、克制色彩和清晰叙事焦点。",
    promptEn: "cinematic realism style, realistic materials, natural light and shadow, restrained colors, clear narrative focal point",
    tags: ["style", "cinematic", "realism"],
    dimensions: { rendering: "realistic", medium: "cinematic" },
    applicableContentTypes: ["image", "video", "short_drama"]
  },
  {
    itemKey: "style_clean_manga_linework",
    type: "style",
    nameZh: "清爽漫画线稿",
    nameEn: "clean manga linework",
    promptZh: "清爽漫画线稿风格，干净轮廓线、明确表情、轻量阴影和易读画面层次。",
    promptEn: "clean manga linework style, crisp outlines, clear expressions, light shadows, readable visual hierarchy",
    tags: ["style", "manga", "linework"],
    dimensions: { rendering: "illustration", medium: "manga" },
    applicableContentTypes: ["image"]
  },
  {
    itemKey: "style_cyberpunk_illustration",
    type: "style",
    nameZh: "赛博朋克插画",
    nameEn: "cyberpunk illustration",
    promptZh: "赛博朋克插画风格，高密度城市细节、霓虹色彩、科技装置和潮湿夜景质感。",
    promptEn: "cyberpunk illustration style, dense urban detail, neon colors, tech devices, wet night city texture",
    tags: ["style", "cyberpunk", "illustration"],
    dimensions: { rendering: "illustration", genre: "cyberpunk" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "negative_no_watermark",
    type: "negative_constraint",
    nameZh: "无水印",
    nameEn: "no watermark",
    promptZh: "避免水印、logo、平台标识、签名和版权字样。",
    promptEn: "no watermark, no logo, no platform mark, no signature, no copyright text",
    tags: ["negative", "watermark", "logo"],
    dimensions: { target: "artifact", severity: "high" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "negative_no_garbled_text",
    type: "negative_constraint",
    nameZh: "无乱码文字",
    nameEn: "no garbled text",
    promptZh: "避免乱码文字、错误字幕、无意义字符和不可读招牌文字。",
    promptEn: "no garbled text, no wrong subtitles, no meaningless characters, no unreadable sign text",
    tags: ["negative", "text", "artifact"],
    dimensions: { target: "text_artifact", severity: "high" },
    applicableContentTypes: ["image", "video"]
  },
  {
    itemKey: "negative_no_face_collapse",
    type: "negative_constraint",
    nameZh: "避免脸部崩坏",
    nameEn: "avoid face collapse",
    promptZh: "避免脸部变形、五官错位、眼睛不对称、表情扭曲和多余面孔。",
    promptEn: "avoid distorted faces, misplaced facial features, asymmetrical eyes, twisted expressions, extra faces",
    tags: ["negative", "face", "quality"],
    dimensions: { target: "face_quality", severity: "high" },
    applicableContentTypes: ["image", "video"]
  }
];

export async function seedBuiltInContentAssets(input: { includeDisabled?: boolean } = {}): Promise<{
  packs: ContentPackDto[];
  items: ContentItemDto[];
  typeCounts: Record<string, number>;
}> {
  await query(
    `
      insert into content_packs (
        pack_key,
        name,
        description,
        source_type,
        source_url,
        license,
        language,
        enabled,
        review_status,
        metadata
      )
      values ($1, $2, $3, $4, null, $5, $6, true, 'reviewed', $7::jsonb)
      on conflict (pack_key) do nothing
    `,
    [
      BUILT_IN_CONTENT_PACK.packKey,
      BUILT_IN_CONTENT_PACK.name,
      BUILT_IN_CONTENT_PACK.description,
      BUILT_IN_CONTENT_PACK.sourceType,
      BUILT_IN_CONTENT_PACK.license,
      BUILT_IN_CONTENT_PACK.language,
      JSON.stringify(BUILT_IN_CONTENT_PACK.metadata)
    ]
  );

  const pack = await getContentPack(BUILT_IN_CONTENT_PACK.packKey);
  for (const item of BUILT_IN_CONTENT_ITEMS) {
    await query(
      `
        insert into content_items (
          pack_id,
          item_key,
          type,
          name_zh,
          name_en,
          prompt_zh,
          prompt_en,
          tags,
          dimensions,
          applicable_content_types,
          risk_level,
          enabled,
          source_ref,
          metadata
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, 'safe', true, $11, $12::jsonb)
        on conflict (pack_id, item_key) do nothing
      `,
      [
        pack.id,
        item.itemKey,
        item.type,
        item.nameZh,
        item.nameEn,
        item.promptZh,
        item.promptEn,
        JSON.stringify(item.tags),
        JSON.stringify(item.dimensions),
        JSON.stringify(item.applicableContentTypes),
        BUILT_IN_CONTENT_PACK.packKey,
        JSON.stringify({
          seed: "rdgcs_content_basics_v1",
          packKey: BUILT_IN_CONTENT_PACK.packKey,
          curatedBy: "rdgcs",
          version: 1
        })
      ]
    );
  }

  const [packs, items] = await Promise.all([
    listContentPacks({
      includeDisabled: input.includeDisabled,
      sourceType: "built_in",
      reviewStatus: "reviewed"
    }),
    listContentItems({
      includeDisabled: input.includeDisabled,
      packId: pack.id,
      limit: 500
    })
  ]);
  const typeCounts = items.reduce<Record<string, number>>((counts, item) => {
    counts[item.type] = (counts[item.type] ?? 0) + 1;
    return counts;
  }, {});

  return { packs, items, typeCounts };
}

export interface ModelProviderDto {
  id: string;
  providerKey: string;
  displayName: string;
  baseUrl: string | null;
  capabilities: Record<string, unknown>;
  enabled: boolean;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

interface ModelProviderRow extends pg.QueryResultRow {
  id: string;
  provider_key: string;
  display_name: string;
  base_url: string | null;
  capabilities: Record<string, unknown>;
  enabled: boolean;
  metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

export interface ModelConfigDto {
  id: string;
  providerKey: string;
  modelKey: string;
  displayName: string;
  modality: string;
  capabilities: Record<string, unknown>;
  defaultParameters: Record<string, unknown>;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ModelConfigRow extends pg.QueryResultRow {
  id: string;
  provider_key: string;
  model_key: string;
  display_name: string;
  modality: string;
  capabilities: Record<string, unknown>;
  default_parameters: Record<string, unknown>;
  enabled: boolean;
  created_at: Date;
  updated_at: Date;
}

export async function upsertModelProvider(input: {
  providerKey: string;
  displayName: string;
  baseUrl?: string;
  capabilities?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  enabled?: boolean;
}): Promise<ModelProviderDto> {
  const row = await queryOne<ModelProviderRow>(
    `
      insert into model_providers (
        provider_key,
        display_name,
        base_url,
        capabilities,
        metadata,
        enabled
      )
      values ($1, $2, $3, $4::jsonb, $5::jsonb, $6)
      on conflict (provider_key)
      do update set
        display_name = excluded.display_name,
        base_url = excluded.base_url,
        capabilities = excluded.capabilities,
        metadata = excluded.metadata,
        enabled = excluded.enabled,
        updated_at = now()
      returning *
    `,
    [
      input.providerKey,
      input.displayName,
      input.baseUrl ?? null,
      JSON.stringify(input.capabilities ?? {}),
      JSON.stringify(input.metadata ?? {}),
      input.enabled ?? true
    ]
  );

  if (!row) throw new Error("model_provider_upsert_failed");
  return mapModelProvider(row);
}

export async function upsertModelConfig(input: {
  providerKey: string;
  modelKey: string;
  displayName: string;
  modality: string;
  capabilities?: Record<string, unknown>;
  defaultParameters?: Record<string, unknown>;
  enabled?: boolean;
}): Promise<ModelConfigDto> {
  const row = await queryOne<ModelConfigRow>(
    `
      insert into model_configs (
        provider_id,
        model_key,
        display_name,
        modality,
        capabilities,
        default_parameters,
        enabled
      )
      select id, $2, $3, $4, $5::jsonb, $6::jsonb, $7
      from model_providers
      where provider_key = $1
      on conflict (provider_id, model_key)
      do update set
        display_name = excluded.display_name,
        modality = excluded.modality,
        capabilities = excluded.capabilities,
        default_parameters = excluded.default_parameters,
        enabled = excluded.enabled,
        updated_at = now()
      returning
        model_configs.*,
        (select provider_key from model_providers where id = model_configs.provider_id) as provider_key
    `,
    [
      input.providerKey,
      input.modelKey,
      input.displayName,
      input.modality,
      JSON.stringify(input.capabilities ?? {}),
      JSON.stringify(input.defaultParameters ?? {}),
      input.enabled ?? true
    ]
  );

  if (!row) throw new Error("model_config_upsert_failed");
  return mapModelConfig(row);
}

export async function listModelProviders(): Promise<ModelProviderDto[]> {
  const rows = await query<ModelProviderRow>(`
    select *
    from model_providers
    order by provider_key asc
  `);
  return rows.map(mapModelProvider);
}

export async function listModelConfigs(): Promise<ModelConfigDto[]> {
  const rows = await query<ModelConfigRow>(`
    select
      model_configs.*,
      model_providers.provider_key
    from model_configs
    join model_providers on model_providers.id = model_configs.provider_id
    order by model_providers.provider_key asc, model_configs.model_key asc
  `);
  return rows.map(mapModelConfig);
}

export async function syncModelCatalog(input: {
  providers: Array<{
    providerKey: string;
    displayName: string;
    baseUrl?: string;
    capabilities?: Record<string, unknown>;
    metadata?: Record<string, unknown>;
    enabled?: boolean;
  }>;
  models: Array<{
    providerKey: string;
    modelKey: string;
    displayName: string;
    modality: string;
    capabilities?: Record<string, unknown>;
    defaultParameters?: Record<string, unknown>;
    enabled?: boolean;
  }>;
}) {
  for (const provider of input.providers) {
    await upsertModelProvider(provider);
  }

  for (const model of input.models) {
    await upsertModelConfig(model);
  }

  return {
    providers: await listModelProviders(),
    models: await listModelConfigs()
  };
}

export interface GenerationBatchDto {
  id: string;
  projectId: string;
  name: string | null;
  modality: string;
  status: string;
  priority: number;
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  costEstimate: number | null;
  requestPayload: Record<string, unknown>;
  metadata: Record<string, unknown>;
  estimatedReadyAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface GenerationBatchRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  name: string | null;
  modality: string;
  status: string;
  priority: number;
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  cancelled_jobs: number;
  cost_estimate: string | null;
  request_payload: Record<string, unknown>;
  metadata: Record<string, unknown>;
  estimated_ready_at: Date | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export async function createGenerationBatch(input: {
  projectId: string;
  name?: string;
  modality: string;
  priority?: number;
  requestPayload?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  estimatedReadyAt?: string;
  costEstimate?: number;
}): Promise<GenerationBatchDto> {
  await getProject(input.projectId);

  const row = await queryOne<GenerationBatchRow>(
    `
      insert into generation_batches (
        project_id,
        name,
        modality,
        priority,
        cost_estimate,
        request_payload,
        metadata,
        estimated_ready_at
      )
      values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)
      returning *
    `,
    [
      input.projectId,
      input.name ?? null,
      input.modality,
      input.priority ?? 0,
      input.costEstimate ?? null,
      JSON.stringify(input.requestPayload ?? {}),
      JSON.stringify(input.metadata ?? {}),
      input.estimatedReadyAt ?? null
    ]
  );

  if (!row) throw new Error("generation_batch_insert_failed");
  const batch = mapGenerationBatch(row);
  const run = await createWorkflowRun({
    projectId: batch.projectId,
    runType: "generation_batch",
    title: batch.name ?? `${batch.modality} batch`,
    status: batch.status as WorkflowStatus,
    actorType: "user",
    generationBatchId: batch.id,
    metadata: {
      modality: batch.modality,
      priority: batch.priority,
      costEstimate: batch.costEstimate
    }
  });
  await createWorkflowStep({
    runId: run.id,
    projectId: batch.projectId,
    stepKey: "generation_batch.created",
    stepType: "queue",
    status: "completed",
    actorType: "user",
    generationBatchId: batch.id,
    outputSummary: `${batch.modality} batch queued`,
    metadata: {
      estimatedReadyAt: batch.estimatedReadyAt,
      metadata: batch.metadata
    }
  });
  await recordCreativeGraphEdges(
    sourcePromptIdsForGenerationBatch(batch).map((promptArtifactId) => ({
      projectId: batch.projectId,
      sourceType: "prompt_artifact",
      sourceId: promptArtifactId,
      targetType: "generation_batch",
      targetId: batch.id,
      relationType: "generated_by",
      metadata: {
        modality: batch.modality,
        name: batch.name
      }
    }))
  );
  return batch;
}

export async function listGenerationBatches(projectId: string): Promise<GenerationBatchDto[]> {
  await getProject(projectId);
  const rows = await query<GenerationBatchRow>(
    `
      select *
      from generation_batches
      where project_id = $1
      order by created_at desc
      limit 100
    `,
    [projectId]
  );
  return rows.map(mapGenerationBatch);
}

export async function getGenerationBatch(batchId: string): Promise<GenerationBatchDto> {
  const row = await queryOne<GenerationBatchRow>("select * from generation_batches where id = $1", [
    batchId
  ]);
  if (!row) throw new NotFoundError("Generation batch not found.");
  return mapGenerationBatch(row);
}

export async function refreshGenerationBatchStats(batchId: string): Promise<GenerationBatchDto> {
  const row = await queryOne<GenerationBatchRow>(
    `
      with stats as (
        select
          count(*)::integer as total_jobs,
          count(*) filter (where status = 'completed')::integer as completed_jobs,
          count(*) filter (where status = 'failed')::integer as failed_jobs,
          count(*) filter (where status = 'cancelled')::integer as cancelled_jobs,
          count(*) filter (where status = 'running')::integer as running_jobs,
          count(*) filter (where status = 'pending')::integer as pending_jobs,
          min(started_at) filter (where started_at is not null) as first_started_at,
          max(completed_at) filter (where completed_at is not null) as last_completed_at
        from generation_jobs
        where batch_id = $1
      )
      update generation_batches
      set
        total_jobs = stats.total_jobs,
        completed_jobs = stats.completed_jobs,
        failed_jobs = stats.failed_jobs,
        cancelled_jobs = stats.cancelled_jobs,
        status = case
          when stats.total_jobs = 0 then generation_batches.status
          when stats.pending_jobs = 0 and stats.running_jobs = 0 and stats.cancelled_jobs = stats.total_jobs then 'cancelled'
          when stats.pending_jobs = 0 and stats.running_jobs = 0 and stats.failed_jobs > 0 then 'failed'
          when stats.pending_jobs = 0 and stats.running_jobs = 0 then 'completed'
          when stats.running_jobs > 0 then 'running'
          else 'pending'
        end,
        started_at = coalesce(generation_batches.started_at, stats.first_started_at),
        completed_at = case
          when stats.total_jobs > 0 and stats.pending_jobs = 0 and stats.running_jobs = 0 then stats.last_completed_at
          else null
        end,
        updated_at = now()
      from stats
      where generation_batches.id = $1
      returning generation_batches.*
    `,
    [batchId]
  );

  if (!row) throw new NotFoundError("Generation batch not found.");
  return mapGenerationBatch(row);
}

export async function cancelGenerationBatch(batchId: string): Promise<GenerationBatchDto> {
  const existingBatch = await getGenerationBatch(batchId);
  const updatedJobs = await query<GenerationJobRow>(
    `
      update generation_jobs
      set
        status = 'cancelled',
        progress = 0,
        locked_by = null,
        locked_until = null,
        completed_at = now(),
        updated_at = now()
      where batch_id = $1
        and status in ('pending', 'running')
      returning *
    `,
    [batchId]
  );
  const batch = await refreshGenerationBatchStats(batchId);
  const run = await createWorkflowRun({
    projectId: batch.projectId,
    runType: "generation_batch.cancel",
    title: existingBatch.name ?? `${existingBatch.modality} batch`,
    status: "cancelled",
    actorType: "user",
    generationBatchId: batch.id,
    metadata: {
      affectedJobs: updatedJobs.length
    },
    completedAt: batch.updatedAt
  });
  await createWorkflowStep({
    runId: run.id,
    projectId: batch.projectId,
    stepKey: "generation_batch.cancelled",
    stepType: "queue_control",
    status: "cancelled",
    actorType: "user",
    generationBatchId: batch.id,
    outputSummary: `Cancelled ${updatedJobs.length} pending/running job(s)`,
    completedAt: batch.updatedAt
  });
  await Promise.all(updatedJobs.map((job) => auditGenerationJobEvent(mapGenerationJob(job), {
    stepKey: "generation_job.cancelled_by_batch",
    status: "cancelled",
    actorType: "user",
    outputSummary: "Cancelled by batch control"
  })));
  return batch;
}

export async function pauseGenerationBatch(batchId: string): Promise<GenerationBatchDto> {
  const existingBatch = await getGenerationBatch(batchId);
  const pausedAt = new Date().toISOString();
  const updatedJobs = await query<GenerationJobRow>(
    `
      update generation_jobs
      set
        scheduled_at = '9999-12-31T00:00:00Z',
        updated_at = now()
      where batch_id = $1
        and status = 'pending'
      returning *
    `,
    [batchId]
  );
  await query(
    `
      update generation_batches
      set
        metadata = metadata || $2::jsonb,
        updated_at = now()
      where id = $1
    `,
    [
      batchId,
      JSON.stringify({
        queueControl: {
          paused: true,
          pausedAt,
          scope: "pending_jobs_only"
        }
      })
    ]
  );
  const batch = await refreshGenerationBatchStats(batchId);
  const run = await createWorkflowRun({
    projectId: batch.projectId,
    runType: "generation_batch.pause",
    title: existingBatch.name ?? `${existingBatch.modality} batch`,
    status: "completed",
    actorType: "user",
    generationBatchId: batch.id,
    metadata: {
      pausedAt,
      affectedJobs: updatedJobs.length
    },
    completedAt: batch.updatedAt
  });
  await createWorkflowStep({
    runId: run.id,
    projectId: batch.projectId,
    stepKey: "generation_batch.paused",
    stepType: "queue_control",
    status: "completed",
    actorType: "user",
    generationBatchId: batch.id,
    outputSummary: `Paused ${updatedJobs.length} pending job(s)`,
    metadata: { pausedAt },
    completedAt: batch.updatedAt
  });
  await Promise.all(updatedJobs.map((job) => auditGenerationJobEvent(mapGenerationJob(job), {
    stepKey: "generation_job.paused_by_batch",
    status: "completed",
    actorType: "user",
    outputSummary: "Scheduled far future by batch pause",
    metadata: { pausedAt }
  })));
  return batch;
}

export async function resumeGenerationBatch(batchId: string): Promise<GenerationBatchDto> {
  const existingBatch = await getGenerationBatch(batchId);
  const resumedAt = new Date().toISOString();
  const updatedJobs = await query<GenerationJobRow>(
    `
      update generation_jobs
      set
        scheduled_at = now(),
        updated_at = now()
      where batch_id = $1
        and status = 'pending'
        and scheduled_at > now() + interval '365 days'
      returning *
    `,
    [batchId]
  );
  await query(
    `
      update generation_batches
      set
        metadata = metadata || $2::jsonb,
        updated_at = now()
      where id = $1
    `,
    [
      batchId,
      JSON.stringify({
        queueControl: {
          paused: false,
          resumedAt,
          scope: "pending_jobs_only"
        }
      })
    ]
  );
  const batch = await refreshGenerationBatchStats(batchId);
  const run = await createWorkflowRun({
    projectId: batch.projectId,
    runType: "generation_batch.resume",
    title: existingBatch.name ?? `${existingBatch.modality} batch`,
    status: "completed",
    actorType: "user",
    generationBatchId: batch.id,
    metadata: {
      resumedAt,
      affectedJobs: updatedJobs.length
    },
    completedAt: batch.updatedAt
  });
  await createWorkflowStep({
    runId: run.id,
    projectId: batch.projectId,
    stepKey: "generation_batch.resumed",
    stepType: "queue_control",
    status: "completed",
    actorType: "user",
    generationBatchId: batch.id,
    outputSummary: `Resumed ${updatedJobs.length} pending job(s)`,
    metadata: { resumedAt },
    completedAt: batch.updatedAt
  });
  await Promise.all(updatedJobs.map((job) => auditGenerationJobEvent(mapGenerationJob(job), {
    stepKey: "generation_job.resumed_by_batch",
    status: "pending",
    actorType: "user",
    outputSummary: "Rescheduled by batch resume",
    metadata: { resumedAt }
  })));
  return batch;
}

export interface GenerationJobDto {
  id: string;
  projectId: string;
  batchId: string | null;
  promptArtifactId: string | null;
  tagSetId: string | null;
  providerKey: string;
  modelKey: string;
  modality: string;
  status: string;
  priority: number;
  requestPayload: Record<string, unknown>;
  responsePayload: Record<string, unknown>;
  externalJobId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  costEstimate: number | null;
  latencyMs: number | null;
  progress: number;
  resultAssetCount: number;
  attemptCount: number;
  maxAttempts: number;
  scheduledAt: string;
  estimatedReadyAt: string | null;
  lockedBy: string | null;
  lockedUntil: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QueueFailureGroupDto {
  errorCode: string;
  count: number;
  latestAt: string | null;
}

export interface QueueSummaryDto {
  projectId: string;
  totalJobs: number;
  activeJobs: number;
  pendingJobs: number;
  runningJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  retryableJobs: number;
  failureRate: number;
  averageLatencyMs: number | null;
  imageAverageLatencyMs: number | null;
  imageP95LatencyMs: number | null;
  imageLatencySampleCount: number;
  recommendedImagePollIntervalMs: number;
  recommendedImageSpacingMs: number;
  averageAttempts: number;
  costEstimate: number;
  nextScheduledAt: string | null;
  lastActivityAt: string | null;
  totalBatches: number;
  activeBatches: number;
  failedBatches: number;
  cancelledBatches: number;
  recentFailures: GenerationJobDto[];
  failureGroups: QueueFailureGroupDto[];
}

export interface ObservabilityProviderStatDto {
  providerKey: string;
  modelKey: string;
  modality: string;
  totalJobs: number;
  activeJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  failureRate: number;
  averageLatencyMs: number | null;
  p95LatencyMs: number | null;
  costEstimate: number;
  latestErrorCode: string | null;
  latestErrorMessage: string | null;
  lastActivityAt: string | null;
}

export interface ObservabilityErrorGroupDto {
  errorCode: string;
  providerKey: string;
  modelKey: string;
  count: number;
  latestAt: string | null;
  latestMessage: string | null;
}

export interface ObservabilityWorkerLockDto {
  workerId: string;
  runningJobs: number;
  lockedUntil: string | null;
  lastActivityAt: string | null;
}

export interface ObservabilityCostByModalityDto {
  modality: string;
  jobs: number;
  costEstimate: number;
}

export interface ObservabilitySummaryDto {
  generatedAt: string;
  totalJobs: number;
  activeJobs: number;
  pendingJobs: number;
  runningJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  retryableJobs: number;
  failureRate: number;
  averageLatencyMs: number | null;
  p95LatencyMs: number | null;
  averageAttempts: number;
  costEstimate: number;
  lastActivityAt: string | null;
  providerStats: ObservabilityProviderStatDto[];
  errorGroups: ObservabilityErrorGroupDto[];
  workerLocks: ObservabilityWorkerLockDto[];
  costByModality: ObservabilityCostByModalityDto[];
  recentProviderErrors: GenerationJobDto[];
}

interface GenerationJobRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  batch_id: string | null;
  prompt_artifact_id: string | null;
  tag_set_id: string | null;
  provider_key: string;
  model_key: string;
  modality: string;
  status: string;
  priority: number;
  request_payload: Record<string, unknown>;
  response_payload: Record<string, unknown>;
  external_job_id: string | null;
  error_code: string | null;
  error_message: string | null;
  cost_estimate: string | null;
  latency_ms: number | null;
  progress: string | null;
  result_asset_count: number;
  attempt_count: number;
  max_attempts: number;
  scheduled_at: Date;
  estimated_ready_at: Date | null;
  locked_by: string | null;
  locked_until: Date | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export async function createGenerationJob(input: {
  projectId: string;
  batchId?: string;
  promptArtifactId?: string;
  tagSetId?: string;
  providerKey: string;
  modelKey: string;
  modality: string;
  priority?: number;
  requestPayload?: Record<string, unknown>;
  scheduledAt?: string;
  estimatedReadyAt?: string;
  maxAttempts?: number;
  costEstimate?: number;
}): Promise<GenerationJobDto> {
  await getProject(input.projectId);

  const row = await queryOne<GenerationJobRow>(
    `
      insert into generation_jobs (
        project_id,
        batch_id,
        prompt_artifact_id,
        tag_set_id,
        provider_key,
        model_key,
        modality,
        status,
        priority,
        request_payload,
        cost_estimate,
        scheduled_at,
        estimated_ready_at,
        max_attempts
      )
      values ($1, $2, $3, $4, $5, $6, $7, 'pending', $8, $9::jsonb, $10, $11, $12, $13)
      returning *
    `,
    [
      input.projectId,
      input.batchId ?? null,
      input.promptArtifactId ?? null,
      input.tagSetId ?? null,
      input.providerKey,
      input.modelKey,
      input.modality,
      input.priority ?? 0,
      JSON.stringify(input.requestPayload ?? {}),
      input.costEstimate ?? null,
      input.scheduledAt ?? new Date().toISOString(),
      input.estimatedReadyAt ?? estimateReadyAt(input.modality, input.scheduledAt),
      input.maxAttempts ?? 2
    ]
  );

  if (!row) throw new Error("generation_job_insert_failed");
  const job = mapGenerationJob(row);
  await auditGenerationJobEvent(job, {
    stepKey: "generation_job.queued",
    status: "pending",
    actorType: "user",
    outputSummary: `${job.modality} job queued`,
    metadata: {
      priority: job.priority,
      scheduledAt: job.scheduledAt,
      maxAttempts: job.maxAttempts
    }
  });
  await recordCreativeGraphEdges([
    ...(job.promptArtifactId
      ? [
          {
            projectId: job.projectId,
            sourceType: "prompt_artifact",
            sourceId: job.promptArtifactId,
            targetType: "generation_job",
            targetId: job.id,
            relationType: "generated_by",
            metadata: {
              modality: job.modality,
              providerKey: job.providerKey,
              modelKey: job.modelKey
            }
          }
        ]
      : []),
    ...(job.batchId
      ? [
          {
            projectId: job.projectId,
            sourceType: "generation_batch",
            sourceId: job.batchId,
            targetType: "generation_job",
            targetId: job.id,
            relationType: "belongs_to_batch",
            metadata: {
              modality: job.modality
            }
          }
        ]
      : [])
  ]);
  return job;
}

export async function getGenerationJob(jobId: string): Promise<GenerationJobDto> {
  const row = await queryOne<GenerationJobRow>("select * from generation_jobs where id = $1", [jobId]);
  if (!row) throw new NotFoundError("Generation job not found.");
  return mapGenerationJob(row);
}

export async function listGenerationJobs(projectId: string): Promise<GenerationJobDto[]> {
  await getProject(projectId);
  const rows = await query<GenerationJobRow>(
    `
      select *
      from generation_jobs
      where project_id = $1
      order by created_at desc
      limit 200
    `,
    [projectId]
  );
  return rows.map(mapGenerationJob);
}

export async function listProductionGenerationJobs(input: {
  projectId?: string;
  status?: string;
  modality?: string;
  limit?: number;
} = {}): Promise<GenerationJobDto[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (input.projectId) {
    values.push(input.projectId);
    conditions.push(`project_id = $${values.length}`);
  }
  if (input.status) {
    values.push(input.status);
    conditions.push(`status = $${values.length}`);
  }
  if (input.modality) {
    values.push(input.modality);
    conditions.push(`modality = $${values.length}`);
  }

  const limit = Math.min(Math.max(input.limit ?? 200, 1), 500);
  values.push(limit);

  const rows = await query<GenerationJobRow>(
    `
      select *
      from generation_jobs
      ${conditions.length > 0 ? `where ${conditions.join(" and ")}` : ""}
      order by created_at desc
      limit $${values.length}
    `,
    values
  );
  return rows.map(mapGenerationJob);
}

export async function listGenerationJobAssets(jobId: string): Promise<AssetDto[]> {
  await getGenerationJob(jobId);
  const rows = await query<AssetRow>(
    `
      select *
      from assets
      where generation_job_id = $1
        and status <> 'deleted'
      order by created_at asc
    `,
    [jobId]
  );
  return rows.map(mapAsset);
}

export async function claimGenerationJobs(input: {
  workerId: string;
  limit: number;
  lockSeconds: number;
  modalities?: string[];
}): Promise<GenerationJobDto[]> {
  const modalities = input.modalities && input.modalities.length > 0 ? input.modalities : ["image"];
  const rows = await query<GenerationJobRow>(
    `
      with picked as (
        select id
        from generation_jobs
        where
          modality = any($4::text[])
          and (
            (status = 'pending' and scheduled_at <= now())
            or (
              status = 'running'
              and locked_until is not null
              and locked_until < now()
              and attempt_count < max_attempts
            )
          )
        order by priority desc, scheduled_at asc, created_at asc
        limit $1
        for update skip locked
      )
      update generation_jobs
      set
        status = 'running',
        progress = greatest(progress, 5),
        attempt_count = attempt_count + 1,
        locked_by = $2,
        locked_until = now() + ($3::text || ' seconds')::interval,
        started_at = coalesce(started_at, now()),
        completed_at = null,
        updated_at = now()
      where id in (select id from picked)
      returning *
    `,
    [input.limit, input.workerId, input.lockSeconds, modalities]
  );
  const jobs = rows.map(mapGenerationJob);
  await Promise.all(jobs.map((job) => auditGenerationJobEvent(job, {
    stepKey: "generation_job.claimed",
    status: "running",
    actorType: "worker",
    actorId: input.workerId,
    outputSummary: `Claimed by ${input.workerId}`,
    metadata: {
      lockSeconds: input.lockSeconds,
      attemptCount: job.attemptCount
    }
  })));
  return jobs;
}

export async function updateGenerationJobProgress(
  jobId: string,
  input: {
    progress: number;
    responsePayload?: Record<string, unknown>;
  }
): Promise<GenerationJobDto> {
  const row = await queryOne<GenerationJobRow>(
    `
      update generation_jobs
      set
        progress = $2,
        response_payload = coalesce($3::jsonb, response_payload),
        updated_at = now()
      where id = $1
      returning *
    `,
    [jobId, input.progress, input.responsePayload ? JSON.stringify(input.responsePayload) : null]
  );

  if (!row) throw new NotFoundError("Generation job not found.");
  const job = mapGenerationJob(row);
  await auditGenerationJobEvent(job, {
    stepKey: "generation_job.progress",
    status: "running",
    actorType: "worker",
    actorId: job.lockedBy,
    outputSummary: `Progress ${job.progress}%`,
    metadata: input.responsePayload ?? {}
  });
  return job;
}

export async function completeGenerationJob(
  jobId: string,
  input: {
    responsePayload?: Record<string, unknown>;
    externalJobId?: string;
    latencyMs?: number;
    costEstimate?: number;
    resultAssetCount?: number;
  }
): Promise<GenerationJobDto> {
  const row = await queryOne<GenerationJobRow>(
    `
      update generation_jobs
      set
        status = 'completed',
        response_payload = $2::jsonb,
        external_job_id = $3,
        latency_ms = $4,
        cost_estimate = coalesce($5, cost_estimate),
        progress = 100,
        result_asset_count = $6,
        locked_by = null,
        locked_until = null,
        completed_at = now(),
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      jobId,
      JSON.stringify(input.responsePayload ?? {}),
      input.externalJobId ?? null,
      input.latencyMs ?? null,
      input.costEstimate ?? null,
      input.resultAssetCount ?? 0
    ]
  );

  if (!row) throw new NotFoundError("Generation job not found.");
  if (row.batch_id) await refreshGenerationBatchStats(row.batch_id);
  const job = mapGenerationJob(row);
  await auditGenerationJobEvent(job, {
    stepKey: "generation_job.completed",
    status: "completed",
    actorType: "worker",
    outputSummary: `Completed with ${job.resultAssetCount} asset(s)`,
    metadata: {
      externalJobId: job.externalJobId,
      costEstimate: job.costEstimate
    },
    latencyMs: job.latencyMs
  });
  return job;
}

export async function failGenerationJob(
  jobId: string,
  input: {
    errorCode?: string;
    errorMessage: string;
    responsePayload?: Record<string, unknown>;
    latencyMs?: number;
  }
): Promise<GenerationJobDto> {
  const row = await queryOne<GenerationJobRow>(
    `
      update generation_jobs
      set
        status = 'failed',
        error_code = $2,
        error_message = $3,
        response_payload = $4::jsonb,
        latency_ms = $5,
        progress = 0,
        locked_by = null,
        locked_until = null,
        completed_at = now(),
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      jobId,
      input.errorCode ?? "provider_error",
      input.errorMessage,
      JSON.stringify(input.responsePayload ?? {}),
      input.latencyMs ?? null
    ]
  );

  if (!row) throw new NotFoundError("Generation job not found.");
  if (row.batch_id) await refreshGenerationBatchStats(row.batch_id);
  const job = mapGenerationJob(row);
  await auditGenerationJobEvent(job, {
    stepKey: "generation_job.failed",
    status: "failed",
    actorType: "worker",
    outputSummary: "Generation job failed",
    errorCode: job.errorCode,
    errorMessage: job.errorMessage,
    metadata: input.responsePayload ?? {},
    latencyMs: job.latencyMs
  });
  return job;
}

export async function retryGenerationJob(
  jobId: string,
  input: {
    errorCode?: string;
    errorMessage: string;
    responsePayload?: Record<string, unknown>;
    retryDelaySeconds?: number;
  }
): Promise<GenerationJobDto> {
  const row = await queryOne<GenerationJobRow>(
    `
      update generation_jobs
      set
        status = 'pending',
        progress = 0,
        error_code = $2,
        error_message = $3,
        response_payload = $4::jsonb,
        scheduled_at = now() + ($5::text || ' seconds')::interval,
        locked_by = null,
        locked_until = null,
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      jobId,
      input.errorCode ?? "provider_error",
      input.errorMessage,
      JSON.stringify(input.responsePayload ?? {}),
      input.retryDelaySeconds ?? 30
    ]
  );

  if (!row) throw new NotFoundError("Generation job not found.");
  if (row.batch_id) await refreshGenerationBatchStats(row.batch_id);
  const job = mapGenerationJob(row);
  await auditGenerationJobEvent(job, {
    stepKey: "generation_job.retry_scheduled",
    status: "pending",
    actorType: "worker",
    outputSummary: `Retry scheduled in ${input.retryDelaySeconds ?? 30}s`,
    errorCode: input.errorCode ?? "provider_error",
    errorMessage: input.errorMessage,
    metadata: {
      retryDelaySeconds: input.retryDelaySeconds ?? 30,
      responsePayload: input.responsePayload ?? {}
    }
  });
  return job;
}

export async function requeueGenerationJob(jobId: string): Promise<GenerationJobDto> {
  const row = await queryOne<GenerationJobRow>(
    `
      update generation_jobs
      set
        status = 'pending',
        progress = 0,
        error_code = null,
        error_message = null,
        scheduled_at = now(),
        max_attempts = greatest(max_attempts, attempt_count + 1),
        locked_by = null,
        locked_until = null,
        completed_at = null,
        updated_at = now()
      where id = $1
        and status in ('failed', 'cancelled')
      returning *
    `,
    [jobId]
  );

  if (!row) throw new NotFoundError("Generation job not found or is not retryable.");
  if (row.batch_id) await refreshGenerationBatchStats(row.batch_id);
  const job = mapGenerationJob(row);
  await auditGenerationJobEvent(job, {
    stepKey: "generation_job.requeued",
    status: "pending",
    actorType: "user",
    outputSummary: "User requeued failed/cancelled job"
  });
  return job;
}

export async function cancelGenerationJob(jobId: string): Promise<GenerationJobDto> {
  const row = await queryOne<GenerationJobRow>(
    `
      update generation_jobs
      set
        status = 'cancelled',
        progress = 0,
        locked_by = null,
        locked_until = null,
        completed_at = now(),
        updated_at = now()
      where id = $1
        and status in ('pending', 'running')
      returning *
    `,
    [jobId]
  );

  if (!row) throw new NotFoundError("Generation job not found or already completed.");
  if (row.batch_id) await refreshGenerationBatchStats(row.batch_id);
  const job = mapGenerationJob(row);
  await auditGenerationJobEvent(job, {
    stepKey: "generation_job.cancelled",
    status: "cancelled",
    actorType: "user",
    outputSummary: "User cancelled job"
  });
  return job;
}

interface QueueSummaryRow extends pg.QueryResultRow {
  total_jobs: number;
  pending_jobs: number;
  running_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  cancelled_jobs: number;
  retryable_jobs: number;
  cost_estimate: string | null;
  average_latency_ms: string | null;
  image_average_latency_ms: string | null;
  image_p95_latency_ms: string | null;
  image_latency_sample_count: number;
  average_attempts: string | null;
  next_scheduled_at: Date | null;
  last_activity_at: Date | null;
}

interface QueueBatchSummaryRow extends pg.QueryResultRow {
  total_batches: number;
  active_batches: number;
  failed_batches: number;
  cancelled_batches: number;
}

interface QueueFailureGroupRow extends pg.QueryResultRow {
  error_code: string | null;
  failure_count: number;
  latest_at: Date | null;
}

interface ObservabilitySummaryRow extends pg.QueryResultRow {
  total_jobs: number;
  pending_jobs: number;
  running_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  cancelled_jobs: number;
  retryable_jobs: number;
  cost_estimate: string | null;
  average_latency_ms: string | null;
  p95_latency_ms: string | null;
  average_attempts: string | null;
  last_activity_at: Date | null;
}

interface ObservabilityProviderStatRow extends pg.QueryResultRow {
  provider_key: string;
  model_key: string;
  modality: string;
  total_jobs: number;
  active_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  cancelled_jobs: number;
  cost_estimate: string | null;
  average_latency_ms: string | null;
  p95_latency_ms: string | null;
  latest_error_code: string | null;
  latest_error_message: string | null;
  last_activity_at: Date | null;
}

interface ObservabilityErrorGroupRow extends pg.QueryResultRow {
  error_code: string | null;
  provider_key: string;
  model_key: string;
  error_count: number;
  latest_at: Date | null;
  latest_message: string | null;
}

interface ObservabilityWorkerLockRow extends pg.QueryResultRow {
  worker_id: string | null;
  running_jobs: number;
  locked_until: Date | null;
  last_activity_at: Date | null;
}

interface ObservabilityCostByModalityRow extends pg.QueryResultRow {
  modality: string;
  jobs: number;
  cost_estimate: string | null;
}

export async function getProjectQueueSummary(projectId: string): Promise<QueueSummaryDto> {
  await getProject(projectId);

  const [summary, batchSummary, recentFailures, failureGroups] = await Promise.all([
    queryOne<QueueSummaryRow>(
      `
        select
          count(*)::integer as total_jobs,
          count(*) filter (where status = 'pending')::integer as pending_jobs,
          count(*) filter (where status = 'running')::integer as running_jobs,
          count(*) filter (where status = 'completed')::integer as completed_jobs,
          count(*) filter (where status = 'failed')::integer as failed_jobs,
          count(*) filter (where status = 'cancelled')::integer as cancelled_jobs,
          count(*) filter (where status in ('failed', 'cancelled'))::integer as retryable_jobs,
          coalesce(sum(cost_estimate), 0)::text as cost_estimate,
          (avg(latency_ms) filter (where latency_ms is not null))::text as average_latency_ms,
          (
            avg(latency_ms) filter (
              where status = 'completed'
                and modality = 'image'
                and latency_ms is not null
                and coalesce(response_payload->>'mock', 'false') <> 'true'
            )
          )::text as image_average_latency_ms,
          (
            percentile_cont(0.95) within group (order by latency_ms)
            filter (
              where status = 'completed'
                and modality = 'image'
                and latency_ms is not null
                and coalesce(response_payload->>'mock', 'false') <> 'true'
            )
          )::text as image_p95_latency_ms,
          count(*) filter (
            where status = 'completed'
              and modality = 'image'
              and latency_ms is not null
              and coalesce(response_payload->>'mock', 'false') <> 'true'
          )::integer as image_latency_sample_count,
          avg(attempt_count)::text as average_attempts,
          min(scheduled_at) filter (where status = 'pending') as next_scheduled_at,
          max(updated_at) as last_activity_at
        from generation_jobs
        where project_id = $1
      `,
      [projectId]
    ),
    queryOne<QueueBatchSummaryRow>(
      `
        select
          count(*)::integer as total_batches,
          count(*) filter (where status in ('pending', 'running'))::integer as active_batches,
          count(*) filter (where status = 'failed')::integer as failed_batches,
          count(*) filter (where status = 'cancelled')::integer as cancelled_batches
        from generation_batches
        where project_id = $1
      `,
      [projectId]
    ),
    query<GenerationJobRow>(
      `
        select *
        from generation_jobs
        where project_id = $1
          and status in ('failed', 'cancelled')
        order by updated_at desc
        limit 5
      `,
      [projectId]
    ),
    query<QueueFailureGroupRow>(
      `
        select
          coalesce(error_code, status) as error_code,
          count(*)::integer as failure_count,
          max(updated_at) as latest_at
        from generation_jobs
        where project_id = $1
          and status in ('failed', 'cancelled')
        group by coalesce(error_code, status)
        order by failure_count desc, latest_at desc
        limit 5
      `,
      [projectId]
    )
  ]);

  const totalJobs = summary?.total_jobs ?? 0;
  const failedJobs = summary?.failed_jobs ?? 0;
  const cancelledJobs = summary?.cancelled_jobs ?? 0;
  const imageAverageLatencyMs = summary?.image_average_latency_ms ? Math.round(Number(summary.image_average_latency_ms)) : null;
  const imageP95LatencyMs = summary?.image_p95_latency_ms ? Math.round(Number(summary.image_p95_latency_ms)) : null;
  const imageLatencySampleCount = summary?.image_latency_sample_count ?? 0;
  return {
    projectId,
    totalJobs,
    activeJobs: (summary?.pending_jobs ?? 0) + (summary?.running_jobs ?? 0),
    pendingJobs: summary?.pending_jobs ?? 0,
    runningJobs: summary?.running_jobs ?? 0,
    completedJobs: summary?.completed_jobs ?? 0,
    failedJobs,
    cancelledJobs,
    retryableJobs: summary?.retryable_jobs ?? 0,
    failureRate: totalJobs > 0 ? Number(((failedJobs + cancelledJobs) / totalJobs).toFixed(4)) : 0,
    averageLatencyMs: summary?.average_latency_ms ? Math.round(Number(summary.average_latency_ms)) : null,
    imageAverageLatencyMs,
    imageP95LatencyMs,
    imageLatencySampleCount,
    recommendedImagePollIntervalMs: recommendImagePollIntervalMs(imageAverageLatencyMs),
    recommendedImageSpacingMs: recommendImageSpacingMs(imageAverageLatencyMs, imageP95LatencyMs),
    averageAttempts: summary?.average_attempts ? Number(Number(summary.average_attempts).toFixed(2)) : 0,
    costEstimate: summary?.cost_estimate ? Number(summary.cost_estimate) : 0,
    nextScheduledAt: summary?.next_scheduled_at?.toISOString() ?? null,
    lastActivityAt: summary?.last_activity_at?.toISOString() ?? null,
    totalBatches: batchSummary?.total_batches ?? 0,
    activeBatches: batchSummary?.active_batches ?? 0,
    failedBatches: batchSummary?.failed_batches ?? 0,
    cancelledBatches: batchSummary?.cancelled_batches ?? 0,
    recentFailures: recentFailures.map(mapGenerationJob),
    failureGroups: failureGroups.map((row) => ({
      errorCode: row.error_code ?? "unknown",
      count: row.failure_count,
      latestAt: row.latest_at?.toISOString() ?? null
    }))
  };
}

function recommendImagePollIntervalMs(averageLatencyMs: number | null) {
  if (!averageLatencyMs || !Number.isFinite(averageLatencyMs)) return 60_000;
  return clampNumber(roundUpToStep(averageLatencyMs, 30_000), 60_000, 300_000);
}

function recommendImageSpacingMs(averageLatencyMs: number | null, p95LatencyMs: number | null) {
  const baseline = Math.max(averageLatencyMs ?? 0, p95LatencyMs ? p95LatencyMs * 0.75 : 0);
  if (!baseline || !Number.isFinite(baseline)) return 180_000;
  return clampNumber(roundUpToStep(baseline, 30_000), 180_000, 600_000);
}

function roundUpToStep(value: number, step: number) {
  return Math.ceil(value / step) * step;
}

function clampNumber(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export async function getObservabilitySummary(): Promise<ObservabilitySummaryDto> {
  const [summary, providerStats, errorGroups, workerLocks, costByModality, recentProviderErrors] =
    await Promise.all([
      queryOne<ObservabilitySummaryRow>(
        `
          select
            count(*)::integer as total_jobs,
            count(*) filter (where status = 'pending')::integer as pending_jobs,
            count(*) filter (where status = 'running')::integer as running_jobs,
            count(*) filter (where status = 'completed')::integer as completed_jobs,
            count(*) filter (where status = 'failed')::integer as failed_jobs,
            count(*) filter (where status = 'cancelled')::integer as cancelled_jobs,
            count(*) filter (where status in ('failed', 'cancelled'))::integer as retryable_jobs,
            coalesce(sum(cost_estimate), 0)::text as cost_estimate,
            (avg(latency_ms) filter (where latency_ms is not null))::text as average_latency_ms,
            (
              percentile_cont(0.95) within group (order by latency_ms)
              filter (where latency_ms is not null)
            )::text as p95_latency_ms,
            avg(attempt_count)::text as average_attempts,
            max(updated_at) as last_activity_at
          from generation_jobs
        `
      ),
      query<ObservabilityProviderStatRow>(
        `
          with latest_errors as (
            select distinct on (provider_key, model_key, modality)
              provider_key,
              model_key,
              modality,
              error_code,
              error_message
            from generation_jobs
            where status = 'failed'
            order by provider_key, model_key, modality, updated_at desc
          )
          select
            jobs.provider_key,
            jobs.model_key,
            jobs.modality,
            count(*)::integer as total_jobs,
            count(*) filter (where jobs.status in ('pending', 'running'))::integer as active_jobs,
            count(*) filter (where jobs.status = 'completed')::integer as completed_jobs,
            count(*) filter (where jobs.status = 'failed')::integer as failed_jobs,
            count(*) filter (where jobs.status = 'cancelled')::integer as cancelled_jobs,
            coalesce(sum(jobs.cost_estimate), 0)::text as cost_estimate,
            (avg(jobs.latency_ms) filter (where jobs.latency_ms is not null))::text as average_latency_ms,
            (
              percentile_cont(0.95) within group (order by jobs.latency_ms)
              filter (where jobs.latency_ms is not null)
            )::text as p95_latency_ms,
            latest_errors.error_code as latest_error_code,
            latest_errors.error_message as latest_error_message,
            max(jobs.updated_at) as last_activity_at
          from generation_jobs jobs
          left join latest_errors
            on latest_errors.provider_key = jobs.provider_key
            and latest_errors.model_key = jobs.model_key
            and latest_errors.modality = jobs.modality
          group by
            jobs.provider_key,
            jobs.model_key,
            jobs.modality,
            latest_errors.error_code,
            latest_errors.error_message
          order by active_jobs desc, failed_jobs desc, total_jobs desc, last_activity_at desc
          limit 12
        `
      ),
      query<ObservabilityErrorGroupRow>(
        `
          with ranked_errors as (
            select
              coalesce(error_code, 'provider_error') as error_code,
              provider_key,
              model_key,
              error_message,
              updated_at,
              row_number() over (
                partition by coalesce(error_code, 'provider_error'), provider_key, model_key
                order by updated_at desc
              ) as error_rank
            from generation_jobs
            where status = 'failed'
          )
          select
            error_code,
            provider_key,
            model_key,
            count(*)::integer as error_count,
            max(updated_at) as latest_at,
            max(error_message) filter (where error_rank = 1) as latest_message
          from ranked_errors
          group by error_code, provider_key, model_key
          order by error_count desc, latest_at desc
          limit 8
        `
      ),
      query<ObservabilityWorkerLockRow>(
        `
          select
            locked_by as worker_id,
            count(*)::integer as running_jobs,
            max(locked_until) as locked_until,
            max(updated_at) as last_activity_at
          from generation_jobs
          where status = 'running'
            and locked_by is not null
          group by locked_by
          order by running_jobs desc, last_activity_at desc
          limit 8
        `
      ),
      query<ObservabilityCostByModalityRow>(
        `
          select
            modality,
            count(*)::integer as jobs,
            coalesce(sum(cost_estimate), 0)::text as cost_estimate
          from generation_jobs
          group by modality
          order by coalesce(sum(cost_estimate), 0) desc, jobs desc
        `
      ),
      query<GenerationJobRow>(
        `
          select *
          from generation_jobs
          where status = 'failed'
          order by updated_at desc
          limit 8
        `
      )
    ]);

  const totalJobs = summary?.total_jobs ?? 0;
  const failedJobs = summary?.failed_jobs ?? 0;
  const cancelledJobs = summary?.cancelled_jobs ?? 0;
  return {
    generatedAt: new Date().toISOString(),
    totalJobs,
    activeJobs: (summary?.pending_jobs ?? 0) + (summary?.running_jobs ?? 0),
    pendingJobs: summary?.pending_jobs ?? 0,
    runningJobs: summary?.running_jobs ?? 0,
    completedJobs: summary?.completed_jobs ?? 0,
    failedJobs,
    cancelledJobs,
    retryableJobs: summary?.retryable_jobs ?? 0,
    failureRate: totalJobs > 0 ? Number(((failedJobs + cancelledJobs) / totalJobs).toFixed(4)) : 0,
    averageLatencyMs: summary?.average_latency_ms ? Math.round(Number(summary.average_latency_ms)) : null,
    p95LatencyMs: summary?.p95_latency_ms ? Math.round(Number(summary.p95_latency_ms)) : null,
    averageAttempts: summary?.average_attempts ? Number(Number(summary.average_attempts).toFixed(2)) : 0,
    costEstimate: summary?.cost_estimate ? Number(summary.cost_estimate) : 0,
    lastActivityAt: summary?.last_activity_at?.toISOString() ?? null,
    providerStats: providerStats.map((row) => {
      const providerTotalJobs = row.total_jobs;
      const providerFailedJobs = row.failed_jobs + row.cancelled_jobs;
      return {
        providerKey: row.provider_key,
        modelKey: row.model_key,
        modality: row.modality,
        totalJobs: providerTotalJobs,
        activeJobs: row.active_jobs,
        completedJobs: row.completed_jobs,
        failedJobs: row.failed_jobs,
        cancelledJobs: row.cancelled_jobs,
        failureRate:
          providerTotalJobs > 0 ? Number((providerFailedJobs / providerTotalJobs).toFixed(4)) : 0,
        averageLatencyMs: row.average_latency_ms ? Math.round(Number(row.average_latency_ms)) : null,
        p95LatencyMs: row.p95_latency_ms ? Math.round(Number(row.p95_latency_ms)) : null,
        costEstimate: row.cost_estimate ? Number(row.cost_estimate) : 0,
        latestErrorCode: row.latest_error_code,
        latestErrorMessage: row.latest_error_message,
        lastActivityAt: row.last_activity_at?.toISOString() ?? null
      };
    }),
    errorGroups: errorGroups.map((row) => ({
      errorCode: row.error_code ?? "provider_error",
      providerKey: row.provider_key,
      modelKey: row.model_key,
      count: row.error_count,
      latestAt: row.latest_at?.toISOString() ?? null,
      latestMessage: row.latest_message
    })),
    workerLocks: workerLocks.map((row) => ({
      workerId: row.worker_id ?? "unknown",
      runningJobs: row.running_jobs,
      lockedUntil: row.locked_until?.toISOString() ?? null,
      lastActivityAt: row.last_activity_at?.toISOString() ?? null
    })),
    costByModality: costByModality.map((row) => ({
      modality: row.modality,
      jobs: row.jobs,
      costEstimate: row.cost_estimate ? Number(row.cost_estimate) : 0
    })),
    recentProviderErrors: recentProviderErrors.map(mapGenerationJob)
  };
}

export interface SmokePendingCleanupResult {
  dryRun: boolean;
  olderThanMinutes: number;
  candidates: number;
  cleaned: number;
  jobs: GenerationJobDto[];
}

export async function cleanupSmokePendingJobs(input: {
  dryRun: boolean;
  olderThanMinutes: number;
  limit: number;
}): Promise<SmokePendingCleanupResult> {
  const candidates = await query<GenerationJobRow>(
    `
      select generation_jobs.*
      from generation_jobs
      join projects on projects.id = generation_jobs.project_id
      left join generation_batches on generation_batches.id = generation_jobs.batch_id
      where generation_jobs.status = 'pending'
        and generation_jobs.created_at <= now() - ($1::text || ' minutes')::interval
        and (
          projects.metadata->>'smoke' = 'true'
          or generation_batches.metadata->>'smoke' = 'true'
          or generation_jobs.request_payload->'metadata'->>'smoke' = 'true'
        )
      order by generation_jobs.created_at asc
      limit $2
    `,
    [input.olderThanMinutes, input.limit]
  );

  if (input.dryRun || candidates.length === 0) {
    return {
      dryRun: input.dryRun,
      olderThanMinutes: input.olderThanMinutes,
      candidates: candidates.length,
      cleaned: 0,
      jobs: candidates.map(mapGenerationJob)
    };
  }

  const updated = await query<GenerationJobRow>(
    `
      update generation_jobs
      set
        status = 'cancelled',
        progress = 0,
        error_code = 'smoke_pending_cleanup',
        error_message = 'Cancelled by smoke pending maintenance cleanup.',
        locked_by = null,
        locked_until = null,
        completed_at = now(),
        updated_at = now()
      where id = any($1::uuid[])
      returning *
    `,
    [candidates.map((job) => job.id)]
  );

  const batchIds = Array.from(new Set(updated.map((job) => job.batch_id).filter(Boolean))) as string[];
  await Promise.all(batchIds.map((batchId) => refreshGenerationBatchStats(batchId)));
  await Promise.all(updated.map((job) => auditGenerationJobEvent(mapGenerationJob(job), {
    stepKey: "generation_job.cancelled_by_cleanup",
    status: "cancelled",
    actorType: "system",
    outputSummary: "Cancelled by smoke pending maintenance cleanup",
    metadata: {
      olderThanMinutes: input.olderThanMinutes
    }
  })));

  return {
    dryRun: false,
    olderThanMinutes: input.olderThanMinutes,
    candidates: candidates.length,
    cleaned: updated.length,
    jobs: updated.map(mapGenerationJob)
  };
}

export interface AssetDto {
  id: string;
  projectId: string;
  generationJobId: string | null;
  promptArtifactId: string | null;
  type: string;
  title: string | null;
  uri: string;
  mimeType: string | null;
  fileSizeBytes: number | null;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  checksum: string | null;
  metadata: Record<string, unknown>;
  isFavorite: boolean;
  status: AssetStatus;
  createdAt: string;
  updatedAt: string;
}

interface AssetRow extends pg.QueryResultRow {
  id: string;
  project_id: string;
  generation_job_id: string | null;
  prompt_artifact_id: string | null;
  type: string;
  title: string | null;
  uri: string;
  mime_type: string | null;
  file_size_bytes: string | null;
  width: number | null;
  height: number | null;
  duration_seconds: string | null;
  checksum: string | null;
  metadata: Record<string, unknown>;
  is_favorite: boolean;
  status: AssetStatus;
  created_at: Date;
  updated_at: Date;
}

export async function createAsset(input: {
  projectId: string;
  generationJobId?: string;
  promptArtifactId?: string;
  type: string;
  title?: string;
  uri: string;
  mimeType?: string;
  fileSizeBytes?: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  checksum?: string;
  metadata?: Record<string, unknown>;
}): Promise<AssetDto> {
  await getProject(input.projectId);

  const row = await queryOne<AssetRow>(
    `
      insert into assets (
        project_id,
        generation_job_id,
        prompt_artifact_id,
        type,
        title,
        uri,
        mime_type,
        file_size_bytes,
        width,
        height,
        duration_seconds,
        checksum,
        metadata
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
      returning *
    `,
    [
      input.projectId,
      input.generationJobId ?? null,
      input.promptArtifactId ?? null,
      input.type,
      input.title ?? null,
      input.uri,
      input.mimeType ?? null,
      input.fileSizeBytes ?? null,
      input.width ?? null,
      input.height ?? null,
      input.durationSeconds ?? null,
      input.checksum ?? null,
      JSON.stringify(input.metadata ?? {})
    ]
  );

  if (!row) throw new Error("asset_insert_failed");
  const asset = mapAsset(row);
  await recordCreativeGraphEdges([
    ...(asset.generationJobId
      ? [
          {
            projectId: asset.projectId,
            sourceType: "generation_job",
            sourceId: asset.generationJobId,
            targetType: "asset",
            targetId: asset.id,
            relationType: "produced_asset",
            metadata: {
              assetType: asset.type,
              title: asset.title
            }
          }
        ]
      : []),
    ...(asset.promptArtifactId
      ? [
          {
            projectId: asset.projectId,
            sourceType: "prompt_artifact",
            sourceId: asset.promptArtifactId,
            targetType: "asset",
            targetId: asset.id,
            relationType: "produced_asset",
            metadata: {
              assetType: asset.type,
              title: asset.title
            }
          }
        ]
      : [])
  ]);
  return asset;
}

export async function listAssets(projectId: string): Promise<AssetDto[]> {
  await getProject(projectId);
  const rows = await query<AssetRow>(
    `
      select *
      from assets
      where project_id = $1
        and status <> 'deleted'
      order by created_at desc
      limit 100
    `,
    [projectId]
  );
  return rows.map(mapAsset);
}

export async function listAllAssets(input: {
  type?: string;
  limit?: number;
} = {}): Promise<AssetDto[]> {
  const values: unknown[] = [];
  const conditions = ["status <> 'deleted'"];

  if (input.type) {
    values.push(input.type);
    conditions.push(`type = $${values.length}`);
  }

  const limit = Math.min(500, Math.max(1, input.limit ?? 200));
  values.push(limit);

  const rows = await query<AssetRow>(
    `
      select *
      from assets
      where ${conditions.join(" and ")}
      order by created_at desc
      limit $${values.length}
    `,
    values
  );
  return rows.map(mapAsset);
}

export async function getAsset(assetId: string): Promise<AssetDto> {
  const row = await queryOne<AssetRow>("select * from assets where id = $1", [assetId]);
  if (!row) throw new NotFoundError("Asset not found.");
  return mapAsset(row);
}

export async function confirmAsset(
  assetId: string,
  input: {
    metadata?: Record<string, unknown>;
  } = {}
): Promise<AssetDto> {
  const current = await getAsset(assetId);
  const row = await queryOne<AssetRow>(
    `
      update assets
      set
        is_favorite = true,
        status = 'active',
        metadata = $2::jsonb,
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      assetId,
      JSON.stringify({
        ...current.metadata,
        ...input.metadata,
        confirmedAt: new Date().toISOString()
      })
    ]
  );

  if (!row) throw new NotFoundError("Asset not found.");
  return mapAsset(row);
}

export async function setAssetFavorite(assetId: string, isFavorite: boolean): Promise<AssetDto> {
  const row = await queryOne<AssetRow>(
    `
      update assets
      set
        is_favorite = $2,
        updated_at = now()
      where id = $1
      returning *
    `,
    [assetId, isFavorite]
  );

  if (!row) throw new NotFoundError("Asset not found.");
  return mapAsset(row);
}

export async function setAssetStatus(
  assetId: string,
  status: AssetStatus,
  input: {
    metadata?: Record<string, unknown>;
  } = {}
): Promise<AssetDto> {
  const current = await getAsset(assetId);
  const statusTimestampKey =
    status === "archived" ? "archivedAt" : status === "deleted" ? "deletedAt" : "restoredAt";
  const row = await queryOne<AssetRow>(
    `
      update assets
      set
        status = $2,
        metadata = $3::jsonb,
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      assetId,
      status,
      JSON.stringify({
        ...current.metadata,
        ...input.metadata,
        [statusTimestampKey]: new Date().toISOString()
      })
    ]
  );

  if (!row) throw new NotFoundError("Asset not found.");
  return mapAsset(row);
}

export async function listDeletedAssetsForPurge(input: {
  olderThanDays: number;
  limit: number;
}): Promise<AssetDto[]> {
  const rows = await query<AssetRow>(
    `
      select *
      from assets
      where status = 'deleted'
        and updated_at <= now() - ($1::text || ' days')::interval
        and metadata->>'physicalDeletedAt' is null
      order by updated_at asc
      limit $2
    `,
    [input.olderThanDays, input.limit]
  );

  return rows.map(mapAsset);
}

export async function markAssetObjectPurged(
  assetId: string,
  input: {
    dryRun: boolean;
    result: unknown;
  }
): Promise<AssetDto> {
  const current = await getAsset(assetId);
  const row = await queryOne<AssetRow>(
    `
      update assets
      set
        metadata = $2::jsonb,
        updated_at = now()
      where id = $1
      returning *
    `,
    [
      assetId,
      JSON.stringify({
        ...current.metadata,
        physicalDeletedAt: new Date().toISOString(),
        physicalDeleteDryRun: input.dryRun,
        physicalDeleteResult: input.result
      })
    ]
  );

  if (!row) throw new NotFoundError("Asset not found.");
  return mapAsset(row);
}

export interface ContentLibraryDto {
  roles: Array<Record<string, unknown>>;
  prompts: Array<Record<string, unknown>>;
  tagTemplates: Array<Record<string, unknown>>;
}

export async function seedContentLibraries(input: { includeDisabled?: boolean } = {}): Promise<ContentLibraryDto> {
  await ensureContentLibrarySchema();

  const roleTemplates = [
    {
      roleKey: "intent_prompt_architect",
      name: "创作意图架构师",
      domain: "intent",
      description: "把自然语言需求拆成可确认的创作标签、缺失字段和追问选项。",
      systemPrompt:
        "你是 RDGCS 的创作意图架构师。输出必须结构化、可编辑、可复用，优先补全主体、场景、风格、构图、光线、镜头、约束和用途。",
      defaultModelKey: "assistant"
    },
    {
      roleKey: "image_prompt_compiler",
      name: "图片 Prompt 编译师",
      domain: "image",
      description: "把用户确认后的标签编译为图片生成模型 prompt。",
      systemPrompt:
        "你是图片 Prompt 编译师。把标签按主体、场景、风格、构图、光线、镜头、细节、负面约束顺序组织，输出清晰的正向与负向 prompt。",
      defaultModelKey: "image"
    },
    {
      roleKey: "video_director_agent",
      name: "视频导演 Agent",
      domain: "video",
      description: "把用户需求转成镜头语言、运动、微动作和视频模型 prompt。",
      systemPrompt:
        "你是视频导演 Agent。用专业影视语言描述镜头、机位、运动、动作、节奏、首尾帧和负面约束。",
      defaultModelKey: "assistant"
    },
    {
      roleKey: "short_drama_showrunner",
      name: "短剧统筹 Agent",
      domain: "short_drama",
      description: "把小说或故事拆成角色、场景、集纲、分镜和可生成视频的生产包。",
      systemPrompt:
        "你是短剧统筹 Agent。将故事拆解为角色设定、场景资产、集纲、冲突节拍、镜头和微动作，保持连续性。",
      defaultModelKey: "assistant"
    }
  ];

  for (const role of roleTemplates) {
    await query(
      `
        insert into role_templates (
          role_key,
          name,
          domain,
          description,
          system_prompt,
          default_model_key,
          input_schema,
          output_schema,
          metadata
        )
        values ($1, $2, $3, $4, $5, $6, '{}'::jsonb, '{}'::jsonb, '{"seed": "rdgcs_mvp"}'::jsonb)
        on conflict (role_key) do nothing
      `,
      [role.roleKey, role.name, role.domain, role.description, role.systemPrompt, role.defaultModelKey]
    );
  }

  const promptTemplates = [
    {
      templateKey: "intent_analysis_json_v1",
      name: "意图分析 JSON",
      category: "intent",
      description: "自然语言需求到 IntentAnalysis JSON。",
      templateBody:
        "分析用户创作需求，返回 content_type、user_goal、intent_summary、known_fields、missing_fields、suggested_tags、suggested_questions、confidence。"
    },
    {
      templateKey: "image_refine_from_draft_v1",
      name: "草图到高清图优化",
      category: "image",
      description: "基于已确认草图复制参数并加入高清优化要求。",
      templateBody:
        "基于草图确认结果，保留主体和构图，增强材质、光影、细节、质感和成片完整度，避免偏离用户原始意图。"
    },
    {
      templateKey: "video_prompt_pack_v1",
      name: "视频生成生产包",
      category: "video",
      description: "标签到视频 prompt pack。",
      templateBody:
        "输出 director_brief、characters、scenes、continuity_notes、shots，每个 shot 包含故事节拍、时长、场景、景别、机位、镜头运动、镜头焦段、动作、微动作、首尾帧、转场和视频 prompt。"
    }
  ];

  for (const template of promptTemplates) {
    await query(
      `
        insert into prompt_templates (
          template_key,
          name,
          category,
          description,
          template_body,
          variables_schema,
          output_schema,
          metadata
        )
        values ($1, $2, $3, $4, $5, '{}'::jsonb, '{}'::jsonb, '{"seed": "rdgcs_mvp"}'::jsonb)
        on conflict (template_key) do nothing
      `,
      [template.templateKey, template.name, template.category, template.description, template.templateBody]
    );
  }

  const tagTemplates = [
    {
      templateKey: "image_core_tags_v1",
      name: "图片核心标签",
      contentType: "image",
      tags: {
        subject: [],
        scene: [],
        style: [],
        composition: [],
        lighting: [],
        camera: [],
        aspect_ratio: ["1:1", "9:16", "16:9", "4:5"],
        constraints: ["no text", "no watermark"]
      }
    },
    {
      templateKey: "video_core_tags_v1",
      name: "视频核心标签",
      contentType: "video",
      tags: {
        subject: [],
        character_visuals: [],
        scene: [],
        style: ["cinematic realism"],
        aspect_ratio: ["9:16", "16:9", "1:1"],
        duration: ["5 seconds", "10 seconds", "30 seconds"],
        shot_count: ["3", "4", "5", "8"],
        narrative_beats: [],
        shot_size: ["wide shot", "medium shot", "close-up"],
        camera_angle: ["eye-level", "slight low angle", "over-the-shoulder"],
        camera_movement: ["static", "slow push-in", "handheld"],
        lens: ["24mm", "35mm", "50mm"],
        micro_actions: [],
        first_frame: [],
        last_frame: [],
        transition: ["cut", "match cut", "soft dissolve"],
        constraints: ["no subtitles", "no watermark"]
      }
    },
    {
      templateKey: "short_drama_core_tags_v1",
      name: "短剧核心标签",
      contentType: "short_drama",
      tags: {
        genre: [],
        protagonist: [],
        conflict: [],
        episode_length: ["30 seconds", "1 minute", "3 minutes"],
        character_visuals: [],
        scene_style: [],
        shot_density: ["low", "medium", "high"]
      }
    }
  ];

  for (const template of tagTemplates) {
    await query(
      `
        insert into tag_templates (
          template_key,
          name,
          content_type,
          tags,
          dimensions,
          metadata
        )
        values ($1, $2, $3, $4::jsonb, '{}'::jsonb, '{"seed": "rdgcs_mvp"}'::jsonb)
        on conflict (template_key) do nothing
      `,
      [template.templateKey, template.name, template.contentType, JSON.stringify(template.tags)]
    );
  }

  const [roles, prompts, tagTemplatesRows] = await Promise.all([
    query<Record<string, unknown>>(
      "select * from role_templates where $1::boolean = true or enabled = true order by enabled desc, domain, role_key",
      [input.includeDisabled ?? false]
    ),
    query<Record<string, unknown>>(
      "select * from prompt_templates where $1::boolean = true or enabled = true order by enabled desc, category, template_key",
      [input.includeDisabled ?? false]
    ),
    query<Record<string, unknown>>(
      "select * from tag_templates where $1::boolean = true or enabled = true order by enabled desc, content_type, template_key",
      [input.includeDisabled ?? false]
    )
  ]);

  return {
    roles: roles.map(normalizeLibraryRow),
    prompts: prompts.map(normalizeLibraryRow),
    tagTemplates: tagTemplatesRows.map(normalizeLibraryRow)
  };
}

async function ensureContentLibrarySchema() {
  await query(`
    create table if not exists role_templates (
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
    )
  `);
  await query(`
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
    )
  `);
  await query(`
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
    )
  `);
  await query("create index if not exists idx_prompt_templates_category on prompt_templates(category)");
  await query("create index if not exists idx_tag_templates_content_type on tag_templates(content_type)");
}

function buildCharacterVersionParams(input: {
  characterId: string;
  projectId: string;
  version: number;
  character: Omit<ComicCharacterLock, "characterId" | "characterVersionId">;
  sourceAssetId?: string;
  sourcePromptArtifactId?: string;
  metadata?: Record<string, unknown>;
}) {
  return [
    input.characterId,
    input.projectId,
    input.version,
    input.character.name,
    input.character.description,
    input.character.ageIdentity ?? null,
    JSON.stringify(input.character.facialFeatures ?? []),
    input.character.hairstyle ?? null,
    JSON.stringify(input.character.visualTraits ?? []),
    JSON.stringify(input.character.wardrobe ?? []),
    JSON.stringify(input.character.colorPalette ?? []),
    input.character.bodyType ?? null,
    input.character.expression ?? null,
    JSON.stringify(input.character.consistencyNotes ?? []),
    JSON.stringify(input.character.forbiddenChanges ?? []),
    input.sourceAssetId ?? null,
    input.sourcePromptArtifactId ?? null,
    JSON.stringify(input.metadata ?? {})
  ];
}

function mapWorkflowRun(row: WorkflowRunRow): WorkflowRunDto {
  return {
    id: row.id,
    projectId: row.project_id,
    runType: row.run_type,
    title: row.title,
    status: row.status,
    actorType: row.actor_type,
    actorId: row.actor_id,
    intentSessionId: row.intent_session_id,
    tagSetId: row.tag_set_id,
    promptArtifactId: row.prompt_artifact_id,
    generationBatchId: row.generation_batch_id,
    generationJobId: row.generation_job_id,
    metadata: row.metadata,
    startedAt: row.started_at.toISOString(),
    completedAt: row.completed_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapWorkflowStep(row: WorkflowStepRow): WorkflowStepDto {
  return {
    id: row.id,
    runId: row.run_id,
    projectId: row.project_id,
    stepKey: row.step_key,
    stepType: row.step_type,
    status: row.status,
    actorType: row.actor_type,
    actorId: row.actor_id,
    intentSessionId: row.intent_session_id,
    tagSetId: row.tag_set_id,
    promptArtifactId: row.prompt_artifact_id,
    generationBatchId: row.generation_batch_id,
    generationJobId: row.generation_job_id,
    assetId: row.asset_id,
    providerKey: row.provider_key,
    modelKey: row.model_key,
    inputSummary: row.input_summary,
    outputSummary: row.output_summary,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    metadata: row.metadata,
    startedAt: row.started_at.toISOString(),
    completedAt: row.completed_at?.toISOString() ?? null,
    latencyMs: row.latency_ms,
    createdAt: row.created_at.toISOString()
  };
}

function mapCharacter(row: CharacterRow): CharacterDto {
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    description: row.description,
    status: row.status,
    currentVersion: row.current_version,
    metadata: row.metadata,
    latestVersion: row.latest_version ? mapCharacterVersion(row.latest_version) : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };
}

function mapCharacterVersion(row: CharacterVersionRow): CharacterVersionDto {
  return {
    id: row.id,
    characterId: row.character_id,
    characterVersionId: row.id,
    projectId: row.project_id,
    version: row.version,
    name: row.name,
    description: row.description,
    ageIdentity: row.age_identity ?? undefined,
    facialFeatures: row.facial_features ?? [],
    hairstyle: row.hairstyle ?? undefined,
    visualTraits: row.visual_traits ?? [],
    wardrobe: row.wardrobe ?? [],
    colorPalette: row.color_palette ?? [],
    bodyType: row.body_type ?? undefined,
    expression: row.expression ?? undefined,
    consistencyNotes: row.consistency_notes ?? [],
    forbiddenChanges: row.forbidden_changes ?? [],
    sourceAssetId: row.source_asset_id,
    sourcePromptArtifactId: row.source_prompt_artifact_id,
    metadata: row.metadata,
    createdAt: toIsoString(row.created_at)
  };
}

function toIsoString(value: Date | string) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapProject(row: ProjectRow): ProjectDto {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    description: row.description,
    status: row.status,
    sourceLanguage: row.source_language,
    targetLanguage: row.target_language,
    metadata: row.metadata,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function normalizeLibraryRow(row: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()),
      value instanceof Date ? value.toISOString() : value
    ])
  );
}

function mapIntentSession(row: IntentSessionRow): IntentSessionDto {
  return {
    id: row.id,
    projectId: row.project_id,
    rawInput: row.raw_input,
    contentType: row.content_type,
    userGoal: row.user_goal,
    intentSummary: row.intent_summary,
    knownFields: row.known_fields,
    missingFields: row.missing_fields,
    suggestedQuestions: row.suggested_questions,
    confidence: row.confidence === null ? null : Number(row.confidence),
    aiModel: row.ai_model,
    aiResponse: row.ai_response,
    status: row.status,
    errorMessage: row.error_message,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapTagSet(row: TagSetRow): TagSetDto {
  return {
    id: row.id,
    projectId: row.project_id,
    intentSessionId: row.intent_session_id,
    parentTagSetId: row.parent_tag_set_id,
    version: row.version,
    name: row.name,
    tags: row.tags,
    missingFields: row.missing_fields,
    confirmedByUser: row.confirmed_by_user,
    confirmationSummary: row.confirmation_summary,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapPromptArtifact(row: PromptArtifactRow): PromptArtifactDto {
  return {
    id: row.id,
    projectId: row.project_id,
    tagSetId: row.tag_set_id,
    type: row.type,
    targetProvider: row.target_provider,
    targetModel: row.target_model,
    version: row.version,
    title: row.title,
    positivePrompt: row.positive_prompt,
    negativePrompt: row.negative_prompt,
    promptJson: row.prompt_json,
    parameters: row.parameters,
    compilerVersion: row.compiler_version,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapPromptTemplate(row: PromptTemplateRow): PromptTemplateDto {
  return {
    id: row.id,
    templateKey: row.template_key,
    name: row.name,
    category: row.category,
    description: row.description ?? "",
    templateBody: row.template_body,
    variablesSchema: row.variables_schema,
    outputSchema: row.output_schema,
    currentVersion: row.current_version,
    enabled: row.enabled,
    metadata: row.metadata,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapTagTemplate(row: TagTemplateRow): TagTemplateDto {
  return {
    id: row.id,
    templateKey: row.template_key,
    name: row.name,
    contentType: row.content_type,
    tags: row.tags,
    dimensions: row.dimensions,
    enabled: row.enabled,
    metadata: row.metadata,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapContentPack(row: ContentPackRow): ContentPackDto {
  return {
    id: row.id,
    packKey: row.pack_key,
    name: row.name,
    description: row.description,
    sourceType: row.source_type,
    sourceUrl: row.source_url,
    license: row.license,
    language: row.language,
    enabled: row.enabled,
    reviewStatus: row.review_status,
    metadata: row.metadata,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapContentItem(row: ContentItemRow): ContentItemDto {
  return {
    id: row.id,
    packId: row.pack_id,
    itemKey: row.item_key,
    type: row.type,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    promptZh: row.prompt_zh,
    promptEn: row.prompt_en,
    tags: row.tags,
    dimensions: row.dimensions,
    applicableContentTypes: row.applicable_content_types,
    riskLevel: row.risk_level,
    enabled: row.enabled,
    sourceRef: row.source_ref,
    metadata: row.metadata,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapContentUsage(row: ContentUsageRow): ContentUsageDto {
  return {
    id: row.id,
    projectId: row.project_id,
    contentItemId: row.content_item_id,
    targetType: row.target_type,
    targetId: row.target_id,
    usageContext: row.usage_context,
    metadata: row.metadata,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString()
  };
}

function mapCreativeGraphEdge(row: CreativeGraphEdgeRow): CreativeGraphEdgeDto {
  return {
    id: row.id,
    projectId: row.project_id,
    sourceType: row.source_type,
    sourceId: row.source_id,
    targetType: row.target_type,
    targetId: row.target_id,
    relationType: row.relation_type,
    confidence: Number(row.confidence),
    metadata: row.metadata,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function ensureCreativeGraphNode(
  nodes: Map<string, CreativeGraphNodeDto>,
  type: string,
  id: string
): CreativeGraphNodeDto {
  const key = `${type}:${id}`;
  const existing = nodes.get(key);
  if (existing) return existing;
  const node: CreativeGraphNodeDto = {
    id,
    type,
    label: formatCreativeGraphNodeLabel(type, id),
    incoming: 0,
    outgoing: 0,
    metadata: {}
  };
  nodes.set(key, node);
  return node;
}

function formatCreativeGraphNodeLabel(type: string, id: string) {
  const shortId = id.length > 12 ? `${id.slice(0, 8)}...` : id;
  return `${type}:${shortId}`;
}

function mapModelProvider(row: ModelProviderRow): ModelProviderDto {
  return {
    id: row.id,
    providerKey: row.provider_key,
    displayName: row.display_name,
    baseUrl: row.base_url,
    capabilities: row.capabilities,
    enabled: row.enabled,
    metadata: row.metadata,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapModelConfig(row: ModelConfigRow): ModelConfigDto {
  return {
    id: row.id,
    providerKey: row.provider_key,
    modelKey: row.model_key,
    displayName: row.display_name,
    modality: row.modality,
    capabilities: row.capabilities,
    defaultParameters: row.default_parameters,
    enabled: row.enabled,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapGenerationBatch(row: GenerationBatchRow): GenerationBatchDto {
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    modality: row.modality,
    status: row.status,
    priority: row.priority,
    totalJobs: row.total_jobs,
    completedJobs: row.completed_jobs,
    failedJobs: row.failed_jobs,
    cancelledJobs: row.cancelled_jobs,
    costEstimate: row.cost_estimate === null ? null : Number(row.cost_estimate),
    requestPayload: row.request_payload,
    metadata: row.metadata,
    estimatedReadyAt: row.estimated_ready_at?.toISOString() ?? null,
    startedAt: row.started_at?.toISOString() ?? null,
    completedAt: row.completed_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapGenerationJob(row: GenerationJobRow): GenerationJobDto {
  return {
    id: row.id,
    projectId: row.project_id,
    batchId: row.batch_id,
    promptArtifactId: row.prompt_artifact_id,
    tagSetId: row.tag_set_id,
    providerKey: row.provider_key,
    modelKey: row.model_key,
    modality: row.modality,
    status: row.status,
    priority: row.priority,
    requestPayload: row.request_payload,
    responsePayload: row.response_payload,
    externalJobId: row.external_job_id,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    costEstimate: row.cost_estimate === null ? null : Number(row.cost_estimate),
    latencyMs: row.latency_ms,
    progress: row.progress === null ? 0 : Number(row.progress),
    resultAssetCount: row.result_asset_count,
    attemptCount: row.attempt_count,
    maxAttempts: row.max_attempts,
    scheduledAt: row.scheduled_at.toISOString(),
    estimatedReadyAt: row.estimated_ready_at?.toISOString() ?? null,
    lockedBy: row.locked_by,
    lockedUntil: row.locked_until?.toISOString() ?? null,
    startedAt: row.started_at?.toISOString() ?? null,
    completedAt: row.completed_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function estimateReadyAt(modality: string, scheduledAt?: string) {
  const base = scheduledAt ? new Date(scheduledAt) : new Date();
  const fallbackSeconds = modality === "image" ? 180 : 300;
  return new Date(base.getTime() + fallbackSeconds * 1000).toISOString();
}

function mapAsset(row: AssetRow): AssetDto {
  return {
    id: row.id,
    projectId: row.project_id,
    generationJobId: row.generation_job_id,
    promptArtifactId: row.prompt_artifact_id,
    type: row.type,
    title: row.title,
    uri: row.uri,
    mimeType: row.mime_type,
    fileSizeBytes: row.file_size_bytes === null ? null : Number(row.file_size_bytes),
    width: row.width,
    height: row.height,
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    checksum: row.checksum,
    metadata: row.metadata,
    isFavorite: row.is_favorite,
    status: row.status,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

async function resolveFeedbackTargets(input: {
  projectId: string;
  assetId?: string;
  generationJobId?: string;
  promptArtifactId?: string;
}) {
  let assetId = input.assetId ?? null;
  let generationJobId = input.generationJobId ?? null;
  let promptArtifactId = input.promptArtifactId ?? null;

  if (assetId) {
    const asset = await getAsset(assetId);
    if (asset.projectId !== input.projectId) throw new Error("feedback_asset_project_mismatch");
    generationJobId = generationJobId ?? asset.generationJobId;
    promptArtifactId = promptArtifactId ?? asset.promptArtifactId;
  }

  if (generationJobId) {
    const job = await getGenerationJob(generationJobId);
    if (job.projectId !== input.projectId) throw new Error("feedback_job_project_mismatch");
    promptArtifactId = promptArtifactId ?? job.promptArtifactId;
  }

  if (promptArtifactId) {
    const prompt = await getPromptArtifact(promptArtifactId);
    if (prompt.projectId !== input.projectId) throw new Error("feedback_prompt_project_mismatch");
  }

  return { assetId, generationJobId, promptArtifactId };
}

function mapFeedback(row: FeedbackRow): FeedbackDto {
  return {
    id: row.id,
    projectId: row.project_id,
    assetId: row.asset_id,
    generationJobId: row.generation_job_id,
    promptArtifactId: row.prompt_artifact_id,
    rating: row.rating,
    problemTags: Array.isArray(row.problem_tags) ? row.problem_tags.map(String) : [],
    note: row.note,
    regenerateStrategy: row.regenerate_strategy,
    metadata: row.metadata,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapEvaluationReport(row: EvaluationReportRow): EvaluationReportDto {
  return {
    id: row.id,
    projectId: row.project_id,
    assetId: row.asset_id,
    generationJobId: row.generation_job_id,
    promptArtifactId: row.prompt_artifact_id,
    evaluatorProvider: row.evaluator_provider,
    evaluatorModel: row.evaluator_model,
    status: row.status,
    scoreOverall: Number(row.score_overall),
    scores: row.scores,
    problemTags: Array.isArray(row.problem_tags) ? row.problem_tags.map(String) : [],
    strengths: Array.isArray(row.strengths) ? row.strengths.map(String) : [],
    issues: Array.isArray(row.issues) ? row.issues.map(String) : [],
    improvementSuggestions: Array.isArray(row.improvement_suggestions)
      ? row.improvement_suggestions.map(String)
      : [],
    recommendedStrategy: row.recommended_strategy,
    metadata: row.metadata,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

function mapImprovementPlan(row: ImprovementPlanRow): ImprovementPlanDto {
  return {
    id: row.id,
    projectId: row.project_id,
    evaluationReportId: row.evaluation_report_id,
    assetId: row.asset_id,
    generationJobId: row.generation_job_id,
    promptArtifactId: row.prompt_artifact_id,
    status: row.status,
    title: row.title,
    summary: row.summary,
    strategy: row.strategy,
    problemTags: Array.isArray(row.problem_tags) ? row.problem_tags.map(String) : [],
    promptDelta: row.prompt_delta,
    matrixDelta: row.matrix_delta,
    appliedPromptArtifactId: row.applied_prompt_artifact_id,
    metadata: row.metadata,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    appliedAt: row.applied_at?.toISOString() ?? null
  };
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function clampScore(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function averageScore(values: number[]) {
  if (values.length === 0) return 0;
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2));
}

function buildPromptDeltaFromEvaluation(evaluation: EvaluationReportDto): ImprovementPlanPromptDelta {
  const positiveAdditions = uniqueStrings([
    ...evaluation.improvementSuggestions,
    evaluation.scores.briefAlignment < 75 ? "明确作品用途、目标受众和发布平台，保证视觉表达服务 Creative Brief" : "",
    evaluation.scores.visualQuality < 75 ? "提升画面完成度、主体清晰度、光影层次和材质细节" : "",
    evaluation.scores.characterConsistency < 75 ? "强化角色一致性：固定脸型、发型、服装、色彩和关键识别特征" : "",
    evaluation.scores.narrativeClarity < 75 ? "明确镜头景别、主体动作、视觉焦点和前中后景关系" : "",
    evaluation.scores.commercialUsability < 75 ? "按发布场景优化比例、留白、主体大小和移动端可读性" : ""
  ]);
  const negativeAdditions = uniqueStrings([
    ...evaluation.problemTags.map((tag) => `avoid ${tag}`),
    evaluation.scores.visualQuality < 75 ? "avoid low detail, flat lighting, weak focal subject" : "",
    evaluation.scores.characterConsistency < 75 ? "avoid inconsistent face, changed hairstyle, changed outfit" : "",
    evaluation.scores.promptAdherence < 75 ? "avoid conflicting prompt terms, off-brief details" : ""
  ]);
  return {
    positiveAdditions,
    negativeAdditions,
    editSummary: `根据 AI 审稿报告 ${evaluation.id} 派生改稿方案，推荐策略：${evaluation.recommendedStrategy}。`
  };
}

function buildMatrixDeltaFromEvaluation(evaluation: EvaluationReportDto): ImprovementPlanMatrixDelta {
  return {
    visualLanguage: {
      composition: evaluation.scores.narrativeClarity < 75 ? ["明确主体位置、视觉焦点和前中后景关系"] : [],
      lighting: evaluation.scores.visualQuality < 75 ? ["强化主光方向、明暗层次和材质高光"] : [],
      camera: evaluation.scores.narrativeClarity < 75 ? ["补充景别、视角和镜头意图"] : [],
      texture: evaluation.scores.visualQuality < 75 ? ["提高材质、边缘和关键细节完成度"] : []
    },
    characterDetail: {
      consistency: evaluation.scores.characterConsistency < 75 ? ["固定角色脸型、发型、服装、色彩和关键识别特征"] : [],
      microExpression: evaluation.scores.characterConsistency < 75 ? ["补充稳定的眼神、表情基调和微表情"] : [],
      action: evaluation.scores.narrativeClarity < 75 ? ["明确主体动作方向和叙事动作"] : []
    },
    narrativeSymbol: {
      themeKeywords: evaluation.scores.briefAlignment < 75 ? ["回扣作品用途、受众和发布场景"] : [],
      emotionArc: evaluation.scores.narrativeClarity < 75 ? ["补充情绪变化和画面叙事重点"] : []
    },
    negative: {
      avoid: evaluation.problemTags,
      qualityRisks: evaluation.scores.visualQuality < 75 ? ["画面完成度不足", "主体不清晰", "光影层次弱"] : [],
      platformRisks: evaluation.scores.commercialUsability < 75 ? ["发布场景适配不足", "移动端可读性不足"] : []
    }
  };
}

function buildImprovementPlanSummary(evaluation: EvaluationReportDto) {
  return [
    `综合评分 ${Math.round(evaluation.scoreOverall)}。`,
    evaluation.problemTags.length > 0 ? `重点问题：${evaluation.problemTags.join("、")}。` : "未发现阻塞级问题。",
    evaluation.improvementSuggestions[0] ? `首要建议：${evaluation.improvementSuggestions[0]}` : ""
  ]
    .filter(Boolean)
    .join(" ");
}

async function createImprovedPromptArtifactFromPlan(
  source: PromptArtifactDto,
  plan: ImprovementPlanDto
): Promise<PromptArtifactDto> {
  const sourceSpec = ImagePromptSpecSchema.safeParse(source.promptJson);
  const positivePrompt = uniqueStrings([
    source.positivePrompt ?? (sourceSpec.success ? sourceSpec.data.positive_prompt : ""),
    ...plan.promptDelta.positiveAdditions
  ]).join(", ");
  const negativePrompt = uniqueStrings([
    source.negativePrompt ?? (sourceSpec.success ? sourceSpec.data.negative_prompt ?? "" : ""),
    ...plan.promptDelta.negativeAdditions
  ]).join(", ");
  const promptJson = sourceSpec.success
    ? {
        ...sourceSpec.data,
        positive_prompt: positivePrompt,
        negative_prompt: negativePrompt,
        parameters: {
          ...sourceSpec.data.parameters,
          source_prompt_artifact_id: source.id,
          improvement_plan_id: plan.id,
          evaluation_report_id: plan.evaluationReportId,
          matrix_delta: plan.matrixDelta
        },
        explanation: {
          ...sourceSpec.data.explanation,
          zh: plan.promptDelta.editSummary
        }
      }
    : {
        type: source.type,
        positive_prompt: positivePrompt,
        negative_prompt: negativePrompt,
        source_prompt_artifact_id: source.id,
        improvement_plan_id: plan.id,
        evaluation_report_id: plan.evaluationReportId
      };

  return createGenericPromptArtifact({
    projectId: source.projectId,
    tagSetId: source.tagSetId,
    type: source.type,
    targetProvider: source.targetProvider,
    targetModel: source.targetModel,
    title: `${source.title ?? "Prompt"} · AI 改稿`,
    positivePrompt,
    negativePrompt,
    promptJson,
    parameters: {
      ...source.parameters,
      source_prompt_artifact_id: source.id,
      improvement_plan_id: plan.id,
      evaluation_report_id: plan.evaluationReportId,
      matrix_delta: plan.matrixDelta
    },
    compilerVersion: "improvement_plan_prompt_v1",
    createdBy: "system"
  });
}

function mergeMatrixDelta(current: unknown, delta: ImprovementPlanMatrixDelta): CreativeDetailMatrix {
  const base = CreativeDetailMatrixSchema.safeParse(current);
  const matrix = base.success ? structuredClone(base.data) : createEmptyCreativeDetailMatrix();
  appendMatrixValues(matrix.visualLanguage.composition, delta.visualLanguage?.composition);
  appendMatrixValues(matrix.visualLanguage.lighting, delta.visualLanguage?.lighting);
  appendMatrixValues(matrix.visualLanguage.camera, delta.visualLanguage?.camera);
  appendMatrixValues(matrix.visualLanguage.texture, delta.visualLanguage?.texture);
  appendMatrixValues(matrix.characterDetail.consistency, delta.characterDetail?.consistency);
  appendMatrixValues(matrix.characterDetail.microExpression, delta.characterDetail?.microExpression);
  appendMatrixValues(matrix.characterDetail.action, delta.characterDetail?.action);
  appendMatrixValues(matrix.narrativeSymbol.themeKeywords, delta.narrativeSymbol?.themeKeywords);
  appendMatrixValues(matrix.narrativeSymbol.emotionArc, delta.narrativeSymbol?.emotionArc);
  appendMatrixValues(matrix.negative.avoid, delta.negative?.avoid);
  appendMatrixValues(matrix.negative.qualityRisks, delta.negative?.qualityRisks);
  appendMatrixValues(matrix.negative.platformRisks, delta.negative?.platformRisks);
  return matrix;
}

function appendMatrixValues(target: string[], values?: string[]) {
  if (!values) return;
  for (const value of values) {
    const trimmed = value.trim();
    if (trimmed && !target.includes(trimmed)) target.push(trimmed);
  }
}

function createEmptyCreativeDetailMatrix(): CreativeDetailMatrix {
  return {
    version: "v1",
    detailLevel: "controlled",
    subject: { identity: [], bodyLanguage: [], expression: [], relationship: [], notes: "" },
    scene: { location: [], seasonWeather: [], atmosphere: [], spatialLayers: [], notes: "" },
    visualLanguage: { composition: [], lighting: [], colorPalette: [], camera: [], texture: [], notes: "" },
    characterDetail: { wardrobe: [], makeupHair: [], microExpression: [], action: [], consistency: [], notes: "" },
    narrativeSymbol: { metaphor: [], props: [], emotionArc: [], themeKeywords: [], notes: "" },
    negative: { avoid: [], qualityRisks: [], platformRisks: [], notes: "" }
  };
}

function sourcePromptIdsForPromptArtifact(promptArtifact: PromptArtifactDto): string[] {
  return uniqueStrings([
    readStringField(promptArtifact.parameters, "source_prompt_artifact_id"),
    readStringField(promptArtifact.parameters, "rollback_from_prompt_artifact_id"),
    readStringField(promptArtifact.promptJson, "source_prompt_artifact_id"),
    readStringField(promptArtifact.promptJson, "rollback_from_prompt_artifact_id"),
    readNestedStringField(promptArtifact.promptJson, ["director_brief", "source_prompt_artifact_id"]),
    readNestedStringField(promptArtifact.promptJson, ["metadata", "source_prompt_artifact_id"])
  ]);
}

function sourceAssetIdsForPromptArtifact(promptArtifact: PromptArtifactDto): string[] {
  return uniqueStrings([
    readStringField(promptArtifact.parameters, "source_asset_id"),
    readStringField(promptArtifact.promptJson, "source_asset_id"),
    readNestedStringField(promptArtifact.promptJson, ["metadata", "source_asset_id"])
  ]);
}

function sourcePromptIdsForGenerationBatch(batch: GenerationBatchDto): string[] {
  const itemPromptIds = Array.isArray(batch.requestPayload.items)
    ? batch.requestPayload.items.flatMap((item) => readStringField(item, "promptArtifactId"))
    : [];
  return uniqueStrings([
    readStringField(batch.requestPayload, "promptArtifactId"),
    readStringField(batch.requestPayload, "basePromptArtifactId"),
    readStringField(batch.metadata, "promptArtifactId"),
    readStringField(batch.metadata, "basePromptArtifactId"),
    ...itemPromptIds
  ]);
}

function readStringField(input: unknown, key: string): string {
  if (!isRecord(input)) return "";
  const value = input[key];
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

function readNestedStringField(input: unknown, path: string[]): string {
  let current: unknown = input;
  for (const key of path) {
    if (!isRecord(current)) return "";
    current = current[key];
  }
  return typeof current === "string" && current.trim() ? current.trim() : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
