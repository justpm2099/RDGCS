import type { ImagePromptSpec } from "@rdgcs/core";

export type GenerationStatus = "pending" | "running" | "completed" | "failed" | "cancelled";

export interface GeneratedAsset {
  type: "image" | "video" | "audio" | "text" | "json" | "document";
  uri: string;
  mimeType?: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  metadata?: Record<string, unknown>;
}

export interface GenerationResult {
  provider: string;
  model: string;
  status: GenerationStatus;
  assets: GeneratedAsset[];
  rawResponse?: unknown;
}

export interface ImageGenerationProvider {
  providerKey: string;
  generateImage(prompt: ImagePromptSpec): Promise<GenerationResult>;
}

export class MockImageProvider implements ImageGenerationProvider {
  providerKey = "mock";

  async generateImage(prompt: ImagePromptSpec): Promise<GenerationResult> {
    return {
      provider: this.providerKey,
      model: prompt.target_model,
      status: "completed",
      assets: [
        {
          type: "image",
          uri: "mock://generated-image",
          mimeType: "image/png",
          metadata: {
            positivePrompt: prompt.positive_prompt
          }
        }
      ],
      rawResponse: {
        mock: true
      }
    };
  }
}
