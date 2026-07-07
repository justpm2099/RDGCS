import type { Dispatch, SetStateAction } from "react";
import type { IntentAnalysis } from "@rdgcs/core";

import { postJson } from "../../api/http";
import type {
  AiRouteDto,
  AssetDto,
  GenerationJobDto,
  IntentSessionDto,
  ProjectDto,
  PromptArtifactDto,
  PromptComparisonDto,
  TagSetDto
} from "../../types";
import { formatDateTime, upsertById } from "../../utils";

type SetState<T> = Dispatch<SetStateAction<T>>;

export function useImageActions(input: {
  project: ProjectDto | null;
  intentSession: IntentSessionDto | null;
  analysis: IntentAnalysis | null;
  tagDraft: Record<string, string[]>;
  tagSet: TagSetDto | null;
  promptArtifact: PromptArtifactDto | null;
  imageRoute: AiRouteDto | undefined;
  confirmedAssetId: string | null;
  refinementInstruction: string;
  setTagSet: SetState<TagSetDto | null>;
  setPromptArtifact: SetState<PromptArtifactDto | null>;
  setPromptHistory: SetState<PromptArtifactDto[]>;
  setGeneratedAssets: SetState<AssetDto[]>;
  setGenerationJobs: SetState<GenerationJobDto[]>;
  setConfirmedAssetId: SetState<string | null>;
  setPromptComparison: SetState<PromptComparisonDto | null>;
  setLoading: SetState<boolean>;
  setStatus: SetState<string>;
}) {
  async function saveTagSet() {
    if (!input.project || !input.analysis) return;
    input.setLoading(true);
    input.setStatus("正在保存标签版本...");

    try {
      const saved = await postJson<TagSetDto>(`/api/projects/${input.project.id}/tag-sets`, {
        intentSessionId: input.intentSession?.id,
        name: "工作台确认标签",
        tags: input.tagDraft,
        missingFields: input.analysis.missing_fields,
        confirmedByUser: false
      });
      input.setTagSet(saved);
      input.setStatus(`已保存标签 v${saved.version}，可继续确认`);
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "标签保存失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function confirmTagSet() {
    if (!input.tagSet) return;
    input.setLoading(true);
    input.setStatus("正在确认标签...");

    try {
      const confirmed = await postJson<TagSetDto>(`/api/tag-sets/${input.tagSet.id}/confirm`, {
        confirmationSummary: "用户在工作台确认标签"
      });
      input.setTagSet(confirmed);
      input.setStatus("标签已确认，可以编译图片 Prompt");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "标签确认失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function compileImagePrompt() {
    if (!input.project || !input.tagSet) return;
    input.setLoading(true);
    input.setStatus("正在编译图片 Prompt...");

    try {
      const response = await postJson<{
        promptArtifact: PromptArtifactDto;
      }>(`/api/projects/${input.project.id}/prompts/compile-image`, {
        tagSetId: input.tagSet.id,
        targetProvider: input.imageRoute?.providerKey ?? "generic",
        targetModel: input.imageRoute?.modelKey ?? "generic-image",
        title: "工作台图片 Prompt"
      });
      input.setPromptArtifact(response.promptArtifact);
      input.setPromptHistory((current) => upsertById([response.promptArtifact, ...current]));
      input.setGeneratedAssets([]);
      input.setConfirmedAssetId(null);
      input.setPromptComparison(null);
      input.setStatus("图片 Prompt 已编译并入库");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "Prompt 编译失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function generateImage(route = "image", mode: "draft" | "intent" | "standard" | "final" = "standard") {
    if (!input.project || !input.promptArtifact) return;
    input.setLoading(true);
    input.setStatus(route === "image_draft" ? "正在生成草图/意向图..." : "正在调用图片生成模型...");

    try {
      const response = await postJson<{
        generationJob: GenerationJobDto;
        assets: AssetDto[];
        estimatedReadyAt?: string;
      }>(`/api/projects/${input.project.id}/images/generate`, {
        promptArtifactId: input.promptArtifact.id,
        route,
        mode
      });
      input.setGenerationJobs((current) => upsertById([response.generationJob, ...current]));
      input.setGeneratedAssets(response.assets);
      input.setConfirmedAssetId(null);
      input.setStatus(
        `生成任务已入队，预计 ${formatDateTime(response.estimatedReadyAt ?? response.generationJob.estimatedReadyAt)} 后读取结果`
      );
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "图片生成失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function refinePromptFromDraft() {
    if (!input.project || !input.promptArtifact || !input.confirmedAssetId) return;
    input.setLoading(true);
    input.setStatus("正在基于草图优化高清 Prompt...");

    try {
      const response = await postJson<{ promptArtifact: PromptArtifactDto }>(
        `/api/projects/${input.project.id}/prompts/refine-image`,
        {
          promptArtifactId: input.promptArtifact.id,
          sourceAssetId: input.confirmedAssetId,
          refinementInstruction: input.refinementInstruction,
          title: "基于草图的高清 Prompt"
        }
      );
      input.setPromptArtifact(response.promptArtifact);
      input.setPromptHistory((current) => upsertById([response.promptArtifact, ...current]));
      input.setPromptComparison(null);
      input.setStatus("高清 Prompt 已生成，可以生成高清图");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "高清 Prompt 优化失败");
    } finally {
      input.setLoading(false);
    }
  }

  return {
    saveTagSet,
    confirmTagSet,
    compileImagePrompt,
    generateImage,
    refinePromptFromDraft
  };
}
