import { z } from "zod";

export const ContentTypeSchema = z.enum(["image", "video", "short_drama"]);
export type ContentType = z.infer<typeof ContentTypeSchema>;

export const CreativeUsageSchema = z.enum([
  "commercial_poster",
  "illustration",
  "moments_post",
  "social_share",
  "video_cover",
  "comic_storyboard"
]);
export type CreativeUsage = z.infer<typeof CreativeUsageSchema>;

export const CreativeFormatSchema = z.enum(["single_image", "series", "comic", "video", "cover"]);
export type CreativeFormat = z.infer<typeof CreativeFormatSchema>;

export const CreativeGoalSchema = z.enum(["resonance", "conversion", "showcase", "narrative", "sharing"]);
export type CreativeGoal = z.infer<typeof CreativeGoalSchema>;

export const CreativeDetailLevelSchema = z.enum(["basic", "controlled", "rich", "director"]);
export type CreativeDetailLevel = z.infer<typeof CreativeDetailLevelSchema>;

export const CreativeProfileSchema = z.object({
  usage: CreativeUsageSchema.default("illustration"),
  audience: z.string().min(1).max(160).default("泛内容受众"),
  platform: z.string().min(1).max(160).default("通用发布"),
  format: CreativeFormatSchema.default("single_image"),
  tone: z.string().min(1).max(160).default("审美完整、情绪明确"),
  goal: CreativeGoalSchema.default("resonance"),
  detailLevel: CreativeDetailLevelSchema.default("controlled"),
  visualPriorities: z.array(z.string().min(1).max(80)).default([]),
  notes: z.string().max(1000).default("")
});
export type CreativeProfile = z.infer<typeof CreativeProfileSchema>;

export const CreativeBackgroundSchema = z.object({
  context: z.string().max(2000).default(""),
  viewpoint: z.string().max(1000).default(""),
  audienceAssumption: z.string().max(1000).default(""),
  boundaries: z.string().max(1000).default("")
});
export type CreativeBackground = z.infer<typeof CreativeBackgroundSchema>;

export const CreativeVisualRoleSchema = z.object({
  role: z.string().min(1).max(120).default("photographer"),
  specialty: z.string().min(1).max(160).default("人像摄影师"),
  rationale: z.string().max(1000).default(""),
  visualLanguage: z.array(z.string().min(1).max(120)).default([]),
  promptStrategy: z.string().max(1000).default(""),
  notes: z.string().max(1000).default("")
});
export type CreativeVisualRole = z.infer<typeof CreativeVisualRoleSchema>;

export const CreativeConsistencyConceptSchema = z.object({
  label: z.string().min(1).max(120),
  anyOf: z.array(z.string().min(1).max(120)).min(1),
  weight: z.number().min(0).max(10).default(1)
});
export type CreativeConsistencyConcept = z.infer<typeof CreativeConsistencyConceptSchema>;

export const CreativeConsistencyGateSchema = z.object({
  version: z.literal("v1").default("v1"),
  enabled: z.boolean().default(true),
  coreTheme: z.string().max(300).default(""),
  minScore: z.number().min(0).max(1).default(0.75),
  requiredConcepts: z.array(CreativeConsistencyConceptSchema).default([]),
  forbiddenPositiveTerms: z.array(z.string().min(1).max(120)).default([]),
  pauseOnProviderRewrite: z.boolean().default(true),
  notes: z.string().max(1000).default("")
});
export type CreativeConsistencyGate = z.infer<typeof CreativeConsistencyGateSchema>;

export type CreativeVisualRolePreset = {
  id: string;
  label: string;
  description: string;
  role: CreativeVisualRole;
};

export const creativeVisualRolePresets: CreativeVisualRolePreset[] = [
  {
    id: "photographer",
    label: "摄影师",
    description: "强调镜头、光线、姿态、肤质、空间和真实质感。",
    role: {
      role: "photographer",
      specialty: "人像摄影师 / 时尚摄影师",
      rationale: "主题依赖人物气质、身体语言、光线与镜头调度，需要用摄影语言定义视觉表达。",
      visualLanguage: ["镜头焦段", "布光", "姿态引导", "肤质", "服装造型", "场景氛围"],
      promptStrategy: "用摄影术语组织主体、姿态、服装、光线和环境，而不是只堆叠抽象形容词。",
      notes: ""
    }
  },
  {
    id: "comic_artist",
    label: "漫画家",
    description: "强调夸张符号、分格节奏、表情动作和叙事可读性。",
    role: {
      role: "comic_artist",
      specialty: "讽刺漫画家 / 分镜漫画家",
      rationale: "主题依赖梗、反差、夸张和连续分格表达，适合用漫画语言放大信息点。",
      visualLanguage: ["分格节奏", "夸张表情", "动作线", "视觉隐喻", "对白气泡", "符号化道具"],
      promptStrategy: "优先组织画格顺序、笑点反差、角色表演和符号隐喻。",
      notes: ""
    }
  },
  {
    id: "graphic_designer",
    label: "平面设计师",
    description: "强调版式、字体、留白、层级和传播效率。",
    role: {
      role: "graphic_designer",
      specialty: "海报视觉设计师 / 社媒平面设计师",
      rationale: "主题需要在信息流或海报中快速传达，核心是视觉层级与传播识别。",
      visualLanguage: ["版式", "视觉层级", "字体区域", "留白", "色块", "符号系统"],
      promptStrategy: "优先控制构图、标题安全区、主视觉和传播符号。",
      notes: ""
    }
  },
  {
    id: "illustrator",
    label: "插画师",
    description: "强调风格化、色彩系统、笔触、叙事画面和情绪完整。",
    role: {
      role: "illustrator",
      specialty: "叙事插画师 / 概念插画师",
      rationale: "主题需要风格化审美和完整画面叙事，适合通过插画语言建立世界观与情绪。",
      visualLanguage: ["笔触", "色彩系统", "造型夸张", "环境细节", "叙事符号", "情绪氛围"],
      promptStrategy: "用插画风格、造型、色彩和叙事细节组织 prompt。",
      notes: ""
    }
  },
  {
    id: "cinematographer",
    label: "电影摄影指导",
    description: "强调镜头语言、场面调度、戏剧光和故事瞬间。",
    role: {
      role: "cinematographer",
      specialty: "电影摄影指导",
      rationale: "主题适合被处理为电影剧照或关键镜头，需要强调镜头位置、光线动机和戏剧瞬间。",
      visualLanguage: ["景别", "镜头运动感", "戏剧光", "场面调度", "色彩分级", "故事瞬间"],
      promptStrategy: "用电影摄影语言描述景别、光线、调度、情绪和画面节奏。",
      notes: ""
    }
  },
  {
    id: "art_director",
    label: "广告美术指导",
    description: "强调受众、卖点、品牌感、造型系统和视觉冲击。",
    role: {
      role: "art_director",
      specialty: "广告美术指导 / 造型总监",
      rationale: "主题需要明确受众感知和商业表达，适合用美术指导语言统一造型、场景和视觉记忆点。",
      visualLanguage: ["视觉卖点", "造型系统", "品牌质感", "场景陈设", "受众心理", "记忆点"],
      promptStrategy: "围绕受众、风格定位、主视觉和商业可用性组织 prompt。",
      notes: ""
    }
  }
];

const CreativeDetailStringArraySchema = z.array(z.string().min(1).max(160)).default([]);

export const CreativeDetailMatrixSchema = z.object({
  version: z.literal("v1").default("v1"),
  detailLevel: CreativeDetailLevelSchema.default("controlled"),
  subject: z.object({
    identity: CreativeDetailStringArraySchema,
    bodyLanguage: CreativeDetailStringArraySchema,
    expression: CreativeDetailStringArraySchema,
    relationship: CreativeDetailStringArraySchema,
    notes: z.string().max(1000).default("")
  }),
  scene: z.object({
    location: CreativeDetailStringArraySchema,
    seasonWeather: CreativeDetailStringArraySchema,
    atmosphere: CreativeDetailStringArraySchema,
    spatialLayers: CreativeDetailStringArraySchema,
    notes: z.string().max(1000).default("")
  }),
  visualLanguage: z.object({
    composition: CreativeDetailStringArraySchema,
    lighting: CreativeDetailStringArraySchema,
    colorPalette: CreativeDetailStringArraySchema,
    camera: CreativeDetailStringArraySchema,
    texture: CreativeDetailStringArraySchema,
    notes: z.string().max(1000).default("")
  }),
  characterDetail: z.object({
    wardrobe: CreativeDetailStringArraySchema,
    makeupHair: CreativeDetailStringArraySchema,
    microExpression: CreativeDetailStringArraySchema,
    action: CreativeDetailStringArraySchema,
    consistency: CreativeDetailStringArraySchema,
    notes: z.string().max(1000).default("")
  }),
  narrativeSymbol: z.object({
    metaphor: CreativeDetailStringArraySchema,
    props: CreativeDetailStringArraySchema,
    emotionArc: CreativeDetailStringArraySchema,
    themeKeywords: CreativeDetailStringArraySchema,
    notes: z.string().max(1000).default("")
  }),
  negative: z.object({
    avoid: CreativeDetailStringArraySchema,
    qualityRisks: CreativeDetailStringArraySchema,
    platformRisks: CreativeDetailStringArraySchema,
    notes: z.string().max(1000).default("")
  })
});
export type CreativeDetailMatrix = z.infer<typeof CreativeDetailMatrixSchema>;

export type CreativeProfilePreset = {
  id: CreativeUsage;
  label: string;
  description: string;
  profile: CreativeProfile;
};

export const creativeProfilePresets: CreativeProfilePreset[] = [
  {
    id: "commercial_poster",
    label: "商业海报",
    description: "强调主题凝练、视觉冲击、标题留白和转化目标。",
    profile: {
      usage: "commercial_poster",
      audience: "潜在消费者或活动受众",
      platform: "线上海报 / 物料宣发",
      format: "cover",
      tone: "商业化、清晰、高级、有记忆点",
      goal: "conversion",
      detailLevel: "rich",
      visualPriorities: ["强主体", "标题留白", "高对比", "品牌感", "一眼可读"],
      notes: ""
    }
  },
  {
    id: "illustration",
    label: "插画作品",
    description: "强调风格统一、画面细节、情绪层次和审美完整。",
    profile: {
      usage: "illustration",
      audience: "插画欣赏者与创作参考用户",
      platform: "作品集 / 插画发布",
      format: "single_image",
      tone: "诗意、完整、审美优先",
      goal: "showcase",
      detailLevel: "rich",
      visualPriorities: ["风格统一", "细节层次", "材质表现", "情绪完整"],
      notes: ""
    }
  },
  {
    id: "moments_post",
    label: "朋友圈发布",
    description: "强调轻量共鸣、清晰表达和适合个人分享的情绪尺度。",
    profile: {
      usage: "moments_post",
      audience: "熟人关系与泛社交联系人",
      platform: "朋友圈",
      format: "single_image",
      tone: "自然、共鸣、不过度商业化",
      goal: "resonance",
      detailLevel: "controlled",
      visualPriorities: ["情绪明确", "画面干净", "容易理解", "适合配文"],
      notes: ""
    }
  },
  {
    id: "social_share",
    label: "社交媒体分享",
    description: "强调滚动流里的第一眼吸引力、强符号和竖图传播。",
    profile: {
      usage: "social_share",
      audience: "社交媒体内容消费者",
      platform: "小红书 / Instagram / 信息流",
      format: "single_image",
      tone: "抓眼、清晰、具备传播符号",
      goal: "sharing",
      detailLevel: "rich",
      visualPriorities: ["竖图友好", "第一眼吸引", "强主题符号", "主体清晰"],
      notes: ""
    }
  },
  {
    id: "video_cover",
    label: "短视频封面",
    description: "强调人物或主体清晰、对比强、可容纳标题和点击欲望。",
    profile: {
      usage: "video_cover",
      audience: "短视频平台浏览用户",
      platform: "短视频封面 / 竖屏视频入口",
      format: "cover",
      tone: "直接、有冲突、有悬念",
      goal: "sharing",
      detailLevel: "controlled",
      visualPriorities: ["主体清晰", "高对比", "标题区域", "情绪冲突", "移动端可读"],
      notes: ""
    }
  },
  {
    id: "comic_storyboard",
    label: "漫画分镜",
    description: "强调连续性、角色状态、叙事节奏和镜头变化。",
    profile: {
      usage: "comic_storyboard",
      audience: "漫画读者或分镜制作用户",
      platform: "漫画套图 / 分镜生产",
      format: "comic",
      tone: "叙事清晰、角色连续、节奏可读",
      goal: "narrative",
      detailLevel: "director",
      visualPriorities: ["角色一致性", "分镜连续", "动作可读", "情绪递进", "构图变化"],
      notes: ""
    }
  }
];

export const CreateIntentRequestSchema = z.object({
  rawInput: z.string().min(1),
  contentType: ContentTypeSchema.optional(),
  creativeBackground: CreativeBackgroundSchema.optional(),
  creativeVisualRole: CreativeVisualRoleSchema.optional()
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

export const CreateCreativeGraphEdgeRequestSchema = z.object({
  sourceType: z.string().min(1).max(80),
  sourceId: z.string().min(1).max(240),
  targetType: z.string().min(1).max(80),
  targetId: z.string().min(1).max(240),
  relationType: z.string().min(1).max(80),
  confidence: z.number().min(0).max(1).optional(),
  metadata: z.record(z.unknown()).default({})
});
export type CreateCreativeGraphEdgeRequest = z.infer<typeof CreateCreativeGraphEdgeRequestSchema>;

export const CreateCreativeGraphEdgesRequestSchema = z.object({
  edges: z.array(CreateCreativeGraphEdgeRequestSchema).min(1).max(100)
});
export type CreateCreativeGraphEdgesRequest = z.infer<typeof CreateCreativeGraphEdgesRequestSchema>;

export const CreateProjectIntentSessionRequestSchema = z.object({
  rawInput: z.string().min(1),
  contentType: ContentTypeSchema.optional(),
  creativeBackground: CreativeBackgroundSchema.optional(),
  creativeVisualRole: CreativeVisualRoleSchema.optional(),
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

export const PreviewImageDirectionCardsRequestSchema = z.object({
  rawInput: z.string().min(1).max(500),
  count: z.number().int().min(1).max(16).default(16),
  targetProvider: z.string().default("generic"),
  targetModel: z.string().default("generic-image")
});
export type PreviewImageDirectionCardsRequest = z.infer<typeof PreviewImageDirectionCardsRequestSchema>;

export const QueueImageDirectionCardsRequestSchema = PreviewImageDirectionCardsRequestSchema.extend({
  route: z.string().default("image_draft"),
  mode: z.enum(["draft", "intent", "standard", "final"]).default("draft"),
  size: z.string().default("1024x1024"),
  quality: z.string().default("low"),
  priority: z.number().int().min(-100).max(100).default(50),
  maxAttempts: z.number().int().min(1).max(5).default(1)
});
export type QueueImageDirectionCardsRequest = z.infer<typeof QueueImageDirectionCardsRequestSchema>;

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

export const CreateArtistImagePromptRequestSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  positivePrompt: z.string().min(1),
  negativePrompt: z.string().optional(),
  targetProvider: z.string().optional(),
  targetModel: z.string().optional(),
  parameters: z.record(z.unknown()).default({}),
  artistPackage: z.record(z.unknown()).default({})
});
export type CreateArtistImagePromptRequest = z.infer<typeof CreateArtistImagePromptRequestSchema>;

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

export const EvaluationStatusSchema = z.enum(["completed", "failed"]);
export type EvaluationStatus = z.infer<typeof EvaluationStatusSchema>;

export const EvaluationRecommendedStrategySchema = FeedbackRegenerateStrategySchema;
export type EvaluationRecommendedStrategy = z.infer<typeof EvaluationRecommendedStrategySchema>;

export const EvaluationScoresSchema = z.object({
  briefAlignment: z.number().min(0).max(100),
  visualQuality: z.number().min(0).max(100),
  characterConsistency: z.number().min(0).max(100),
  narrativeClarity: z.number().min(0).max(100),
  promptAdherence: z.number().min(0).max(100),
  commercialUsability: z.number().min(0).max(100)
});
export type EvaluationScores = z.infer<typeof EvaluationScoresSchema>;

export const CreateEvaluationReportRequestSchema = z.object({
  force: z.boolean().default(false),
  metadata: z.record(z.unknown()).default({})
});
export type CreateEvaluationReportRequest = z.infer<typeof CreateEvaluationReportRequestSchema>;

export const ImprovementPlanStatusSchema = z.enum(["draft", "applied", "rejected"]);
export type ImprovementPlanStatus = z.infer<typeof ImprovementPlanStatusSchema>;

export const CreateImprovementPlanRequestSchema = z.object({
  metadata: z.record(z.unknown()).default({})
});
export type CreateImprovementPlanRequest = z.infer<typeof CreateImprovementPlanRequestSchema>;

export const ApplyImprovementPlanRequestSchema = z.object({
  applyPromptDelta: z.boolean().default(true),
  applyMatrixDelta: z.boolean().default(true),
  metadata: z.record(z.unknown()).default({})
});
export type ApplyImprovementPlanRequest = z.infer<typeof ApplyImprovementPlanRequestSchema>;

export const RegenerateImprovementPlanRequestSchema = z.object({
  route: z.string().optional(),
  mode: z.enum(["draft", "intent", "standard", "final"]).optional(),
  size: z.string().optional(),
  quality: z.string().optional(),
  background: z.string().optional(),
  format: z.string().optional(),
  priority: z.number().int().min(-100).max(100).default(0),
  scheduledAt: z.string().datetime().optional(),
  maxAttempts: z.number().int().min(1).max(5).default(2),
  metadata: z.record(z.unknown()).default({})
});
export type RegenerateImprovementPlanRequest = z.infer<typeof RegenerateImprovementPlanRequestSchema>;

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
