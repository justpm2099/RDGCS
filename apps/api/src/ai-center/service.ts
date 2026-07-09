import {
  IntentAnalysisSchema,
  makeMockIntentAnalysis,
  type AiCenterAssistantRequest,
  type ContentType,
  type CreativeBackground,
  type CreativeVisualRole,
  type GenerateImageRequest,
  type ImagePromptSpec,
  type IntentAnalysis
} from "@rdgcs/core";
import {
  getAiCenterRuntimeConfig,
  getPublicAiCenterConfig,
  resolveAiProvider,
  resolveAiRoute,
  type AiCenterRuntimeConfig,
  type AiProviderRuntimeConfig,
  type AiRouteConfig
} from "./config";
import {
  createOpenAiAssistantCompletion,
  generateOpenAiImage,
  type AssistantCompletionResult,
  type ImageGenerationResult
} from "./openai-provider";

export function getAiCenterStatus() {
  return getPublicAiCenterConfig();
}

export interface AiCenterHealthCheckResult {
  checkedAt: string;
  routes: Array<{
    routeKey: string;
    providerKey: string;
    modelKey: string;
    modality: AiRouteConfig["modality"];
    ok: boolean;
    live: boolean;
    latencyMs?: number;
    message: string;
    fallbacks?: Array<{
      providerKey: string;
      modelKey: string;
      ok: boolean;
      live: boolean;
      latencyMs?: number;
      message: string;
    }>;
  }>;
}

type IntentAnalysisResult = {
  analysis: IntentAnalysis;
  providerKey: string;
  modelKey: string;
  route: AiRouteConfig;
};

const intentAnalysisCache = new Map<string, { expiresAt: number; result: IntentAnalysisResult }>();

export async function runAiAssistant(
  request: AiCenterAssistantRequest
): Promise<AssistantCompletionResult & { route: AiRouteConfig }> {
  const config = getAiCenterRuntimeConfig();
  const route = resolveAiRoute(request.route, config);
  const provider = resolveAiProvider(route.providerKey, config);
  assertRouteModality(route, "text");

  return {
    ...(await createOpenAiAssistantCompletion({
      input: request.input,
      system: request.system,
      route,
      provider,
      temperature: request.temperature
    })),
    route
  };
}

export async function runIntentAnalysis(input: {
  rawInput: string;
  contentType?: ContentType;
  creativeBackground?: CreativeBackground;
  creativeVisualRole?: CreativeVisualRole;
}): Promise<IntentAnalysisResult> {
  const config = getAiCenterRuntimeConfig();
  const route = resolveAiRoute("intent", config);
  assertRouteModality(route, "text");

  const cacheKey = buildIntentCacheKey(input, route);
  const cached = readIntentCache(cacheKey);
  if (cached) return cached;

  try {
    const intentResult = await runIntentAnalysisWithRoute(input, route, config);
    writeIntentCache(cacheKey, intentResult, numberParam(route.defaultParameters.cacheTtlSeconds, 3600));
    return intentResult;
  } catch (error) {
    const fallbackResult = await tryIntentFallbackProviders(input, route, config, error);
    if (fallbackResult) return fallbackResult;

    const fallbackToMock = route.defaultParameters.fallbackToMock === true;
    const fallbackOnTimeout = route.defaultParameters.fallbackOnTimeout !== false;
    if (fallbackToMock || (fallbackOnTimeout && isTimeoutLikeError(error))) {
      const fallbackResult = {
        analysis: makeMockIntentAnalysis(input.rawInput, input.contentType),
        providerKey: "mock",
        modelKey: fallbackToMock ? "mock-intent-analysis" : "timeout-fallback-intent-analysis",
        route
      };
      writeIntentCache(cacheKey, fallbackResult, Math.min(numberParam(route.defaultParameters.cacheTtlSeconds, 3600), 600));
      return fallbackResult;
    }
    throw error;
  }
}

export async function runAiCenterHealthCheck(input?: {
  routeKeys?: string[];
  live?: boolean;
}): Promise<AiCenterHealthCheckResult> {
  const config = getAiCenterRuntimeConfig();
  const routeKeys = input?.routeKeys?.length ? input.routeKeys : Object.keys(config.routes);
  const live = input?.live !== false;
  const routes = [];

  for (const routeKey of routeKeys) {
    const route = config.routes[routeKey];
    if (!route) {
      routes.push({
        routeKey,
        providerKey: "-",
        modelKey: "-",
        modality: "text" as const,
        ok: false,
        live: false,
        message: "Route is not configured."
      });
      continue;
    }
    routes.push(await checkRoute(route, config, live));
  }

  return {
    checkedAt: new Date().toISOString(),
    routes
  };
}

export async function runImageGeneration(input: {
  prompt: ImagePromptSpec;
  request: GenerateImageRequest;
}): Promise<ImageGenerationResult & { route: AiRouteConfig }> {
  const config = getAiCenterRuntimeConfig();
  const route = resolveAiRoute(resolveImageRouteKey(input.request), config);
  const provider = resolveAiProvider(route.providerKey, config);
  assertRouteModality(route, "image");

  return {
    ...(await generateOpenAiImage({
      prompt: input.prompt,
      route,
      provider,
      overrides: {
        size: input.request.size,
        quality: input.request.quality,
        background: input.request.background,
        format: input.request.format
      }
    })),
    route
  };
}

export function buildAiCenterCatalog(config: AiCenterRuntimeConfig = getAiCenterRuntimeConfig()) {
  const providers = Object.values(config.providers).map((provider) => ({
    providerKey: provider.providerKey,
    displayName: provider.displayName,
    baseUrl: provider.baseUrl,
    capabilities: provider.capabilities,
    metadata: publicProviderMetadata(provider),
    enabled: true
  }));

  const seenModels = new Set<string>();
  const models = Object.values(config.routes).flatMap((route) => {
    const key = `${route.providerKey}:${route.modelKey}`;
    if (seenModels.has(key)) return [];
    seenModels.add(key);

    return [
      {
        providerKey: route.providerKey,
        modelKey: route.modelKey,
        displayName: route.modelKey,
        modality: route.modality,
        capabilities: { [route.modality]: true },
        defaultParameters: route.defaultParameters,
        enabled: true
      }
    ];
  });

  return { providers, models };
}

export class AiCenterRouteError extends Error {
  statusCode = 400;
  code = "ai_center_route_error";
}

function assertRouteModality(route: AiRouteConfig, expected: "text" | "image") {
  if (route.modality !== expected) {
    throw new AiCenterRouteError(
      `AI route "${route.routeKey}" is configured for "${route.modality}", not "${expected}".`
    );
  }
}

function resolveImageRouteKey(request: GenerateImageRequest) {
  if (request.route !== "image") return request.route;
  if (request.mode === "draft" || request.mode === "intent") return "image_draft";
  return request.route;
}

function publicProviderMetadata(provider: AiProviderRuntimeConfig) {
  return {
    ...provider.metadata,
    apiKeyConfigured: provider.apiKeyConfigured
  };
}

async function runIntentAnalysisWithRoute(
  input: {
    rawInput: string;
    contentType?: ContentType;
    creativeBackground?: CreativeBackground;
    creativeVisualRole?: CreativeVisualRole;
  },
  route: AiRouteConfig,
  config: AiCenterRuntimeConfig
): Promise<IntentAnalysisResult> {
  const provider = resolveAiProvider(route.providerKey, config);
  assertRouteModality(route, "text");
  assertProviderSupportsText(provider);

  const timeoutSeconds = numberParam(route.defaultParameters.timeoutSeconds, 25);
  const result = await createOpenAiAssistantCompletion({
    input: buildIntentAnalysisUserPrompt(input.rawInput, input.contentType, input.creativeBackground, input.creativeVisualRole),
    system: intentAnalysisSystemPrompt,
    route,
    provider: withProviderTimeout(provider, timeoutSeconds)
  });
  const analysis = IntentAnalysisSchema.parse(parseJsonObject(result.text));
  return {
    analysis,
    providerKey: result.providerKey,
    modelKey: result.modelKey,
    route
  };
}

async function tryIntentFallbackProviders(
  input: {
    rawInput: string;
    contentType?: ContentType;
    creativeBackground?: CreativeBackground;
    creativeVisualRole?: CreativeVisualRole;
  },
  route: AiRouteConfig,
  config: AiCenterRuntimeConfig,
  originalError: unknown
) {
  const providerKeys = readStringArrayParam(route.defaultParameters.fallbackProviders);
  for (const providerKey of providerKeys) {
    const provider = config.providers[providerKey];
    if (!provider || !provider.capabilities.text || !provider.apiKeyConfigured) continue;
    const fallbackRoute: AiRouteConfig = {
      ...route,
      providerKey,
      modelKey: readTextModel(provider, route.modelKey),
      defaultParameters: {
        ...route.defaultParameters,
        timeoutSeconds: numberParam(route.defaultParameters.fallbackTimeoutSeconds, 90),
        fallbackOf: route.providerKey
      }
    };
    const cacheKey = buildIntentCacheKey(input, fallbackRoute);
    const cached = readIntentCache(cacheKey);
    if (cached) return cached;

    try {
      const result = await runIntentAnalysisWithRoute(input, fallbackRoute, config);
      writeIntentCache(cacheKey, result, numberParam(route.defaultParameters.cacheTtlSeconds, 3600));
      return result;
    } catch (fallbackError) {
      console.warn("AI Center intent fallback provider failed", {
        providerKey,
        originalError: errorMessage(originalError),
        fallbackError: errorMessage(fallbackError)
      });
    }
  }
  return null;
}

async function checkRoute(route: AiRouteConfig, config: AiCenterRuntimeConfig, live: boolean) {
  const startedAt = Date.now();
  const provider = config.providers[route.providerKey];
  const base = {
    routeKey: route.routeKey,
    providerKey: route.providerKey,
    modelKey: route.modelKey,
    modality: route.modality,
    live: false
  };
  if (!provider) {
    return { ...base, ok: false, message: "Provider is not configured.", fallbacks: await checkFallbackRoutes(route, config, live) };
  }
  if (!provider.apiKeyConfigured) {
    return {
      ...base,
      ok: false,
      message: "Provider API key is not configured.",
      fallbacks: await checkFallbackRoutes(route, config, live)
    };
  }
  if (route.modality !== "text" || !live) {
    return {
      ...base,
      ok: true,
      message: "Configuration check passed.",
      fallbacks: await checkFallbackRoutes(route, config, live)
    };
  }
  if (!provider.capabilities.text) {
    return {
      ...base,
      ok: false,
      message: "Provider does not declare text capability.",
      fallbacks: await checkFallbackRoutes(route, config, live)
    };
  }

  try {
    const healthRoute = {
      ...route,
      modelKey: readTextModel(provider, route.modelKey),
      defaultParameters: {
        ...route.defaultParameters,
        timeoutSeconds: Math.min(numberParam(route.defaultParameters.timeoutSeconds, 25), 15)
      }
    };
    await createOpenAiAssistantCompletion({
      input: "Return exactly: OK",
      system: "You are an API health checker. Return exactly OK.",
      route: healthRoute,
      provider: withProviderTimeout(provider, 15),
      temperature: 0
    });
    return {
      ...base,
      modelKey: healthRoute.modelKey,
      ok: true,
      live: true,
      latencyMs: Date.now() - startedAt,
      message: "Live text check passed.",
      fallbacks: await checkFallbackRoutes(route, config, live)
    };
  } catch (error) {
    return {
      ...base,
      ok: false,
      live: true,
      latencyMs: Date.now() - startedAt,
      message: errorMessage(error),
      fallbacks: await checkFallbackRoutes(route, config, live)
    };
  }
}

async function checkFallbackRoutes(route: AiRouteConfig, config: AiCenterRuntimeConfig, live: boolean) {
  if (route.modality !== "text") return undefined;
  const providerKeys = readStringArrayParam(route.defaultParameters.fallbackProviders);
  if (providerKeys.length === 0) return undefined;
  const checks = [];

  for (const providerKey of providerKeys) {
    const startedAt = Date.now();
    const provider = config.providers[providerKey];
    const base = {
      providerKey,
      modelKey: provider ? readTextModel(provider, route.modelKey) : route.modelKey,
      live: false
    };
    if (!provider) {
      checks.push({ ...base, ok: false, message: "Provider is not configured." });
      continue;
    }
    if (!provider.apiKeyConfigured) {
      checks.push({ ...base, ok: false, message: "Provider API key is not configured." });
      continue;
    }
    if (!provider.capabilities.text) {
      checks.push({ ...base, ok: false, message: "Provider does not declare text capability." });
      continue;
    }
    if (!live) {
      checks.push({ ...base, ok: true, message: "Configuration check passed." });
      continue;
    }

    try {
      await createOpenAiAssistantCompletion({
        input: "Return exactly: OK",
        system: "You are an API health checker. Return exactly OK.",
        route: {
          ...route,
          providerKey,
          modelKey: base.modelKey
        },
        provider: withProviderTimeout(provider, 15),
        temperature: 0
      });
      checks.push({
        ...base,
        ok: true,
        live: true,
        latencyMs: Date.now() - startedAt,
        message: "Live text fallback check passed."
      });
    } catch (error) {
      checks.push({
        ...base,
        ok: false,
        live: true,
        latencyMs: Date.now() - startedAt,
        message: errorMessage(error)
      });
    }
  }

  return checks;
}

function assertProviderSupportsText(provider: AiProviderRuntimeConfig) {
  if (!provider.capabilities.text) {
    throw new AiCenterRouteError(`Provider "${provider.providerKey}" does not support text routes.`);
  }
}

function readTextModel(provider: AiProviderRuntimeConfig, fallback: string) {
  return typeof provider.metadata.textModel === "string" && provider.metadata.textModel.trim()
    ? provider.metadata.textModel
    : fallback;
}

function readStringArrayParam(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.length > 0) : [];
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function buildIntentCacheKey(
  input: {
    rawInput: string;
    contentType?: ContentType;
    creativeBackground?: CreativeBackground;
    creativeVisualRole?: CreativeVisualRole;
  },
  route: AiRouteConfig
) {
  return JSON.stringify({
    rawInput: input.rawInput.trim().replace(/\s+/g, " ").toLowerCase(),
    contentType: input.contentType ?? null,
    creativeBackground: normalizeCreativeBackground(input.creativeBackground),
    creativeVisualRole: normalizeCreativeVisualRole(input.creativeVisualRole),
    providerKey: route.providerKey,
    modelKey: route.modelKey
  });
}

function readIntentCache(cacheKey: string) {
  const cached = intentAnalysisCache.get(cacheKey);
  if (!cached) return null;
  if (cached.expiresAt <= Date.now()) {
    intentAnalysisCache.delete(cacheKey);
    return null;
  }
  return cached.result;
}

function writeIntentCache(cacheKey: string, result: IntentAnalysisResult, ttlSeconds: number) {
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) return;
  intentAnalysisCache.set(cacheKey, {
    expiresAt: Date.now() + ttlSeconds * 1000,
    result
  });
}

function withProviderTimeout(provider: AiProviderRuntimeConfig, timeoutSeconds: number): AiProviderRuntimeConfig {
  if (!Number.isFinite(timeoutSeconds) || timeoutSeconds <= 0) return provider;
  return {
    ...provider,
    metadata: {
      ...provider.metadata,
      timeoutSeconds
    }
  };
}

function numberParam(value: unknown, fallback: number) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function isTimeoutLikeError(error: unknown) {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    return message.includes("timed out") || message.includes("timeout") || message.includes("aborted");
  }
  return false;
}

const intentAnalysisSystemPrompt = [
  "你是 RDGCS 的创作意图架构师。",
  "你的任务是把用户自然语言创作需求拆成可交互确认的结构化 JSON。",
  "如果用户提供了创作背景，你必须优先理解其事件来源、表达观点、受众共识与表达边界；不要把背景当作画面元素机械堆叠。",
  "如果用户提供了视觉角色，你必须按该职业的视觉语言组织建议；例如摄影师重视镜头、光线、姿态和质感，漫画家重视分格、夸张和符号。",
  "intent_summary 应整合创作主题与创作背景，明确真正的创作意图。",
  "suggested_tags 应包含能服务创作背景与视觉角色的隐喻、情绪、专业视觉语言、风险边界或传播语境维度。",
  "只输出 JSON，不输出 Markdown、代码块或解释。",
  "JSON 字段必须包含：content_type、user_goal、intent_summary、known_fields、missing_fields、suggested_tags、suggested_questions、confidence。",
  "content_type 只能是 image、video、short_drama。",
  "suggested_tags 是对象，key 是维度名，value 是字符串数组。",
  "suggested_questions 每项包含 field、question、options。",
  "confidence 是 0 到 1 的数字。"
].join("\n");

function buildIntentAnalysisUserPrompt(
  rawInput: string,
  contentType?: ContentType,
  creativeBackground?: CreativeBackground,
  creativeVisualRole?: CreativeVisualRole
) {
  return JSON.stringify(
    {
      raw_input: rawInput,
      creative_background: normalizeCreativeBackground(creativeBackground),
      creative_visual_role: normalizeCreativeVisualRole(creativeVisualRole),
      forced_content_type: contentType ?? null,
      language: "zh-CN",
      output_contract: {
        content_type: "image | video | short_drama",
        user_goal: "string",
        intent_summary: "string",
        known_fields: ["string"],
        missing_fields: ["string"],
        suggested_tags: { dimension: ["string"] },
        suggested_questions: [{ field: "string", question: "string", options: ["string"] }],
        confidence: 0.8
      }
    },
    null,
    2
  );
}

function normalizeCreativeBackground(background: CreativeBackground | undefined) {
  if (!background) return null;
  const normalized = {
    context: background.context?.trim() ?? "",
    viewpoint: background.viewpoint?.trim() ?? "",
    audience_assumption: background.audienceAssumption?.trim() ?? "",
    boundaries: background.boundaries?.trim() ?? ""
  };
  return Object.values(normalized).some(Boolean) ? normalized : null;
}

function normalizeCreativeVisualRole(role: CreativeVisualRole | undefined) {
  if (!role) return null;
  const normalized = {
    role: role.role?.trim() ?? "",
    specialty: role.specialty?.trim() ?? "",
    rationale: role.rationale?.trim() ?? "",
    visual_language: role.visualLanguage?.map((item) => item.trim()).filter(Boolean) ?? [],
    prompt_strategy: role.promptStrategy?.trim() ?? "",
    notes: role.notes?.trim() ?? ""
  };
  return normalized.role || normalized.specialty || normalized.visual_language.length > 0 ? normalized : null;
}

function parseJsonObject(text: string) {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) throw new AiCenterRouteError("AI intent analysis did not return JSON.");
    return JSON.parse(match[0]) as unknown;
  }
}
