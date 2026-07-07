import { z } from "zod";

export const ContentTypeSchema = z.enum(["image", "video", "short_drama"]);
export type ContentType = z.infer<typeof ContentTypeSchema>;

export const CreateIntentRequestSchema = z.object({
  rawInput: z.string().min(1),
  contentType: ContentTypeSchema.optional()
});

export const CreateProjectRequestSchema = z.object({
  type: ContentTypeSchema.default("image"),
  title: z.string().min(1).default("Untitled Project"),
  description: z.string().optional(),
  metadata: z.record(z.unknown()).default({})
});

export const UpdateProjectRequestSchema = z
  .object({
    title: z.string().min(1).optional(),
    description: z.string().nullable().optional(),
    status: z.string().min(1).optional(),
    metadata: z.record(z.unknown()).optional()
  })
  .refine((value) => Object.keys(value).length > 0, "At least one project field must be provided.");

export const CreateProjectIntentSessionRequestSchema = z.object({
  rawInput: z.string().min(1),
  contentType: ContentTypeSchema.optional(),
  analysis: z.lazy(() => IntentAnalysisSchema).optional()
});

export const SuggestedQuestionSchema = z.object({
  field: z.string(),
  question: z.string(),
  options: z.array(z.string()).default([])
});

export const IntentAnalysisSchema = z.object({
  content_type: ContentTypeSchema,
  user_goal: z.string().optional(),
  intent_summary: z.string(),
  known_fields: z.array(z.string()),
  missing_fields: z.array(z.string()),
  suggested_tags: z.record(z.array(z.string())).default({}),
  suggested_questions: z.array(SuggestedQuestionSchema).default([]),
  confidence: z.number().min(0).max(1)
});
export type IntentAnalysis = z.infer<typeof IntentAnalysisSchema>;

export const TagSetSchema = z.object({
  content_type: ContentTypeSchema,
  tags: z.record(z.array(z.string())),
  locked_fields: z.array(z.string()).default([]),
  unconfirmed_fields: z.array(z.string()).default([]),
  notes: z.string().default("")
});
export type TagSet = z.infer<typeof TagSetSchema>;

export const CreateTagSetRequestSchema = z.object({
  intentSessionId: z.string().uuid().optional(),
  parentTagSetId: z.string().uuid().optional(),
  name: z.string().optional(),
  tags: z.record(z.array(z.string())),
  missingFields: z.array(z.string()).default([]),
  confirmedByUser: z.boolean().default(false),
  confirmationSummary: z.string().optional()
});

export const UpdateTagSetRequestSchema = z.object({
  name: z.string().optional(),
  tags: z.record(z.array(z.string())).optional(),
  missingFields: z.array(z.string()).optional(),
  confirmedByUser: z.boolean().optional(),
  confirmationSummary: z.string().optional()
});

export const DeriveTagSetRequestSchema = z.object({
  name: z.string().optional(),
  tags: z.record(z.array(z.string())).optional(),
  missingFields: z.array(z.string()).optional(),
  confirmationSummary: z.string().optional()
});

export const CompileImagePromptRequestSchema = z.object({
  tagSetId: z.string().uuid(),
  targetProvider: z.string().default("generic"),
  targetModel: z.string().default("generic-image"),
  title: z.string().optional()
});

export const PromptArtifactExportFormatSchema = z.enum(["json", "markdown", "provider_pack"]);
export type PromptArtifactExportFormat = z.infer<typeof PromptArtifactExportFormatSchema>;

export const ExportPromptArtifactRequestSchema = z.object({
  format: PromptArtifactExportFormatSchema.default("json")
});
export type ExportPromptArtifactRequest = z.infer<typeof ExportPromptArtifactRequestSchema>;

export const CreatePromptTemplateRequestSchema = z.object({
  templateKey: z.string().min(2).max(120),
  name: z.string().min(1).max(160),
  category: z.string().min(1).max(80).default("image"),
  description: z.string().default(""),
  templateBody: z.string().min(1),
  variablesSchema: z.record(z.unknown()).default({}),
  outputSchema: z.record(z.unknown()).default({}),
  enabled: z.boolean().default(true),
  metadata: z.record(z.unknown()).default({})
});
export type CreatePromptTemplateRequest = z.infer<typeof CreatePromptTemplateRequestSchema>;

export const UpdatePromptTemplateRequestSchema = CreatePromptTemplateRequestSchema.partial();
export type UpdatePromptTemplateRequest = z.infer<typeof UpdatePromptTemplateRequestSchema>;

export const CreateTagTemplateRequestSchema = z.object({
  templateKey: z.string().min(2).max(120),
  name: z.string().min(1).max(160),
  contentType: ContentTypeSchema.default("image"),
  tags: z.record(z.array(z.string())).default({}),
  dimensions: z.record(z.unknown()).default({}),
  enabled: z.boolean().default(true),
  metadata: z.record(z.unknown()).default({})
});
export type CreateTagTemplateRequest = z.infer<typeof CreateTagTemplateRequestSchema>;

export const UpdateTagTemplateRequestSchema = CreateTagTemplateRequestSchema.partial();
export type UpdateTagTemplateRequest = z.infer<typeof UpdateTagTemplateRequestSchema>;

export const ContentPackSourceTypeSchema = z.enum(["built_in", "github", "local_file", "manual"]);
export type ContentPackSourceType = z.infer<typeof ContentPackSourceTypeSchema>;

export const ContentReviewStatusSchema = z.enum(["draft", "reviewed", "rejected"]);
export type ContentReviewStatus = z.infer<typeof ContentReviewStatusSchema>;

export const ContentItemTypeSchema = z.enum([
  "scene",
  "character_archetype",
  "profession",
  "expression",
  "pose",
  "makeup",
  "outfit",
  "prop",
  "lighting",
  "camera",
  "composition",
  "mood",
  "style",
  "negative_constraint"
]);
export type ContentItemType = z.infer<typeof ContentItemTypeSchema>;

export const ContentRiskLevelSchema = z.enum(["safe", "review", "blocked"]);
export type ContentRiskLevel = z.infer<typeof ContentRiskLevelSchema>;

export const ContentUsageTargetTypeSchema = z.enum([
  "tag_set",
  "prompt_artifact",
  "character",
  "comic_panel",
  "video_shot",
  "production_bible"
]);
export type ContentUsageTargetType = z.infer<typeof ContentUsageTargetTypeSchema>;

export const CreateContentPackRequestSchema = z.object({
  packKey: z.string().min(2).max(120),
  name: z.string().min(1).max(160),
  description: z.string().default(""),
  sourceType: ContentPackSourceTypeSchema.default("manual"),
  sourceUrl: z.string().url().nullable().optional(),
  license: z.string().min(1).max(120).default("unspecified"),
  language: z.string().min(2).max(16).default("zh"),
  enabled: z.boolean().default(true),
  reviewStatus: ContentReviewStatusSchema.default("draft"),
  metadata: z.record(z.unknown()).default({})
});
export type CreateContentPackRequest = z.infer<typeof CreateContentPackRequestSchema>;

export const UpdateContentPackRequestSchema = CreateContentPackRequestSchema.partial();
export type UpdateContentPackRequest = z.infer<typeof UpdateContentPackRequestSchema>;

export const CreateContentItemRequestSchema = z.object({
  packId: z.string().uuid(),
  itemKey: z.string().min(2).max(160),
  type: ContentItemTypeSchema,
  nameZh: z.string().min(1).max(160),
  nameEn: z.string().max(160).optional(),
  promptZh: z.string().min(1).max(2000),
  promptEn: z.string().max(2000).optional(),
  tags: z.array(z.string().min(1).max(80)).default([]),
  dimensions: z.record(z.unknown()).default({}),
  applicableContentTypes: z.array(ContentTypeSchema).min(1).default(["image"]),
  riskLevel: ContentRiskLevelSchema.default("safe"),
  enabled: z.boolean().default(true),
  sourceRef: z.string().max(500).optional(),
  metadata: z.record(z.unknown()).default({})
});
export type CreateContentItemRequest = z.infer<typeof CreateContentItemRequestSchema>;

export const UpdateContentItemRequestSchema = CreateContentItemRequestSchema.omit({
  packId: true
}).partial();
export type UpdateContentItemRequest = z.infer<typeof UpdateContentItemRequestSchema>;

export const CreateContentUsageRequestSchema = z.object({
  contentItemId: z.string().uuid(),
  targetType: ContentUsageTargetTypeSchema,
  targetId: z.string().min(1).max(160).optional(),
  usageContext: z.string().max(1000).default(""),
  metadata: z.record(z.unknown()).default({})
});
export type CreateContentUsageRequest = z.infer<typeof CreateContentUsageRequestSchema>;

export const ApplyTagTemplateRequestSchema = z.object({
  baseTagSetId: z.string().uuid().optional(),
  name: z.string().optional(),
  mergeStrategy: z.enum(["merge", "replace"]).default("merge"),
  confirmedByUser: z.boolean().default(false)
});
export type ApplyTagTemplateRequest = z.infer<typeof ApplyTagTemplateRequestSchema>;

export const ApplyPromptTemplateRequestSchema = z.object({
  tagSetId: z.string().uuid().optional(),
  title: z.string().optional(),
  targetProvider: z.string().default("generic"),
  targetModel: z.string().default("generic-image"),
  variables: z.record(z.unknown()).default({})
});
export type ApplyPromptTemplateRequest = z.infer<typeof ApplyPromptTemplateRequestSchema>;

export const AiCenterAssistantRequestSchema = z.object({
  input: z.string().min(1),
  system: z.string().optional(),
  route: z.string().default("assistant"),
  temperature: z.number().min(0).max(2).optional()
});
export type AiCenterAssistantRequest = z.infer<typeof AiCenterAssistantRequestSchema>;

export const GenerateImageRequestSchema = z.object({
  promptArtifactId: z.string().uuid(),
  route: z.string().default("image"),
  mode: z.enum(["draft", "intent", "standard", "final"]).default("standard"),
  size: z.string().optional(),
  quality: z.string().optional(),
  background: z.string().optional(),
  format: z.string().optional()
});
export type GenerateImageRequest = z.infer<typeof GenerateImageRequestSchema>;

export const QueueImageGenerationRequestSchema = GenerateImageRequestSchema.extend({
  priority: z.number().int().min(-100).max(100).default(0),
  scheduledAt: z.string().datetime().optional(),
  maxAttempts: z.number().int().min(1).max(5).default(2)
});
export type QueueImageGenerationRequest = z.infer<typeof QueueImageGenerationRequestSchema>;

export const CreateImageGenerationBatchRequestSchema = z.object({
  name: z.string().optional(),
  items: z.array(QueueImageGenerationRequestSchema).min(1).max(200),
  priority: z.number().int().min(-100).max(100).optional(),
  scheduledAt: z.string().datetime().optional(),
  maxAttempts: z.number().int().min(1).max(5).optional(),
  metadata: z.record(z.unknown()).default({})
});
export type CreateImageGenerationBatchRequest = z.infer<typeof CreateImageGenerationBatchRequestSchema>;

export const GenerateVideoRequestSchema = z.object({
  promptArtifactId: z.string().uuid(),
  route: z.string().default("video"),
  mode: z.enum(["draft", "standard", "final"]).default("standard"),
  resolution: z.string().optional(),
  aspectRatio: z.string().optional(),
  format: z.string().default("mp4")
});
export type GenerateVideoRequest = z.infer<typeof GenerateVideoRequestSchema>;

export const QueueVideoGenerationRequestSchema = GenerateVideoRequestSchema.extend({
  priority: z.number().int().min(-100).max(100).default(0),
  scheduledAt: z.string().datetime().optional(),
  maxAttempts: z.number().int().min(1).max(5).default(2)
});
export type QueueVideoGenerationRequest = z.infer<typeof QueueVideoGenerationRequestSchema>;

export const CreateVideoGenerationBatchRequestSchema = z.object({
  name: z.string().optional(),
  items: z.array(QueueVideoGenerationRequestSchema).min(1).max(50),
  priority: z.number().int().min(-100).max(100).optional(),
  scheduledAt: z.string().datetime().optional(),
  maxAttempts: z.number().int().min(1).max(5).optional(),
  metadata: z.record(z.unknown()).default({})
});
export type CreateVideoGenerationBatchRequest = z.infer<typeof CreateVideoGenerationBatchRequestSchema>;

export const ComicCharacterLockSchema = z.object({
  characterId: z.string().uuid().optional(),
  characterVersionId: z.string().uuid().optional(),
  name: z.string().min(1).default("主角"),
  description: z.string().min(1),
  ageIdentity: z.string().optional(),
  facialFeatures: z.array(z.string()).default([]),
  hairstyle: z.string().optional(),
  visualTraits: z.array(z.string()).default([]),
  wardrobe: z.array(z.string()).default([]),
  colorPalette: z.array(z.string()).default([]),
  bodyType: z.string().optional(),
  expression: z.string().optional(),
  consistencyNotes: z.array(z.string()).default([]),
  forbiddenChanges: z.array(z.string()).default([])
});
export type ComicCharacterLock = z.infer<typeof ComicCharacterLockSchema>;

export const CreateCharacterRequestSchema = ComicCharacterLockSchema.omit({
  characterId: true,
  characterVersionId: true
}).extend({
  sourceAssetId: z.string().uuid().optional(),
  sourcePromptArtifactId: z.string().uuid().optional(),
  metadata: z.record(z.unknown()).default({})
});
export type CreateCharacterRequest = z.infer<typeof CreateCharacterRequestSchema>;

export const UpdateCharacterRequestSchema = CreateCharacterRequestSchema.partial().extend({
  status: z.enum(["active", "archived"]).optional()
});
export type UpdateCharacterRequest = z.infer<typeof UpdateCharacterRequestSchema>;

export const ComicPanelSchema = z.object({
  panelId: z.string().min(1),
  order: z.number().int().positive(),
  title: z.string().optional(),
  storyBeat: z.string().min(1),
  scene: z.string().optional(),
  action: z.string().optional(),
  camera: z.string().optional(),
  composition: z.string().optional(),
  lighting: z.string().optional(),
  dialogue: z.string().optional(),
  extraPrompt: z.string().optional()
});
export type ComicPanel = z.infer<typeof ComicPanelSchema>;

export const CreateComicImageBatchRequestSchema = z.object({
  basePromptArtifactId: z.string().uuid(),
  name: z.string().optional(),
  storyline: z.string().min(1),
  panelCount: z.number().int().min(1).max(80).default(6),
  character: ComicCharacterLockSchema,
  panels: z.array(ComicPanelSchema).max(200).optional(),
  route: z.string().default("image"),
  mode: z.enum(["draft", "intent", "standard", "final"]).default("draft"),
  size: z.string().optional(),
  quality: z.string().optional(),
  background: z.string().optional(),
  format: z.string().optional(),
  priority: z.number().int().min(-100).max(100).default(0),
  scheduledAt: z.string().datetime().optional(),
  maxAttempts: z.number().int().min(1).max(5).default(2),
  metadata: z.record(z.unknown()).default({})
});
export type CreateComicImageBatchRequest = z.infer<typeof CreateComicImageBatchRequestSchema>;

export const RefineImagePromptRequestSchema = z.object({
  promptArtifactId: z.string().uuid(),
  sourceAssetId: z.string().uuid().optional(),
  refinementInstruction: z.string().default("基于已确认草图，提升细节、材质、光影和最终成片质量。"),
  title: z.string().optional()
});
export type RefineImagePromptRequest = z.infer<typeof RefineImagePromptRequestSchema>;

export const EditImagePromptRequestSchema = z.object({
  promptArtifactId: z.string().uuid(),
  title: z.string().optional(),
  positivePrompt: z.string().min(1),
  negativePrompt: z.string().optional(),
  parameters: z.record(z.unknown()).default({}),
  editSummary: z.string().optional()
});
export type EditImagePromptRequest = z.infer<typeof EditImagePromptRequestSchema>;

export const RollbackImagePromptRequestSchema = z.object({
  title: z.string().optional(),
  rollbackSummary: z.string().optional()
});
export type RollbackImagePromptRequest = z.infer<typeof RollbackImagePromptRequestSchema>;

export const UpdateAssetFavoriteRequestSchema = z.object({
  isFavorite: z.boolean().default(true)
});
export type UpdateAssetFavoriteRequest = z.infer<typeof UpdateAssetFavoriteRequestSchema>;

export const FeedbackRatingSchema = z.enum(["up", "down", "neutral"]);
export type FeedbackRating = z.infer<typeof FeedbackRatingSchema>;

export const FeedbackRegenerateStrategySchema = z.enum([
  "none",
  "retry_same_prompt",
  "revise_prompt",
  "new_variation",
  "manual_review"
]);
export type FeedbackRegenerateStrategy = z.infer<typeof FeedbackRegenerateStrategySchema>;

export const CreateFeedbackRequestSchema = z
  .object({
    assetId: z.string().uuid().optional(),
    generationJobId: z.string().uuid().optional(),
    promptArtifactId: z.string().uuid().optional(),
    rating: FeedbackRatingSchema,
    problemTags: z.array(z.string()).default([]),
    note: z.string().max(2000).optional(),
    regenerateStrategy: FeedbackRegenerateStrategySchema.default("none"),
    metadata: z.record(z.unknown()).default({})
  })
  .refine((value) => value.assetId || value.generationJobId || value.promptArtifactId, {
    message: "At least one feedback target is required.",
    path: ["assetId"]
  });
export type CreateFeedbackRequest = z.infer<typeof CreateFeedbackRequestSchema>;

export const AssetStatusSchema = z.enum(["active", "archived", "deleted"]);
export type AssetStatus = z.infer<typeof AssetStatusSchema>;

export const ImagePromptSpecSchema = z.object({
  type: z.literal("image_prompt"),
  target_provider: z.string(),
  target_model: z.string(),
  positive_prompt: z.string(),
  negative_prompt: z.string().optional(),
  parameters: z.record(z.unknown()).default({}),
  explanation: z.record(z.string()).default({})
});
export type ImagePromptSpec = z.infer<typeof ImagePromptSpecSchema>;

export const ShotSchema = z.object({
  shot_id: z.string(),
  order: z.number().int().positive(),
  duration_seconds: z.number().positive(),
  story_beat: z.string().optional(),
  scene: z.string().optional(),
  shot_size: z.string().optional(),
  camera_angle: z.string().optional(),
  camera_movement: z.string().optional(),
  lens: z.string().optional(),
  subject_action: z.string(),
  micro_actions: z.array(z.string()).default([]),
  first_frame_prompt: z.string().optional(),
  last_frame_prompt: z.string().optional(),
  transition: z.string().optional(),
  video_prompt: z.string(),
  negative_prompt: z.string().optional()
});
export type Shot = z.infer<typeof ShotSchema>;

export const VideoPromptPackSchema = z.object({
  type: z.literal("video_prompt_pack"),
  title: z.string(),
  duration_seconds: z.number().positive(),
  aspect_ratio: z.string().optional(),
  director_brief: z.record(z.unknown()).default({}),
  characters: z.array(z.record(z.unknown())).default([]),
  scenes: z.array(z.record(z.unknown())).default([]),
  continuity_notes: z.array(z.string()).default([]),
  negative_prompt: z.string().optional(),
  shots: z.array(ShotSchema)
});
export type VideoPromptPack = z.infer<typeof VideoPromptPackSchema>;

export const CompileVideoPromptRequestSchema = z.object({
  tagSetId: z.string().uuid(),
  title: z.string().optional(),
  targetProvider: z.string().default("generic"),
  targetModel: z.string().default("generic-video"),
  shotCount: z.number().int().min(3).max(8).optional(),
  durationSeconds: z.number().positive().max(600).optional()
});
export type CompileVideoPromptRequest = z.infer<typeof CompileVideoPromptRequestSchema>;

export const EditVideoPromptPackRequestSchema = z.object({
  promptArtifactId: z.string().uuid(),
  title: z.string().optional(),
  pack: VideoPromptPackSchema,
  editSummary: z.string().optional()
});
export type EditVideoPromptPackRequest = z.infer<typeof EditVideoPromptPackRequestSchema>;

export const ShortDramaCharacterSchema = z.object({
  character_id: z.string(),
  name: z.string(),
  role: z.string(),
  visual_description: z.string(),
  motivation: z.string().optional(),
  arc: z.string().optional(),
  relationships: z.array(z.string()).default([]),
  consistency_notes: z.array(z.string()).default([])
});
export type ShortDramaCharacter = z.infer<typeof ShortDramaCharacterSchema>;

export const ShortDramaSceneSchema = z.object({
  scene_id: z.string(),
  name: z.string(),
  location: z.string(),
  visual_style: z.string(),
  lighting: z.string().optional(),
  recurring_props: z.array(z.string()).default([]),
  continuity_notes: z.array(z.string()).default([])
});
export type ShortDramaScene = z.infer<typeof ShortDramaSceneSchema>;

export const ShortDramaEpisodeSceneSchema = z.object({
  scene_id: z.string(),
  order: z.number().int().positive(),
  location: z.string(),
  story_beat: z.string(),
  action: z.string(),
  dialogue: z.array(z.string()).default([]),
  shots: z.array(ShotSchema).default([])
});
export type ShortDramaEpisodeScene = z.infer<typeof ShortDramaEpisodeSceneSchema>;

export const ShortDramaEpisodeSchema = z.object({
  episode_id: z.string(),
  order: z.number().int().positive(),
  title: z.string(),
  logline: z.string(),
  story_beat: z.string(),
  hook: z.string().optional(),
  cliffhanger: z.string().optional(),
  runtime_seconds: z.number().positive().optional(),
  scenes: z.array(ShortDramaEpisodeSceneSchema).default([])
});
export type ShortDramaEpisode = z.infer<typeof ShortDramaEpisodeSchema>;

export const ProductionBibleSchema = z.object({
  type: z.literal("production_bible"),
  title: z.string(),
  source_summary: z.string().optional(),
  logline: z.string(),
  format: z.record(z.unknown()).default({}),
  adaptation_plan: z.record(z.unknown()).default({}),
  genre: z.array(z.string()).default([]),
  characters: z.array(ShortDramaCharacterSchema).default([]),
  scenes: z.array(ShortDramaSceneSchema).default([]),
  episodes: z.array(ShortDramaEpisodeSchema).default([]),
  props: z.array(z.record(z.unknown())).default([]),
  visual_style_guide: z.record(z.unknown()).default({}),
  continuity_notes: z.array(z.string()).default([]),
  video_prompt_pack: VideoPromptPackSchema
});
export type ProductionBible = z.infer<typeof ProductionBibleSchema>;

export const CompileShortDramaRequestSchema = z.object({
  sourceText: z.string().min(1),
  title: z.string().optional(),
  episodeCount: z.number().int().positive().max(30).default(3),
  episodeDurationSeconds: z.number().positive().max(600).default(30),
  shotsPerEpisode: z.number().int().min(3).max(8).default(5),
  aspectRatio: z.string().default("9:16"),
  targetProvider: z.string().default("generic"),
  targetModel: z.string().default("generic-video")
});
export type CompileShortDramaRequest = z.infer<typeof CompileShortDramaRequestSchema>;

export function makeMockIntentAnalysis(rawInput: string, forcedType?: ContentType): IntentAnalysis {
  const contentType = forcedType ?? inferContentType(rawInput);

  if (contentType === "video") {
    return {
      content_type: "video",
      user_goal: "video prompt pack",
      intent_summary: rawInput,
      known_fields: ["theme", "duration_or_format", "main_event"],
      missing_fields: ["visual_style", "shot_count", "camera_language", "micro_actions"],
      suggested_tags: {
        format: ["short film"],
        duration: ["30 seconds"],
        genre: ["suspense sci-fi"],
        subject: ["man", "old phone"],
        narrative_event: ["discovers tomorrow's memories"]
      },
      suggested_questions: [
        {
          field: "visual_style",
          question: "希望视频呈现哪种视觉风格？",
          options: ["cinematic realism", "anime", "commercial", "documentary"]
        }
      ],
      confidence: 0.76
    };
  }

  if (contentType === "short_drama") {
    return {
      content_type: "short_drama",
      user_goal: "production bible",
      intent_summary: rawInput,
      known_fields: ["source_story", "adaptation_target"],
      missing_fields: ["episode_length", "character_visuals", "scene_style", "shot_density"],
      suggested_tags: {
        source: ["story or novel"],
        output: ["short drama production bible"],
        structure: ["characters", "scenes", "shots"]
      },
      suggested_questions: [
        {
          field: "episode_length",
          question: "希望每集大约多长？",
          options: ["30 seconds", "1 minute", "3 minutes"]
        }
      ],
      confidence: 0.72
    };
  }

  return {
    content_type: "image",
    user_goal: "image generation",
    intent_summary: rawInput,
    known_fields: ["subject", "scene", "style"],
    missing_fields: ["composition", "lighting", "camera", "aspect_ratio", "negative_constraints"],
    suggested_tags: {
      subject: ["young woman"],
      scene: ["rainy night", "neon street"],
      style: ["cyberpunk", "cinematic"],
      usage: ["mobile wallpaper"],
      aspect_ratio: ["9:16"],
      constraints: ["no text", "no watermark"]
    },
    suggested_questions: [
      {
        field: "aspect_ratio",
        question: "需要什么画面比例？",
        options: ["9:16", "1:1", "16:9", "4:5"]
      }
    ],
    confidence: 0.82
  };
}

function inferContentType(rawInput: string): ContentType {
  const normalized = rawInput.toLowerCase();
  if (normalized.includes("小说") || normalized.includes("短剧") || normalized.includes("剧本")) {
    return "short_drama";
  }
  if (normalized.includes("视频") || normalized.includes("短片") || normalized.includes("秒")) {
    return "video";
  }
  return "image";
}
