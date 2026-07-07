import type { AssetDto } from "../../types";
import type { AssetFilters, AssetStage, AssetStageSummary, AssetWorkflowGroups } from "./types";

export function buildAssetWorkflowGroups(
  assets: AssetDto[],
  confirmedAssetId: string | null
): AssetWorkflowGroups {
  const sorted = assets.slice().sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
  const draftAssets = sortCurrentFirst(sorted.filter(isDraftAsset), confirmedAssetId);
  const finalAssets = sorted.filter(isFinalAsset);
  const otherAssets = sorted.filter((asset) => !isDraftAsset(asset) && !isFinalAsset(asset));

  return {
    draftAssets,
    finalAssets,
    otherAssets,
    confirmedDraft: draftAssets.find((asset) => asset.id === confirmedAssetId) ?? null
  };
}

export function summarizeAssetStages(assets: AssetDto[], confirmedAssetId: string | null): AssetStageSummary {
  const groups = buildAssetWorkflowGroups(assets, confirmedAssetId);

  return {
    draftCount: groups.draftAssets.length,
    finalCount: groups.finalAssets.length,
    confirmedDraft: groups.confirmedDraft
  };
}

export function assetStage(asset: AssetDto): AssetStage {
  if (isDraftAsset(asset)) return "draft";
  if (isFinalAsset(asset)) return "final";
  return "other";
}

export function assetStageLabel(asset: AssetDto) {
  const stage = assetStage(asset);
  if (stage === "draft") return "草图/意向图";
  if (stage === "final") return "高清图";
  return "其他资产";
}

export function isDraftAsset(asset: AssetDto) {
  const mode = assetGenerationMode(asset);
  return mode === "draft" || mode === "intent";
}

export function isFinalAsset(asset: AssetDto) {
  const mode = assetGenerationMode(asset);
  return mode === "final" || mode === "standard";
}

export function assetGenerationMode(asset: AssetDto) {
  return String(asset.metadata.generationMode ?? "");
}

export function filterAssets(assets: AssetDto[], filters: AssetFilters) {
  const query = filters.query.trim().toLowerCase();
  return assets.filter((asset) => {
    if (filters.stage !== "all" && assetStage(asset) !== filters.stage) return false;
    if (filters.status !== "all" && asset.status !== filters.status) return false;
    if (filters.favorite === "favorite" && !asset.isFavorite) return false;
    if (query && !assetSearchText(asset).includes(query)) return false;
    return true;
  });
}

function sortCurrentFirst(assets: AssetDto[], confirmedAssetId: string | null) {
  if (!confirmedAssetId) return assets;
  return assets.slice().sort((left, right) => {
    if (left.id === confirmedAssetId) return -1;
    if (right.id === confirmedAssetId) return 1;
    return Date.parse(right.createdAt) - Date.parse(left.createdAt);
  });
}

function assetSearchText(asset: AssetDto) {
  return [
    asset.id,
    asset.title,
    asset.type,
    asset.status,
    asset.generationJobId,
    asset.promptArtifactId,
    asset.mimeType,
    JSON.stringify(asset.metadata)
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}
