import type {
  AssetDto,
  CreateFeedbackInput,
  FeedbackDto,
  GenerationBatchDto,
  GenerationJobDto,
  ProjectDto,
  PromptArtifactDto,
  QueueSummaryDto
} from "../../types";

export type QueueMetricView = {
  label: string;
  value: string;
  detail: string;
  tone?: "default" | "warning";
};

export type BatchListItemView = {
  batch: GenerationBatchDto;
  displayStatus: GenerationBatchDto["status"] | "paused";
  statusLabel: string;
  progressLabel: string;
  detailLabel: string;
  canPause: boolean;
  canResume: boolean;
  canCancel: boolean;
  canRetryFailed: boolean;
};

export type JobListItemView = {
  job: GenerationJobDto;
  statusLabel: string;
  routeLabel: string;
  detailLabel: string;
  errorMessage: string | null;
  canCancel: boolean;
  canRetry: boolean;
  completedAssetLabel: string | null;
};

export type JobDetailView = {
  job: GenerationJobDto;
  promptPreview: string;
};

export type QueueSummaryPanelProps = {
  summary: QueueSummaryDto | null;
  loading: boolean;
  hasProject: boolean;
  onRefresh: () => Promise<void>;
};

export type BatchListPanelProps = {
  batches: GenerationBatchDto[];
  loading: boolean;
  hasProject: boolean;
  onRefresh: () => Promise<void>;
  onCancelBatch: (batchId: string) => Promise<void>;
  onPauseBatch: (batchId: string) => Promise<void>;
  onResumeBatch: (batchId: string) => Promise<void>;
  onRetryFailedJobs: (batchId: string) => Promise<void>;
};

export type JobQueuePanelProps = {
  jobs: GenerationJobDto[];
  assets: AssetDto[];
  prompts: PromptArtifactDto[];
  projects?: ProjectDto[];
  loading: boolean;
  hasProject: boolean;
  onRefresh: () => Promise<void>;
  onCancelJob: (jobId: string) => Promise<void>;
  onRetryJob: (jobId: string) => Promise<void>;
  onSubmitFeedback: (input: CreateFeedbackInput) => Promise<FeedbackDto>;
  onOpenProject?: (projectId: string) => Promise<void>;
  onOpenPromptVersions?: (projectId: string) => Promise<void>;
};
