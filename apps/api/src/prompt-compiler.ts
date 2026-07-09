import {
  CreativeBackgroundSchema,
  CreativeDetailMatrixSchema,
  CreativeProfileSchema,
  CreativeVisualRoleSchema,
  creativeProfilePresets,
  type CreativeBackground,
  type CreativeDetailLevel,
  type CreativeDetailMatrix,
  type CreativeProfile,
  type CreativeVisualRole,
  type CreativeUsage,
  type ImagePromptSpec,
  type TagSet
} from "@rdgcs/core";

const promptOrder = [
  "subject",
  "scene",
  "style",
  "composition",
  "lighting",
  "camera",
  "mood",
  "usage",
  "details"
];

const negativeCategories = new Set(["constraints", "negative_constraints", "negative"]);

const imageGenerationBoundaryPolicy = {
  version: "image_generation_boundary_v1",
  mode: "provider_boundary_first",
  hard_boundaries: ["no explicit genital exposure", "no sexualized minors or childlike sexualization"],
  extra_default_censorship: false
};

export function compileImagePrompt(input: {
  tags: TagSet["tags"];
  targetProvider: string;
  targetModel: string;
  creativeProfile?: unknown;
  creativeBackground?: unknown;
  creativeVisualRole?: unknown;
  creativeDetailMatrix?: unknown;
}): ImagePromptSpec {
  const creativeProfile = readCreativeProfile(input.creativeProfile);
  const creativeBackground = readCreativeBackground(input.creativeBackground);
  const creativeVisualRole = readCreativeVisualRole(input.creativeVisualRole);
  const creativeDetailMatrix = readCreativeDetailMatrix(input.creativeDetailMatrix, creativeProfile);
  const profilePreset = creativeProfile
    ? creativeProfilePresets.find((item) => item.id === creativeProfile.usage)
    : undefined;
  const profileStrategy = creativeProfile ? profileStrategies[creativeProfile.usage] : null;
  const matrixPositiveParts = creativeDetailMatrix ? buildMatrixPositiveParts(creativeDetailMatrix) : [];
  const matrixNegativeParts = creativeDetailMatrix ? buildMatrixNegativeParts(creativeDetailMatrix) : [];
  const backgroundPositiveParts = creativeBackground ? buildBackgroundPositiveParts(creativeBackground) : [];
  const backgroundNegativeParts = creativeBackground ? buildBackgroundNegativeParts(creativeBackground) : [];
  const visualRolePositiveParts = creativeVisualRole ? buildVisualRolePositiveParts(creativeVisualRole) : [];
  const profileParts = creativeProfile
    ? compact([
        profilePreset?.label ? `作品用途：${profilePreset.label}` : "",
        profileStrategy?.positive,
        `目标受众：${creativeProfile.audience}`,
        `发布平台：${creativeProfile.platform}`,
        `表达语气：${creativeProfile.tone}`,
        creativeProfile.visualPriorities.length > 0
          ? `视觉优先级：${creativeProfile.visualPriorities.join("、")}`
          : "",
        creativeProfile.notes ? `创作备注：${creativeProfile.notes}` : ""
      ])
    : [];
  const positiveParts = promptOrder.flatMap((key) => input.tags[key] ?? []);
  const extraPositive = Object.entries(input.tags)
    .filter(([key]) => !promptOrder.includes(key) && !negativeCategories.has(key))
    .flatMap(([, values]) => values);
  const negativeParts = Object.entries(input.tags)
    .filter(([key]) => negativeCategories.has(key))
    .flatMap(([, values]) => values);

  const aspectRatio = input.tags.aspect_ratio?.[0] ?? profileStrategy?.aspectRatio ?? "1:1";
  const detailLevel = creativeDetailMatrix?.detailLevel ?? creativeProfile?.detailLevel ?? "controlled";
  const detailEnhancers = detailEnhancersByLevel[detailLevel];
  const style = compact([
    input.tags.style?.join(", "),
    profilePreset?.label,
    creativeProfile?.tone,
    profileStrategy?.style
  ]).join(", ");
  const positivePrompt = unique([
    ...profileParts,
    ...backgroundPositiveParts,
    ...visualRolePositiveParts,
    ...positiveParts,
    ...matrixPositiveParts,
    ...extraPositive,
    ...detailEnhancers,
    profileStrategy?.quality,
    "professional quality"
  ]).join(", ");
  const negativePrompt = [
    ...matrixNegativeParts,
    ...backgroundNegativeParts,
    ...negativeParts,
    ...(profileStrategy?.negative ?? []),
    "low quality",
    "blurry",
    "distorted anatomy",
    "extra fingers",
    "watermark",
    "unreadable text"
  ]
    .filter(Boolean)
    .join(", ");

  return {
    type: "image_prompt",
    target_provider: input.targetProvider,
    target_model: input.targetModel,
    positive_prompt: positivePrompt,
    negative_prompt: negativePrompt,
    parameters: {
      aspect_ratio: aspectRatio,
      style: style || "high quality",
      creative_profile: creativeProfile
        ? {
            usage: creativeProfile.usage,
            audience: creativeProfile.audience,
            platform: creativeProfile.platform,
            format: creativeProfile.format,
            goal: creativeProfile.goal,
            detail_level: creativeProfile.detailLevel,
            visual_priorities: creativeProfile.visualPriorities
          }
        : undefined,
      creative_background: creativeBackground
        ? {
            has_context: Boolean(creativeBackground.context.trim()),
            has_viewpoint: Boolean(creativeBackground.viewpoint.trim()),
            has_audience_assumption: Boolean(creativeBackground.audienceAssumption.trim()),
            has_boundaries: Boolean(creativeBackground.boundaries.trim())
          }
        : undefined,
      creative_visual_role: creativeVisualRole
        ? {
            role: creativeVisualRole.role,
            specialty: creativeVisualRole.specialty,
            visual_language: creativeVisualRole.visualLanguage
          }
        : undefined,
      creative_detail_matrix: creativeDetailMatrix
        ? {
            version: creativeDetailMatrix.version,
            detail_level: creativeDetailMatrix.detailLevel,
            filled_dimensions: countMatrixValues(creativeDetailMatrix)
          }
        : undefined,
      content_boundary_policy: imageGenerationBoundaryPolicy
    },
    explanation: {
      zh: creativeProfile || creativeBackground || creativeVisualRole || creativeDetailMatrix
        ? "根据用户确认后的标签，并结合创作定位、创作背景、视觉角色与创作细节矩阵，编译为维度感知图片生成 prompt。"
        : "根据用户确认后的标签，按主体、场景、风格、构图、光线、镜头和约束顺序编译为图片生成 prompt。"
    }
  };
}

const detailEnhancersByLevel: Record<CreativeDetailLevel, string[]> = {
  basic: ["clear subject", "clean composition"],
  controlled: ["controlled composition", "intentional visual hierarchy", "consistent style"],
  rich: ["rich environmental details", "layered mood", "refined material textures", "subtle emotional cues"],
  director: [
    "director-level visual planning",
    "precise camera language",
    "continuity-aware character design",
    "narrative visual rhythm"
  ]
};

const profileStrategies: Record<
  CreativeUsage,
  {
    positive: string;
    style: string;
    quality: string;
    aspectRatio: string;
    negative: string[];
  }
> = {
  commercial_poster: {
    positive: "commercial poster design, strong focal subject, clean headline space, brand-ready visual hierarchy",
    style: "premium advertising visual",
    quality: "high-impact campaign quality",
    aspectRatio: "4:5",
    negative: ["cluttered layout", "weak focal point", "busy background", "unreadable headline area"]
  },
  illustration: {
    positive: "complete illustration artwork, cohesive art direction, expressive atmosphere, portfolio-ready finish",
    style: "finished editorial illustration",
    quality: "gallery-quality illustration detail",
    aspectRatio: "1:1",
    negative: ["generic stock image look", "inconsistent rendering style", "flat atmosphere"]
  },
  moments_post: {
    positive: "personal social post image, natural emotional resonance, clean readable scene, suitable for caption pairing",
    style: "warm lifestyle visual",
    quality: "authentic sharing quality",
    aspectRatio: "4:5",
    negative: ["overly commercial advertising tone", "excessive visual noise", "hard-sell design"]
  },
  social_share: {
    positive: "social media share visual, scroll-stopping first impression, strong symbolic hook, mobile-friendly composition",
    style: "high-engagement social visual",
    quality: "feed-ready polished quality",
    aspectRatio: "9:16",
    negative: ["tiny unreadable subject", "low contrast thumbnail", "unclear theme"]
  },
  video_cover: {
    positive: "short video cover image, bold emotional hook, title-safe negative space, clickable mobile thumbnail",
    style: "dramatic video thumbnail",
    quality: "thumbnail-ready high contrast quality",
    aspectRatio: "9:16",
    negative: ["flat thumbnail", "unclear emotion", "no title-safe area", "low mobile readability"]
  },
  comic_storyboard: {
    positive: "comic storyboard frame, readable action, character continuity, narrative camera blocking, panel-ready composition",
    style: "sequential art production frame",
    quality: "storyboard-ready clean visual continuity",
    aspectRatio: "16:9",
    negative: ["inconsistent character design", "unclear action direction", "confusing panel composition"]
  }
};

function readCreativeProfile(input: unknown): CreativeProfile | null {
  const parsed = CreativeProfileSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

function readCreativeBackground(input: unknown): CreativeBackground | null {
  const parsed = CreativeBackgroundSchema.safeParse(input);
  if (!parsed.success) return null;
  return [parsed.data.context, parsed.data.viewpoint, parsed.data.audienceAssumption, parsed.data.boundaries].some((value) =>
    value.trim()
  )
    ? parsed.data
    : null;
}

function readCreativeVisualRole(input: unknown): CreativeVisualRole | null {
  const parsed = CreativeVisualRoleSchema.safeParse(input);
  if (!parsed.success) return null;
  return [parsed.data.role, parsed.data.specialty, parsed.data.rationale, parsed.data.promptStrategy, parsed.data.notes].some(
    (value) => value.trim()
  ) || parsed.data.visualLanguage.length > 0
    ? parsed.data
    : null;
}

function readCreativeDetailMatrix(input: unknown, profile: CreativeProfile | null): CreativeDetailMatrix | null {
  const parsed = CreativeDetailMatrixSchema.safeParse(input);
  if (parsed.success) return parsed.data;
  if (!profile) return null;
  return null;
}

function buildMatrixPositiveParts(matrix: CreativeDetailMatrix): string[] {
  return compact([
    labelValues("主体身份", matrix.subject.identity),
    labelValues("肢体语言", matrix.subject.bodyLanguage),
    labelValues("表情", matrix.subject.expression),
    labelValues("人物关系", matrix.subject.relationship),
    matrix.subject.notes,
    labelValues("场景地点", matrix.scene.location),
    labelValues("季节天气", matrix.scene.seasonWeather),
    labelValues("场景氛围", matrix.scene.atmosphere),
    labelValues("空间层次", matrix.scene.spatialLayers),
    matrix.scene.notes,
    labelValues("构图", matrix.visualLanguage.composition),
    labelValues("光线", matrix.visualLanguage.lighting),
    labelValues("色彩", matrix.visualLanguage.colorPalette),
    labelValues("镜头", matrix.visualLanguage.camera),
    labelValues("质感", matrix.visualLanguage.texture),
    matrix.visualLanguage.notes,
    labelValues("服装", matrix.characterDetail.wardrobe),
    labelValues("妆发", matrix.characterDetail.makeupHair),
    labelValues("微表情", matrix.characterDetail.microExpression),
    labelValues("动作", matrix.characterDetail.action),
    labelValues("角色一致性", matrix.characterDetail.consistency),
    matrix.characterDetail.notes,
    labelValues("隐喻", matrix.narrativeSymbol.metaphor),
    labelValues("道具符号", matrix.narrativeSymbol.props),
    labelValues("情绪弧线", matrix.narrativeSymbol.emotionArc),
    labelValues("主题关键词", matrix.narrativeSymbol.themeKeywords),
    matrix.narrativeSymbol.notes
  ]);
}

function buildMatrixNegativeParts(matrix: CreativeDetailMatrix): string[] {
  return compact([
    ...matrix.negative.avoid,
    ...matrix.negative.qualityRisks,
    ...matrix.negative.platformRisks,
    matrix.negative.notes
  ]);
}

function buildBackgroundPositiveParts(background: CreativeBackground): string[] {
  return compact([
    background.context ? `创作背景：${background.context}` : "",
    background.viewpoint ? `表达观点：${background.viewpoint}` : "",
    background.audienceAssumption ? `受众共识：${background.audienceAssumption}` : ""
  ]);
}

function buildBackgroundNegativeParts(background: CreativeBackground): string[] {
  return compact([background.boundaries ? `表达边界：${background.boundaries}` : ""]);
}

function buildVisualRolePositiveParts(role: CreativeVisualRole): string[] {
  return compact([
    role.specialty ? `视觉角色：${role.specialty}` : "",
    role.rationale ? `角色判断：${role.rationale}` : "",
    role.visualLanguage.length ? `专业视觉语言：${role.visualLanguage.join("、")}` : "",
    role.promptStrategy ? `视觉执行策略：${role.promptStrategy}` : "",
    role.notes ? `视觉角色备注：${role.notes}` : ""
  ]);
}

function labelValues(label: string, values: string[]) {
  return values.length > 0 ? `${label}：${values.join("、")}` : "";
}

function compact(values: Array<string | null | undefined | false>): string[] {
  return values.map((value) => (typeof value === "string" ? value.trim() : "")).filter(Boolean);
}

function unique(values: Array<string | null | undefined | false>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of compact(values)) {
    const key = value.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

function countMatrixValues(matrix: CreativeDetailMatrix) {
  return [
    matrix.subject.identity,
    matrix.subject.bodyLanguage,
    matrix.subject.expression,
    matrix.subject.relationship,
    matrix.scene.location,
    matrix.scene.seasonWeather,
    matrix.scene.atmosphere,
    matrix.scene.spatialLayers,
    matrix.visualLanguage.composition,
    matrix.visualLanguage.lighting,
    matrix.visualLanguage.colorPalette,
    matrix.visualLanguage.camera,
    matrix.visualLanguage.texture,
    matrix.characterDetail.wardrobe,
    matrix.characterDetail.makeupHair,
    matrix.characterDetail.microExpression,
    matrix.characterDetail.action,
    matrix.characterDetail.consistency,
    matrix.narrativeSymbol.metaphor,
    matrix.narrativeSymbol.props,
    matrix.narrativeSymbol.emotionArc,
    matrix.narrativeSymbol.themeKeywords,
    matrix.negative.avoid,
    matrix.negative.qualityRisks,
    matrix.negative.platformRisks
  ].reduce((total, values) => total + values.length, 0);
}
