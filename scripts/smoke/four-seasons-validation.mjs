#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const apiUrl = (process.env.API_URL ?? "http://127.0.0.1:21187").replace(/\/$/, "");
const runId = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
const outputDir = join(process.cwd(), "storage", "validation-four-seasons", runId);
const selectedSchemeId = (process.env.VALIDATION_SELECTED_SCHEME ?? "").trim().toUpperCase();
const generateFinals = process.env.VALIDATION_GENERATE_FINALS === "true";

if (process.env.VALIDATION_FOUR_SEASONS !== "true") {
  throw new Error("Refusing to call real image provider. Re-run with VALIDATION_FOUR_SEASONS=true.");
}

const concept =
  "一年四季：冬的颓废，春的萌芽，夏的蓬勃，秋的收敛，经历四季，经历一载，是自然规律，也是人生。";

const schemes = [
  {
    id: "A",
    title: "诗意写实 / 电影感",
    intent:
      "同一位成年人和同一棵树贯穿四季，用电影摄影、克制表演和自然光表达人生循环。",
    tags: {
      subject: ["same contemplative adult protagonist", "same solitary tree as a life symbol"],
      scene: ["a quiet path beside one tree across four seasons", "subtle traces of time passing"],
      style: ["poetic cinematic realism", "premium film still", "naturalistic human emotion"],
      composition: ["single clear focal subject", "wide establishing frame with symbolic tree", "quiet negative space"],
      lighting: ["seasonal natural light", "soft atmospheric depth", "controlled contrast"],
      camera: ["35mm lens", "stable cinematic framing", "gentle depth of field"],
      mood: ["melancholy turning into renewal", "mature reflection", "life cycle"],
      usage: ["RDGCS VALIDATION-001 multi-option draft A"],
      details: ["winter decay", "spring budding", "summer vitality", "autumn restraint", "same person and tree"],
      negative: ["text", "logo", "watermark", "extra people", "distorted face", "inconsistent protagonist"],
      aspect_ratio: ["1:1"],
      duration: ["20 seconds"],
      shot_count: ["4"],
      narrative_beats: [
        "winter decline, spring germination, summer flourishing, autumn restraint, one year as one life"
      ],
      character_visuals: ["same face, same calm eyes, simple neutral coat, recognizable silhouette"],
      micro_actions: ["lowering head", "touching a new bud", "standing in bright wind", "looking back quietly"]
    }
  },
  {
    id: "B",
    title: "漫画分镜 / 四格叙事",
    intent:
      "用四格漫画节奏表达冬、春、夏、秋四个心理阶段，画面更清晰、角色动作更直接。",
    tags: {
      subject: ["same young protagonist in a four-panel seasonal life comic", "symbolic seed carried by hand"],
      scene: ["four connected seasonal panels", "winter room, spring street, summer field, autumn hill"],
      style: ["sequential comic illustration", "clean panel storytelling", "expressive but restrained manga realism"],
      composition: ["four-panel rhythm", "clear readable silhouettes", "panel-to-panel continuity"],
      lighting: ["cold blue winter", "fresh green spring", "bright golden summer", "soft amber autumn"],
      camera: ["medium shot", "close-up emotional beats", "readable comic framing"],
      mood: ["decline", "awakening", "growth", "acceptance"],
      usage: ["RDGCS VALIDATION-001 multi-option draft B"],
      details: ["same character design", "same seed motif", "seasonal emotional arc", "no speech bubbles"],
      negative: ["text", "logo", "watermark", "speech bubble", "random letters", "inconsistent character"],
      aspect_ratio: ["1:1"],
      duration: ["20 seconds"],
      shot_count: ["4"],
      narrative_beats: ["four panels: winter despair, spring first sprout, summer courage, autumn inward calm"],
      character_visuals: ["same hairstyle, same coat shape, same seed prop"],
      micro_actions: ["curling inward", "opening palm", "running forward", "closing eyes in acceptance"]
    }
  },
  {
    id: "C",
    title: "东方水墨 / 绘本隐喻",
    intent:
      "弱化具体人物，用枯枝、嫩芽、盛荷、落叶等意象承载人生阶段，适合做诗性视觉概念。",
    tags: {
      subject: ["symbolic human silhouette", "branch, sprout, blooming summer plant, falling autumn leaf"],
      scene: ["minimal poetic landscape", "seasonal nature cycle", "empty path through time"],
      style: ["eastern ink wash illustration", "contemporary picture book texture", "minimal poetic symbolism"],
      composition: ["asymmetric balance", "large quiet space", "seasonal symbols arranged as a life cycle"],
      lighting: ["misty winter gray", "fresh spring wash", "warm summer glow", "muted autumn gold"],
      camera: ["flat illustrative composition", "gentle top-down symbolic framing", "soft paper texture"],
      mood: ["decay", "germination", "abundance", "returning inward"],
      usage: ["RDGCS VALIDATION-001 multi-option draft C"],
      details: ["paper grain", "ink bleeding edges", "four seasons as one lifetime", "natural law and human life"],
      negative: ["text", "logo", "watermark", "photorealistic clutter", "overcrowded composition"],
      aspect_ratio: ["1:1"],
      duration: ["20 seconds"],
      shot_count: ["4"],
      narrative_beats: ["winter branch falls, spring bud rises, summer grows lush, autumn leaf returns"],
      character_visuals: ["small human silhouette, timeless clothing, no detailed facial identity"],
      micro_actions: ["pausing", "reaching toward sprout", "walking through heat", "releasing a leaf"]
    }
  }
];

const seasons = [
  {
    key: "winter",
    title: "冬的颓废",
    extra: ["winter decline", "bare branches", "cold silence", "the protagonist lowers their head"]
  },
  {
    key: "spring",
    title: "春的萌芽",
    extra: ["spring germination", "first green bud", "wet soil", "the protagonist notices new life"]
  },
  {
    key: "summer",
    title: "夏的蓬勃",
    extra: ["summer flourishing", "dense leaves", "strong sunlight", "the protagonist stands upright in wind"]
  },
  {
    key: "autumn",
    title: "秋的收敛",
    extra: ["autumn restraint", "falling leaves", "golden quiet", "the protagonist looks back with acceptance"]
  }
];

const result = await run();
console.log(JSON.stringify(result, null, 2));

async function run() {
  await assertRuntimeReady();
  mkdirSync(outputDir, { recursive: true });

  const project = await post("/api/projects", {
    type: "image",
    title: `VALIDATION-001 四季人生 ${runId}`,
    description: "四季人生图片方案生成与选择实验：3 个方案并行草图，视频只做创作流程验证。",
    metadata: {
      validation: true,
      validationId: "VALIDATION-001",
      runId,
      concept,
      videoGoal: "workflow_only"
    }
  });

  const preparedSchemes = [];
  for (const scheme of schemes) {
    const tagSet = await post(`/api/projects/${project.id}/tag-sets`, {
      name: `方案 ${scheme.id}：${scheme.title}`,
      tags: scheme.tags,
      missingFields: [],
      confirmedByUser: false,
      confirmationSummary: `VALIDATION-001 ${scheme.id} draft tags.`
    });
    const confirmedTagSet = await post(`/api/tag-sets/${tagSet.id}/confirm`, {
      confirmationSummary: `确认方案 ${scheme.id} 用于多方案草图并行验证。`
    });
    const compiled = await post(`/api/projects/${project.id}/prompts/compile-image`, {
      tagSetId: confirmedTagSet.id,
      title: `方案 ${scheme.id} 草图 Prompt`
    });
    preparedSchemes.push({
      ...scheme,
      tagSetId: confirmedTagSet.id,
      promptArtifactId: compiled.promptArtifact.id,
      positivePrompt: compiled.spec.positive_prompt,
      negativePrompt: compiled.spec.negative_prompt
    });
  }

  const draftBatch = await post(`/api/projects/${project.id}/images/batches`, {
    name: `VALIDATION-001 三方案草图 ${runId}`,
    priority: 100,
    maxAttempts: 1,
    items: preparedSchemes.map((scheme) => ({
      promptArtifactId: scheme.promptArtifactId,
      route: "image_draft",
      mode: "draft",
      size: "1024x1024",
      quality: "low",
      priority: 100,
      maxAttempts: 1
    })),
    metadata: {
      validation: true,
      validationId: "VALIDATION-001",
      runId,
      schemeIds: preparedSchemes.map((scheme) => scheme.id)
    }
  });

  runWorkerOnce("drafts", { concurrency: 3, mockVideo: false });
  const completedDraftBatch = await waitForBatch(draftBatch.batch.id, "three-option drafts");
  const draftAssets = await downloadAssetsForJobs({
    projectId: project.id,
    jobs: completedDraftBatch.jobs,
    schemes: preparedSchemes,
    stage: "draft"
  });

  const videoScheme = preparedSchemes.find((scheme) => scheme.id === (selectedSchemeId || "A")) ?? preparedSchemes[0];
  const videoPackResponse = await post(`/api/projects/${project.id}/prompts/compile-video`, {
    tagSetId: videoScheme.tagSetId,
    title: `四季人生视频流程验证 Prompt Pack - 方案 ${videoScheme.id}`,
    targetProvider: "seedance",
    targetModel: "seedance-video",
    shotCount: 4,
    durationSeconds: 20
  });

  let finalResult = null;
  if (generateFinals) {
    assert.ok(selectedSchemeId, "VALIDATION_SELECTED_SCHEME=A/B/C is required when VALIDATION_GENERATE_FINALS=true.");
    finalResult = await generateSelectedFinals({ projectId: project.id, schemeId: selectedSchemeId });
  }

  const report = {
    ok: true,
    apiUrl,
    runId,
    outputDir,
    projectId: project.id,
    concept,
    draftBatchId: draftBatch.batch.id,
    videoPromptArtifactId: videoPackResponse.promptArtifact.id,
    videoPromptPackTitle: videoPackResponse.pack.title,
    videoShotCount: videoPackResponse.pack.shots.length,
    videoDurationSeconds: videoPackResponse.pack.duration_seconds,
    schemes: preparedSchemes.map((scheme, index) => ({
      id: scheme.id,
      title: scheme.title,
      intent: scheme.intent,
      tagSetId: scheme.tagSetId,
      promptArtifactId: scheme.promptArtifactId,
      draftJobId: completedDraftBatch.jobs[index]?.id,
      draftAsset: draftAssets.find((asset) => asset.schemeId === scheme.id) ?? null
    })),
    selectedSchemeId: selectedSchemeId || null,
    finalResult
  };

  writeReport(report);
  return report;
}

async function generateSelectedFinals(input) {
  const selected = schemes.find((scheme) => scheme.id === input.schemeId);
  assert.ok(selected, `Unknown selected scheme "${input.schemeId}". Use A, B, or C.`);

  const compiledFinals = [];
  for (const season of seasons) {
    const tagSet = await post(`/api/projects/${input.projectId}/tag-sets`, {
      name: `方案 ${selected.id}：${season.title} 成片`,
      tags: {
        ...selected.tags,
        scene: [...selected.tags.scene, season.title],
        details: [...selected.tags.details, ...season.extra],
        usage: [`RDGCS VALIDATION-001 selected scheme ${selected.id} final ${season.key}`]
      },
      missingFields: [],
      confirmedByUser: true,
      confirmationSummary: `方案 ${selected.id} ${season.title} 成片标签。`
    });
    const compiled = await post(`/api/projects/${input.projectId}/prompts/compile-image`, {
      tagSetId: tagSet.id,
      title: `方案 ${selected.id} ${season.title} 成片 Prompt`
    });
    compiledFinals.push({ season, tagSetId: tagSet.id, promptArtifactId: compiled.promptArtifact.id });
  }

  const finalBatch = await post(`/api/projects/${input.projectId}/images/batches`, {
    name: `VALIDATION-001 方案 ${selected.id} 四季成片 ${runId}`,
    priority: 100,
    maxAttempts: 1,
    items: compiledFinals.map((item) => ({
      promptArtifactId: item.promptArtifactId,
      route: "image",
      mode: "final",
      size: "1024x1024",
      quality: "high",
      priority: 100,
      maxAttempts: 1
    })),
    metadata: {
      validation: true,
      validationId: "VALIDATION-001",
      runId,
      selectedSchemeId: selected.id,
      seasons: seasons.map((season) => season.key)
    }
  });

  runWorkerOnce("finals", { concurrency: 4, mockVideo: false });
  const completedFinalBatch = await waitForBatch(finalBatch.batch.id, "selected final seasons");
  const finalAssets = await downloadAssetsForJobs({
    projectId: input.projectId,
    jobs: completedFinalBatch.jobs,
    schemes: compiledFinals.map((item) => ({
      id: item.season.key,
      title: item.season.title,
      promptArtifactId: item.promptArtifactId
    })),
    stage: "final"
  });

  return {
    selectedSchemeId: selected.id,
    finalBatchId: finalBatch.batch.id,
    assets: finalAssets
  };
}

async function assertRuntimeReady() {
  assert.equal((await get("/health")).ok, true, "API health check failed.");
  assert.equal((await get("/health/db")).ok, true, "Database health check failed.");

  const aiConfig = await get("/api/ai-center/config");
  const imageRoute = aiConfig.runtime.routes.image;
  const draftRoute = aiConfig.runtime.routes.image_draft;
  const imageProvider = aiConfig.runtime.providers[imageRoute.providerKey];
  const draftProvider = aiConfig.runtime.providers[draftRoute.providerKey];
  assert.equal(Boolean(imageProvider?.apiKeyConfigured), true, "Image provider API key is not configured.");
  assert.equal(Boolean(draftProvider?.apiKeyConfigured), true, "Draft image provider API key is not configured.");
}

function runWorkerOnce(label, options) {
  const env = { ...process.env };
  delete env.AI_IMAGE_GENERATION_MOCK;
  delete env.AI_IMAGE_GENERATION_MOCK_FAIL;
  if (options.mockVideo) env.AI_VIDEO_GENERATION_MOCK = "true";
  env.GPT_IMAGE_2_TIMEOUT_SECONDS = env.GPT_IMAGE_2_TIMEOUT_SECONDS || "180";
  env.GENERATION_WORKER_CONCURRENCY = String(options.concurrency);
  env.GENERATION_WORKER_ID = `validation-four-seasons-${label}-${runId}`;

  const worker = spawnSync("pnpm", ["worker:once"], {
    cwd: process.cwd(),
    encoding: "utf8",
    env,
    timeout: 900_000
  });

  if (worker.status !== 0) {
    throw new Error(`Validation worker failed for ${label}:\n${worker.stdout}\n${worker.stderr}`);
  }
}

async function waitForBatch(batchId, label) {
  const startedAt = Date.now();
  const timeoutMs = 900_000;

  while (Date.now() - startedAt < timeoutMs) {
    const response = await get(`/api/generation-batches/${batchId}`);
    if (response.batch.status === "completed") return response;
    if (response.batch.status === "failed" || response.batch.status === "cancelled") {
      throw new Error(`${label} batch ${batchId} ended as ${response.batch.status}.`);
    }
    await sleep(60_000);
  }

  throw new Error(`${label} batch ${batchId} did not complete within ${Math.round(timeoutMs / 1000)}s.`);
}

async function downloadAssetsForJobs(input) {
  const projectAssets = await get(`/api/projects/${input.projectId}/assets`);
  const result = [];

  for (const [index, job] of input.jobs.entries()) {
    const scheme = input.schemes[index];
    const asset = projectAssets.items.find((item) => item.generationJobId === job.id && item.type === "image");
    assert.ok(asset, `No image asset found for ${input.stage} job ${job.id}.`);
    const safeTitle = scheme.title.replace(/[^\w\u4e00-\u9fa5-]+/g, "-").replace(/-+/g, "-");
    const filename = `${input.stage}-${scheme.id}-${safeTitle}.png`;
    const filePath = join(outputDir, filename);
    const buffer = await downloadAsset(asset.id);
    writeFileSync(filePath, buffer);
    result.push({
      schemeId: scheme.id,
      title: scheme.title,
      jobId: job.id,
      jobStatus: job.status,
      latencyMs: job.latencyMs,
      assetId: asset.id,
      mimeType: asset.mimeType,
      fileSizeBytes: asset.fileSizeBytes,
      filePath
    });
  }

  return result;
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

function writeReport(report) {
  writeFileSync(join(outputDir, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  const lines = [
    "# VALIDATION-001 四季人生图片方案生成与选择实验",
    "",
    `- Run ID: ${report.runId}`,
    `- Project ID: ${report.projectId}`,
    `- Concept: ${report.concept}`,
    `- Video Prompt Pack: ${report.videoPromptArtifactId} (${report.videoShotCount} shots / ${report.videoDurationSeconds}s)`,
    "",
    "## Draft Schemes",
    "",
    ...report.schemes.flatMap((scheme) => [
      `### ${scheme.id}. ${scheme.title}`,
      "",
      scheme.intent,
      "",
      `- Tag Set: ${scheme.tagSetId}`,
      `- Prompt Artifact: ${scheme.promptArtifactId}`,
      `- Draft Job: ${scheme.draftJobId}`,
      `- Draft Asset: ${scheme.draftAsset?.assetId ?? "n/a"}`,
      `- File: ${scheme.draftAsset?.filePath ?? "n/a"}`,
      ""
    ]),
    "## Next",
    "",
    "Choose A, B, or C. To generate the selected four-season final set:",
    "",
    "```bash",
    "VALIDATION_FOUR_SEASONS=true VALIDATION_SELECTED_SCHEME=A VALIDATION_GENERATE_FINALS=true pnpm validation:four-seasons",
    "```",
    ""
  ];
  writeFileSync(join(outputDir, "report.md"), lines.join("\n"));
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
