import type { ComicCharacterLock, ComicPanel, CreateComicImageBatchRequest, ImagePromptSpec } from "@rdgcs/core";
import { getAiCenterRuntimeConfig, resolveImageCostUnit } from "./ai-center/config";

export function buildComicStoryboard(input: CreateComicImageBatchRequest): ComicPanel[] {
  if (input.panels && input.panels.length > 0) {
    return input.panels
      .slice()
      .sort((left, right) => left.order - right.order)
      .map((panel, index) => ({
        ...panel,
        order: index + 1,
        panelId: panel.panelId || `panel-${index + 1}`
      }));
  }

  const beats = splitStoryline(input.storyline, input.panelCount);
  return beats.map((beat, index) => ({
    panelId: `panel-${index + 1}`,
    order: index + 1,
    title: `第 ${index + 1} 格`,
    storyBeat: beat,
    scene: inferScene(beat, index),
    action: inferAction(beat, index),
    camera: index === 0 ? "establishing shot" : index === beats.length - 1 ? "dramatic close-up" : "medium shot",
    composition: "comic panel composition, clear focal subject, readable action",
    lighting: "consistent cinematic comic lighting"
  }));
}

export function compileComicPanelPrompt(input: {
  basePrompt: ImagePromptSpec;
  character: ComicCharacterLock;
  panel: ComicPanel;
  panelCount: number;
  targetProvider: string;
  targetModel: string;
}): ImagePromptSpec {
  const characterLock = buildCharacterLockText(input.character);
  const panelText = [
    `comic panel ${input.panel.order} of ${input.panelCount}`,
    input.panel.title,
    input.panel.storyBeat,
    input.panel.scene ? `scene: ${input.panel.scene}` : undefined,
    input.panel.action ? `action: ${input.panel.action}` : undefined,
    input.panel.camera ? `camera: ${input.panel.camera}` : undefined,
    input.panel.composition ? `composition: ${input.panel.composition}` : undefined,
    input.panel.lighting ? `lighting: ${input.panel.lighting}` : undefined,
    input.panel.dialogue ? `dialogue/caption: ${input.panel.dialogue}` : undefined,
    input.panel.extraPrompt
  ]
    .filter(Boolean)
    .join(", ");

  const positivePrompt = [
    input.basePrompt.positive_prompt,
    "sequential comic illustration, cohesive comic set, consistent style across panels",
    characterLock,
    panelText
  ]
    .filter(Boolean)
    .join(", ");

  const negativePrompt = [
    input.basePrompt.negative_prompt,
    "inconsistent character design, different hairstyle between panels, changed outfit, duplicate face, unreadable panel, broken anatomy, random text artifacts"
  ]
    .filter(Boolean)
    .join(", ");

  return {
    ...input.basePrompt,
    target_provider: input.targetProvider,
    target_model: input.targetModel,
    positive_prompt: positivePrompt,
    negative_prompt: negativePrompt,
    parameters: {
      ...input.basePrompt.parameters,
      template: "comic_image_batch",
      panel_id: input.panel.panelId,
      panel_order: input.panel.order,
      panel_count: input.panelCount,
      character_lock: input.character,
      character_lock_text: characterLock,
      story_beat: input.panel.storyBeat
    },
    explanation: {
      ...input.basePrompt.explanation,
      zh: "漫画套图模板：锁定角色设定和整体风格，为每个分镜生成独立图片 Prompt 并批量入队。"
    }
  };
}

export function estimateComicBatchCost(input: {
  panelCount: number;
  mode: string;
  quality?: string;
}) {
  const costConfig = getAiCenterRuntimeConfig().costEstimates;
  const quality = input.quality || (input.mode === "draft" || input.mode === "intent" ? "low" : "high");
  const perImage = resolveImageCostUnit(quality, costConfig);
  return {
    perImage,
    total: Number((perImage * input.panelCount).toFixed(6)),
    currency: costConfig.currency,
    quality
  };
}

function buildCharacterLockText(character: ComicCharacterLock) {
  return [
    `locked character: ${character.name}`,
    character.description,
    character.ageIdentity ? `age and identity: ${character.ageIdentity}` : undefined,
    character.facialFeatures.length > 0 ? `facial features: ${character.facialFeatures.join(", ")}` : undefined,
    character.hairstyle ? `hairstyle: ${character.hairstyle}` : undefined,
    character.visualTraits.length > 0 ? `visual traits: ${character.visualTraits.join(", ")}` : undefined,
    character.wardrobe.length > 0 ? `wardrobe: ${character.wardrobe.join(", ")}` : undefined,
    character.colorPalette.length > 0 ? `color palette: ${character.colorPalette.join(", ")}` : undefined,
    character.bodyType ? `body and posture: ${character.bodyType}` : undefined,
    character.expression ? `expression baseline: ${character.expression}` : undefined,
    character.consistencyNotes.length > 0
      ? `must stay consistent: ${character.consistencyNotes.join(", ")}`
      : undefined,
    character.forbiddenChanges.length > 0 ? `forbidden changes: ${character.forbiddenChanges.join(", ")}` : undefined
  ]
    .filter(Boolean)
    .join("; ");
}

function splitStoryline(storyline: string, panelCount: number) {
  const sentences = storyline
    .split(/[。！？.!?\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
  const source = sentences.length > 0 ? sentences : [storyline.trim()];
  const beats: string[] = [];

  for (let index = 0; index < panelCount; index += 1) {
    beats.push(source[index] ?? `${source[source.length - 1]}，推进到第 ${index + 1} 个画面。`);
  }

  return beats;
}

function inferScene(beat: string, index: number) {
  if (/夜|雨|霓虹|街/.test(beat)) return "neon rainy street";
  if (/室内|房间|办公室|家/.test(beat)) return "interior scene";
  if (/战斗|追逐|逃/.test(beat)) return "dynamic action scene";
  return index === 0 ? "opening scene" : "story continuation scene";
}

function inferAction(beat: string, index: number) {
  if (/发现|看到|看见/.test(beat)) return "character discovers a key clue";
  if (/奔跑|追逐|逃/.test(beat)) return "character moves quickly through the scene";
  if (/对话|说|问/.test(beat)) return "character speaks with visible emotion";
  return index === 0 ? "character enters the story moment" : "character reacts and advances the plot";
}
