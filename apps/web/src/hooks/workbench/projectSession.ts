import { IntentAnalysisSchema, type IntentAnalysis } from "@rdgcs/core";

import { getJson, postJson } from "../../api/http";
import type {
  ActiveView,
  AssetDto,
  GenerationBatchDto,
  GenerationJobDto,
  IntentSessionDto,
  ProjectDto,
  PromptArtifactDto,
  QueueSummaryDto,
  TagSetDto,
  WorkflowStartInput
} from "../../types";

export type WorkbenchSeed = {
  project: Pick<ProjectDto, "id" | "type" | "title">;
  analysis: IntentAnalysis;
  tagDraft?: Record<string, string[]>;
  tagSet: TagSetDto | null;
  promptArtifact: PromptArtifactDto | null;
  promptHistory?: PromptArtifactDto[];
};

export type WorkflowProjectSession = {
  normalizedRawInput: string;
  project: ProjectDto;
  intentSession: IntentSessionDto;
  analysis: IntentAnalysis;
};

export type ProjectSnapshot = {
  project: ProjectDto;
  intentSession: IntentSessionDto | null;
  tagSet: TagSetDto | null;
  tagDraft: Record<string, string[]>;
  promptArtifact: PromptArtifactDto | null;
  promptHistory: PromptArtifactDto[];
  assets: AssetDto[];
  jobs: GenerationJobDto[];
  batches: GenerationBatchDto[];
  queueSummary: QueueSummaryDto;
  favoriteAssetId: string | null;
};

export async function createWorkflowProject(input: WorkflowStartInput, currentRawInput: string) {
  const workflowInput = input.rawInput ?? currentRawInput;
  const normalizedRawInput = workflowInput.trim();
  if (!normalizedRawInput) return null;

  if (input.creationMode === "manual") {
    const projectType = input.contentType ?? "image";
    const analysis = buildManualIntentAnalysis(normalizedRawInput, projectType);
    const project = await createProjectRecord(input, currentRawInput, projectType);
    const sessionResponse = await createPreAnalyzedIntentSession(
      project.id,
      normalizedRawInput,
      projectType,
      analysis,
      input.creativeBackground,
      input.creativeVisualRole
    );

    return {
      normalizedRawInput,
      project,
      intentSession: sessionResponse.intentSession,
      analysis: sessionResponse.analysis
    } satisfies WorkflowProjectSession;
  }

  const firstAnalysis = await analyzeIntentWithClientFallback(
    normalizedRawInput,
    input.contentType,
    input.creativeBackground,
    input.creativeVisualRole
  );
  const projectType = input.contentType ?? firstAnalysis.content_type;
  const project = await createProjectRecord(input, currentRawInput, projectType);
  const sessionResponse = await createPreAnalyzedIntentSession(
    project.id,
    normalizedRawInput,
    projectType,
    {
      ...firstAnalysis,
      content_type: projectType
    },
    input.creativeBackground,
    input.creativeVisualRole
  );

  return {
    normalizedRawInput,
    project,
    intentSession: sessionResponse.intentSession,
    analysis: sessionResponse.analysis
  } satisfies WorkflowProjectSession;
}

async function analyzeIntentWithClientFallback(
  rawInput: string,
  contentType?: ProjectDto["type"],
  creativeBackground?: WorkflowStartInput["creativeBackground"],
  creativeVisualRole?: WorkflowStartInput["creativeVisualRole"]
) {
  try {
    return await postJson<IntentAnalysis>(
      "/api/intent/analyze",
      {
        rawInput,
        contentType,
        creativeBackground,
        creativeVisualRole
      },
      { timeoutMs: 20000 }
    );
  } catch {
    return buildManualIntentAnalysis(rawInput, contentType ?? "image");
  }
}

async function createProjectRecord(
  input: WorkflowStartInput,
  currentRawInput: string,
  projectType: ProjectDto["type"]
) {
  return postJson<ProjectDto>("/api/projects", {
    type: projectType,
    title: input.projectTitle?.trim() || makeProjectTitle(input.rawInput ?? currentRawInput),
    description: input.projectDescription?.trim() || undefined,
    metadata: {
      source: "rdgcs-workbench",
      creationMode: input.creationMode ?? "ai",
      creativeProfile: input.creativeProfile,
      creativeBackground: input.creativeBackground,
      creativeVisualRole: input.creativeVisualRole
    }
  });
}

function createPreAnalyzedIntentSession(
  projectId: string,
  normalizedRawInput: string,
  projectType: ProjectDto["type"],
  analysis: IntentAnalysis,
  creativeBackground?: WorkflowStartInput["creativeBackground"],
  creativeVisualRole?: WorkflowStartInput["creativeVisualRole"]
) {
  return postJson<{
    intentSession: IntentSessionDto;
    analysis: IntentAnalysis;
  }>(`/api/projects/${projectId}/intent-sessions`, {
    rawInput: normalizedRawInput,
    contentType: projectType,
    creativeBackground,
    creativeVisualRole,
    analysis
  });
}

function buildManualIntentAnalysis(rawInput: string, contentType: ProjectDto["type"]): IntentAnalysis {
  return {
    content_type: contentType,
    user_goal: "manual project creation",
    intent_summary: rawInput,
    known_fields: [],
    missing_fields:
      contentType === "image"
        ? ["subject", "scene", "style", "composition", "lighting", "camera", "aspect_ratio"]
        : ["subject", "scene", "style", "duration", "shot_count"],
    suggested_tags: {},
    suggested_questions: [],
    confidence: 1
  };
}

export async function loadProjectSnapshot(projectId: string) {
  const [
    project,
    intentSessionsResponse,
    tagSetsResponse,
    assetsResponse,
    promptsResponse,
    jobsResponse,
    batchesResponse,
    queueSummaryResponse
  ] = await Promise.all([
    getJson<ProjectDto>(`/api/projects/${projectId}`),
    getJson<{ items: IntentSessionDto[] }>(`/api/projects/${projectId}/intent-sessions`),
    getJson<{ items: TagSetDto[] }>(`/api/projects/${projectId}/tag-sets`),
    getJson<{ items: AssetDto[] }>(`/api/projects/${projectId}/assets`),
    getJson<{ items: PromptArtifactDto[] }>(`/api/projects/${projectId}/prompts`),
    getJson<{ items: GenerationJobDto[] }>(`/api/projects/${projectId}/generation-jobs`),
    getJson<{ items: GenerationBatchDto[] }>(`/api/projects/${projectId}/generation-batches`),
    getJson<{ summary: QueueSummaryDto }>(`/api/projects/${projectId}/queue/summary`)
  ]);

  const tagSet = tagSetsResponse.items.find((item) => item.confirmedByUser) ?? tagSetsResponse.items[0] ?? null;
  return {
    project,
    intentSession: intentSessionsResponse.items[0] ?? null,
    tagSet,
    tagDraft: tagSet?.tags ?? {},
    promptArtifact: promptsResponse.items[0] ?? null,
    promptHistory: promptsResponse.items,
    assets: assetsResponse.items,
    jobs: jobsResponse.items,
    batches: batchesResponse.items,
    queueSummary: queueSummaryResponse.summary,
    favoriteAssetId: assetsResponse.items.find((asset) => asset.isFavorite)?.id ?? null
  } satisfies ProjectSnapshot;
}

export function makeProjectTitle(rawInput: string) {
  const cleaned = rawInput.trim().replace(/\s+/g, " ");
  return cleaned.length > 24 ? `${cleaned.slice(0, 24)}...` : cleaned || "Untitled Project";
}

export function viewForProjectType(type: ProjectDto["type"]): ActiveView {
  if (type === "video") return "video";
  if (type === "short_drama") return "shortDrama";
  return "image";
}

export function readWorkbenchSeed() {
  const storageKey = "rdgcsWorkbenchSeed";

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    window.localStorage.removeItem(storageKey);

    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || !isRecord(parsed.project)) return null;

    const projectType: ProjectDto["type"] =
      parsed.project.type === "video" || parsed.project.type === "short_drama" || parsed.project.type === "image"
        ? parsed.project.type
        : "image";
    const project = {
      id: typeof parsed.project.id === "string" ? parsed.project.id : "",
      type: projectType,
      title: typeof parsed.project.title === "string" ? parsed.project.title : "UI Smoke Project"
    };
    if (!project.id) return null;

    const analysis = IntentAnalysisSchema.parse(parsed.analysis);
    const tagDraft = isRecord(parsed.tagDraft) ? normalizeTagDraft(parsed.tagDraft) : undefined;
    const tagSet = readSeedTagSet(parsed.tagSet);
    const promptArtifact = readSeedPromptArtifact(parsed.promptArtifact);
    const promptHistory = Array.isArray(parsed.promptHistory)
      ? parsed.promptHistory.map(readSeedPromptArtifact).filter((item): item is PromptArtifactDto => Boolean(item))
      : undefined;
    return { project, analysis, tagDraft, tagSet, promptArtifact, promptHistory } satisfies WorkbenchSeed;
  } catch {
    return null;
  }
}

function readSeedTagSet(input: unknown): TagSetDto | null {
  if (!isRecord(input) || typeof input.id !== "string" || typeof input.projectId !== "string") return null;
  return {
    id: input.id,
    projectId: input.projectId,
    intentSessionId: typeof input.intentSessionId === "string" ? input.intentSessionId : null,
    version: typeof input.version === "number" ? input.version : 1,
    name: typeof input.name === "string" ? input.name : null,
    tags: isRecord(input.tags) ? normalizeTagDraft(input.tags) : {},
    missingFields: Array.isArray(input.missingFields)
      ? input.missingFields.filter((item): item is string => typeof item === "string")
      : [],
    confirmedByUser: Boolean(input.confirmedByUser)
  };
}

function readSeedPromptArtifact(input: unknown): PromptArtifactDto | null {
  if (!isRecord(input) || typeof input.id !== "string") return null;
  return {
    id: input.id,
    title: typeof input.title === "string" ? input.title : null,
    version: typeof input.version === "number" ? input.version : 1,
    tagSetId: typeof input.tagSetId === "string" ? input.tagSetId : null,
    targetProvider: typeof input.targetProvider === "string" ? input.targetProvider : null,
    targetModel: typeof input.targetModel === "string" ? input.targetModel : null,
    positivePrompt: typeof input.positivePrompt === "string" ? input.positivePrompt : null,
    negativePrompt: typeof input.negativePrompt === "string" ? input.negativePrompt : null,
    parameters: isRecord(input.parameters) ? input.parameters : {},
    promptJson: isRecord(input.promptJson) ? input.promptJson : {},
    createdAt: typeof input.createdAt === "string" ? input.createdAt : new Date().toISOString()
  };
}

function normalizeTagDraft(input: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => [
      key,
      Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
    ])
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
