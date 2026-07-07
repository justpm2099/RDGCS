import { useEffect, useMemo, useState } from "react";
import type { IntentAnalysis } from "@rdgcs/core";

import { getJson, postJson } from "../api/http";
import { useAssetActions } from "../features/assets/useAssetActions";
import { useComicActions } from "../features/comic/useComicActions";
import { useFeedbackActions } from "../features/feedback/useFeedbackActions";
import { useImageActions } from "../features/image/useImageActions";
import { usePromptActions } from "../features/prompts/usePromptActions";
import { useQueueActions } from "../features/queue/useQueueActions";
import { useProjectQueuePolling } from "./workbench/useProjectQueuePolling";
import { createWorkflowProject, loadProjectSnapshot, readWorkbenchSeed, viewForProjectType } from "./workbench/projectSession";
import { useWorkbenchNavigation } from "./workbench/useWorkbenchNavigation";
import { useWorkbenchNotifications } from "./workbench/useWorkbenchNotifications";
import type {
  ActiveView,
  AiCenterConfigDto,
  AssetDto,
  ComicPanelDto,
  GenerationBatchDto,
  GenerationJobDto,
  IntentSessionDto,
  ProjectDto,
  PromptArtifactDto,
  PromptComparisonDto,
  QueueSummaryDto,
  TagSetDto,
  WorkflowStartInput,
  WorkbenchActions,
  WorkbenchViewProps
} from "../types";
import { examples } from "../types";
import { buildBatchAssetGroups } from "../features/comic/panelUtils";
import { isActiveJob } from "../utils";

export function useWorkbenchController() {
  const { activeView, setActiveView, activeModal, setActiveModal, activeNavItem } = useWorkbenchNavigation();
  const [rawInput, setRawInput] = useState(examples[0] ?? "");
  const [project, setProject] = useState<ProjectDto | null>(null);
  const [intentSession, setIntentSession] = useState<IntentSessionDto | null>(null);
  const [analysis, setAnalysis] = useState<IntentAnalysis | null>(null);
  const [tagDraft, setTagDraft] = useState<Record<string, string[]>>({});
  const [tagSet, setTagSet] = useState<TagSetDto | null>(null);
  const [promptArtifact, setPromptArtifact] = useState<PromptArtifactDto | null>(null);
  const [promptHistory, setPromptHistory] = useState<PromptArtifactDto[]>([]);
  const [aiConfig, setAiConfig] = useState<AiCenterConfigDto | null>(null);
  const [assistantReply, setAssistantReply] = useState("");
  const [generatedAssets, setGeneratedAssets] = useState<AssetDto[]>([]);
  const [projectAssets, setProjectAssets] = useState<AssetDto[]>([]);
  const [generationJobs, setGenerationJobs] = useState<GenerationJobDto[]>([]);
  const [generationBatches, setGenerationBatches] = useState<GenerationBatchDto[]>([]);
  const [queueSummary, setQueueSummary] = useState<QueueSummaryDto | null>(null);
  const [confirmedAssetId, setConfirmedAssetId] = useState<string | null>(null);
  const [promptEditTitle, setPromptEditTitle] = useState("工作台手动编辑 Prompt");
  const [promptEditorPositive, setPromptEditorPositive] = useState("");
  const [promptEditorNegative, setPromptEditorNegative] = useState("");
  const [promptEditorParametersText, setPromptEditorParametersText] = useState("{}");
  const [promptEditSummary, setPromptEditSummary] = useState("手动优化 Prompt 表达，使生成结果更贴近当前目标。");
  const [promptComparison, setPromptComparison] = useState<PromptComparisonDto | null>(null);
  const [refinementInstruction, setRefinementInstruction] =
    useState("保留草图构图和主体，提升材质、光影、细节和成片质量。");
  const [comicCharacterName, setComicCharacterName] = useState("主角");
  const [comicCharacterDescription, setComicCharacterDescription] =
    useState("同一个年轻女性角色，短黑发，蓝紫色霓虹反光外套，冷静但紧张的表情。");
  const [comicCharacterAgeIdentity, setComicCharacterAgeIdentity] = useState("20 岁左右的城市快递员");
  const [comicCharacterFacialFeatures, setComicCharacterFacialFeatures] =
    useState("琥珀色眼睛，左脸细小疤痕，冷白肤色");
  const [comicCharacterHairstyle, setComicCharacterHairstyle] = useState("短黑发，雨水打湿后贴近脸侧");
  const [comicCharacterWardrobe, setComicCharacterWardrobe] =
    useState("透明雨衣，蓝紫色霓虹反光外套，黑色斜挎包，白色运动鞋");
  const [comicCharacterColorPalette, setComicCharacterColorPalette] = useState("teal, magenta, warm amber");
  const [comicCharacterBodyType, setComicCharacterBodyType] = useState("修长，动作轻快");
  const [comicCharacterExpression, setComicCharacterExpression] = useState("冷静但紧张，眼神警觉");
  const [comicCharacterConsistencyNotes, setComicCharacterConsistencyNotes] =
    useState("same face, same hairstyle, same raincoat, same messenger bag, same color palette");
  const [comicCharacterForbiddenChanges, setComicCharacterForbiddenChanges] =
    useState("different hairstyle, changed outfit, extra accessories, age shift, different eye color");
  const [comicCharacterId, setComicCharacterId] = useState<string | null>(null);
  const [comicCharacterVersionId, setComicCharacterVersionId] = useState<string | null>(null);
  const [comicStoryline, setComicStoryline] =
    useState("她在雨夜街头发现发光线索。她追随线索进入小巷。她看见未来自己的影像。她做出选择并转身面对镜头。");
  const [comicPanelCount, setComicPanelCount] = useState(4);
  const [comicStoryboard, setComicStoryboard] = useState<ComicPanelDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("等待输入需求");
  const {
    notifications,
    pushNotification,
    pushJobNotifications,
    resetNotifications,
    resetJobStatusMemory,
    dismissNotification
  } = useWorkbenchNotifications();

  const canCompile = tagSet?.confirmedByUser && analysis?.content_type === "image";
  const imageRoute = aiConfig?.runtime.routes.image;
  const draftImageRoute = aiConfig?.runtime.routes.image_draft;
  const imageProvider = imageRoute ? aiConfig?.runtime.providers[imageRoute.providerKey] : undefined;
  const assetGallery = (projectAssets.length > 0 ? projectAssets : generatedAssets).filter(
    (asset) => asset.status !== "deleted"
  );
  const batchAssetGroups = useMemo(
    () => buildBatchAssetGroups(generationBatches, generationJobs, assetGallery),
    [assetGallery, generationBatches, generationJobs]
  );
  const queueActions = useQueueActions({
    project,
    generationJobs,
    setProjectAssets,
    setPromptHistory,
    setGenerationJobs,
    setGenerationBatches,
    setQueueSummary,
    setLoading,
    setStatus
  });
  const imageActions = useImageActions({
    project,
    intentSession,
    analysis,
    tagDraft,
    tagSet,
    promptArtifact,
    imageRoute,
    confirmedAssetId,
    refinementInstruction,
    setTagSet,
    setPromptArtifact,
    setPromptHistory,
    setGeneratedAssets,
    setGenerationJobs,
    setConfirmedAssetId,
    setPromptComparison,
    setLoading,
    setStatus
  });
  const assetActions = useAssetActions({
    confirmedAssetId,
    setGeneratedAssets,
    setProjectAssets,
    setConfirmedAssetId,
    setLoading,
    setStatus
  });
  const promptActions = usePromptActions({
    project,
    promptArtifact,
    promptEditTitle,
    promptEditorPositive,
    promptEditorNegative,
    promptEditorParametersText,
    promptEditSummary,
    promptComparison,
    setPromptEditTitle,
    setPromptEditorPositive,
    setPromptEditorNegative,
    setPromptEditorParametersText,
    setPromptEditSummary,
    setPromptArtifact,
    setPromptHistory,
    setPromptComparison,
    setLoading,
    setStatus
  });
  const comicActions = useComicActions({
    project,
    promptArtifact,
    comicCharacterName,
    comicCharacterDescription,
    comicCharacterAgeIdentity,
    comicCharacterFacialFeatures,
    comicCharacterHairstyle,
    comicCharacterWardrobe,
    comicCharacterColorPalette,
    comicCharacterBodyType,
    comicCharacterExpression,
    comicCharacterConsistencyNotes,
    comicCharacterForbiddenChanges,
    comicCharacterId,
    comicCharacterVersionId,
    comicStoryline,
    comicPanelCount,
    comicStoryboard,
    setComicPanelCount,
    setComicStoryboard,
    setGenerationBatches,
    setGenerationJobs,
    setPromptHistory,
    setLoading,
    setStatus
  });
  const feedbackActions = useFeedbackActions({
    project,
    setStatus,
    pushNotification
  });

  useEffect(() => {
    getJson<AiCenterConfigDto>("/api/ai-center/config")
      .then(setAiConfig)
      .catch((error) => {
        setStatus(error instanceof Error ? error.message : "AI Center 配置读取失败");
      });
  }, []);

  useEffect(() => {
    const seed = readWorkbenchSeed();
    if (!seed) return;

    setProject(seed.project);
    setIntentSession(null);
    setAnalysis(seed.analysis);
    setTagDraft(seed.tagDraft ?? seed.analysis.suggested_tags ?? {});
    setTagSet(seed.tagSet ?? null);
    setPromptArtifact(seed.promptArtifact ?? null);
    setPromptHistory(seed.promptHistory ?? (seed.promptArtifact ? [seed.promptArtifact] : []));
    setGeneratedAssets([]);
    setProjectAssets([]);
    setGenerationJobs([]);
    setGenerationBatches([]);
    setQueueSummary(null);
    setConfirmedAssetId(null);
    setPromptComparison(null);
    resetNotifications();
    resetJobStatusMemory();
    setActiveView(viewForProjectType(seed.project.type));
    setStatus("已加载 UI smoke 项目种子");
  }, []);

  useEffect(() => {
    setPromptEditorPositive(promptArtifact?.positivePrompt ?? "");
    setPromptEditorNegative(promptArtifact?.negativePrompt ?? "");
    setPromptEditorParametersText(JSON.stringify(promptArtifact?.parameters ?? {}, null, 2));
    setPromptEditTitle(promptArtifact ? `${promptArtifact.title ?? "Image Prompt"} edited` : "工作台手动编辑 Prompt");
  }, [promptArtifact]);

  useProjectQueuePolling({
    project,
    refreshProjectHistory: queueActions.refreshProjectHistory,
    pushJobNotifications,
    setGenerationJobs,
    setGenerationBatches,
    setQueueSummary,
    setStatus
  });

  async function startWorkflow(input: WorkflowStartInput = {}) {
    const normalizedRawInput = (input.rawInput ?? rawInput).trim();
    if (!normalizedRawInput) return;
    setLoading(true);
    setProject(null);
    setIntentSession(null);
    setAnalysis(null);
    setTagSet(null);
    setPromptArtifact(null);
    setPromptHistory([]);
    setAssistantReply("");
    setGeneratedAssets([]);
    setProjectAssets([]);
    setGenerationJobs([]);
    setGenerationBatches([]);
    setQueueSummary(null);
    setConfirmedAssetId(null);
    setPromptComparison(null);
    setComicStoryboard([]);
    setComicCharacterId(null);
    setComicCharacterVersionId(null);
    resetNotifications();
    resetJobStatusMemory();
    setStatus("AI 正在解析需求...");

    try {
      setStatus("正在创建项目...");
      setStatus("正在保存意图会话...");
      const session = await createWorkflowProject(input, rawInput);
      if (!session) return;

      setProject(session.project);
      setIntentSession(session.intentSession);
      setAnalysis(session.analysis);
      setTagDraft(session.analysis.suggested_tags ?? {});
      setRawInput(session.normalizedRawInput);
      setActiveModal(null);
      setActiveView(viewForProjectType(session.analysis.content_type));
      setStatus("请确认或编辑标签");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "解析失败");
    } finally {
      setLoading(false);
    }
  }

  async function askAssistant() {
    setLoading(true);
    setAssistantReply("");
    setStatus("AI 助理正在给出优化建议...");

    try {
      const response = await postJson<{ text: string }>("/api/ai-center/assistant", {
        route: "assistant",
        system:
          "你是 RDGCS 的创作意图助理。请用中文简洁指出用户需求中缺失的生图/视频生成关键信息，并给出可选择的标签建议。",
        input: rawInput
      });
      setAssistantReply(response.text);
      setStatus("AI 助理建议已返回");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "AI 助理调用失败");
    } finally {
      setLoading(false);
    }
  }

  async function openProject(projectId: string) {
    setLoading(true);
    setStatus("正在加载项目概览...");

    try {
      const snapshot = await loadProjectSnapshot(projectId);

      setProject(snapshot.project);
      setIntentSession(snapshot.intentSession);
      setAnalysis(null);
      setTagSet(snapshot.tagSet);
      setTagDraft(snapshot.tagDraft);
      setPromptArtifact(snapshot.promptArtifact);
      setPromptHistory(snapshot.promptHistory);
      setGeneratedAssets([]);
      setProjectAssets(snapshot.assets);
      setGenerationJobs(snapshot.jobs);
      setGenerationBatches(snapshot.batches);
      setQueueSummary(snapshot.queueSummary);
      setConfirmedAssetId(snapshot.favoriteAssetId);
      setPromptComparison(null);
      setComicStoryboard([]);
      setComicCharacterId(null);
      setComicCharacterVersionId(null);
      resetNotifications();
      resetJobStatusMemory(snapshot.jobs);
      setActiveView("dashboard");
      setActiveModal(null);
      setStatus(`已打开项目：${snapshot.project.title}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "项目加载失败");
    } finally {
      setLoading(false);
    }
  }

  const preview = useMemo(
    () => ({
      project,
      intentSession,
      analysis,
      tagSet,
      promptArtifact,
      promptHistory: promptHistory.map((item) => ({
        id: item.id,
        version: item.version,
        title: item.title,
        targetProvider: item.targetProvider,
        targetModel: item.targetModel,
        createdAt: item.createdAt
      })),
      generatedAssets: generatedAssets.map((asset) => ({
        ...asset,
        uri: asset.uri.startsWith("data:") ? `${asset.uri.slice(0, 40)}...` : asset.uri
      })),
      generationJobs: generationJobs.map((job) => ({
        id: job.id,
        batchId: job.batchId,
        status: job.status,
        progress: job.progress,
        provider: `${job.providerKey}/${job.modelKey}`,
        attempts: `${job.attemptCount}/${job.maxAttempts}`,
        estimatedReadyAt: job.estimatedReadyAt,
        resultAssetCount: job.resultAssetCount
      })),
      generationBatches: generationBatches.map((batch) => ({
        id: batch.id,
        name: batch.name,
        status: batch.status,
        progress: `${batch.completedJobs}/${batch.totalJobs}`,
        failedJobs: batch.failedJobs,
        costEstimate: batch.costEstimate
      })),
      queueSummary,
      comicStoryboard,
      assetCount: projectAssets.length
    }),
    [
      analysis,
      generatedAssets,
      generationJobs,
      generationBatches,
      queueSummary,
      intentSession,
      project,
      projectAssets.length,
      promptArtifact,
      promptHistory,
      comicStoryboard,
      tagSet
    ]
  );

  const activeJobCount = generationJobs.filter((job) => isActiveJob(job)).length;
  const failedJobCount = generationJobs.filter((job) => job.status === "failed").length;
  const completedJobCount = generationJobs.filter((job) => job.status === "completed").length;

  const actions: WorkbenchActions = {
    startWorkflow,
    openProject,
    syncProject: setProject,
    saveTagSet: imageActions.saveTagSet,
    confirmTagSet: imageActions.confirmTagSet,
    compileImagePrompt: imageActions.compileImagePrompt,
    askAssistant,
    generateImage: imageActions.generateImage,
    confirmDraftAsset: assetActions.confirmDraftAsset,
    refinePromptFromDraft: imageActions.refinePromptFromDraft,
    saveEditedPromptVersion: promptActions.saveEditedPromptVersion,
    refreshProjectHistory: () => queueActions.refreshProjectHistory(),
    cancelQueuedJob: queueActions.cancelQueuedJob,
    retryQueuedJob: queueActions.retryQueuedJob,
    cancelGenerationBatch: queueActions.cancelGenerationBatch,
    pauseGenerationBatch: queueActions.pauseGenerationBatch,
    resumeGenerationBatch: queueActions.resumeGenerationBatch,
    retryBatchFailedJobs: queueActions.retryBatchFailedJobs,
    previewComicStoryboard: comicActions.previewComicStoryboard,
    createComicBatch: comicActions.createComicBatch,
    updateComicPanel: comicActions.updateComicPanel,
    addComicPanel: comicActions.addComicPanel,
    duplicateComicPanel: comicActions.duplicateComicPanel,
    deleteComicPanel: comicActions.deleteComicPanel,
    moveComicPanel: comicActions.moveComicPanel,
    clearComicStoryboard: comicActions.clearComicStoryboard,
    comparePromptVersion: promptActions.comparePromptVersion,
    adoptPromptComparisonField: promptActions.adoptPromptComparisonField,
    rollbackPromptVersion: promptActions.rollbackPromptVersion,
    toggleAssetFavorite: assetActions.toggleAssetFavorite,
    archiveAsset: assetActions.archiveAsset,
    restoreAsset: assetActions.restoreAsset,
    deleteAsset: assetActions.deleteAsset,
    scanDeletedAssetObjects: assetActions.scanDeletedAssetObjects,
    submitFeedback: feedbackActions.submitFeedback,
    dismissNotification
  };

  const viewProps: WorkbenchViewProps = {
    activeNavItem,
    loading,
    status,
    rawInput,
    setRawInput,
    project,
    intentSession,
    analysis,
    tagDraft,
    setTagDraft,
    tagSet,
    setTagSet,
    promptArtifact,
    setPromptArtifact,
    promptHistory,
    aiConfig,
    assistantReply,
    assetGallery,
    generationJobs,
    generationBatches,
    queueSummary,
    batchAssetGroups,
    confirmedAssetId,
    promptEditTitle,
    setPromptEditTitle,
    promptEditorPositive,
    setPromptEditorPositive,
    promptEditorNegative,
    setPromptEditorNegative,
    promptEditorParametersText,
    setPromptEditorParametersText,
    promptEditSummary,
    setPromptEditSummary,
    promptComparison,
    refinementInstruction,
    setRefinementInstruction,
    comicCharacterName,
    setComicCharacterName,
    comicCharacterDescription,
    setComicCharacterDescription,
    comicCharacterAgeIdentity,
    setComicCharacterAgeIdentity,
    comicCharacterFacialFeatures,
    setComicCharacterFacialFeatures,
    comicCharacterHairstyle,
    setComicCharacterHairstyle,
    comicCharacterWardrobe,
    setComicCharacterWardrobe,
    comicCharacterColorPalette,
    setComicCharacterColorPalette,
    comicCharacterBodyType,
    setComicCharacterBodyType,
    comicCharacterExpression,
    setComicCharacterExpression,
    comicCharacterConsistencyNotes,
    setComicCharacterConsistencyNotes,
    comicCharacterForbiddenChanges,
    setComicCharacterForbiddenChanges,
    comicCharacterId,
    setComicCharacterId,
    comicCharacterVersionId,
    setComicCharacterVersionId,
    comicStoryline,
    setComicStoryline,
    comicPanelCount,
    setComicPanelCount,
    comicStoryboard,
    canCompile,
    imageRoute,
    draftImageRoute,
    imageProvider,
    activeJobCount,
    failedJobCount,
    completedJobCount,
    notifications,
    preview,
    setActiveView,
    setActiveModal,
    actions
  };

  return {
    activeView,
    activeModal,
    activeNavItem,
    project,
    aiConfig,
    status,
    loading,
    viewProps
  };
}
