import type { IntentAnalysis } from "@rdgcs/core";

import type { AssetDto, GenerationJobDto, PromptArtifactDto, TagSetDto } from "../../types";

export type ImageWorkflowStepStatus = "done" | "active" | "pending";

export type ImageWorkflowStep = {
  key: "intent" | "tags" | "prompt" | "draft" | "final";
  label: string;
  detail: string;
  status: ImageWorkflowStepStatus;
};

export type ImageWorkflowInput = {
  analysis: IntentAnalysis | null;
  tagSet: TagSetDto | null;
  promptArtifact: PromptArtifactDto | null;
  assetGallery: AssetDto[];
  confirmedAssetId: string | null;
  activeJobCount: number;
};

export type TagDraftSummary = {
  fieldCount: number;
  tagCount: number;
  missingCount: number;
  preview: Array<{
    category: string;
    values: string[];
  }>;
};

export type ImageGenerationStatusCard = {
  id: string;
  status: GenerationJobDto["status"];
  statusLabel: string;
  providerLabel: string;
  modeLabel: string;
  attemptLabel: string;
  nextActionLabel: string;
  progressLabel: string;
  errorTitle: string;
  errorMessage: string | null;
  canRetry: boolean;
  canCancel: boolean;
};

export type ImageGenerationStatusSummary = {
  failedCount: number;
  activeCount: number;
  retryableCount: number;
  cards: ImageGenerationStatusCard[];
};
