#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const apiUrl = (process.env.API_URL ?? "http://127.0.0.1:21187").replace(/\/$/, "");
const runId = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
const outputDir = join(process.cwd(), "storage", "real-image-samples", runId);

if (process.env.REAL_IMAGE_SAMPLE !== "true") {
  throw new Error("Refusing to call real image provider. Re-run with REAL_IMAGE_SAMPLE=true.");
}

const sampleTags = {
  subject: ["single ceramic teacup", "tiny glowing blue planet floating above the cup"],
  scene: ["quiet wooden desk", "soft morning window light", "minimal background"],
  style: ["clean product photography", "gentle magical realism", "high-end editorial still life"],
  composition: ["centered subject", "square composition", "clear silhouette"],
  lighting: ["soft natural light", "subtle rim light", "delicate shadows"],
  camera: ["50mm lens", "shallow depth of field", "eye-level product shot"],
  mood: ["calm", "warm", "wonder"],
  usage: ["RDGCS real image workflow acceptance sample"],
  details: ["fine ceramic texture", "blue atmospheric glow", "realistic reflections"],
  negative: ["text", "logo", "watermark", "human hands", "extra objects", "cluttered background"],
  aspect_ratio: ["1:1"]
};

const refinementInstruction = [
  "Use the confirmed draft as the source direction.",
  "Keep the centered teacup and floating tiny blue planet composition.",
  "Upgrade to final high-quality product photography with cleaner ceramic texture, richer glow, sharper reflections, and polished lighting."
].join(" ");

const result = await run();
console.log(JSON.stringify(result, null, 2));

async function run() {
  await assertRuntimeReady();

  const project = await fetchJson(`${apiUrl}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "image",
      title: `Real Image Sample ${runId}`,
      description: "真实图片小样验收：草图 -> 选择来源 -> 高清 Prompt -> 高清图。",
      metadata: { smoke: true, realImageSample: true, runId }
    })
  });

  const tagSet = await fetchJson(`${apiUrl}/api/projects/${project.id}/tag-sets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "真实图片小样标签",
      tags: sampleTags,
      missingFields: [],
      confirmedByUser: false
    })
  });

  const confirmedTagSet = await fetchJson(`${apiUrl}/api/tag-sets/${tagSet.id}/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirmationSummary: "真实图片小样验收标签确认。" })
  });

  const compiled = await fetchJson(`${apiUrl}/api/projects/${project.id}/prompts/compile-image`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tagSetId: confirmedTagSet.id,
      title: "真实图片小样草图 Prompt"
    })
  });

  const draftJob = await enqueueImage(project.id, compiled.promptArtifact.id, {
    route: "image_draft",
    mode: "draft",
    quality: "low"
  });
  runWorkerOnce("draft");
  const completedDraftJob = await waitForJob(draftJob.generationJob.id, "draft");
  const draftAsset = firstImageAsset(completedDraftJob.assets, "draft");
  const confirmedDraftAsset = await fetchJson(`${apiUrl}/api/assets/${draftAsset.id}/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirmationSummary: "真实小样验收：选择该草图作为高清来源。" })
  });

  const refined = await fetchJson(`${apiUrl}/api/projects/${project.id}/prompts/refine-image`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      promptArtifactId: compiled.promptArtifact.id,
      sourceAssetId: confirmedDraftAsset.id,
      refinementInstruction,
      title: "真实图片小样高清 Prompt"
    })
  });

  const finalJob = await enqueueImage(project.id, refined.promptArtifact.id, {
    route: "image",
    mode: "final",
    quality: "high"
  });
  runWorkerOnce("final");
  const completedFinalJob = await waitForJob(finalJob.generationJob.id, "final");
  const finalAsset = firstImageAsset(completedFinalJob.assets, "final");

  mkdirSync(outputDir, { recursive: true });
  const draftPath = await downloadAsset(draftAsset.id, "draft.png");
  const finalPath = await downloadAsset(finalAsset.id, "final.png");

  const projectAssets = await fetchJson(`${apiUrl}/api/projects/${project.id}/assets`);

  return {
    ok: true,
    apiUrl,
    runId,
    outputDir,
    projectId: project.id,
    tagSetId: confirmedTagSet.id,
    draftPromptArtifactId: compiled.promptArtifact.id,
    refinedPromptArtifactId: refined.promptArtifact.id,
    draftJob: summarizeJob(completedDraftJob.generationJob),
    finalJob: summarizeJob(completedFinalJob.generationJob),
    confirmedDraftAssetId: confirmedDraftAsset.id,
    draftAsset: summarizeAsset(draftAsset, draftPath),
    finalAsset: summarizeAsset(finalAsset, finalPath),
    projectAssetCount: projectAssets.items.length
  };
}

async function assertRuntimeReady() {
  const health = await fetchJson(`${apiUrl}/health`);
  assert.equal(health.ok, true, "API health check failed.");
  const db = await fetchJson(`${apiUrl}/health/db`);
  assert.equal(db.ok, true, "Database health check failed.");

  const aiConfig = await fetchJson(`${apiUrl}/api/ai-center/config`);
  const imageRoute = aiConfig.runtime.routes.image;
  const draftRoute = aiConfig.runtime.routes.image_draft;
  const imageProvider = aiConfig.runtime.providers[imageRoute.providerKey];
  const draftProvider = aiConfig.runtime.providers[draftRoute.providerKey];

  assert.equal(Boolean(imageProvider?.apiKeyConfigured), true, "Image provider API key is not configured.");
  assert.equal(Boolean(draftProvider?.apiKeyConfigured), true, "Draft image provider API key is not configured.");
}

async function enqueueImage(projectId, promptArtifactId, input) {
  return fetchJson(`${apiUrl}/api/projects/${projectId}/images/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      promptArtifactId,
      route: input.route,
      mode: input.mode,
      size: "1024x1024",
      quality: input.quality,
      priority: 100,
      maxAttempts: 1
    })
  });
}

function runWorkerOnce(label) {
  const env = { ...process.env };
  delete env.AI_IMAGE_GENERATION_MOCK;
  delete env.AI_IMAGE_GENERATION_MOCK_FAIL;
  env.GENERATION_WORKER_CONCURRENCY = "1";
  env.GENERATION_WORKER_ID = `real-image-sample-${label}-${runId}`;

  const worker = spawnSync("pnpm", ["worker:once"], {
    cwd: process.cwd(),
    encoding: "utf8",
    env,
    timeout: 420_000
  });

  if (worker.status !== 0) {
    throw new Error(`Real image worker failed for ${label}:\n${worker.stdout}\n${worker.stderr}`);
  }
}

async function waitForJob(jobId, label) {
  const startedAt = Date.now();
  const timeoutMs = 420_000;

  while (Date.now() - startedAt < timeoutMs) {
    const response = await fetchJson(`${apiUrl}/api/generation-jobs/${jobId}`);
    if (response.generationJob.status === "completed") return response;
    if (response.generationJob.status === "failed" || response.generationJob.status === "cancelled") {
      throw new Error(
        `${label} image job ${jobId} ended as ${response.generationJob.status}: ${
          response.generationJob.errorMessage ?? "no error message"
        }`
      );
    }
    await sleep(2500);
  }

  throw new Error(`${label} image job ${jobId} did not complete within ${Math.round(timeoutMs / 1000)}s.`);
}

function firstImageAsset(assets, label) {
  const asset = assets.find((item) => item.type === "image");
  assert.ok(asset, `${label} image job did not produce an image asset.`);
  return asset;
}

async function downloadAsset(assetId, filename) {
  const response = await fetch(`${apiUrl}/api/assets/${assetId}/content`);
  if (!response.ok) {
    throw new Error(`Could not download asset ${assetId}: ${response.status} ${response.statusText}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  assert.ok(buffer.length > 0, `Asset ${assetId} content was empty.`);
  const filePath = join(outputDir, filename);
  writeFileSync(filePath, buffer);
  return filePath;
}

function summarizeJob(job) {
  return {
    id: job.id,
    provider: `${job.providerKey}/${job.modelKey}`,
    status: job.status,
    attempts: `${job.attemptCount}/${job.maxAttempts}`,
    latencyMs: job.latencyMs,
    resultAssetCount: job.resultAssetCount
  };
}

function summarizeAsset(asset, filePath) {
  return {
    id: asset.id,
    uri: asset.uri,
    mimeType: asset.mimeType,
    fileSizeBytes: asset.fileSizeBytes,
    isFavorite: asset.isFavorite,
    status: asset.status,
    filePath
  };
}

async function fetchJson(url, init) {
  const response = await fetch(url, init);
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}: ${text}`);
  }
  return text ? JSON.parse(text) : null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
