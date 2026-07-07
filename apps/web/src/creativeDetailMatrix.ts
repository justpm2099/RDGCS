import { CreativeDetailMatrixSchema, type CreativeDetailMatrix } from "@rdgcs/core";

import { readProjectCreativeProfile } from "./creativeProfile";
import type { ProjectDto } from "./types";

export type CreativeDetailMatrixPath = `${keyof CreativeDetailMatrix}.${string}`;

export function readProjectCreativeDetailMatrix(
  project: ProjectDto | null | undefined,
  tagDraft: Record<string, string[]> = {}
): CreativeDetailMatrix {
  const parsed = CreativeDetailMatrixSchema.safeParse(project?.metadata?.creativeDetailMatrix);
  if (parsed.success) return cloneCreativeDetailMatrix(parsed.data);
  return buildInitialCreativeDetailMatrix(project, tagDraft);
}

export function buildInitialCreativeDetailMatrix(
  project: ProjectDto | null | undefined,
  tagDraft: Record<string, string[]> = {}
): CreativeDetailMatrix {
  const profile = readProjectCreativeProfile(project);
  const subject = values(tagDraft.subject, tagDraft.character, tagDraft.character_visuals);
  const scene = values(tagDraft.scene, tagDraft.location, tagDraft.background);
  const style = values(tagDraft.style, tagDraft.mood);
  const composition = values(tagDraft.composition);
  const lighting = values(tagDraft.lighting);
  const camera = values(tagDraft.camera, tagDraft.shot_size, tagDraft.camera_angle);
  const constraints = values(tagDraft.constraints, tagDraft.negative, tagDraft.negative_constraints);

  return {
    version: "v1",
    detailLevel: profile.detailLevel,
    subject: {
      identity: subject,
      bodyLanguage: values(tagDraft.pose, tagDraft.action),
      expression: values(tagDraft.expression, tagDraft.micro_actions),
      relationship: values(tagDraft.relationship),
      notes: ""
    },
    scene: {
      location: scene,
      seasonWeather: values(tagDraft.season, tagDraft.weather, tagDraft.time),
      atmosphere: style,
      spatialLayers: [],
      notes: ""
    },
    visualLanguage: {
      composition,
      lighting,
      colorPalette: values(tagDraft.color, tagDraft.palette),
      camera,
      texture: values(tagDraft.texture, tagDraft.material),
      notes: ""
    },
    characterDetail: {
      wardrobe: values(tagDraft.outfit, tagDraft.wardrobe, tagDraft.clothing),
      makeupHair: values(tagDraft.makeup, tagDraft.hair, tagDraft.hairstyle),
      microExpression: values(tagDraft.expression, tagDraft.micro_expression),
      action: values(tagDraft.action, tagDraft.pose),
      consistency: subject.length ? [`保持${subject[0]}一致`] : [],
      notes: ""
    },
    narrativeSymbol: {
      metaphor: values(tagDraft.symbol, tagDraft.metaphor),
      props: values(tagDraft.props, tagDraft.prop),
      emotionArc: values(tagDraft.emotion, tagDraft.mood, tagDraft.narrative_beats),
      themeKeywords: values(tagDraft.theme, tagDraft.style),
      notes: ""
    },
    negative: {
      avoid: constraints,
      qualityRisks: ["low quality", "blurry", "distorted anatomy", "watermark", "unreadable text"],
      platformRisks: [],
      notes: ""
    }
  };
}

export function cloneCreativeDetailMatrix(matrix: CreativeDetailMatrix): CreativeDetailMatrix {
  return {
    version: "v1",
    detailLevel: matrix.detailLevel,
    subject: cloneSection(matrix.subject),
    scene: cloneSection(matrix.scene),
    visualLanguage: cloneSection(matrix.visualLanguage),
    characterDetail: cloneSection(matrix.characterDetail),
    narrativeSymbol: cloneSection(matrix.narrativeSymbol),
    negative: cloneSection(matrix.negative)
  };
}

export function splitMatrixInput(value: string) {
  return value
    .split(/[、,，\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function joinMatrixValues(values: string[]) {
  return values.join("、");
}

function values(...items: Array<string[] | undefined>) {
  return Array.from(new Set(items.flatMap((item) => item ?? []).map((item) => item.trim()).filter(Boolean)));
}

function cloneSection<T extends Record<string, string[] | string>>(section: T): T {
  return Object.fromEntries(
    Object.entries(section).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value])
  ) as T;
}
