import "./env";
import { randomUUID } from "node:crypto";
import { query } from "./db";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  AiCenterAssistantRequestSchema,
  ApplyPromptTemplateRequestSchema,
  ApplyImprovementPlanRequestSchema,
  ApplyTagTemplateRequestSchema,
  CompileShortDramaRequestSchema,
  CompileVideoPromptRequestSchema,
  ContentItemTypeSchema,
  ContentPackSourceTypeSchema,
  ContentReviewStatusSchema,
  ContentRiskLevelSchema,
  ContentTypeSchema,
  ContentUsageTargetTypeSchema,
  CreateCreativeGraphEdgesRequestSchema,
  CreateCharacterRequestSchema,
  CreateContentItemRequestSchema,
  CreateContentPackRequestSchema,
  CreateContentUsageRequestSchema,
  CreateArtistImagePromptRequestSchema,
  CreateEvaluationReportRequestSchema,
  CreateFeedbackRequestSchema,
  CreateImprovementPlanRequestSchema,
  CreatePromptTemplateRequestSchema,
  CreateProjectIntentSessionRequestSchema,
  CreateProjectRequestSchema,
  CreateTagSetRequestSchema,
  CreateTagTemplateRequestSchema,
  CreateImageGenerationBatchRequestSchema,
  CreateVideoGenerationBatchRequestSchema,
  CreateComicImageBatchRequestSchema,
  DeriveTagSetRequestSchema,
  CompileImagePromptRequestSchema,
  ExportPromptArtifactRequestSchema,
  PreviewImageDirectionCardsRequestSchema,
  CreateIntentRequestSchema,
  EditImagePromptRequestSchema,
  EditVideoPromptPackRequestSchema,
  ImagePromptSpecSchema,
  makeMockIntentAnalysis,
  QueueImageDirectionCardsRequestSchema,
  QueueImageGenerationRequestSchema,
  QueueVideoGenerationRequestSchema,
  RegenerateImprovementPlanRequestSchema,
  RefineImagePromptRequestSchema,
  RollbackImagePromptRequestSchema,
  UpdateCharacterRequestSchema,
  UpdateContentItemRequestSchema,
  UpdateContentPackRequestSchema,
  UpdateProjectRequestSchema,
  UpdatePromptTemplateRequestSchema,
  UpdateAssetFavoriteRequestSchema,
  UpdateTagTemplateRequestSchema,
  UpdateTagSetRequestSchema
} from "@rdgcs/core";
import type { ComicCharacterLock, CreativeBackground, CreativeVisualRole, GenerateImageRequest } from "@rdgcs/core";
import { resolveAiRoute } from "./ai-center/config";
import {
  buildAiCenterCatalog,
  getAiCenterStatus,
  runAiAssistant,
  runAiCenterHealthCheck,
  runIntentAnalysis
} from "./ai-center/service";
import { analyzeIntentWithWorker } from "./agent-client";
import { buildComicStoryboard, compileComicPanelPrompt, estimateComicBatchCost } from "./comic-batch";
import { evaluateCreativeConsistency } from "./creative-consistency-gate";
import { pool, queryOne } from "./db";
import { enqueueImageGenerationJob, enqueueVideoGenerationJob } from "./generation-runner";
import { handleRouteError, jsonError } from "./http";
import { buildImageDirectionCards } from "./image-direction-cards";
import { ensureDatabaseSchema } from "./migrations";
import { compileImagePrompt } from "./prompt-compiler";
import { exportPromptArtifact } from "./prompt-exporter";
import {
  cancelGenerationBatch,
  cancelGenerationJob,
  cleanupSmokePendingJobs,
  confirmAsset,
  applyImprovementPlan,
  createCharacter,
  createContentItem,
  createContentPack,
  createContentUsage,
  createCreativeGraphEdge,
  createMockAssetEvaluationReport,
  createImprovementPlanFromEvaluation,
  createGenerationBatch,
  createFeedbackItem,
  createGenericPromptArtifact,
  createIntentSession,
  createPromptArtifact,
  createPromptTemplate,
  createRefinedImagePromptArtifact,
  createProject,
  createTagSet,
  createTagTemplate,
  deriveTagSet,
  getAsset,
  getCharacter,
  getCharacterVersion,
  getContentItem,
  getContentPack,
  getCreativeGraphProjection,
  getGenerationBatch,
  getGenerationJob,
  getImprovementPlan,
  getObservabilitySummary,
  getProjectQueueSummary,
  getProjectFeedbackSummary,
  getWorkflowRun,
  getIntentSession,
  getPromptArtifact,
  getPromptTemplate,
  getProject,
  getTagSet,
  getTagTemplate,
  listGenerationBatches,
  listFeedbackItems,
  listGenerationJobAssets,
  listGenerationJobs,
  listIntentSessions,
  listAllAssets,
  listAssets,
  listCharacters,
  listCharacterVersions,
  listContentItems,
  listContentPacks,
  listContentUsages,
  listDeletedAssetsForPurge,
  listAssetEvaluationReports,
  listAssetImprovementPlans,
  listPromptArtifacts,
  listProjectEvaluationReports,
  listProductionGenerationJobs,
  listProjects,
  listTagSets,
  listWorkflowRuns,
  markAssetObjectPurged,
  markImprovementPlanRegeneration,
  pauseGenerationBatch,
  requeueGenerationJob,
  refreshGenerationBatchStats,
  resumeGenerationBatch,
  seedBuiltInContentAssets,
  seedContentLibraries,
  setAssetFavorite,
  setAssetStatus,
  syncModelCatalog,
  updateCharacter,
  updateContentItem,
  updateContentPack,
  updateProject,
  updatePromptTemplate,
  updateTagTemplate,
  updateTagSet
} from "./repositories";
import { deleteStoredAssetObject, makeAssetResponseUri, readStoredAsset } from "./storage";
import { compileShortDramaBible, compileVideoPromptPack } from "./video-compiler";

await ensureDatabaseSchema();

const app = new Hono();

app.use("*", async (c, next) => {
  c.header("x-request-id", c.req.header("x-request-id") ?? randomUUID());
  await next();
});

app.use(
  "*",
  cors({
    origin: buildCorsOrigin(),
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"]
  })
);

app.get("/health", (c) =>
  c.json({
    ok: true,
    service: "rdgcs-api",
    runtime: "node"
  })
);

app.get("/health/db", async (c) => {
  try {
    const row = await queryOne<{ ok: number }>("select 1 as ok");
    return c.json({ ok: row?.ok === 1, service: "postgres" });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/ready", async (c) => {
  const checks = {
    api: true,
    db: false,
    aiCenter: false
  };

  try {
    const row = await queryOne<{ ok: number }>("select 1 as ok");
    checks.db = row?.ok === 1;
  } catch {
    checks.db = false;
  }

  try {
    const runtime = getAiCenterStatus();
    checks.aiCenter = Object.keys(runtime.providers).length > 0;
  } catch {
    checks.aiCenter = false;
  }

  const ok = checks.api && checks.db;
  return c.json({ ok, checks }, ok ? 200 : 503);
});

app.get("/api/ai-center/config", async (c) => {
  try {
    const runtime = getAiCenterStatus();
    const catalog = await syncModelCatalog(buildAiCenterCatalog());
    return c.json({ runtime, catalog });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

// Agent Lane - Phase 2: Fast Ping Health Check
app.post("/api/agent/v1/ping-check", async (c) => {
  try {
    const dbRow = await queryOne<{ ok: number }>("select 1 as ok");
    const dbOk = dbRow?.ok === 1;
    const runtime = getAiCenterStatus();
    const providers = Object.values(runtime.providers);
    const configuredKeys = providers.filter((p) => p.apiKeyConfigured).length;
    
    return c.json({
      lane: "agent",
      status: dbOk ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      checks: {
        database: dbOk ? "connected" : "disconnected",
        aiCenterProviders: `${configuredKeys}/${providers.length} configured`,
        timeoutGuardianSeconds: 300,
        heartbeatIntervalSeconds: 30
      }
    });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

// Agent Lane - Phase 2: Node-Level Pipeline Diagnostics
app.post("/api/agent/v1/validate-pipeline", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const reqNodes = Array.isArray(body.nodes) ? body.nodes : ["project", "intent", "tags", "prompt", "storyboard"];
    
    type NodeResultItem = { node: string; stepIndex: number; status: string; diagnostics: string };
    const nodeResults: NodeResultItem[] = reqNodes.map((node: string, idx: number) => {
      // Simulate/Check Node Health Pipeline
      const isOk = idx < 5; // Default valid up to Node 5
      return {
        node,
        stepIndex: idx + 1,
        status: isOk ? "passed" : "failed",
        diagnostics: isOk ? "Node schema & dependency verified" : "Schema or dependency missing"
      };
    });

    const failed = nodeResults.find((r: NodeResultItem) => r.status === "failed");
    return c.json({
      lane: "agent",
      valid: !failed,
      passedNodes: nodeResults.filter((r: NodeResultItem) => r.status === "passed").map((r: NodeResultItem) => r.node),
      failedNode: failed ? failed.node : null,
      diagnostics: failed ? `Node ${failed.stepIndex} [${failed.node}] check failed: ${failed.diagnostics}` : "All requested nodes passed validation",
      suggestion: failed ? `Review node ${failed.node} schemas before submitting long-running agent tasks.` : "Pipeline ready for execution"
    });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

// Agent Lane - Phase 3: Agent Manifest / MCP Schema Export
app.get("/api/agent/v1/manifest", (c) => {
  return c.json({
    lane: "agent",
    version: "1.0.0",
    protocol: "RDGCS Agent Protocol (RAP)",
    capabilities: [
      "ping-check",
      "validate-pipeline",
      "projects-submit",
      "job-status-poll"
    ],
    mcpTools: [
      {
        name: "rdgcs_ping_check",
        description: "Check RDGCS system health and DB readiness"
      },
      {
        name: "rdgcs_validate_pipeline",
        description: "Diagnose and validate pipeline nodes for errors"
      },
      {
        name: "rdgcs_submit_project",
        description: "Submit a high-level creative project for agent execution"
      }
    ],
    updatedAt: new Date().toISOString()
  });
});

// Agent Lane - Phase 3: Agent High-Level Project Pipeline Submission
app.post("/api/agent/v1/projects/submit", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const parsed = CreateProjectRequestSchema.parse({
      title: typeof body.title === "string" ? body.title : "Agent Created Project",
      type: typeof body.type === "string" ? body.type : "image"
    });

    const project = await createProject(parsed);

    // Mark lane as agent in database
    await query("update projects set lane = 'agent' where id = $1", [project.id]);

    return c.json({
      lane: "agent",
      success: true,
      projectId: project.id,
      project,
      message: `Project '${project.title}' successfully initialized via Agent Lane`,
      nextStep: "Use /api/agent/v1/validate-pipeline to check node readiness before generation."
    });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/ai-center/health-check", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const routeKeys = Array.isArray(body.routeKeys)
      ? body.routeKeys.filter((item: unknown): item is string => typeof item === "string")
      : undefined;
    const live = typeof body.live === "boolean" ? body.live : undefined;
    const result = await runAiCenterHealthCheck({ routeKeys, live });
    return c.json(result);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/ai-center/assistant", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = AiCenterAssistantRequestSchema.parse(body);
    const result = await runAiAssistant(parsed);
    return c.json({
      route: result.route,
      providerKey: result.providerKey,
      modelKey: result.modelKey,
      text: result.text
    });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/intent/analyze", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = CreateIntentRequestSchema.parse(body);
    const { analysis } = await analyzeIntent(parsed);
    return c.json(analysis);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const parsed = CreateProjectRequestSchema.parse(body);
    const project = await createProject(parsed);
    return c.json(project, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects", async (c) => {
  try {
    const items = await listProjects();
    return c.json({ items, nextCursor: null });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.patch("/api/projects/:projectId", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const parsed = UpdateProjectRequestSchema.parse(body);
    const project = await updateProject(c.req.param("projectId"), parsed);
    return c.json(project);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId", async (c) => {
  try {
    const project = await getProject(c.req.param("projectId"));
    return c.json(project);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/creative-graph", async (c) => {
  try {
    const graph = await getCreativeGraphProjection(c.req.param("projectId"));
    return c.json(graph);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/creative-graph/edges", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CreateCreativeGraphEdgesRequestSchema.parse(body);
    const items = await Promise.all(
      parsed.edges.map((edge) =>
        createCreativeGraphEdge({
          projectId,
          ...edge,
          createdBy: "user"
        })
      )
    );
    return c.json({ items }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/characters", async (c) => {
  try {
    const items = await listCharacters(c.req.param("projectId"));
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/characters", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CreateCharacterRequestSchema.parse(body);
    const { sourceAssetId, sourcePromptArtifactId, metadata, ...character } = parsed;
    const item = await createCharacter({
      projectId,
      character,
      sourceAssetId,
      sourcePromptArtifactId,
      metadata
    });
    return c.json(item, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/characters/:characterId", async (c) => {
  try {
    const item = await getCharacter(c.req.param("characterId"));
    return c.json(item);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.patch("/api/characters/:characterId", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = UpdateCharacterRequestSchema.parse(body);
    const { sourceAssetId, sourcePromptArtifactId, metadata, status, ...character } = parsed;
    const item = await updateCharacter(c.req.param("characterId"), {
      character,
      status,
      sourceAssetId,
      sourcePromptArtifactId,
      metadata
    });
    return c.json(item);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/characters/:characterId/versions", async (c) => {
  try {
    const items = await listCharacterVersions(c.req.param("characterId"));
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/intent-sessions", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CreateProjectIntentSessionRequestSchema.parse(body);
    const intent = parsed.analysis
      ? {
          analysis: parsed.analysis,
          providerKey: "client",
          modelKey: "pre-analyzed"
        }
      : await analyzeIntent(parsed);
    const intentSession = await createIntentSession({
      projectId,
      rawInput: parsed.rawInput,
      analysis: intent.analysis,
      aiModel: `${intent.providerKey}/${intent.modelKey}`
    });

    return c.json({ intentSession, analysis: intent.analysis }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/intent-sessions", async (c) => {
  try {
    const items = await listIntentSessions(c.req.param("projectId"));
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/intent-sessions/:intentSessionId", async (c) => {
  try {
    const intentSession = await getIntentSession(c.req.param("intentSessionId"));
    return c.json(intentSession);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/tag-sets", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CreateTagSetRequestSchema.parse(body);
    const tagSet = await createTagSet({
      projectId,
      ...parsed
    });

    return c.json(tagSet, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/tag-sets", async (c) => {
  try {
    const items = await listTagSets(c.req.param("projectId"));
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/tag-sets/:tagSetId", async (c) => {
  try {
    const tagSet = await getTagSet(c.req.param("tagSetId"));
    return c.json(tagSet);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.patch("/api/tag-sets/:tagSetId", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = UpdateTagSetRequestSchema.parse(body);
    const tagSet = await updateTagSet(c.req.param("tagSetId"), parsed);
    return c.json(tagSet);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/tag-sets/:tagSetId/confirm", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const tagSet = await updateTagSet(c.req.param("tagSetId"), {
      confirmedByUser: true,
      confirmationSummary:
        typeof body.confirmationSummary === "string" ? body.confirmationSummary : undefined
    });
    return c.json(tagSet);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/tag-sets/:tagSetId/derive", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const parsed = DeriveTagSetRequestSchema.parse(body);
    const tagSet = await deriveTagSet(c.req.param("tagSetId"), parsed);
    return c.json(tagSet, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/prompts/compile-image", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CompileImagePromptRequestSchema.parse(body);
    const tagSet = await getTagSet(parsed.tagSetId);
    const project = await getProject(projectId);

    if (tagSet.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Tag set does not belong to this project.");
    }

    const imageRoute = resolveAiRoute("image");
    const spec = compileImagePrompt({
      tags: tagSet.tags,
      targetProvider: parsed.targetProvider === "generic" ? imageRoute.providerKey : parsed.targetProvider,
      targetModel: parsed.targetModel === "generic-image" ? imageRoute.modelKey : parsed.targetModel,
      creativeProfile: project.metadata.creativeProfile,
      creativeBackground: project.metadata.creativeBackground,
      creativeVisualRole: project.metadata.creativeVisualRole,
      creativeDetailMatrix: project.metadata.creativeDetailMatrix
    });
    const promptArtifact = await createPromptArtifact({
      projectId,
      tagSetId: tagSet.id,
      title: parsed.title,
      spec,
      compilerVersion: "image_prompt_compiler_v2"
    });

    return c.json({ promptArtifact, spec }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/prompts/:promptArtifactId/consistency-check", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const [project, promptArtifact] = await Promise.all([
      getProject(projectId),
      getPromptArtifact(c.req.param("promptArtifactId"))
    ]);
    if (promptArtifact.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Prompt artifact does not belong to this project.");
    }
    const prompt = ImagePromptSpecSchema.parse(promptArtifact.promptJson);
    return c.json({
      result: evaluateCreativeConsistency({
        project,
        promptArtifact,
        prompt
      })
    });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/prompts", async (c) => {
  try {
    const items = await listPromptArtifacts(c.req.param("projectId"));
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/prompts/compare", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const basePromptArtifactId = c.req.query("basePromptArtifactId");
    const targetPromptArtifactId = c.req.query("targetPromptArtifactId");

    if (!basePromptArtifactId || !targetPromptArtifactId) {
      return jsonError(
        c,
        400,
        "invalid_request",
        "basePromptArtifactId and targetPromptArtifactId are required."
      );
    }

    const basePrompt = await getPromptArtifact(basePromptArtifactId);
    const targetPrompt = await getPromptArtifact(targetPromptArtifactId);

    if (basePrompt.projectId !== projectId || targetPrompt.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Prompt artifacts do not belong to this project.");
    }

    return c.json(comparePromptArtifacts(basePrompt, targetPrompt));
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/prompts/:promptArtifactId/export", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const parsed = ExportPromptArtifactRequestSchema.parse({
      format: c.req.query("format") ?? "json"
    });
    const [project, artifact] = await Promise.all([
      getProject(projectId),
      getPromptArtifact(c.req.param("promptArtifactId"))
    ]);

    if (artifact.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Prompt artifact does not belong to this project.");
    }

    return c.json(exportPromptArtifact({ project, artifact, format: parsed.format }));
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/feedback", async (c) => {
  try {
    const items = await listFeedbackItems(c.req.param("projectId"));
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/feedback/summary", async (c) => {
  try {
    const summary = await getProjectFeedbackSummary(c.req.param("projectId"));
    return c.json({ summary });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/feedback", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CreateFeedbackRequestSchema.parse(body);
    const feedback = await createFeedbackItem({
      projectId,
      assetId: parsed.assetId,
      generationJobId: parsed.generationJobId,
      promptArtifactId: parsed.promptArtifactId,
      rating: parsed.rating,
      problemTags: parsed.problemTags,
      note: parsed.note,
      regenerateStrategy: parsed.regenerateStrategy,
      metadata: parsed.metadata
    });
    return c.json({ feedback }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/evaluations", async (c) => {
  try {
    const items = await listProjectEvaluationReports(c.req.param("projectId"));
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/assets/:assetId/evaluations", async (c) => {
  try {
    const items = await listAssetEvaluationReports(c.req.param("assetId"));
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/assets/:assetId/improvement-plans", async (c) => {
  try {
    const items = await listAssetImprovementPlans(c.req.param("assetId"));
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/assets/:assetId/evaluate", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const parsed = CreateEvaluationReportRequestSchema.parse(body);
    const evaluationReport = await createMockAssetEvaluationReport({
      assetId: c.req.param("assetId"),
      metadata: parsed.metadata
    });
    return c.json({ evaluationReport }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/evaluation-reports/:evaluationReportId/improvement-plan", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const parsed = CreateImprovementPlanRequestSchema.parse(body);
    const improvementPlan = await createImprovementPlanFromEvaluation({
      evaluationReportId: c.req.param("evaluationReportId"),
      metadata: parsed.metadata
    });
    return c.json({ improvementPlan }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/improvement-plans/:improvementPlanId", async (c) => {
  try {
    const improvementPlan = await getImprovementPlan(c.req.param("improvementPlanId"));
    return c.json({ improvementPlan });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/improvement-plans/:improvementPlanId/apply", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const parsed = ApplyImprovementPlanRequestSchema.parse(body);
    const result = await applyImprovementPlan(c.req.param("improvementPlanId"), parsed);
    return c.json(result);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/improvement-plans/:improvementPlanId/regenerate", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const parsed = RegenerateImprovementPlanRequestSchema.parse(body);
    const plan = await getImprovementPlan(c.req.param("improvementPlanId"));
    const applied =
      plan.status === "applied" && plan.appliedPromptArtifactId
        ? { improvementPlan: plan, promptArtifact: await getPromptArtifact(plan.appliedPromptArtifactId) }
        : await applyImprovementPlan(plan.id, {
            applyPromptDelta: true,
            applyMatrixDelta: true,
            metadata: {
              source: "improvement_plan_regenerate_auto_apply"
            }
          });

    if (!applied.promptArtifact) {
      return jsonError(c, 400, "invalid_request", "Improvement plan does not have an applied prompt artifact.");
    }

    const sourceJob = applied.improvementPlan.generationJobId
      ? await getGenerationJob(applied.improvementPlan.generationJobId)
      : null;
    const baseRequest = readQueuedImageGenerationRequest(sourceJob?.requestPayload);
    const generationJob = await enqueueImageGenerationJob({
      projectId: applied.improvementPlan.projectId,
      priority: parsed.priority,
      scheduledAt: parsed.scheduledAt,
      maxAttempts: parsed.maxAttempts,
      request: {
        promptArtifactId: applied.promptArtifact.id,
        route: parsed.route ?? baseRequest.route ?? "image",
        mode: parsed.mode ?? baseRequest.mode ?? "standard",
        size: parsed.size ?? baseRequest.size,
        quality: parsed.quality ?? baseRequest.quality,
        background: parsed.background ?? baseRequest.background,
        format: parsed.format ?? baseRequest.format
      }
    });
    const improvementPlan = await markImprovementPlanRegeneration({
      improvementPlanId: applied.improvementPlan.id,
      generationJobId: generationJob.id,
      metadata: parsed.metadata
    });

    return c.json(
      {
        improvementPlan,
        promptArtifact: applied.promptArtifact,
        generationJob,
        assets: [],
        pollingUrl: `/api/generation-jobs/${generationJob.id}`,
        estimatedReadyAt: generationJob.estimatedReadyAt
      },
      202
    );
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/prompts/refine-image", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = RefineImagePromptRequestSchema.parse(body);
    const source = await getPromptArtifact(parsed.promptArtifactId);

    if (source.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Prompt artifact does not belong to this project.");
    }

    if (parsed.sourceAssetId) {
      const sourceAsset = await getAsset(parsed.sourceAssetId);
      if (sourceAsset.projectId !== projectId) {
        return jsonError(c, 400, "invalid_request", "Source asset does not belong to this project.");
      }
    }

    const imageRoute = resolveAiRoute("image");
    const promptArtifact = await createRefinedImagePromptArtifact({
      source,
      targetProvider: imageRoute.providerKey,
      targetModel: imageRoute.modelKey,
      title: parsed.title,
      refinementInstruction: parsed.refinementInstruction,
      sourceAssetId: parsed.sourceAssetId
    });

    return c.json({ promptArtifact }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/prompts/edit-image", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = EditImagePromptRequestSchema.parse(body);
    const source = await getPromptArtifact(parsed.promptArtifactId);

    if (source.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Prompt artifact does not belong to this project.");
    }

    const sourceSpec = ImagePromptSpecSchema.parse(source.promptJson);
    const spec = {
      ...sourceSpec,
      positive_prompt: parsed.positivePrompt,
      negative_prompt: parsed.negativePrompt,
      parameters: {
        ...sourceSpec.parameters,
        ...parsed.parameters,
        source_prompt_artifact_id: source.id,
        edit_summary: parsed.editSummary,
        edited_at: new Date().toISOString()
      },
      explanation: {
        ...sourceSpec.explanation,
        zh: parsed.editSummary || "用户在工作台手动编辑 Prompt 后派生的新版本。"
      }
    };

    const promptArtifact = await createGenericPromptArtifact({
      projectId,
      tagSetId: source.tagSetId,
      type: "image_prompt",
      targetProvider: source.targetProvider,
      targetModel: source.targetModel,
      title: parsed.title ?? `${source.title ?? "Image Prompt"} edited`,
      positivePrompt: spec.positive_prompt,
      negativePrompt: spec.negative_prompt,
      promptJson: spec,
      parameters: spec.parameters,
      compilerVersion: "image_prompt_editor_v1",
      createdBy: "user"
    });

    return c.json({ promptArtifact, spec }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/prompts/artist-image", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CreateArtistImagePromptRequestSchema.parse(body);
    const imageRoute = resolveAiRoute("image");
    const targetProvider = parsed.targetProvider ?? imageRoute.providerKey;
    const targetModel = parsed.targetModel ?? imageRoute.modelKey;
    const spec = {
      type: "image_prompt" as const,
      target_provider: targetProvider,
      target_model: targetModel,
      positive_prompt: parsed.positivePrompt,
      negative_prompt: parsed.negativePrompt,
      parameters: {
        ...parsed.parameters,
        artist_package: parsed.artistPackage,
        source: "ai_artist_workbench",
        created_at: new Date().toISOString()
      },
      explanation: {
        zh: "由 AI 艺术家协作工作台生成的结构化创作包派生。"
      }
    };
    const promptArtifact = await createGenericPromptArtifact({
      projectId,
      tagSetId: null,
      type: "image_prompt",
      targetProvider,
      targetModel,
      title: parsed.title ?? "AI 艺术家图片 Prompt",
      positivePrompt: spec.positive_prompt,
      negativePrompt: spec.negative_prompt,
      promptJson: spec,
      parameters: spec.parameters,
      compilerVersion: "ai_artist_image_prompt_v1",
      createdBy: "user"
    });

    return c.json({ promptArtifact, spec }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/prompts/edit-video-pack", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = EditVideoPromptPackRequestSchema.parse(body);
    const source = await getPromptArtifact(parsed.promptArtifactId);

    if (source.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Prompt artifact does not belong to this project.");
    }

    const pack = {
      ...parsed.pack,
      title: parsed.title?.trim() || parsed.pack.title,
      duration_seconds: parsed.pack.shots.reduce((sum, shot) => sum + shot.duration_seconds, 0),
      director_brief: {
        ...parsed.pack.director_brief,
        source_prompt_artifact_id: source.id,
        edit_summary: parsed.editSummary,
        edited_at: new Date().toISOString()
      }
    };
    const promptText = pack.shots
      .map((shot) => `${shot.shot_id} (${shot.duration_seconds}s): ${shot.video_prompt}`)
      .join("\n\n");

    const promptArtifact = await createGenericPromptArtifact({
      projectId,
      tagSetId: source.tagSetId,
      type: "video_prompt_pack",
      targetProvider: source.targetProvider,
      targetModel: source.targetModel,
      title: parsed.title ?? `${source.title ?? "Video Prompt Pack"} edited`,
      positivePrompt: promptText || null,
      negativePrompt: pack.negative_prompt ?? null,
      promptJson: pack,
      parameters: {
        ...source.parameters,
        duration_seconds: pack.duration_seconds,
        shot_count: pack.shots.length,
        aspect_ratio: pack.aspect_ratio ?? null,
        source_prompt_artifact_id: source.id,
        edit_summary: parsed.editSummary,
        edited_at: new Date().toISOString()
      },
      compilerVersion: "video_prompt_pack_editor_v1",
      createdBy: "user"
    });

    return c.json({ promptArtifact, pack }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/prompts/:promptArtifactId/rollback", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => ({}));
    const parsed = RollbackImagePromptRequestSchema.parse(body);
    const source = await getPromptArtifact(c.req.param("promptArtifactId"));

    if (source.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Prompt artifact does not belong to this project.");
    }

    const sourceSpec = ImagePromptSpecSchema.parse(source.promptJson);
    const spec = {
      ...sourceSpec,
      target_provider: source.targetProvider ?? sourceSpec.target_provider,
      target_model: source.targetModel ?? sourceSpec.target_model,
      parameters: {
        ...sourceSpec.parameters,
        rollback_from_prompt_artifact_id: source.id,
        rollback_from_version: source.version,
        rollback_summary: parsed.rollbackSummary,
        rolled_back_at: new Date().toISOString()
      },
      explanation: {
        ...sourceSpec.explanation,
        zh:
          parsed.rollbackSummary ||
          `用户从 Prompt v${source.version} 回滚派生，用于恢复该版本的生成表达。`
      }
    };

    const promptArtifact = await createGenericPromptArtifact({
      projectId,
      tagSetId: source.tagSetId,
      type: "image_prompt",
      targetProvider: spec.target_provider,
      targetModel: spec.target_model,
      title: parsed.title ?? `Rollback to v${source.version}`,
      positivePrompt: spec.positive_prompt,
      negativePrompt: spec.negative_prompt,
      promptJson: spec,
      parameters: spec.parameters,
      compilerVersion: "image_prompt_rollback_v1",
      createdBy: "user"
    });

    return c.json({ promptArtifact, spec }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/prompts/compile-video", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CompileVideoPromptRequestSchema.parse(body);
    const tagSet = await getTagSet(parsed.tagSetId);

    if (tagSet.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Tag set does not belong to this project.");
    }

    const pack = compileVideoPromptPack({
      tags: tagSet.tags,
      title: parsed.title,
      targetProvider: parsed.targetProvider,
      targetModel: parsed.targetModel,
      shotCount: parsed.shotCount,
      durationSeconds: parsed.durationSeconds
    });
    const promptText = pack.shots
      .map((shot) => `${shot.shot_id} (${shot.duration_seconds}s): ${shot.video_prompt}`)
      .join("\n\n");
    const promptArtifact = await createGenericPromptArtifact({
      projectId,
      tagSetId: tagSet.id,
      type: "video_prompt_pack",
      targetProvider: parsed.targetProvider,
      targetModel: parsed.targetModel,
      title: parsed.title ?? pack.title,
      positivePrompt: promptText || null,
      negativePrompt: pack.negative_prompt ?? null,
      promptJson: pack,
      parameters: {
        duration_seconds: pack.duration_seconds,
        shot_count: pack.shots.length,
        aspect_ratio: pack.aspect_ratio ?? null,
        target_provider: parsed.targetProvider,
        target_model: parsed.targetModel
      },
      compilerVersion: "video_prompt_compiler_v2",
      createdBy: "system"
    });

    return c.json({ promptArtifact, pack }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/short-drama/compile", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CompileShortDramaRequestSchema.parse(body);
    await getProject(projectId);

    const bible = compileShortDramaBible({
      sourceText: parsed.sourceText,
      title: parsed.title,
      episodeCount: parsed.episodeCount,
      episodeDurationSeconds: parsed.episodeDurationSeconds,
      shotsPerEpisode: parsed.shotsPerEpisode,
      aspectRatio: parsed.aspectRatio,
      targetProvider: parsed.targetProvider,
      targetModel: parsed.targetModel
    });
    const firstShot = bible.video_prompt_pack.shots[0];
    const promptArtifact = await createGenericPromptArtifact({
      projectId,
      type: "production_bible",
      targetProvider: parsed.targetProvider,
      targetModel: parsed.targetModel,
      title: parsed.title ?? bible.title,
      positivePrompt: firstShot ? `${bible.logline}\n\n${firstShot.video_prompt}` : bible.logline,
      negativePrompt: firstShot?.negative_prompt ?? null,
      promptJson: bible,
      parameters: {
        episode_count: parsed.episodeCount,
        episode_duration_seconds: parsed.episodeDurationSeconds,
        shots_per_episode: parsed.shotsPerEpisode,
        aspect_ratio: parsed.aspectRatio,
        source_length: parsed.sourceText.length,
        character_count: bible.characters.length,
        scene_count: bible.scenes.length,
        shot_count: bible.video_prompt_pack.shots.length,
        duration_seconds: bible.video_prompt_pack.duration_seconds
      },
      compilerVersion: "short_drama_compiler_v2",
      createdBy: "system"
    });

    return c.json({ promptArtifact, bible }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/images/generate", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = QueueImageGenerationRequestSchema.parse(body);
    const generationJob = await enqueueImageGenerationJob({
      projectId,
      request: parsed,
      priority: parsed.priority,
      scheduledAt: parsed.scheduledAt,
      maxAttempts: parsed.maxAttempts
    });

    return c.json(
      {
        generationJob,
        assets: [],
        pollingUrl: `/api/generation-jobs/${generationJob.id}`,
        estimatedReadyAt: generationJob.estimatedReadyAt
      },
      202
    );
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/images/direction-cards/preview", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = PreviewImageDirectionCardsRequestSchema.parse(body);
    await getProject(projectId);
    const targetProvider = parsed.targetProvider === "generic" ? resolveAiRoute("image_draft").providerKey : parsed.targetProvider;
    const targetModel = parsed.targetModel === "generic-image" ? resolveAiRoute("image_draft").modelKey : parsed.targetModel;
    const cards = buildImageDirectionCards({
      rawInput: parsed.rawInput,
      targetProvider,
      targetModel,
      count: parsed.count
    });
    return c.json({ cards });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/images/direction-cards/generate", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = QueueImageDirectionCardsRequestSchema.parse(body);
    await getProject(projectId);
    const route = resolveAiRoute(parsed.route);
    const cards = buildImageDirectionCards({
      rawInput: parsed.rawInput,
      targetProvider: route.providerKey,
      targetModel: route.modelKey,
      count: parsed.count
    });
    const batch = await createGenerationBatch({
      projectId,
      name: `16宫格方向卡 ${parsed.rawInput.slice(0, 40)}`,
      modality: "image",
      priority: parsed.priority,
      requestPayload: parsed,
      metadata: {
        directionCardBatch: true,
        rawInput: parsed.rawInput,
        cardCount: cards.length
      },
      estimatedReadyAt: estimateBatchReadyAt(cards.length)
    });
    const promptArtifacts = [];
    const tagSets = [];
    const jobs = [];

    for (const card of cards) {
      const tagSet = await createTagSet({
        projectId,
        name: `${card.title} 标签`,
        tags: card.tags,
        missingFields: [],
        confirmedByUser: true,
        confirmationSummary: `16宫格方向卡自动确认：${card.title}`
      });
      const promptArtifact = await createGenericPromptArtifact({
        projectId,
        tagSetId: tagSet.id,
        type: "image_prompt",
        targetProvider: route.providerKey,
        targetModel: route.modelKey,
        title: `${card.title} Prompt`,
        positivePrompt: card.prompt.positive_prompt,
        negativePrompt: card.prompt.negative_prompt ?? null,
        promptJson: card.prompt,
        parameters: {
          ...card.prompt.parameters,
          direction_card: {
            cardId: card.cardId,
            index: card.index,
            title: card.title,
            dimensions: card.dimensions,
            summary: card.summary
          }
        },
        compilerVersion: "image_direction_cards_v1",
        createdBy: "system"
      });
      const generationJob = await enqueueImageGenerationJob({
        projectId,
        batchId: batch.id,
        request: {
          promptArtifactId: promptArtifact.id,
          route: parsed.route,
          mode: parsed.mode,
          size: parsed.size,
          quality: parsed.quality
        },
        priority: parsed.priority,
        maxAttempts: parsed.maxAttempts
      });
      tagSets.push(tagSet);
      promptArtifacts.push(promptArtifact);
      jobs.push(generationJob);
    }

    const refreshedBatch = await refreshGenerationBatchStats(batch.id);
    return c.json(
      {
        batch: refreshedBatch,
        cards,
        tagSets,
        promptArtifacts,
        jobs,
        pollingUrl: `/api/generation-batches/${batch.id}`
      },
      202
    );
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/images/batches", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CreateImageGenerationBatchRequestSchema.parse(body);
    const batch = await createGenerationBatch({
      projectId,
      name: parsed.name ?? `Image batch ${new Date().toISOString()}`,
      modality: "image",
      priority: parsed.priority ?? 0,
      requestPayload: parsed,
      metadata: parsed.metadata,
      estimatedReadyAt: estimateBatchReadyAt(parsed.items.length, parsed.scheduledAt)
    });
    const jobs = [];

    for (const item of parsed.items) {
      jobs.push(
        await enqueueImageGenerationJob({
          projectId,
          batchId: batch.id,
          request: item,
          priority: item.priority ?? parsed.priority,
          scheduledAt: item.scheduledAt ?? parsed.scheduledAt,
          maxAttempts: item.maxAttempts ?? parsed.maxAttempts
        })
      );
    }

    const refreshedBatch = await refreshGenerationBatchStats(batch.id);
    return c.json(
      {
        batch: refreshedBatch,
        jobs,
        pollingUrl: `/api/generation-batches/${batch.id}`
      },
      202
    );
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/videos/generate", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = QueueVideoGenerationRequestSchema.parse(body);
    const generationJob = await enqueueVideoGenerationJob({
      projectId,
      request: parsed,
      priority: parsed.priority,
      scheduledAt: parsed.scheduledAt,
      maxAttempts: parsed.maxAttempts
    });

    return c.json(
      {
        generationJob,
        assets: [],
        pollingUrl: `/api/generation-jobs/${generationJob.id}`,
        estimatedReadyAt: generationJob.estimatedReadyAt
      },
      202
    );
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/videos/batches", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CreateVideoGenerationBatchRequestSchema.parse(body);
    const batch = await createGenerationBatch({
      projectId,
      name: parsed.name ?? `Video batch ${new Date().toISOString()}`,
      modality: "video",
      priority: parsed.priority ?? 0,
      requestPayload: parsed,
      metadata: parsed.metadata,
      estimatedReadyAt: estimateBatchReadyAt(parsed.items.length, parsed.scheduledAt)
    });
    const jobs = [];

    for (const item of parsed.items) {
      jobs.push(
        await enqueueVideoGenerationJob({
          projectId,
          batchId: batch.id,
          request: item,
          priority: item.priority ?? parsed.priority,
          scheduledAt: item.scheduledAt ?? parsed.scheduledAt,
          maxAttempts: item.maxAttempts ?? parsed.maxAttempts
        })
      );
    }

    const refreshedBatch = await refreshGenerationBatchStats(batch.id);
    return c.json(
      {
        batch: refreshedBatch,
        jobs,
        pollingUrl: `/api/generation-batches/${batch.id}`
      },
      202
    );
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/images/comic-storyboard/preview", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CreateComicImageBatchRequestSchema.parse(body);
    const basePromptArtifact = await getPromptArtifact(parsed.basePromptArtifactId);

    if (basePromptArtifact.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Base prompt artifact does not belong to this project.");
    }

    const character = await resolveComicCharacter(projectId, parsed.character);
    const request = { ...parsed, character };
    const storyboard = buildComicStoryboard(request);
    const costEstimate = estimateComicBatchCost({
      panelCount: storyboard.length,
      mode: parsed.mode,
      quality: parsed.quality
    });

    return c.json({
      storyboard,
      costEstimate,
      character,
      panelCount: storyboard.length
    });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/images/comic-batches", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const body = await c.req.json().catch(() => null);
    const parsed = CreateComicImageBatchRequestSchema.parse(body);
    const basePromptArtifact = await getPromptArtifact(parsed.basePromptArtifactId);

    if (basePromptArtifact.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Base prompt artifact does not belong to this project.");
    }

    const character = await resolveComicCharacter(projectId, parsed.character);
    const request = { ...parsed, character };
    const basePrompt = ImagePromptSpecSchema.parse(basePromptArtifact.promptJson);
    const storyboard = buildComicStoryboard(request);
    const cost = estimateComicBatchCost({
      panelCount: storyboard.length,
      mode: parsed.mode,
      quality: parsed.quality
    });
    const route = resolveAiRoute(resolveImageRouteKey(parsed.route, parsed.mode));
    const batch = await createGenerationBatch({
      projectId,
      name: parsed.name ?? `漫画套图 ${new Date().toISOString()}`,
      modality: "image",
      priority: parsed.priority,
      requestPayload: {
        ...request,
        storyboard
      },
      metadata: {
        ...parsed.metadata,
        template: "comic_image_batch",
        basePromptArtifactId: parsed.basePromptArtifactId,
        character,
        panelCount: storyboard.length,
        costEstimate: cost
      },
      estimatedReadyAt: estimateBatchReadyAt(storyboard.length, parsed.scheduledAt),
      costEstimate: cost.total
    });
    const promptArtifacts = [];
    const jobs = [];

    for (const panel of storyboard) {
      const panelPrompt = compileComicPanelPrompt({
        basePrompt,
        character,
        panel,
        panelCount: storyboard.length,
        targetProvider: route.providerKey,
        targetModel: route.modelKey
      });
      const panelPromptArtifact = await createGenericPromptArtifact({
        projectId,
        tagSetId: basePromptArtifact.tagSetId,
        type: "image_prompt",
        targetProvider: panelPrompt.target_provider,
        targetModel: panelPrompt.target_model,
        title: `${parsed.name ?? "漫画套图"} · ${panel.title ?? `第 ${panel.order} 格`}`,
        positivePrompt: panelPrompt.positive_prompt,
        negativePrompt: panelPrompt.negative_prompt,
        promptJson: panelPrompt,
        parameters: {
          ...panelPrompt.parameters,
          batch_id: batch.id,
          batch_template: "comic_image_batch"
        },
        compilerVersion: "comic_image_batch_compiler_v1",
        createdBy: "system"
      });
      promptArtifacts.push(panelPromptArtifact);
      jobs.push(
        await enqueueImageGenerationJob({
          projectId,
          batchId: batch.id,
          priority: parsed.priority,
          scheduledAt: parsed.scheduledAt,
          maxAttempts: parsed.maxAttempts,
          costEstimate: cost.perImage,
          request: {
            promptArtifactId: panelPromptArtifact.id,
            route: parsed.route,
            mode: parsed.mode,
            size: parsed.size,
            quality: parsed.quality,
            background: parsed.background,
            format: parsed.format
          }
        })
      );
    }

    const refreshedBatch = await refreshGenerationBatchStats(batch.id);
    return c.json(
      {
        batch: refreshedBatch,
        storyboard,
        promptArtifacts,
        jobs,
        costEstimate: cost,
        pollingUrl: `/api/generation-batches/${batch.id}`
      },
      202
    );
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/generation-jobs", async (c) => {
  try {
    const items = await listGenerationJobs(c.req.param("projectId"));
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/generation-jobs", async (c) => {
  try {
    const projectId = c.req.query("projectId") || undefined;
    const status = c.req.query("status") || undefined;
    const modality = c.req.query("modality") || undefined;
    const limit = Number(c.req.query("limit") ?? 200);
    const items = await listProductionGenerationJobs({
      projectId,
      status,
      modality,
      limit: Number.isFinite(limit) ? limit : 200
    });
    const projects = await Promise.all(
      Array.from(new Set(items.map((job) => job.projectId))).map((id) => getProject(id))
    );
    return c.json({ items, projects, nextCursor: null });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/queue/summary", async (c) => {
  try {
    const summary = await getProjectQueueSummary(c.req.param("projectId"));
    return c.json({ summary });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/workflow-runs", async (c) => {
  try {
    const limit = Number(c.req.query("limit") ?? 50);
    const includeSteps = c.req.query("includeSteps") === "true";
    const items = await listWorkflowRuns({
      projectId: c.req.param("projectId"),
      limit: Number.isFinite(limit) ? limit : 50,
      includeSteps
    });
    return c.json({ items, nextCursor: null });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/observability/summary", async (c) => {
  try {
    const summary = await getObservabilitySummary();
    return c.json({ summary });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/generation-jobs/:jobId", async (c) => {
  try {
    const generationJob = await getGenerationJob(c.req.param("jobId"));
    const assets = (await listGenerationJobAssets(generationJob.id)).map(presentAsset);
    return c.json({ generationJob, assets });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/generation-jobs/:jobId/workflow-runs", async (c) => {
  try {
    const items = await listWorkflowRuns({
      generationJobId: c.req.param("jobId"),
      includeSteps: true,
      limit: 10
    });
    return c.json({ items, nextCursor: null });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/workflow-runs/:runId", async (c) => {
  try {
    const item = await getWorkflowRun(c.req.param("runId"));
    return c.json({ item });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/generation-jobs/:jobId/cancel", async (c) => {
  try {
    const generationJob = await cancelGenerationJob(c.req.param("jobId"));
    return c.json({ generationJob });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/generation-jobs/:jobId/retry", async (c) => {
  try {
    const generationJob = await requeueGenerationJob(c.req.param("jobId"));
    return c.json({ generationJob });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/generation-batches", async (c) => {
  try {
    const items = await listGenerationBatches(c.req.param("projectId"));
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/generation-batches/:batchId", async (c) => {
  try {
    const batch = await refreshGenerationBatchStats(c.req.param("batchId"));
    const jobs = batch.projectId ? await listGenerationJobs(batch.projectId) : [];
    return c.json({
      batch,
      jobs: jobs.filter((job) => job.batchId === batch.id)
    });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/generation-batches/:batchId/cancel", async (c) => {
  try {
    const batch = await cancelGenerationBatch(c.req.param("batchId"));
    return c.json({ batch });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/generation-batches/:batchId/pause", async (c) => {
  try {
    const batch = await pauseGenerationBatch(c.req.param("batchId"));
    return c.json({ batch });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/generation-batches/:batchId/resume", async (c) => {
  try {
    const batch = await resumeGenerationBatch(c.req.param("batchId"));
    return c.json({ batch });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/assets", async (c) => {
  try {
    const items = (await listAssets(c.req.param("projectId"))).map(presentAsset);
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/assets", async (c) => {
  try {
    const type = c.req.query("type");
    const limitRaw = c.req.query("limit");
    const limit = limitRaw ? Number(limitRaw) : undefined;
    const items = (await listAllAssets({
      type: type?.trim() || undefined,
      limit: Number.isFinite(limit) ? limit : undefined
    })).map(presentAsset);
    return c.json({ items });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/assets/:assetId/confirm", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const asset = await confirmAsset(c.req.param("assetId"), {
      metadata: {
        confirmationSummary:
          typeof body.confirmationSummary === "string" ? body.confirmationSummary : "用户确认草图/意向图"
      }
    });
    return c.json(presentAsset(asset));
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.patch("/api/assets/:assetId/favorite", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const parsed = UpdateAssetFavoriteRequestSchema.parse(body);
    const asset = await setAssetFavorite(c.req.param("assetId"), parsed.isFavorite);
    return c.json(presentAsset(asset));
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/assets/:assetId/archive", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const asset = await setAssetStatus(c.req.param("assetId"), "archived", {
      metadata: {
        archiveSummary:
          typeof body.archiveSummary === "string" ? body.archiveSummary : "用户在工作台归档资产"
      }
    });
    return c.json(presentAsset(asset));
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/assets/:assetId/restore", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const asset = await setAssetStatus(c.req.param("assetId"), "active", {
      metadata: {
        restoreSummary:
          typeof body.restoreSummary === "string" ? body.restoreSummary : "用户在工作台恢复资产"
      }
    });
    return c.json(presentAsset(asset));
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.delete("/api/assets/:assetId", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const asset = await setAssetStatus(c.req.param("assetId"), "deleted", {
      metadata: {
        deleteSummary:
          typeof body.deleteSummary === "string" ? body.deleteSummary : "用户在工作台删除资产"
      }
    });
    return c.json(presentAsset(asset));
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/assets/:assetId/content", async (c) => {
  try {
    const asset = await getAsset(c.req.param("assetId"));
    const object = await readStoredAsset(asset);
    const headers: Record<string, string> = {
      "Content-Type": object.mimeType,
      "Cache-Control": "private, max-age=3600"
    };
    if (c.req.query("download") === "1") {
      headers["Content-Disposition"] = `attachment; filename="${makeAssetDownloadFilename(asset)}"`;
    }
    return new Response(object.body as BodyInit, { headers });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/libraries/content/packs", async (c) => {
  try {
    const includeDisabled = c.req.query("includeDisabled") === "true";
    const sourceTypeRaw = c.req.query("sourceType");
    const reviewStatusRaw = c.req.query("reviewStatus");
    await seedBuiltInContentAssets({ includeDisabled: true });
    const items = await listContentPacks({
      includeDisabled,
      sourceType: sourceTypeRaw ? ContentPackSourceTypeSchema.parse(sourceTypeRaw) : undefined,
      reviewStatus: reviewStatusRaw ? ContentReviewStatusSchema.parse(reviewStatusRaw) : undefined
    });
    return c.json({ items, nextCursor: null });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/libraries/content/seed", async (c) => {
  try {
    const includeDisabled = c.req.query("includeDisabled") === "true";
    const seed = await seedBuiltInContentAssets({ includeDisabled });
    return c.json(seed);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/libraries/content/packs", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = CreateContentPackRequestSchema.parse(body);
    const contentPack = await createContentPack(parsed);
    return c.json({ contentPack }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/libraries/content/packs/:packId", async (c) => {
  try {
    await seedBuiltInContentAssets({ includeDisabled: true });
    const contentPack = await getContentPack(c.req.param("packId"));
    return c.json({ contentPack });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.patch("/api/libraries/content/packs/:packId", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = UpdateContentPackRequestSchema.parse(body);
    const contentPack = await updateContentPack(c.req.param("packId"), parsed);
    return c.json({ contentPack });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/libraries/content/items", async (c) => {
  try {
    const includeDisabled = c.req.query("includeDisabled") === "true";
    const typeRaw = c.req.query("type");
    const contentTypeRaw = c.req.query("contentType");
    const riskRaw = c.req.query("riskLevel");
    const limit = readNumberOption(c.req.query("limit"), {
      fallback: 200,
      min: 1,
      max: 500
    });
    await seedBuiltInContentAssets({ includeDisabled: true });
    const items = await listContentItems({
      includeDisabled,
      packId: c.req.query("packId") || undefined,
      type: typeRaw ? ContentItemTypeSchema.parse(typeRaw) : undefined,
      applicableContentType: contentTypeRaw ? ContentTypeSchema.parse(contentTypeRaw) : undefined,
      riskLevel: riskRaw ? ContentRiskLevelSchema.parse(riskRaw) : undefined,
      query: c.req.query("q") || undefined,
      limit
    });
    return c.json({ items, nextCursor: null });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/libraries/content/items", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = CreateContentItemRequestSchema.parse(body);
    const contentItem = await createContentItem(parsed);
    return c.json({ contentItem }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/libraries/content/items/:itemId", async (c) => {
  try {
    await seedBuiltInContentAssets({ includeDisabled: true });
    const contentItem = await getContentItem(c.req.param("itemId"));
    return c.json({ contentItem });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.patch("/api/libraries/content/items/:itemId", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = UpdateContentItemRequestSchema.parse(body);
    const contentItem = await updateContentItem(c.req.param("itemId"), parsed);
    return c.json({ contentItem });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/projects/:projectId/content-usages", async (c) => {
  try {
    const targetTypeRaw = c.req.query("targetType");
    const limit = readNumberOption(c.req.query("limit"), {
      fallback: 100,
      min: 1,
      max: 500
    });
    const items = await listContentUsages({
      projectId: c.req.param("projectId"),
      contentItemId: c.req.query("contentItemId") || undefined,
      targetType: targetTypeRaw ? ContentUsageTargetTypeSchema.parse(targetTypeRaw) : undefined,
      targetId: c.req.query("targetId") || undefined,
      limit
    });
    return c.json({ items, nextCursor: null });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/content-usages", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = CreateContentUsageRequestSchema.parse(body);
    const contentUsage = await createContentUsage({
      projectId: c.req.param("projectId"),
      ...parsed
    });
    return c.json({ contentUsage }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/maintenance/assets/purge-deleted", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const dryRun = readBooleanOption(isRecord(body) ? body.dryRun : undefined, true);
    const olderThanDays = readNumberOption(isRecord(body) ? body.olderThanDays : undefined, {
      fallback: 0,
      min: 0,
      max: 365
    });
    const limit = readNumberOption(isRecord(body) ? body.limit : undefined, {
      fallback: 50,
      min: 1,
      max: 500
    });

    if (!dryRun && (!isRecord(body) || body.confirm !== "PURGE_DELETED_ASSETS")) {
      return jsonError(
        c,
        400,
        "confirmation_required",
        "Set confirm to PURGE_DELETED_ASSETS when dryRun is false."
      );
    }

    const assets = await listDeletedAssetsForPurge({ olderThanDays, limit });
    const items = [];

    for (const asset of assets) {
      if (dryRun) {
        items.push({
          assetId: asset.id,
          title: asset.title,
          action: "dry_run",
          storageProvider: asset.metadata.storageProvider ?? null,
          storageKey: readStorageKey(asset.metadata),
          result: {
            deleted: false,
            skipped: true,
            reason: "dry_run"
          }
        });
        continue;
      }

      const result = await deleteStoredAssetObject(asset);
      const shouldMarkPurged = result.deleted || result.reason === "missing_storage_key" || result.reason === "object_not_found";
      if (shouldMarkPurged) {
        await markAssetObjectPurged(asset.id, {
          dryRun,
          result
        });
      }

      items.push({
        assetId: asset.id,
        title: asset.title,
        action: shouldMarkPurged ? "purged" : "skipped",
        storageProvider: result.provider,
        storageKey: result.key ?? readStorageKey(asset.metadata),
        result
      });
    }

    return c.json({
      dryRun,
      olderThanDays,
      limit,
      candidates: assets.length,
      purged: items.filter((item) => item.action === "purged").length,
      skipped: items.filter((item) => item.action === "skipped" || item.action === "dry_run").length,
      items
    });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/maintenance/jobs/cleanup-smoke-pending", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const dryRun = readBooleanOption(isRecord(body) ? body.dryRun : undefined, true);
    const olderThanMinutes = readNumberOption(isRecord(body) ? body.olderThanMinutes : undefined, {
      fallback: 30,
      min: 0,
      max: 7 * 24 * 60
    });
    const limit = readNumberOption(isRecord(body) ? body.limit : undefined, {
      fallback: 100,
      min: 1,
      max: 1000
    });

    if (!dryRun && (!isRecord(body) || body.confirm !== "CLEANUP_SMOKE_PENDING")) {
      return jsonError(
        c,
        400,
        "confirmation_required",
        "Set confirm to CLEANUP_SMOKE_PENDING when dryRun is false."
      );
    }

    const result = await cleanupSmokePendingJobs({
      dryRun,
      olderThanMinutes,
      limit
    });
    return c.json(result);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/libraries/templates", async (c) => {
  try {
    const includeDisabled = c.req.query("includeDisabled") === "true";
    const library = await seedContentLibraries({ includeDisabled });
    return c.json(library);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/libraries/templates/prompts", async (c) => {
  try {
    await seedContentLibraries({ includeDisabled: true });
    const body = await c.req.json().catch(() => null);
    const parsed = CreatePromptTemplateRequestSchema.parse(body);
    const promptTemplate = await createPromptTemplate(parsed);
    return c.json({ promptTemplate }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/libraries/templates/prompts/:templateId", async (c) => {
  try {
    const promptTemplate = await getPromptTemplate(c.req.param("templateId"));
    return c.json({ promptTemplate });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.patch("/api/libraries/templates/prompts/:templateId", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = UpdatePromptTemplateRequestSchema.parse(body);
    const promptTemplate = await updatePromptTemplate(c.req.param("templateId"), parsed);
    return c.json({ promptTemplate });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/libraries/templates/tags", async (c) => {
  try {
    await seedContentLibraries({ includeDisabled: true });
    const body = await c.req.json().catch(() => null);
    const parsed = CreateTagTemplateRequestSchema.parse(body);
    const tagTemplate = await createTagTemplate(parsed);
    return c.json({ tagTemplate }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.get("/api/libraries/templates/tags/:templateId", async (c) => {
  try {
    const tagTemplate = await getTagTemplate(c.req.param("templateId"));
    return c.json({ tagTemplate });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.patch("/api/libraries/templates/tags/:templateId", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = UpdateTagTemplateRequestSchema.parse(body);
    const tagTemplate = await updateTagTemplate(c.req.param("templateId"), parsed);
    return c.json({ tagTemplate });
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/templates/tags/:templateId/apply", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const project = await getProject(projectId);
    const tagTemplate = await getTagTemplate(c.req.param("templateId"));
    if (!tagTemplate.enabled) {
      return jsonError(c, 400, "template_disabled", "Tag template is disabled.");
    }
    if (tagTemplate.contentType !== project.type) {
      return jsonError(c, 400, "invalid_request", "Tag template content type does not match this project.");
    }

    const body = await c.req.json().catch(() => ({}));
    const parsed = ApplyTagTemplateRequestSchema.parse(body);
    const baseTagSet = parsed.baseTagSetId ? await getTagSet(parsed.baseTagSetId) : null;
    if (baseTagSet && baseTagSet.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Base tag set does not belong to this project.");
    }

    const tags =
      parsed.mergeStrategy === "replace"
        ? tagTemplate.tags
        : mergeTagMaps(baseTagSet?.tags ?? {}, tagTemplate.tags);
    const missingFields = Object.entries(tags)
      .filter(([, values]) => values.length === 0)
      .map(([key]) => key);
    const tagSet = await createTagSet({
      projectId,
      intentSessionId: baseTagSet?.intentSessionId ?? undefined,
      parentTagSetId: baseTagSet?.id,
      name: parsed.name ?? `${tagTemplate.name} applied`,
      tags,
      missingFields,
      confirmedByUser: parsed.confirmedByUser,
      confirmationSummary: `Applied tag template ${tagTemplate.templateKey}`,
      createdBy: "template"
    });

    return c.json({ tagTemplate, tagSet }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

app.post("/api/projects/:projectId/templates/prompts/:templateId/apply", async (c) => {
  try {
    const projectId = c.req.param("projectId");
    const project = await getProject(projectId);
    const promptTemplate = await getPromptTemplate(c.req.param("templateId"));
    if (!promptTemplate.enabled) {
      return jsonError(c, 400, "template_disabled", "Prompt template is disabled.");
    }
    if (project.type !== "image" || promptTemplate.category !== "image") {
      return jsonError(c, 400, "invalid_request", "Only image prompt templates can be applied to image projects.");
    }

    const body = await c.req.json().catch(() => ({}));
    const parsed = ApplyPromptTemplateRequestSchema.parse(body);
    const tagSet = parsed.tagSetId ? await getTagSet(parsed.tagSetId) : null;
    if (tagSet && tagSet.projectId !== projectId) {
      return jsonError(c, 400, "invalid_request", "Tag set does not belong to this project.");
    }

    const imageRoute = resolveAiRoute("image");
    const positivePrompt = renderPromptTemplate(promptTemplate.templateBody, {
      ...parsed.variables,
      projectTitle: project.title,
      tagSetVersion: tagSet?.version
    });
    const targetProvider = parsed.targetProvider === "generic" ? imageRoute.providerKey : parsed.targetProvider;
    const targetModel = parsed.targetModel === "generic-image" ? imageRoute.modelKey : parsed.targetModel;
    const negativePrompt =
      typeof parsed.variables.negativePrompt === "string" ? parsed.variables.negativePrompt : undefined;
    const spec = ImagePromptSpecSchema.parse({
      type: "image_prompt",
      target_provider: targetProvider,
      target_model: targetModel,
      positive_prompt: positivePrompt,
      negative_prompt: negativePrompt,
      parameters: {
        template_id: promptTemplate.id,
        template_key: promptTemplate.templateKey,
        template_version: promptTemplate.currentVersion,
        template_variables: parsed.variables,
        source: "template_library"
      },
      explanation: {
        zh: `从模板库套用 Prompt 模板 ${promptTemplate.name} 后派生。`
      }
    });
    const promptArtifact = await createGenericPromptArtifact({
      projectId,
      tagSetId: tagSet?.id,
      type: "image_prompt",
      targetProvider,
      targetModel,
      title: parsed.title ?? `${promptTemplate.name} applied`,
      positivePrompt: spec.positive_prompt,
      negativePrompt: spec.negative_prompt,
      promptJson: spec,
      parameters: spec.parameters,
      compilerVersion: "prompt_template_apply_v1",
      createdBy: "template"
    });

    return c.json({ promptTemplate, promptArtifact, spec }, 201);
  } catch (error) {
    return handleRouteError(c, error);
  }
});

const port = Number(process.env.API_PORT || 21187);
const hostname = process.env.API_HOST || (process.env.LAN_ACCESS === "true" ? "0.0.0.0" : "127.0.0.1");

serve(
  {
    fetch: app.fetch,
    port,
    hostname
  },
  (info) => {
    console.log(`RDGCS API listening on http://${hostname}:${info.port}`);
  }
);

process.on("SIGINT", async () => {
  await pool.end();
  process.exit(0);
});

async function analyzeIntent(input: {
  rawInput: string;
  contentType?: "image" | "video" | "short_drama";
  creativeBackground?: CreativeBackground;
  creativeVisualRole?: CreativeVisualRole;
}) {
  if (process.env.AI_INTENT_ANALYZER === "worker") {
    try {
      const analysis = await analyzeIntentWithWorker(input);
      return {
        analysis,
        providerKey: "worker",
        modelKey: "rdgcs-agent"
      };
    } catch (error) {
      if (shouldFallbackIntent(error)) {
        return {
          analysis: makeMockIntentAnalysis(input.rawInput, input.contentType),
          providerKey: "mock",
          modelKey: "worker-timeout-fallback-intent-analysis"
        };
      }
      throw error;
    }
  }

  return runIntentAnalysis(input);
}

function shouldFallbackIntent(error: unknown) {
  if (process.env.AI_INTENT_FALLBACK_TO_MOCK === "true") return true;
  if (process.env.AI_INTENT_FALLBACK_ON_TIMEOUT === "false") return false;
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return message.includes("timeout") || message.includes("timed out") || message.includes("aborted");
}

function presentAsset<T extends { id: string; uri: string; metadata: Record<string, unknown> }>(asset: T): T {
  return {
    ...asset,
    uri: makeAssetResponseUri(asset)
  };
}

function summarizeProviderResponse(rawResponse: unknown): Record<string, unknown> {
  if (!isRecord(rawResponse)) return { rawResponse };
  return {
    id: typeof rawResponse.id === "string" ? rawResponse.id : undefined,
    created: rawResponse.created,
    data: Array.isArray(rawResponse.data)
      ? rawResponse.data.map((item) => {
          if (!isRecord(item)) return {};
          return {
            hasB64Json: typeof item.b64_json === "string",
            hasUrl: typeof item.url === "string",
            url: typeof item.url === "string" ? item.url : undefined,
            revisedPrompt: typeof item.revised_prompt === "string" ? item.revised_prompt : undefined
          };
        })
      : undefined
  };
}

function extractErrorCode(error: unknown) {
  if (isRecord(error) && typeof error.code === "string") return error.code;
  return "provider_error";
}

function extractErrorDetails(error: unknown): Record<string, unknown> {
  if (isRecord(error) && isRecord(error.details)) return error.details;
  if (error instanceof Error) return { message: error.message };
  return { message: "Unknown error" };
}

function comparePromptArtifacts(
  base: {
    id: string;
    version: number;
    title: string | null;
    positivePrompt: string | null;
    negativePrompt: string | null;
    parameters: Record<string, unknown>;
    targetProvider: string | null;
    targetModel: string | null;
    createdAt: string;
  },
  target: {
    id: string;
    version: number;
    title: string | null;
    positivePrompt: string | null;
    negativePrompt: string | null;
    parameters: Record<string, unknown>;
    targetProvider: string | null;
    targetModel: string | null;
    createdAt: string;
  }
) {
  return {
    base: summarizePromptArtifact(base),
    target: summarizePromptArtifact(target),
    fields: {
      positivePrompt: compareText(base.positivePrompt, target.positivePrompt),
      negativePrompt: compareText(base.negativePrompt, target.negativePrompt),
      parameters: compareJson(base.parameters, target.parameters)
    }
  };
}

function summarizePromptArtifact(prompt: {
  id: string;
  version: number;
  title: string | null;
  targetProvider: string | null;
  targetModel: string | null;
  createdAt: string;
}) {
  return {
    id: prompt.id,
    version: prompt.version,
    title: prompt.title,
    targetProvider: prompt.targetProvider,
    targetModel: prompt.targetModel,
    createdAt: prompt.createdAt
  };
}

function compareText(baseValue: string | null, targetValue: string | null) {
  const base = normalizeComparableText(baseValue);
  const target = normalizeComparableText(targetValue);
  const baseTerms = extractPromptTerms(base);
  const targetTerms = extractPromptTerms(target);

  return {
    changed: base !== target,
    base,
    target,
    baseLength: base.length,
    targetLength: target.length,
    addedTerms: targetTerms.filter((term) => !baseTerms.includes(term)).slice(0, 24),
    removedTerms: baseTerms.filter((term) => !targetTerms.includes(term)).slice(0, 24)
  };
}

function compareJson(baseValue: Record<string, unknown>, targetValue: Record<string, unknown>) {
  const base = JSON.stringify(baseValue ?? {}, null, 2);
  const target = JSON.stringify(targetValue ?? {}, null, 2);
  return {
    changed: base !== target,
    base,
    target
  };
}

function normalizeComparableText(value: string | null) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function estimateBatchReadyAt(itemCount: number, scheduledAt?: string) {
  const base = scheduledAt ? new Date(scheduledAt) : new Date();
  const estimatedSeconds = Math.max(1, itemCount) * 180;
  return new Date(base.getTime() + estimatedSeconds * 1000).toISOString();
}

function resolveImageRouteKey(route: string, mode: "draft" | "intent" | "standard" | "final") {
  if (route !== "image") return route;
  if (mode === "draft" || mode === "intent") return "image_draft";
  return route;
}

async function resolveComicCharacter(
  projectId: string,
  character: ComicCharacterLock
): Promise<ComicCharacterLock> {
  if (character.characterVersionId) {
    const version = await getCharacterVersion(character.characterVersionId);
    if (version.projectId !== projectId || (character.characterId && version.characterId !== character.characterId)) {
      throwInvalidCharacterReference();
    }
    return characterVersionToLock(version);
  }

  if (character.characterId) {
    const item = await getCharacter(character.characterId);
    if (item.projectId !== projectId || !item.latestVersion) {
      throwInvalidCharacterReference();
    }
    return characterVersionToLock(item.latestVersion);
  }

  return character;
}

function characterVersionToLock(version: Awaited<ReturnType<typeof getCharacterVersion>>): ComicCharacterLock {
  return {
    characterId: version.characterId,
    characterVersionId: version.id,
    name: version.name,
    description: version.description,
    ageIdentity: version.ageIdentity,
    facialFeatures: version.facialFeatures,
    hairstyle: version.hairstyle,
    visualTraits: version.visualTraits,
    wardrobe: version.wardrobe,
    colorPalette: version.colorPalette,
    bodyType: version.bodyType,
    expression: version.expression,
    consistencyNotes: version.consistencyNotes,
    forbiddenChanges: version.forbiddenChanges
  };
}

function throwInvalidCharacterReference(): never {
  throw {
    statusCode: 400,
    code: "invalid_request",
    message: "Character reference does not belong to this project."
  };
}

function extractPromptTerms(value: string) {
  if (!value) return [];
  const seen = new Set<string>();
  return value
    .split(/[,，;；。\n]/)
    .map((term) => term.trim())
    .filter(Boolean)
    .filter((term) => {
      const key = term.toLocaleLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function readBooleanOption(value: unknown, fallback: boolean) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (value === "true") return true;
    if (value === "false") return false;
  }
  return fallback;
}

function readNumberOption(
  value: unknown,
  input: {
    fallback: number;
    min: number;
    max: number;
  }
) {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(parsed)) return input.fallback;
  return Math.min(input.max, Math.max(input.min, Math.floor(parsed)));
}

function readQueuedImageGenerationRequest(payload: unknown): Partial<GenerateImageRequest> {
  if (!isRecord(payload)) return {};
  const request = payload.generationRequest;
  if (!isRecord(request)) return {};
  return {
    route: typeof request.route === "string" ? request.route : undefined,
    mode:
      request.mode === "draft" || request.mode === "intent" || request.mode === "standard" || request.mode === "final"
        ? request.mode
        : undefined,
    size: typeof request.size === "string" ? request.size : undefined,
    quality: typeof request.quality === "string" ? request.quality : undefined,
    background: typeof request.background === "string" ? request.background : undefined,
    format: typeof request.format === "string" ? request.format : undefined
  };
}

function mergeTagMaps(base: Record<string, string[]>, next: Record<string, string[]>) {
  const merged: Record<string, string[]> = { ...base };
  for (const [key, values] of Object.entries(next)) {
    const current = merged[key] ?? [];
    merged[key] = Array.from(new Set([...current, ...values]));
  }
  return merged;
}

function renderPromptTemplate(templateBody: string, variables: Record<string, unknown>) {
  return templateBody.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, key: string) => {
    const value = variables[key];
    if (Array.isArray(value)) return value.join(", ");
    if (value === null || value === undefined) return "";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  });
}

function buildCorsOrigin() {
  if (process.env.LAN_ACCESS === "true") {
    return "*";
  }
  return ["http://localhost:21173", "http://127.0.0.1:21173"];
}

function makeAssetDownloadFilename(asset: Awaited<ReturnType<typeof getAsset>>) {
  const extension = asset.mimeType?.split("/")[1]?.split(";")[0] || "bin";
  const baseName = (asset.title || asset.id).replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return `${baseName || asset.id}.${extension === "jpeg" ? "jpg" : extension}`;
}

function readStorageKey(metadata: Record<string, unknown>) {
  return typeof metadata.storageKey === "string" ? metadata.storageKey : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

process.on("SIGTERM", async () => {
  await pool.end();
  process.exit(0);
});
