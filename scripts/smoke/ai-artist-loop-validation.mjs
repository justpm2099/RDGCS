#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const apiUrl = (process.env.API_URL ?? "http://127.0.0.1:21187").replace(/\/$/, "");
const runId = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);

await get("/health");
await get("/health/db");

const aiConfig = await get("/api/ai-center/config");
assert.ok(aiConfig.runtime.routes.image, "AI Center config missing image route.");

const sopAnswers = {
  brief: "宁静的夏天，乡村，树荫，河流，江南。",
  subject: "江南河岸和树荫下的安静小路。",
  scene: "夏日下午，自然光，空气潮湿但清澈。",
  style: "写实摄影，35mm 镜头，自然光，构图干净。",
  constraints: "不要文字，不要人物特写，保留江南夏日的宁静感。"
};
const artistPackage = {
  taskKey: "visual_image",
  taskLabel: "单张视觉 / 生图",
  goal: sopAnswers.brief,
  background: sopAnswers.scene,
  audience: "插画欣赏者与创作参考用户",
  boundary: sopAnswers.constraints,
  artistRoles: ["photographer", "painter", "director"],
  style: sopAnswers.style,
  storyboard: ["画面需求：江南夏日", "主体：河岸与树荫", "场景：夏日下午", "风格：写实摄影"],
  prompt: [
    "任务类型：单张视觉 / 生图",
    `创作目标：${sopAnswers.brief}`,
    `创作背景：${sopAnswers.scene}`,
    "目标受众：插画欣赏者与创作参考用户",
    "艺术家角色：摄影师 / 画家 / 导演",
    `风格策略：${sopAnswers.style}`,
    "结构节点：画面需求：江南夏日；主体：河岸与树荫；场景：夏日下午；风格：写实摄影",
    `边界约束：${sopAnswers.constraints}`,
    "输出要求：高质量、主体清晰、构图稳定、细节一致。"
  ].join("\n"),
  providerStrategy: "优先使用当前 AI Center image route；失败时进入 Provider Lab 或保存创意资产。",
  sopAnswers
};
const questionAnswers = [
  {
    questionKey: "artist.task_type",
    selectedOptionKeys: ["visual_image"],
    selectedOptionValues: ["visual_image"],
    resolvedValue: "visual_image",
    resolvedText: "单张视觉 / 生图",
    mapsTo: { taskKey: "visual_image", outputLabel: "图片 Prompt" },
    source: "option",
    answeredAt: new Date().toISOString(),
    version: 1
  },
  {
    questionKey: "artist.roles.visual_image",
    selectedOptionKeys: ["recommended"],
    selectedOptionValues: ["recommended"],
    resolvedValue: "recommended",
    resolvedText: "摄影师 / 画家 / 导演",
    mapsTo: { artistRoles: artistPackage.artistRoles },
    source: "option",
    answeredAt: new Date().toISOString(),
    version: 1
  },
  ...Object.entries(sopAnswers).map(([key, value]) => ({
    questionKey: `artist_sop.visual_image.${key}`,
    selectedOptionKeys: [],
    selectedOptionValues: [],
    resolvedValue: value,
    resolvedText: value,
    mapsTo: { promptFragments: [value] },
    source: "custom",
    answeredAt: new Date().toISOString(),
    version: 1
  }))
];
const nodeVersions = buildNodeVersions(artistPackage);
const workflowNodes = buildWorkflowNodes(artistPackage, questionAnswers, nodeVersions);

const project = await post("/api/projects", {
  type: "image",
  title: `AI Artist Loop ${runId}`,
  description: artistPackage.goal,
  metadata: {
    smoke: true,
    runId,
    aiArtistWorkbench: {
      version: 4,
      artistPackage,
      questionAnswers,
      questionAnswerMaps: { taskKey: "visual_image", artistRoles: artistPackage.artistRoles },
      nodeVersions,
      messages: [
        { role: "artist", text: "已选择「单张视觉 / 生图」。" },
        { role: "user", text: sopAnswers.brief }
      ],
      workflowNodes,
      promptArtifactId: null,
      updatedAt: new Date().toISOString()
    }
  }
});

const promptResponse = await post(`/api/projects/${project.id}/prompts/artist-image`, {
  title: `${project.title} - AI 艺术家 Prompt`,
  positivePrompt: artistPackage.prompt,
  negativePrompt: "低质量，错误肢体，文字乱码，过度噪点，主体漂移，不符合创作目标",
  parameters: {
    route: "image",
    mode: "standard",
    source: "ai_artist_loop_validation",
    taskKey: artistPackage.taskKey
  },
  artistPackage
});
assert.ok(promptResponse.promptArtifact.id, "Artist prompt artifact was not created.");

await post(`/api/projects/${project.id}/creative-graph/edges`, {
  edges: [
    ...workflowNodes.slice(0, 10).map((node) => ({
      sourceType: "artist_workflow_node",
      sourceId: node.id ?? node.type,
      targetType: "prompt_artifact",
      targetId: promptResponse.promptArtifact.id,
      relationType: "compiled_from",
      metadata: {
        source: "ai_artist_loop_validation",
        nodeType: node.type,
        version: node.version
      }
    })),
    ...questionAnswers.map((answer) => ({
      sourceType: "question_answer",
      sourceId: answer.questionKey,
      targetType: "prompt_artifact",
      targetId: promptResponse.promptArtifact.id,
      relationType: "compiled_from",
      confidence: 0.9,
      metadata: {
        source: "ai_artist_loop_validation",
        version: answer.version
      }
    }))
  ]
});

const generation = await post(`/api/projects/${project.id}/images/generate`, {
  promptArtifactId: promptResponse.promptArtifact.id,
  route: "image",
  mode: "standard",
  priority: 100,
  maxAttempts: 1
});
assert.equal(generation.generationJob.status, "pending");

await runMockWorker("initial");
const completedJob = await get(`/api/generation-jobs/${generation.generationJob.id}`);
assert.equal(completedJob.generationJob.status, "completed");
assert.equal(completedJob.assets.length, 1);
const asset = completedJob.assets[0];

const evaluation = await post(`/api/assets/${asset.id}/evaluate`, {
  metadata: {
    source: "ai_artist_loop_validation",
    artistPackage,
    questionAnswers
  }
});
assert.ok(evaluation.evaluationReport.id, "Evaluation report was not created.");
assert.equal(evaluation.evaluationReport.assetId, asset.id);
assert.ok(evaluation.evaluationReport.improvementSuggestions.length >= 1);

const plan = await post(`/api/evaluation-reports/${evaluation.evaluationReport.id}/improvement-plan`, {
  metadata: {
    source: "ai_artist_loop_validation"
  }
});
assert.ok(plan.improvementPlan.id, "Improvement plan was not created.");
assert.equal(plan.improvementPlan.evaluationReportId, evaluation.evaluationReport.id);
assert.ok(plan.improvementPlan.promptDelta.positiveAdditions.length >= 1);

const applied = await post(`/api/improvement-plans/${plan.improvementPlan.id}/apply`, {
  applyPromptDelta: true,
  applyMatrixDelta: true,
  metadata: {
    source: "ai_artist_loop_validation",
    confirmation: "user_confirmed_revision_plan"
  }
});
assert.equal(applied.improvementPlan.status, "applied");
assert.ok(applied.promptArtifact?.id, "Applied improvement plan did not create a prompt artifact.");
assert.equal(applied.project.id, project.id);

const regenerated = await post(`/api/improvement-plans/${plan.improvementPlan.id}/regenerate`, {
  route: "image",
  mode: "standard",
  priority: 100,
  maxAttempts: 1,
  metadata: {
    source: "ai_artist_loop_validation"
  }
});
assert.equal(regenerated.generationJob.status, "pending");

await runMockWorker("regenerated");
const regeneratedJob = await get(`/api/generation-jobs/${regenerated.generationJob.id}`);
assert.equal(regeneratedJob.generationJob.status, "completed");
assert.ok(regeneratedJob.assets.length >= 1, "Regenerated job did not produce an asset.");

const graph = await get(`/api/projects/${project.id}/creative-graph`);
assert.ok(graph.summary.edgeCount >= 6, "Creative Graph did not record enough loop edges.");
assert.ok(graph.edges.some((edge) => edge.sourceType === "asset" && edge.targetType === "evaluation_report"), "Graph missing asset -> evaluation report edge.");
assert.ok(graph.edges.some((edge) => edge.sourceType === "evaluation_report" && edge.targetType === "improvement_plan"), "Graph missing evaluation -> improvement plan edge.");
assert.ok(graph.edges.some((edge) => edge.sourceType === "improvement_plan" && edge.targetType === "prompt_artifact"), "Graph missing improvement plan -> prompt artifact edge.");
assert.ok(graph.edges.some((edge) => edge.sourceType === "improvement_plan" && edge.targetType === "generation_job"), "Graph missing improvement plan -> regeneration job edge.");

console.log(JSON.stringify({
  ok: true,
  projectId: project.id,
  promptArtifactId: promptResponse.promptArtifact.id,
  initialJobId: completedJob.generationJob.id,
  initialAssetId: asset.id,
  evaluationReportId: evaluation.evaluationReport.id,
  improvementPlanId: plan.improvementPlan.id,
  appliedPromptArtifactId: applied.promptArtifact.id,
  regeneratedJobId: regeneratedJob.generationJob.id,
  regeneratedAssetIds: regeneratedJob.assets.map((item) => item.id),
  graphEdges: graph.summary.edgeCount
}, null, 2));

function buildNodeVersions(input) {
  const now = new Date().toISOString();
  const entries = {
    taskKey: [{ nodeId: "taskKey", nodeType: "task_type", label: "当前任务", content: input.taskKey, version: 1, source: "sop", changedAt: now }],
    goal: [{ nodeId: "goal", nodeType: "goal", label: "创作目标", content: input.goal, version: 1, source: "sop", changedAt: now }],
    background: [{ nodeId: "background", nodeType: "background", label: "创作背景", content: input.background, version: 1, source: "sop", changedAt: now }],
    audience: [{ nodeId: "audience", nodeType: "audience", label: "受众", content: input.audience, version: 1, source: "sop", changedAt: now }],
    boundary: [{ nodeId: "boundary", nodeType: "boundary", label: "表达边界", content: input.boundary, version: 1, source: "sop", changedAt: now }],
    artistRoles: [{ nodeId: "artistRoles", nodeType: "artist_role", label: "AI 角色", content: input.artistRoles, version: 1, source: "sop", changedAt: now }],
    style: [{ nodeId: "style", nodeType: "style", label: "风格和媒介", content: input.style, version: 1, source: "sop", changedAt: now }],
    prompt: [{ nodeId: "prompt", nodeType: "prompt", label: "Prompt", content: input.prompt, version: 1, source: "sop", changedAt: now }],
    providerStrategy: [{ nodeId: "providerStrategy", nodeType: "provider_strategy", label: "Provider 策略", content: input.providerStrategy, version: 1, source: "sop", changedAt: now }]
  };
  input.storyboard.forEach((item, index) => {
    entries[`storyboard.${index}`] = [{
      nodeId: `storyboard.${index}`,
      nodeType: "storyboard",
      label: `节点 ${index + 1}`,
      content: item,
      version: 1,
      source: "sop",
      changedAt: now
    }];
  });
  return entries;
}

function buildWorkflowNodes(input, answers, versions) {
  return [
    { id: "taskKey", type: "task_type", content: input.taskKey, status: "confirmed", version: 1 },
    { id: "goal", type: "creative_goal", content: input.goal, status: "confirmed", version: versions.goal[0].version },
    { id: "background", type: "creative_background", content: input.background, status: "confirmed", version: versions.background[0].version },
    { id: "audience", type: "audience", content: input.audience, status: "confirmed", version: versions.audience[0].version },
    { id: "boundary", type: "boundary", content: input.boundary, status: "confirmed", version: versions.boundary[0].version },
    { id: "artistRoles", type: "artist_role", content: input.artistRoles, status: "confirmed", version: versions.artistRoles[0].version },
    { id: "style", type: "style_direction", content: input.style, status: "confirmed", version: versions.style[0].version },
    { id: "storyboard", type: "storyboard", content: input.storyboard, status: "confirmed", version: 1 },
    { id: "prompt", type: "prompt", content: input.prompt, status: "confirmed", version: versions.prompt[0].version },
    { id: "providerStrategy", type: "provider_strategy", content: input.providerStrategy, status: "confirmed", version: versions.providerStrategy[0].version },
    ...answers.map((answer) => ({
      type: `question.${answer.questionKey}`,
      content: answer.resolvedValue,
      status: "confirmed",
      version: answer.version
    }))
  ];
}

async function runMockWorker(label) {
  const worker = spawnSync("pnpm", ["worker:once"], {
    cwd: repoRoot,
    encoding: "utf8",
    env: {
      ...process.env,
      AI_IMAGE_GENERATION_MOCK: "true",
      AI_VIDEO_GENERATION_MOCK: "true",
      GENERATION_WORKER_CONCURRENCY: "8",
      GENERATION_WORKER_ID: `ai-artist-loop-${runId}-${label}`
    }
  });

  if (worker.status !== 0) {
    throw new Error(`Mock worker failed (${label}):\n${worker.stdout}\n${worker.stderr}`);
  }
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
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(`${method} ${path} failed with ${response.status}: ${text}`);
  }
  return data;
}
