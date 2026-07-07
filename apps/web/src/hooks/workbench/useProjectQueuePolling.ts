import { useEffect } from "react";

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
  useEffect(() => {
    if (!props.project?.id) return;
    let cancelled = false;

    async function pollGenerationJobs() {
      if (!props.project?.id) return;
      try {
        const [response, batchResponse, queueSummaryResponse] = await Promise.all([
          getJson<{ items: GenerationJobDto[] }>(`/api/projects/${props.project.id}/generation-jobs`),
          getJson<{ items: GenerationBatchDto[] }>(`/api/projects/${props.project.id}/generation-batches`),
          getJson<{ summary: QueueSummaryDto }>(`/api/projects/${props.project.id}/queue/summary`)
        ]);
        if (cancelled) return;

        props.pushJobNotifications(response.items);
        props.setGenerationJobs(response.items);
        props.setGenerationBatches(batchResponse.items);
        props.setQueueSummary(queueSummaryResponse.summary);

        const activeCount = response.items.filter((job) => isActiveJob(job)).length;
        const completedCount = response.items.filter((job) => job.status === "completed").length;
        if (completedCount > 0) await props.refreshProjectHistory(props.project.id);
        if (activeCount > 0) {
          props.setStatus(`生成队列运行中：${activeCount} 个任务等待或处理中`);
        }
      } catch {
        // Polling should not interrupt the main workflow.
      }
    }

    void pollGenerationJobs();
    const timer = window.setInterval(pollGenerationJobs, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [props.project?.id]);
}
