import type { AssetDto } from "../../types";

export type AssetStage = "draft" | "final" | "other";

export type AssetStageSummary = {
  draftCount: number;
  finalCount: number;
  confirmedDraft: AssetDto | null;
};

export type AssetWorkflowGroups = {
  draftAssets: AssetDto[];
  finalAssets: AssetDto[];
  otherAssets: AssetDto[];
  confirmedDraft: AssetDto | null;
};

export type AssetStageFilter = "all" | AssetStage;
export type AssetStatusFilter = "all" | "active" | "archived";
export type AssetFavoriteFilter = "all" | "favorite";

export type AssetFilters = {
  stage: AssetStageFilter;
  status: AssetStatusFilter;
  favorite: AssetFavoriteFilter;
  query: string;
};
