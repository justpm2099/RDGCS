import type { AssetDto, BatchAssetGroup, ComicPanelDto, GenerationBatchDto, GenerationJobDto } from "../../types";

export function normalizeComicPanels(panels: ComicPanelDto[]) {
  return panels.map((panel, index) => ({
    ...panel,
    panelId: panel.panelId || `panel-${index + 1}`,
    order: index + 1,
    storyBeat: panel.storyBeat.trim() || `第 ${index + 1} 格故事节拍`,
    scene: panel.scene?.trim() || undefined,
    action: panel.action?.trim() || undefined,
    camera: panel.camera?.trim() || undefined,
    composition: panel.composition?.trim() || undefined,
    lighting: panel.lighting?.trim() || undefined,
    dialogue: panel.dialogue?.trim() || undefined,
    extraPrompt: panel.extraPrompt?.trim() || undefined
  }));
}

export function resequenceComicPanels(panels: ComicPanelDto[]) {
  return panels.map((panel, index) => ({
    ...panel,
    panelId: `panel-${index + 1}`,
    order: index + 1
  }));
}

export function buildBatchAssetGroups(
  batches: GenerationBatchDto[],
  jobs: GenerationJobDto[],
  assets: AssetDto[]
): BatchAssetGroup[] {
  const assetsByJob = new Map<string, AssetDto[]>();
  for (const asset of assets) {
    if (!asset.generationJobId) continue;
    const current = assetsByJob.get(asset.generationJobId) ?? [];
    current.push(asset);
    assetsByJob.set(asset.generationJobId, current);
  }

  return batches
    .map((batch) => {
      const panels = jobs
        .filter((job) => job.batchId === batch.id)
        .map((job, index) => ({
          job,
          ...getJobPanelMeta(job, index),
          assets: assetsByJob.get(job.id) ?? []
        }))
        .sort((left, right) => left.order - right.order);

      return {
        batch,
        panels,
        completedPanels: panels.filter((panel) => panel.assets.length > 0).length
      };
    })
    .filter((group) => group.panels.length > 0);
}

function getJobPanelMeta(job: GenerationJobDto, index: number) {
  const parameters = readJobPromptParameters(job);
  const order = numberFromUnknown(parameters.panel_order) ?? index + 1;

  return {
    order,
    panelId: stringFromUnknown(parameters.panel_id) ?? `panel-${order}`,
    storyBeat: stringFromUnknown(parameters.story_beat) ?? `第 ${order} 格`
  };
}

function readJobPromptParameters(job: GenerationJobDto) {
  const prompt = isRecord(job.requestPayload.prompt) ? job.requestPayload.prompt : {};
  return isRecord(prompt.parameters) ? prompt.parameters : {};
}

function numberFromUnknown(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function stringFromUnknown(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
