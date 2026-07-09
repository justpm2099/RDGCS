import {
  CreativeBackgroundSchema,
  CreativeProfileSchema,
  CreativeVisualRoleSchema,
  creativeProfilePresets,
  creativeVisualRolePresets,
  type CreativeBackground,
  type CreativeDetailLevel,
  type CreativeProfile,
  type CreativeVisualRole,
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

export function readProjectCreativeBackground(project: ProjectDto | null | undefined): CreativeBackground | null {
  const parsed = CreativeBackgroundSchema.safeParse(project?.metadata?.creativeBackground);
  if (!parsed.success) return null;
  return [parsed.data.context, parsed.data.viewpoint, parsed.data.audienceAssumption, parsed.data.boundaries].some((value) =>
    value.trim()
  )
    ? parsed.data
    : null;
}

export function readProjectCreativeVisualRole(project: ProjectDto | null | undefined): CreativeVisualRole {
  const parsed = CreativeVisualRoleSchema.safeParse(project?.metadata?.creativeVisualRole);
  if (parsed.success) return cloneCreativeVisualRole(parsed.data);
  return cloneCreativeVisualRole(creativeVisualRolePresets[0]!.role);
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

export function creativeBackgroundSummary(background: CreativeBackground | null) {
  if (!background) return "未补充创作背景";
  return [
    background.context.trim(),
    background.viewpoint.trim(),
    background.audienceAssumption.trim(),
    background.boundaries.trim()
  ]
    .filter(Boolean)
    .slice(0, 2)
    .join(" / ");
}

export function creativeVisualRoleSummary(role: CreativeVisualRole) {
  return `${creativeVisualRoleLabel(role)} · ${role.specialty}`;
}

export function creativeVisualRoleLabel(role: CreativeVisualRole) {
  return creativeVisualRolePresets.find((item) => item.role.role === role.role)?.label ?? role.specialty ?? role.role;
}

export function cloneCreativeVisualRole(role: CreativeVisualRole): CreativeVisualRole {
  return {
    ...role,
    visualLanguage: [...role.visualLanguage]
  };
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
