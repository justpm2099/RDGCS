import { useEffect, useRef } from "react";

import { getJson } from "../../api/http";
import type { GenerationBatchDto, GenerationJobDto, ProjectDto, QueueSummaryDto } from "../../types";
import { isActiveJob } from "../../utils";

type UseProjectQueuePollingInput = {
  project: ProjectDto | null;
  refreshProjectHistory: (projectId?: string) => Promise<void>;
  pushJobNotifications: (jobs: GenerationJobDto[]) => void;
  setGenerationJobs: (jobs: GenerationJobDto[]) => void;
  setGenerationBatches: (batches: GenerationBatchDto[]) => void;
  setQueueSummary: (summary: QueueSummaryDto) => void;
  setStatus: (value: string) => void;
};

export function useProjectQueuePolling(props: UseProjectQueuePollingInput) {
  const latestJobsRef = useRef<GenerationJobDto[]>([]);
  const latestSummaryRef = useRef<QueueSummaryDto | null>(null);

  useEffect(() => {
    if (!props.project?.id) return;
    let cancelled = false;
    let failureCount = 0;
    let timer: number | null = null;
    latestJobsRef.current = [];
    latestSummaryRef.current = null;

    function scheduleNextPoll() {
      if (cancelled) return;
      const delayMs = calculateNextPollDelay({
        failureCount,
        hidden: document.hidden,
        jobs: latestJobsRef.current,
        summary: latestSummaryRef.current
      });
      timer = window.setTimeout(pollGenerationJobs, delayMs);
    }

    async function pollGenerationJobs() {
      if (!props.project?.id) return;
      try {
        const [response, batchResponse, queueSummaryResponse] = await Promise.all([
          getJson<{ items: GenerationJobDto[] }>(`/api/projects/${props.project.id}/generation-jobs`, {
            timeoutMs: 10000
          }),
          getJson<{ items: GenerationBatchDto[] }>(`/api/projects/${props.project.id}/generation-batches`, {
            timeoutMs: 10000
          }),
          getJson<{ summary: QueueSummaryDto }>(`/api/projects/${props.project.id}/queue/summary`, {
            timeoutMs: 10000
          })
        ]);
        if (cancelled) return;

        failureCount = 0;
        props.pushJobNotifications(response.items);
        props.setGenerationJobs(response.items);
        props.setGenerationBatches(batchResponse.items);
        props.setQueueSummary(queueSummaryResponse.summary);
        latestJobsRef.current = response.items;
        latestSummaryRef.current = queueSummaryResponse.summary;

        const activeCount = response.items.filter((job) => isActiveJob(job)).length;
        const completedCount = response.items.filter((job) => job.status === "completed").length;
        if (completedCount > 0) await props.refreshProjectHistory(props.project.id);
        if (activeCount > 0) {
          props.setStatus(`生成队列运行中：${activeCount} 个任务等待或处理中`);
        }
      } catch (error) {
        if (cancelled) return;
        failureCount += 1;
        if (failureCount >= 3) {
          props.setStatus(
            error instanceof Error ? `任务轮询暂时不可用：${error.message}` : "任务轮询暂时不可用，正在降频重试"
          );
        } else {
          props.setStatus("任务轮询正在重连，已保留上一次任务数据");
        }
      } finally {
        scheduleNextPoll();
      }
    }

    void pollGenerationJobs();
    function handleVisibilityChange() {
      if (document.hidden || cancelled) return;
      if (timer !== null) window.clearTimeout(timer);
      void pollGenerationJobs();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [props.project?.id]);
}

function calculateNextPollDelay(input: {
  failureCount: number;
  hidden: boolean;
  jobs: GenerationJobDto[];
  summary: QueueSummaryDto | null;
}) {
  if (input.failureCount >= 3) return 30_000;
  if (input.hidden) return 60_000;

  const activeJobs = input.jobs.filter((job) => isActiveJob(job));
  if (activeJobs.length === 0) return 30_000;

  let delayMs = input.summary?.recommendedImagePollIntervalMs ?? 60_000;
  const imageAverageLatencyMs = input.summary?.imageAverageLatencyMs ?? null;
  const now = Date.now();
  const runningImageExpectedDelays = activeJobs
    .filter((job) => job.status === "running" && job.modality === "image" && job.startedAt && imageAverageLatencyMs)
    .map((job) => Date.parse(job.startedAt ?? "") + (imageAverageLatencyMs ?? 0) - now + 5_000)
    .filter((delay) => Number.isFinite(delay) && delay > 0);

  if (runningImageExpectedDelays.length > 0) {
    delayMs = Math.min(delayMs, Math.min(...runningImageExpectedDelays));
  }

  const nextScheduledAt = input.summary?.nextScheduledAt ? Date.parse(input.summary.nextScheduledAt) : NaN;
  if (Number.isFinite(nextScheduledAt)) {
    const untilNextScheduled = nextScheduledAt - now + 2_000;
    if (untilNextScheduled > 0) delayMs = Math.min(delayMs, untilNextScheduled);
  }

  return clampDelay(delayMs, 30_000, 300_000);
}

function clampDelay(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(value)));
}
