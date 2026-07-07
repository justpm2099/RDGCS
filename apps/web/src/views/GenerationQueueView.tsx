import { useEffect, useMemo, useState } from "react";

import { getJson } from "../api/http";
import { SubTabs } from "../components/ui";
import { BatchListPanel, JobQueuePanel, QueueSummaryPanel } from "../features/queue";
import { formatLatency, formatPercent } from "../features/queue/mappers";
import type { GenerationJobDto, ObservabilitySummaryDto, ProjectDto, WorkbenchViewProps } from "../types";
import { formatDateTime } from "../utils";

type JobStatusFilter = "all" | GenerationJobDto["status"];
type ModalityFilter = "all" | "image" | "video";
type QueueSubTab = "production" | "current";

export function GenerationQueueView(props: WorkbenchViewProps) {
  const hasProject = Boolean(props.project);
  const onRefresh = props.actions.refreshProjectHistory;
  const [productionJobs, setProductionJobs] = useState<GenerationJobDto[]>([]);
  const [productionProjects, setProductionProjects] = useState<ProjectDto[]>([]);
  const [projectFilter, setProjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<JobStatusFilter>("all");
  const [modalityFilter, setModalityFilter] = useState<ModalityFilter>("all");
  const [productionStatus, setProductionStatus] = useState("正在读取生产任务...");
  const [observability, setObservability] = useState<ObservabilitySummaryDto | null>(null);
  const [observabilityStatus, setObservabilityStatus] = useState("正在读取运行观测...");
  const [activeTab, setActiveTab] = useState<QueueSubTab>("production");

  useEffect(() => {
    void refreshProductionJobs();
  }, [projectFilter, statusFilter, modalityFilter]);

  useEffect(() => {
    void refreshObservability();
  }, []);

  const projectById = useMemo(
    () => new Map(productionProjects.map((project) => [project.id, project])),
    [productionProjects]
  );
  const activeJobs = productionJobs.filter((job) => job.status === "pending" || job.status === "running").length;
  const retryableJobs = productionJobs.filter((job) => job.status === "failed" || job.status === "cancelled").length;
  const completedJobs = productionJobs.filter((job) => job.status === "completed").length;
  const totalCost = productionJobs.reduce((sum, job) => sum + (job.costEstimate ?? 0), 0);
  const relatedProjectCount = new Set(productionJobs.map((job) => job.projectId).filter(Boolean)).size;

  async function refreshAll() {
    await Promise.all([refreshProductionJobs(), refreshObservability(), onRefresh()]);
  }

  async function refreshObservability() {
    setObservabilityStatus("正在读取运行观测...");
    try {
      const response = await getJson<{ summary: ObservabilitySummaryDto }>("/api/observability/summary");
      setObservability(response.summary);
      setObservabilityStatus(
        response.summary.totalJobs > 0 ? `最近活动 ${formatDateTime(response.summary.lastActivityAt)}` : "暂无生成任务"
      );
    } catch (error) {
      setObservabilityStatus(error instanceof Error ? error.message : "运行观测读取失败");
    }
  }

  async function refreshProductionJobs() {
    setProductionStatus("正在读取生产任务...");
    const params = new URLSearchParams();
    params.set("limit", "200");
    if (projectFilter !== "all") params.set("projectId", projectFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (modalityFilter !== "all") params.set("modality", modalityFilter);

    try {
      const response = await getJson<{ items: GenerationJobDto[]; projects: ProjectDto[] }>(
        `/api/generation-jobs?${params.toString()}`
      );
      setProductionJobs(response.items);
      setProductionProjects(response.projects);
      setProductionStatus(response.items.length > 0 ? `已加载 ${response.items.length} 个任务` : "暂无匹配任务");
    } catch (error) {
      setProductionStatus(error instanceof Error ? error.message : "生产任务读取失败");
    }
  }

  async function openProject(projectId: string) {
    await props.actions.openProject(projectId);
  }

  async function openPromptVersions(projectId: string) {
    await props.actions.openProject(projectId);
    props.setActiveView("prompts");
  }

  async function cancelJob(jobId: string) {
    await props.actions.cancelQueuedJob(jobId);
    await refreshProductionJobs();
  }

  async function retryJob(jobId: string) {
    await props.actions.retryQueuedJob(jobId);
    await refreshProductionJobs();
  }

  return (
    <>
      <div className="view-stack view-stack-compact">
        <SubTabs<QueueSubTab>
          ariaLabel="任务列表分区"
          activeId={activeTab}
          onChange={setActiveTab}
          items={[
            {
              id: "production",
              label: "生产任务",
              description: "跨项目筛选、详情追溯和反馈",
              count: productionJobs.length
            },
            {
              id: "current",
              label: "当前项目队列",
              description: "队列摘要、批量进度和 Batch 控制",
              count: props.generationBatches.length
            }
          ]}
        />
      </div>

      {activeTab === "production" ? (
        <>
      <section className="panel production-queue-panel">
        <div className="production-queue-header">
          <div>
            <h2>任务列表生产台</h2>
            <p>跨项目查看生成任务，按项目、状态和模态筛选，并从任务追溯 Prompt、资产和项目上下文。</p>
          </div>
          <button className="ui-button primary" type="button" onClick={() => void refreshAll()}>
            刷新生产台
          </button>
        </div>
        <div className="production-queue-metrics">
          <ProductionMetric label="任务数" value={String(productionJobs.length)} detail={productionStatus} />
          <ProductionMetric label="活跃任务" value={String(activeJobs)} detail={`可重试 ${retryableJobs}`} />
          <ProductionMetric label="已完成" value={String(completedJobs)} detail={`成本估算 ${totalCost.toFixed(2)}`} />
        </div>
        <div className="production-queue-filters">
          <label>
            项目
            <select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
              <option value="all">全部项目</option>
              {productionProjects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            状态
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as JobStatusFilter)}>
              <option value="all">全部状态</option>
              <option value="pending">等待中</option>
              <option value="running">生成中</option>
              <option value="completed">已完成</option>
              <option value="failed">失败</option>
              <option value="cancelled">已取消</option>
            </select>
          </label>
          <label>
            模态
            <select value={modalityFilter} onChange={(event) => setModalityFilter(event.target.value as ModalityFilter)}>
              <option value="all">全部模态</option>
              <option value="image">图片</option>
              <option value="video">视频</option>
            </select>
          </label>
        </div>
      </section>

      <ProductionObservabilityPanel summary={observability} status={observabilityStatus} />

      <JobQueuePanel
        jobs={productionJobs}
        assets={props.assetGallery}
        prompts={props.promptHistory}
        projects={Array.from(new Map([...productionProjects, ...(props.project ? [props.project] : [])].map((project) => [project.id, project])).values())}
        loading={props.loading}
        hasProject={productionJobs.length > 0 || hasProject}
        onRefresh={refreshProductionJobs}
        onCancelJob={cancelJob}
        onRetryJob={retryJob}
        onSubmitFeedback={props.actions.submitFeedback}
        onOpenProject={openProject}
        onOpenPromptVersions={openPromptVersions}
      />

      {relatedProjectCount > 0 ? (
        <section className="panel production-queue-projects">
          <h3>项目关联</h3>
          <div className="production-project-list">
            {Array.from(new Set(productionJobs.map((job) => job.projectId).filter(Boolean))).map((projectId) => {
              const project = projectById.get(projectId ?? "");
              const count = productionJobs.filter((job) => job.projectId === projectId).length;
              return (
                <button key={projectId} type="button" onClick={() => projectId && void openProject(projectId)}>
                  <strong>{project?.title ?? projectId}</strong>
                  <span>{count} 个任务 · {project?.type ?? "unknown"}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}
        </>
      ) : (
        <div className="workspace-grid">
          <QueueSummaryPanel
            summary={props.queueSummary}
            loading={props.loading}
            hasProject={hasProject}
            onRefresh={onRefresh}
          />
          <BatchListPanel
            batches={props.generationBatches}
            loading={props.loading}
            hasProject={hasProject}
            onRefresh={onRefresh}
            onCancelBatch={props.actions.cancelGenerationBatch}
            onPauseBatch={props.actions.pauseGenerationBatch}
            onResumeBatch={props.actions.resumeGenerationBatch}
            onRetryFailedJobs={props.actions.retryBatchFailedJobs}
          />
        </div>
      )}
    </>
  );
}

function ProductionObservabilityPanel(props: {
  summary: ObservabilitySummaryDto | null;
  status: string;
}) {
  const topProviders = props.summary?.providerStats.slice(0, 4) ?? [];
  const topErrors = props.summary?.errorGroups.slice(0, 4) ?? [];
  return (
    <section className="panel production-observability-panel">
      <div className="production-queue-header">
        <div>
          <h2>运行观测</h2>
          <p>全局 job latency、失败率、provider error、worker lock 和成本汇总。</p>
        </div>
        <span className="status-pill">{props.status}</span>
      </div>
      {props.summary ? (
        <>
          <div className="production-queue-metrics">
            <ProductionMetric label="全局任务" value={String(props.summary.totalJobs)} detail={`${props.summary.activeJobs} active`} />
            <ProductionMetric label="失败率" value={formatPercent(props.summary.failureRate)} detail={`${props.summary.retryableJobs} 可重试`} />
            <ProductionMetric label="平均/P95" value={formatLatency(props.summary.averageLatencyMs)} detail={`P95 ${formatLatency(props.summary.p95LatencyMs)}`} />
            <ProductionMetric label="成本估算" value={props.summary.costEstimate.toFixed(2)} detail="estimate_units" />
          </div>
          <div className="observability-grid">
            <div className="observability-list">
              <h3>Provider 状态</h3>
              {topProviders.length > 0 ? (
                topProviders.map((item) => (
                  <div key={`${item.providerKey}-${item.modelKey}-${item.modality}`} className="observability-row">
                    <strong>{item.providerKey} / {item.modelKey}</strong>
                    <span>{item.modality} · {item.totalJobs} jobs · 失败率 {formatPercent(item.failureRate)}</span>
                    <small>avg {formatLatency(item.averageLatencyMs)} · P95 {formatLatency(item.p95LatencyMs)}</small>
                  </div>
                ))
              ) : (
                <p>暂无 provider 观测。</p>
              )}
            </div>
            <div className="observability-list">
              <h3>Provider Error</h3>
              {topErrors.length > 0 ? (
                topErrors.map((item) => (
                  <div key={`${item.errorCode}-${item.providerKey}-${item.modelKey}`} className="observability-row warning">
                    <strong>{item.errorCode}</strong>
                    <span>{item.providerKey} / {item.modelKey} · {item.count} 次</span>
                    <small>{item.latestMessage ?? formatDateTime(item.latestAt)}</small>
                  </div>
                ))
              ) : (
                <p>暂无 provider error。</p>
              )}
            </div>
          </div>
        </>
      ) : (
        <p className="status-line">{props.status}</p>
      )}
    </section>
  );
}

function ProductionMetric(props: { label: string; value: string; detail: string }) {
  return (
    <div className="production-metric">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
      <small>{props.detail}</small>
    </div>
  );
}
