import {
  CreativeProfileSchema,
  creativeProfilePresets,
  type CreativeDetailLevel,
  type CreativeProfile,
  type CreativeUsage
} from "@rdgcs/core";

import type { ProjectDto } from "./types";

export const creativeDetailLevelLabels: Record<CreativeDetailLevel, string> = {
  basic: "基础",
  controlled: "可控",
  rich: "细腻",
  director: "导演级"
};

export function readProjectCreativeProfile(project: ProjectDto | null | undefined): CreativeProfile {
  const parsed = CreativeProfileSchema.safeParse(project?.metadata?.creativeProfile);
  if (parsed.success) return cloneCreativeProfile(parsed.data);
  return cloneCreativeProfile(creativeProfilePresets[1]?.profile ?? creativeProfilePresets[0]!.profile);
}

export function cloneCreativeProfile(profile: CreativeProfile): CreativeProfile {
  return {
    ...profile,
    visualPriorities: [...profile.visualPriorities]
  };
}

export function creativeProfileLabel(profile: CreativeProfile) {
  return creativeProfilePresets.find((item) => item.id === profile.usage)?.label ?? profile.usage;
}

export function creativeProfileDescription(profile: CreativeProfile) {
  return creativeProfilePresets.find((item) => item.id === profile.usage)?.description ?? "自定义作品定位";
}

export function creativeProfileSummary(profile: CreativeProfile) {
  return `${creativeProfileLabel(profile)} · ${profile.platform} · ${creativeDetailLevelLabels[profile.detailLevel]}`;
}

export function splitVisualPriorities(value: string) {
  return value
    .split(/[、,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function profileForUsage(usage: CreativeUsage) {
  const preset = creativeProfilePresets.find((item) => item.id === usage) ?? creativeProfilePresets[0]!;
  return cloneCreativeProfile(preset.profile);
}
