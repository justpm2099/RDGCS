import type { AssetDto, GenerationBatchDto, GenerationJobDto } from "./types";

export function upsertById<T extends { id: string }>(items: T[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export function formatBytes(value: number | null) {
  if (!value) return "size -";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(2)} MB`;
}

export function assetStatusLabel(asset: AssetDto) {
  if (asset.status === "archived") return asset.isFavorite ? "已归档 · 已收藏" : "已归档";
  if (asset.isFavorite) return "已确认/收藏";
  return "未确认";
}

export function isActiveJob(job: GenerationJobDto) {
  return job.status === "pending" || job.status === "running";
}

export function jobStatusLabel(status: GenerationJobDto["status"]) {
  const labels: Record<GenerationJobDto["status"], string> = {
    pending: "等待中",
    running: "生成中",
    completed: "已完成",
    failed: "失败",
    cancelled: "已取消"
  };
  return labels[status];
}

export function batchStatusLabel(status: GenerationBatchDto["status"]) {
  const labels: Record<GenerationBatchDto["status"], string> = {
    pending: "等待中",
    running: "生成中",
    completed: "已完成",
    failed: "有失败",
    cancelled: "已取消"
  };
  return labels[status];
}

export function isGenerationBatchPaused(batch: GenerationBatchDto) {
  const queueControl = isRecord(batch.metadata.queueControl) ? batch.metadata.queueControl : null;
  return queueControl?.paused === true;
}

export function generationBatchDisplayStatus(batch: GenerationBatchDto) {
  return isGenerationBatchPaused(batch) ? "已暂停" : batchStatusLabel(batch.status);
}

export function batchProgress(batch: GenerationBatchDto) {
  if (batch.totalJobs <= 0) return 0;
  return Math.round(((batch.completedJobs + batch.failedJobs + batch.cancelledJobs) / batch.totalJobs) * 100);
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(new Date(value));
}

export function splitCommaValues(value: string) {
  return value
    .split(/[,，、\n]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 12);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
