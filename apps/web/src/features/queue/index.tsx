import { useMemo, useState } from "react";

import { getJson } from "../../api/http";
import { CreativeLineagePanel } from "../../components/CreativeLineagePanel";
import { Button, Drawer, EmptyState, PageHeader, StatusBadge } from "../../components/ui";
import { FeedbackPanel } from "../feedback/FeedbackPanel";
import type {
  AssetDto,
  GenerationJobDto,
  ProjectDto,
  PromptArtifactDto,
  QueueSummaryDto,
  WorkflowRunDto
} from "../../types";
import { formatBytes, formatDateTime, isActiveJob, jobStatusLabel } from "../../utils";
import {
  buildBatchListItems,
  buildJobDetailView,
  buildJobListItems,
  buildQueueMetrics,
  isRetryableJob
} from "./mappers";
import type { BatchListPanelProps, JobQueuePanelProps, QueueSummaryPanelProps } from "./types";

export function QueueSummaryPanel(props: QueueSummaryPanelProps) {
  const summary = props.summary;
  const metrics = summary ? buildQueueMetrics(summary) : [];

  return (
    <section className="panel queue-summary-panel">
      <PageHeader
        title="队列观测"
        description="项目级生成任务健康度、失败聚合和成本估算。"
        actions={
          <Button onClick={props.onRefresh} disabled={props.loading || !props.hasProject}>
            刷新摘要
          </Button>
        }
      />
      {summary ? (
        <>
          <div className="queue-summary-grid">
            {metrics.map((metric) => (
              <QueueMetric key={metric.label} {...metric} />
            ))}
          </div>

          <div className="queue-summary-detail-grid">
            <QueueFailureGroups summary={summary} />
            <QueueRecentFailures summary={summary} />
          </div>
        </>
      ) : (
        <EmptyState title="暂无队列摘要" description="创建项目并刷新队列后会显示聚合状态。" />
      )}
    </section>
  );
}

export function BatchListPanel(props: BatchListPanelProps) {
  const items = buildBatchListItems(props.batches);
  return (
    <section className="panel">
      <PageHeader
        title="批量进度"
        description="查看 batch 状态、进度和成本估算。"
        actions={
          <Button onClick={props.onRefresh} disabled={props.loading || !props.hasProject}>
            刷新批量
          </Button>
        }
      />
      {items.length > 0 ? (
        <div className="batch-list">
          {items.map((item) => (
            <div key={item.batch.id} className={`batch-item ${item.batch.status}`}>
              <div>
                <strong>{item.batch.name ?? "Image Batch"}</strong>
                <span>
                  <StatusBadge
                    status={item.displayStatus}
                    label={item.statusLabel}
                  />{" "}
                  · {item.detailLabel}
                </span>
                <small>{item.progressLabel}</small>
              </div>
              <div className="job-actions">
                {item.canResume ? (
                  <Button onClick={() => props.onResumeBatch(item.batch.id)} disabled={props.loading}>
                    恢复
                  </Button>
                ) : item.canPause ? (
                  <Button onClick={() => props.onPauseBatch(item.batch.id)} disabled={props.loading}>
                    暂停
                  </Button>
                ) : null}
                {item.canCancel ? (
                  <Button onClick={() => props.onCancelBatch(item.batch.id)} disabled={props.loading}>
                    取消 Batch
                  </Button>
                ) : null}
                {item.canRetryFailed ? (
                  <Button variant="primary" onClick={() => props.onRetryFailedJobs(item.batch.id)} disabled={props.loading}>
                    重试失败项
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="暂无批量任务" description="创建漫画 batch 或批量生成任务后会出现在这里。" />
      )}
    </section>
  );
}

export function JobQueuePanel(props: JobQueuePanelProps) {
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [detailAssets, setDetailAssets] = useState<AssetDto[]>([]);
  const [workflowRuns, setWorkflowRuns] = useState<WorkflowRunDto[]>([]);
  const [detailStatus, setDetailStatus] = useState("");
  const selectedJob = useMemo(
    () => props.jobs.find((job) => job.id === selectedJobId) ?? null,
    [props.jobs, selectedJobId]
  );
  const projectById = useMemo(
    () => new Map((props.projects ?? []).map((project) => [project.id, project])),
    [props.projects]
  );
  const selectedProject = selectedJob?.projectId ? projectById.get(selectedJob.projectId) ?? null : null;
  const selectedAssets = useMemo(
    () => (detailAssets.length > 0 ? detailAssets : props.assets.filter((asset) => asset.generationJobId === selectedJobId)),
    [detailAssets, props.assets, selectedJobId]
  );
  const selectedPrompt = useMemo(
    () => props.prompts.find((prompt) => prompt.id === selectedJob?.promptArtifactId) ?? null,
    [props.prompts, selectedJob?.promptArtifactId]
  );
  const jobItems = buildJobListItems(props.jobs);

  async function openJobDetail(jobId: string) {
    setSelectedJobId(jobId);
    setDetailAssets(props.assets.filter((asset) => asset.generationJobId === jobId));
    setWorkflowRuns([]);
    setDetailStatus("正在读取任务关联资产与审计记录...");
    try {
      const [jobResponse, workflowResponse] = await Promise.all([
        getJson<{ generationJob: GenerationJobDto; assets: AssetDto[] }>(`/api/generation-jobs/${jobId}`),
        getJson<{ items: WorkflowRunDto[] }>(`/api/generation-jobs/${jobId}/workflow-runs`)
      ]);
      setDetailAssets(jobResponse.assets);
      setWorkflowRuns(workflowResponse.items);
      setDetailStatus(
        [
          jobResponse.assets.length > 0 ? `已关联 ${jobResponse.assets.length} 个资产` : "该任务暂无结果资产",
          workflowResponse.items.length > 0 ? `已读取 ${workflowResponse.items.length} 条 workflow run` : "暂无审计记录"
        ].join("；")
      );
    } catch (error) {
      setDetailStatus(error instanceof Error ? error.message : "任务详情读取失败");
    }
  }

  return (
    <section className="panel">
      <PageHeader
        title="生成任务队列"
        description="查看单个生成任务状态，取消或重试失败项。"
        actions={
          <Button onClick={props.onRefresh} disabled={props.loading || !props.hasProject}>
            刷新任务
          </Button>
        }
      />
      {jobItems.length > 0 ? (
        <div className="ai-table-wrap">
          <table className="ai-data-table queue-data-table">
            <thead>
              <tr>
                <th>状态</th>
                <th>路由 / 模型</th>
                <th>任务详情摘要</th>
                <th>耗时与节点</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {jobItems.map((item) => (
                <tr key={item.job.id} className={`job-row ${item.job.status}`}>
                  <td>
                    <StatusBadge status={item.job.status} label={item.statusLabel} />
                  </td>
                  <td>
                    <strong style={{ display: "block" }}>{item.routeLabel}</strong>
                    <code style={{ fontSize: "11px" }}>{item.job.modelKey ?? "default"}</code>
                  </td>
                  <td>
                    <span className="param-summary">{item.detailLabel}</span>
                    {item.errorMessage ? <small className="error-text" style={{ display: "block", color: "var(--color-error)" }}>{item.errorMessage}</small> : null}
                  </td>
                  <td>
                    <small>{item.completedAssetLabel || formatDateTime(item.job.createdAt)}</small>
                  </td>
                  <td>
                    <div className="job-actions">
                      <Button onClick={() => void openJobDetail(item.job.id)} disabled={props.loading}>
                        详情
                      </Button>
                      {item.canCancel ? (
                        <Button onClick={() => props.onCancelJob(item.job.id)} disabled={props.loading}>
                          取消
                        </Button>
                      ) : null}
                      {item.canRetry ? (
                        <Button onClick={() => props.onRetryJob(item.job.id)} disabled={props.loading}>
                          重试
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="暂无生成任务" description="生成草图、高清图或漫画 batch 后会创建队列任务。" />
      )}
      <JobDetailDrawer
        job={selectedJob}
        assets={selectedAssets}
        workflowRuns={workflowRuns}
        project={selectedProject}
        prompt={selectedPrompt}
        detailStatus={detailStatus}
        loading={props.loading}
        onClose={() => {
          setSelectedJobId(null);
          setDetailAssets([]);
          setWorkflowRuns([]);
          setDetailStatus("");
        }}
        onCancel={props.onCancelJob}
        onRetry={props.onRetryJob}
        onSubmitFeedback={props.onSubmitFeedback}
        onOpenProject={props.onOpenProject}
        onOpenPromptVersions={props.onOpenPromptVersions}
      />
    </section>
  );
}

function QueueMetric(props: { label: string; value: string; detail: string; tone?: "default" | "warning" }) {
  return (
    <div className={`queue-metric ${props.tone ?? "default"}`}>
      <span>{props.label}</span>
      <strong>{props.value}</strong>
      <small>{props.detail}</small>
    </div>
  );
}

function QueueFailureGroups(props: { summary: QueueSummaryDto }) {
  return (
    <div className="queue-summary-detail">
      <h3>失败聚合</h3>
      {props.summary.failureGroups.length > 0 ? (
        <div className="queue-failure-list">
          {props.summary.failureGroups.map((group) => (
            <div key={group.errorCode} className="queue-failure-row">
              <code>{group.errorCode}</code>
              <span>{group.count} 次</span>
              <small>{formatDateTime(group.latestAt)}</small>
            </div>
          ))}
        </div>
      ) : (
        <p>暂无失败任务。</p>
      )}
    </div>
  );
}

function QueueRecentFailures(props: { summary: QueueSummaryDto }) {
  return (
    <div className="queue-summary-detail">
      <h3>最近失败项</h3>
      {props.summary.recentFailures.length > 0 ? (
        <div className="queue-recent-list">
          {props.summary.recentFailures.map((job) => (
            <div key={job.id} className="queue-recent-row">
              <StatusBadge status={job.status} label={jobStatusLabel(job.status)} />
              <span>{job.providerKey} / {job.modelKey}</span>
              <small>{job.errorMessage ?? job.errorCode ?? job.id}</small>
            </div>
          ))}
        </div>
      ) : (
        <p>暂无失败或取消任务。</p>
      )}
    </div>
  );
}

function JobDetailDrawer(props: {
  job: GenerationJobDto | null;
  assets: AssetDto[];
  workflowRuns: WorkflowRunDto[];
  project: ProjectDto | null;
  prompt: PromptArtifactDto | null;
  detailStatus: string;
  loading: boolean;
  onClose: () => void;
  onCancel: (jobId: string) => Promise<void>;
  onRetry: (jobId: string) => Promise<void>;
  onSubmitFeedback: JobQueuePanelProps["onSubmitFeedback"];
  onOpenProject?: (projectId: string) => Promise<void>;
  onOpenPromptVersions?: (projectId: string) => Promise<void>;
}) {
  const job = props.job;
  const detail = job ? buildJobDetailView(job, props.prompt) : null;
  return (
    <Drawer
      open={Boolean(job)}
      title={job ? `任务详情 · ${jobStatusLabel(job.status)}` : "任务详情"}
      description={job ? `${job.providerKey} / ${job.modelKey}` : undefined}
      onClose={props.onClose}
      footer={
        job ? (
          <>
            {isActiveJob(job) ? (
              <Button onClick={() => props.onCancel(job.id)} disabled={props.loading}>
                取消任务
              </Button>
            ) : null}
            {isRetryableJob(job) ? (
              <Button variant="primary" onClick={() => props.onRetry(job.id)} disabled={props.loading}>
                重试任务
              </Button>
            ) : null}
            {job.projectId && props.onOpenProject ? (
              <Button onClick={() => props.onOpenProject?.(job.projectId!)} disabled={props.loading}>
                打开项目
              </Button>
            ) : null}
            {job.projectId && props.onOpenPromptVersions ? (
              <Button onClick={() => props.onOpenPromptVersions?.(job.projectId!)} disabled={props.loading}>
                查看 Prompt 版本
              </Button>
            ) : null}
            <Button onClick={props.onClose}>关闭</Button>
          </>
        ) : null
      }
    >
      {job ? (
        <div className="job-detail-drawer">
          <section className="panel-detail-section">
            <h3>状态</h3>
            <DetailRow label="Job ID" value={job.id} />
            <DetailRow label="项目" value={props.project?.title ?? job.projectId ?? "-"} />
            <DetailRow label="状态" value={`${jobStatusLabel(job.status)} · ${job.progress}%`} />
            <DetailRow label="Batch ID" value={job.batchId ?? "-"} />
            <DetailRow label="尝试次数" value={`${job.attemptCount}/${job.maxAttempts}`} />
            <DetailRow label="计划执行" value={formatDateTime(job.scheduledAt)} />
            <DetailRow label="预计完成" value={formatDateTime(job.estimatedReadyAt)} />
            <DetailRow label="成本估算" value={job.costEstimate === null ? "-" : String(job.costEstimate)} />
            <DetailRow label="延迟" value={job.latencyMs === null ? "-" : `${job.latencyMs}ms`} />
            <DetailRow label="错误码" value={job.errorCode ?? "-"} />
            <DetailRow label="错误详情" value={job.errorMessage ?? "-"} />
          </section>

          <section className="panel-detail-section">
            <h3>Prompt</h3>
            <DetailRow label="Prompt Artifact" value={job.promptArtifactId ?? "-"} />
            <DetailRow label="复用入口" value={job.promptArtifactId ? "打开 Prompt 版本后可对比、回滚或导出模型包" : "暂无 Prompt Artifact"} />
            <pre className="panel-prompt-preview">
              {detail?.promptPreview ?? "当前历史中暂无 Prompt 内容。"}
            </pre>
          </section>

          <CreativeLineagePanel
            projectId={job.projectId}
            focus={{ id: job.id, type: "generation_job", label: `任务 ${jobStatusLabel(job.status)}` }}
            title="任务来源链路"
            emptyDescription="任务入队、资产产出、审稿或改稿后，会显示当前任务的上下游关系。"
            className="panel-detail-section"
          />

          <section className="panel-detail-section">
            <h3>Assets · {props.assets.length}</h3>
            {props.detailStatus ? <p className="status-line">{props.detailStatus}</p> : null}
            {props.assets.length > 0 ? (
              <div className="job-detail-assets">
                {props.assets.map((asset) => (
                  <figure key={asset.id} className="job-detail-asset">
                    {asset.type === "image" ? <img src={asset.uri} alt={asset.title ?? "Generated asset"} /> : null}
                    {asset.type === "video" ? <video src={asset.uri} controls /> : null}
                    <figcaption>
                      <strong>{asset.title ?? asset.id}</strong>
                      <span>{asset.mimeType ?? asset.type} · {formatBytes(asset.fileSizeBytes)}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <p className="panel-asset-empty">该任务还没有生成资产。</p>
            )}
          </section>

          <section className="panel-detail-section">
            <h3>Workflow 审计</h3>
            {props.workflowRuns.length > 0 ? (
              <div className="workflow-audit-list">
                {props.workflowRuns.map((run) => (
                  <div key={run.id} className={`workflow-audit-run ${run.status}`}>
                    <div className="workflow-audit-run-header">
                      <StatusBadge status={run.status} label={workflowStatusLabel(run.status)} />
                      <strong>{run.title ?? run.runType}</strong>
                      <small>{formatDateTime(run.startedAt)} · {run.actorType}</small>
                    </div>
                    <div className="workflow-audit-steps">
                      {(run.steps ?? []).map((step) => (
                        <div key={step.id} className={`workflow-audit-step ${step.status}`}>
                          <span>{step.stepKey}</span>
                          <strong>{workflowStatusLabel(step.status)}</strong>
                          <small>
                            {formatDateTime(step.createdAt)}
                            {step.latencyMs !== null ? ` · ${step.latencyMs}ms` : ""}
                            {step.actorId ? ` · ${step.actorId}` : ""}
                          </small>
                          {step.outputSummary ? <p>{step.outputSummary}</p> : null}
                          {step.errorMessage ? <p className="error-text">{step.errorMessage}</p> : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="panel-asset-empty">该任务暂无 workflow 审计记录。</p>
            )}
          </section>

          <FeedbackPanel
            title="任务反馈"
            target={{
              generationJobId: job.id,
              promptArtifactId: job.promptArtifactId ?? undefined
            }}
            disabled={props.loading}
            onSubmit={props.onSubmitFeedback}
          />
        </div>
      ) : null}
    </Drawer>
  );
}

function DetailRow(props: { label: string; value: string }) {
  return (
    <div className="panel-detail-row">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
    </div>
  );
}

function workflowStatusLabel(status: WorkflowRunDto["status"]) {
  const labels: Record<WorkflowRunDto["status"], string> = {
    pending: "等待中",
    running: "运行中",
    completed: "已完成",
    failed: "失败",
    cancelled: "已取消"
  };
  return labels[status] ?? status;
}
