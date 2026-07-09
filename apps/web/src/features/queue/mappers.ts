import type { GenerationBatchDto, GenerationJobDto, PromptArtifactDto, QueueSummaryDto } from "../../types";
import {
  batchProgress,
  formatDateTime,
  generationBatchDisplayStatus,
  isActiveJob,
  isGenerationBatchPaused,
  jobStatusLabel
} from "../../utils";
import type { BatchListItemView, JobDetailView, JobListItemView, QueueMetricView } from "./types";

export function buildQueueMetrics(summary: QueueSummaryDto): QueueMetricView[] {
  return [
    {
      label: "活跃任务",
      value: String(summary.activeJobs),
      detail: `等待 ${summary.pendingJobs} · 运行 ${summary.runningJobs}`
    },
    {
      label: "已完成",
      value: String(summary.completedJobs),
      detail: `总任务 ${summary.totalJobs}`
    },
    {
      label: "失败/取消",
      value: String(summary.failedJobs + summary.cancelledJobs),
      detail: `可重试 ${summary.retryableJobs}`,
      tone: summary.retryableJobs > 0 ? "warning" : "default"
    },
    {
      label: "失败率",
      value: formatPercent(summary.failureRate),
      detail: summary.failureGroups.length > 0 ? `${summary.failureGroups.length} 类原因` : "暂无失败"
    },
    {
      label: "真实图片耗时",
      value: formatLatency(summary.imageAverageLatencyMs ?? summary.averageLatencyMs),
      detail: summary.imageLatencySampleCount > 0
        ? `P95 ${formatLatency(summary.imageP95LatencyMs)} · ${summary.imageLatencySampleCount} 样本`
        : `平均尝试 ${summary.averageAttempts}`
    },
    {
      label: "查询/间隔建议",
      value: formatLatency(summary.recommendedImagePollIntervalMs),
      detail: `单图间隔 ${formatLatency(summary.recommendedImageSpacingMs)}`
    },
    {
      label: "成本估算",
      value: formatCost(summary.costEstimate),
      detail: summary.nextScheduledAt ? `下次 ${formatDateTime(summary.nextScheduledAt)}` : "无等待任务"
    }
  ];
}

export function buildBatchListItems(batches: GenerationBatchDto[]): BatchListItemView[] {
  return batches.map((batch) => ({
    batch,
    displayStatus: isGenerationBatchPaused(batch) ? "paused" : batch.status,
    statusLabel: generationBatchDisplayStatus(batch),
    progressLabel: `进度 ${batchProgress(batch)}%`,
    detailLabel: [
      `${batch.completedJobs}/${batch.totalJobs}`,
      batch.failedJobs > 0 ? `失败 ${batch.failedJobs}` : "",
      batch.costEstimate !== null ? `预估成本 ${batch.costEstimate}` : "",
      batch.estimatedReadyAt ? `预计 ${formatDateTime(batch.estimatedReadyAt)}` : ""
    ]
      .filter(Boolean)
      .join(" · "),
    canPause: !isGenerationBatchPaused(batch) && (batch.status === "pending" || batch.status === "running"),
    canResume: isGenerationBatchPaused(batch),
    canCancel: batch.status === "pending" || batch.status === "running",
    canRetryFailed: batch.failedJobs > 0 || batch.cancelledJobs > 0
  }));
}

export function buildJobListItems(jobs: GenerationJobDto[]): JobListItemView[] {
  return jobs.map((job) => ({
    job,
    statusLabel: jobStatusLabel(job.status),
    routeLabel: `${job.providerKey} / ${job.modelKey}`,
    detailLabel: [
      `${job.progress}%`,
      `尝试 ${job.attemptCount}/${job.maxAttempts}`,
      job.estimatedReadyAt ? `预计 ${formatDateTime(job.estimatedReadyAt)}` : ""
    ]
      .filter(Boolean)
      .join(" · "),
    errorMessage: job.errorMessage,
    canCancel: isActiveJob(job),
    canRetry: isRetryableJob(job),
    completedAssetLabel: job.status === "completed" ? `${job.resultAssetCount} 个资产` : null
  }));
}

export function buildJobDetailView(
  job: GenerationJobDto,
  prompt: PromptArtifactDto | null
): JobDetailView {
  return {
    job,
    promptPreview: prompt?.positivePrompt ?? readPromptFromJob(job) ?? "当前历史中暂无 Prompt 内容。"
  };
}

export function isRetryableJob(job: GenerationJobDto) {
  return job.status === "failed" || job.status === "cancelled";
}

export function formatLatency(value: number | null) {
  if (value === null) return "-";
  if (value < 1000) return `${value}ms`;
  return `${(value / 1000).toFixed(1)}s`;
}

export function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

export function formatCost(value: number) {
  if (!value) return "$0.00";
  return `$${value.toFixed(2)}`;
}

function readPromptFromJob(job: GenerationJobDto) {
  const prompt = isRecord(job.requestPayload.prompt) ? job.requestPayload.prompt : null;
  if (!prompt) return null;
  const positive = prompt.positivePrompt ?? prompt.positive_prompt ?? prompt.prompt;
  return typeof positive === "string" ? positive : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
