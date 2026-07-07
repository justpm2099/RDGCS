#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const apiUrl = (process.env.API_URL ?? "http://127.0.0.1:21187").replace(/\/$/, "");
const runId = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
const outputDir = join(process.cwd(), "storage", "validation-four-seasons-profile", runId);
const concept =
  "一年四季：冬的颓废，春的萌芽，夏的蓬勃，秋的收敛，经历四季，经历一载，是自然规律，也是人生。";

const baseTags = {
  subject: ["one consistent human protagonist", "life journey through four seasons"],
  scene: ["winter decay, spring sprout, summer flourishing, autumn restraint", "nature cycle as life metaphor"],
  style: ["poetic visual concept", "human-centered seasonal symbolism"],
  composition: ["single protagonist as main subject", "four seasons arranged around the person"],
  lighting: ["cold winter light to warm summer light to calm autumn light"],
  camera: ["clear eye-level framing", "readable focal subject"],
  mood: ["decay, renewal, growth, inward acceptance"],
  details: ["winter fatigue", "spring germination", "summer vitality", "autumn restraint"],
  negative: ["season as person", "empty landscape without protagonist", "random collage", "unclear seasonal division"]
};

const profiles = [
  {
    key: "commercial_poster",
    label: "商业海报",
    title: "四季人生商业海报",
    expectedTerms: ["commercial poster design", "headline space"],
    profile: {
      usage: "commercial_poster",
      audience: "品牌活动与内容宣发受众",
      platform: "线上海报 / 活动物料",
      format: "cover",
      tone: "高级、凝练、具备传播记忆点",
      goal: "conversion",
      detailLevel: "rich",
      visualPriorities: ["强主体", "标题留白", "品牌感", "高对比", "一眼可读"],
      notes: "画面需要保留标题区域，适合商业宣传。"
    }
  },
  {
    key: "illustration",
    label: "插画作品",
    title: "四季人生插画作品",
    expectedTerms: ["complete illustration artwork", "cohesive art direction"],
    profile: {
      usage: "illustration",
      audience: "插画欣赏者与作品集读者",
      platform: "作品集 / 插画发布",
      format: "single_image",
      tone: "诗意、完整、审美优先",
      goal: "showcase",
      detailLevel: "rich",
      visualPriorities: ["风格统一", "细节层次", "材质表现", "情绪完整"],
      notes: "强调画面完整度和情绪层次。"
    }
  },
  {
    key: "moments_post",
    label: "朋友圈发布",
    title: "四季人生朋友圈发布",
    expectedTerms: ["personal social post image", "caption pairing"],
    profile: {
      usage: "moments_post",
      audience: "熟人关系与泛社交联系人",
      platform: "朋友圈",
      format: "single_image",
      tone: "自然、共鸣、不过度商业化",
      goal: "resonance",
      detailLevel: "controlled",
      visualPriorities: ["情绪明确", "画面干净", "容易理解", "适合配文"],
      notes: "像一张可以配文字分享的人生感悟图。"
    }
  },
  {
    key: "social_share",
    label: "社交媒体分享",
    title: "四季人生社交媒体分享",
    expectedTerms: ["social media share visual", "scroll-stopping"],
    profile: {
      usage: "social_share",
      audience: "信息流内容消费者",
      platform: "小红书 / Instagram / 信息流",
      format: "single_image",
      tone: "抓眼、清晰、具备传播符号",
      goal: "sharing",
      detailLevel: "rich",
      visualPriorities: ["竖图友好", "第一眼吸引", "强主题符号", "主体清晰"],
      notes: "需要滚动流第一眼能看懂。"
    }
  }
];

const matrix = {
  version: "v1",
  detailLevel: "rich",
  subject: {
    identity: ["ordinary adult protagonist", "main character of the image"],
    bodyLanguage: ["slumped in winter", "upright in summer", "quietly accepting in autumn"],
    expression: ["tired eyes", "subtle hope", "calm acceptance"],
    relationship: ["person and nature cycle"],
    notes: "主角是人物，季节是人生阶段的外化。"
  },
  scene: {
    location: ["symbolic open landscape"],
    seasonWeather: ["winter snow", "spring rain", "summer sun", "autumn wind"],
    atmosphere: ["四季环绕人物", "one year passing in one frame"],
    spatialLayers: ["foreground seasonal objects", "background seasonal gradient"],
    notes: ""
  },
  visualLanguage: {
    composition: ["central protagonist", "four-season circular arrangement", "readable seasonal quadrants"],
    lighting: ["cold to warm seasonal transition"],
    colorPalette: ["winter gray", "spring green", "summer gold", "autumn ochre"],
    camera: ["eye-level cinematic framing"],
    texture: ["refined paper grain", "soft illustrative texture"],
    notes: ""
  },
  characterDetail: {
    wardrobe: ["simple dark coat"],
    makeupHair: ["natural hair"],
    microExpression: ["fatigue turning into hope"],
    action: ["holding a young sprout"],
    consistency: ["same protagonist across all seasonal areas"],
    notes: ""
  },
  narrativeSymbol: {
    metaphor: ["seasons as life stages"],
    props: ["sprout", "fallen leaf", "bare branch", "sunlit grass"],
    emotionArc: ["decay to renewal to growth to acceptance"],
    themeKeywords: ["nature law", "one year", "human life"],
    notes: ""
  },
  negative: {
    avoid: ["empty landscape without protagonist", "season personification replacing human protagonist"],
    qualityRisks: ["random four-image collage", "unclear seasonal boundary", "inconsistent protagonist"],
    platformRisks: [],
    notes: ""
  }
};

const report = await run();
console.log(JSON.stringify(report, null, 2));

async function run() {
  await assertRuntimeReady();
  mkdirSync(outputDir, { recursive: true });

  const variants = [];
  for (const item of profiles) {
    const project = await post("/api/projects", {
      type: "image",
      title: `QUALITY-007 ${item.title} ${runId}`,
      description: `QUALITY-007 四季人生用途对比验证：${item.label}`,
      metadata: {
        validation: true,
        validationId: "QUALITY-007",
        runId,
        concept,
        creativeProfile: item.profile,
        creativeDetailMatrix: matrix
      }
    });
    const tagSet = await post(`/api/projects/${project.id}/tag-sets`, {
      name: `QUALITY-007 ${item.label} tags`,
      tags: baseTags,
      missingFields: [],
      confirmedByUser: true,
      confirmationSummary: `QUALITY-007 shared concept tags for ${item.label}.`
    });
    const compiled = await post(`/api/projects/${project.id}/prompts/compile-image`, {
      tagSetId: tagSet.id,
      targetProvider: "generic",
      targetModel: "generic-image",
      title: `QUALITY-007 ${item.label} Prompt`
    });
    assert.equal(compiled.promptArtifact.compilerVersion, "image_prompt_compiler_v2");
    for (const term of item.expectedTerms) {
      assert.ok(
        compiled.spec.positive_prompt.includes(term),
        `${item.label} prompt should include "${term}".`
      );
    }
    assert.equal(compiled.spec.parameters.creative_profile.usage, item.key);
    assert.equal(compiled.spec.parameters.creative_detail_matrix.filled_dimensions > 0, true);

    variants.push({
      key: item.key,
      label: item.label,
      projectId: project.id,
      tagSetId: tagSet.id,
      promptArtifactId: compiled.promptArtifact.id,
      compilerVersion: compiled.promptArtifact.compilerVersion,
      aspectRatio: compiled.spec.parameters.aspect_ratio,
      positivePrompt: compiled.spec.positive_prompt,
      negativePrompt: compiled.spec.negative_prompt,
      profileSummary: compiled.spec.parameters.creative_profile,
      matrixSummary: compiled.spec.parameters.creative_detail_matrix
    });
  }

  assert.equal(new Set(variants.map((item) => item.positivePrompt)).size, variants.length);

  for (const variant of variants) {
    const queued = await post(`/api/projects/${variant.projectId}/images/generate`, {
      promptArtifactId: variant.promptArtifactId,
      route: "image",
      mode: "draft",
      size: "1024x1024",
      quality: "low",
      priority: 100,
      maxAttempts: 1
    });
    variant.jobId = queued.generationJob.id;
  }

  runWorkerOnce();

  for (const variant of variants) {
    const job = await waitForJob(variant.jobId, variant.label);
    const assets = await get(`/api/projects/${variant.projectId}/assets`);
    const asset = assets.items.find((item) => item.generationJobId === variant.jobId && item.type === "image");
    assert.ok(asset, `${variant.label} mock generation should create an image asset.`);
    const filePath = join(outputDir, `${variant.key}.png`);
    writeFileSync(filePath, await downloadAsset(asset.id));
    variant.jobStatus = job.status;
    variant.assetId = asset.id;
    variant.assetMimeType = asset.mimeType;
    variant.assetFileSizeBytes = asset.fileSizeBytes;
    variant.filePath = filePath;
    variant.diffTerms = summarizeDiffTerms(variant.positivePrompt);
    variant.positivePromptPreview = truncate(variant.positivePrompt, 420);
    variant.negativePromptPreview = truncate(variant.negativePrompt, 260);
    delete variant.positivePrompt;
    delete variant.negativePrompt;
  }

  const result = {
    ok: true,
    apiUrl,
    runId,
    outputDir,
    concept,
    validationId: "QUALITY-007",
    mode: "mock-image-generation",
    variants
  };
  writeReport(result);
  return result;
}

async function assertRuntimeReady() {
  assert.equal((await get("/health")).ok, true, "API health check failed.");
  assert.equal((await get("/health/db")).ok, true, "Database health check failed.");
}

function runWorkerOnce() {
  const worker = spawnSync("pnpm", ["worker:once"], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...process.env,
      AI_IMAGE_GENERATION_MOCK: "true",
      GENERATION_WORKER_CONCURRENCY: "4",
      GENERATION_WORKER_ID: `quality-007-four-seasons-profile-${runId}`
    },
    timeout: 120_000
  });
  if (worker.status !== 0) {
    throw new Error(`QUALITY-007 mock worker failed:\n${worker.stdout}\n${worker.stderr}`);
  }
}

async function waitForJob(jobId, label) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 30_000) {
    const response = await get(`/api/generation-jobs/${jobId}`);
    const job = response.generationJob ?? response;
    if (job.status === "completed") return job;
    if (job.status === "failed" || job.status === "cancelled") {
      throw new Error(`${label} job ${jobId} ended as ${job.status}.`);
    }
    await sleep(500);
  }
  throw new Error(`${label} job ${jobId} did not complete.`);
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
    "# QUALITY-007 四季人生用途对比验证",
    "",
    `- Run ID: ${input.runId}`,
    `- API: ${input.apiUrl}`,
    `- Mode: ${input.mode}`,
    `- Concept: ${input.concept}`,
    "",
    "## 对比结论",
    "",
    "- 同一组 Tag Set 和 Creative Detail Matrix 在不同 Creative Profile 下生成了不同的 `image_prompt_compiler_v2` Prompt。",
    "- 每个版本均完成 mock image job，并生成可追溯 asset，用于验证 Profile -> Prompt -> Job -> Asset 链路。",
    "",
    "## 用途版本",
    "",
    ...input.variants.flatMap((variant) => [
      `### ${variant.label}`,
      "",
      `- Usage: ${variant.key}`,
      `- Project: ${variant.projectId}`,
      `- Prompt Artifact: ${variant.promptArtifactId}`,
      `- Aspect Ratio: ${variant.aspectRatio}`,
      `- Asset: ${variant.assetId}`,
      `- File: ${variant.filePath}`,
      `- Diff Terms: ${variant.diffTerms.join(" / ")}`,
      "",
      "Positive Prompt Preview:",
      "",
      "```text",
      variant.positivePromptPreview,
      "```",
      "",
      "Negative Prompt Preview:",
      "",
      "```text",
      variant.negativePromptPreview,
      "```",
      ""
    ])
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

function summarizeDiffTerms(prompt) {
  const terms = [
    "commercial poster design",
    "complete illustration artwork",
    "personal social post image",
    "social media share visual",
    "headline space",
    "portfolio-ready",
    "caption pairing",
    "scroll-stopping",
    "mobile-friendly"
  ];
  return terms.filter((term) => prompt.includes(term));
}

function truncate(value, limit) {
  return value.length > limit ? `${value.slice(0, limit - 3)}...` : value;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
