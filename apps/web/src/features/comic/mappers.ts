import type {
  BatchAssetGroup,
  ComicPanelDto,
  GenerationBatchDto,
  GenerationJobDto,
  PromptArtifactDto
} from "../../types";
import { batchStatusLabel, isActiveJob, splitCommaValues } from "../../utils";
import { normalizeComicPanels } from "./panelUtils";
import type {
  ComicBatchPayload,
  ComicBatchPayloadInput,
  ComicCharacterSummary,
  ComicWorkspaceSummary
} from "./types";

export function buildComicWorkspaceSummary(input: {
  promptArtifact: PromptArtifactDto | null;
  comicStoryboard: ComicPanelDto[];
  generationBatches: GenerationBatchDto[];
  generationJobs: GenerationJobDto[];
  batchAssetGroups: BatchAssetGroup[];
}): ComicWorkspaceSummary {
  const comicBatches = input.generationBatches.filter(isComicBatch);
  const latestBatch = sortLatestBatches(comicBatches)[0] ?? null;
  const latestBatchGroup = latestBatch
    ? input.batchAssetGroups.find((group) => group.batch.id === latestBatch.id) ?? null
    : null;
  const latestJobs = latestBatch
    ? input.generationJobs.filter((job) => job.batchId === latestBatch.id)
    : [];
  const panels = latestBatchGroup?.panels ?? [];

  return {
    basePromptLabel: input.promptArtifact ? `Prompt v${input.promptArtifact.version}` : "未编译图片 Prompt",
    storyboardCount: input.comicStoryboard.length,
    latestBatch,
    latestBatchGroup,
    activeJobCount: latestJobs.filter(isActiveJob).length,
    failedPanelCount: latestJobs.filter((job) => job.status === "failed" || job.status === "cancelled").length,
    completedPanelCount: panels.filter((panel) => panel.assets.length > 0).length,
    totalPanelCount: panels.length || input.comicStoryboard.length,
    assetCount: panels.reduce((sum, panel) => sum + panel.assets.length, 0),
    routeLabel: "image / draft",
    modeLabel: "草图模式 · low quality",
    retryLabel: "失败自动重试 2 次"
  };
}

export function buildComicCharacterSummary(input: {
  name: string;
  description: string;
  ageIdentity: string;
  facialFeatures: string;
  hairstyle: string;
  wardrobe: string;
  colorPalette: string;
  bodyType: string;
  expression: string;
  consistencyNotes: string;
  forbiddenChanges: string;
}): ComicCharacterSummary {
  const facialFeatures = splitCommaValues(input.facialFeatures);
  const visualTraits = [
    input.ageIdentity.trim(),
    ...facialFeatures,
    input.hairstyle.trim(),
    input.bodyType.trim(),
    input.expression.trim()
  ].filter(Boolean);
  const wardrobe = splitCommaValues(input.wardrobe);
  const colorPalette = splitCommaValues(input.colorPalette);
  const consistencyNotes = splitCommaValues(input.consistencyNotes);
  const forbiddenChanges = splitCommaValues(input.forbiddenChanges);
  const descriptionParts = [
    input.description.trim(),
    input.ageIdentity.trim(),
    facialFeatures.length > 0 ? `面部特征：${facialFeatures.join("，")}` : "",
    input.hairstyle.trim() ? `发型：${input.hairstyle.trim()}` : "",
    wardrobe.length > 0 ? `服装：${wardrobe.join("，")}` : "",
    colorPalette.length > 0 ? `色板：${colorPalette.join("，")}` : "",
    input.bodyType.trim() ? `体型：${input.bodyType.trim()}` : "",
    input.expression.trim() ? `表情基调：${input.expression.trim()}` : ""
  ].filter(Boolean);

  return {
    name: input.name.trim() || "主角",
    description: descriptionParts.join("；") || "尚未填写角色设定",
    traits: visualTraits.slice(0, 8),
    wardrobe,
    colorPalette,
    consistencyNotes: consistencyNotes.length > 0 ? consistencyNotes : ["same face", "same hairstyle", "same outfit"],
    forbiddenChanges
  };
}

export function buildComicBatchPayload(input: ComicBatchPayloadInput): ComicBatchPayload {
  const character = buildComicCharacterSummary({
    name: input.characterName,
    description: input.characterDescription,
    ageIdentity: input.characterAgeIdentity,
    facialFeatures: input.characterFacialFeatures,
    hairstyle: input.characterHairstyle,
    wardrobe: input.characterWardrobe,
    colorPalette: input.characterColorPalette,
    bodyType: input.characterBodyType,
    expression: input.characterExpression,
    consistencyNotes: input.characterConsistencyNotes,
    forbiddenChanges: input.characterForbiddenChanges
  });

  return {
    basePromptArtifactId: input.promptArtifact.id,
    name: input.name,
    storyline: input.storyline,
    panelCount: input.panelCount,
    panels: input.includePanels ? normalizeComicPanels(input.panels) : undefined,
    character: {
      name: character.name,
      description: character.description,
      visualTraits: character.traits,
      wardrobe: character.wardrobe,
      colorPalette: character.colorPalette,
      ageIdentity: input.characterAgeIdentity.trim() || undefined,
      facialFeatures: splitCommaValues(input.characterFacialFeatures),
      hairstyle: input.characterHairstyle.trim() || undefined,
      bodyType: input.characterBodyType.trim() || undefined,
      expression: input.characterExpression.trim() || undefined,
      consistencyNotes: character.consistencyNotes,
      forbiddenChanges: character.forbiddenChanges,
      characterId: input.characterId ?? undefined,
      characterVersionId: input.characterVersionId ?? undefined
    },
    route: "image",
    mode: "draft",
    quality: "low",
    priority: 10,
    maxAttempts: 2,
    metadata: {
      source: "web-workbench",
      storyboardEdited: input.includePanels
    }
  };
}

export function comicBatchStatusText(batch: GenerationBatchDto | null) {
  if (!batch) return "尚未创建 Batch";
  return `${batchStatusLabel(batch.status)} · ${batch.completedJobs}/${batch.totalJobs}`;
}

function isComicBatch(batch: GenerationBatchDto) {
  return batch.metadata.template === "comic_image_batch";
}

function sortLatestBatches(batches: GenerationBatchDto[]) {
  return batches.slice().sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
}
