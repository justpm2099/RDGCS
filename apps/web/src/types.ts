import type { Dispatch, SetStateAction } from "react";
import type {
  CreativeBackground,
  CreativeDetailMatrix,
  CreativeProfile,
  CreativeVisualRole,
  IntentAnalysis
} from "@rdgcs/core";

export type ProjectDto = {
  id: string;
  type: "image" | "video" | "short_drama";
  title: string;
  description?: string | null;
  status?: string;
  metadata?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
};

export type IntentSessionDto = {
  id: string;
  projectId: string;
  rawInput: string;
};

export type TagSetDto = {
  id: string;
  projectId: string;
  intentSessionId: string | null;
  version: number;
  name: string | null;
  tags: Record<string, string[]>;
  missingFields: string[];
  confirmedByUser: boolean;
};

export type PromptArtifactDto = {
  id: string;
  projectId?: string;
  title: string | null;
  version: number;
  tagSetId: string | null;
  targetProvider: string | null;
  targetModel: string | null;
  positivePrompt: string | null;
  negativePrompt: string | null;
  parameters: Record<string, unknown>;
  promptJson: Record<string, unknown>;
  createdAt: string;
};

export type PromptComparisonDto = {
  base: PromptVersionSummary;
  target: PromptVersionSummary;
  fields: {
    positivePrompt: PromptTextDiff;
    negativePrompt: PromptTextDiff;
    parameters: {
      changed: boolean;
      base: string;
      target: string;
    };
  };
};

export type PromptComparisonField = "positivePrompt" | "negativePrompt" | "parameters" | "all";

export type PromptVersionSummary = {
  id: string;
  version: number;
  title: string | null;
  targetProvider: string | null;
  targetModel: string | null;
  createdAt: string;
};

export type PromptTextDiff = {
  changed: boolean;
  base: string;
  target: string;
  baseLength: number;
  targetLength: number;
  addedTerms: string[];
  removedTerms: string[];
};

export type AiRouteDto = {
  routeKey: string;
  providerKey: string;
  modelKey: string;
  modality: string;
  defaultParameters: Record<string, unknown>;
};

export type AiProviderDto = {
  providerKey: string;
  apiKeyConfigured: boolean;
  displayName: string;
  baseUrl: string;
  wireApi: string;
  capabilities: Record<string, boolean>;
  metadata: Record<string, unknown>;
};

export type AiCostConfigDto = {
  currency: string;
  image: {
    low: number;
    medium: number;
    high: number;
    auto: number;
    defaultDraftQuality: string;
    defaultFinalQuality: string;
    sources: Record<string, "env" | "default">;
  };
};

export type AiCenterConfigDto = {
  runtime: {
    providers: Record<string, AiProviderDto>;
    routes: Record<string, AiRouteDto>;
    costEstimates: AiCostConfigDto;
  };
};

export type AssetDto = {
  id: string;
  projectId?: string;
  generationJobId: string | null;
  promptArtifactId: string | null;
  type: string;
  title: string | null;
  uri: string;
  mimeType: string | null;
  fileSizeBytes: number | null;
  checksum: string | null;
  metadata: Record<string, unknown>;
  isFavorite: boolean;
  status: "active" | "archived" | "deleted";
  createdAt: string;
};

export type FeedbackRating = "up" | "down" | "neutral";
export type FeedbackRegenerateStrategy =
  | "none"
  | "retry_same_prompt"
  | "revise_prompt"
  | "new_variation"
  | "manual_review";

export type CreateFeedbackInput = {
  assetId?: string;
  generationJobId?: string;
  promptArtifactId?: string;
  rating: FeedbackRating;
  problemTags?: string[];
  note?: string;
  regenerateStrategy?: FeedbackRegenerateStrategy;
  metadata?: Record<string, unknown>;
};

export type FeedbackDto = {
  id: string;
  projectId: string;
  assetId: string | null;
  generationJobId: string | null;
  promptArtifactId: string | null;
  rating: FeedbackRating;
  problemTags: string[];
  note: string | null;
  regenerateStrategy: FeedbackRegenerateStrategy;
  metadata: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type EvaluationScoresDto = {
  briefAlignment: number;
  visualQuality: number;
  characterConsistency: number;
  narrativeClarity: number;
  promptAdherence: number;
  commercialUsability: number;
};

export type EvaluationReportDto = {
  id: string;
  projectId: string;
  assetId: string | null;
  generationJobId: string | null;
  promptArtifactId: string | null;
  evaluatorProvider: string;
  evaluatorModel: string;
  status: "completed" | "failed";
  scoreOverall: number;
  scores: EvaluationScoresDto;
  problemTags: string[];
  strengths: string[];
  issues: string[];
  improvementSuggestions: string[];
  recommendedStrategy: FeedbackRegenerateStrategy;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type ImprovementPlanDto = {
  id: string;
  projectId: string;
  evaluationReportId: string;
  assetId: string | null;
  generationJobId: string | null;
  promptArtifactId: string | null;
  status: "draft" | "applied" | "rejected";
  title: string;
  summary: string;
  strategy: FeedbackRegenerateStrategy;
  problemTags: string[];
  promptDelta: {
    positiveAdditions: string[];
    negativeAdditions: string[];
    editSummary: string;
  };
  matrixDelta: Record<string, unknown>;
  appliedPromptArtifactId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  appliedAt: string | null;
};

export type CreativeGraphEdgeDto = {
  id: string;
  projectId: string;
  sourceType: string;
  sourceId: string;
  targetType: string;
  targetId: string;
  relationType: string;
  confidence: number;
  metadata: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type CreativeGraphNodeDto = {
  id: string;
  type: string;
  label: string;
  incoming: number;
  outgoing: number;
  metadata: Record<string, unknown>;
};

export type CreativeGraphProjectionDto = {
  projectId: string;
  nodes: CreativeGraphNodeDto[];
  edges: CreativeGraphEdgeDto[];
  summary: {
    nodeCount: number;
    edgeCount: number;
    nodesByType: Record<string, number>;
    edgesByRelation: Record<string, number>;
    recentEdges: CreativeGraphEdgeDto[];
  };
};

export type GenerationJobDto = {
  id: string;
  projectId?: string;
  batchId: string | null;
  promptArtifactId: string | null;
  providerKey: string;
  modelKey: string;
  modality: string;
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  priority: number;
  requestPayload: Record<string, unknown>;
  progress: number;
  resultAssetCount: number;
  attemptCount: number;
  maxAttempts: number;
  costEstimate: number | null;
  scheduledAt?: string | null;
  estimatedReadyAt: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  errorCode?: string | null;
  errorMessage: string | null;
  latencyMs: number | null;
  createdAt: string;
  updatedAt: string;
};

export type GenerationBatchDto = {
  id: string;
  name: string | null;
  modality: string;
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  priority: number;
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  costEstimate: number | null;
  metadata: Record<string, unknown>;
  estimatedReadyAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WorkflowStatus = "pending" | "running" | "completed" | "failed" | "cancelled";

export type WorkflowStepDto = {
  id: string;
  runId: string;
  projectId: string;
  stepKey: string;
  stepType: string;
  status: WorkflowStatus;
  actorType: "user" | "system" | "worker" | "agent";
  actorId: string | null;
  intentSessionId: string | null;
  tagSetId: string | null;
  promptArtifactId: string | null;
  generationBatchId: string | null;
  generationJobId: string | null;
  assetId: string | null;
  providerKey: string | null;
  modelKey: string | null;
  inputSummary: string | null;
  outputSummary: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  metadata: Record<string, unknown>;
  startedAt: string;
  completedAt: string | null;
  latencyMs: number | null;
  createdAt: string;
};

export type WorkflowRunDto = {
  id: string;
  projectId: string;
  runType: string;
  title: string | null;
  status: WorkflowStatus;
  actorType: "user" | "system" | "worker" | "agent";
  actorId: string | null;
  intentSessionId: string | null;
  tagSetId: string | null;
  promptArtifactId: string | null;
  generationBatchId: string | null;
  generationJobId: string | null;
  metadata: Record<string, unknown>;
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  steps?: WorkflowStepDto[];
};

export type QueueFailureGroupDto = {
  errorCode: string;
  count: number;
  latestAt: string | null;
};

export type QueueSummaryDto = {
  projectId: string;
  totalJobs: number;
  activeJobs: number;
  pendingJobs: number;
  runningJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  retryableJobs: number;
  failureRate: number;
  averageLatencyMs: number | null;
  imageAverageLatencyMs: number | null;
  imageP95LatencyMs: number | null;
  imageLatencySampleCount: number;
  recommendedImagePollIntervalMs: number;
  recommendedImageSpacingMs: number;
  averageAttempts: number;
  costEstimate: number;
  nextScheduledAt: string | null;
  lastActivityAt: string | null;
  totalBatches: number;
  activeBatches: number;
  failedBatches: number;
  cancelledBatches: number;
  recentFailures: GenerationJobDto[];
  failureGroups: QueueFailureGroupDto[];
};

export type ObservabilityProviderStatDto = {
  providerKey: string;
  modelKey: string;
  modality: string;
  totalJobs: number;
  activeJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  failureRate: number;
  averageLatencyMs: number | null;
  p95LatencyMs: number | null;
  costEstimate: number;
  latestErrorCode: string | null;
  latestErrorMessage: string | null;
  lastActivityAt: string | null;
};

export type ObservabilityErrorGroupDto = {
  errorCode: string;
  providerKey: string;
  modelKey: string;
  count: number;
  latestAt: string | null;
  latestMessage: string | null;
};

export type ObservabilityWorkerLockDto = {
  workerId: string;
  runningJobs: number;
  lockedUntil: string | null;
  lastActivityAt: string | null;
};

export type ObservabilityCostByModalityDto = {
  modality: string;
  jobs: number;
  costEstimate: number;
};

export type ObservabilitySummaryDto = {
  generatedAt: string;
  totalJobs: number;
  activeJobs: number;
  pendingJobs: number;
  runningJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  retryableJobs: number;
  failureRate: number;
  averageLatencyMs: number | null;
  p95LatencyMs: number | null;
  averageAttempts: number;
  costEstimate: number;
  lastActivityAt: string | null;
  providerStats: ObservabilityProviderStatDto[];
  errorGroups: ObservabilityErrorGroupDto[];
  workerLocks: ObservabilityWorkerLockDto[];
  costByModality: ObservabilityCostByModalityDto[];
  recentProviderErrors: GenerationJobDto[];
};

export type CharacterVersionDto = {
  id: string;
  characterId: string;
  projectId: string;
  version: number;
  name: string;
  description: string;
  ageIdentity?: string;
  facialFeatures: string[];
  hairstyle?: string;
  visualTraits: string[];
  wardrobe: string[];
  colorPalette: string[];
  bodyType?: string;
  expression?: string;
  consistencyNotes: string[];
  forbiddenChanges: string[];
  sourceAssetId: string | null;
  sourcePromptArtifactId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type CharacterDto = {
  id: string;
  projectId: string;
  name: string;
  description: string;
  status: "active" | "archived";
  currentVersion: number;
  metadata: Record<string, unknown>;
  latestVersion: CharacterVersionDto | null;
  createdAt: string;
  updatedAt: string;
};

export type PromptTemplateDto = {
  id: string;
  templateKey: string;
  name: string;
  category: string;
  description: string;
  templateBody: string;
  variablesSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  currentVersion: number;
  enabled: boolean;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type TagTemplateDto = {
  id: string;
  templateKey: string;
  name: string;
  contentType: "image" | "video" | "short_drama";
  tags: Record<string, string[]>;
  dimensions: Record<string, unknown>;
  enabled: boolean;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type ContentPackDto = {
  id: string;
  packKey: string;
  name: string;
  description: string;
  sourceType: "built_in" | "github" | "local_file" | "manual";
  sourceUrl: string | null;
  license: string;
  language: string;
  enabled: boolean;
  reviewStatus: "draft" | "reviewed" | "rejected";
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type ContentItemType =
  | "scene"
  | "character_archetype"
  | "profession"
  | "expression"
  | "pose"
  | "makeup"
  | "outfit"
  | "prop"
  | "lighting"
  | "camera"
  | "composition"
  | "mood"
  | "style"
  | "negative_constraint";

export type ContentItemDto = {
  id: string;
  packId: string;
  itemKey: string;
  type: ContentItemType;
  nameZh: string;
  nameEn: string | null;
  promptZh: string;
  promptEn: string | null;
  tags: string[];
  dimensions: Record<string, unknown>;
  applicableContentTypes: Array<"image" | "video" | "short_drama">;
  riskLevel: "safe" | "review" | "blocked";
  enabled: boolean;
  sourceRef: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type AssetPurgeScanDto = {
  dryRun: boolean;
  olderThanDays: number;
  limit: number;
  candidates: number;
  purged: number;
  skipped: number;
  items: Array<{
    assetId: string;
    title: string | null;
    action: "dry_run" | "purged" | "skipped";
    storageProvider: string | null;
    storageKey: string | null;
    result: Record<string, unknown>;
  }>;
};

export type ComicPanelDto = {
  panelId: string;
  order: number;
  title?: string;
  storyBeat: string;
  scene?: string;
  action?: string;
  camera?: string;
  composition?: string;
  lighting?: string;
  dialogue?: string;
  extraPrompt?: string;
};

export type BatchAssetGroup = {
  batch: GenerationBatchDto;
  panels: Array<{
    job: GenerationJobDto;
    order: number;
    panelId: string;
    storyBeat: string;
    assets: AssetDto[];
  }>;
  completedPanels: number;
};

export type ActiveView =
  | "dashboard"
  | "projects"
  | "artist"
  | "image"
  | "comic"
  | "video"
  | "shortDrama"
  | "draftbox"
  | "assets"
  | "prompts"
  | "queue"
  | "characters"
  | "templates"
  | "content"
  | "providerLab"
  | "aiCenter"
  | "agentHub";

export type ActiveModal = "project" | "intent" | null;

export type NavItem = {
  id: ActiveView;
  label: string;
  description: string;
  icon?: string;
};

export type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};

export type WorkbenchNotification = {
  id: string;
  type: "success" | "warning" | "error" | "info";
  title: string;
  description: string;
  createdAt: string;
};

export type WorkbenchActions = {
  startWorkflow: (input?: WorkflowStartInput) => Promise<void>;
  openProject: (projectId: string) => Promise<void>;
  syncProject: (project: ProjectDto) => void;
  saveCreativeDetailMatrix: () => Promise<void>;
  saveTagSet: () => Promise<void>;
  confirmTagSet: () => Promise<void>;
  compileImagePrompt: () => Promise<void>;
  askAssistant: () => Promise<void>;
  generateImage: (route?: string, mode?: "draft" | "intent" | "standard" | "final") => Promise<void>;
  confirmDraftAsset: (assetId: string) => Promise<void>;
  refinePromptFromDraft: () => Promise<void>;
  saveEditedPromptVersion: () => Promise<void>;
  refreshProjectHistory: () => Promise<void>;
  cancelQueuedJob: (jobId: string) => Promise<void>;
  retryQueuedJob: (jobId: string) => Promise<void>;
  cancelGenerationBatch: (batchId: string) => Promise<void>;
  pauseGenerationBatch: (batchId: string) => Promise<void>;
  resumeGenerationBatch: (batchId: string) => Promise<void>;
  retryBatchFailedJobs: (batchId: string) => Promise<void>;
  previewComicStoryboard: () => Promise<void>;
  createComicBatch: () => Promise<void>;
  updateComicPanel: (panelId: string, field: keyof ComicPanelDto, value: string) => void;
  addComicPanel: () => void;
  duplicateComicPanel: (panelId: string) => void;
  deleteComicPanel: (panelId: string) => void;
  moveComicPanel: (panelId: string, direction: -1 | 1) => void;
  clearComicStoryboard: () => void;
  comparePromptVersion: (targetPromptArtifactId: string) => Promise<void>;
  adoptPromptComparisonField: (field: PromptComparisonField) => void;
  rollbackPromptVersion: (target: PromptArtifactDto) => Promise<void>;
  toggleAssetFavorite: (asset: AssetDto) => Promise<void>;
  archiveAsset: (assetId: string) => Promise<void>;
  restoreAsset: (assetId: string) => Promise<void>;
  deleteAsset: (assetId: string) => Promise<void>;
  scanDeletedAssetObjects: () => Promise<void>;
  submitFeedback: (input: CreateFeedbackInput) => Promise<FeedbackDto>;
  dismissNotification: (notificationId: string) => void;
};

export type ProjectCreationMode = "ai" | "manual" | "template" | "import";

export type WorkflowStartInput = {
  rawInput?: string;
  projectTitle?: string;
  projectDescription?: string;
  contentType?: ProjectDto["type"];
  creationMode?: ProjectCreationMode;
  creativeProfile?: CreativeProfile;
  creativeBackground?: CreativeBackground;
  creativeVisualRole?: CreativeVisualRole;
};

export type WorkbenchViewProps = {
  activeNavItem: NavItem;
  loading: boolean;
  status: string;
  rawInput: string;
  setRawInput: (value: string) => void;
  project: ProjectDto | null;
  intentSession: IntentSessionDto | null;
  analysis: IntentAnalysis | null;
  tagDraft: Record<string, string[]>;
  setTagDraft: Dispatch<SetStateAction<Record<string, string[]>>>;
  tagSet: TagSetDto | null;
  setTagSet: (tagSet: TagSetDto | null) => void;
  creativeDetailMatrix: CreativeDetailMatrix;
  setCreativeDetailMatrix: Dispatch<SetStateAction<CreativeDetailMatrix>>;
  promptArtifact: PromptArtifactDto | null;
  setPromptArtifact: (artifact: PromptArtifactDto) => void;
  promptHistory: PromptArtifactDto[];
  aiConfig: AiCenterConfigDto | null;
  assistantReply: string;
  assetGallery: AssetDto[];
  generationJobs: GenerationJobDto[];
  generationBatches: GenerationBatchDto[];
  queueSummary: QueueSummaryDto | null;
  batchAssetGroups: BatchAssetGroup[];
  confirmedAssetId: string | null;
  promptEditTitle: string;
  setPromptEditTitle: (value: string) => void;
  promptEditorPositive: string;
  setPromptEditorPositive: (value: string) => void;
  promptEditorNegative: string;
  setPromptEditorNegative: (value: string) => void;
  promptEditorParametersText: string;
  setPromptEditorParametersText: (value: string) => void;
  promptEditSummary: string;
  setPromptEditSummary: (value: string) => void;
  promptComparison: PromptComparisonDto | null;
  refinementInstruction: string;
  setRefinementInstruction: (value: string) => void;
  comicCharacterName: string;
  setComicCharacterName: (value: string) => void;
  comicCharacterDescription: string;
  setComicCharacterDescription: (value: string) => void;
  comicCharacterAgeIdentity: string;
  setComicCharacterAgeIdentity: (value: string) => void;
  comicCharacterFacialFeatures: string;
  setComicCharacterFacialFeatures: (value: string) => void;
  comicCharacterHairstyle: string;
  setComicCharacterHairstyle: (value: string) => void;
  comicCharacterWardrobe: string;
  setComicCharacterWardrobe: (value: string) => void;
  comicCharacterColorPalette: string;
  setComicCharacterColorPalette: (value: string) => void;
  comicCharacterBodyType: string;
  setComicCharacterBodyType: (value: string) => void;
  comicCharacterExpression: string;
  setComicCharacterExpression: (value: string) => void;
  comicCharacterConsistencyNotes: string;
  setComicCharacterConsistencyNotes: (value: string) => void;
  comicCharacterForbiddenChanges: string;
  setComicCharacterForbiddenChanges: (value: string) => void;
  comicCharacterId: string | null;
  setComicCharacterId: (value: string | null) => void;
  comicCharacterVersionId: string | null;
  setComicCharacterVersionId: (value: string | null) => void;
  comicStoryline: string;
  setComicStoryline: (value: string) => void;
  comicPanelCount: number;
  setComicPanelCount: (value: number) => void;
  comicStoryboard: ComicPanelDto[];
  canCompile: boolean | null | undefined;
  imageRoute: AiRouteDto | undefined;
  draftImageRoute: AiRouteDto | undefined;
  imageProvider: AiProviderDto | undefined;
  activeJobCount: number;
  failedJobCount: number;
  completedJobCount: number;
  notifications: WorkbenchNotification[];
  preview: unknown;
  setActiveView: (view: ActiveView) => void;
  setActiveModal: (modal: ActiveModal) => void;
  actions: WorkbenchActions;
};

export const navGroups: NavGroup[] = [
  {
    id: "start",
    label: "起点",
    items: [
      { id: "dashboard", label: "工作台", description: "项目概览和下一步", icon: "🏠" },
      { id: "projects", label: "项目库", description: "创建、打开和编辑项目", icon: "📁" },
      { id: "artist", label: "AI 艺术家", description: "对话协商和创作包", icon: "🎨" }
    ]
  },
  {
    id: "creation",
    label: "创作流程",
    items: [
      { id: "image", label: "图片生成", description: "标签、Prompt、草图到高清", icon: "🖼️" },
      { id: "comic", label: "漫画套图", description: "Storyboard 和 batch 资产", icon: "📚" },
      { id: "video", label: "视频镜头", description: "Video Prompt Pack 编辑", icon: "🎬" },
      { id: "shortDrama", label: "短剧拆解", description: "Production Bible", icon: "🎭" }
    ]
  },
  {
    id: "production",
    label: "生产管理",
    items: [
      { id: "draftbox", label: "草稿箱", description: "所有生成图片和候选草图", icon: "📥" },
      { id: "assets", label: "资产库", description: "图片、视频、收藏、归档", icon: "📦" },
      { id: "prompts", label: "Prompt 版本", description: "历史、对比、回滚", icon: "📜" },
      { id: "queue", label: "任务列表", description: "Job、Batch、重试和结果", icon: "⚡" }
    ]
  },
  {
    id: "reuse",
    label: "资源与配置",
    items: [
      { id: "characters", label: "角色库", description: "角色设定复用", icon: "👤" },
      { id: "content", label: "素材库", description: "场景、服装、镜头等", icon: "🧱" },
      { id: "templates", label: "模板库", description: "标签和提示词模板", icon: "📋" },
      { id: "providerLab", label: "Provider Lab", description: "模型实验和边界记录", icon: "🧪" },
      { id: "aiCenter", label: "AI Center", description: "模型配置和状态", icon: "⚙️" },
      { id: "agentHub", label: "Agent 中心", description: "双车道与 MCP 状态诊断", icon: "🤖" }
    ]
  }
];

export const navItems: NavItem[] = navGroups.flatMap((group) => group.items);

export const examples = [
  "生成一个赛博朋克雨夜少女，适合手机壁纸。",
  "做一个 30 秒短片，一个男人在旧手机里发现了明天的记忆。",
  "把一篇都市悬疑小说转成短剧分镜。"
];
