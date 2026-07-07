import type {
  BatchAssetGroup,
  ComicPanelDto,
  GenerationBatchDto,
  PromptArtifactDto
} from "../../types";

export type ComicCostEstimate = {
  total: number;
  perImage: number;
  currency: string;
  quality: string;
};

export type ComicCharacterSummary = {
  name: string;
  description: string;
  traits: string[];
  wardrobe: string[];
  colorPalette: string[];
  consistencyNotes: string[];
  forbiddenChanges: string[];
};

export type ComicWorkspaceSummary = {
  basePromptLabel: string;
  storyboardCount: number;
  latestBatch: GenerationBatchDto | null;
  latestBatchGroup: BatchAssetGroup | null;
  activeJobCount: number;
  failedPanelCount: number;
  completedPanelCount: number;
  totalPanelCount: number;
  assetCount: number;
  routeLabel: string;
  modeLabel: string;
  retryLabel: string;
};

export type ComicBatchPayloadInput = {
  promptArtifact: PromptArtifactDto;
  name: string;
  storyline: string;
  panelCount: number;
  panels: ComicPanelDto[];
  includePanels: boolean;
  characterName: string;
  characterDescription: string;
  characterAgeIdentity: string;
  characterFacialFeatures: string;
  characterHairstyle: string;
  characterWardrobe: string;
  characterColorPalette: string;
  characterBodyType: string;
  characterExpression: string;
  characterConsistencyNotes: string;
  characterForbiddenChanges: string;
  characterId?: string | null;
  characterVersionId?: string | null;
};

export type ComicBatchPayload = {
  basePromptArtifactId: string;
  name: string;
  storyline: string;
  panelCount: number;
  panels?: ComicPanelDto[];
  character: {
    characterId?: string;
    characterVersionId?: string;
    name: string;
    description: string;
    ageIdentity?: string;
    facialFeatures: string[];
    hairstyle?: string;
    visualTraits: string[];
    consistencyNotes: string[];
    wardrobe: string[];
    colorPalette: string[];
    bodyType?: string;
    expression?: string;
    forbiddenChanges: string[];
  };
  route: "image";
  mode: "draft";
  quality: "low";
  priority: number;
  maxAttempts: number;
  metadata: {
    source: string;
    storyboardEdited: boolean;
  };
};
