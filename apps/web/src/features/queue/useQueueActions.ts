import type { Dispatch, SetStateAction } from "react";

import { getJson, postJson } from "../../api/http";
import type {
  AssetDto,
  GenerationBatchDto,
  GenerationJobDto,
  ProjectDto,
  PromptArtifactDto,
  QueueSummaryDto
} from "../../types";
import { upsertById } from "../../utils";

type SetState<T> = Dispatch<SetStateAction<T>>;

export function useQueueActions(input: {
  project: ProjectDto | null;
  generationJobs: GenerationJobDto[];
  setProjectAssets: SetState<AssetDto[]>;
  setPromptHistory: SetState<PromptArtifactDto[]>;
  setGenerationJobs: SetState<GenerationJobDto[]>;
  setGenerationBatches: SetState<GenerationBatchDto[]>;
  setQueueSummary: SetState<QueueSummaryDto | null>;
  setLoading: SetState<boolean>;
  setStatus: SetState<string>;
}) {
  async function refreshProjectHistory(projectId = input.project?.id) {
    if (!projectId) return;
    const [assetsResponse, promptsResponse, jobsResponse, batchesResponse, queueSummaryResponse] = await Promise.all([
      getJson<{ items: AssetDto[] }>(`/api/projects/${projectId}/assets`),
      getJson<{ items: PromptArtifactDto[] }>(`/api/projects/${projectId}/prompts`),
      getJson<{ items: GenerationJobDto[] }>(`/api/projects/${projectId}/generation-jobs`),
      getJson<{ items: GenerationBatchDto[] }>(`/api/projects/${projectId}/generation-batches`),
      getJson<{ summary: QueueSummaryDto }>(`/api/projects/${projectId}/queue/summary`)
    ]);
    input.setProjectAssets(assetsResponse.items);
    input.setPromptHistory(promptsResponse.items);
    input.setGenerationJobs(jobsResponse.items);
    input.setGenerationBatches(batchesResponse.items);
    input.setQueueSummary(queueSummaryResponse.summary);
  }

  async function cancelQueuedJob(jobId: string) {
    input.setLoading(true);
    input.setStatus("正在取消生成任务...");

    try {
      const response = await postJson<{ generationJob: GenerationJobDto }>(
        `/api/generation-jobs/${jobId}/cancel`,
        {}
      );
      input.setGenerationJobs((current) =>
        current.map((job) => (job.id === response.generationJob.id ? response.generationJob : job))
      );
      input.setStatus("生成任务已取消");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "生成任务取消失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function retryQueuedJob(jobId: string) {
    input.setLoading(true);
    input.setStatus("正在重新排队失败任务...");

    try {
      const response = await postJson<{ generationJob: GenerationJobDto }>(
        `/api/generation-jobs/${jobId}/retry`,
        {}
      );
      input.setGenerationJobs((current) =>
        current.map((job) => (job.id === response.generationJob.id ? response.generationJob : job))
      );
      input.setStatus("失败任务已重新入队");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "失败任务重试失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function cancelGenerationBatch(batchId: string) {
    input.setLoading(true);
    input.setStatus("正在取消 Batch...");

    try {
      const response = await postJson<{ batch: GenerationBatchDto }>(`/api/generation-batches/${batchId}/cancel`, {});
      input.setGenerationBatches((current) =>
        current.map((batch) => (batch.id === response.batch.id ? response.batch : batch))
      );
      await refreshProjectHistory();
      input.setStatus("Batch 已取消，未完成任务已停止");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "Batch 取消失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function pauseGenerationBatch(batchId: string) {
    input.setLoading(true);
    input.setStatus("正在暂停 Batch 的等待任务...");

    try {
      const response = await postJson<{ batch: GenerationBatchDto }>(`/api/generation-batches/${batchId}/pause`, {});
      input.setGenerationBatches((current) =>
        current.map((batch) => (batch.id === response.batch.id ? response.batch : batch))
      );
      await refreshProjectHistory();
      input.setStatus("Batch 已暂停，正在运行的任务不会被强行中断");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "Batch 暂停失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function resumeGenerationBatch(batchId: string) {
    input.setLoading(true);
    input.setStatus("正在恢复 Batch 的等待任务...");

    try {
      const response = await postJson<{ batch: GenerationBatchDto }>(`/api/generation-batches/${batchId}/resume`, {});
      input.setGenerationBatches((current) =>
        current.map((batch) => (batch.id === response.batch.id ? response.batch : batch))
      );
      await refreshProjectHistory();
      input.setStatus("Batch 已恢复，等待任务将继续进入队列");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "Batch 恢复失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function retryBatchFailedJobs(batchId: string) {
    const retryableJobs = input.generationJobs.filter(
      (job) => job.batchId === batchId && (job.status === "failed" || job.status === "cancelled")
    );
    if (retryableJobs.length === 0) {
      input.setStatus("当前 Batch 没有可重试的失败项");
      return;
    }

    input.setLoading(true);
    input.setStatus(`正在重试 ${retryableJobs.length} 个失败 panel...`);

    try {
      const responses = await Promise.all(
        retryableJobs.map((job) =>
          postJson<{ generationJob: GenerationJobDto }>(`/api/generation-jobs/${job.id}/retry`, {})
        )
      );
      const jobs = responses.map((response) => response.generationJob);
      input.setGenerationJobs((current) => upsertById([...jobs, ...current]));
      await refreshProjectHistory();
      input.setStatus(`已重新入队 ${jobs.length} 个失败 panel`);
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "失败 panel 批量重试失败");
    } finally {
      input.setLoading(false);
    }
  }

  return {
    refreshProjectHistory,
    cancelQueuedJob,
    retryQueuedJob,
    cancelGenerationBatch,
    pauseGenerationBatch,
    resumeGenerationBatch,
    retryBatchFailedJobs
  };
}
