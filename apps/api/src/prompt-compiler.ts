import type { ImagePromptSpec, TagSet } from "@rdgcs/core";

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

export function compileImagePrompt(input: {
  tags: TagSet["tags"];
  targetProvider: string;
  targetModel: string;
}): ImagePromptSpec {
  const positiveParts = promptOrder.flatMap((key) => input.tags[key] ?? []);
  const extraPositive = Object.entries(input.tags)
    .filter(([key]) => !promptOrder.includes(key) && !negativeCategories.has(key))
    .flatMap(([, values]) => values);
  const negativeParts = Object.entries(input.tags)
    .filter(([key]) => negativeCategories.has(key))
    .flatMap(([, values]) => values);

  const aspectRatio = input.tags.aspect_ratio?.[0] ?? "1:1";
  const style = input.tags.style?.join(", ") ?? "high quality";
  const positivePrompt = [...positiveParts, ...extraPositive, "high detail", "professional quality"]
    .filter(Boolean)
    .join(", ");
  const negativePrompt = [
    ...negativeParts,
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
      style
    },
    explanation: {
      zh: "根据用户确认后的标签，按主体、场景、风格、构图、光线、镜头和约束顺序编译为图片生成 prompt。"
    }
  };
}
