import { useEffect, useMemo, useState } from "react";

import { getJson } from "../api/http";
import { Button, EmptyState, MetricCard, PageHeader, StatusBadge } from "../components/ui";
import {
  creativeDetailLevelLabels,
  creativeProfileDescription,
  creativeProfileLabel,
  readProjectCreativeProfile
} from "../creativeProfile";
import { formatLatency, formatPercent } from "../features/queue/mappers";
import type {
  AssetDto,
  GenerationJobDto,
  ObservabilitySummaryDto,
  ProjectDto,
  PromptArtifactDto,
  WorkbenchViewProps
} from "../types";
import { assetStatusLabel, formatDateTime } from "../utils";

export function DashboardView(props: WorkbenchViewProps) {
  const [recentProjects, setRecentProjects] = useState<ProjectDto[]>([]);
  const [projectListStatus, setProjectListStatus] = useState("正在读取最近项目...");
  const [observability, setObservability] = useState<ObservabilitySummaryDto | null>(null);
  const [observabilityStatus, setObservabilityStatus] = useState("正在读取观测摘要...");
  const recentAssets = useMemo(
    () =>
      props.assetGallery
        .slice()
        .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
        .slice(0, 6),
    [props.assetGallery]
  );
  const recentPrompts = useMemo(
    () =>
      props.promptHistory
        .slice()
        .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
        .slice(0, 5),
    [props.promptHistory]
  );
  const activeJobs = useMemo(
    () =>
      props.generationJobs
        .filter((job) => job.status === "pending" || job.status === "running")
        .slice()
        .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))
        .slice(0, 5),
    [props.generationJobs]
  );
  const nextStep = buildNextStep(props);
  const creativeProfile = useMemo(() => readProjectCreativeProfile(props.project), [props.project]);

  useEffect(() => {
    let cancelled = false;
    getJson<{ items: ProjectDto[] }>("/api/projects")
      .then((response) => {
        if (cancelled) return;
        setRecentProjects(response.items.slice(0, 6));
        setProjectListStatus(response.items.length > 0 ? "最近项目已加载" : "暂无历史项目");
      })
      .catch((error) => {
        if (!cancelled) setProjectListStatus(error instanceof Error ? error.message : "最近项目读取失败");
      });
    return () => {
      cancelled = true;
    };
  }, [props.project?.id]);

  useEffect(() => {
    let cancelled = false;
    getJson<{ summary: ObservabilitySummaryDto }>("/api/observability/summary")
      .then((response) => {
        if (cancelled) return;
        setObservability(response.summary);
        setObservabilityStatus(
          response.summary.totalJobs > 0 ? `最近活动 ${formatDateTime(response.summary.lastActivityAt)}` : "暂无生成任务"
        );
      })
      .catch((error) => {
        if (!cancelled) setObservabilityStatus(error instanceof Error ? error.message : "观测摘要读取失败");
      });
    return () => {
      cancelled = true;
    };
  }, [props.project?.id, props.generationJobs.length]);

  return (
    <div className="view-stack">
      <section className="panel dashboard-hero">
        <PageHeader
          title={props.project ? props.project.title : "创作意图编译器"}
          description={
            props.project
              ? "当前项目已进入内容管理工作台，可以继续确认标签、生成图片或创建漫画套图。"
              : "从自然语言需求开始，创建一个可复用、可追溯的 AI 创作项目。"
          }
          actions={
            <>
              <Button onClick={() => props.setActiveModal("project")}>新建项目</Button>
              <Button variant="primary" onClick={() => props.setActiveModal("intent")}>
                AI 解析需求
              </Button>
            </>
          }
        />
        <div className="dashboard-metrics">
          <MetricCard
            label="项目"
            value={props.project ? props.project.type : "未创建"}
            detail={props.project?.title ?? "等待创建或打开最近项目"}
          />
          <MetricCard
            label="标签"
            value={props.tagSet?.confirmedByUser ? "已确认" : props.analysis ? "待确认" : "未解析"}
            detail={props.tagSet ? `${Object.keys(props.tagSet.tags).length} 个字段` : props.analysis?.intent_summary ?? "-"}
          />
          <MetricCard
            label="Prompt"
            value={props.promptArtifact ? `v${props.promptArtifact.version}` : "未编译"}
            detail={props.promptArtifact?.title ?? `${props.promptHistory.length} 个历史版本`}
          />
          <MetricCard
            label="资产"
            value={String(props.assetGallery.length)}
            detail={recentAssets[0] ? `最新 ${formatDateTime(recentAssets[0].createdAt)}` : "暂无资产"}
          />
          <MetricCard
            label="队列"
            value={String(props.queueSummary?.activeJobs ?? props.activeJobCount)}
            detail={props.queueSummary ? `失败率 ${Math.round(props.queueSummary.failureRate * 100)}%` : "暂无队列摘要"}
          />
          <MetricCard
            label="全局失败率"
            value={observability ? formatPercent(observability.failureRate) : "-"}
            detail={observabilityStatus}
          />
        </div>
      </section>

      {!props.project ? (
        <section className="panel">
          <PageHeader title="开始或继续项目" description="创建新项目，或从最近项目回到已有工作台。" />
          <div className="dashboard-start-grid">
            <EmptyState
              title="还没有当前项目"
              description="可以直接输入需求让 AI 创建项目，也可以打开最近项目继续生成。"
              actionLabel="AI 解析需求"
              onAction={() => props.setActiveModal("intent")}
            />
            <RecentProjectsPanel
              projects={recentProjects}
              status={projectListStatus}
              currentProjectId={undefined}
              loading={props.loading}
              onOpenProject={props.actions.openProject}
            />
          </div>
        </section>
      ) : (
        <>
          <section className="panel">
            <PageHeader title="下一步建议" description={nextStep.description} />
            <CreativeProfileSummaryPanel
              profile={creativeProfile}
              onEdit={() => props.setActiveView("projects")}
            />
            <div className="dashboard-next-card">
              <div>
                <span>{nextStep.stage}</span>
                <strong>{nextStep.title}</strong>
                <p>{nextStep.detail}</p>
              </div>
              <Button variant="primary" onClick={() => props.setActiveView(nextStep.view)}>
                {nextStep.action}
              </Button>
            </div>
            <div className="next-actions">
              <Button onClick={() => props.setActiveView("image")}>进入图片生成</Button>
              <Button onClick={() => props.setActiveView("comic")}>进入漫画套图</Button>
              <Button onClick={() => props.setActiveView("assets")}>查看资产库</Button>
              <Button onClick={() => props.setActiveView("queue")}>查看任务列表</Button>
            </div>
          </section>

          <div className="dashboard-section-grid">
            <QueueOverviewPanel props={props} activeJobs={activeJobs} />
            <RecentPromptPanel prompts={recentPrompts} currentPromptId={props.promptArtifact?.id} onSelect={props.setPromptArtifact} />
          </div>

          <ObservabilityPanel summary={observability} status={observabilityStatus} onOpenQueue={() => props.setActiveView("queue")} />

          <section className="panel">
            <PageHeader
              title="最近资产"
              description="快速查看最新生成结果；完整筛选和操作进入资产库。"
              actions={<Button onClick={() => props.setActiveView("assets")}>打开资产库</Button>}
            />
            <RecentAssets assets={recentAssets} />
          </section>

          <section className="panel">
            <PageHeader title="最近项目" description="在不同项目之间快速切换。" />
            <RecentProjectsPanel
              projects={recentProjects}
              status={projectListStatus}
              currentProjectId={props.project.id}
              loading={props.loading}
              onOpenProject={props.actions.openProject}
            />
          </section>
        </>
      )}

      <details className="debug-preview">
        <summary>调试数据</summary>
        <pre>{JSON.stringify(props.preview, null, 2)}</pre>
      </details>
    </div>
  );
}

function CreativeProfileSummaryPanel(props: {
  profile: ReturnType<typeof readProjectCreativeProfile>;
  onEdit: () => void;
}) {
  return (
    <div className="creative-profile-summary-card">
      <div className="creative-profile-summary-main">
        <span>作品定位</span>
        <strong>{creativeProfileLabel(props.profile)}</strong>
        <p>{creativeProfileDescription(props.profile)}</p>
      </div>
      <div className="creative-profile-summary-meta">
        <div>
          <span>受众</span>
          <strong>{props.profile.audience}</strong>
        </div>
        <div>
          <span>平台</span>
          <strong>{props.profile.platform}</strong>
        </div>
        <div>
          <span>细腻等级</span>
          <strong>{creativeDetailLevelLabels[props.profile.detailLevel]}</strong>
        </div>
      </div>
      <div className="creative-profile-priority-row">
        {props.profile.visualPriorities.slice(0, 6).map((priority) => (
          <small key={priority}>{priority}</small>
        ))}
      </div>
      <Button onClick={props.onEdit}>编辑定位</Button>
    </div>
  );
}

function ObservabilityPanel(props: {
  summary: ObservabilitySummaryDto | null;
  status: string;
  onOpenQueue: () => void;
}) {
  const providerStats = props.summary?.providerStats.slice(0, 4) ?? [];
  return (
    <section className="panel dashboard-observability-panel">
      <PageHeader
        title="运行观测"
        description="全局 job latency、失败率、provider error 和成本汇总。"
        actions={<Button onClick={props.onOpenQueue}>任务列表</Button>}
      />
      {props.summary ? (
        <>
          <div className="dashboard-mini-metrics">
            <MetricCard label="总任务" value={String(props.summary.totalJobs)} detail={`${props.summary.activeJobs} active`} />
            <MetricCard label="失败率" value={formatPercent(props.summary.failureRate)} detail={`${props.summary.retryableJobs} 可重试`} />
            <MetricCard label="平均耗时" value={formatLatency(props.summary.averageLatencyMs)} detail={`P95 ${formatLatency(props.summary.p95LatencyMs)}`} />
            <MetricCard label="成本估算" value={props.summary.costEstimate.toFixed(2)} detail="estimate_units" />
          </div>
          {providerStats.length > 0 ? (
            <div className="observability-provider-list">
              {providerStats.map((item) => (
                <div className="observability-provider-row" key={`${item.providerKey}-${item.modelKey}-${item.modality}`}>
                  <strong>{item.providerKey} / {item.modelKey}</strong>
                  <span>{item.modality} · {item.totalJobs} jobs · 失败率 {formatPercent(item.failureRate)}</span>
                  <small>
                    avg {formatLatency(item.averageLatencyMs)} · P95 {formatLatency(item.p95LatencyMs)}
                    {item.latestErrorCode ? ` · ${item.latestErrorCode}` : ""}
                  </small>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="暂无 provider 观测" description="生成任务运行后会按 provider/model 汇总。" />
          )}
        </>
      ) : (
        <EmptyState title="暂无运行观测" description={props.status} />
      )}
    </section>
  );
}

function QueueOverviewPanel(input: {
  props: WorkbenchViewProps;
  activeJobs: GenerationJobDto[];
}) {
  const { props, activeJobs } = input;
  return (
    <section className="panel dashboard-compact-panel">
      <PageHeader
        title="活跃任务"
        description="等待、运行、失败和成本摘要。"
        actions={<Button onClick={() => props.setActiveView("queue")}>任务列表</Button>}
      />
      <div className="dashboard-mini-metrics">
        <MetricCard label="等待/运行" value={String(props.queueSummary?.activeJobs ?? props.activeJobCount)} detail={`${props.queueSummary?.pendingJobs ?? 0} pending`} />
        <MetricCard label="失败" value={String(props.queueSummary?.failedJobs ?? props.failedJobCount)} detail={`${props.queueSummary?.retryableJobs ?? 0} 可重试`} />
        <MetricCard label="成本估算" value={(props.queueSummary?.costEstimate ?? 0).toFixed(2)} detail="estimate_units" />
      </div>
      {activeJobs.length > 0 ? (
        <div className="dashboard-list">
          {activeJobs.map((job) => (
            <div key={job.id} className="dashboard-list-row">
              <StatusBadge status={job.status} label={job.status} />
              <strong>{job.providerKey} / {job.modelKey}</strong>
              <span>{job.attemptCount}/{job.maxAttempts} · {formatDateTime(job.updatedAt)}</span>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="暂无活跃任务" description="生成任务完成或取消后，这里会保持安静。" />
      )}
    </section>
  );
}

function RecentPromptPanel(props: {
  prompts: PromptArtifactDto[];
  currentPromptId?: string;
  onSelect: (prompt: PromptArtifactDto) => void;
}) {
  return (
    <section className="panel dashboard-compact-panel">
      <PageHeader title="最近 Prompt 版本" description="从首页快速切换当前 Prompt。" />
      {props.prompts.length > 0 ? (
        <div className="dashboard-list">
          {props.prompts.map((prompt) => (
            <button
              key={prompt.id}
              className={prompt.id === props.currentPromptId ? "dashboard-list-row active" : "dashboard-list-row"}
              type="button"
              onClick={() => props.onSelect(prompt)}
            >
              <strong>v{prompt.version} · {prompt.title ?? "Image Prompt"}</strong>
              <span>{prompt.targetProvider ?? "-"} / {prompt.targetModel ?? "-"} · {formatDateTime(prompt.createdAt)}</span>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState title="暂无 Prompt 版本" description="确认标签并编译图片 Prompt 后会出现在这里。" />
      )}
    </section>
  );
}

function RecentAssets(props: { assets: AssetDto[] }) {
  if (props.assets.length === 0) {
    return <EmptyState title="暂无最近资产" description="生成图片或漫画 Batch 后，最新资产会出现在首页。" />;
  }

  return (
    <div className="dashboard-asset-strip">
      {props.assets.map((asset) => (
        <article className="dashboard-asset-card" key={asset.id}>
          {asset.type === "image" ? <img src={asset.uri} alt={asset.title ?? "Generated asset"} /> : null}
          <div>
            <strong>{asset.title ?? "Generated asset"}</strong>
            <span>{assetStatusLabel(asset)} · {formatDateTime(asset.createdAt)}</span>
          </div>
        </article>
      ))}
    </div>
  );
}

function RecentProjectsPanel(props: {
  projects: ProjectDto[];
  status: string;
  currentProjectId?: string;
  loading: boolean;
  onOpenProject: (projectId: string) => Promise<void>;
}) {
  if (props.projects.length === 0) {
    return <EmptyState title="暂无最近项目" description={props.status} />;
  }

  return (
    <div className="dashboard-project-list">
      {props.projects.map((project) => (
        <article className={project.id === props.currentProjectId ? "dashboard-project-card active" : "dashboard-project-card"} key={project.id}>
          <div>
            <span>{project.type}</span>
            <strong>{project.title}</strong>
            <small>{formatDateTime(project.updatedAt ?? project.createdAt)}</small>
          </div>
          <Button
            onClick={() => void props.onOpenProject(project.id)}
            disabled={props.loading || project.id === props.currentProjectId}
          >
            {project.id === props.currentProjectId ? "当前项目" : "打开"}
          </Button>
        </article>
      ))}
    </div>
  );
}

function buildNextStep(props: WorkbenchViewProps): {
  stage: string;
  title: string;
  detail: string;
  action: string;
  view: "image" | "comic" | "assets" | "queue" | "prompts";
  description: string;
} {
  if ((props.queueSummary?.activeJobs ?? props.activeJobCount) > 0) {
    return {
      stage: "队列",
      title: "查看运行中的生成任务",
      detail: "后台任务正在运行，先确认失败率、预计时间和可取消/重试项。",
      action: "查看任务列表",
      view: "queue",
      description: "当前有生成任务在运行，建议先关注队列状态。"
    };
  }
  if (!props.tagSet?.confirmedByUser) {
    return {
      stage: "标签",
      title: "确认创作标签",
      detail: "标签是 Prompt 编译和后续复用的结构化基础。",
      action: "进入图片生成",
      view: "image",
      description: "当前项目还需要确认标签。"
    };
  }
  if (!props.promptArtifact) {
    return {
      stage: "Prompt",
      title: "编译图片 Prompt",
      detail: "确认标签后，把项目意图编译成可调用模型的生成表达。",
      action: "进入图片生成",
      view: "image",
      description: "当前项目还没有可用 Prompt。"
    };
  }
  if (props.assetGallery.length === 0) {
    return {
      stage: "生成",
      title: "生成草图或漫画 Batch",
      detail: "先生成草图验证方向，或进入漫画套图创建可编辑分镜。",
      action: "进入图片生成",
      view: "image",
      description: "当前项目已有 Prompt，可以开始生成资产。"
    };
  }
  return {
    stage: "复用",
    title: "整理资产并推进漫画套图",
    detail: "已有资产可以收藏、归档、作为高清来源，或复用到漫画 Batch。",
    action: "查看资产库",
    view: "assets",
    description: "当前项目已有结果，建议整理资产或继续套图生产。"
  };
}
