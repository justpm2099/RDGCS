#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const apiUrl = (process.env.API_URL ?? "http://127.0.0.1:21187").replace(/\/$/, "");
const runId = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
const panelCount = 3;

await get("/health");
await get("/health/db");
const aiCenterConfig = await get("/api/ai-center/config");
assert.ok(aiCenterConfig.runtime.routes.assistant, "AI Center config missing assistant route.");
assert.ok(aiCenterConfig.runtime.routes.image_draft, "AI Center config missing draft image route.");
assert.ok(aiCenterConfig.runtime.costEstimates.image.low !== undefined, "AI Center config missing low image cost.");
assert.ok(aiCenterConfig.runtime.costEstimates.image.high !== undefined, "AI Center config missing high image cost.");

const project = await post("/api/projects", {
  type: "image",
  title: `Smoke Comic Batch ${runId}`,
  description: "API mock smoke project for RDGCS image/comic workflow.",
  metadata: { smoke: true, runId }
});
const editedProjectTitle = `Smoke Comic Batch Edited ${runId}`;
const updatedProject = await patch(`/api/projects/${project.id}`, {
  title: editedProjectTitle,
  description: "API mock smoke project after project edit.",
  metadata: { editedFromSmoke: true }
});
assert.equal(updatedProject.title, editedProjectTitle);
assert.equal(updatedProject.description, "API mock smoke project after project edit.");
const reloadedProject = await get(`/api/projects/${project.id}`);
assert.equal(reloadedProject.title, editedProjectTitle);
const projectList = await get("/api/projects");
assert.ok(projectList.items.some((item) => item.id === project.id && item.title === editedProjectTitle));
const intentSessionSmoke = await runPreAnalyzedIntentSessionSmoke(project);
const videoPromptSmoke = await runVideoPromptCompilerSmoke();
const shortDramaSmoke = await runShortDramaCompileSmoke();
const qualityPromptCompilerSmoke = await runQualityPromptCompilerSmoke();

const tagSet = await post(`/api/projects/${project.id}/tag-sets`, {
  name: `Smoke tags ${runId}`,
  tags: {
    subject: ["cyberpunk rain girl", "phone wallpaper protagonist"],
    style: ["sequential comic", "cinematic illustration"],
    scene: ["rainy neon street", "small city alley"],
    mood: ["quiet tension", "memory discovery"],
    composition: ["vertical mobile wallpaper", "clear focal subject"],
    color: ["teal", "magenta", "warm street light"]
  },
  missingFields: [],
  confirmedByUser: false,
  confirmationSummary: "Created by API mock smoke."
});

const confirmedTagSet = await post(`/api/tag-sets/${tagSet.id}/confirm`, {
  confirmationSummary: "Smoke confirms all generated tags."
});
assert.equal(confirmedTagSet.confirmedByUser, true);

const compiled = await post(`/api/projects/${project.id}/prompts/compile-image`, {
  tagSetId: tagSet.id,
  targetProvider: "generic",
  targetModel: "generic-image",
  title: `Smoke base image prompt ${runId}`
});
assert.ok(compiled.promptArtifact.id);

const templateSmoke = await runTemplateLibrarySmoke(project, confirmedTagSet);
const contentLibrarySmoke = await runContentLibrarySmoke(project, confirmedTagSet);

const character = await post(`/api/projects/${project.id}/characters`, {
  name: "Mira",
  description: "A calm young courier with short black hair and a translucent raincoat.",
  ageIdentity: "young adult courier",
  facialFeatures: ["bright amber eyes", "subtle cheek scar"],
  hairstyle: "short black hair",
  visualTraits: ["calm posture", "alert expression"],
  wardrobe: ["transparent raincoat", "black messenger bag", "white sneakers"],
  colorPalette: ["teal", "magenta", "warm amber"],
  bodyType: "slender, quick movement",
  expression: "calm but tense",
  consistencyNotes: ["same hairstyle in every panel", "same raincoat and bag"],
  forbiddenChanges: ["different hairstyle", "changed outfit", "different eye color"],
  metadata: { smoke: true, runId }
});
assert.ok(character.id);
assert.equal(character.currentVersion, 1);
assert.ok(character.latestVersion.id);

const editedCharacter = await patch(`/api/characters/${character.id}`, {
  name: "Mira",
  description: "A calm young courier with short black hair, amber eyes, and a translucent raincoat.",
  ageIdentity: "young adult courier",
  facialFeatures: ["bright amber eyes", "subtle cheek scar"],
  hairstyle: "short black hair",
  visualTraits: ["calm posture", "alert expression", "rain-soaked silhouette"],
  wardrobe: ["transparent raincoat", "black messenger bag", "white sneakers"],
  colorPalette: ["teal", "magenta", "warm amber"],
  bodyType: "slender, quick movement",
  expression: "calm but tense",
  consistencyNotes: ["same hairstyle in every panel", "same raincoat and bag"],
  forbiddenChanges: ["different hairstyle", "changed outfit", "different eye color"],
  metadata: { smoke: true, runId, edited: true }
});
assert.equal(editedCharacter.currentVersion, 2);
assert.equal(editedCharacter.latestVersion.characterId, character.id);

const characterList = await get(`/api/projects/${project.id}/characters`);
assert.ok(characterList.items.some((item) => item.id === character.id && item.currentVersion === 2));
const characterVersions = await get(`/api/characters/${character.id}/versions`);
assert.equal(characterVersions.items.length, 2);

const comicPayload = {
  basePromptArtifactId: compiled.promptArtifact.id,
  name: `Smoke comic batch ${runId}`,
  storyline:
    "A young courier finds a glowing old phone in the rain. The phone shows tomorrow's memory. She decides whether to warn a stranger.",
  panelCount,
  character: {
    characterId: editedCharacter.id,
    characterVersionId: editedCharacter.latestVersion.id,
    name: editedCharacter.latestVersion.name,
    description: editedCharacter.latestVersion.description,
    ageIdentity: editedCharacter.latestVersion.ageIdentity,
    facialFeatures: editedCharacter.latestVersion.facialFeatures,
    hairstyle: editedCharacter.latestVersion.hairstyle,
    visualTraits: editedCharacter.latestVersion.visualTraits,
    wardrobe: editedCharacter.latestVersion.wardrobe,
    colorPalette: editedCharacter.latestVersion.colorPalette,
    bodyType: editedCharacter.latestVersion.bodyType,
    expression: editedCharacter.latestVersion.expression,
    consistencyNotes: editedCharacter.latestVersion.consistencyNotes,
    forbiddenChanges: editedCharacter.latestVersion.forbiddenChanges
  },
  route: "image",
  mode: "draft",
  quality: "low",
  size: "1024x1024",
  priority: 100,
  maxAttempts: 1,
  metadata: { smoke: true, runId }
};

const preview = await post(`/api/projects/${project.id}/images/comic-storyboard/preview`, comicPayload);
assert.equal(preview.storyboard.length, panelCount);
assert.equal(preview.character.characterVersionId, editedCharacter.latestVersion.id);

const editedPanels = preview.storyboard.map((panel) => ({ ...panel }));
editedPanels[1] = {
  ...editedPanels[1],
  storyBeat: "Mira sees tomorrow's memory reflected on the glowing phone screen.",
  action: "Mira freezes, holding the phone close as rain beads on the glass.",
  camera: "over-the-shoulder close-up",
  dialogue: "Do not look back."
};

const batchResponse = await post(`/api/projects/${project.id}/images/comic-batches`, {
  ...comicPayload,
  panels: editedPanels
});
assert.equal(batchResponse.jobs.length, panelCount);
assert.equal(batchResponse.promptArtifacts.length, panelCount);
assert.equal(batchResponse.batch.metadata.character.characterVersionId, editedCharacter.latestVersion.id);

const panelTwoPrompt = batchResponse.promptArtifacts.find((artifact) => artifact.parameters.panel_order === 2);
assert.ok(panelTwoPrompt, "Panel 2 prompt artifact was not returned.");
assert.match(panelTwoPrompt.positivePrompt, /over-the-shoulder close-up/);
assert.match(panelTwoPrompt.positivePrompt, /Do not look back/);

let batchState = null;
let projectJobs = [];
let workerOutput = "";

for (let attempt = 1; attempt <= 4; attempt += 1) {
  const worker = spawnSync("pnpm", ["worker:once"], {
    cwd: repoRoot,
    encoding: "utf8",
    env: {
      ...process.env,
      AI_IMAGE_GENERATION_MOCK: "true",
      GENERATION_WORKER_CONCURRENCY: "8",
      GENERATION_WORKER_ID: `api-mock-smoke-${runId}-${attempt}`
    }
  });

  workerOutput = `${worker.stdout}\n${worker.stderr}`;
  if (worker.status !== 0) {
    throw new Error(`Mock worker failed:\n${workerOutput}`);
  }

  batchState = await get(`/api/generation-batches/${batchResponse.batch.id}`);
  projectJobs = (await get(`/api/projects/${project.id}/generation-jobs`)).items.filter(
    (job) => job.batchId === batchResponse.batch.id
  );

  if (projectJobs.length === panelCount && projectJobs.every((job) => job.status === "completed")) {
    break;
  }

  await sleep(250);
}

assert.ok(batchState, "Batch state was not loaded.");
assert.equal(batchState.batch.status, "completed");
assert.equal(projectJobs.length, panelCount);
assert.equal(projectJobs.filter((job) => job.status === "completed").length, panelCount);
const completedJobWorkflow = await get(`/api/generation-jobs/${projectJobs[0].id}/workflow-runs`);
assert.ok(completedJobWorkflow.items.length >= 1, "Completed job workflow run was not created.");
const completedJobSteps = completedJobWorkflow.items.flatMap((run) => run.steps ?? []);
assert.ok(
  completedJobSteps.some((step) => step.stepKey === "generation_job.queued"),
  "Completed job workflow missing queued step."
);
assert.ok(
  completedJobSteps.some((step) => step.stepKey === "generation_job.claimed"),
  "Completed job workflow missing claimed step."
);
assert.ok(
  completedJobSteps.some((step) => step.stepKey === "generation_job.completed"),
  "Completed job workflow missing completed step."
);
const projectWorkflowRuns = await get(`/api/projects/${project.id}/workflow-runs?includeSteps=true&limit=100`);
assert.ok(projectWorkflowRuns.items.length >= 5, "Project workflow runs did not include audited work.");
assert.ok(
  projectWorkflowRuns.items.some((run) => run.runType === "intent_analysis"),
  "Project workflow runs missing intent analysis run."
);
assert.ok(
  projectWorkflowRuns.items.some((run) => run.runType.startsWith("prompt_artifact.")),
  "Project workflow runs missing prompt artifact run."
);
const productionJobs = await get(`/api/generation-jobs?projectId=${project.id}&status=completed&modality=image&limit=20`);
assert.ok(productionJobs.items.length >= panelCount);
assert.ok(productionJobs.items.every((job) => job.projectId === project.id));
assert.ok(productionJobs.projects.some((item) => item.id === project.id));

const queueSummary = await get(`/api/projects/${project.id}/queue/summary`);
assert.ok(queueSummary.summary.totalJobs >= panelCount);
assert.equal(queueSummary.summary.completedJobs >= panelCount, true);
assert.equal(queueSummary.summary.activeJobs, 0);

const projectAssets = await get(`/api/projects/${project.id}/assets`);
const jobIds = new Set(projectJobs.map((job) => job.id));
const generatedAssets = projectAssets.items.filter((asset) => jobIds.has(asset.generationJobId));
assert.equal(generatedAssets.length, panelCount);
assert.ok(generatedAssets.every((asset) => asset.metadata.mock === true));

const firstAssetResponse = await fetch(`${apiUrl}/api/assets/${generatedAssets[0].id}/content`);
assert.equal(firstAssetResponse.ok, true);
assert.match(firstAssetResponse.headers.get("content-type") ?? "", /image\/png/);
assert.ok((await firstAssetResponse.arrayBuffer()).byteLength > 0);

const evaluationResponse = await post(`/api/assets/${generatedAssets[0].id}/evaluate`, {
  metadata: { smoke: true, runId }
});
assert.equal(evaluationResponse.evaluationReport.assetId, generatedAssets[0].id);
assert.equal(evaluationResponse.evaluationReport.generationJobId, generatedAssets[0].generationJobId);
assert.equal(evaluationResponse.evaluationReport.promptArtifactId, generatedAssets[0].promptArtifactId);
assert.ok(evaluationResponse.evaluationReport.scoreOverall > 0);
assert.ok(evaluationResponse.evaluationReport.improvementSuggestions.length >= 1);
const assetEvaluations = await get(`/api/assets/${generatedAssets[0].id}/evaluations`);
assert.ok(assetEvaluations.items.some((item) => item.id === evaluationResponse.evaluationReport.id));
const projectEvaluations = await get(`/api/projects/${project.id}/evaluations`);
assert.ok(projectEvaluations.items.some((item) => item.id === evaluationResponse.evaluationReport.id));
const improvementPlanResponse = await post(
  `/api/evaluation-reports/${evaluationResponse.evaluationReport.id}/improvement-plan`,
  {
    metadata: { smoke: true, runId }
  }
);
assert.equal(improvementPlanResponse.improvementPlan.evaluationReportId, evaluationResponse.evaluationReport.id);
assert.equal(improvementPlanResponse.improvementPlan.assetId, generatedAssets[0].id);
assert.ok(improvementPlanResponse.improvementPlan.promptDelta.positiveAdditions.length >= 1);
assert.ok(Object.keys(improvementPlanResponse.improvementPlan.matrixDelta).length >= 1);
const applyPlanResponse = await post(`/api/improvement-plans/${improvementPlanResponse.improvementPlan.id}/apply`, {
  applyPromptDelta: true,
  applyMatrixDelta: true,
  metadata: { smoke: true, runId }
});
assert.equal(applyPlanResponse.improvementPlan.status, "applied");
assert.ok(applyPlanResponse.promptArtifact.id);
assert.equal(applyPlanResponse.promptArtifact.parameters.improvement_plan_id, improvementPlanResponse.improvementPlan.id);
assert.ok(applyPlanResponse.project.metadata.creativeDetailMatrix);
const regenerateResponse = await post(`/api/improvement-plans/${improvementPlanResponse.improvementPlan.id}/regenerate`, {
  mode: "standard",
  metadata: { smoke: true, runId }
});
assert.equal(regenerateResponse.promptArtifact.id, applyPlanResponse.promptArtifact.id);
assert.equal(regenerateResponse.generationJob.promptArtifactId, applyPlanResponse.promptArtifact.id);
assert.equal(regenerateResponse.improvementPlan.metadata.latestRegenerationJobId, regenerateResponse.generationJob.id);
const regenerateWorker = spawnSync("pnpm", ["worker:once"], {
  cwd: repoRoot,
  encoding: "utf8",
  env: {
    ...process.env,
    AI_IMAGE_GENERATION_MOCK: "true"
  }
});
assert.equal(regenerateWorker.status, 0, regenerateWorker.stderr || regenerateWorker.stdout);
const regeneratedJobDetail = await get(`/api/generation-jobs/${regenerateResponse.generationJob.id}`);
assert.equal(regeneratedJobDetail.generationJob.status, "completed");
assert.equal(regeneratedJobDetail.assets.length, 1);
assert.equal(regeneratedJobDetail.assets[0].promptArtifactId, applyPlanResponse.promptArtifact.id);
const assetPlans = await get(`/api/assets/${generatedAssets[0].id}/improvement-plans`);
assert.ok(assetPlans.items.some((item) => item.id === improvementPlanResponse.improvementPlan.id));
const creativeGraph = await get(`/api/projects/${project.id}/creative-graph`);
assert.ok(creativeGraph.summary.edgeCount >= 1);
assert.ok(creativeGraph.summary.nodesByType.evaluation_report >= 1);
assert.ok(creativeGraph.summary.nodesByType.improvement_plan >= 1);
assert.ok(creativeGraph.summary.edgesByRelation.reviewed_by >= 1);
assert.ok(creativeGraph.summary.edgesByRelation.improves >= 1);

const deletedAsset = await del(`/api/assets/${generatedAssets[0].id}`, {
  deleteSummary: "Smoke validates deleted asset purge dry-run."
});
assert.equal(deletedAsset.status, "deleted");
const assetPurgeScan = await post("/api/maintenance/assets/purge-deleted", {
  dryRun: true,
  olderThanDays: 0,
  limit: 1000
});
assert.ok(assetPurgeScan.candidates >= 1);
assert.ok(assetPurgeScan.items.some((item) => item.assetId === deletedAsset.id));

const promptHistory = await get(`/api/projects/${project.id}/prompts`);
assert.ok(promptHistory.items.length >= panelCount + 1);

const assetFeedback = await post(`/api/projects/${project.id}/feedback`, {
  assetId: generatedAssets[0].id,
  rating: "up",
  problemTags: [],
  note: "Smoke likes this asset.",
  regenerateStrategy: "none"
});
assert.equal(assetFeedback.feedback.assetId, generatedAssets[0].id);
assert.equal(assetFeedback.feedback.generationJobId, generatedAssets[0].generationJobId);
assert.equal(assetFeedback.feedback.promptArtifactId, generatedAssets[0].promptArtifactId);

const jobFeedback = await post(`/api/projects/${project.id}/feedback`, {
  generationJobId: projectJobs[0].id,
  rating: "down",
  problemTags: ["构图问题", "细节错误"],
  note: "Smoke requests a revised variation.",
  regenerateStrategy: "revise_prompt"
});
assert.equal(jobFeedback.feedback.generationJobId, projectJobs[0].id);
assert.equal(jobFeedback.feedback.regenerateStrategy, "revise_prompt");

const promptFeedback = await post(`/api/projects/${project.id}/feedback`, {
  promptArtifactId: promptHistory.items[0].id,
  rating: "neutral",
  problemTags: ["连续性问题"],
  regenerateStrategy: "manual_review"
});
assert.equal(promptFeedback.feedback.promptArtifactId, promptHistory.items[0].id);

const feedbackList = await get(`/api/projects/${project.id}/feedback`);
assert.ok(feedbackList.items.length >= 3, "Feedback list did not include created feedback items.");
const feedbackSummary = await get(`/api/projects/${project.id}/feedback/summary`);
assert.equal(feedbackSummary.summary.total >= 3, true);
assert.equal(feedbackSummary.summary.up >= 1, true);
assert.equal(feedbackSummary.summary.down >= 1, true);
assert.ok(feedbackSummary.summary.problemTags.some((item) => item.tag === "构图问题"));

const failedBatchPayload = {
  ...comicPayload,
  name: `Smoke failed comic batch ${runId}`,
  storyline: "Mira tests a single failed panel retry path.",
  panelCount: 1,
  metadata: { smoke: true, runId, path: "failed-retry" }
};
const failedPreview = await post(`/api/projects/${project.id}/images/comic-storyboard/preview`, failedBatchPayload);
const failedBatchResponse = await post(`/api/projects/${project.id}/images/comic-batches`, {
  ...failedBatchPayload,
  panels: failedPreview.storyboard
});
assert.equal(failedBatchResponse.jobs.length, 1);

const failingWorker = spawnSync("pnpm", ["worker:once"], {
  cwd: repoRoot,
  encoding: "utf8",
  env: {
    ...process.env,
    AI_IMAGE_GENERATION_MOCK: "true",
    AI_IMAGE_GENERATION_MOCK_FAIL: "true",
    GENERATION_WORKER_CONCURRENCY: "1",
    GENERATION_WORKER_ID: `api-mock-failed-comic-${runId}`
  }
});
if (failingWorker.status !== 0) {
  throw new Error(`Failing mock worker failed unexpectedly:\n${failingWorker.stdout}\n${failingWorker.stderr}`);
}
assert.match(failingWorker.stdout, /"event":"job_failed"/, "Worker did not emit structured failure log.");

const failedJobState = await get(`/api/generation-jobs/${failedBatchResponse.jobs[0].id}`);
assert.equal(failedJobState.generationJob.status, "failed");
assert.match(failedJobState.generationJob.errorMessage ?? "", /Mock image generation provider failed/);
const failedJobWorkflow = await get(`/api/generation-jobs/${failedBatchResponse.jobs[0].id}/workflow-runs`);
assert.ok(failedJobWorkflow.items.length >= 1, "Failed job workflow run was not created.");
assert.ok(
  failedJobWorkflow.items.flatMap((run) => run.steps ?? []).some((step) => step.stepKey === "generation_job.failed"),
  "Failed job workflow missing failed step."
);

const observabilitySummary = await get("/api/observability/summary");
assert.ok(observabilitySummary.summary.totalJobs >= panelCount + 1, "Observability summary did not count jobs.");
assert.ok(observabilitySummary.summary.failedJobs >= 1, "Observability summary did not count failed jobs.");
assert.ok(observabilitySummary.summary.failureRate > 0, "Observability summary did not calculate failure rate.");
assert.ok(
  observabilitySummary.summary.providerStats.some((item) => item.providerKey && item.modelKey),
  "Observability summary missing provider stats."
);
assert.ok(
  observabilitySummary.summary.errorGroups.some((item) => item.errorCode === "mock_provider_failure"),
  "Observability summary missing provider error group."
);
assert.ok(
  observabilitySummary.summary.recentProviderErrors.some((job) => job.id === failedBatchResponse.jobs[0].id),
  "Observability summary missing recent provider error."
);

const retriedJobResponse = await post(`/api/generation-jobs/${failedBatchResponse.jobs[0].id}/retry`, {});
assert.equal(retriedJobResponse.generationJob.status, "pending");

const pausedBatchResponse = await post(`/api/generation-batches/${failedBatchResponse.batch.id}/pause`, {});
assert.equal(pausedBatchResponse.batch.metadata.queueControl.paused, true);
const pausedJobState = await get(`/api/generation-jobs/${failedBatchResponse.jobs[0].id}`);
assert.equal(pausedJobState.generationJob.status, "pending");
assert.ok(new Date(pausedJobState.generationJob.scheduledAt).getUTCFullYear() >= 9999);

const resumedBatchResponse = await post(`/api/generation-batches/${failedBatchResponse.batch.id}/resume`, {});
assert.equal(resumedBatchResponse.batch.metadata.queueControl.paused, false);
const resumedJobState = await get(`/api/generation-jobs/${failedBatchResponse.jobs[0].id}`);
assert.equal(resumedJobState.generationJob.status, "pending");
assert.ok(new Date(resumedJobState.generationJob.scheduledAt).getUTCFullYear() < 9999);

const cancelledBatchResponse = await post(`/api/generation-batches/${failedBatchResponse.batch.id}/cancel`, {});
assert.equal(cancelledBatchResponse.batch.status, "cancelled");
const cancelledBatchState = await get(`/api/generation-batches/${failedBatchResponse.batch.id}`);
assert.ok(cancelledBatchState.jobs.every((job) => job.status === "cancelled"));

const pendingCleanupJob = await post(`/api/projects/${project.id}/images/generate`, {
  promptArtifactId: compiled.promptArtifact.id,
  route: "image",
  mode: "draft",
  quality: "low",
  size: "1024x1024",
  priority: 10,
  maxAttempts: 1,
  scheduledAt: new Date(Date.now() - 1000).toISOString()
});
assert.equal(pendingCleanupJob.generationJob.status, "pending");

const smokeCleanupDryRun = await post("/api/maintenance/jobs/cleanup-smoke-pending", {
  dryRun: true,
  olderThanMinutes: 0,
  limit: 20
});
assert.ok(smokeCleanupDryRun.candidates >= 1);
assert.ok(smokeCleanupDryRun.jobs.some((job) => job.id === pendingCleanupJob.generationJob.id));

const smokeCleanup = await post("/api/maintenance/jobs/cleanup-smoke-pending", {
  dryRun: false,
  olderThanMinutes: 0,
  limit: 20,
  confirm: "CLEANUP_SMOKE_PENDING"
});
assert.ok(smokeCleanup.cleaned >= 1);
assert.ok(smokeCleanup.jobs.some((job) => job.id === pendingCleanupJob.generationJob.id && job.status === "cancelled"));

console.log(
  JSON.stringify(
    {
      ok: true,
      apiUrl,
      projectId: project.id,
      batchId: batchResponse.batch.id,
      aiCenterSmoke: {
        routeCount: Object.keys(aiCenterConfig.runtime.routes).length,
        providerCount: Object.keys(aiCenterConfig.runtime.providers).length,
        currency: aiCenterConfig.runtime.costEstimates.currency,
        lowImageCost: aiCenterConfig.runtime.costEstimates.image.low,
        highImageCost: aiCenterConfig.runtime.costEstimates.image.high
      },
      intentSessionSmoke,
      videoPromptSmoke,
      shortDramaSmoke,
      qualityPromptCompilerSmoke,
      templateSmoke,
      contentLibrarySmoke,
      queueSummary: queueSummary.summary,
      observabilitySummary: {
        totalJobs: observabilitySummary.summary.totalJobs,
        failureRate: observabilitySummary.summary.failureRate,
        providerStats: observabilitySummary.summary.providerStats.length,
        errorGroups: observabilitySummary.summary.errorGroups.length
      },
      workflowAudit: {
        projectRuns: projectWorkflowRuns.items.length,
        completedJobSteps: completedJobSteps.map((step) => step.stepKey),
        failedJobRuns: failedJobWorkflow.items.length
      },
      evaluationSmoke: {
        reportId: evaluationResponse.evaluationReport.id,
        scoreOverall: evaluationResponse.evaluationReport.scoreOverall,
        recommendedStrategy: evaluationResponse.evaluationReport.recommendedStrategy,
        improvementPlanId: improvementPlanResponse.improvementPlan.id,
        appliedPromptArtifactId: applyPlanResponse.promptArtifact.id,
        regenerationJobId: regenerateResponse.generationJob.id,
        regeneratedAssetId: regeneratedJobDetail.assets[0].id,
        graphNodes: creativeGraph.summary.nodeCount,
        graphEdges: creativeGraph.summary.edgeCount
      },
      feedbackSummary: feedbackSummary.summary,
      failedRetryBatchId: failedBatchResponse.batch.id,
      failedRetryJobId: failedBatchResponse.jobs[0].id,
      deletedAssetId: deletedAsset.id,
      assetPurgeDryRunCandidates: assetPurgeScan.candidates,
      smokeCleanupCandidates: smokeCleanupDryRun.candidates,
      smokeCleanupCleaned: smokeCleanup.cleaned,
      retriedJobStatus: retriedJobResponse.generationJob.status,
      pausedBatch: pausedBatchResponse.batch.metadata.queueControl,
      resumedBatch: resumedBatchResponse.batch.metadata.queueControl,
      cancelledBatchStatus: cancelledBatchResponse.batch.status,
      jobs: projectJobs.map((job) => ({ id: job.id, status: job.status, resultAssetCount: job.resultAssetCount })),
      assets: generatedAssets.map((asset) => ({
        id: asset.id,
        generationJobId: asset.generationJobId,
        mimeType: asset.mimeType,
        status: asset.status
      }))
    },
    null,
    2
  )
);

async function get(path) {
  return request("GET", path);
}

async function post(path, body) {
  return request("POST", path, body);
}

async function patch(path, body) {
  return request("PATCH", path, body);
}

async function del(path, body) {
  return request("DELETE", path, body);
}

async function request(method, path, body) {
  const response = await fetch(`${apiUrl}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(`${method} ${path} failed: ${response.status} ${response.statusText}\n${text}`);
  }
  return payload;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runPreAnalyzedIntentSessionSmoke(project) {
  const analysis = {
    content_type: "image",
    user_goal: "Validate cached/pre-analyzed intent save path.",
    intent_summary: `Pre-analyzed intent smoke ${runId}`,
    known_fields: ["subject", "style"],
    missing_fields: [],
    suggested_tags: {
      subject: ["pre analyzed subject"],
      style: ["smoke validation"]
    },
    suggested_questions: [],
    confidence: 0.91
  };

  const response = await post(`/api/projects/${project.id}/intent-sessions`, {
    rawInput: `Pre-analyzed intent smoke ${runId}`,
    contentType: "image",
    analysis
  });

  assert.equal(response.analysis.intent_summary, analysis.intent_summary);
  assert.equal(response.intentSession.intentSummary, analysis.intent_summary);
  assert.equal(response.intentSession.aiModel, "client/pre-analyzed");

  return {
    intentSessionId: response.intentSession.id,
    aiModel: response.intentSession.aiModel,
    confidence: response.analysis.confidence
  };
}

async function runQualityPromptCompilerSmoke() {
  const tags = {
    subject: ["a person experiencing the cycle of four seasons", "life journey metaphor"],
    scene: ["winter decay, spring sprout, summer growth, autumn harvest"],
    style: ["poetic visual concept"],
    mood: ["reflective", "hopeful transformation"],
    composition: ["single centered protagonist", "seasonal progression around the subject"],
    lighting: ["soft natural light shifting across seasons"]
  };
  const matrix = buildQualitySmokeMatrix();
  const posterProject = await post("/api/projects", {
    type: "image",
    title: `QUALITY poster compiler ${runId}`,
    metadata: {
      smoke: true,
      runId,
      creativeProfile: {
        usage: "commercial_poster",
        audience: "campaign viewers",
        platform: "online poster",
        format: "cover",
        tone: "premium and memorable",
        goal: "conversion",
        detailLevel: "rich",
        visualPriorities: ["headline space", "strong focal subject", "brand-ready contrast"],
        notes: "Keep typography area clean."
      },
      creativeDetailMatrix: matrix
    }
  });
  const momentsProject = await post("/api/projects", {
    type: "image",
    title: `QUALITY moments compiler ${runId}`,
    metadata: {
      smoke: true,
      runId,
      creativeProfile: {
        usage: "moments_post",
        audience: "friends and familiar social contacts",
        platform: "朋友圈",
        format: "single_image",
        tone: "natural, resonant, personal",
        goal: "resonance",
        detailLevel: "controlled",
        visualPriorities: ["clean emotion", "easy to understand", "caption-friendly"],
        notes: "Avoid an advertisement feeling."
      },
      creativeDetailMatrix: matrix
    }
  });

  const posterTagSet = await post(`/api/projects/${posterProject.id}/tag-sets`, {
    name: `QUALITY poster tags ${runId}`,
    tags,
    missingFields: [],
    confirmedByUser: true
  });
  const momentsTagSet = await post(`/api/projects/${momentsProject.id}/tag-sets`, {
    name: `QUALITY moments tags ${runId}`,
    tags,
    missingFields: [],
    confirmedByUser: true
  });
  const posterPrompt = await post(`/api/projects/${posterProject.id}/prompts/compile-image`, {
    tagSetId: posterTagSet.id,
    targetProvider: "generic",
    targetModel: "generic-image",
    title: `QUALITY poster prompt ${runId}`
  });
  const momentsPrompt = await post(`/api/projects/${momentsProject.id}/prompts/compile-image`, {
    tagSetId: momentsTagSet.id,
    targetProvider: "generic",
    targetModel: "generic-image",
    title: `QUALITY moments prompt ${runId}`
  });

  assert.equal(posterPrompt.promptArtifact.compilerVersion, "image_prompt_compiler_v2");
  assert.equal(momentsPrompt.promptArtifact.compilerVersion, "image_prompt_compiler_v2");
  assert.notEqual(posterPrompt.spec.positive_prompt, momentsPrompt.spec.positive_prompt);
  assert.ok(posterPrompt.spec.positive_prompt.includes("commercial poster design"));
  assert.ok(posterPrompt.spec.positive_prompt.includes("标题留白") || posterPrompt.spec.positive_prompt.includes("headline space"));
  assert.ok(momentsPrompt.spec.positive_prompt.includes("personal social post image"));
  assert.ok(momentsPrompt.spec.negative_prompt.includes("overly commercial advertising tone"));
  assert.ok(posterPrompt.spec.positive_prompt.includes("四季环绕人物"));
  assert.equal(posterPrompt.spec.parameters.creative_profile.usage, "commercial_poster");
  assert.equal(momentsPrompt.spec.parameters.creative_profile.usage, "moments_post");
  assert.equal(posterPrompt.spec.parameters.creative_detail_matrix.filled_dimensions > 0, true);

  return {
    posterPromptArtifactId: posterPrompt.promptArtifact.id,
    momentsPromptArtifactId: momentsPrompt.promptArtifact.id,
    posterAspectRatio: posterPrompt.spec.parameters.aspect_ratio,
    momentsAspectRatio: momentsPrompt.spec.parameters.aspect_ratio,
    matrixDimensions: posterPrompt.spec.parameters.creative_detail_matrix.filled_dimensions
  };
}

function buildQualitySmokeMatrix() {
  return {
    version: "v1",
    detailLevel: "rich",
    subject: {
      identity: ["ordinary adult protagonist", "life cycle witness"],
      bodyLanguage: ["standing still then opening posture"],
      expression: ["fatigue turning into calm acceptance"],
      relationship: ["person and seasons"],
      notes: "人物是主角，季节是人生状态的外化。"
    },
    scene: {
      location: ["symbolic landscape"],
      seasonWeather: ["winter snow", "spring rain", "summer sun", "autumn wind"],
      atmosphere: ["四季环绕人物", "time passing in one image"],
      spatialLayers: ["foreground with seasonal objects", "background gradient of seasons"],
      notes: ""
    },
    visualLanguage: {
      composition: ["central figure", "four-season circular layout"],
      lighting: ["cold to warm seasonal transition"],
      colorPalette: ["winter gray", "spring green", "summer gold", "autumn ochre"],
      camera: ["eye-level cinematic framing"],
      texture: ["watercolor texture", "subtle paper grain"],
      notes: ""
    },
    characterDetail: {
      wardrobe: ["simple dark coat"],
      makeupHair: ["natural hair"],
      microExpression: ["subtle tired eyes", "gentle hope"],
      action: ["holding one young sprout"],
      consistency: ["same protagonist across seasonal zones"],
      notes: ""
    },
    narrativeSymbol: {
      metaphor: ["seasons as life stages"],
      props: ["sprout", "fallen leaf", "snow", "sunlit grass"],
      emotionArc: ["decay to renewal to growth to acceptance"],
      themeKeywords: ["nature cycle", "one year", "human life"],
      notes: ""
    },
    negative: {
      avoid: ["season as character", "empty landscape without protagonist"],
      qualityRisks: ["random collage", "unclear seasonal division"],
      platformRisks: [],
      notes: ""
    }
  };
}

async function runVideoPromptCompilerSmoke() {
  const videoProject = await post("/api/projects", {
    type: "video",
    title: `Smoke Video Prompt ${runId}`,
    description: "API mock smoke project for video prompt compiler.",
    metadata: { smoke: true, runId, scope: "video_prompt_compiler" }
  });

  const videoTagSet = await post(`/api/projects/${videoProject.id}/tag-sets`, {
    name: `Smoke video tags ${runId}`,
    tags: {
      subject: ["Mira, a rain-soaked courier"],
      character_visuals: ["short black hair", "transparent raincoat", "amber eyes"],
      scene: ["rainy rooftop", "neon stairwell"],
      style: ["cinematic realism", "soft volumetric rain light"],
      aspect_ratio: ["9:16"],
      duration: ["18 seconds"],
      shot_count: ["4"],
      narrative_beats: [
        "Mira steps onto the rainy rooftop; she hears an old phone buzz; the screen shows tomorrow's memory; she hides the phone as footsteps approach"
      ],
      shot_size: ["wide shot", "medium shot", "close-up", "over-the-shoulder"],
      camera_angle: ["eye-level", "slight high angle"],
      camera_movement: ["slow push-in", "handheld follow", "static hold", "tilt down"],
      lens: ["24mm", "35mm", "50mm"],
      micro_actions: [
        "rain on eyelashes",
        "controlled breath",
        "thumb hovers over screen",
        "shoulder tension",
        "quick glance",
        "hand tightens"
      ],
      constraints: ["no subtitles", "no watermark"]
    },
    missingFields: [],
    confirmedByUser: true,
    confirmationSummary: "Created by API mock smoke."
  });

  const compiledVideo = await post(`/api/projects/${videoProject.id}/prompts/compile-video`, {
    tagSetId: videoTagSet.id,
    targetProvider: "generic",
    targetModel: "generic-video",
    title: `Smoke video prompt pack ${runId}`,
    shotCount: 4,
    durationSeconds: 18
  });

  assert.ok(compiledVideo.promptArtifact.id);
  assert.equal(compiledVideo.pack.type, "video_prompt_pack");
  assert.equal(compiledVideo.pack.shots.length, 4);
  assert.equal(compiledVideo.pack.duration_seconds, 18);
  assert.equal(compiledVideo.pack.aspect_ratio, "9:16");
  assert.equal(compiledVideo.promptArtifact.parameters.shot_count, 4);
  assert.match(compiledVideo.promptArtifact.positivePrompt, /shot_004/);

  const totalDuration = compiledVideo.pack.shots.reduce((sum, shot) => sum + shot.duration_seconds, 0);
  assert.ok(Math.abs(totalDuration - 18) < 0.01, "Video shot durations do not add up to total duration.");
  for (const [index, shot] of compiledVideo.pack.shots.entries()) {
    assert.equal(shot.order, index + 1);
    assert.ok(shot.story_beat);
    assert.ok(shot.scene);
    assert.ok(shot.shot_size);
    assert.ok(shot.camera_movement);
    assert.ok(shot.micro_actions.length >= 1);
    assert.ok(shot.first_frame_prompt);
    assert.ok(shot.last_frame_prompt);
    assert.ok(shot.video_prompt);
  }

  const queuedVideo = await post(`/api/projects/${videoProject.id}/videos/generate`, {
    promptArtifactId: compiledVideo.promptArtifact.id,
    route: "video",
    mode: "standard",
    format: "mp4",
    priority: 100,
    maxAttempts: 1
  });
  assert.equal(queuedVideo.generationJob.modality, "video");
  assert.equal(queuedVideo.generationJob.status, "pending");

  let completedVideoJob = null;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const videoWorker = spawnSync("pnpm", ["worker:once"], {
      cwd: repoRoot,
      encoding: "utf8",
      env: {
        ...process.env,
        AI_VIDEO_GENERATION_MOCK: "true",
        GENERATION_WORKER_CONCURRENCY: "4",
        GENERATION_WORKER_ID: `api-mock-video-${runId}-${attempt}`
      }
    });
    if (videoWorker.status !== 0) {
      throw new Error(`Video mock worker failed:\n${videoWorker.stdout}\n${videoWorker.stderr}`);
    }
    completedVideoJob = await get(`/api/generation-jobs/${queuedVideo.generationJob.id}`);
    if (completedVideoJob.generationJob.status === "completed") break;
    await sleep(250);
  }

  assert.ok(completedVideoJob, "Video job state was not loaded.");
  assert.equal(completedVideoJob.generationJob.status, "completed");
  assert.equal(completedVideoJob.generationJob.resultAssetCount, 1);
  assert.equal(completedVideoJob.assets.length, 1);
  assert.equal(completedVideoJob.assets[0].type, "video");
  assert.match(completedVideoJob.assets[0].mimeType ?? "", /video\/mp4/);

  const videoMarkdownExport = await get(
    `/api/projects/${videoProject.id}/prompts/${compiledVideo.promptArtifact.id}/export?format=markdown`
  );
  assert.match(videoMarkdownExport.filename, /\.md$/);
  assert.ok(videoMarkdownExport.content.includes("Video Prompt Pack"));
  assert.ok(videoMarkdownExport.content.includes("shot_001"));

  const videoProviderExport = await get(
    `/api/projects/${videoProject.id}/prompts/${compiledVideo.promptArtifact.id}/export?format=provider_pack`
  );
  assert.match(videoProviderExport.filename, /\.json$/);
  assert.equal(videoProviderExport.format, "provider_pack");
  assert.equal(videoProviderExport.content.includes("rdgcs_provider_prompt_pack_v1"), true);
  const videoProviderPack = JSON.parse(videoProviderExport.content);
  assert.equal(videoProviderPack.payload.kind, "video_prompt_pack");
  assert.equal(videoProviderPack.payload.shots.length, 4);

  return {
    projectId: videoProject.id,
    tagSetId: videoTagSet.id,
    promptArtifactId: compiledVideo.promptArtifact.id,
    shotCount: compiledVideo.pack.shots.length,
    durationSeconds: compiledVideo.pack.duration_seconds,
    aspectRatio: compiledVideo.pack.aspect_ratio,
    queuedJobId: queuedVideo.generationJob.id,
    generatedAssetId: completedVideoJob.assets[0].id,
    markdownExportBytes: videoMarkdownExport.sizeBytes,
    providerExportBytes: videoProviderExport.sizeBytes
  };
}

async function runShortDramaCompileSmoke() {
  const shortDramaProject = await post("/api/projects", {
    type: "short_drama",
    title: `Smoke Short Drama ${runId}`,
    description: "API mock smoke project for short drama production bible.",
    metadata: { smoke: true, runId, scope: "short_drama_pipeline" }
  });

  const compiled = await post(`/api/projects/${shortDramaProject.id}/short-drama/compile`, {
    sourceText:
      "女主在雨夜医院走廊发现一部旧手机，屏幕里出现明天的事故画面。她想阻止真相发生，却发现丈夫和医生都在隐藏同一个秘密。她回到公司寻找合同，发现老板早已安排好背叛。",
    title: `Smoke short drama bible ${runId}`,
    episodeCount: 3,
    episodeDurationSeconds: 24,
    shotsPerEpisode: 4,
    aspectRatio: "9:16",
    targetProvider: "generic",
    targetModel: "generic-video"
  });

  assert.ok(compiled.promptArtifact.id);
  assert.equal(compiled.bible.type, "production_bible");
  assert.equal(compiled.bible.episodes.length, 3);
  assert.ok(compiled.bible.characters.length >= 1, "Short drama bible did not infer characters.");
  assert.ok(compiled.bible.scenes.length >= 1, "Short drama bible did not infer scenes.");
  assert.equal(compiled.bible.video_prompt_pack.shots.length, 4);
  assert.equal(compiled.bible.video_prompt_pack.duration_seconds, 24);
  assert.equal(compiled.bible.video_prompt_pack.aspect_ratio, "9:16");
  assert.equal(compiled.bible.format.episode_duration_seconds, 24);
  assert.equal(compiled.bible.format.shots_per_episode, 4);
  assert.equal(compiled.bible.episodes[0].scenes[0].shots.length, 4);
  assert.equal(compiled.promptArtifact.parameters.episode_duration_seconds, 24);
  assert.equal(compiled.promptArtifact.parameters.shots_per_episode, 4);
  assert.equal(compiled.promptArtifact.parameters.aspect_ratio, "9:16");
  assert.ok(compiled.promptArtifact.positivePrompt.includes(compiled.bible.logline));

  const prompts = await get(`/api/projects/${shortDramaProject.id}/prompts`);
  const savedBible = prompts.items.find((item) => item.id === compiled.promptArtifact.id);
  assert.ok(savedBible, "Short drama production bible was not saved as a prompt artifact.");
  assert.equal(savedBible.promptJson.type, "production_bible");

  const jsonExport = await get(`/api/projects/${shortDramaProject.id}/prompts/${compiled.promptArtifact.id}/export`);
  assert.equal(jsonExport.format, "json");
  assert.match(jsonExport.filename, /\.json$/);
  assert.ok(jsonExport.content.includes("rdgcs_prompt_artifact_export_v1"));

  const markdownExport = await get(
    `/api/projects/${shortDramaProject.id}/prompts/${compiled.promptArtifact.id}/export?format=markdown`
  );
  assert.equal(markdownExport.format, "markdown");
  assert.ok(markdownExport.content.includes("Production Bible"));
  assert.ok(markdownExport.content.includes("Characters"));
  assert.ok(markdownExport.content.includes("Episodes"));

  const providerExport = await get(
    `/api/projects/${shortDramaProject.id}/prompts/${compiled.promptArtifact.id}/export?format=provider_pack`
  );
  const providerPack = JSON.parse(providerExport.content);
  assert.equal(providerPack.payload.kind, "production_bible");
  assert.equal(providerPack.payload.episodes.length, 3);
  assert.equal(providerPack.payload.videoPromptPack.shots.length, 4);

  return {
    projectId: shortDramaProject.id,
    promptArtifactId: compiled.promptArtifact.id,
    episodeCount: compiled.bible.episodes.length,
    characterCount: compiled.bible.characters.length,
    sceneCount: compiled.bible.scenes.length,
    shotsPerEpisode: compiled.bible.video_prompt_pack.shots.length,
    markdownExportBytes: markdownExport.sizeBytes,
    providerExportBytes: providerExport.sizeBytes
  };
}

async function runTemplateLibrarySmoke(project, baseTagSet) {
  const tagTemplateResponse = await post("/api/libraries/templates/tags", {
    templateKey: `smoke_image_tags_${runId}`,
    name: `Smoke Image Tags ${runId}`,
    contentType: "image",
    tags: {
      subject: ["template subject"],
      style: ["template style"],
      lighting: ["template lighting"],
      constraints: ["no watermark"]
    },
    dimensions: { smoke: true },
    enabled: true,
    metadata: { smoke: true, runId }
  });
  assert.ok(tagTemplateResponse.tagTemplate.id);

  const appliedTagTemplate = await post(
    `/api/projects/${project.id}/templates/tags/${tagTemplateResponse.tagTemplate.id}/apply`,
    {
      baseTagSetId: baseTagSet.id,
      mergeStrategy: "merge",
      name: `Smoke applied tags ${runId}`
    }
  );
  assert.ok(appliedTagTemplate.tagSet.id);
  assert.ok(appliedTagTemplate.tagSet.tags.subject.includes("template subject"));
  assert.ok(appliedTagTemplate.tagSet.tags.subject.includes("cyberpunk rain girl"));

  const promptTemplateResponse = await post("/api/libraries/templates/prompts", {
    templateKey: `smoke_image_prompt_${runId}`,
    name: `Smoke Image Prompt ${runId}`,
    category: "image",
    description: "API smoke prompt template.",
    templateBody: "Smoke prompt for {{projectTitle}} with {{subject}} and {{style}}.",
    variablesSchema: { subject: "string", style: "string" },
    outputSchema: {},
    enabled: true,
    metadata: { smoke: true, runId }
  });
  assert.ok(promptTemplateResponse.promptTemplate.id);

  const appliedPromptTemplate = await post(
    `/api/projects/${project.id}/templates/prompts/${promptTemplateResponse.promptTemplate.id}/apply`,
    {
      tagSetId: appliedTagTemplate.tagSet.id,
      title: `Smoke template prompt ${runId}`,
      variables: {
        subject: "template courier",
        style: "clean linework"
      }
    }
  );
  assert.ok(appliedPromptTemplate.promptArtifact.id);
  assert.match(appliedPromptTemplate.promptArtifact.positivePrompt, /template courier/);
  assert.equal(appliedPromptTemplate.promptArtifact.parameters.template_key, promptTemplateResponse.promptTemplate.templateKey);

  const disabledPromptTemplate = await patch(
    `/api/libraries/templates/prompts/${promptTemplateResponse.promptTemplate.id}`,
    { enabled: false }
  );
  assert.equal(disabledPromptTemplate.promptTemplate.enabled, false);

  const enabledTemplates = await get("/api/libraries/templates");
  assert.equal(
    enabledTemplates.prompts.some((template) => template.id === promptTemplateResponse.promptTemplate.id),
    false
  );
  const allTemplates = await get("/api/libraries/templates?includeDisabled=true");
  assert.equal(
    allTemplates.prompts.some((template) => template.id === promptTemplateResponse.promptTemplate.id && template.enabled === false),
    true
  );

  return {
    tagTemplateId: tagTemplateResponse.tagTemplate.id,
    appliedTagSetId: appliedTagTemplate.tagSet.id,
    promptTemplateId: promptTemplateResponse.promptTemplate.id,
    appliedPromptArtifactId: appliedPromptTemplate.promptArtifact.id,
    disabledPromptHiddenFromDefaultList: true
  };
}

async function runContentLibrarySmoke(project, baseTagSet) {
  const builtInSeed = await post("/api/libraries/content/seed?includeDisabled=true", {});
  const builtInPack = builtInSeed.packs.find((pack) => pack.packKey === "rdgcs_builtin_content_basics_v1");
  assert.ok(builtInPack, "Built-in content pack was not seeded.");
  assert.equal(builtInPack.sourceType, "built_in");
  assert.equal(builtInPack.reviewStatus, "reviewed");
  assert.ok(builtInSeed.items.length >= 36, "Built-in content seed should contain a useful first batch.");
  const builtInTypes = new Set(builtInSeed.items.map((item) => item.type));
  assert.ok(builtInTypes.size >= 8, "Built-in content seed should cover at least 8 content types.");
  for (const requiredType of [
    "scene",
    "profession",
    "expression",
    "pose",
    "makeup",
    "outfit",
    "prop",
    "lighting",
    "camera",
    "style",
    "negative_constraint"
  ]) {
    assert.ok(builtInTypes.has(requiredType), `Built-in content seed missing ${requiredType}.`);
  }

  const repeatedBuiltInSeed = await post("/api/libraries/content/seed?includeDisabled=true", {});
  assert.equal(
    repeatedBuiltInSeed.items.length,
    builtInSeed.items.length,
    "Built-in content seed should be idempotent."
  );

  const builtInPackList = await get("/api/libraries/content/packs?sourceType=built_in&reviewStatus=reviewed&includeDisabled=true");
  assert.ok(builtInPackList.items.some((pack) => pack.id === builtInPack.id));

  const builtInSceneSearch = await get(
    `/api/libraries/content/items?packId=${builtInPack.id}&type=scene&contentType=video&q=${encodeURIComponent("雨街")}&includeDisabled=true`
  );
  assert.ok(
    builtInSceneSearch.items.some((item) => item.itemKey === "scene_neon_rain_street"),
    "Built-in content scene search did not find the neon rain street."
  );
  assert.ok(builtInSceneSearch.items.every((item) => item.type === "scene"));

  const packResponse = await post("/api/libraries/content/packs", {
    packKey: `smoke_content_pack_${runId}`,
    name: `Smoke Content Pack ${runId}`,
    description: "API smoke content pack for scenes, outfits and expressions.",
    sourceType: "manual",
    license: "internal-smoke",
    language: "zh",
    enabled: true,
    reviewStatus: "reviewed",
    metadata: { smoke: true, runId }
  });
  assert.ok(packResponse.contentPack.id);
  assert.equal(packResponse.contentPack.reviewStatus, "reviewed");

  const sceneResponse = await post("/api/libraries/content/items", {
    packId: packResponse.contentPack.id,
    itemKey: `smoke_neon_rain_street_${runId}`,
    type: "scene",
    nameZh: "霓虹雨街",
    nameEn: "neon rain street",
    promptZh: "夜晚霓虹灯反射在湿润街面，雨滴和路灯形成电影感氛围。",
    promptEn: "night neon signs reflected on wet pavement, rain droplets and street lamps, cinematic mood",
    tags: ["scene", "rain", "neon"],
    dimensions: { weather: "rain", time: "night" },
    applicableContentTypes: ["image", "video"],
    riskLevel: "safe",
    enabled: true,
    sourceRef: "api-smoke",
    metadata: { smoke: true, runId }
  });
  assert.ok(sceneResponse.contentItem.id);
  assert.equal(sceneResponse.contentItem.type, "scene");
  assert.equal(sceneResponse.contentItem.packId, packResponse.contentPack.id);

  const expressionResponse = await post("/api/libraries/content/items", {
    packId: packResponse.contentPack.id,
    itemKey: `smoke_alert_glance_${runId}`,
    type: "expression",
    nameZh: "警觉回望",
    promptZh: "角色突然回头，眼神警觉，嘴角紧绷，像听见身后异常动静。",
    tags: ["expression", "micro-expression"],
    dimensions: { emotion: "alert" },
    applicableContentTypes: ["image", "video", "short_drama"],
    riskLevel: "safe",
    enabled: true,
    metadata: { smoke: true, runId }
  });
  assert.ok(expressionResponse.contentItem.id);

  const sceneItems = await get(
    `/api/libraries/content/items?packId=${packResponse.contentPack.id}&type=scene&contentType=image&q=${encodeURIComponent("霓虹")}`
  );
  assert.ok(sceneItems.items.some((item) => item.id === sceneResponse.contentItem.id));
  assert.ok(sceneItems.items.every((item) => item.type === "scene"));

  const reviewedPacks = await get("/api/libraries/content/packs?reviewStatus=reviewed&includeDisabled=true");
  assert.ok(reviewedPacks.items.some((item) => item.id === packResponse.contentPack.id));

  const updatedItem = await patch(`/api/libraries/content/items/${expressionResponse.contentItem.id}`, {
    enabled: false,
    riskLevel: "review",
    metadata: { smoke: true, runId, reviewed: false }
  });
  assert.equal(updatedItem.contentItem.enabled, false);
  assert.equal(updatedItem.contentItem.riskLevel, "review");

  const hiddenItems = await get(`/api/libraries/content/items?packId=${packResponse.contentPack.id}&type=expression`);
  assert.equal(hiddenItems.items.some((item) => item.id === expressionResponse.contentItem.id), false);
  const allExpressionItems = await get(
    `/api/libraries/content/items?packId=${packResponse.contentPack.id}&type=expression&includeDisabled=true`
  );
  assert.ok(allExpressionItems.items.some((item) => item.id === expressionResponse.contentItem.id));

  const usageResponse = await post(`/api/projects/${project.id}/content-usages`, {
    contentItemId: sceneResponse.contentItem.id,
    targetType: "tag_set",
    targetId: baseTagSet.id,
    usageContext: "API smoke applied scene item to tag set.",
    metadata: { smoke: true, runId }
  });
  assert.equal(usageResponse.contentUsage.projectId, project.id);
  assert.equal(usageResponse.contentUsage.contentItemId, sceneResponse.contentItem.id);

  const usageList = await get(`/api/projects/${project.id}/content-usages?targetType=tag_set&targetId=${baseTagSet.id}`);
  assert.ok(usageList.items.some((item) => item.id === usageResponse.contentUsage.id));

  return {
    builtInPackId: builtInPack.id,
    builtInItemCount: builtInSeed.items.length,
    builtInTypeCount: builtInTypes.size,
    packId: packResponse.contentPack.id,
    sceneItemId: sceneResponse.contentItem.id,
    expressionItemId: expressionResponse.contentItem.id,
    usageId: usageResponse.contentUsage.id,
    sceneFilterCount: sceneItems.items.length,
    disabledHiddenFromDefaultList: true
  };
}
