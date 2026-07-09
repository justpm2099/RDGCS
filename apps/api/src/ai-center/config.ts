import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type AiModality = "text" | "image" | "video" | "audio" | "multimodal";

export interface AiProviderRuntimeConfig {
  providerKey: string;
  displayName: string;
  baseUrl: string;
  wireApi: "responses" | "openai-compatible";
  apiKey?: string;
  apiKeyConfigured: boolean;
  capabilities: Record<string, boolean>;
  metadata: Record<string, unknown>;
}

export interface AiRouteConfig {
  routeKey: string;
  providerKey: string;
  modelKey: string;
  modality: AiModality;
  defaultParameters: Record<string, unknown>;
}

export interface AiCostRuntimeConfig {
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
}

export interface AiCenterRuntimeConfig {
  secretsFile: string;
  providers: Record<string, AiProviderRuntimeConfig>;
  routes: Record<string, AiRouteConfig>;
  costEstimates: AiCostRuntimeConfig;
}

interface OpenAiSecretsFileConfig {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  reviewModel?: string;
  reasoningEffort?: string;
  disableResponseStorage?: boolean;
  providerName?: string;
  wireApi?: "responses" | "openai-compatible";
}

interface ImageSecretsFileConfig {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  draftModel?: string;
  textModel?: string;
  size?: string;
  quality?: string;
  timeoutSeconds?: string;
  providerKey?: string;
}

const defaultSecretsFile = fileURLToPath(
  new URL("../../../../API-Key/OPENAI API KEY.md", import.meta.url)
);
const defaultImageSecretsFile = fileURLToPath(
  new URL("../../../../API-Key/openai-api key-image 2.md", import.meta.url)
);

export function getAiCenterRuntimeConfig(): AiCenterRuntimeConfig {
  const secretsFile = process.env.AI_CENTER_SECRETS_FILE || process.env.OPENAI_API_KEY_FILE || defaultSecretsFile;
  const imageSecretsFile =
    process.env.AI_CENTER_IMAGE_SECRETS_FILE ||
    process.env.GPT_IMAGE_2_API_KEY_FILE ||
    defaultImageSecretsFile;
  const openAiFileConfig = readOpenAiSecretsFile(secretsFile);
  const imageFileConfig = readImageSecretsFile(imageSecretsFile);
  const defaultProvider = normalizeProviderKey(
    process.env.AI_CENTER_DEFAULT_PROVIDER || openAiFileConfig.providerName || "openai"
  );

  const openAiBaseUrl =
    process.env.OPENAI_BASE_URL || openAiFileConfig.baseUrl || "https://api.openai.com";
  const openAiModel =
    process.env.OPENAI_ASSISTANT_MODEL || process.env.AI_CENTER_ASSISTANT_MODEL || openAiFileConfig.model || "gpt-5";
  const openAiReviewModel =
    process.env.OPENAI_REVIEW_MODEL || process.env.AI_CENTER_REVIEW_MODEL || openAiFileConfig.reviewModel || openAiModel;
  const openAiImageModel =
    process.env.OPENAI_IMAGE_MODEL ||
    process.env.AI_CENTER_IMAGE_MODEL ||
    imageFileConfig.model ||
    "gpt-image-2";
  const openAiDraftImageModel =
    process.env.OPENAI_IMAGE_DRAFT_MODEL ||
    process.env.AI_CENTER_IMAGE_DRAFT_MODEL ||
    imageFileConfig.draftModel ||
    imageFileConfig.model ||
    "gpt-image-2";
  const openAiProviderKey = "openai";
  const imageProviderKey = normalizeProviderKey(
    process.env.IMAGE_GENERATION_PROVIDER || imageFileConfig.providerKey || "gpt-image-2"
  );
  const imageProviderTextEnabled = process.env.AI_CENTER_IMAGE_TEXT_ENABLED !== "false";
  const imageProviderTextModel =
    process.env.AI_CENTER_IMAGE_TEXT_MODEL ||
    process.env.GPT_IMAGE_2_TEXT_MODEL ||
    imageFileConfig.textModel ||
    process.env.AI_CENTER_INTENT_FALLBACK_MODEL ||
    process.env.AI_CENTER_INTENT_MODEL ||
    openAiModel;

  const providers: Record<string, AiProviderRuntimeConfig> = {
    [openAiProviderKey]: {
      providerKey: openAiProviderKey,
      displayName: openAiFileConfig.providerName || "OpenAI",
      baseUrl: normalizeOpenAiBaseUrl(openAiBaseUrl),
      wireApi: openAiFileConfig.wireApi || "responses",
      apiKey: process.env.OPENAI_API_KEY || openAiFileConfig.apiKey,
      apiKeyConfigured: Boolean(process.env.OPENAI_API_KEY || openAiFileConfig.apiKey),
      capabilities: { text: true, image: true, multimodal: true },
      metadata: {
        secretsFile,
        reasoningEffort: process.env.OPENAI_REASONING_EFFORT || openAiFileConfig.reasoningEffort,
        disableResponseStorage: openAiFileConfig.disableResponseStorage ?? true
      }
    },
    [imageProviderKey]: {
      providerKey: imageProviderKey,
      displayName: "GPT Image 2",
      baseUrl: normalizeOpenAiBaseUrl(
        process.env.GPT_IMAGE_2_BASE_URL || imageFileConfig.baseUrl || "https://api.openai.com"
      ),
      wireApi: "openai-compatible",
      apiKey: process.env.GPT_IMAGE_2_API_KEY || imageFileConfig.apiKey,
      apiKeyConfigured: Boolean(process.env.GPT_IMAGE_2_API_KEY || imageFileConfig.apiKey),
      capabilities: { image: true, text: imageProviderTextEnabled },
      metadata: {
        secretsFile: imageSecretsFile,
        timeoutSeconds: Number(process.env.GPT_IMAGE_2_TIMEOUT_SECONDS || imageFileConfig.timeoutSeconds || 180),
        textModel: imageProviderTextModel,
        separateFromAssistantProvider: true
      }
    },
    grok: {
      providerKey: "grok",
      displayName: "Grok",
      baseUrl: process.env.GROK_BASE_URL || "",
      wireApi: "openai-compatible",
      apiKey: process.env.GROK_API_KEY,
      apiKeyConfigured: Boolean(process.env.GROK_API_KEY),
      capabilities: { text: true, image: true },
      metadata: {}
    },
    seedance: {
      providerKey: "seedance",
      displayName: "Seedance",
      baseUrl: process.env.SEEDANCE_BASE_URL || "",
      wireApi: "openai-compatible",
      apiKey: process.env.SEEDANCE_API_KEY,
      apiKeyConfigured: Boolean(process.env.SEEDANCE_API_KEY),
      capabilities: { video: true },
      metadata: {}
    }
  };

  const assistantProvider = normalizeProviderKey(process.env.AI_CENTER_ASSISTANT_PROVIDER || defaultProvider);
  const intentProvider = normalizeProviderKey(process.env.AI_CENTER_INTENT_PROVIDER || assistantProvider);
  const reviewProvider = normalizeProviderKey(process.env.AI_CENTER_REVIEW_PROVIDER || assistantProvider);
  const imageProvider = normalizeProviderKey(process.env.AI_CENTER_IMAGE_PROVIDER || imageProviderKey);
  const videoProvider = normalizeProviderKey(process.env.AI_CENTER_VIDEO_PROVIDER || "seedance");
  const intentModel = process.env.AI_CENTER_INTENT_MODEL || openAiModel;
  const intentFallbackProviders = readListEnv(
    "AI_CENTER_INTENT_FALLBACK_PROVIDERS",
    imageProviderTextEnabled && imageProviderKey !== intentProvider ? [imageProviderKey] : []
  );

  return {
    secretsFile,
    providers,
    costEstimates: buildCostRuntimeConfig(),
    routes: {
      assistant: {
        routeKey: "assistant",
        providerKey: assistantProvider,
        modelKey: assistantProvider === openAiProviderKey ? openAiModel : process.env.AI_CENTER_ASSISTANT_MODEL || openAiModel,
        modality: "text",
        defaultParameters: {
          reasoningEffort: process.env.OPENAI_REASONING_EFFORT || openAiFileConfig.reasoningEffort
        }
      },
      intent: {
        routeKey: "intent",
        providerKey: intentProvider,
        modelKey: intentModel,
        modality: "text",
        defaultParameters: {
          reasoningEffort: process.env.OPENAI_REASONING_EFFORT || openAiFileConfig.reasoningEffort,
          timeoutSeconds: readNumberEnv("AI_INTENT_TIMEOUT_SECONDS", 25),
          fallbackTimeoutSeconds: readNumberEnv("AI_INTENT_FALLBACK_TIMEOUT_SECONDS", 90),
          cacheTtlSeconds: readNumberEnv("AI_INTENT_CACHE_TTL_SECONDS", 3600),
          fallbackToMock: process.env.AI_INTENT_FALLBACK_TO_MOCK === "true",
          fallbackOnTimeout: process.env.AI_INTENT_FALLBACK_ON_TIMEOUT !== "false",
          fallbackProviders: intentFallbackProviders
        }
      },
      review: {
        routeKey: "review",
        providerKey: reviewProvider,
        modelKey: reviewProvider === openAiProviderKey ? openAiReviewModel : process.env.AI_CENTER_REVIEW_MODEL || openAiReviewModel,
        modality: "text",
        defaultParameters: {
          reasoningEffort: process.env.OPENAI_REASONING_EFFORT || openAiFileConfig.reasoningEffort
        }
      },
      image: {
        routeKey: "image",
        providerKey: imageProvider,
        modelKey:
          imageProvider === imageProviderKey || imageProvider === openAiProviderKey
            ? openAiImageModel
            : process.env.AI_CENTER_IMAGE_MODEL || openAiImageModel,
        modality: "image",
        defaultParameters: {
          size: process.env.OPENAI_IMAGE_SIZE || process.env.GPT_IMAGE_2_SIZE || imageFileConfig.size || "1024x1024",
          quality: process.env.OPENAI_IMAGE_QUALITY || process.env.GPT_IMAGE_2_QUALITY || imageFileConfig.quality || "auto",
          background: process.env.OPENAI_IMAGE_BACKGROUND || "auto",
          format: process.env.OPENAI_IMAGE_FORMAT || "png"
        }
      },
      image_draft: {
        routeKey: "image_draft",
        providerKey: imageProvider,
        modelKey:
          imageProvider === imageProviderKey || imageProvider === openAiProviderKey
            ? openAiDraftImageModel
            : process.env.AI_CENTER_IMAGE_DRAFT_MODEL || openAiDraftImageModel,
        modality: "image",
        defaultParameters: {
          size: process.env.OPENAI_IMAGE_DRAFT_SIZE || "1024x1024",
          quality: process.env.OPENAI_IMAGE_DRAFT_QUALITY || process.env.GPT_IMAGE_2_DRAFT_QUALITY || "low",
          background: process.env.OPENAI_IMAGE_DRAFT_BACKGROUND || "auto",
          format: process.env.OPENAI_IMAGE_DRAFT_FORMAT || "png",
          purpose: "draft"
        }
      },
      video: {
        routeKey: "video",
        providerKey: videoProvider,
        modelKey: process.env.AI_CENTER_VIDEO_MODEL || process.env.SEEDANCE_MODEL || "seedance-video",
        modality: "video",
        defaultParameters: {
          resolution: process.env.AI_VIDEO_RESOLUTION || "720p",
          format: process.env.AI_VIDEO_FORMAT || "mp4",
          mockEnabled: process.env.AI_VIDEO_GENERATION_MOCK !== "false"
        }
      }
    }
  };
}

export function getPublicAiCenterConfig(config = getAiCenterRuntimeConfig()) {
  return {
    secretsFile: config.secretsFile,
    providers: Object.fromEntries(
      Object.entries(config.providers).map(([providerKey, provider]) => [
        providerKey,
        {
          providerKey: provider.providerKey,
          displayName: provider.displayName,
          baseUrl: provider.baseUrl,
          wireApi: provider.wireApi,
          apiKeyConfigured: provider.apiKeyConfigured,
          capabilities: provider.capabilities,
          metadata: provider.metadata
        }
      ])
    ),
    routes: config.routes,
    costEstimates: config.costEstimates
  };
}

export function resolveImageCostUnit(
  quality: string,
  costConfig: AiCostRuntimeConfig = getAiCenterRuntimeConfig().costEstimates
) {
  const normalized = quality.toLowerCase();
  if (normalized === "low") return costConfig.image.low;
  if (normalized === "medium") return costConfig.image.medium;
  if (normalized === "auto") return costConfig.image.auto;
  return costConfig.image.high;
}

export function resolveAiRoute(routeKey: string, config = getAiCenterRuntimeConfig()): AiRouteConfig {
  const route = config.routes[routeKey];
  if (!route) {
    throw new AiCenterConfigError(`AI route "${routeKey}" is not configured.`);
  }

  const provider = config.providers[route.providerKey];
  if (!provider) {
    throw new AiCenterConfigError(`AI provider "${route.providerKey}" is not configured.`);
  }

  return route;
}

export function resolveAiProvider(
  providerKey: string,
  config = getAiCenterRuntimeConfig()
): AiProviderRuntimeConfig {
  const provider = config.providers[providerKey];
  if (!provider) {
    throw new AiCenterConfigError(`AI provider "${providerKey}" is not configured.`);
  }

  return provider;
}

export class AiCenterConfigError extends Error {
  statusCode = 400;
  code = "ai_center_config_error";
}

function readOpenAiSecretsFile(filePath: string): OpenAiSecretsFileConfig {
  if (!filePath || !existsSync(filePath)) return {};

  const source = readFileSync(filePath, "utf8");
  return {
    apiKey: extractQuotedValue(source, "OPENAI_API_KEY"),
    baseUrl: extractQuotedValue(source, "base_url"),
    model: extractQuotedValue(source, "model"),
    reviewModel: extractQuotedValue(source, "review_model"),
    reasoningEffort: extractQuotedValue(source, "model_reasoning_effort"),
    disableResponseStorage: extractBooleanValue(source, "disable_response_storage"),
    providerName: extractQuotedValue(source, "name"),
    wireApi: normalizeWireApi(extractQuotedValue(source, "wire_api"))
  };
}

function readImageSecretsFile(filePath: string): ImageSecretsFileConfig {
  if (!filePath || !existsSync(filePath)) return {};

  const source = readFileSync(filePath, "utf8");
  return {
    apiKey: extractQuotedValue(source, "GPT_IMAGE_2_API_KEY"),
    baseUrl: extractQuotedValue(source, "GPT_IMAGE_2_BASE_URL"),
    model: extractQuotedValue(source, "GPT_IMAGE_2_MODEL"),
    draftModel: extractQuotedValue(source, "GPT_IMAGE_2_DRAFT_MODEL"),
    textModel: extractQuotedValue(source, "GPT_IMAGE_2_TEXT_MODEL"),
    size: extractQuotedValue(source, "GPT_IMAGE_2_SIZE"),
    quality: extractQuotedValue(source, "GPT_IMAGE_2_QUALITY"),
    timeoutSeconds: extractQuotedValue(source, "GPT_IMAGE_2_TIMEOUT_SECONDS"),
    providerKey: extractQuotedValue(source, "IMAGE_GENERATION_PROVIDER")
  };
}

function extractQuotedValue(source: string, key: string): string | undefined {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = source.match(
    new RegExp(`(?:^|[\\n\\r{,])\\s*(?:export\\s+)?["']?${escapedKey}["']?\\s*[:=]\\s*["']([^"']+)["']`, "m")
  );
  return match?.[1]?.trim() || undefined;
}

function extractBooleanValue(source: string, key: string): boolean | undefined {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = source.match(
    new RegExp(`(?:^|[\\n\\r{,])\\s*(?:export\\s+)?["']?${escapedKey}["']?\\s*[:=]\\s*(true|false)`, "im")
  );
  if (!match?.[1]) return undefined;
  return match[1].toLowerCase() === "true";
}

function normalizeWireApi(value?: string): "responses" | "openai-compatible" | undefined {
  if (value === "responses") return "responses";
  if (value === "openai-compatible") return "openai-compatible";
  return undefined;
}

function normalizeProviderKey(value: string) {
  return value.trim().toLowerCase();
}

function normalizeOpenAiBaseUrl(baseUrl: string) {
  const trimmed = baseUrl.replace(/\/+$/, "");
  if (trimmed.endsWith("/v1")) return trimmed;
  return `${trimmed}/v1`;
}

function buildCostRuntimeConfig(): AiCostRuntimeConfig {
  const currency = process.env.IMAGE_COST_CURRENCY || "estimate_units";
  const low = readNumberEnv("IMAGE_COST_LOW", 0.02);
  const medium = readNumberEnv("IMAGE_COST_MEDIUM", 0.04);
  const high = readNumberEnv("IMAGE_COST_HIGH", 0.08);
  const auto = readNumberEnv("IMAGE_COST_AUTO", medium);

  return {
    currency,
    image: {
      low,
      medium,
      high,
      auto,
      defaultDraftQuality: process.env.OPENAI_IMAGE_DRAFT_QUALITY || process.env.GPT_IMAGE_2_DRAFT_QUALITY || "low",
      defaultFinalQuality: process.env.OPENAI_IMAGE_QUALITY || process.env.GPT_IMAGE_2_QUALITY || "auto",
      sources: {
        currency: process.env.IMAGE_COST_CURRENCY ? "env" : "default",
        low: process.env.IMAGE_COST_LOW ? "env" : "default",
        medium: process.env.IMAGE_COST_MEDIUM ? "env" : "default",
        high: process.env.IMAGE_COST_HIGH ? "env" : "default",
        auto: process.env.IMAGE_COST_AUTO ? "env" : process.env.IMAGE_COST_MEDIUM ? "env" : "default",
        defaultDraftQuality:
          process.env.OPENAI_IMAGE_DRAFT_QUALITY || process.env.GPT_IMAGE_2_DRAFT_QUALITY ? "env" : "default",
        defaultFinalQuality:
          process.env.OPENAI_IMAGE_QUALITY || process.env.GPT_IMAGE_2_QUALITY ? "env" : "default"
      }
    }
  };
}

function readNumberEnv(key: string, fallback: number) {
  const raw = process.env[key];
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function readListEnv(key: string, fallback: string[]) {
  const raw = process.env[key];
  if (!raw) return fallback;
  return raw
    .split(",")
    .map((item) => normalizeProviderKey(item))
    .filter(Boolean);
}
