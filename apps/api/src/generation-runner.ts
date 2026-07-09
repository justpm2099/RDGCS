import {
  GenerateImageRequestSchema,
  GenerateVideoRequestSchema,
  ImagePromptSpecSchema,
  VideoPromptPackSchema,
  type GenerateImageRequest,
  type GenerateVideoRequest,
  type ImagePromptSpec
} from "@rdgcs/core";
import { resolveAiRoute } from "./ai-center/config";
import { runImageGeneration } from "./ai-center/service";
import { assertCreativeConsistencyForImageGeneration } from "./creative-consistency-gate";
import {
  completeGenerationJob,
  createAsset,
  createGenerationJob,
  failGenerationJob,
  getProject,
  getPromptArtifact,
  retryGenerationJob,
  updateGenerationJobProgress,
  type AssetDto,
  type GenerationJobDto,
  type PromptArtifactDto
} from "./repositories";
import { persistGeneratedAsset } from "./storage";

export async function enqueueImageGenerationJob(input: {
  projectId: string;
  request: GenerateImageRequest;
  batchId?: string;
  priority?: number;
  scheduledAt?: string;
  maxAttempts?: number;
  costEstimate?: number;
}): Promise<GenerationJobDto> {
  const project = await getProject(input.projectId);
  const promptArtifact = await getPromptArtifact(input.request.promptArtifactId);

  if (promptArtifact.projectId !== input.projectId) {
    throw new InvalidGenerationRequestError("Prompt artifact does not belong to this project.");
  }

  const prompt = ImagePromptSpecSchema.parse(promptArtifact.promptJson);
  const consistencyGate = assertCreativeConsistencyForImageGeneration({
    project,
    promptArtifact,
    prompt
  });
  const effectiveRouteKey = resolveImageRouteKey(input.request);
  const route = resolveAiRoute(effectiveRouteKey);

  return createGenerationJob({
    projectId: input.projectId,
    batchId: input.batchId,
    promptArtifactId: promptArtifact.id,
    tagSetId: promptArtifact.tagSetId ?? undefined,
    providerKey: route.providerKey,
    modelKey: route.modelKey,
    modality: "image",
    priority: input.priority,
    scheduledAt: input.scheduledAt,
    maxAttempts: input.maxAttempts,
    costEstimate: input.costEstimate,
    requestPayload: {
      route: effectiveRouteKey,
      mode: input.request.mode,
      providerKey: route.providerKey,
      modelKey: route.modelKey,
      generationRequest: input.request,
      prompt: {
        positivePrompt: prompt.positive_prompt,
        negativePrompt: prompt.negative_prompt,
        parameters: prompt.parameters
      },
      creativeConsistencyGate: consistencyGate
    }
  });
}

export async function enqueueVideoGenerationJob(input: {
  projectId: string;
  request: GenerateVideoRequest;
  batchId?: string;
  priority?: number;
  scheduledAt?: string;
  maxAttempts?: number;
  costEstimate?: number;
}): Promise<GenerationJobDto> {
  const promptArtifact = await getPromptArtifact(input.request.promptArtifactId);

  if (promptArtifact.projectId !== input.projectId) {
    throw new InvalidGenerationRequestError("Prompt artifact does not belong to this project.");
  }

  const pack = VideoPromptPackSchema.parse(promptArtifact.promptJson);
  const route = resolveAiRoute(input.request.route);
  if (route.modality !== "video") {
    throw new InvalidGenerationRequestError(`AI route "${route.routeKey}" is not a video route.`);
  }

  return createGenerationJob({
    projectId: input.projectId,
    batchId: input.batchId,
    promptArtifactId: promptArtifact.id,
    tagSetId: promptArtifact.tagSetId ?? undefined,
    providerKey: route.providerKey,
    modelKey: route.modelKey,
    modality: "video",
    priority: input.priority,
    scheduledAt: input.scheduledAt,
    maxAttempts: input.maxAttempts,
    costEstimate: input.costEstimate,
    requestPayload: {
      route: input.request.route,
      mode: input.request.mode,
      providerKey: route.providerKey,
      modelKey: route.modelKey,
      generationRequest: input.request,
      prompt: {
        title: pack.title,
        durationSeconds: pack.duration_seconds,
        aspectRatio: pack.aspect_ratio,
        shotCount: pack.shots.length,
        shots: pack.shots.map((shot) => ({
          shotId: shot.shot_id,
          order: shot.order,
          durationSeconds: shot.duration_seconds,
          videoPrompt: shot.video_prompt
        }))
      }
    }
  });
}

export async function processImageGenerationJob(job: GenerationJobDto): Promise<{
  generationJob: GenerationJobDto;
  assets: AssetDto[];
}> {
  const startedAt = Date.now();
  const promptArtifact = await getRequiredPromptArtifact(job);
  const prompt = ImagePromptSpecSchema.parse(promptArtifact.promptJson);
  const request = parseQueuedImageRequest(job);
  const effectiveRouteKey = resolveImageRouteKey(request);

  await updateGenerationJobProgress(job.id, { progress: 15 });

  try {
    if (process.env.AI_IMAGE_GENERATION_MOCK_FAIL === "true") {
      throw new MockImageGenerationFailure();
    }

    const generation =
      process.env.AI_IMAGE_GENERATION_MOCK === "true"
        ? await runMockImageGeneration(prompt, request)
        : await runImageGeneration({ prompt, request });

    await updateGenerationJobProgress(job.id, { progress: 80 });

    const assets = await Promise.all(
      generation.assets.map(async (asset, index) => {
        const stored = await persistGeneratedAsset({
          projectId: job.projectId,
          generationJobId: job.id,
          promptArtifactId: promptArtifact.id,
          sourceUri: asset.uri,
          mimeType: asset.mimeType,
          metadata: {
            ...asset.metadata,
            generationMode: request.mode,
            route: effectiveRouteKey
          }
        });
        return createAsset({
          projectId: job.projectId,
          generationJobId: job.id,
          promptArtifactId: promptArtifact.id,
          type: asset.type,
          title: `Generated image ${index + 1}`,
          uri: stored.uri,
          mimeType: stored.mimeType,
          fileSizeBytes: stored.fileSizeBytes,
          checksum: stored.checksum,
          metadata: stored.metadata
        });
      })
    );

    const generationJob = await completeGenerationJob(job.id, {
      externalJobId: generation.externalJobId,
      latencyMs: Date.now() - startedAt,
      responsePayload: summarizeProviderResponse(generation.rawResponse),
      resultAssetCount: assets.length
    });

    return { generationJob, assets };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Image generation failed.";
    const details = extractErrorDetails(error);
    const errorCode = extractErrorCode(error);
    const responsePayload = buildFailureResponsePayload(errorCode, details);

    if (job.attemptCount < job.maxAttempts && shouldRetryGenerationError(errorCode, details)) {
      const retryDelaySeconds = Math.min(30 * 2 ** Math.max(job.attemptCount - 1, 0), 300);
      await retryGenerationJob(job.id, {
        errorCode,
        errorMessage,
        responsePayload,
        retryDelaySeconds
      });
    } else {
      await failGenerationJob(job.id, {
        errorCode,
        errorMessage,
        latencyMs: Date.now() - startedAt,
        responsePayload
      });
    }

    throw error;
  }
}

export async function processVideoGenerationJob(job: GenerationJobDto): Promise<{
  generationJob: GenerationJobDto;
  assets: AssetDto[];
}> {
  const startedAt = Date.now();
  const promptArtifact = await getRequiredPromptArtifact(job, "Video generation job is missing promptArtifactId.");
  const pack = VideoPromptPackSchema.parse(promptArtifact.promptJson);
  const request = parseQueuedVideoRequest(job);

  await updateGenerationJobProgress(job.id, { progress: 20 });

  try {
    if (process.env.AI_VIDEO_GENERATION_MOCK_FAIL === "true") {
      throw new MockVideoGenerationFailure();
    }

    const generation = await runMockVideoGeneration(pack, request);
    await updateGenerationJobProgress(job.id, { progress: 85 });

    const assets = await Promise.all(
      generation.assets.map(async (asset, index) => {
        const stored = await persistGeneratedAsset({
          projectId: job.projectId,
          generationJobId: job.id,
          promptArtifactId: promptArtifact.id,
          sourceUri: asset.uri,
          mimeType: asset.mimeType,
          metadata: {
            ...asset.metadata,
            generationMode: request.mode,
            route: request.route,
            modality: "video"
          }
        });
        return createAsset({
          projectId: job.projectId,
          generationJobId: job.id,
          promptArtifactId: promptArtifact.id,
          type: asset.type,
          title: `Generated video ${index + 1}`,
          uri: stored.uri,
          mimeType: stored.mimeType,
          fileSizeBytes: stored.fileSizeBytes,
          durationSeconds: pack.duration_seconds,
          checksum: stored.checksum,
          metadata: stored.metadata
        });
      })
    );

    const generationJob = await completeGenerationJob(job.id, {
      externalJobId: generation.externalJobId,
      latencyMs: Date.now() - startedAt,
      responsePayload: generation.rawResponse,
      resultAssetCount: assets.length
    });

    return { generationJob, assets };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Video generation failed.";
    const details = extractErrorDetails(error);
    const errorCode = extractErrorCode(error);
    const responsePayload = buildFailureResponsePayload(errorCode, details);

    if (job.attemptCount < job.maxAttempts && shouldRetryGenerationError(errorCode, details)) {
      const retryDelaySeconds = Math.min(30 * 2 ** Math.max(job.attemptCount - 1, 0), 300);
      await retryGenerationJob(job.id, {
        errorCode,
        errorMessage,
        responsePayload,
        retryDelaySeconds
      });
    } else {
      await failGenerationJob(job.id, {
        errorCode,
        errorMessage,
        latencyMs: Date.now() - startedAt,
        responsePayload
      });
    }

    throw error;
  }
}

export class InvalidGenerationRequestError extends Error {
  statusCode = 400;
  code = "invalid_request";
}

class MockImageGenerationFailure extends Error {
  code = "mock_provider_failure";

  constructor() {
    super("Mock image generation provider failed for smoke test.");
  }
}

class MockVideoGenerationFailure extends Error {
  code = "mock_video_provider_failure";

  constructor() {
    super("Mock video generation provider failed for smoke test.");
  }
}

function resolveImageRouteKey(request: GenerateImageRequest) {
  if (request.route !== "image") return request.route;
  if (request.mode === "draft" || request.mode === "intent") return "image_draft";
  return request.route;
}

function parseQueuedImageRequest(job: GenerationJobDto) {
  const queuedRequest = job.requestPayload.generationRequest;
  return GenerateImageRequestSchema.parse({
    ...(isRecord(queuedRequest) ? queuedRequest : {}),
    promptArtifactId: job.promptArtifactId
  });
}

function parseQueuedVideoRequest(job: GenerationJobDto) {
  const queuedRequest = job.requestPayload.generationRequest;
  return GenerateVideoRequestSchema.parse({
    ...(isRecord(queuedRequest) ? queuedRequest : {}),
    promptArtifactId: job.promptArtifactId
  });
}

async function getRequiredPromptArtifact(
  job: GenerationJobDto,
  message = "Image generation job is missing promptArtifactId."
): Promise<PromptArtifactDto> {
  if (!job.promptArtifactId) {
    throw new InvalidGenerationRequestError(message);
  }
  return getPromptArtifact(job.promptArtifactId);
}

async function runMockImageGeneration(prompt: ImagePromptSpec, request: GenerateImageRequest) {
  return {
    providerKey: "mock",
    modelKey: "mock-image",
    externalJobId: `mock-${Date.now()}`,
    route: resolveAiRoute(resolveImageRouteKey(request)),
    assets: [
      {
        type: "image" as const,
        uri: mockPngDataUri,
        mimeType: "image/png",
        metadata: {
          mock: true,
          positivePrompt: prompt.positive_prompt
        }
      }
    ],
    rawResponse: {
      mock: true,
      prompt: prompt.positive_prompt
    }
  };
}

async function runMockVideoGeneration(pack: { title: string; duration_seconds: number; shots: Array<{ video_prompt: string }> }, request: GenerateVideoRequest) {
  const payload = {
    mock: true,
    title: pack.title,
    durationSeconds: pack.duration_seconds,
    format: request.format,
    resolution: request.resolution,
    shotCount: pack.shots.length,
    generatedAt: new Date().toISOString(),
    prompts: pack.shots.map((shot) => shot.video_prompt)
  };

  return {
    providerKey: "mock",
    modelKey: "mock-video",
    externalJobId: `mock-video-${Date.now()}`,
    assets: [
      {
        type: "video" as const,
        uri: `data:video/mp4;base64,${Buffer.from(JSON.stringify(payload), "utf8").toString("base64")}`,
        mimeType: "video/mp4",
        metadata: {
          mock: true,
          videoPromptPackTitle: pack.title,
          shotCount: pack.shots.length,
          durationSeconds: pack.duration_seconds,
          resolution: request.resolution,
          format: request.format
        }
      }
    ],
    rawResponse: payload
  };
}

function summarizeProviderResponse(rawResponse: unknown): Record<string, unknown> {
  if (!isRecord(rawResponse)) return { rawResponse };
  return {
    id: typeof rawResponse.id === "string" ? rawResponse.id : undefined,
    created: rawResponse.created,
    mock: rawResponse.mock,
    data: Array.isArray(rawResponse.data)
      ? rawResponse.data.map((item) => {
          if (!isRecord(item)) return {};
          return {
            hasB64Json: typeof item.b64_json === "string",
            hasUrl: typeof item.url === "string",
            url: typeof item.url === "string" ? item.url : undefined,
            revisedPrompt: typeof item.revised_prompt === "string" ? item.revised_prompt : undefined
          };
        })
      : undefined
  };
}

function extractErrorCode(error: unknown) {
  const details = extractErrorDetails(error);
  const providerCode = readProviderErrorCode(details);
  if (providerCode) return providerCode;
  if (isRecord(error) && typeof error.code === "string") return error.code;
  return "provider_error";
}

function extractErrorDetails(error: unknown): Record<string, unknown> {
  if (isRecord(error) && isRecord(error.details)) return error.details;
  if (error instanceof Error) return { message: error.message };
  return { message: "Unknown error" };
}

function shouldRetryGenerationError(errorCode: string, details: Record<string, unknown>) {
  return !isContentPolicyRejection(errorCode, details);
}

function buildFailureResponsePayload(errorCode: string, details: Record<string, unknown>) {
  if (!isContentPolicyRejection(errorCode, details)) return details;
  return {
    ...details,
    reviewRequired: true,
    reviewReason: "provider_content_policy_rejection",
    allowedNextActions: ["revise_prompt_with_user_confirmation", "switch_provider", "stop_direction"],
    autoRewriteAllowed: false
  };
}

function isContentPolicyRejection(errorCode: string, details: Record<string, unknown>) {
  if (errorCode === "content_policy_violation") return true;
  const providerCode = readProviderErrorCode(details);
  if (providerCode === "content_policy_violation") return true;
  const providerType = readProviderErrorType(details);
  if (providerType === "image_generation_user_error") return true;
  const message = readProviderErrorMessage(details).toLowerCase();
  return message.includes("content policy") || message.includes("内容策略") || message.includes("系统拦截");
}

function readProviderErrorCode(details: Record<string, unknown>) {
  const error = details.error;
  if (isRecord(error) && typeof error.code === "string") return error.code;
  if (typeof details.code === "string") return details.code;
  return null;
}

function readProviderErrorType(details: Record<string, unknown>) {
  const error = details.error;
  if (isRecord(error) && typeof error.type === "string") return error.type;
  if (typeof details.type === "string") return details.type;
  return null;
}

function readProviderErrorMessage(details: Record<string, unknown>) {
  const error = details.error;
  if (isRecord(error) && typeof error.message === "string") return error.message;
  if (typeof details.message === "string") return details.message;
  return "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const mockPngDataUri =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=";
