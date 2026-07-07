import type { AssetDto, GenerationJobDto } from "../../types";
import { formatDateTime, isActiveJob, jobStatusLabel } from "../../utils";
import { summarizeAssetStages } from "../assets/mappers";
import type {
  ImageGenerationStatusCard,
  ImageGenerationStatusSummary,
  ImageWorkflowInput,
  ImageWorkflowStep,
  TagDraftSummary
} from "./types";

export function buildImageWorkflowSteps(input: ImageWorkflowInput): ImageWorkflowStep[] {
  const assetSummary = summarizeAssetStages(input.assetGallery, input.confirmedAssetId);
  const hasPrompt = Boolean(input.promptArtifact);
  const hasConfirmedTags = Boolean(input.tagSet?.confirmedByUser);
  const hasActiveGeneration = input.activeJobCount > 0;

  return [
    {
      key: "intent",
      label: "需求解析",
      detail: input.analysis?.intent_summary ?? "等待 AI 解析自然语言需求",
      status: input.analysis ? "done" : "active"
    },
    {
      key: "tags",
      label: "标签确认",
      detail: hasConfirmedTags ? `标签 v${input.tagSet?.version} 已确认` : "确认标签后才能编译 Prompt",
      status: hasConfirmedTags ? "done" : input.analysis ? "active" : "pending"
    },
    {
      key: "prompt",
      label: "Prompt",
      detail: hasPrompt ? `Prompt v${input.promptArtifact?.version} 已就绪` : "等待编译图片 Prompt",
      status: hasPrompt ? "done" : hasConfirmedTags ? "active" : "pending"
    },
    {
      key: "draft",
      label: "草图",
      detail: assetSummary.confirmedDraft
        ? "已有确认草图"
        : assetSummary.draftCount > 0
          ? `${assetSummary.draftCount} 张草图待确认`
          : hasActiveGeneration
            ? "生成任务处理中"
            : "生成草图用于确认方向",
      status: assetSummary.confirmedDraft ? "done" : hasPrompt ? "active" : "pending"
    },
    {
      key: "final",
      label: "高清图",
      detail: assetSummary.finalCount > 0 ? `${assetSummary.finalCount} 张高清图` : "基于确认草图生成正式图",
      status: assetSummary.finalCount > 0 ? "done" : assetSummary.confirmedDraft ? "active" : "pending"
    }
  ];
}

export function summarizeTagDraft(
  tagDraft: Record<string, string[]>,
  missingFields: string[] = []
): TagDraftSummary {
  const entries = Object.entries(tagDraft);

  return {
    fieldCount: entries.length,
    tagCount: entries.reduce((sum, [, values]) => sum + values.length, 0),
    missingCount: missingFields.length,
    preview: entries.slice(0, 6).map(([category, values]) => ({
      category,
      values: values.slice(0, 4)
    }))
  };
}

export function buildImageGenerationStatusSummary(jobs: GenerationJobDto[]): ImageGenerationStatusSummary {
  const imageJobs = jobs.filter((job) => job.modality === "image");
  const statusJobs = imageJobs
    .filter((job) => isActiveJob(job) || isRetryableJob(job))
    .sort(compareImageJobs)
    .slice(0, 6);

  return {
    failedCount: imageJobs.filter((job) => job.status === "failed").length,
    activeCount: imageJobs.filter(isActiveJob).length,
    retryableCount: imageJobs.filter(isRetryableJob).length,
    cards: statusJobs.map(toStatusCard)
  };
}

function toStatusCard(job: GenerationJobDto): ImageGenerationStatusCard {
  const errorCode = job.errorCode?.trim();
  const errorMessage = job.errorMessage?.trim() || null;

  return {
    id: job.id,
    status: job.status,
    statusLabel: jobStatusLabel(job.status),
    providerLabel: `${job.providerKey} / ${job.modelKey}`,
    modeLabel: imageJobModeLabel(job),
    attemptLabel: `${job.attemptCount}/${job.maxAttempts}`,
    nextActionLabel: nextActionLabel(job),
    progressLabel: `${job.progress}%`,
    errorTitle: errorCode ? `Provider 错误：${errorCode}` : "Provider 错误",
    errorMessage,
    canRetry: isRetryableJob(job),
    canCancel: isActiveJob(job)
  };
}

function compareImageJobs(left: GenerationJobDto, right: GenerationJobDto) {
  const severity = (job: GenerationJobDto) => {
    if (job.status === "failed") return 0;
    if (job.status === "cancelled") return 1;
    if (job.status === "running") return 2;
    return 3;
  };

  const severityDiff = severity(left) - severity(right);
  if (severityDiff !== 0) return severityDiff;
  return Date.parse(right.updatedAt) - Date.parse(left.updatedAt);
}

function isRetryableJob(job: GenerationJobDto) {
  return job.status === "failed" || job.status === "cancelled";
}

function nextActionLabel(job: GenerationJobDto) {
  if (job.status === "failed" || job.status === "cancelled") {
    if (job.scheduledAt && Date.parse(job.scheduledAt) > Date.now()) {
      return `下次重试 ${formatDateTime(job.scheduledAt)}`;
    }
    return "可立即重试";
  }

  if (job.status === "pending") {
    if (job.scheduledAt) return `计划执行 ${formatDateTime(job.scheduledAt)}`;
    return "等待队列调度";
  }

  if (job.status === "running") {
    if (job.estimatedReadyAt) return `预计完成 ${formatDateTime(job.estimatedReadyAt)}`;
    return "模型生成中";
  }

  return job.estimatedReadyAt ? `预计完成 ${formatDateTime(job.estimatedReadyAt)}` : "-";
}

function imageJobModeLabel(job: GenerationJobDto) {
  const mode = readMode(job);
  if (mode === "draft" || mode === "intent") return "草图/意向图";
  if (mode === "final" || mode === "standard") return "高清图";
  return "图片生成";
}

function readMode(job: GenerationJobDto) {
  const generationRequest = isRecord(job.requestPayload.generationRequest)
    ? job.requestPayload.generationRequest
    : {};
  const mode = generationRequest.mode ?? job.requestPayload.mode;
  return typeof mode === "string" ? mode : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
