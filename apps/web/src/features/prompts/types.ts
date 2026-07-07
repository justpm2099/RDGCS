import type {
  CreateFeedbackInput,
  FeedbackDto,
  PromptArtifactDto,
  PromptComparisonDto,
  PromptComparisonField,
  PromptTextDiff
} from "../../types";
import type { PromptExportFormat } from "./exportPrompt";

export type PromptHistoryItemView = {
  artifact: PromptArtifactDto;
  isActive: boolean;
  versionLabel: string;
  title: string;
  routeLabel: string;
};

export type PromptComparisonViewModel = {
  title: string;
  hasChanges: boolean;
  positivePrompt: PromptTextDiff;
  negativePrompt: PromptTextDiff;
  parameters: {
    changed: boolean;
    statusLabel: string;
    base: string;
    target: string;
  };
};

export type PromptHistoryPanelProps = {
  loading: boolean;
  projectId: string | null;
  promptHistory: PromptArtifactDto[];
  currentPromptId: string | null;
  promptComparison: PromptComparisonDto | null;
  onSelectPrompt: (artifact: PromptArtifactDto) => void;
  onExportPromptArtifact: (artifact: PromptArtifactDto, format: PromptExportFormat) => Promise<void>;
  onSubmitFeedback: (input: CreateFeedbackInput) => Promise<FeedbackDto>;
  onComparePromptVersion: (targetPromptArtifactId: string) => Promise<void>;
  onRollbackPromptVersion: (target: PromptArtifactDto) => Promise<void>;
  onAdoptPromptComparisonField: (field: PromptComparisonField) => void;
  onOpenImageEditor: () => void;
};
