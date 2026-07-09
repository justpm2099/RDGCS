import { useCallback, useEffect, useMemo, useState } from "react";
import type { CreativeDetailMatrix, IntentAnalysis } from "@rdgcs/core";

import { getJson, patchJson, postJson } from "../api/http";
import { buildInitialCreativeDetailMatrix, readProjectCreativeDetailMatrix } from "../creativeDetailMatrix";
import { useAssetActions } from "../features/assets/useAssetActions";
import { useComicActions } from "../features/comic/useComicActions";
import { useFeedbackActions } from "../features/feedback/useFeedbackActions";
import { useImageActions } from "../features/image/useImageActions";
import { usePromptActions } from "../features/prompts/usePromptActions";
import { useQueueActions } from "../features/queue/useQueueActions";
import { useProjectQueuePolling } from "./workbench/useProjectQueuePolling";
import {
  createWorkflowProject,
  loadProjectSnapshot,
  readWorkbenchSeed,
  viewForProjectType,
  type ProjectSnapshot
} from "./workbench/projectSession";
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
  const { activeView, routeProjectId, navigateToView, activeModal, setActiveModal, activeNavItem } =
    useWorkbenchNavigation();
  const [rawInput, setRawInput] = useState(examples[0] ?? "");
  const [project, setProject] = useState<ProjectDto | null>(null);
  const [intentSession, setIntentSession] = useState<IntentSessionDto | null>(null);
  const [analysis, setAnalysis] = useState<IntentAnalysis | null>(null);
  const [tagDraft, setTagDraft] = useState<Record<string, string[]>>({});
  const [tagSet, setTagSet] = useState<TagSetDto | null>(null);
  const [creativeDetailMatrix, setCreativeDetailMatrix] = useState<CreativeDetailMatrix>(() =>
    buildInitialCreativeDetailMatrix(null, {})
  );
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
  const [apiHealth, setApiHealth] = useState<{
    status: "checking" | "connected" | "degraded" | "disconnected";
    label: string;
    lastCheckedAt: string | null;
  }>({
    status: "checking",
    label: "API 检查中",
    lastCheckedAt: null
  });
  const [workflowStartedAt, setWorkflowStartedAt] = useState<number | null>(null);
  const [workflowClock, setWorkflowClock] = useState(Date.now());
  const {
    notifications,
    pushNotification,
    pushJobNotifications,
    resetNotifications,
    resetJobStatusMemory,
    dismissNotification
  } = useWorkbenchNotifications();
  const setActiveView = useCallback(
    (view: ActiveView) => navigateToView(view, project?.id ?? routeProjectId ?? null),
    [navigateToView, project?.id, routeProjectId]
  );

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
    void refreshAiConfig();
  }, []);

  useEffect(() => {
    if (activeView === "aiCenter" && !aiConfig) {
      void refreshAiConfig();
    }
  }, [activeView, aiConfig]);

  useEffect(() => {
    void refreshApiHealth();
  }, []);

  useEffect(() => {
    if (!workflowStartedAt) return;
    const timer = window.setInterval(() => setWorkflowClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [workflowStartedAt]);

  useEffect(() => {
    if (!routeProjectId || project?.id === routeProjectId) return;
    const projectId = routeProjectId;
    let cancelled = false;

    async function loadRouteProject() {
      setLoading(true);
      setStatus("正在加载项目页面...");

      try {
        const snapshot = await loadProjectSnapshot(projectId);
        if (cancelled) return;
        applyProjectSnapshot(snapshot);
        setStatus(`已打开项目：${snapshot.project.title}`);
      } catch (error) {
        if (cancelled) return;
        setStatus(error instanceof Error ? error.message : "项目加载失败");
        pushNotification({
          type: "error",
          title: "项目加载失败",
          description: error instanceof Error ? error.message : "刷新当前项目页面时未能读取数据。"
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadRouteProject();
    return () => {
      cancelled = true;
    };
  }, [routeProjectId, project?.id]);

  useEffect(() => {
    const seed = readWorkbenchSeed();
    if (!seed) return;

    setProject(seed.project);
    setIntentSession(null);
    setAnalysis(seed.analysis);
    setTagDraft(seed.tagDraft ?? seed.analysis.suggested_tags ?? {});
    setTagSet(seed.tagSet ?? null);
    setCreativeDetailMatrix(readProjectCreativeDetailMatrix(seed.project, seed.tagDraft ?? seed.analysis.suggested_tags ?? {}));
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
    navigateToView(viewForProjectType(seed.project.type), seed.project.id);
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
    setWorkflowStartedAt(Date.now());
    setWorkflowClock(Date.now());
    setActiveModal(null);
    setProject(null);
    setIntentSession(null);
    setAnalysis(null);
    setTagSet(null);
    setCreativeDetailMatrix(buildInitialCreativeDetailMatrix(null, {}));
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
    setStatus(input.creationMode === "manual" ? "项目创建已提交，正在后台初始化..." : "项目创建已提交，正在后台解析需求...");
    pushNotification({
      type: "info",
      title: "项目创建已提交",
      description: "创建流程已转入后台执行，可继续查看页面状态。"
    });

    try {
      setStatus(input.creationMode === "manual" ? "正在创建项目..." : "AI 正在解析需求...");
      const session = await createWorkflowProject(input, rawInput);
      if (!session) return;

      setProject(session.project);
      setIntentSession(session.intentSession);
      setAnalysis(session.analysis);
      setTagDraft(session.analysis.suggested_tags ?? {});
      setCreativeDetailMatrix(readProjectCreativeDetailMatrix(session.project, session.analysis.suggested_tags ?? {}));
      setRawInput(session.normalizedRawInput);
      navigateToView(viewForProjectType(session.analysis.content_type), session.project.id);
      setStatus("请确认或编辑标签");
      pushNotification({
        type: "success",
        title: "项目创建完成",
        description: `已进入「${session.project.title}」，可以继续确认标签和编译 Prompt。`
      });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "解析失败");
      pushNotification({
        type: "error",
        title: "项目创建失败",
        description: error instanceof Error ? error.message : "创建流程未完成，请重试。"
      });
    } finally {
      setLoading(false);
      setWorkflowStartedAt(null);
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

  async function refreshAiConfig() {
    try {
      const config = await getJson<AiCenterConfigDto>("/api/ai-center/config", { timeoutMs: 15000 });
      setAiConfig(config);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "AI Center 配置读取失败");
    }
  }

  async function refreshApiHealth() {
    setApiHealth((current) => ({
      ...current,
      status: "checking",
      label: "API 检查中"
    }));

    try {
      const [api, db] = await Promise.all([
        getJson<{ ok: boolean }>("/health", { timeoutMs: 5000 }),
        getJson<{ ok: boolean }>("/health/db", { timeoutMs: 5000 })
      ]);
      const healthy = api.ok && db.ok;
      setApiHealth({
        status: healthy ? "connected" : "degraded",
        label: healthy ? "API 正常" : "API 降级",
        lastCheckedAt: new Date().toLocaleTimeString()
      });
    } catch {
      setApiHealth({
        status: "disconnected",
        label: "API 断开",
        lastCheckedAt: new Date().toLocaleTimeString()
      });
    }
  }

  async function openProject(projectId: string) {
    setLoading(true);
    setStatus("正在加载项目概览...");

    try {
      const snapshot = await loadProjectSnapshot(projectId);

      applyProjectSnapshot(snapshot);
      resetNotifications();
      resetJobStatusMemory(snapshot.jobs);
      navigateToView("dashboard", snapshot.project.id);
      setActiveModal(null);
      setStatus(`已打开项目：${snapshot.project.title}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "项目加载失败");
    } finally {
      setLoading(false);
    }
  }

  function applyProjectSnapshot(snapshot: ProjectSnapshot) {
    setProject(snapshot.project);
    setIntentSession(snapshot.intentSession);
    setAnalysis(null);
    setTagSet(snapshot.tagSet);
    setTagDraft(snapshot.tagDraft);
    setCreativeDetailMatrix(readProjectCreativeDetailMatrix(snapshot.project, snapshot.tagDraft));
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
    resetJobStatusMemory(snapshot.jobs);
  }

  async function saveCreativeDetailMatrix() {
    if (!project) return;
    setLoading(true);
    setStatus("正在保存创作细节矩阵...");

    try {
      const updated = await patchJson<ProjectDto>(`/api/projects/${project.id}`, {
        metadata: {
          creativeDetailMatrix
        }
      });
      setProject(updated);
      setCreativeDetailMatrix(readProjectCreativeDetailMatrix(updated, tagDraft));
      setStatus("创作细节矩阵已保存");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "创作细节矩阵保存失败");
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
      creativeDetailMatrix,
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
      creativeDetailMatrix,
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
    saveCreativeDetailMatrix,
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

  const displayStatus = workflowStartedAt
    ? `${status} · ${formatElapsedSeconds(Math.max(0, Math.floor((workflowClock - workflowStartedAt) / 1000)))}`
    : status;

  const viewProps: WorkbenchViewProps = {
    activeNavItem,
    loading,
    status: displayStatus,
    rawInput,
    setRawInput,
    project,
    intentSession,
    analysis,
    tagDraft,
    setTagDraft,
    tagSet,
    setTagSet,
    creativeDetailMatrix,
    setCreativeDetailMatrix,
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
    apiHealth: {
      ...apiHealth,
      onRetry: refreshApiHealth
    },
    status: displayStatus,
    loading,
    viewProps
  };
}

function formatElapsedSeconds(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
