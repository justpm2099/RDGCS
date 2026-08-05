import { useEffect, useMemo, useState } from "react";

import { getJson } from "../api/http";
import { Button, EmptyState, MetricCard, PageHeader, StatusBadge } from "../components/ui";
import {
  creativeBackgroundSummary,
  creativeDetailLevelLabels,
  creativeProfileDescription,
  creativeProfileLabel,
  creativeVisualRoleSummary,
  readProjectCreativeBackground,
  readProjectCreativeProfile,
  readProjectCreativeVisualRole
} from "../creativeProfile";
import { formatLatency, formatPercent } from "../features/queue/mappers";
import type {
  AssetDto,
  CreativeGraphEdgeDto,
  CreativeGraphProjectionDto,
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
  const [creativeGraph, setCreativeGraph] = useState<CreativeGraphProjectionDto | null>(null);
  const [creativeGraphStatus, setCreativeGraphStatus] = useState("等待项目加载...");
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
  const creativeBackground = useMemo(() => readProjectCreativeBackground(props.project), [props.project]);
  const creativeVisualRole = useMemo(() => readProjectCreativeVisualRole(props.project), [props.project]);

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

  useEffect(() => {
    if (!props.project) {
      setCreativeGraph(null);
      setCreativeGraphStatus("等待项目加载...");
      return;
    }
    let cancelled = false;
    setCreativeGraphStatus("正在读取创作脉络...");
    getJson<CreativeGraphProjectionDto>(`/api/projects/${props.project.id}/creative-graph`)
      .then((response) => {
        if (cancelled) return;
        setCreativeGraph(response);
        setCreativeGraphStatus(response.summary.edgeCount > 0 ? "创作脉络已加载" : "暂无创作关系记录");
      })
      .catch((error) => {
        if (!cancelled) setCreativeGraphStatus(error instanceof Error ? error.message : "创作脉络读取失败");
      });
    return () => {
      cancelled = true;
    };
  }, [
    props.project?.id,
    props.promptHistory.length,
    props.assetGallery.length,
    props.generationJobs.length,
    props.queueSummary?.lastActivityAt
  ]);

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
        <div className="dashboard-metrics dashboard-metrics-redesign">
          <MetricCard
            label="项目状态"
            value={props.project ? props.project.type : "未创建"}
            detail={props.project?.title ?? "等待创建或打开最近项目"}
          />
          <MetricCard
            label="标签分析"
            value={props.tagSet?.confirmedByUser ? "已确认" : props.analysis ? "待确认" : "未解析"}
            detail={props.tagSet ? `${Object.keys(props.tagSet.tags).length} 个字段` : props.analysis?.intent_summary ?? "-"}
          />
          <MetricCard
            label="Prompt 版本"
            value={props.promptArtifact ? `v${props.promptArtifact.version}` : "未编译"}
            detail={props.promptArtifact?.title ?? `${props.promptHistory.length} 个历史版本`}
          />
          <MetricCard
            label="已有资产"
            value={String(props.assetGallery.length)}
            detail={recentAssets[0] ? `最新 ${formatDateTime(recentAssets[0].createdAt)}` : "暂无资产"}
          />
          <MetricCard
            label="并发队列"
            value={String(props.queueSummary?.activeJobs ?? props.activeJobCount)}
            detail={props.queueSummary ? `失败率 ${Math.round(props.queueSummary.failureRate * 100)}%` : "暂无队列摘要"}
          />
          <MetricCard
            label="全局健康度"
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
              backgroundSummary={creativeBackgroundSummary(creativeBackground)}
              profile={creativeProfile}
              visualRoleSummary={creativeVisualRoleSummary(creativeVisualRole)}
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

          <CreativeGraphDashboardPanel graph={creativeGraph} status={creativeGraphStatus} />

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

function CreativeGraphDashboardPanel(props: { graph: CreativeGraphProjectionDto | null; status: string }) {
  const graph = props.graph;
  const recentEdges = graph?.summary.recentEdges.slice(0, 8) ?? [];
  return (
    <section className="panel">
      <PageHeader title="创作脉络" description="从创作设定、Prompt、生成任务、资产、审稿到改稿方案的关系摘要。" />
      <div className="dashboard-metrics">
        <MetricCard label="节点" value={String(graph?.summary.nodeCount ?? "-")} detail={props.status} />
        <MetricCard label="关系" value={String(graph?.summary.edgeCount ?? "-")} detail="Creative Graph edges" />
        <MetricCard label="Prompt" value={String(graph?.summary.nodesByType.prompt_artifact ?? 0)} detail="生产包与版本" />
        <MetricCard label="资产" value={String(graph?.summary.nodesByType.asset ?? 0)} detail="生成结果" />
        <MetricCard label="审稿" value={String(graph?.summary.nodesByType.evaluation_report ?? 0)} detail="AI 评价报告" />
        <MetricCard label="改稿方案" value={String(graph?.summary.nodesByType.improvement_plan ?? 0)} detail="可应用计划" />
      </div>
      <div className="dashboard-section-grid">
        <GraphRelationSummary edgesByRelation={graph?.summary.edgesByRelation ?? {}} />
        <GraphRecentEdges edges={recentEdges} />
      </div>
      <CreativeGraphTimeline graph={graph} />
    </section>
  );
}

type TimelineFilter = "all" | "prompt" | "job" | "asset" | "review" | "improve";

type TimelineEvent = {
  id: string;
  at: string;
  filter: TimelineFilter;
  title: string;
  detail: string;
  relation: string;
  sourceType: string;
  sourceId: string;
  targetType: string;
  targetId: string;
};

function CreativeGraphTimeline(props: { graph: CreativeGraphProjectionDto | null }) {
  const [filter, setFilter] = useState<TimelineFilter>("all");
  const events = useMemo(() => buildTimelineEvents(props.graph), [props.graph]);
  const visibleEvents = useMemo(
    () => events.filter((event) => filter === "all" || event.filter === filter).slice(0, 40),
    [events, filter]
  );
  const groups = useMemo(() => groupTimelineEvents(visibleEvents), [visibleEvents]);
  const latest = events[0]?.at ?? null;
  const filterItems: Array<{ id: TimelineFilter; label: string; count: number }> = [
    { id: "all", label: "全部", count: events.length },
    { id: "prompt", label: "Prompt", count: events.filter((event) => event.filter === "prompt").length },
    { id: "job", label: "任务", count: events.filter((event) => event.filter === "job").length },
    { id: "asset", label: "资产", count: events.filter((event) => event.filter === "asset").length },
    { id: "review", label: "审稿", count: events.filter((event) => event.filter === "review").length },
    { id: "improve", label: "改稿", count: events.filter((event) => event.filter === "improve").length }
  ];

  return (
    <div className="creative-timeline-panel">
      <div className="creative-timeline-head">
        <div>
          <span>项目时间线</span>
          <strong>Creative Timeline</strong>
          <p>{latest ? `最新事件 ${formatDateTime(latest)}` : "暂无可展示的创作事件"}</p>
        </div>
        <div className="creative-timeline-filters" aria-label="时间线筛选">
          {filterItems.map((item) => (
            <button
              className={filter === item.id ? "active" : ""}
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
            >
              <span>{item.label}</span>
              <strong>{item.count}</strong>
            </button>
          ))}
        </div>
      </div>
      {groups.length > 0 ? (
        <div className="creative-timeline-groups">
          {groups.map((group) => (
            <div className="creative-timeline-group" key={group.date}>
              <time>{group.date}</time>
              <div className="creative-timeline-list">
                {group.items.map((event) => (
                  <CreativeTimelineRow event={event} key={event.id} />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="暂无时间线事件" description="生成 Prompt、任务、资产、审稿或改稿方案后会自动形成项目时间线。" />
      )}
    </div>
  );
}

function CreativeTimelineRow(props: { event: TimelineEvent }) {
  return (
    <article className={`creative-timeline-row ${props.event.filter}`}>
      <div className="creative-timeline-dot" aria-hidden="true" />
      <div>
        <div className="creative-timeline-row-head">
          <strong>{props.event.title}</strong>
          <span>{formatDateTime(props.event.at)}</span>
        </div>
        <p>{props.event.detail}</p>
        <small>
          {graphNodeTypeLabel(props.event.sourceType)} {shortId(props.event.sourceId)} {"->"} {graphNodeTypeLabel(props.event.targetType)}{" "}
          {shortId(props.event.targetId)}
        </small>
      </div>
    </article>
  );
}

function GraphRelationSummary(props: { edgesByRelation: Record<string, number> }) {
  const items = Object.entries(props.edgesByRelation)
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, 8);
  return (
    <article className="library-card">
      <span>关系类型</span>
      <strong>Graph Relations</strong>
      {items.length > 0 ? (
        <div className="asset-detail-list">
          {items.map(([relation, count]) => (
            <div key={relation}>
              <span>{graphRelationLabel(relation)}</span>
              <strong>{count}</strong>
            </div>
          ))}
        </div>
      ) : (
        <p>暂无关系记录。</p>
      )}
    </article>
  );
}

function GraphRecentEdges(props: { edges: CreativeGraphEdgeDto[] }) {
  return (
    <article className="library-card">
      <span>最近关系</span>
      <strong>Recent Creative Flow</strong>
      {props.edges.length > 0 ? (
        <div className="queue-list compact">
          {props.edges.map((edge) => (
            <div className="queue-row" key={edge.id}>
              <div>
                <strong>{graphRelationLabel(edge.relationType)}</strong>
                <p>
                  {graphNodeTypeLabel(edge.sourceType)} {"->"} {graphNodeTypeLabel(edge.targetType)}
                </p>
              </div>
              <code>{shortId(edge.targetId)}</code>
            </div>
          ))}
        </div>
      ) : (
        <p>生成、审稿或改稿后会在这里出现关系记录。</p>
      )}
    </article>
  );
}

function CreativeProfileSummaryPanel(props: {
  profile: ReturnType<typeof readProjectCreativeProfile>;
  backgroundSummary: string;
  visualRoleSummary: string;
  onEdit: () => void;
}) {
  return (
    <div className="creative-profile-summary-card">
      <div className="creative-profile-summary-main">
        <span>作品定位</span>
        <strong>{creativeProfileLabel(props.profile)}</strong>
        <p>{creativeProfileDescription(props.profile)}</p>
        <p>{props.visualRoleSummary}</p>
        <p>{props.backgroundSummary}</p>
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

function buildTimelineEvents(graph: CreativeGraphProjectionDto | null): TimelineEvent[] {
  if (!graph) return [];
  const nodeMap = new Map(graph.nodes.map((node) => [`${node.type}:${node.id}`, node]));
  return graph.edges
    .map((edge): TimelineEvent => {
      const source = nodeMap.get(`${edge.sourceType}:${edge.sourceId}`);
      const target = nodeMap.get(`${edge.targetType}:${edge.targetId}`);
      const sourceLabel = source?.label ?? graphNodeTypeLabel(edge.sourceType);
      const targetLabel = target?.label ?? graphNodeTypeLabel(edge.targetType);
      return {
        id: edge.id,
        at: edge.updatedAt || edge.createdAt,
        filter: timelineFilterForEdge(edge),
        title: timelineTitle(edge),
        detail: timelineDetail(edge, sourceLabel, targetLabel),
        relation: edge.relationType,
        sourceType: edge.sourceType,
        sourceId: edge.sourceId,
        targetType: edge.targetType,
        targetId: edge.targetId
      };
    })
    .sort((left, right) => Date.parse(right.at) - Date.parse(left.at));
}

function groupTimelineEvents(events: TimelineEvent[]) {
  const groups: Array<{ date: string; items: TimelineEvent[] }> = [];
  for (const event of events) {
    const date = formatTimelineDate(event.at);
    const last = groups[groups.length - 1];
    if (last?.date === date) {
      last.items.push(event);
    } else {
      groups.push({ date, items: [event] });
    }
  }
  return groups;
}

function timelineFilterForEdge(edge: CreativeGraphEdgeDto): TimelineFilter {
  const types = new Set([edge.sourceType, edge.targetType]);
  if (types.has("improvement_plan") || edge.relationType === "improves") return "improve";
  if (types.has("evaluation_report") || types.has("feedback_item") || edge.relationType === "reviewed_by") return "review";
  if (types.has("asset") || edge.relationType === "produced_asset") return "asset";
  if (types.has("generation_job") || types.has("generation_batch") || edge.relationType === "generated_by") return "job";
  if (types.has("prompt_artifact") || edge.relationType === "compiled_from" || edge.relationType === "derived_from") return "prompt";
  return "all";
}

function timelineTitle(edge: CreativeGraphEdgeDto) {
  if (edge.relationType === "compiled_from") return "Prompt 已编译";
  if (edge.relationType === "derived_from") return "版本已派生";
  if (edge.relationType === "generated_by") return edge.targetType === "generation_job" ? "任务已入队" : "Batch 已创建";
  if (edge.relationType === "belongs_to_batch") return "任务加入 Batch";
  if (edge.relationType === "produced_asset") return "资产已产出";
  if (edge.relationType === "reviewed_by") return edge.targetType === "evaluation_report" ? "AI 审稿完成" : "反馈已记录";
  if (edge.relationType === "improves") return "改稿链路更新";
  if (edge.relationType === "supersedes") return "版本已替代";
  if (edge.relationType === "uses_content_item") return "素材已引用";
  return graphRelationLabel(edge.relationType);
}

function timelineDetail(edge: CreativeGraphEdgeDto, sourceLabel: string, targetLabel: string) {
  if (edge.relationType === "compiled_from") return `${targetLabel} 由 ${sourceLabel} 编译生成。`;
  if (edge.relationType === "derived_from") return `${targetLabel} 从 ${sourceLabel} 派生。`;
  if (edge.relationType === "generated_by") return `${sourceLabel} 发起 ${targetLabel}。`;
  if (edge.relationType === "belongs_to_batch") return `${targetLabel} 归入 ${sourceLabel}。`;
  if (edge.relationType === "produced_asset") return `${targetLabel} 由 ${sourceLabel} 产出。`;
  if (edge.relationType === "reviewed_by") return `${targetLabel} 评价或反馈了 ${sourceLabel}。`;
  if (edge.relationType === "improves") return `${sourceLabel} 改进 ${targetLabel}。`;
  if (edge.relationType === "supersedes") return `${targetLabel} 替代 ${sourceLabel}。`;
  if (edge.relationType === "uses_content_item") return `${targetLabel} 使用素材 ${sourceLabel}。`;
  return `${graphNodeTypeLabel(edge.sourceType)} 到 ${graphNodeTypeLabel(edge.targetType)} 的关系：${graphRelationLabel(edge.relationType)}。`;
}

function formatTimelineDate(value: string) {
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) return "未知日期";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    weekday: "short"
  }).format(new Date(timestamp));
}

function graphRelationLabel(relation: string) {
  const labels: Record<string, string> = {
    compiled_from: "编译自",
    derived_from: "派生自",
    generated_by: "生成任务",
    produced_asset: "产出资产",
    reviewed_by: "审稿/反馈",
    improves: "改进",
    supersedes: "替代版本",
    belongs_to_batch: "属于批次",
    uses_content_item: "使用素材"
  };
  return labels[relation] ?? relation;
}

function graphNodeTypeLabel(type: string) {
  const labels: Record<string, string> = {
    tag_set: "标签集",
    prompt_artifact: "Prompt",
    generation_batch: "生成批次",
    generation_job: "生成任务",
    asset: "资产",
    feedback_item: "用户反馈",
    evaluation_report: "AI 审稿",
    improvement_plan: "改稿方案",
    character_version: "角色版本",
    content_item: "素材",
    creative_detail_matrix: "细节矩阵"
  };
  return labels[type] ?? type;
}

function shortId(id: string) {
  return id.length > 12 ? `${id.slice(0, 8)}...` : id;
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
