import type { PromptArtifactExportFormat } from "@rdgcs/core";
import type { PromptArtifactDto, ProjectDto } from "./repositories";

export type PromptArtifactExport = {
  format: PromptArtifactExportFormat;
  filename: string;
  mimeType: string;
  content: string;
  sizeBytes: number;
};

export function exportPromptArtifact(input: {
  project: ProjectDto;
  artifact: PromptArtifactDto;
  format: PromptArtifactExportFormat;
}): PromptArtifactExport {
  const base = buildBaseName(input.project, input.artifact);
  const content =
    input.format === "markdown"
      ? buildMarkdownExport(input.project, input.artifact)
      : JSON.stringify(
          input.format === "provider_pack"
            ? buildProviderPack(input.project, input.artifact)
            : buildJsonExport(input.project, input.artifact),
          null,
          2
        );
  const extension = input.format === "markdown" ? "md" : "json";
  const mimeType = input.format === "markdown" ? "text/markdown; charset=utf-8" : "application/json; charset=utf-8";

  return {
    format: input.format,
    filename: `${base}.${extension}`,
    mimeType,
    content,
    sizeBytes: Buffer.byteLength(content, "utf8")
  };
}

function buildJsonExport(project: ProjectDto, artifact: PromptArtifactDto) {
  return {
    format: "rdgcs_prompt_artifact_export_v1",
    exportedAt: new Date().toISOString(),
    project: {
      id: project.id,
      type: project.type,
      title: project.title
    },
    promptArtifact: artifact
  };
}

function buildProviderPack(project: ProjectDto, artifact: PromptArtifactDto) {
  return {
    format: "rdgcs_provider_prompt_pack_v1",
    exportedAt: new Date().toISOString(),
    project: {
      id: project.id,
      type: project.type,
      title: project.title
    },
    artifact: {
      id: artifact.id,
      type: artifact.type,
      version: artifact.version,
      title: artifact.title,
      compilerVersion: artifact.compilerVersion,
      createdAt: artifact.createdAt
    },
    target: {
      provider: artifact.targetProvider,
      model: artifact.targetModel
    },
    payload: buildProviderPayload(artifact)
  };
}

function buildProviderPayload(artifact: PromptArtifactDto) {
  if (artifact.promptJson.type === "video_prompt_pack") {
    return {
      kind: "video_prompt_pack",
      title: readString(artifact.promptJson.title, artifact.title ?? "Video Prompt Pack"),
      aspectRatio: readString(artifact.promptJson.aspect_ratio, ""),
      durationSeconds: readNumber(artifact.promptJson.duration_seconds),
      negativePrompt: artifact.negativePrompt ?? readString(artifact.promptJson.negative_prompt, ""),
      shots: readArray(artifact.promptJson.shots).map((shot) => ({
        id: readString(readRecord(shot).shot_id, ""),
        order: readNumber(readRecord(shot).order),
        durationSeconds: readNumber(readRecord(shot).duration_seconds),
        storyBeat: readString(readRecord(shot).story_beat, ""),
        prompt: readString(readRecord(shot).video_prompt, ""),
        firstFramePrompt: readString(readRecord(shot).first_frame_prompt, ""),
        lastFramePrompt: readString(readRecord(shot).last_frame_prompt, ""),
        negativePrompt: readString(readRecord(shot).negative_prompt, artifact.negativePrompt ?? "")
      }))
    };
  }

  if (artifact.promptJson.type === "production_bible") {
    return {
      kind: "production_bible",
      title: readString(artifact.promptJson.title, artifact.title ?? "Production Bible"),
      logline: readString(artifact.promptJson.logline, ""),
      format: readRecord(artifact.promptJson.format),
      characters: readArray(artifact.promptJson.characters),
      scenes: readArray(artifact.promptJson.scenes),
      episodes: readArray(artifact.promptJson.episodes),
      videoPromptPack: readRecord(artifact.promptJson.video_prompt_pack)
    };
  }

  return {
    kind: "image_prompt",
    prompt: artifact.positivePrompt ?? readString(artifact.promptJson.positive_prompt, ""),
    negativePrompt: artifact.negativePrompt ?? readString(artifact.promptJson.negative_prompt, ""),
    parameters: artifact.parameters,
    rawSpec: artifact.promptJson
  };
}

function buildMarkdownExport(project: ProjectDto, artifact: PromptArtifactDto) {
  const lines = [
    `# ${escapeMarkdown(artifact.title ?? `${artifact.type} v${artifact.version}`)}`,
    "",
    `- Project: ${project.title}`,
    `- Project Type: ${project.type}`,
    `- Artifact: ${artifact.id}`,
    `- Type: ${artifact.type}`,
    `- Version: ${artifact.version}`,
    `- Target: ${artifact.targetProvider ?? "-"} / ${artifact.targetModel ?? "-"}`,
    `- Created At: ${artifact.createdAt}`,
    ""
  ];

  if (artifact.promptJson.type === "video_prompt_pack") {
    lines.push(...buildVideoMarkdown(artifact));
  } else if (artifact.promptJson.type === "production_bible") {
    lines.push(...buildProductionBibleMarkdown(artifact));
  } else {
    lines.push(...buildImagePromptMarkdown(artifact));
  }

  lines.push("", "## Parameters", "", "```json", JSON.stringify(artifact.parameters, null, 2), "```");
  return lines.join("\n");
}

function buildImagePromptMarkdown(artifact: PromptArtifactDto) {
  return [
    "## Positive Prompt",
    "",
    artifact.positivePrompt ?? readString(artifact.promptJson.positive_prompt, ""),
    "",
    "## Negative Prompt",
    "",
    artifact.negativePrompt ?? readString(artifact.promptJson.negative_prompt, ""),
    "",
    "## Prompt JSON",
    "",
    "```json",
    JSON.stringify(artifact.promptJson, null, 2),
    "```"
  ];
}

function buildVideoMarkdown(artifact: PromptArtifactDto) {
  const pack = artifact.promptJson;
  const lines = [
    "## Video Prompt Pack",
    "",
    `- Title: ${readString(pack.title, artifact.title ?? "Video Prompt Pack")}`,
    `- Duration: ${readNumber(pack.duration_seconds)}s`,
    `- Aspect Ratio: ${readString(pack.aspect_ratio, "-")}`,
    "",
    "## Continuity Notes",
    "",
    ...readArray(pack.continuity_notes).map((note) => `- ${String(note)}`),
    "",
    "## Shots",
    ""
  ];

  for (const shot of readArray(pack.shots)) {
    const item = readRecord(shot);
    lines.push(
      `### ${readString(item.shot_id, "shot")} · ${readNumber(item.duration_seconds)}s`,
      "",
      `- Story Beat: ${readString(item.story_beat, readString(item.subject_action, ""))}`,
      `- Scene: ${readString(item.scene, "")}`,
      `- Camera: ${[item.shot_size, item.camera_angle, item.camera_movement, item.lens].map((value) => readString(value, "")).filter(Boolean).join(", ")}`,
      "",
      readString(item.video_prompt, ""),
      "",
      `First Frame: ${readString(item.first_frame_prompt, "")}`,
      "",
      `Last Frame: ${readString(item.last_frame_prompt, "")}`,
      ""
    );
  }

  return lines;
}

function buildProductionBibleMarkdown(artifact: PromptArtifactDto) {
  const bible = artifact.promptJson;
  const lines = [
    "## Production Bible",
    "",
    `Logline: ${readString(bible.logline, "")}`,
    "",
    `Source Summary: ${readString(bible.source_summary, "")}`,
    "",
    "## Characters",
    ""
  ];

  for (const character of readArray(bible.characters)) {
    const item = readRecord(character);
    lines.push(
      `### ${readString(item.name, "Character")}`,
      "",
      `- Role: ${readString(item.role, "")}`,
      `- Visual: ${readString(item.visual_description, "")}`,
      `- Motivation: ${readString(item.motivation, "")}`,
      `- Arc: ${readString(item.arc, "")}`,
      ""
    );
  }

  lines.push("## Scenes", "");
  for (const scene of readArray(bible.scenes)) {
    const item = readRecord(scene);
    lines.push(
      `### ${readString(item.name, "Scene")}`,
      "",
      `- Location: ${readString(item.location, "")}`,
      `- Visual Style: ${readString(item.visual_style, "")}`,
      `- Lighting: ${readString(item.lighting, "")}`,
      ""
    );
  }

  lines.push("## Episodes", "");
  for (const episode of readArray(bible.episodes)) {
    const item = readRecord(episode);
    lines.push(
      `### ${readString(item.title, "Episode")}`,
      "",
      readString(item.logline, ""),
      "",
      `- Hook: ${readString(item.hook, "")}`,
      `- Cliffhanger: ${readString(item.cliffhanger, "")}`,
      ""
    );
    for (const scene of readArray(item.scenes)) {
      const sceneItem = readRecord(scene);
      lines.push(`#### ${readString(sceneItem.location, "Scene")}`, "", readString(sceneItem.action, ""), "");
      for (const shot of readArray(sceneItem.shots)) {
        const shotItem = readRecord(shot);
        lines.push(
          `- ${readString(shotItem.shot_id, "shot")} (${readNumber(shotItem.duration_seconds)}s): ${readString(shotItem.video_prompt, "")}`
        );
      }
      lines.push("");
    }
  }

  lines.push("## First Episode Video Prompt Pack", "", "```json", JSON.stringify(bible.video_prompt_pack, null, 2), "```");
  return lines;
}

function buildBaseName(project: ProjectDto, artifact: PromptArtifactDto) {
  const title = artifact.title ?? project.title ?? artifact.type;
  const formatType = artifact.type.replace(/[^a-z0-9_-]/gi, "-").toLowerCase();
  return sanitizeFilename(`${project.title}-${formatType}-v${artifact.version}-${title}`).slice(0, 160);
}

function sanitizeFilename(value: string) {
  return value
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9._\-\u4e00-\u9fa5]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "rdgcs-export";
}

function escapeMarkdown(value: string) {
  return value.replace(/([#*_`[\]])/g, "\\$1");
}

function readRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function readArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function readString(value: unknown, fallback: string) {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

function readNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
