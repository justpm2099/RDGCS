import { useEffect, useMemo, useState } from "react";

import { getJson, postJson } from "../api/http";
import { Button, EmptyState, PageHeader, StatusBadge } from "../components/ui";
import { QuestionSelection, type QuestionAnswer, type QuestionDefinition } from "../features/questions";
import type { AiRouteDto, GenerationJobDto, ObservabilityProviderStatDto, ObservabilitySummaryDto, ProjectDto, PromptArtifactDto, WorkbenchViewProps } from "../types";
import { formatDateTime } from "../utils";

type LabRecord = {
  id: string;
  routeKey: string;
  providerKey: string;
  modelKey: string;
  modality: string;
  prompt: string;
  status: "completed" | "failed" | "queued";
  latencyMs: number;
  message: string;
  rating?: number;
  testKind?: string;
  sampleRef?: string;
  createdAt: string;
};

type ProviderCapabilityProfile = {
  routeKey: string;
  providerKey: string;
  modelKey: string;
  modality: string;
  successRate: number | null;
  averageLatencyMs: number | null;
  p95LatencyMs: number | null;
  totalSamples: number;
  failedSamples: number;
  fitTags: string[];
  failureModes: string[];
  boundary: string;
  recentSamples: LabRecord[];
  recommendation: string;
};

const storageKey = "rdgcsProviderLabRecords";

const providerLabPromptQuestion: QuestionDefinition = {
  questionKey: "provider_lab.prompt_sample",
  domain: "provider",
  type: "single",
  title: "选择测试场景",
  description: "用标准题目选择 Provider Lab 测试 prompt，便于后续沉淀模型能力边界。",
  outputNodeType: "provider_strategy",
  required: false,
  version: 1,
  options: [
    {
      optionKey: "safe_landscape",
      label: "风景样例",
      value: "宁静的夏天，乡村，树荫，河流，江南。",
      description: "低风险风景任务，适合验证基础可用性。",
      mapsTo: { providerTestKind: "safe_landscape", tags: ["scene:landscape", "risk:safe"] }
    },
    {
      optionKey: "social_argument",
      label: "议题样例",
      value: "作为成年人，如果自己都不感觉快乐，就更不应该剥夺孩子童年快乐的时光。",
      description: "社会议题表达，适合观察模型理解和内容边界。",
      mapsTo: { providerTestKind: "social_argument", tags: ["theme:childhood", "risk:moderate"] }
    }
  ]
};

export function ProviderLabView(props: WorkbenchViewProps) {
  const routes = useMemo(() => Object.values(props.aiConfig?.runtime.routes ?? {}), [props.aiConfig]);
  const [routeKey, setRouteKey] = useState("image");
  const [comparisonRouteKeys, setComparisonRouteKeys] = useState<string[]>(["image"]);
  const [prompt, setPrompt] = useState("宁静的夏天，乡村，树荫，河流，江南。");
  const [promptQuestionAnswer, setPromptQuestionAnswer] = useState<QuestionAnswer | null>(null);
  const [records, setRecords] = useState<LabRecord[]>([]);
  const [observability, setObservability] = useState<ObservabilitySummaryDto | null>(null);
  const [status, setStatus] = useState("等待测试");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setRecords(readRecords());
    void loadObservability();
  }, []);

  const selectedRoute = routes.find((route) => route.routeKey === routeKey) ?? routes[0];
  const comparisonRoutes = comparisonRouteKeys
    .map((key) => routes.find((route) => route.routeKey === key))
    .filter((route): route is AiRouteDto => Boolean(route));
  const capabilityProfiles = useMemo(
    () => buildCapabilityProfiles(routes, records, observability),
    [observability, records, routes]
  );
  const recommendedProfile = capabilityProfiles[0];

  async function loadObservability() {
    try {
      const response = await getJson<{ summary: ObservabilitySummaryDto }>("/api/observability/summary");
      setObservability(response.summary);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Provider 观测摘要读取失败");
    }
  }

  async function runTest() {
    if (!selectedRoute || !prompt.trim()) return;
    await runRouteTests([selectedRoute]);
  }

  async function runComparison() {
    const targets = comparisonRoutes.length ? comparisonRoutes : selectedRoute ? [selectedRoute] : [];
    if (!targets.length || !prompt.trim()) return;
    await runRouteTests(targets);
  }

  async function runRouteTests(targets: AiRouteDto[]) {
    setBusy(true);
    setStatus(targets.length > 1 ? `正在对比 ${targets.length} 个 route...` : "正在执行 Provider Lab 测试...");

    try {
      const nextRecords: LabRecord[] = [];
      for (const route of targets) {
        const started = performance.now();
        try {
          const record = route.modality === "image"
            ? await runImageRouteTest(props, route, prompt.trim(), started, promptQuestionAnswer)
            : await runTextRouteTest(route, prompt.trim(), started, promptQuestionAnswer);
          nextRecords.push(record);
        } catch (error) {
          nextRecords.push(buildRecord(route, prompt.trim(), "failed", started, error instanceof Error ? error.message : "测试失败", undefined, promptQuestionAnswer));
        }
      }
      pushRecords(nextRecords);
      void loadObservability();
      setStatus(targets.length > 1 ? `对比测试已完成：${nextRecords.length} 条记录` : nextRecords[0]?.message ?? "测试完成");
    } finally {
      setBusy(false);
    }
  }

  function pushRecords(nextRecords: LabRecord[]) {
    setRecords((current) => {
      const next = [...nextRecords.reverse(), ...current].slice(0, 80);
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  }

  function toggleComparisonRoute(key: string) {
    setComparisonRouteKeys((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    );
  }

  function rateRecord(recordId: string, rating: number) {
    const updated = records.map((rec) => (rec.id === recordId ? { ...rec, rating } : rec));
    setRecords(updated);
    saveRecords(updated);
  }

  return (
    <div className="view-stack provider-lab-view">
      <section className="panel provider-lab-header">
        <PageHeader
          title="Provider Lab"
          description="模型实验室初版：选择 route/provider/model，记录耗时、错误和生成队列样本。"
          actions={<Button onClick={() => props.setActiveView("artist")}>返回 AI 艺术家</Button>}
        />
        <div className="provider-lab-summary">
          <SummaryTile label="可用路由" value={routes.length} detail="来自 AI Center config" />
          <SummaryTile label="测试记录" value={records.length} detail="当前保存在浏览器本地" />
          <SummaryTile label="失败率" value={observability ? `${Math.round(observability.failureRate * 100)}%` : "-"} detail="全局 generation jobs" />
          <SummaryTile label="推荐 route" value={recommendedProfile?.routeKey ?? "-"} detail={recommendedProfile?.recommendation ?? "等待样本"} />
        </div>
      </section>

      <section className="panel provider-lab-runner">
        <PageHeader title="运行测试" description="文本 route 会直接调用 assistant；图片 route 会创建 Prompt Artifact 并进入现有生成队列。" />
        {!props.aiConfig ? (
          <EmptyState title="AI Center 配置未加载" description="刷新工作台后再运行 provider 测试。" />
        ) : (
          <div className="provider-lab-form">
            <label>
              <span>Route</span>
              <select value={selectedRoute?.routeKey ?? routeKey} onChange={(event) => setRouteKey(event.target.value)}>
                {routes.map((route) => (
                  <option key={route.routeKey} value={route.routeKey}>
                    {route.routeKey} / {route.providerKey} / {route.modelKey}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>测试 Prompt</span>
              <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={6} />
            </label>
            <div className="provider-route-compare-grid">
              {routes.map((route) => (
                <label key={route.routeKey} className="provider-route-compare-option">
                  <input
                    type="checkbox"
                    checked={comparisonRouteKeys.includes(route.routeKey)}
                    onChange={() => toggleComparisonRoute(route.routeKey)}
                  />
                  <span>{route.routeKey}</span>
                  <small>{route.providerKey} / {route.modelKey}</small>
                </label>
              ))}
            </div>
            <QuestionSelection
              question={providerLabPromptQuestion}
              questionNumber={1}
              totalQuestions={1}
              disabled={busy}
              answer={promptQuestionAnswer}
              customText=""
              variant="inline"
              onCustomTextChange={() => undefined}
              onAnswer={(answer) => {
                setPromptQuestionAnswer(answer);
                setPrompt(String(answer.resolvedValue));
                setStatus(`已选择测试场景：${answer.selectedOptionKeys[0] ?? "custom"}`);
              }}
              onPrevious={() => undefined}
              onSkip={() => undefined}
              previousDisabled
              skipDisabled
            />
            <div className="provider-lab-action-row">
              <Button variant="primary" onClick={runTest} disabled={busy || !selectedRoute || !prompt.trim()}>
                运行测试
              </Button>
              <Button onClick={runComparison} disabled={busy || comparisonRoutes.length === 0 || !prompt.trim()}>
                对比所选 route
              </Button>
              <Button onClick={loadObservability} disabled={busy}>
                刷新档案
              </Button>
            </div>
            <div className="provider-lab-status">
              <StatusBadge status={busy ? "running" : "active"} label={busy ? "测试中" : "就绪"} />
              <span>{status}</span>
            </div>
          </div>
        )}
      </section>

      <section className="panel provider-capability-panel">
        <PageHeader title="Provider 能力档案" description="综合 AI Center route、Provider Lab 样本和队列观测，形成当前模型适用范围与失败模式。" />
        {capabilityProfiles.length === 0 ? (
          <EmptyState title="暂无 Provider 档案" description="等待 AI Center 配置或测试记录加载。" />
        ) : (
          <div className="provider-capability-grid">
            {capabilityProfiles.map((profile) => (
              <article className="provider-capability-card" key={profile.routeKey}>
                <div className="provider-record-head">
                  <div>
                    <strong>{profile.routeKey}</strong>
                    <span>{profile.providerKey} / {profile.modelKey}</span>
                  </div>
                  <StatusBadge status={profile.failedSamples > 0 ? "failed" : "active"} label={profile.successRate === null ? "待采样" : `${Math.round(profile.successRate * 100)}% 成功`} />
                </div>
                <div className="provider-capability-metrics">
                  <span>样本 {profile.totalSamples}</span>
                  <span>失败 {profile.failedSamples}</span>
                  <span>平均 {profile.averageLatencyMs ? `${Math.round(profile.averageLatencyMs)} ms` : "-"}</span>
                  <span>P95 {profile.p95LatencyMs ? `${Math.round(profile.p95LatencyMs)} ms` : "-"}</span>
                </div>
                <p>{profile.recommendation}</p>
                <div className="content-chip-row">
                  {profile.fitTags.map((tag) => <small key={tag}>{tag}</small>)}
                </div>
                <small>{profile.boundary}</small>
                {profile.failureModes.length ? (
                  <div className="provider-failure-mode-list">
                    {profile.failureModes.map((mode) => <span key={mode}>{mode}</span>)}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="panel provider-lab-records">
        <PageHeader title="测试记录" description="第一版先保存到 localStorage；稳定后再写入 provider_capability_reports。" />
        {records.length === 0 ? (
          <EmptyState title="暂无测试记录" description="运行一次 route 测试后会在这里显示耗时和结果。" />
        ) : (
          <div className="provider-record-list">
            {records.map((record) => (
              <article className="provider-record-card" key={record.id}>
                <div className="provider-record-head">
                  <div>
                    <strong>{record.routeKey}</strong>
                    <span>{record.providerKey} / {record.modelKey}</span>
                  </div>
                  <StatusBadge status={record.status === "failed" ? "failed" : record.status === "queued" ? "pending" : "completed"} label={record.status} />
                </div>
                <p>{record.prompt}</p>
                <div className="provider-record-meta">
                  <span>{record.modality}</span>
                  <span>{record.latencyMs} ms</span>
                  <span>{formatDateTime(record.createdAt)}</span>
                  {record.sampleRef ? <span>{record.sampleRef}</span> : null}
                </div>
                <small>{record.message}</small>
                <div className="provider-record-rating-bar">
                  <span>评分:</span>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      className={`star-btn ${(record.rating ?? 0) >= star ? "active" : ""}`}
                      type="button"
                      onClick={() => rateRecord(record.id, star)}
                    >
                      ★
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

async function runTextRouteTest(route: AiRouteDto, prompt: string, started: number, answer: QuestionAnswer | null): Promise<LabRecord> {
  const response = await postJson<{ text: string }>("/api/ai-center/assistant", {
    route: route.routeKey,
    input: prompt,
    system: "你是 RDGCS Provider Lab。请用一句中文回应当前 route 测试是否收到输入。"
  }, { timeoutMs: 60000 });
  return buildRecord(route, prompt, "completed", started, response.text.slice(0, 180), undefined, answer);
}

async function runImageRouteTest(props: WorkbenchViewProps, route: AiRouteDto, prompt: string, started: number, answer: QuestionAnswer | null): Promise<LabRecord> {
  const project = props.project ?? await postJson<ProjectDto>("/api/projects", {
    type: "image",
    title: "Provider Lab 测试项目",
    description: prompt,
    metadata: {
      providerLab: {
        createdAt: new Date().toISOString(),
        source: "provider_lab"
      }
    }
  });
  if (!props.project) props.actions.syncProject(project);

  const promptResponse = await postJson<{ promptArtifact: PromptArtifactDto }>(`/api/projects/${project.id}/prompts/artist-image`, {
    title: `Provider Lab ${route.routeKey}`,
    positivePrompt: prompt,
    negativePrompt: "低质量，错误肢体，文字乱码，过度噪点",
    targetProvider: route.providerKey,
    targetModel: route.modelKey,
    parameters: {
      route: route.routeKey,
      source: "provider_lab"
    },
    artistPackage: {
      goal: "Provider Lab route test",
      prompt,
      providerStrategy: `${route.providerKey}/${route.modelKey}`
    }
  });
  props.setPromptArtifact(promptResponse.promptArtifact);

  const generation = await postJson<{ generationJob: GenerationJobDto }>(`/api/projects/${project.id}/images/generate`, {
    promptArtifactId: promptResponse.promptArtifact.id,
    route: route.routeKey,
    mode: "standard",
    priority: 0,
    maxAttempts: 1
  });
  await props.actions.refreshProjectHistory();
  return buildRecord(route, prompt, "queued", started, `图片测试任务已入队：${generation.generationJob.id}`, generation.generationJob.id, answer);
}

function buildRecord(
  route: AiRouteDto,
  prompt: string,
  status: LabRecord["status"],
  started: number,
  message: string,
  sampleRef?: string,
  answer?: QuestionAnswer | null
): LabRecord {
  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    routeKey: route.routeKey,
    providerKey: route.providerKey,
    modelKey: route.modelKey,
    modality: route.modality,
    prompt,
    status,
    latencyMs: Math.round(performance.now() - started),
    message,
    testKind: typeof answer?.mapsTo?.providerTestKind === "string" ? answer.mapsTo.providerTestKind : answer?.selectedOptionKeys[0],
    sampleRef,
    createdAt: new Date().toISOString()
  };
}

function buildCapabilityProfiles(
  routes: AiRouteDto[],
  records: LabRecord[],
  observability: ObservabilitySummaryDto | null
): ProviderCapabilityProfile[] {
  return routes
    .map((route) => {
      const routeRecords = records.filter((record) => record.routeKey === route.routeKey);
      const stat = findProviderStat(observability?.providerStats ?? [], route);
      const failedSamples = routeRecords.filter((record) => record.status === "failed").length + (stat?.failedJobs ?? 0);
      const completedSamples = routeRecords.filter((record) => record.status === "completed" || record.status === "queued").length + (stat?.completedJobs ?? 0);
      const totalSamples = routeRecords.length + (stat?.totalJobs ?? 0);
      const successRate = totalSamples > 0 ? completedSamples / Math.max(1, completedSamples + failedSamples) : null;
      const failureModes = buildFailureModes(routeRecords, stat);
      const fitTags = buildFitTags(route, routeRecords, successRate);
      return {
        routeKey: route.routeKey,
        providerKey: route.providerKey,
        modelKey: route.modelKey,
        modality: route.modality,
        successRate,
        averageLatencyMs: stat?.averageLatencyMs ?? average(routeRecords.map((record) => record.latencyMs)),
        p95LatencyMs: stat?.p95LatencyMs ?? null,
        totalSamples,
        failedSamples,
        fitTags,
        failureModes,
        boundary: buildBoundary(route, failureModes),
        recentSamples: routeRecords.slice(0, 5),
        recommendation: buildRecommendation(route, successRate, stat, routeRecords)
      };
    })
    .sort((a, b) => providerScore(b) - providerScore(a));
}

function findProviderStat(stats: ObservabilityProviderStatDto[], route: AiRouteDto) {
  return stats.find((stat) =>
    stat.providerKey === route.providerKey &&
    stat.modelKey === route.modelKey &&
    stat.modality === route.modality
  );
}

function buildFailureModes(records: LabRecord[], stat?: ObservabilityProviderStatDto) {
  const modes = records.filter((record) => record.status === "failed").map((record) => simplifyFailure(record.message));
  if (stat?.latestErrorCode || stat?.latestErrorMessage) {
    modes.push(`${stat.latestErrorCode ?? "provider_error"}：${simplifyFailure(stat.latestErrorMessage ?? "")}`);
  }
  return Array.from(new Set(modes.filter(Boolean))).slice(0, 4);
}

function buildFitTags(route: AiRouteDto, records: LabRecord[], successRate: number | null) {
  const tags = new Set<string>([route.modality, route.providerKey]);
  for (const record of records) {
    if (record.testKind) tags.add(record.testKind);
  }
  if (successRate !== null && successRate >= 0.8) tags.add("stable");
  if (successRate !== null && successRate < 0.6) tags.add("needs_fallback");
  return Array.from(tags).slice(0, 6);
}

function buildBoundary(route: AiRouteDto, failureModes: string[]) {
  if (failureModes.some((mode) => /policy|safety|content|moderation|拒绝|安全/i.test(mode))) {
    return "内容边界较敏感：遇到 provider policy 拒绝时，应先保存创意资产并等待用户确认方向。";
  }
  if (route.modality === "image") return "适合图片 Prompt 队列验证；质量和内容边界以当前 provider 返回为准。";
  return "适合文本、分析和策略类任务；不直接产出图片资产。";
}

function buildRecommendation(route: AiRouteDto, successRate: number | null, stat: ObservabilityProviderStatDto | undefined, records: LabRecord[]) {
  if (successRate === null) return "暂无足够样本，建议先用低风险 prompt 跑一次基准测试。";
  if (successRate >= 0.8) return `建议作为 ${route.modality} 主 route；历史样本稳定，平均耗时 ${formatLatency(stat?.averageLatencyMs ?? average(records.map((record) => record.latencyMs)))}。`;
  if (successRate >= 0.5) return "可作为备选 route；失败后建议切换 provider 或降低 prompt 风险。";
  return "不建议作为当前主 route；优先保存创意资产并切换到更稳定 provider。";
}

function providerScore(profile: ProviderCapabilityProfile) {
  return (profile.successRate ?? 0.5) * 100 - profile.failedSamples * 4 - (profile.averageLatencyMs ?? 0) / 10000;
}

function simplifyFailure(message: string) {
  return message.replace(/\s+/g, " ").trim().slice(0, 120);
}

function average(values: number[]) {
  const usable = values.filter((value) => Number.isFinite(value));
  return usable.length ? usable.reduce((sum, value) => sum + value, 0) / usable.length : null;
}

function formatLatency(value: number | null) {
  if (!value) return "-";
  return value >= 1000 ? `${(value / 1000).toFixed(1)}s` : `${Math.round(value)}ms`;
}

function readRecords() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]") as LabRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecords(records: LabRecord[]) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(records));
  } catch {
    // ignore local storage errors
  }
}

function SummaryTile(props: { label: string; value: string | number; detail: string }) {
  return (
    <div className="provider-summary-tile">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
      <small>{props.detail}</small>
    </div>
  );
}
