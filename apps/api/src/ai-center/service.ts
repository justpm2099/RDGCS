import {
  IntentAnalysisSchema,
  makeMockIntentAnalysis,
  type AiCenterAssistantRequest,
  type ContentType,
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
}): Promise<IntentAnalysisResult> {
  const config = getAiCenterRuntimeConfig();
  const route = resolveAiRoute("intent", config);
  const provider = resolveAiProvider(route.providerKey, config);
  assertRouteModality(route, "text");

  const cacheKey = buildIntentCacheKey(input, route);
  const cached = readIntentCache(cacheKey);
  if (cached) return cached;

  try {
    const timeoutSeconds = numberParam(route.defaultParameters.timeoutSeconds, 25);
    const result = await createOpenAiAssistantCompletion({
      input: buildIntentAnalysisUserPrompt(input.rawInput, input.contentType),
      system: intentAnalysisSystemPrompt,
      route,
      provider: withProviderTimeout(provider, timeoutSeconds)
    });
    const analysis = IntentAnalysisSchema.parse(parseJsonObject(result.text));
    const intentResult = {
      analysis,
      providerKey: result.providerKey,
      modelKey: result.modelKey,
      route
    };
    writeIntentCache(cacheKey, intentResult, numberParam(route.defaultParameters.cacheTtlSeconds, 3600));
    return intentResult;
  } catch (error) {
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

function buildIntentCacheKey(input: { rawInput: string; contentType?: ContentType }, route: AiRouteConfig) {
  return JSON.stringify({
    rawInput: input.rawInput.trim().replace(/\s+/g, " ").toLowerCase(),
    contentType: input.contentType ?? null,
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
  "只输出 JSON，不输出 Markdown、代码块或解释。",
  "JSON 字段必须包含：content_type、user_goal、intent_summary、known_fields、missing_fields、suggested_tags、suggested_questions、confidence。",
  "content_type 只能是 image、video、short_drama。",
  "suggested_tags 是对象，key 是维度名，value 是字符串数组。",
  "suggested_questions 每项包含 field、question、options。",
  "confidence 是 0 到 1 的数字。"
].join("\n");

function buildIntentAnalysisUserPrompt(rawInput: string, contentType?: ContentType) {
  return JSON.stringify(
    {
      raw_input: rawInput,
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
