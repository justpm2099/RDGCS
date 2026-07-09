import type { ImagePromptSpec } from "@rdgcs/core";
import type { AiProviderRuntimeConfig, AiRouteConfig } from "./config";

export interface AssistantCompletionInput {
  input: string;
  system?: string;
  route: AiRouteConfig;
  provider: AiProviderRuntimeConfig;
  temperature?: number;
}

export interface AssistantCompletionResult {
  providerKey: string;
  modelKey: string;
  text: string;
  rawResponse: unknown;
}

export interface ImageGenerationInput {
  prompt: ImagePromptSpec;
  route: AiRouteConfig;
  provider: AiProviderRuntimeConfig;
  overrides?: {
    size?: string;
    quality?: string;
    background?: string;
    format?: string;
  };
}

export interface ImageGenerationAsset {
  type: "image";
  uri: string;
  mimeType: string;
  metadata: Record<string, unknown>;
}

export interface ImageGenerationResult {
  providerKey: string;
  modelKey: string;
  externalJobId?: string;
  assets: ImageGenerationAsset[];
  rawResponse: unknown;
}

export async function createOpenAiAssistantCompletion(
  input: AssistantCompletionInput
): Promise<AssistantCompletionResult> {
  assertProviderReady(input.provider);

  if (input.provider.wireApi === "openai-compatible") {
    return createOpenAiCompatibleChatCompletion(input);
  }

  const body = compactObject({
    model: input.route.modelKey,
    instructions: input.system,
    input: input.input,
    temperature: input.temperature,
    reasoning: buildReasoning(input.route.defaultParameters.reasoningEffort),
    store: input.provider.metadata.disableResponseStorage === true ? false : undefined
  });

  const rawResponse = await postOpenAiJson(input.provider, "/responses", body);
  return {
    providerKey: input.provider.providerKey,
    modelKey: input.route.modelKey,
    text: extractResponseText(rawResponse),
    rawResponse
  };
}

async function createOpenAiCompatibleChatCompletion(
  input: AssistantCompletionInput
): Promise<AssistantCompletionResult> {
  const messages = [
    ...(input.system ? [{ role: "system", content: input.system }] : []),
    { role: "user", content: input.input }
  ];
  const body = compactObject({
    model: input.route.modelKey,
    messages,
    temperature: input.temperature
  });

  const rawResponse = await postOpenAiJson(input.provider, "/chat/completions", body);
  return {
    providerKey: input.provider.providerKey,
    modelKey: input.route.modelKey,
    text: extractChatCompletionText(rawResponse),
    rawResponse
  };
}

export async function generateOpenAiImage(
  input: ImageGenerationInput
): Promise<ImageGenerationResult> {
  assertProviderReady(input.provider);

  const format = input.overrides?.format || stringParam(input.route.defaultParameters.format) || "png";
  const body = compactObject({
    model: input.route.modelKey,
    prompt: buildImagePrompt(input.prompt),
    n: 1,
    size: input.overrides?.size || stringParam(input.route.defaultParameters.size),
    quality: input.overrides?.quality || stringParam(input.route.defaultParameters.quality),
    background: input.overrides?.background || stringParam(input.route.defaultParameters.background),
    output_format: format
  });

  const rawResponse = await postOpenAiJson(input.provider, "/images/generations", body);
  const assets = extractImageAssets(rawResponse, format, input.prompt);

  return {
    providerKey: input.provider.providerKey,
    modelKey: input.route.modelKey,
    externalJobId: extractResponseId(rawResponse),
    assets,
    rawResponse
  };
}

export class AiProviderError extends Error {
  statusCode = 502;
  code = "ai_provider_error";

  constructor(message: string, readonly details?: unknown) {
    super(message);
  }
}

function assertProviderReady(provider: AiProviderRuntimeConfig) {
  if (!provider.apiKeyConfigured || !provider.apiKey) {
    throw new AiProviderError(`Provider "${provider.providerKey}" is missing an API key.`);
  }

  if (!provider.baseUrl) {
    throw new AiProviderError(`Provider "${provider.providerKey}" is missing a base URL.`);
  }
}

async function postOpenAiJson(provider: AiProviderRuntimeConfig, path: string, body: Record<string, unknown>) {
  const timeoutMs = getProviderTimeoutMs(provider);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;

  try {
    response = await fetch(`${provider.baseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${provider.apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw new AiProviderError(
        `Provider "${provider.providerKey}" request timed out after ${Math.round(timeoutMs / 1000)} seconds.`
      );
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }

  const text = await response.text();
  const payload = parseJsonOrText(text);

  if (!response.ok) {
    throw new AiProviderError(
      `Provider "${provider.providerKey}" request failed with HTTP ${response.status}.`,
      sanitizeProviderError(payload)
    );
  }

  return payload;
}

function getProviderTimeoutMs(provider: AiProviderRuntimeConfig) {
  const seconds = provider.metadata.timeoutSeconds;
  if (typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0) {
    return seconds * 1000;
  }
  if (typeof seconds === "string") {
    const parsed = Number(seconds);
    if (Number.isFinite(parsed) && parsed > 0) return parsed * 1000;
  }
  return 120_000;
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

function buildImagePrompt(prompt: ImagePromptSpec) {
  if (!prompt.negative_prompt) return prompt.positive_prompt;
  return `${prompt.positive_prompt}\n\nAvoid: ${prompt.negative_prompt}`;
}

function buildReasoning(effort: unknown) {
  if (typeof effort !== "string" || !effort.trim()) return undefined;
  return { effort };
}

function extractResponseText(rawResponse: unknown) {
  if (isRecord(rawResponse) && typeof rawResponse.output_text === "string") {
    return rawResponse.output_text;
  }

  if (isRecord(rawResponse) && Array.isArray(rawResponse.output)) {
    const chunks = rawResponse.output.flatMap((item) => {
      if (!isRecord(item) || !Array.isArray(item.content)) return [];
      return item.content.flatMap((content) => {
        if (!isRecord(content)) return [];
        if (typeof content.text === "string") return [content.text];
        if (typeof content.output_text === "string") return [content.output_text];
        return [];
      });
    });
    if (chunks.length > 0) return chunks.join("\n");
  }

  return JSON.stringify(rawResponse);
}

function extractChatCompletionText(rawResponse: unknown) {
  if (isRecord(rawResponse) && Array.isArray(rawResponse.choices)) {
    const chunks = rawResponse.choices.flatMap((choice) => {
      if (!isRecord(choice) || !isRecord(choice.message)) return [];
      const content = choice.message.content;
      if (typeof content === "string") return [content];
      if (Array.isArray(content)) {
        return content.flatMap((item) => {
          if (!isRecord(item)) return [];
          if (typeof item.text === "string") return [item.text];
          if (typeof item.content === "string") return [item.content];
          return [];
        });
      }
      return [];
    });
    if (chunks.length > 0) return chunks.join("\n");
  }

  if (isRecord(rawResponse) && typeof rawResponse.text === "string") return rawResponse.text;
  return JSON.stringify(rawResponse);
}

function extractImageAssets(
  rawResponse: unknown,
  format: string,
  prompt: ImagePromptSpec
): ImageGenerationAsset[] {
  if (!isRecord(rawResponse) || !Array.isArray(rawResponse.data)) {
    throw new AiProviderError("Image provider response did not include image data.", rawResponse);
  }

  return rawResponse.data.flatMap((item, index) => {
    if (!isRecord(item)) return [];
    const mimeType = `image/${normalizeImageFormat(format)}`;
    const metadata = {
      index,
      targetProvider: prompt.target_provider,
      targetModel: prompt.target_model,
      revisedPrompt: typeof item.revised_prompt === "string" ? item.revised_prompt : undefined
    };

    if (typeof item.b64_json === "string") {
      return [
        {
          type: "image" as const,
          uri: `data:${mimeType};base64,${item.b64_json}`,
          mimeType,
          metadata
        }
      ];
    }

    if (typeof item.url === "string") {
      return [
        {
          type: "image" as const,
          uri: item.url,
          mimeType,
          metadata
        }
      ];
    }

    return [];
  });
}

function extractResponseId(rawResponse: unknown) {
  if (isRecord(rawResponse) && typeof rawResponse.id === "string") return rawResponse.id;
  return undefined;
}

function normalizeImageFormat(format: string) {
  const normalized = format.toLowerCase();
  if (normalized === "jpg") return "jpeg";
  return normalized;
}

function stringParam(value: unknown) {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function compactObject<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;
}

function parseJsonOrText(text: string) {
  if (!text) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { text };
  }
}

function sanitizeProviderError(payload: unknown) {
  if (!isRecord(payload)) return payload;
  const clone = { ...payload };
  delete clone.api_key;
  delete clone.authorization;
  return clone;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
