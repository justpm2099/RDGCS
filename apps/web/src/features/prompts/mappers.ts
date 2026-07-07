import type { PromptArtifactDto, PromptComparisonDto } from "../../types";
import type { PromptComparisonViewModel, PromptHistoryItemView } from "./types";

export function buildPromptHistoryItems(input: {
  promptHistory: PromptArtifactDto[];
  currentPromptId: string | null;
}): PromptHistoryItemView[] {
  return input.promptHistory.map((artifact) => ({
    artifact,
    isActive: artifact.id === input.currentPromptId,
    versionLabel: `v${artifact.version}`,
    title: artifact.title ?? "Image Prompt",
    routeLabel: `${artifact.targetProvider ?? "-"} / ${artifact.targetModel ?? "-"}`
  }));
}

export function buildPromptComparisonViewModel(
  comparison: PromptComparisonDto
): PromptComparisonViewModel {
  const positivePrompt = comparison.fields.positivePrompt;
  const negativePrompt = comparison.fields.negativePrompt;
  const parameters = comparison.fields.parameters;

  return {
    title: `版本对比：当前 v${comparison.base.version} / 目标 v${comparison.target.version}`,
    hasChanges: positivePrompt.changed || negativePrompt.changed || parameters.changed,
    positivePrompt,
    negativePrompt,
    parameters: {
      changed: parameters.changed,
      statusLabel: parameters.changed ? "有变化" : "无变化",
      base: parameters.base,
      target: parameters.target
    }
  };
}
