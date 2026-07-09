#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const apiUrl = (process.env.API_URL ?? "http://127.0.0.1:21187").replace(/\/$/, "");
const runId = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
const outputDir = join(process.cwd(), "storage", "age-gender-character-validation", runId);
const fullRun = process.env.RDGCS_AGE_GENDER_FULL === "true";
const realImage = process.env.RDGCS_AGE_GENDER_REAL_IMAGE === "true";
const ages = [18, 22, 28, 32, 36, 40, 44, 48, 52, 58, 62, 70, 80, 90];
const genders = [
  { key: "female", label: "女性" },
  { key: "male", label: "男性" }
];

const variants = fullRun
  ? genders.flatMap((gender) => ages.map((age) => ({ gender, age })))
  : [{ gender: genders[0], age: 18 }];

const report = await run();
console.log(JSON.stringify(report, null, 2));

async function run() {
  await assertRuntimeReady();
  mkdirSync(outputDir, { recursive: true });

  const project = await post("/api/projects", {
    type: "image",
    title: `Age Gender Character Validation ${runId}`,
    description: "验证短需求到意图标签、Prompt、队列任务、资产生成的完整链路。",
    metadata: {
      validation: true,
      validationId: "AGE-GENDER-CHARACTER",
      runId,
      shortRequirement: "亚洲东方人，现代风格，衣着与年龄相对应，职业随机。",
      expectedVariantCount: variants.length,
      mode: realImage ? "real-image-generation" : "mock-image-generation"
    }
  });

  const prepared = [];
  for (const [index, variant] of variants.entries()) {
    prepared.push(await prepareVariant(project.id, variant));
    if (realImage && fullRun && index < variants.length - 1) {
      await sleep(5000);
    }
  }

  const batch = await post(`/api/projects/${project.id}/images/batches`, {
    name: `Age gender character batch ${runId}`,
    items: prepared.map((item) => ({
      promptArtifactId: item.promptArtifactId,
      route: "image",
      mode: fullRun ? "standard" : "draft",
      size: "1024x1024",
      quality: fullRun ? "high" : "low",
      priority: 80,
      maxAttempts: realImage ? 3 : 1
    })),
    priority: 80,
    maxAttempts: realImage ? 3 : 1,
    metadata: {
      validationId: "AGE-GENDER-CHARACTER",
      runId,
      variantCount: prepared.length,
      realImage
    }
  });

  await runWorkerUntilDone(batch.batch.id, prepared.length);
  const batchState = await get(`/api/generation-batches/${batch.batch.id}`);
  const projectJobs = await get(`/api/projects/${project.id}/generation-jobs`);
  const assets = await get(`/api/projects/${project.id}/assets`);

  const results = [];
  for (const [index, item] of prepared.entries()) {
    const job = projectJobs.items.find((candidate) => candidate.id === batch.jobs[index].id);
    assert.ok(job, `Missing job for ${item.genderLabel} ${item.age}.`);
    const asset = assets.items.find((candidate) => candidate.generationJobId === job.id && candidate.type === "image");
    assert.ok(asset, `Missing image asset for ${item.genderLabel} ${item.age}.`);
    const filePath = join(outputDir, `${item.genderKey}-${item.age}.png`);
    writeFileSync(filePath, await downloadAsset(asset.id));
    results.push({
      ...item,
      jobId: job.id,
      jobStatus: job.status,
      assetId: asset.id,
      assetMimeType: asset.mimeType,
      assetFileSizeBytes: asset.fileSizeBytes,
      filePath
    });
  }

  const summary = summarize(results);
  const output = {
    ok: true,
    apiUrl,
    runId,
    outputDir,
    projectId: project.id,
    batchId: batch.batch.id,
    batchStatus: batchState.batch.status,
    mode: realImage ? "real-image-generation" : "mock-image-generation",
    variantCount: results.length,
    summary,
    results
  };
  writeReport(output);
  return output;
}

async function prepareVariant(projectId, variant) {
  const rawInput = buildRawInput(variant);
  const session = await post(`/api/projects/${projectId}/intent-sessions`, {
    rawInput,
    contentType: "image"
  });
  const tags = normalizeTags(session.analysis.suggested_tags);
  const tagSet = await post(`/api/projects/${projectId}/tag-sets`, {
    intentSessionId: session.intentSession.id,
    name: `${variant.gender.label} ${variant.age}岁 AI 自动标签`,
    tags,
    missingFields: session.analysis.missing_fields ?? [],
    confirmedByUser: true,
    confirmationSummary: "验证任务自动确认：保留 AI 从简短需求补全的标签。"
  });
  const compiled = await post(`/api/projects/${projectId}/prompts/compile-image`, {
    tagSetId: tagSet.id,
    targetProvider: "generic",
    targetModel: "generic-image",
    title: `${variant.gender.label} ${variant.age}岁现代东方人物 Prompt`
  });

  return {
    genderKey: variant.gender.key,
    genderLabel: variant.gender.label,
    age: variant.age,
    rawInput,
    intentSessionId: session.intentSession.id,
    intentAiModel: session.intentSession.aiModel,
    confidence: session.analysis.confidence,
    knownFieldCount: session.analysis.known_fields.length,
    missingFieldCount: session.analysis.missing_fields.length,
    suggestedQuestionCount: session.analysis.suggested_questions.length,
    tagSetId: tagSet.id,
    tagDimensionCount: Object.keys(tags).length,
    tagCount: countTags(tags),
    tagDimensionCounts: Object.fromEntries(Object.entries(tags).map(([key, values]) => [key, values.length])),
    tags,
    promptArtifactId: compiled.promptArtifact.id,
    compilerVersion: compiled.promptArtifact.compilerVersion,
    promptAspectRatio: compiled.spec.parameters.aspect_ratio,
    positivePromptPreview: truncate(compiled.spec.positive_prompt, 700),
    negativePromptPreview: truncate(compiled.spec.negative_prompt, 320)
  };
}

function buildRawInput({ gender, age }) {
  return [
    `请生成一张同一位亚洲东方${gender.label}角色在${age}岁时的现代人物单图。`,
    "衣着与年龄相对应，职业随机不限制。",
    "重点验证同一角色在不同年龄阶段的外貌、气质、服装、职业感和生活阅历差异。",
    "请自动补全可用于图片生成的主体、风格、构图、光线、镜头、场景、情绪、细节和负面约束标签。"
  ].join("");
}

function normalizeTags(tags) {
  const normalized = {};
  for (const [key, values] of Object.entries(tags ?? {})) {
    const cleaned = [...new Set(values.map((value) => String(value).trim()).filter(Boolean))];
    if (cleaned.length > 0) normalized[key] = cleaned;
  }
  return normalized;
}

function countTags(tags) {
  return Object.values(tags).reduce((sum, values) => sum + values.length, 0);
}

function summarize(results) {
  const dimensions = results.map((item) => item.tagDimensionCount);
  const tags = results.map((item) => item.tagCount);
  return {
    totalImages: results.length,
    completedJobs: results.filter((item) => item.jobStatus === "completed").length,
    avgTagDimensions: average(dimensions),
    minTagDimensions: Math.min(...dimensions),
    maxTagDimensions: Math.max(...dimensions),
    avgTags: average(tags),
    minTags: Math.min(...tags),
    maxTags: Math.max(...tags),
    intentModels: [...new Set(results.map((item) => item.intentAiModel))],
    dimensionsSeen: [...new Set(results.flatMap((item) => Object.keys(item.tags)))].sort()
  };
}

function average(values) {
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2));
}

async function assertRuntimeReady() {
  assert.equal((await get("/health")).ok, true, "API health check failed.");
  assert.equal((await get("/health/db")).ok, true, "Database health check failed.");
  const aiConfig = await get("/api/ai-center/config");
  assert.ok(aiConfig.runtime.routes.intent, "AI Center config missing intent route.");
  assert.ok(aiConfig.runtime.routes.image, "AI Center config missing image route.");
  if (realImage) {
    const imageRoute = aiConfig.runtime.routes.image;
    const imageProvider = aiConfig.runtime.providers[imageRoute.providerKey];
    assert.equal(Boolean(imageProvider?.apiKeyConfigured), true, "Image provider API key is not configured.");
  }
}

async function runWorkerUntilDone(batchId, jobCount) {
  const timeoutMs = realImage ? Math.max(420_000, jobCount * 210_000) : 120_000;
  const startedAt = Date.now();
  let attempt = 0;

  while (Date.now() - startedAt < timeoutMs) {
    attempt += 1;
    runWorkerOnce(attempt);
    const state = await get(`/api/generation-batches/${batchId}`);
    if (state.batch.status === "completed") return;
    if (state.batch.status === "failed" || state.batch.status === "cancelled") {
      throw new Error(`Batch ${batchId} ended as ${state.batch.status}.`);
    }
    await sleep(1000);
  }

  throw new Error(`Batch ${batchId} did not complete within ${Math.round(timeoutMs / 1000)}s.`);
}

function runWorkerOnce(attempt) {
  const env = {
    ...process.env,
    GENERATION_WORKER_CONCURRENCY: realImage ? "1" : "8",
    GENERATION_WORKER_ID: `age-gender-character-${runId}-${attempt}`
  };
  if (realImage) {
    delete env.AI_IMAGE_GENERATION_MOCK;
    delete env.AI_IMAGE_GENERATION_MOCK_FAIL;
  } else {
    env.AI_IMAGE_GENERATION_MOCK = "true";
  }

  const worker = spawnSync("pnpm", ["worker:once"], {
    cwd: process.cwd(),
    encoding: "utf8",
    env,
    timeout: realImage ? 900_000 : 120_000
  });
  if (worker.status !== 0) {
    throw new Error(`Worker failed on attempt ${attempt}:\n${worker.stdout}\n${worker.stderr}`);
  }
}

async function downloadAsset(assetId) {
  const response = await fetch(`${apiUrl}/api/assets/${assetId}/content`);
  if (!response.ok) {
    throw new Error(`Could not download asset ${assetId}: ${response.status} ${response.statusText}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  assert.ok(buffer.length > 0, `Asset ${assetId} content was empty.`);
  return buffer;
}

function writeReport(input) {
  writeFileSync(join(outputDir, "report.json"), `${JSON.stringify(input, null, 2)}\n`);
  const lines = [
    "# 年龄/性别人物生成链路验证",
    "",
    `- Run ID: ${input.runId}`,
    `- Mode: ${input.mode}`,
    `- Project: ${input.projectId}`,
    `- Batch: ${input.batchId}`,
    `- Batch Status: ${input.batchStatus}`,
    `- Output Dir: ${input.outputDir}`,
    "",
    "## 自动补全统计",
    "",
    `- 图片数: ${input.summary.totalImages}`,
    `- 完成 job: ${input.summary.completedJobs}`,
    `- 平均维度数: ${input.summary.avgTagDimensions} (${input.summary.minTagDimensions}-${input.summary.maxTagDimensions})`,
    `- 平均标签数: ${input.summary.avgTags} (${input.summary.minTags}-${input.summary.maxTags})`,
    `- Intent 模型: ${input.summary.intentModels.join(", ")}`,
    `- 出现过的维度: ${input.summary.dimensionsSeen.join(", ")}`,
    "",
    "## 变体",
    "",
    ...input.results.flatMap((item) => [
      `### ${item.genderLabel} ${item.age}岁`,
      "",
      `- Job: ${item.jobId} / ${item.jobStatus}`,
      `- Asset: ${item.assetId}`,
      `- File: ${item.filePath}`,
      `- 维度数/标签数: ${item.tagDimensionCount}/${item.tagCount}`,
      `- 维度分布: ${JSON.stringify(item.tagDimensionCounts)}`,
      "",
      "Prompt Preview:",
      "",
      "```text",
      item.positivePromptPreview,
      "```",
      ""
    ])
  ];
  writeFileSync(join(outputDir, "report.md"), `${lines.join("\n")}\n`);
}

async function get(path) {
  return fetchJson(`${apiUrl}${path}`);
}

async function post(path, body) {
  return fetchJson(`${apiUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

async function fetchJson(url, init) {
  const maxAttempts = init?.method === "POST" ? 3 : 1;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetch(url, init);
      const text = await response.text();
      if (!response.ok) {
        const error = new Error(`${response.status} ${response.statusText}: ${text}`);
        if (attempt < maxAttempts && isRetryableHttpError(response.status, text)) {
          lastError = error;
          await sleep(retryDelayMs(response.status, attempt));
          continue;
        }
        throw error;
      }
      return text ? JSON.parse(text) : null;
    } catch (error) {
      if (attempt < maxAttempts && isRetryableNetworkError(error)) {
        lastError = error;
        await sleep(retryDelayMs(0, attempt));
        continue;
      }
      throw error;
    }
  }

  throw lastError ?? new Error(`Request failed: ${url}`);
}

function truncate(value, maxLength) {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}...` : value;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableHttpError(status, text) {
  return status === 429 || status === 502 || status === 503 || status === 504 || /timeout|temporarily unavailable/i.test(text);
}

function isRetryableNetworkError(error) {
  return error instanceof Error && /timeout|temporarily unavailable|fetch failed|ECONNRESET|ETIMEDOUT/i.test(error.message);
}

function retryDelayMs(status, attempt) {
  if (status === 429) return 20_000 * attempt;
  return 2500 * attempt;
}
