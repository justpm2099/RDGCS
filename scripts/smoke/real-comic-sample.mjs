#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const apiUrl = (process.env.API_URL ?? "http://127.0.0.1:21187").replace(/\/$/, "");
const runId = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
const outputDir = join(process.cwd(), "storage", "real-comic-samples", runId);

if (process.env.REAL_COMIC_SAMPLE !== "true") {
  throw new Error("Refusing to call real image provider. Re-run with REAL_COMIC_SAMPLE=true.");
}

await assertRuntimeReady();

const project = await post("/api/projects", {
  type: "image",
  title: `Real Comic Sample ${runId}`,
  description: "真实漫画小样保护式验收：2 格 comic batch。",
  metadata: { smoke: true, realComicSample: true, runId }
});

const tagSet = await post(`/api/projects/${project.id}/tag-sets`, {
  name: "真实漫画小样标签",
  tags: {
    subject: ["young courier Mira", "glowing old phone"],
    style: ["sequential comic", "cinematic rain night illustration"],
    scene: ["neon rainy street", "narrow alley"],
    lighting: ["teal and magenta neon", "warm amber street light"],
    composition: ["readable comic panels", "clear focal subject"],
    negative: ["watermark", "random text", "inconsistent face"]
  },
  missingFields: [],
  confirmedByUser: true
});

const compiled = await post(`/api/projects/${project.id}/prompts/compile-image`, {
  tagSetId: tagSet.id,
  title: "真实漫画小样基础 Prompt"
});

const payload = {
  basePromptArtifactId: compiled.promptArtifact.id,
  name: `真实漫画小样 ${runId}`,
  storyline: "Mira finds a glowing old phone in the rain. The phone shows a warning from tomorrow.",
  panelCount: 2,
  character: {
    name: "Mira",
    description: "A calm young courier in a neon rainstorm.",
    ageIdentity: "20-year-old city courier",
    facialFeatures: ["amber eyes", "small scar on left cheek"],
    hairstyle: "short wet black hair",
    visualTraits: ["slim posture", "alert eyes"],
    wardrobe: ["transparent raincoat", "black messenger bag", "white sneakers"],
    colorPalette: ["teal", "magenta", "warm amber"],
    bodyType: "slim, quick movement",
    expression: "calm but tense",
    consistencyNotes: ["same face", "same hairstyle", "same raincoat", "same bag"],
    forbiddenChanges: ["different hairstyle", "changed outfit", "extra accessories"]
  },
  route: "image",
  mode: "draft",
  quality: "low",
  size: "1024x1024",
  priority: 100,
  maxAttempts: 1,
  metadata: { smoke: true, realComicSample: true, runId }
};

const preview = await post(`/api/projects/${project.id}/images/comic-storyboard/preview`, payload);
assert.equal(preview.storyboard.length, 2);
const batchResponse = await post(`/api/projects/${project.id}/images/comic-batches`, {
  ...payload,
  panels: preview.storyboard
});
assert.equal(batchResponse.jobs.length, 2);

runWorkerOnce();
const completed = await waitForBatch(batchResponse.batch.id);
const jobs = completed.jobs;
assert.equal(jobs.filter((job) => job.status === "completed").length, 2);

const assets = (await get(`/api/projects/${project.id}/assets`)).items.filter((asset) =>
  jobs.some((job) => job.id === asset.generationJobId)
);
assert.equal(assets.length, 2);

mkdirSync(outputDir, { recursive: true });
for (const [index, asset] of assets.entries()) {
  const buffer = await downloadAsset(asset.id);
  writeFileSync(join(outputDir, `panel-${index + 1}.png`), buffer);
}

console.log(
  JSON.stringify(
    {
      ok: true,
      apiUrl,
      runId,
      outputDir,
      projectId: project.id,
      batchId: batchResponse.batch.id,
      jobs: jobs.map((job) => ({ id: job.id, status: job.status, latencyMs: job.latencyMs })),
      assets: assets.map((asset) => ({ id: asset.id, fileSizeBytes: asset.fileSizeBytes }))
    },
    null,
    2
  )
);

async function assertRuntimeReady() {
  assert.equal((await get("/health")).ok, true);
  assert.equal((await get("/health/db")).ok, true);
  const aiConfig = await get("/api/ai-center/config");
  const route = aiConfig.runtime.routes.image_draft ?? aiConfig.runtime.routes.image;
  const provider = aiConfig.runtime.providers[route.providerKey];
  assert.equal(Boolean(provider?.apiKeyConfigured), true, "Image provider API key is not configured.");
}

function runWorkerOnce() {
  const env = { ...process.env };
  delete env.AI_IMAGE_GENERATION_MOCK;
  delete env.AI_IMAGE_GENERATION_MOCK_FAIL;
  env.GENERATION_WORKER_CONCURRENCY = "2";
  env.GENERATION_WORKER_ID = `real-comic-sample-${runId}`;
  const worker = spawnSync("pnpm", ["worker:once"], {
    cwd: process.cwd(),
    encoding: "utf8",
    env,
    timeout: 600_000
  });
  if (worker.status !== 0) {
    throw new Error(`Real comic worker failed:\n${worker.stdout}\n${worker.stderr}`);
  }
}

async function waitForBatch(batchId) {
  const startedAt = Date.now();
  const timeoutMs = 600_000;
  while (Date.now() - startedAt < timeoutMs) {
    const response = await get(`/api/generation-batches/${batchId}`);
    if (response.batch.status === "completed") return response;
    if (response.batch.status === "failed" || response.batch.status === "cancelled") {
      throw new Error(`Comic batch ${batchId} ended as ${response.batch.status}.`);
    }
    await sleep(2500);
  }
  throw new Error(`Comic batch ${batchId} did not complete within ${Math.round(timeoutMs / 1000)}s.`);
}

async function downloadAsset(assetId) {
  const response = await fetch(`${apiUrl}/api/assets/${assetId}/content`);
  if (!response.ok) throw new Error(`Could not download asset ${assetId}: ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  assert.ok(buffer.length > 0);
  return buffer;
}

async function get(path) {
  return request("GET", path);
}

async function post(path, body) {
  return request("POST", path, body);
}

async function request(method, path, body) {
  const response = await fetch(`${apiUrl}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${method} ${path} failed: ${response.status} ${JSON.stringify(data)}`);
  }
  return data;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
