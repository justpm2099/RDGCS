import type { Dispatch, SetStateAction } from "react";

import { postJson } from "../../api/http";
import type { ComicPanelDto, GenerationBatchDto, GenerationJobDto, ProjectDto, PromptArtifactDto } from "../../types";
import { buildComicBatchPayload as buildComicBatchRequestPayload } from "./mappers";
import { resequenceComicPanels } from "./panelUtils";
import { upsertById } from "../../utils";

type SetState<T> = Dispatch<SetStateAction<T>>;

export function useComicActions(input: {
  project: ProjectDto | null;
  promptArtifact: PromptArtifactDto | null;
  comicCharacterName: string;
  comicCharacterDescription: string;
  comicCharacterAgeIdentity: string;
  comicCharacterFacialFeatures: string;
  comicCharacterHairstyle: string;
  comicCharacterWardrobe: string;
  comicCharacterColorPalette: string;
  comicCharacterBodyType: string;
  comicCharacterExpression: string;
  comicCharacterConsistencyNotes: string;
  comicCharacterForbiddenChanges: string;
  comicCharacterId: string | null;
  comicCharacterVersionId: string | null;
  comicStoryline: string;
  comicPanelCount: number;
  comicStoryboard: ComicPanelDto[];
  setComicPanelCount: SetState<number>;
  setComicStoryboard: SetState<ComicPanelDto[]>;
  setGenerationBatches: SetState<GenerationBatchDto[]>;
  setGenerationJobs: SetState<GenerationJobDto[]>;
  setPromptHistory: SetState<PromptArtifactDto[]>;
  setLoading: SetState<boolean>;
  setStatus: SetState<string>;
}) {
  async function previewComicStoryboard() {
    if (!input.project || !input.promptArtifact) return;
    input.setLoading(true);
    input.setStatus("正在生成可编辑分镜...");

    try {
      const response = await postJson<{
        storyboard: ComicPanelDto[];
        costEstimate: { total: number; perImage: number; currency: string; quality: string };
        panelCount: number;
      }>(`/api/projects/${input.project.id}/images/comic-storyboard/preview`, buildComicBatchPayload(false));
      input.setComicStoryboard(response.storyboard);
      input.setStatus(
        `已生成 ${response.panelCount} 格可编辑分镜，预估成本 ${response.costEstimate.total} ${response.costEstimate.currency}`
      );
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "分镜生成失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function createComicBatch() {
    if (!input.project || !input.promptArtifact) return;
    input.setLoading(true);
    input.setStatus("正在确认分镜并批量入队...");

    try {
      const response = await postJson<{
        batch: GenerationBatchDto;
        storyboard: ComicPanelDto[];
        promptArtifacts: PromptArtifactDto[];
        jobs: GenerationJobDto[];
        costEstimate: { total: number; perImage: number; currency: string; quality: string };
      }>(`/api/projects/${input.project.id}/images/comic-batches`, buildComicBatchPayload(true));
      input.setComicStoryboard(response.storyboard);
      input.setGenerationBatches((current) => upsertById([response.batch, ...current]));
      input.setGenerationJobs((current) => upsertById([...response.jobs, ...current]));
      input.setPromptHistory((current) => upsertById([...response.promptArtifacts, ...current]));
      input.setStatus(
        `漫画套图已入队：${response.jobs.length} 格，预估成本 ${response.costEstimate.total} ${response.costEstimate.currency}`
      );
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "漫画套图入队失败");
    } finally {
      input.setLoading(false);
    }
  }

  function updateComicPanel(panelId: string, field: keyof ComicPanelDto, value: string) {
    input.setComicStoryboard((current) =>
      current.map((panel) => (panel.panelId === panelId ? { ...panel, [field]: value } : panel))
    );
  }

  function addComicPanel() {
    input.setComicStoryboard((current) => {
      const nextOrder = current.length + 1;
      const next = resequenceComicPanels([
        ...current,
        {
          panelId: `panel-${nextOrder}`,
          order: nextOrder,
          title: `第 ${nextOrder} 格`,
          storyBeat: "新的故事节拍",
          scene: "story continuation scene",
          action: "character reacts and advances the plot",
          camera: "medium shot",
          composition: "comic panel composition, clear focal subject, readable action",
          lighting: "consistent cinematic comic lighting"
        }
      ]);
      input.setComicPanelCount(next.length);
      return next;
    });
  }

  function duplicateComicPanel(panelId: string) {
    input.setComicStoryboard((current) => {
      const sourceIndex = current.findIndex((panel) => panel.panelId === panelId);
      if (sourceIndex < 0) return current;
      const source = current[sourceIndex]!;
      const next = resequenceComicPanels([
        ...current.slice(0, sourceIndex + 1),
        {
          ...source,
          title: `${source.title ?? `第 ${source.order} 格`} copy`
        },
        ...current.slice(sourceIndex + 1)
      ]);
      input.setComicPanelCount(next.length);
      return next;
    });
  }

  function deleteComicPanel(panelId: string) {
    input.setComicStoryboard((current) => {
      if (current.length <= 1) return current;
      const next = resequenceComicPanels(current.filter((panel) => panel.panelId !== panelId));
      input.setComicPanelCount(next.length);
      return next;
    });
  }

  function moveComicPanel(panelId: string, direction: -1 | 1) {
    input.setComicStoryboard((current) => {
      const sourceIndex = current.findIndex((panel) => panel.panelId === panelId);
      const targetIndex = sourceIndex + direction;
      if (sourceIndex < 0 || targetIndex < 0 || targetIndex >= current.length) return current;
      const next = current.slice();
      [next[sourceIndex], next[targetIndex]] = [next[targetIndex]!, next[sourceIndex]!];
      return resequenceComicPanels(next);
    });
  }

  function clearComicStoryboard() {
    input.setComicStoryboard([]);
  }

  function buildComicBatchPayload(includePanels: boolean) {
    if (!input.promptArtifact) return null;
    return buildComicBatchPayloadFromState(includePanels);
  }

  function buildComicBatchPayloadFromState(includePanels: boolean) {
    return buildComicBatchRequestPayload({
      promptArtifact: input.promptArtifact!,
      name: "漫画套图 Batch",
      storyline: input.comicStoryline,
      panelCount: input.comicPanelCount,
      panels: input.comicStoryboard,
      includePanels,
      characterName: input.comicCharacterName,
      characterDescription: input.comicCharacterDescription,
      characterAgeIdentity: input.comicCharacterAgeIdentity,
      characterFacialFeatures: input.comicCharacterFacialFeatures,
      characterHairstyle: input.comicCharacterHairstyle,
      characterWardrobe: input.comicCharacterWardrobe,
      characterColorPalette: input.comicCharacterColorPalette,
      characterBodyType: input.comicCharacterBodyType,
      characterExpression: input.comicCharacterExpression,
      characterConsistencyNotes: input.comicCharacterConsistencyNotes,
      characterForbiddenChanges: input.comicCharacterForbiddenChanges,
      characterId: input.comicCharacterId,
      characterVersionId: input.comicCharacterVersionId
    });
  }

  return {
    previewComicStoryboard,
    createComicBatch,
    updateComicPanel,
    addComicPanel,
    duplicateComicPanel,
    deleteComicPanel,
    moveComicPanel,
    clearComicStoryboard
  };
}
