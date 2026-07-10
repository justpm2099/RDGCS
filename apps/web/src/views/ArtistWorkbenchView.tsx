import { useEffect, useMemo, useState } from "react";

import { getJson, patchJson, postJson } from "../api/http";
import { Button, EmptyState, PageHeader, StatusBadge } from "../components/ui";
import { QuestionBankPanel, QuestionSelection, type QuestionAnswer, type QuestionDefinition, type QuestionOption } from "../features/questions";
import type {
  AiRouteDto,
  AssetDto,
  ContentItemDto,
  ContentPackDto,
  EvaluationReportDto,
  GenerationJobDto,
  ImprovementPlanDto,
  ProjectDto,
  PromptArtifactDto,
  WorkbenchViewProps
} from "../types";
import { formatDateTime } from "../utils";

type ArtistRoleKey =
  | "painter"
  | "photographer"
  | "designer"
  | "poet"
  | "novelist"
  | "director"
  | "comic_storyboard"
  | "creative_director";

type ArtistTaskKey = "visual_image" | "argument_poster" | "comic_2x2" | "product_photo" | "text_poem" | "short_drama";

type SopStep = {
  id: string;
  label: string;
  question: string;
  output: string;
  required?: boolean;
};

type ArtistTask = {
  key: ArtistTaskKey;
  label: string;
  description: string;
  outputLabel: string;
  defaultRoles: ArtistRoleKey[];
  sop: SopStep[];
};

type ArtistPackage = {
  taskKey: ArtistTaskKey;
  taskLabel: string;
  goal: string;
  background: string;
  audience: string;
  boundary: string;
  artistRoles: ArtistRoleKey[];
  style: string;
  storyboard: string[];
  prompt: string;
  providerStrategy: string;
  sopAnswers: Record<string, string>;
};

type ChatMessage = {
  role: "user" | "artist" | "system";
  text: string;
};

type ArtistNodeVersion = {
  nodeId: string;
  nodeType: string;
  label: string;
  content: string | string[];
  version: number;
  source: "sop" | "manual" | "restore" | "prompt_rebuild" | "evaluation" | "revision_plan";
  changedAt: string;
  previousContent?: string | string[];
  summary?: string;
};

type ArtistNodeVersionMap = Record<string, ArtistNodeVersion[]>;

type ArtistPackageTextField = "goal" | "background" | "audience" | "boundary" | "style" | "providerStrategy" | "prompt";

type ArtistEditableNode =
  | { nodeId: ArtistPackageTextField; label: string; type: ArtistPackageTextField; kind: "field" }
  | { nodeId: `storyboard.${number}`; label: string; type: "storyboard"; kind: "storyboard"; index: number };
type ArtistEditableFieldNode = Extract<ArtistEditableNode, { kind: "field" }>;

type ProviderLabRecord = {
  id: string;
  routeKey: string;
  providerKey: string;
  modelKey: string;
  modality: string;
  prompt: string;
  status: "completed" | "failed" | "queued";
  latencyMs: number;
  message: string;
  testKind?: string;
  sampleRef?: string;
  createdAt: string;
};

type ProviderRecommendation = {
  routeKey: string;
  providerKey: string;
  modelKey: string;
  score: number;
  reason: string;
};

type RolePreset = { presetKey: string; label: string; roles: ArtistRoleKey[]; description: string };
type CreativeAssetStatusFilter = "all" | "ready" | "pending_provider" | "failed";
const providerLabStorageKey = "rdgcsProviderLabRecords";

const artistRoles: Array<{ key: ArtistRoleKey; label: string; description: string }> = [
  { key: "painter", label: "画家", description: "色彩、笔触、画面气质" },
  { key: "photographer", label: "摄影师", description: "镜头、光线、构图和质感" },
  { key: "designer", label: "平面设计师", description: "版式、层级和传播效率" },
  { key: "poet", label: "诗人", description: "意象、隐喻和短句" },
  { key: "novelist", label: "小说作家", description: "人物、冲突和情绪弧线" },
  { key: "director", label: "导演", description: "分镜、节奏和场面调度" },
  { key: "comic_storyboard", label: "漫画分镜师", description: "格间节奏和动作可读性" },
  { key: "creative_director", label: "广告创意总监", description: "受众、卖点和传播角度" }
];

const artistTasks: ArtistTask[] = [
  {
    key: "visual_image",
    label: "单张视觉 / 生图",
    description: "把一个画面想法整理为高准确率图片 Prompt。",
    outputLabel: "图片 Prompt",
    defaultRoles: ["photographer", "painter", "director"],
    sop: [
      { id: "brief", label: "需求原文", question: "你要生成什么画面？请先写下主体、场景和用途。", output: "原始 brief", required: true },
      { id: "subject", label: "主体定义", question: "画面主体是谁或是什么？需要哪些外观、动作、身份或状态？", output: "主体/角色" },
      { id: "scene", label: "环境与氛围", question: "画面发生在哪里？时间、天气、光线、情绪是什么？", output: "场景氛围" },
      { id: "style", label: "风格与构图", question: "希望像摄影、插画、海报还是电影画面？构图、镜头和色彩有什么偏好？", output: "风格策略" },
      { id: "constraints", label: "边界与禁忌", question: "有哪些必须保留、不能出现、不能偏离的内容？", output: "约束条件" }
    ]
  },
  {
    key: "argument_poster",
    label: "观点海报 / 社会议题",
    description: "把价值观点转成可传播的视觉叙事和海报 Prompt。",
    outputLabel: "海报创作包",
    defaultRoles: ["designer", "painter", "director"],
    sop: [
      { id: "claim", label: "核心观点", question: "这张作品想表达什么观点？请用一句话说清楚。", output: "表达观点", required: true },
      { id: "context", label: "现实背景", question: "这个观点来自什么生活场景、社会背景或个人观察？", output: "创作背景" },
      { id: "audience", label: "目标受众", question: "你希望谁看到后被触动？他们可能有什么误解或抗拒？", output: "受众判断" },
      { id: "metaphor", label: "视觉隐喻", question: "这个观点适合用什么画面隐喻？人物、物件、场景可以是什么？", output: "视觉隐喻" },
      { id: "tone", label: "表达分寸", question: "表达要温柔、讽刺、克制、强烈还是悲悯？有哪些边界？", output: "表达边界" },
      { id: "layout", label: "版式与交付", question: "需要单图、2x2 四格、手机壁纸、社媒图还是海报？", output: "交付形式" }
    ]
  },
  {
    key: "comic_2x2",
    label: "2x2 漫画 / 分镜",
    description: "把想法拆成四格节奏，方便进入漫画 Batch。",
    outputLabel: "四格 storyboard",
    defaultRoles: ["comic_storyboard", "director", "novelist"],
    sop: [
      { id: "story", label: "故事主线", question: "四格漫画要讲一个什么小故事？", output: "故事线", required: true },
      { id: "characters", label: "角色锁定", question: "主要角色是谁？外观、性格、关系和不可变特征是什么？", output: "角色设定" },
      { id: "beats", label: "四格节奏", question: "四格分别承担铺垫、冲突、转折、收束中的哪一步？", output: "格间节奏" },
      { id: "style", label: "画风", question: "希望是什么画风、线条、色彩和镜头距离？", output: "画风策略" },
      { id: "dialogue", label: "对白与字幕", question: "是否需要对白、旁白或无字漫画？", output: "文字策略" }
    ]
  },
  {
    key: "product_photo",
    label: "产品图 / 摄影",
    description: "为产品、服装、食物或物件生成可控摄影方案。",
    outputLabel: "产品摄影 Prompt",
    defaultRoles: ["photographer", "designer", "creative_director"],
    sop: [
      { id: "product", label: "产品定义", question: "产品是什么？材质、颜色、卖点和使用场景是什么？", output: "产品 brief", required: true },
      { id: "buyer", label: "目标消费者", question: "面向谁销售或展示？希望他们感到什么？", output: "消费者洞察" },
      { id: "set", label: "布景与道具", question: "需要什么背景、道具、模特或使用场景？", output: "摄影布景" },
      { id: "lighting", label: "灯光与镜头", question: "光线、焦段、视角、景深和质感有什么要求？", output: "摄影参数" },
      { id: "commerce", label: "商业边界", question: "有哪些平台规范、品牌调性或不能误导的内容？", output: "商业约束" }
    ]
  },
  {
    key: "text_poem",
    label: "诗歌 / 文案",
    description: "把情绪、观点或叙事整理成文本创作 SOP。",
    outputLabel: "文本创作包",
    defaultRoles: ["poet", "novelist", "creative_director"],
    sop: [
      { id: "emotion", label: "核心情绪", question: "这段文字最想表达什么情绪或判断？", output: "情绪核心", required: true },
      { id: "imagery", label: "意象系统", question: "有哪些意象、物件、季节、颜色或声音？", output: "意象素材" },
      { id: "form", label: "文体形式", question: "希望是诗、短句、旁白、广告语还是小说段落？", output: "文本形式" },
      { id: "voice", label: "语气", question: "说话者是谁？语气克制、锋利、温柔还是幽默？", output: "叙述声音" },
      { id: "length", label: "长度与用途", question: "用于标题、海报、短视频旁白还是正文？需要多长？", output: "交付规格" }
    ]
  },
  {
    key: "short_drama",
    label: "短剧 / 视频分镜",
    description: "把故事或观点拆成可进入视频 Prompt Pack 的生产包。",
    outputLabel: "视频生产包",
    defaultRoles: ["director", "novelist", "photographer"],
    sop: [
      { id: "premise", label: "故事前提", question: "短剧的主设定或一句话故事是什么？", output: "故事前提", required: true },
      { id: "characters", label: "人物关系", question: "主要人物、动机、关系和冲突是什么？", output: "人物关系" },
      { id: "episodes", label: "集数/时长", question: "希望几集、每集多长、节奏快慢如何？", output: "格式规格" },
      { id: "shots", label: "镜头语言", question: "希望怎样的景别、运镜、表演和首尾帧？", output: "镜头策略" },
      { id: "continuity", label: "连续性", question: "哪些角色、道具、场景和信息必须保持一致？", output: "连续性约束" }
    ]
  }
];

const defaultTask = artistTasks[0]!;

export function ArtistWorkbenchView(props: WorkbenchViewProps) {
  const existingPackage = readPackageFromProject(props.project);
  const initialTaskKey = existingPackage?.taskKey ?? defaultTask.key;
  const initialTask = artistTasks.find((task) => task.key === initialTaskKey) ?? defaultTask;
  const initialRoles = existingPackage?.artistRoles ?? initialTask.defaultRoles;
  const initialAnswers = existingPackage?.sopAnswers ?? {};
  const initialQuestionAnswers = readQuestionAnswersFromProject(props.project);
  const initialNodeVersions = readNodeVersionsFromProject(props.project, existingPackage ?? buildPackageFromSop(initialTask, initialRoles, initialAnswers));
  const [activeTaskKey, setActiveTaskKey] = useState<ArtistTaskKey>(initialTaskKey);
  const activeTask = artistTasks.find((task) => task.key === activeTaskKey) ?? defaultTask;
  const [selectedRoles, setSelectedRoles] = useState<ArtistRoleKey[]>(initialRoles);
  const [sopAnswers, setSopAnswers] = useState<Record<string, string>>(initialAnswers);
  const [questionAnswers, setQuestionAnswers] = useState<Record<string, QuestionAnswer>>(initialQuestionAnswers);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [input, setInput] = useState(props.rawInput || "");
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    { role: "artist", text: buildStepPrompt(activeTask, activeTask.sop[0]) }
  ]);
  const [artistPackage, setArtistPackage] = useState<ArtistPackage>(
    () => existingPackage ?? buildPackageFromSop(initialTask, initialRoles, initialAnswers)
  );
  const [nodeVersions, setNodeVersions] = useState<ArtistNodeVersionMap>(initialNodeVersions);
  const [nodeInstruction, setNodeInstruction] = useState("");
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [promptEditedManually, setPromptEditedManually] = useState(false);
  const [creativeAssets, setCreativeAssets] = useState<ContentItemDto[]>([]);
  const [creativeAssetQuery, setCreativeAssetQuery] = useState("");
  const [creativeAssetTaskFilter, setCreativeAssetTaskFilter] = useState<ArtistTaskKey | "all">("all");
  const [creativeAssetStatusFilter, setCreativeAssetStatusFilter] = useState<CreativeAssetStatusFilter>("all");
  const [creativeAssetRouteKey, setCreativeAssetRouteKey] = useState("image");
  const [generationRouteKey, setGenerationRouteKey] = useState("image");
  const [providerLabRecords, setProviderLabRecords] = useState<ProviderLabRecord[]>([]);
  const [reviewAssetId, setReviewAssetId] = useState(props.assetGallery[0]?.id ?? "");
  const [evaluationReports, setEvaluationReports] = useState<EvaluationReportDto[]>([]);
  const [improvementPlans, setImprovementPlans] = useState<ImprovementPlanDto[]>([]);
  const [reviewStatus, setReviewStatus] = useState("选择一个已生成资产，开始 AI 审稿。");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("先选择任务类型和 AI 角色，再按 SOP 输入需求。");

  useEffect(() => {
    void loadCreativeAssets();
    setProviderLabRecords(readProviderLabRecords());
  }, []);

  useEffect(() => {
    if (!reviewAssetId && props.assetGallery[0]?.id) setReviewAssetId(props.assetGallery[0].id);
  }, [props.assetGallery, reviewAssetId]);

  const totalQuestions = 2 + activeTask.sop.length;
  const activeStepIndex = Math.max(0, Math.min(questionIndex - 2, activeTask.sop.length - 1));
  const activeStep = questionIndex >= 2 ? activeTask.sop[activeStepIndex] ?? activeTask.sop[0] : undefined;
  const wizardComplete = questionIndex >= totalQuestions;
  const completedCount = activeTask.sop.filter((step) => Boolean(sopAnswers[step.id]?.trim())).length;
  const sopComplete = completedCount >= activeTask.sop.filter((step) => step.required !== false).length;
  const canSubmit = artistPackage.prompt.trim().length > 0;
  const imageRoutes = useMemo(
    () => Object.values(props.aiConfig?.runtime.routes ?? {}).filter((route) => route.modality === "image"),
    [props.aiConfig]
  );
  const selectedCreativeAssetRoute = imageRoutes.find((route) => route.routeKey === creativeAssetRouteKey) ?? props.imageRoute;
  const selectedGenerationRoute = imageRoutes.find((route) => route.routeKey === generationRouteKey) ?? props.imageRoute;
  const providerRecommendation = useMemo(
    () => recommendProviderRoute(imageRoutes, providerLabRecords, props.generationJobs, activeTask.key),
    [activeTask.key, imageRoutes, props.generationJobs, providerLabRecords]
  );
  const recentFailedJobs = useMemo(
    () => props.generationJobs
      .filter((job) => job.status === "failed")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 3),
    [props.generationJobs]
  );
  const selectedReviewAsset = props.assetGallery.find((asset) => asset.id === reviewAssetId) ?? props.assetGallery[0] ?? null;
  const latestEvaluation = evaluationReports[0] ?? null;
  const latestImprovementPlan = improvementPlans[0] ?? null;
  const filteredCreativeAssets = useMemo(
    () => creativeAssets.filter((item) => {
      const snapshot = creativeAssetSnapshot(item);
      const metadata = item.metadata ?? {};
      const taskKey = String(metadata.taskKey ?? snapshot?.artistPackage.taskKey ?? "");
      if (creativeAssetTaskFilter !== "all" && taskKey !== creativeAssetTaskFilter) return false;
      const assetStatus = String(metadata.creativeAssetStatus ?? "ready");
      if (creativeAssetStatusFilter !== "all" && assetStatus !== creativeAssetStatusFilter) return false;
      const keyword = creativeAssetQuery.trim().toLowerCase();
      if (!keyword) return true;
      return [
        item.nameZh,
        item.promptZh,
        item.tags.join(" "),
        taskKey,
        assetStatus,
        String(metadata.providerStrategy ?? snapshot?.artistPackage.providerStrategy ?? ""),
        String(metadata.failureReason ?? "")
      ].join(" ").toLowerCase().includes(keyword);
    }),
    [creativeAssetQuery, creativeAssetStatusFilter, creativeAssetTaskFilter, creativeAssets]
  );

  async function loadCreativeAssets() {
    try {
      const packResponse = await getJson<{ items: ContentPackDto[] }>("/api/libraries/content/packs?includeDisabled=true");
      const pack = packResponse.items.find((item) => item.packKey === "ai_artist_creative_assets");
      if (!pack) {
        setCreativeAssets([]);
        return;
      }
      const itemResponse = await getJson<{ items: ContentItemDto[] }>(
        `/api/libraries/content/items?includeDisabled=true&packId=${encodeURIComponent(pack.id)}&limit=500`
      );
      setCreativeAssets(itemResponse.items);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "创意资产读取失败");
    }
  }

  function commitTextNode(field: ArtistPackageTextField, label: string, value: string, source: ArtistNodeVersion["source"] = "manual") {
    const previous = artistPackage[field];
    const nextPackage: ArtistPackage = { ...artistPackage, [field]: value };
    const shouldRebuildPrompt = field !== "prompt" && !promptEditedManually;
    if (shouldRebuildPrompt) {
      nextPackage.prompt = buildPromptFromPackage(nextPackage);
    }
    setArtistPackage(nextPackage);
    setNodeVersions((current) => appendNodeVersion(current, {
      nodeId: field,
      nodeType: field,
      label,
      content: value,
      previousContent: previous,
      source,
      summary: `${label}已更新`
    }));
    if (field === "prompt") {
      setPromptEditedManually(true);
    } else if (shouldRebuildPrompt && nextPackage.prompt !== artistPackage.prompt) {
      setNodeVersions((current) => appendNodeVersion(current, {
        nodeId: "prompt",
        nodeType: "prompt",
        label: "Prompt",
        content: nextPackage.prompt,
        previousContent: artistPackage.prompt,
        source: "prompt_rebuild",
        summary: `根据${label}自动同步 Prompt`
      }));
    }
    setFocusedNodeId(field);
    setStatus(`节点「${label}」已确认，新版本可用于派生 Prompt。`);
  }

  function commitStoryboardNode(index: number, label: string, value: string, source: ArtistNodeVersion["source"] = "manual") {
    const previous = artistPackage.storyboard[index] ?? "";
    const storyboard = [...artistPackage.storyboard];
    storyboard[index] = value;
    const nextPackage: ArtistPackage = { ...artistPackage, storyboard };
    const shouldRebuildPrompt = !promptEditedManually;
    if (shouldRebuildPrompt) {
      nextPackage.prompt = buildPromptFromPackage(nextPackage);
    }
    const nodeId = `storyboard.${index}` as const;
    setArtistPackage(nextPackage);
    setNodeVersions((current) => appendNodeVersion(current, {
      nodeId,
      nodeType: "storyboard",
      label,
      content: value,
      previousContent: previous,
      source,
      summary: `${label}已更新`
    }));
    if (shouldRebuildPrompt && nextPackage.prompt !== artistPackage.prompt) {
      setNodeVersions((current) => appendNodeVersion(current, {
        nodeId: "prompt",
        nodeType: "prompt",
        label: "Prompt",
        content: nextPackage.prompt,
        previousContent: artistPackage.prompt,
        source: "prompt_rebuild",
        summary: `根据${label}自动同步 Prompt`
      }));
    }
    setFocusedNodeId(nodeId);
    setStatus(`节点「${label}」已确认，新版本可用于派生 Prompt。`);
  }

  function restorePreviousNodeVersion(node: ArtistEditableNode) {
    const history = nodeVersions[node.nodeId] ?? [];
    const previous = history.at(-2);
    if (!previous) {
      setStatus(`节点「${node.label}」暂无上一版可恢复。`);
      return;
    }
    if (node.kind === "field") {
      commitTextNode(node.type, node.label, stringifyNodeContent(previous.content), "restore");
    } else {
      commitStoryboardNode(node.index, node.label, stringifyNodeContent(previous.content), "restore");
    }
  }

  function rebuildPromptFromCurrentNodes() {
    const nextPrompt = buildPromptFromPackage(artistPackage);
    setArtistPackage({ ...artistPackage, prompt: nextPrompt });
    setPromptEditedManually(false);
    setNodeVersions((current) => appendNodeVersion(current, {
      nodeId: "prompt",
      nodeType: "prompt",
      label: "Prompt",
      content: nextPrompt,
      previousContent: artistPackage.prompt,
      source: "prompt_rebuild",
      summary: "根据当前节点手动重建 Prompt"
    }));
    setFocusedNodeId("prompt");
    setStatus("已根据当前节点重建 Prompt，并保留 Prompt 新版本。");
  }

  function applyNodeInstruction() {
    const instruction = nodeInstruction.trim();
    if (!instruction) return;
    const parsed = parseNodeInstruction(instruction);
    if (!parsed) {
      setMessages((current) => [...current, { role: "user", text: instruction }, { role: "artist", text: "我暂时没有识别到要修改的节点。可以尝试：修改风格为...、改受众为...、回到第 2 格改成..." }]);
      setStatus("未识别节点修改意图。");
      return;
    }
    const text = parsed.content.trim();
    if (!text) {
      setFocusedNodeId(parsed.node.kind === "storyboard" ? `storyboard.${parsed.node.index}` : parsed.node.type);
      setStatus(`已定位到节点「${parsed.node.label}」，请在结构化创作包中编辑后确认。`);
      return;
    }
    if (parsed.node.kind === "field") {
      commitTextNode(parsed.node.type, parsed.node.label, text);
    } else {
      commitStoryboardNode(parsed.node.index, parsed.node.label, text);
    }
    setMessages((current) => [
      ...current,
      { role: "user", text: instruction },
      { role: "artist", text: `已按指令更新「${parsed.node.label}」，旧版本已保留。` }
    ]);
    setNodeInstruction("");
  }

  function applyProviderRecommendation() {
    if (!providerRecommendation) {
      setStatus("暂无可用 provider 建议，请先在 Provider Lab 跑一组样本。");
      return;
    }
    setGenerationRouteKey(providerRecommendation.routeKey);
    const strategy = [
      `推荐 route：${providerRecommendation.routeKey}`,
      `Provider：${providerRecommendation.providerKey}/${providerRecommendation.modelKey}`,
      `理由：${providerRecommendation.reason}`
    ].join("\n");
    commitTextNode("providerStrategy", "Provider 策略", strategy);
  }

  function switchProviderFromFailure(job: GenerationJobDto) {
    const failedRoute = typeof job.requestPayload.route === "string" ? job.requestPayload.route : "";
    const fallback = imageRoutes.find((route) =>
      route.routeKey !== failedRoute &&
      (route.providerKey !== job.providerKey || route.modelKey !== job.modelKey)
    ) ?? providerRecommendation;
    if (!fallback) {
      setStatus("暂无可切换 provider，请先检查 AI Center 或进入 Provider Lab。");
      return;
    }
    setGenerationRouteKey(fallback.routeKey);
    commitTextNode("providerStrategy", "Provider 策略", buildFailureProviderStrategy(job, fallback));
  }

  function focusNodeForFailure(job: GenerationJobDto) {
    const target = failureLooksLikePolicy(job) ? "boundary" : "prompt";
    setFocusedNodeId(target);
    setNodeInstruction(failureLooksLikePolicy(job)
      ? `修改边界：${humanizeJobFailure(job)}`
      : `修改 Prompt：${humanizeJobFailure(job)}`
    );
    setStatus(`已定位到「${target === "boundary" ? "表达边界" : "Prompt"}」节点，可编辑后确认并派生新 Prompt。`);
  }

  async function retryFailedJob(job: GenerationJobDto) {
    setBusy(true);
    try {
      await props.actions.retryQueuedJob(job.id);
      await props.actions.refreshProjectHistory();
      setStatus(`已重试失败任务：${job.id}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "失败任务重试失败");
    } finally {
      setBusy(false);
    }
  }

  async function loadAssetReview(asset: AssetDto | null = selectedReviewAsset) {
    if (!asset) {
      setReviewStatus("暂无可审稿资产。");
      return;
    }
    setReviewStatus("正在读取审稿记录...");
    try {
      const [evaluationResponse, planResponse] = await Promise.all([
        getJson<{ items: EvaluationReportDto[] }>(`/api/assets/${asset.id}/evaluations`),
        getJson<{ items: ImprovementPlanDto[] }>(`/api/assets/${asset.id}/improvement-plans`)
      ]);
      setEvaluationReports(evaluationResponse.items);
      setImprovementPlans(planResponse.items);
      setReviewStatus(evaluationResponse.items.length ? "已读取最近审稿记录。" : "暂无审稿记录，可开始 AI 审稿。");
    } catch (error) {
      setReviewStatus(error instanceof Error ? error.message : "审稿记录读取失败");
    }
  }

  async function evaluateSelectedAsset() {
    if (!selectedReviewAsset) {
      setReviewStatus("暂无可审稿资产。");
      return;
    }
    setBusy(true);
    setReviewStatus("AI 正在审稿...");
    try {
      const response = await postJson<{ evaluationReport: EvaluationReportDto }>(
        `/api/assets/${selectedReviewAsset.id}/evaluate`,
        {
          metadata: {
            source: "ai_artist_workbench",
            artistPackage,
            questionAnswers: Object.values(questionAnswers)
          }
        }
      );
      setEvaluationReports((current) => [response.evaluationReport, ...current]);
      writeEvaluationBackToArtist(response.evaluationReport);
      setReviewStatus("AI 审稿已回写 Chatbox。");
    } catch (error) {
      setReviewStatus(error instanceof Error ? error.message : "AI 审稿失败");
    } finally {
      setBusy(false);
    }
  }

  async function createRevisionPlanFromEvaluation(report: EvaluationReportDto | null = latestEvaluation) {
    if (!report) {
      setReviewStatus("请先生成或选择审稿报告。");
      return;
    }
    setBusy(true);
    setReviewStatus("正在生成改稿方案...");
    try {
      const response = await postJson<{ improvementPlan: ImprovementPlanDto }>(
        `/api/evaluation-reports/${report.id}/improvement-plan`,
        {
          metadata: {
            source: "ai_artist_workbench",
            artistPackage,
            questionAnswers: Object.values(questionAnswers)
          }
        }
      );
      setImprovementPlans((current) => [response.improvementPlan, ...current]);
      writeRevisionPlanBackToArtist(response.improvementPlan);
      setReviewStatus("改稿方案已生成，并写入 revision_plan 节点。");
    } catch (error) {
      setReviewStatus(error instanceof Error ? error.message : "改稿方案生成失败");
    } finally {
      setBusy(false);
    }
  }

  async function applyRevisionPlan(plan: ImprovementPlanDto | null = latestImprovementPlan) {
    if (!plan) {
      setReviewStatus("暂无可确认的改稿方案。");
      return;
    }
    setBusy(true);
    setReviewStatus("正在确认并应用改稿方案...");
    try {
      const response = await postJson<{
        improvementPlan: ImprovementPlanDto;
        promptArtifact: PromptArtifactDto | null;
        project: ProjectDto;
      }>(`/api/improvement-plans/${plan.id}/apply`, {
        applyPromptDelta: true,
        applyMatrixDelta: true,
        metadata: {
          source: "ai_artist_workbench",
          confirmation: "user_confirmed_revision_plan"
        }
      });
      setImprovementPlans((current) => [response.improvementPlan, ...current.filter((item) => item.id !== response.improvementPlan.id)]);
      props.actions.syncProject(response.project);
      if (response.promptArtifact) {
        props.setPromptArtifact(response.promptArtifact);
        commitTextNode("prompt", "Prompt", buildPromptFromImprovementPlan(artistPackage.prompt, response.improvementPlan), "revision_plan");
      }
      setMessages((current) => [...current, { role: "user", text: `采用改稿方案：${response.improvementPlan.title}` }, { role: "artist", text: summarizeRevisionPlanApplied(response.improvementPlan, response.promptArtifact) }]);
      await props.actions.refreshProjectHistory();
      setReviewStatus(response.promptArtifact ? `已应用方案并生成 Prompt v${response.promptArtifact.version}` : "已应用改稿方案。");
    } catch (error) {
      setReviewStatus(error instanceof Error ? error.message : "改稿方案应用失败");
    } finally {
      setBusy(false);
    }
  }

  async function regenerateRevisionPlan(plan: ImprovementPlanDto | null = latestImprovementPlan) {
    if (!plan) {
      setReviewStatus("暂无可重新入队的改稿方案。");
      return;
    }
    setBusy(true);
    setReviewStatus("正在用改稿方案重新入队...");
    try {
      const route = selectedGenerationRoute;
      const response = await postJson<{
        improvementPlan: ImprovementPlanDto;
        promptArtifact: PromptArtifactDto;
        generationJob: GenerationJobDto;
      }>(`/api/improvement-plans/${plan.id}/regenerate`, {
        route: route?.routeKey,
        mode: "standard",
        metadata: {
          source: "ai_artist_workbench",
          route: route?.routeKey
        }
      });
      setImprovementPlans((current) => [response.improvementPlan, ...current.filter((item) => item.id !== response.improvementPlan.id)]);
      props.setPromptArtifact(response.promptArtifact);
      commitTextNode("prompt", "Prompt", buildPromptFromImprovementPlan(artistPackage.prompt, response.improvementPlan), "revision_plan");
      setMessages((current) => [
        ...current,
        { role: "user", text: `采用并重新入队改稿方案：${response.improvementPlan.title}` },
        { role: "artist", text: `已采用「${response.improvementPlan.title}」，并用改稿 Prompt 重新入队：${response.generationJob.id}` }
      ]);
      await props.actions.refreshProjectHistory();
      setReviewStatus(`改稿任务已重新入队：${response.generationJob.status}`);
    } catch (error) {
      setReviewStatus(error instanceof Error ? error.message : "改稿重新入队失败");
    } finally {
      setBusy(false);
    }
  }

  function writeEvaluationBackToArtist(report: EvaluationReportDto) {
    const summary = summarizeEvaluationReport(report);
    setMessages((current) => [...current, { role: "artist", text: summary }]);
    setNodeVersions((current) => appendNodeVersion(current, {
      nodeId: "evaluation",
      nodeType: "evaluation",
      label: "AI 审稿",
      content: summary,
      source: "evaluation",
      summary: `审稿评分 ${Math.round(report.scoreOverall)}`
    }));
  }

  function writeRevisionPlanBackToArtist(plan: ImprovementPlanDto) {
    const summary = summarizeImprovementPlan(plan);
    setMessages((current) => [...current, { role: "artist", text: summary }]);
    setNodeVersions((current) => appendNodeVersion(current, {
      nodeId: "revision_plan",
      nodeType: "revision_plan",
      label: "改稿方案",
      content: summary,
      source: "revision_plan",
      summary: plan.title
    }));
  }

  function selectTask(task: ArtistTask, answer: QuestionAnswer) {
    const nextPackage = buildPackageFromSop(task, task.defaultRoles, {});
    setActiveTaskKey(task.key);
    setSelectedRoles(task.defaultRoles);
    setSopAnswers({});
    setQuestionAnswers({ [answer.questionKey]: answer });
    setQuestionIndex(1);
    setInput("");
    setArtistPackage(nextPackage);
    setNodeVersions(buildInitialNodeVersions(nextPackage));
    setPromptEditedManually(false);
    setMessages([{ role: "artist", text: buildStepPrompt(task, task.sop[0]) }]);
    setStatus(`已选择「${task.label}」，下一题选择 AI 角色组合。`);
  }

  function selectRolePreset(roles: ArtistRoleKey[], label: string, answer: QuestionAnswer) {
    const nextPackage = { ...artistPackage, artistRoles: roles };
    setSelectedRoles(roles);
    setQuestionAnswers((current) => ({ ...current, [answer.questionKey]: answer }));
    setArtistPackage(nextPackage);
    setNodeVersions((current) => appendNodeVersion(current, {
      nodeId: "artistRoles",
      nodeType: "artist_role",
      label: "AI 角色",
      content: roles.map(roleLabel),
      previousContent: artistPackage.artistRoles.map(roleLabel),
      source: "sop",
      summary: `选择角色组合：${label}`
    }));
    setQuestionIndex(2);
    setInput("");
    setMessages((current) => [...current, { role: "user", text: `选择角色组合：${label}` }, { role: "artist", text: buildStepPrompt(activeTask, activeTask.sop[0]) }]);
    setStatus("角色组合已确认，进入 SOP 第 1 题。");
  }

  function submitSopAnswer(text: string, answer: QuestionAnswer) {
    if (!text.trim() || !activeStep) return;
    const nextAnswers = { ...sopAnswers, [activeStep.id]: text };
    const nextQuestionIndex = Math.min(questionIndex + 1, totalQuestions);
    const nextIndex = Math.max(0, Math.min(nextQuestionIndex - 2, activeTask.sop.length - 1));
    const nextStep = activeTask.sop[nextIndex];
    setSopAnswers(nextAnswers);
    setQuestionAnswers((current) => ({ ...current, [answer.questionKey]: answer }));
    const nextPackage = buildPackageFromSop(activeTask, selectedRoles, nextAnswers);
    setArtistPackage(nextPackage);
    setNodeVersions((current) => mergeNodeVersionMaps(current, buildInitialNodeVersions(nextPackage)));
    setPromptEditedManually(false);
    setMessages((current) => [
      ...current,
      { role: "user", text },
      {
        role: "artist",
        text:
          nextQuestionIndex >= totalQuestions
            ? "SOP 已完成。现在可以生成创作包，我会把这些答案整理成 Prompt、分镜和 Provider 策略。"
            : buildStepPrompt(activeTask, nextStep)
      }
    ]);
    setQuestionIndex(nextQuestionIndex);
    setInput("");
    setStatus(nextQuestionIndex >= totalQuestions ? "SOP 已完成，可生成创作包。" : `已记录「${activeStep.label}」，进入下一题。`);
  }

  function goPreviousQuestion() {
    const nextIndex = Math.max(0, questionIndex - 1);
    setQuestionIndex(nextIndex);
    if (nextIndex >= 2) {
      const step = activeTask.sop[nextIndex - 2];
      setInput(step ? sopAnswers[step.id] ?? "" : "");
      setStatus(step ? `已回到上一题：${step.label}` : "已回到上一题。");
    } else {
      setInput("");
      setStatus(nextIndex === 0 ? "已回到基础任务选择。" : "已回到角色组合选择。");
    }
  }

  function handleQuestionAnswer(answer: QuestionAnswer) {
    if (questionIndex === 0) {
      const taskKey = String(answer.resolvedValue);
      const task = artistTasks.find((item) => item.key === taskKey) ?? activeTask;
      selectTask(task, answer);
      return;
    }

    if (questionIndex === 1) {
      const presetKey = answer.selectedOptionKeys[0] ?? String(answer.resolvedValue);
      const preset = rolePresets.find((item) => item.presetKey === presetKey) ?? rolePresets[0];
      if (!preset) return;
      selectRolePreset(preset.roles, preset.label, answer);
      return;
    }

    if (activeStep) {
      submitSopAnswer(answerText(answer), answer);
    }
  }

  async function generatePackage() {
    const draftPackage = buildPackageFromSop(activeTask, selectedRoles, sopAnswers);
    setBusy(true);
    setStatus("正在根据 SOP 生成创作包...");

    try {
      const response = await postJson<{ text: string }>("/api/ai-center/assistant", {
        route: "assistant",
        temperature: 0.35,
        system: buildArtistSystemPrompt(activeTask, selectedRoles),
        input: buildSopContext(activeTask, selectedRoles, sopAnswers)
      }, { timeoutMs: 60000 });
      const nextPackage = normalizeArtistPackage(parsePackageJson(response.text), draftPackage);
      setArtistPackage(nextPackage);
      setNodeVersions((current) => mergeNodeVersionMaps(current, buildInitialNodeVersions(nextPackage)));
      setPromptEditedManually(false);
      setMessages((current) => [...current, { role: "artist", text: summarizeArtistPackage(nextPackage) }]);
      setStatus("创作包已生成，可保存、入库或提交生成。");
    } catch (error) {
      setArtistPackage(draftPackage);
      setNodeVersions((current) => mergeNodeVersionMaps(current, buildInitialNodeVersions(draftPackage)));
      setPromptEditedManually(false);
      setMessages((current) => [...current, { role: "artist", text: "AI 协商接口暂不可用，已按 SOP 答案生成本地创作包。" }]);
      setStatus(error instanceof Error ? `${error.message}；已使用本地创作包` : "已使用本地创作包");
    } finally {
      setBusy(false);
    }
  }

  async function saveToProjectMetadata() {
    setBusy(true);
    setStatus("正在保存到项目 metadata...");
    try {
      const project = await ensureProject(props, artistPackage, messages, questionAnswers, nodeVersions);
      const updated = await persistArtistPackage(project.id, props, artistPackage, messages, questionAnswers, nodeVersions);
      props.actions.syncProject(updated);
      setStatus("SOP 和创作包已写入项目 metadata。");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "保存项目 metadata 失败");
    } finally {
      setBusy(false);
    }
  }

  async function saveCreativeAsset() {
    setBusy(true);
    setStatus("正在保存为创意资产...");
    try {
      const project = await ensureProject(props, artistPackage, messages, questionAnswers, nodeVersions);
      const updated = await persistArtistPackage(project.id, props, artistPackage, messages, questionAnswers, nodeVersions);
      props.actions.syncProject(updated);
      const pack = await ensureCreativeAssetPack();
      const item = await postJson<{ contentItem: ContentItemDto }>("/api/libraries/content/items", {
        packId: pack.id,
        itemKey: `ai_artist_${Date.now()}`,
        type: "style",
        nameZh: `${activeTask.label}：${artistPackage.goal}`.slice(0, 80),
        promptZh: artistPackage.prompt || buildPromptFromPackage(artistPackage),
        tags: ["ai_artist", activeTask.key, ...artistPackage.artistRoles],
        dimensions: {
          artistPackage,
          questionAnswers: Object.values(questionAnswers),
          questionAnswerMaps: mergeQuestionAnswerMaps(questionAnswers),
          nodeVersions,
          messages,
          projectId: updated.id,
          source: "ai_artist_workbench"
        },
        applicableContentTypes: [updated.type],
        riskLevel: "safe",
        sourceRef: updated.id,
        metadata: {
          creativeAssetStatus: "ready",
          taskKey: activeTask.key,
          providerStrategy: artistPackage.providerStrategy,
          savedAt: new Date().toISOString()
        }
      });
      if (props.promptArtifact?.id) {
        await postJson(`/api/projects/${updated.id}/content-usages`, {
          contentItemId: item.contentItem.id,
          targetType: "prompt_artifact",
          targetId: props.promptArtifact.id,
          usageContext: "AI 艺术家 SOP 创作包保存为创意资产。",
          metadata: { source: "ai_artist_workbench", taskKey: activeTask.key }
        });
      }
      setCreativeAssets((current) => [item.contentItem, ...current.filter((entry) => entry.id !== item.contentItem.id)]);
      setStatus(`已保存为创意资产：${item.contentItem.nameZh}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "创意资产保存失败");
    } finally {
      setBusy(false);
    }
  }

  async function createPromptArtifact() {
    setBusy(true);
    setStatus("正在创建 AI 艺术家 Prompt Artifact...");
    try {
      const project = await ensureProject(props, artistPackage, messages, questionAnswers, nodeVersions);
      const updated = await persistArtistPackage(project.id, props, artistPackage, messages, questionAnswers, nodeVersions);
      props.actions.syncProject(updated);
      const response = await createArtistPrompt(updated, props, artistPackage, selectedGenerationRoute);
      await recordArtistPromptGraph(updated.id, response.promptArtifact.id, artistPackage, questionAnswers, nodeVersions);
      props.setPromptArtifact(response.promptArtifact);
      await props.actions.refreshProjectHistory();
      setStatus(`Prompt Artifact 已创建：v${response.promptArtifact.version}`);
      return { project: updated, promptArtifact: response.promptArtifact };
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Prompt Artifact 创建失败");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function submitGeneration() {
    if (!canSubmit) return;
    setBusy(true);
    setStatus("正在提交到现有生图队列...");
    try {
      const route = selectedGenerationRoute;
      if (!route) {
        setStatus("没有可用的图片 route，请先检查 AI Center。");
        return;
      }
      const created = await createPromptArtifactForGeneration(props, artistPackage, messages, questionAnswers, nodeVersions, route);
      props.actions.syncProject(created.project);
      props.setPromptArtifact(created.promptArtifact);
      const response = await postJson<{ generationJob: GenerationJobDto; estimatedReadyAt?: string }>(
        `/api/projects/${created.project.id}/images/generate`,
        {
          promptArtifactId: created.promptArtifact.id,
          route: route.routeKey,
          mode: "standard",
          priority: 0,
          maxAttempts: 2
        }
      );
      await props.actions.refreshProjectHistory();
      setStatus(`生成任务已入队：${response.generationJob.status}，预计 ${formatDateTime(response.estimatedReadyAt ?? response.generationJob.estimatedReadyAt)}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "提交生成失败");
    } finally {
      setBusy(false);
    }
  }

  function loadCreativeAssetToWorkbench(item: ContentItemDto) {
    const snapshot = creativeAssetSnapshot(item);
    if (!snapshot) {
      setStatus("该创意资产缺少 artistPackage，无法恢复。");
      return;
    }
    const task = artistTasks.find((entry) => entry.key === snapshot.artistPackage.taskKey) ?? activeTask;
    const roles = snapshot.artistPackage.artistRoles.filter((role): role is ArtistRoleKey => artistRoles.some((entry) => entry.key === role));
    setActiveTaskKey(task.key);
    setSelectedRoles(roles.length ? roles : task.defaultRoles);
    setSopAnswers(snapshot.artistPackage.sopAnswers);
    setQuestionAnswers(Object.fromEntries(snapshot.questionAnswers.map((answer) => [answer.questionKey, answer])));
    setArtistPackage(snapshot.artistPackage);
    setNodeVersions(snapshot.nodeVersions);
    setPromptEditedManually(false);
    setMessages(snapshot.messages.length ? snapshot.messages : [{ role: "artist", text: "已从创意资产恢复创作包。" }]);
    setQuestionIndex(0);
    setInput("");
    setStatus(`已载入创意资产：${item.nameZh}`);
  }

  async function restoreCreativeAssetAsProject(item: ContentItemDto) {
    const snapshot = creativeAssetSnapshot(item);
    if (!snapshot) {
      setStatus("该创意资产缺少 artistPackage，无法恢复为项目。");
      return;
    }
    setBusy(true);
    try {
      loadCreativeAssetToWorkbench(item);
      const questionAnswerMap = Object.fromEntries(snapshot.questionAnswers.map((answer) => [answer.questionKey, answer]));
      const project = await postJson<ProjectDto>("/api/projects", {
        type: "image",
        title: snapshot.artistPackage.goal.slice(0, 48) || item.nameZh.slice(0, 48) || "AI 艺术家项目",
        description: snapshot.artistPackage.background || item.promptZh,
        metadata: buildArtistMetadata(snapshot.artistPackage, snapshot.messages, questionAnswerMap, snapshot.nodeVersions)
      });
      props.actions.syncProject(project);
      setStatus(`已恢复为新项目：${project.title}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "创意资产恢复项目失败");
    } finally {
      setBusy(false);
    }
  }

  async function submitCreativeAsset(item: ContentItemDto) {
    const snapshot = creativeAssetSnapshot(item);
    if (!snapshot) {
      setStatus("该创意资产缺少 artistPackage，无法提交生成。");
      return;
    }
    if (!selectedCreativeAssetRoute) {
      setStatus("没有可用的图片 route，请先检查 AI Center。");
      return;
    }
    setBusy(true);
    try {
      const questionAnswerMap = Object.fromEntries(snapshot.questionAnswers.map((answer) => [answer.questionKey, answer]));
      const project = props.project ?? await postJson<ProjectDto>("/api/projects", {
        type: "image",
        title: snapshot.artistPackage.goal.slice(0, 48) || item.nameZh.slice(0, 48) || "AI 艺术家项目",
        description: snapshot.artistPackage.background || item.promptZh,
        metadata: buildArtistMetadata(snapshot.artistPackage, snapshot.messages, questionAnswerMap, snapshot.nodeVersions)
      });
      props.actions.syncProject(project);
      const updated = await persistArtistPackage(project.id, props, snapshot.artistPackage, snapshot.messages, questionAnswerMap, snapshot.nodeVersions);
      props.actions.syncProject(updated);
      const promptResponse = await createArtistPrompt(updated, props, snapshot.artistPackage, selectedCreativeAssetRoute);
      await recordArtistPromptGraph(updated.id, promptResponse.promptArtifact.id, snapshot.artistPackage, questionAnswerMap, snapshot.nodeVersions);
      props.setPromptArtifact(promptResponse.promptArtifact);
      const generation = await postJson<{ generationJob: GenerationJobDto; estimatedReadyAt?: string }>(
        `/api/projects/${updated.id}/images/generate`,
        {
          promptArtifactId: promptResponse.promptArtifact.id,
          route: selectedCreativeAssetRoute.routeKey,
          mode: "standard",
          priority: 0,
          maxAttempts: 2
        }
      );
      await postJson(`/api/projects/${updated.id}/content-usages`, {
        contentItemId: item.id,
        targetType: "prompt_artifact",
        targetId: promptResponse.promptArtifact.id,
        usageContext: "从 AI 艺术家创意资产重新提交生成。",
        metadata: {
          source: "ai_artist_creative_asset_resubmit",
          generationJobId: generation.generationJob.id,
          route: selectedCreativeAssetRoute.routeKey,
          providerKey: selectedCreativeAssetRoute.providerKey,
          modelKey: selectedCreativeAssetRoute.modelKey
        }
      });
      await props.actions.refreshProjectHistory();
      setStatus(`创意资产已提交生成：${generation.generationJob.status}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "创意资产提交生成失败");
    } finally {
      setBusy(false);
    }
  }

  const rolePresets = buildRolePresets(activeTask);
  const activeQuestion = wizardComplete ? null : buildQuestionForIndex(activeTask, rolePresets, questionIndex, activeStep);
  const currentQuestionAnswer = activeQuestion ? questionAnswers[activeQuestion.questionKey] ?? null : null;
  const questionBank = buildArtistQuestionBank(activeTask, rolePresets);
  const editableNodes = buildEditableNodes(artistPackage);

  return (
    <div className="view-stack artist-workbench">
      <section className="panel artist-hero-panel">
        <PageHeader
          title="AI 艺术家"
          description="单窗口选择题向导：每次只处理一个决策点，选完进入下一题，可随时上一题回改。"
          actions={<Button onClick={() => props.setActiveView("providerLab")}>打开 Provider Lab</Button>}
        />
        <div className="artist-summary-grid">
          <SummaryTile label="当前任务" value={activeTask.label} detail={activeTask.outputLabel} />
          <SummaryTile label="向导进度" value={`${Math.min(questionIndex + 1, totalQuestions)}/${totalQuestions}`} detail={wizardComplete ? "等待确认" : activeQuestion?.title ?? "问题"} />
          <SummaryTile label="执行状态" value={artistPackage.prompt ? "Prompt 已生成" : "Prompt 待生成"} detail={props.promptArtifact ? `Artifact v${props.promptArtifact.version}` : "尚未入库"} />
        </div>
      </section>

      <div className="artist-wizard-layout">
        <QuestionSelection
          question={activeQuestion}
          questionNumber={Math.min(questionIndex + 1, totalQuestions)}
          totalQuestions={totalQuestions}
          disabled={busy}
          answer={currentQuestionAnswer}
          customText={input}
          customPlaceholder={activeStep?.question}
          onCustomTextChange={setInput}
          onAnswer={handleQuestionAnswer}
          onPrevious={goPreviousQuestion}
          onSkip={() => setQuestionIndex((current) => Math.min(current + 1, totalQuestions))}
          previousDisabled={questionIndex === 0}
          skipDisabled={questionIndex >= totalQuestions}
          completion={wizardComplete ? {
            status: sopComplete ? "completed" : "running",
            label: sopComplete ? "SOP 已完成" : "信息未完整",
            title: artistPackage.goal,
            description: artistPackage.prompt || "请先生成创作包，系统会根据选择题答案整理 Prompt。",
            actions: (
              <>
                <Button onClick={generatePackage} disabled={busy || completedCount === 0}>
                  生成创作包
                </Button>
                <Button onClick={saveToProjectMetadata} disabled={busy || completedCount === 0}>
                  保存到项目
                </Button>
                <Button onClick={saveCreativeAsset} disabled={busy || !artistPackage.prompt.trim()}>
                  保存为创意资产
                </Button>
                <Button onClick={createPromptArtifact} disabled={busy || !canSubmit}>
                  创建 Prompt Artifact
                </Button>
                <Button variant="primary" onClick={submitGeneration} disabled={busy || !canSubmit}>
                  提交生成
                </Button>
              </>
            )
          } : undefined}
        />

        <aside className="panel artist-progress-panel">
          <PageHeader title="已选摘要" description="这里只显示当前选择，不再铺满所有选项。" />
          <div className="artist-progress-list">
            <SummaryRow label="基本任务" value={activeTask.label} active={questionIndex === 0} done={questionIndex > 0} />
            <SummaryRow label="AI 角色" value={selectedRoles.map(roleLabel).join(" / ")} active={questionIndex === 1} done={questionIndex > 1} />
            {activeTask.sop.map((step, index) => (
              <SummaryRow
                key={step.id}
                label={step.label}
                value={sopAnswers[step.id] || step.output}
                active={questionIndex === index + 2}
                done={Boolean(sopAnswers[step.id])}
                onClick={() => {
                  setQuestionIndex(index + 2);
                  setInput(sopAnswers[step.id] ?? "");
                }}
              />
            ))}
          </div>
          <div className="artist-status-line">
            <StatusBadge status={canSubmit ? "active" : "archived"} label={canSubmit ? "可执行" : "等待 Prompt"} />
            <span>{status}</span>
          </div>
        </aside>
      </div>

      <section className="panel artist-package-panel">
        <PageHeader
          title="结构化创作包"
          description="选择题完成后生成；节点编辑会保留历史版本，并可派生新的 Prompt。"
          actions={<Button onClick={rebuildPromptFromCurrentNodes} disabled={busy}>同步 Prompt</Button>}
        />
        <div className="artist-node-command">
          <label>
            Chatbox 节点修改
            <textarea
              value={nodeInstruction}
              onChange={(event) => setNodeInstruction(event.target.value)}
              placeholder="例如：修改风格为电影感写实摄影；回到第 2 格改成雨夜街头转折；改 Provider 策略为优先 gpt-image-2"
              rows={2}
            />
          </label>
          <Button onClick={applyNodeInstruction} disabled={busy || !nodeInstruction.trim()}>应用指令</Button>
        </div>
        <div className="artist-package-grid">
          {editableNodes.filter(isPackageFieldNode).map((node) => (
            <NodeEditor
              key={node.nodeId}
              label={node.label}
              value={artistPackage[node.type]}
              version={latestNodeVersion(nodeVersions, node.nodeId)}
              focused={focusedNodeId === node.nodeId}
              onConfirm={(value) => commitTextNode(node.type, node.label, value)}
              onRestore={() => restorePreviousNodeVersion(node)}
            />
          ))}
        </div>
        <NodeEditor
          label="Prompt"
          value={artistPackage.prompt}
          version={latestNodeVersion(nodeVersions, "prompt")}
          focused={focusedNodeId === "prompt"}
          onConfirm={(value) => commitTextNode("prompt", "Prompt", value)}
          onRestore={() => restorePreviousNodeVersion({ nodeId: "prompt", label: "Prompt", type: "prompt", kind: "field" })}
          rows={6}
        />
        <NodeVersionList versions={recentNodeVersions(nodeVersions)} />
      </section>

      <section className="panel artist-storyboard-panel">
        <PageHeader title="分镜 / 段落" description="根据任务不同，可表示画面节奏、海报结构、四格漫画或文本段落。" />
        <div className="artist-storyboard-grid">
          {artistPackage.storyboard.map((item, index) => {
            const nodeId = `storyboard.${index}` as const;
            const node: ArtistEditableNode = { nodeId, label: `节点 ${index + 1}`, type: "storyboard", kind: "storyboard", index };
            return (
              <NodeEditor
                key={nodeId}
                label={node.label}
                value={item}
                version={latestNodeVersion(nodeVersions, nodeId)}
                focused={focusedNodeId === nodeId}
                onConfirm={(value) => commitStoryboardNode(index, node.label, value)}
                onRestore={() => restorePreviousNodeVersion(node)}
                rows={3}
              />
            );
          })}
        </div>
      </section>

      <section className="panel artist-operations-panel">
        <div className="artist-status-line">
          <StatusBadge status={canSubmit ? "active" : "archived"} label={canSubmit ? "可执行" : "等待 Prompt"} />
          <span>{status}</span>
        </div>
        <div className="artist-provider-route-row">
          <label>
            主提交 Route
            <select value={selectedGenerationRoute?.routeKey ?? generationRouteKey} onChange={(event) => setGenerationRouteKey(event.target.value)}>
              {imageRoutes.length ? imageRoutes.map((route) => (
                <option key={route.routeKey} value={route.routeKey}>
                  {route.routeKey} / {route.providerKey} / {route.modelKey}
                </option>
              )) : <option value="image">image route 未加载</option>}
            </select>
          </label>
          <Button onClick={applyProviderRecommendation} disabled={busy || !providerRecommendation}>应用推荐 Provider</Button>
        </div>
        <div className="artist-action-row">
          <Button onClick={saveToProjectMetadata} disabled={busy || completedCount === 0}>保存到项目</Button>
          <Button onClick={saveCreativeAsset} disabled={busy || !artistPackage.prompt.trim()}>保存为创意资产</Button>
          <Button onClick={createPromptArtifact} disabled={busy || !canSubmit}>创建 Prompt Artifact</Button>
          <Button variant="primary" onClick={submitGeneration} disabled={busy || !canSubmit}>提交生成</Button>
        </div>
      </section>

      <section className="panel artist-provider-intelligence-panel">
        <PageHeader
          title="Provider Intelligence"
          description="根据 Provider Lab 样本和当前项目失败记录，给出 route 建议与失败恢复动作。"
          actions={<Button onClick={() => props.setActiveView("providerLab")}>进入 Provider Lab</Button>}
        />
        <div className="artist-provider-intelligence-grid">
          <div className="artist-provider-recommendation">
            <span>推荐策略</span>
            <strong>{providerRecommendation?.routeKey ?? selectedGenerationRoute?.routeKey ?? "等待样本"}</strong>
            <p>{providerRecommendation?.reason ?? "先在 Provider Lab 对当前 prompt 跑一次多 route 对比，系统会沉淀模型能力档案。"}</p>
            <small>{selectedGenerationRoute ? `当前提交：${selectedGenerationRoute.providerKey} / ${selectedGenerationRoute.modelKey}` : "AI Center 暂无 image route"}</small>
          </div>
          <div className="artist-provider-failures">
            <strong>失败恢复</strong>
            {recentFailedJobs.length ? recentFailedJobs.map((job) => (
              <article key={job.id} className="artist-provider-failure-card">
                <div>
                  <span>{job.providerKey} / {job.modelKey}</span>
                  <StatusBadge status="failed" label={job.errorCode ?? "failed"} />
                </div>
                <p>{humanizeJobFailure(job)}</p>
                <div className="artist-action-row">
                  <Button onClick={saveCreativeAsset} disabled={busy || !artistPackage.prompt.trim()}>保存创意资产</Button>
                  <Button onClick={() => switchProviderFromFailure(job)} disabled={busy || imageRoutes.length < 2}>换 provider</Button>
                  <Button onClick={() => focusNodeForFailure(job)} disabled={busy}>修改节点</Button>
                  <Button onClick={() => void retryFailedJob(job)} disabled={busy}>重试</Button>
                  <Button onClick={() => props.setActiveView("providerLab")} disabled={busy}>Provider Lab</Button>
                </div>
              </article>
            )) : (
              <p>当前项目暂无失败任务；如生成失败，这里会给出保存、换 provider、修改节点、重试和进入 Provider Lab 的明确路径。</p>
            )}
          </div>
        </div>
      </section>

      <section className="panel artist-review-panel">
        <PageHeader
          title="评价回写与改稿"
          description="把已生成资产的 AI 审稿结果回写 Chatbox，并通过用户确认派生新 Prompt。"
          actions={<Button onClick={() => void loadAssetReview()} disabled={busy || !selectedReviewAsset}>刷新审稿</Button>}
        />
        <div className="artist-review-toolbar">
          <label>
            审稿资产
            <select
              value={selectedReviewAsset?.id ?? reviewAssetId}
              onChange={(event) => {
                setReviewAssetId(event.target.value);
                const asset = props.assetGallery.find((item) => item.id === event.target.value) ?? null;
                void loadAssetReview(asset);
              }}
            >
              {props.assetGallery.length ? props.assetGallery.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.title ?? asset.id.slice(0, 8)} / {asset.type}
                </option>
              )) : <option value="">暂无资产</option>}
            </select>
          </label>
          <div className="artist-status-line">
            <StatusBadge status={latestEvaluation ? "completed" : "archived"} label={latestEvaluation ? `评分 ${Math.round(latestEvaluation.scoreOverall)}` : "待审稿"} />
            <span>{reviewStatus}</span>
          </div>
        </div>

        {latestEvaluation ? (
          <div className="artist-review-grid">
            <article className="artist-review-card">
              <div className="artist-review-card-head">
                <strong>AI 审稿</strong>
                <span>{formatDateTime(latestEvaluation.createdAt)}</span>
              </div>
              <div className="artist-review-score-grid">
                {evaluationScoreEntries(latestEvaluation).map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{Math.round(value)}</strong>
                  </div>
                ))}
              </div>
              <EvaluationList title="优点" items={latestEvaluation.strengths} />
              <EvaluationList title="问题" items={latestEvaluation.issues} />
              <EvaluationList title="改稿建议" items={latestEvaluation.improvementSuggestions} />
            </article>
            <article className="artist-review-card">
              <div className="artist-review-card-head">
                <strong>{latestImprovementPlan?.title ?? "改稿方案"}</strong>
                <span>{latestImprovementPlan ? latestImprovementPlan.status : "未生成"}</span>
              </div>
              {latestImprovementPlan ? (
                <>
                  <p>{latestImprovementPlan.summary}</p>
                  <EvaluationList title="Prompt 增量" items={latestImprovementPlan.promptDelta.positiveAdditions} />
                  <EvaluationList title="Negative 增量" items={latestImprovementPlan.promptDelta.negativeAdditions} />
                  <small>{latestImprovementPlan.promptDelta.editSummary}</small>
                </>
              ) : (
                <p>生成改稿方案后，会写入 `revision_plan` 节点，并等待你确认是否应用。</p>
              )}
            </article>
          </div>
        ) : (
          <EmptyState title="暂无审稿报告" description="选择一个已生成资产后，可以让 AI 从定位、画面质量、角色一致性和交付可用性做快速评估。" />
        )}

        <div className="artist-action-row">
          <Button variant="primary" onClick={() => void evaluateSelectedAsset()} disabled={busy || !selectedReviewAsset}>
            开始 AI 审稿
          </Button>
          <Button onClick={() => void createRevisionPlanFromEvaluation()} disabled={busy || !latestEvaluation}>
            生成改稿方案
          </Button>
          <Button onClick={() => void applyRevisionPlan()} disabled={busy || !latestImprovementPlan}>
            确认应用方案
          </Button>
          <Button onClick={() => void regenerateRevisionPlan()} disabled={busy || !latestImprovementPlan}>
            应用并重新入队
          </Button>
        </div>
      </section>

      {!props.project ? (
        <EmptyState title="尚未绑定项目" description="保存或提交时会自动创建一个图片项目，并把 SOP 与创作包写入 metadata。" />
      ) : null}

      <section className="panel artist-creative-assets-panel">
        <PageHeader
          title="创意资产工作台"
          description="检索已保存的 AI 艺术家创作包，恢复为项目，或换 provider 重新执行。"
          actions={<Button onClick={loadCreativeAssets} disabled={busy}>刷新创意资产</Button>}
        />
        <div className="artist-creative-asset-filters">
          <label>
            搜索
            <input
              value={creativeAssetQuery}
              onChange={(event) => setCreativeAssetQuery(event.target.value)}
              placeholder="搜索目标、prompt、provider、失败原因..."
            />
          </label>
          <label>
            任务类型
            <select value={creativeAssetTaskFilter} onChange={(event) => setCreativeAssetTaskFilter(event.target.value as ArtistTaskKey | "all")}>
              <option value="all">全部任务</option>
              {artistTasks.map((task) => (
                <option key={task.key} value={task.key}>{task.label}</option>
              ))}
            </select>
          </label>
          <label>
            状态
            <select value={creativeAssetStatusFilter} onChange={(event) => setCreativeAssetStatusFilter(event.target.value as CreativeAssetStatusFilter)}>
              <option value="all">全部状态</option>
              <option value="ready">ready</option>
              <option value="pending_provider">pending provider</option>
              <option value="failed">failed</option>
            </select>
          </label>
          <label>
            执行 Route
            <select value={selectedCreativeAssetRoute?.routeKey ?? creativeAssetRouteKey} onChange={(event) => setCreativeAssetRouteKey(event.target.value)}>
              {imageRoutes.length ? imageRoutes.map((route) => (
                <option key={route.routeKey} value={route.routeKey}>
                  {route.routeKey} / {route.providerKey} / {route.modelKey}
                </option>
              )) : <option value="image">image route 未加载</option>}
            </select>
          </label>
        </div>

        <div className="artist-creative-asset-count">
          <span>{filteredCreativeAssets.length} / {creativeAssets.length} 条创意资产</span>
          <span>{selectedCreativeAssetRoute ? `${selectedCreativeAssetRoute.providerKey} / ${selectedCreativeAssetRoute.modelKey}` : "无可用 route"}</span>
        </div>

        {filteredCreativeAssets.length ? (
          <div className="artist-creative-asset-grid">
            {filteredCreativeAssets.map((item) => {
              const snapshot = creativeAssetSnapshot(item);
              const taskLabel = snapshot ? artistTasks.find((task) => task.key === snapshot.artistPackage.taskKey)?.label ?? snapshot.artistPackage.taskLabel : "未知任务";
              const assetStatus = String(item.metadata.creativeAssetStatus ?? "ready");
              return (
                <article className="artist-creative-asset-card" key={item.id}>
                  <div className="artist-creative-asset-head">
                    <span>{taskLabel}</span>
                    <StatusBadge status={assetStatus === "failed" ? "failed" : assetStatus === "pending_provider" ? "pending" : "active"} label={assetStatus} />
                  </div>
                  <strong>{item.nameZh}</strong>
                  <p>{snapshot?.artistPackage.goal || item.promptZh}</p>
                  <div className="artist-creative-asset-meta">
                    <span>{formatDateTime(item.updatedAt)}</span>
                    <span>{String(item.metadata.providerStrategy ?? snapshot?.artistPackage.providerStrategy ?? "provider 待定")}</span>
                    {item.metadata.failureReason ? <span>{String(item.metadata.failureReason)}</span> : null}
                  </div>
                  <div className="content-chip-row">
                    {item.tags.slice(0, 6).map((tag) => <small key={tag}>{tag}</small>)}
                  </div>
                  <div className="artist-action-row">
                    <Button onClick={() => loadCreativeAssetToWorkbench(item)} disabled={busy || !snapshot}>载入</Button>
                    <Button onClick={() => void restoreCreativeAssetAsProject(item)} disabled={busy || !snapshot}>恢复为项目</Button>
                    <Button variant="primary" onClick={() => void submitCreativeAsset(item)} disabled={busy || !snapshot || !selectedCreativeAssetRoute}>
                      提交生成
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState title="暂无匹配创意资产" description="保存创意资产后会出现在这里；也可以调整筛选条件。" />
        )}
      </section>

      <QuestionBankPanel
        title="当前题库"
        description="第一版题库管理视图：展示当前任务使用的题目、选项、版本和 mapsTo 映射。"
        questions={questionBank}
      />
    </div>
  );
}

function NodeEditor(props: {
  label: string;
  value: string;
  version: number;
  focused?: boolean;
  onConfirm: (value: string) => void;
  onRestore: () => void;
  rows?: number;
}) {
  const [draft, setDraft] = useState(props.value);
  useEffect(() => {
    setDraft(props.value);
  }, [props.value]);
  const dirty = draft !== props.value;
  return (
    <div className={`artist-node-editor ${props.focused ? "focused" : ""}`}>
      <div className="artist-node-editor-head">
        <span>{props.label}</span>
        <small>v{props.version}</small>
      </div>
      <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={props.rows ?? 3} />
      <div className="artist-node-editor-actions">
        <Button onClick={() => props.onConfirm(draft)} disabled={!dirty || !draft.trim()}>确认</Button>
        <Button onClick={() => setDraft(props.value)} disabled={!dirty}>取消</Button>
        <Button onClick={props.onRestore} disabled={props.version <= 1}>上一版</Button>
      </div>
    </div>
  );
}

function NodeVersionList(props: { versions: ArtistNodeVersion[] }) {
  if (!props.versions.length) return null;
  return (
    <div className="artist-node-version-list">
      <strong>最近节点版本</strong>
      {props.versions.map((version) => (
        <div key={`${version.nodeId}-${version.version}-${version.changedAt}`}>
          <span>{version.label} v{version.version}</span>
          <small>{formatDateTime(version.changedAt)} · {version.summary ?? version.source}</small>
        </div>
      ))}
    </div>
  );
}

function EvaluationList(props: { title: string; items: string[] }) {
  return (
    <div className="artist-review-list">
      <strong>{props.title}</strong>
      {props.items.length ? (
        <ul>
          {props.items.slice(0, 5).map((item, index) => <li key={`${props.title}-${index}-${item}`}>{item}</li>)}
        </ul>
      ) : (
        <p>暂无记录。</p>
      )}
    </div>
  );
}

function SummaryTile(props: { label: string; value: string | number; detail: string }) {
  return (
    <div className="artist-summary-tile">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
      <small>{props.detail}</small>
    </div>
  );
}

function SummaryRow(props: { label: string; value: string; active: boolean; done: boolean; onClick?: () => void }) {
  return (
    <button
      className={`artist-progress-row ${props.active ? "active" : ""} ${props.done ? "done" : ""}`}
      type="button"
      onClick={props.onClick}
      disabled={!props.onClick}
    >
      <span>{props.label}</span>
      <strong>{props.value || "未选择"}</strong>
    </button>
  );
}

function buildRolePresets(task: ArtistTask): RolePreset[] {
  return [
    {
      presetKey: "recommended",
      label: "使用推荐组合",
      roles: task.defaultRoles,
      description: "按当前任务自动匹配，适合快速开始。"
    },
    {
      presetKey: "visual",
      label: "视觉表现组合",
      roles: ["photographer", "painter", "director"],
      description: "适合生图、摄影感、镜头和画面质感。"
    },
    {
      presetKey: "narrative",
      label: "叙事分镜组合",
      roles: ["novelist", "director", "comic_storyboard"],
      description: "适合故事、四格漫画、短剧和镜头节奏。"
    },
    {
      presetKey: "communication",
      label: "传播设计组合",
      roles: ["creative_director", "designer", "poet"],
      description: "适合海报、观点表达、广告和社媒传播。"
    }
  ];
}

function buildQuestionForIndex(task: ArtistTask, rolePresets: RolePreset[], questionIndex: number, activeStep?: SopStep): QuestionDefinition {
  if (questionIndex === 0) return buildTaskQuestion();
  if (questionIndex === 1) return buildRoleQuestion(task, rolePresets);
  return buildSopQuestion(task, activeStep ?? task.sop[0]!);
}

function buildArtistQuestionBank(task: ArtistTask, rolePresets: RolePreset[]) {
  return [
    buildTaskQuestion(),
    buildRoleQuestion(task, rolePresets),
    ...task.sop.map((step) => buildSopQuestion(task, step))
  ];
}

function buildTaskQuestion(): QuestionDefinition {
  return {
    questionKey: "artist.task_type",
    domain: "artist_sop",
    type: "single",
    title: "选择基本任务",
    description: "先确定业务类型，系统会加载对应 SOP。",
    required: true,
    outputNodeType: "task_type",
    version: 1,
    options: artistTasks.map((task) => ({
      optionKey: task.key,
      label: task.label,
      value: task.key,
      description: `${task.description} 交付：${task.outputLabel}`,
      mapsTo: {
        taskKey: task.key,
        outputLabel: task.outputLabel
      }
    }))
  };
}

function buildRoleQuestion(task: ArtistTask, rolePresets: RolePreset[]): QuestionDefinition {
  return {
    questionKey: `artist.roles.${task.key}`,
    domain: "artist_sop",
    type: "single",
    title: "选择 AI 角色组合",
    description: "选择最适合这个任务的艺术家组合，选完自动进入 SOP。",
    required: true,
    outputNodeType: "artist_role",
    version: 1,
    options: rolePresets.map((preset) => ({
      optionKey: preset.presetKey,
      label: preset.label,
      value: preset.presetKey,
      description: `${preset.roles.map(roleLabel).join(" / ")}。${preset.description}`,
      mapsTo: {
        artistRoles: preset.roles,
        tags: preset.roles.map((role) => `role:${role}`)
      }
    }))
  };
}

function buildSopQuestion(task: ArtistTask, step: SopStep): QuestionDefinition {
  return {
    questionKey: `artist_sop.${task.key}.${step.id}`,
    domain: "artist_sop",
    type: "hybrid",
    title: step.label,
    description: step.question,
    required: step.required !== false,
    outputNodeType: `sop.${step.id}`,
    version: 1,
    options: buildSopOptions(task, step)
  };
}

function buildSopOptions(task: ArtistTask, step: SopStep): QuestionOption[] {
  const common = commonOptions(step);
  const byTask: Partial<Record<ArtistTaskKey, Record<string, QuestionOption[]>>> = {
    visual_image: {
      brief: [
        option("江南夏日风景", "宁静的夏天，乡村，树荫，河流，江南。", "低风险风景任务，适合验证当前生图接口。", {
          tags: ["scene:landscape", "mood:calm", "region:jiangnan"],
          promptFragments: ["宁静夏日", "乡村树荫", "河流", "江南氛围"]
        }),
        option("赛博朋克人物壁纸", "赛博朋克雨夜少女，适合手机壁纸。", "人物主体、场景和用途明确。", {
          tags: ["scene:cyberpunk", "format:wallpaper", "subject:character"],
          promptFragments: ["赛博朋克雨夜", "手机壁纸构图"]
        }),
        option("民国旗袍人物", "民国时期的旗袍美少妇，端庄气质，展示大家闺秀的仪态。", "成人审美与时代氛围。", {
          tags: ["period:republican", "wardrobe:qipao", "subject:adult_character"],
          promptFragments: ["民国时期", "旗袍", "端庄气质"]
        })
      ],
      style: [
        option("写实摄影", "写实摄影，35mm 镜头，自然光，构图干净。", undefined, {
          styleDirection: "realistic_photography",
          promptFragments: ["写实摄影", "35mm 镜头", "自然光"]
        }),
        option("电影感", "电影感构图，柔和色彩，景深明显，氛围叙事。", undefined, {
          styleDirection: "cinematic",
          promptFragments: ["电影感构图", "柔和色彩", "景深明显"]
        }),
        option("插画感", "细腻插画风格，温柔色彩，画面有呼吸感。", undefined, {
          styleDirection: "delicate_illustration",
          promptFragments: ["细腻插画", "温柔色彩"]
        })
      ]
    },
    argument_poster: {
      claim: [
        option("童年不该被以后绑架", "童年有童年的快乐，成年有成年的责任，不应总用“长大以后”绑架孩子。", undefined, {
          theme: "childhood_should_not_be_mortgaged",
          tags: ["theme:childhood", "theme:education"]
        }),
        option("成年人也需要被温柔对待", "如果成年人自己都不快乐，就不应该把不快乐复制给孩子。", undefined, {
          theme: "adult_tenderness",
          tags: ["theme:adult_emotion", "tone:tender"]
        }),
        option("教育不是提前消耗人生", "学习和成长不应以剥夺童年快乐为代价。", undefined, {
          theme: "education_not_life_consumption",
          tags: ["theme:education", "boundary:anti_overpressure"]
        })
      ],
      tone: [
        option("温柔克制", "温柔、克制、不控诉，强调理解和陪伴。", undefined, {
          tone: "gentle_restrained",
          promptFragments: ["温柔克制", "不控诉", "理解和陪伴"]
        }),
        option("公益海报感", "清晰、有传播力，观点明确但不过度煽情。", undefined, {
          tone: "public_service_poster",
          promptFragments: ["公益海报", "观点明确", "不过度煽情"]
        }),
        option("绘本感", "使用儿童视角和温柔隐喻，降低说教感。", undefined, {
          tone: "picture_book_metaphor",
          promptFragments: ["儿童视角", "温柔隐喻", "绘本感"]
        })
      ],
      layout: [
        option("2x2 四格", "2x2 四格叙事，适合展示对比和转折。", undefined, {
          layout: "2x2_comic",
          tags: ["layout:2x2", "format:comic"]
        }),
        option("单张海报", "单张竖版海报，主体清晰，适合社媒传播。", undefined, {
          layout: "single_vertical_poster",
          tags: ["layout:poster", "format:social"]
        }),
        option("手机壁纸", "手机壁纸比例，画面安静，文字尽量少。", undefined, {
          layout: "phone_wallpaper",
          tags: ["format:wallpaper", "layout:vertical"]
        })
      ]
    },
    comic_2x2: {
      beats: [
        option("铺垫-冲突-转折-收束", "第一格铺垫，第二格冲突，第三格转折，第四格收束。", undefined, {
          storyBeatPattern: "setup_conflict_twist_resolution"
        }),
        option("日常-打断-理解-陪伴", "第一格日常快乐，第二格被打断，第三格成人反思，第四格回到陪伴。", undefined, {
          storyBeatPattern: "daily_interrupt_reflect_companion"
        }),
        option("发现-误会-解释-释然", "第一格发现问题，第二格误会升级，第三格解释，第四格释然。", undefined, {
          storyBeatPattern: "discover_misunderstand_explain_relief"
        })
      ]
    },
    product_photo: {
      lighting: [
        option("柔光棚拍", "柔光棚拍，产品边缘清晰，材质真实。", undefined, {
          lighting: "softbox_studio",
          promptFragments: ["柔光棚拍", "产品边缘清晰", "材质真实"]
        }),
        option("生活方式摄影", "自然生活场景，轻道具，强调使用感。", undefined, {
          lighting: "lifestyle_natural",
          promptFragments: ["自然生活场景", "轻道具", "使用感"]
        }),
        option("电商主图", "干净背景，主体居中，卖点明确。", undefined, {
          lighting: "ecommerce_clean",
          promptFragments: ["干净背景", "主体居中", "卖点明确"]
        })
      ]
    },
    text_poem: {
      form: [
        option("短诗", "短诗，四到六行，意象克制。", undefined, {
          textForm: "short_poem"
        }),
        option("海报短句", "海报短句，一句话有记忆点。", undefined, {
          textForm: "poster_line"
        }),
        option("短视频旁白", "短视频旁白，适合 15-30 秒阅读。", undefined, {
          textForm: "short_video_voiceover"
        })
      ]
    },
    short_drama: {
      episodes: [
        option("3 集短剧", "3 集，每集 30-60 秒，节奏紧凑。", undefined, {
          format: "three_episode_micro_drama"
        }),
        option("单集短片", "单集 60-90 秒，完整起承转合。", undefined, {
          format: "single_short_film"
        }),
        option("5 集连续短剧", "5 集，每集留下轻悬念。", undefined, {
          format: "five_episode_serial"
        })
      ]
    }
  };
  return byTask[task.key]?.[step.id] ?? common;
}

function commonOptions(step: SopStep): QuestionOption[] {
  return [
    option("AI 根据上下文补全", `请 AI 根据已选任务和前文，补全「${step.label}」。`, step.output, {
      answerStrategy: "ai_context_fill",
      targetStep: step.id
    }),
    option("保持克制清晰", `${step.label}采用克制、清晰、不过度复杂的方案。`, undefined, {
      answerStrategy: "restrained_clear",
      promptFragments: ["克制", "清晰", "不过度复杂"]
    }),
    option("强调情绪表达", `${step.label}优先服务情绪表达和主题一致性。`, undefined, {
      answerStrategy: "emotion_first",
      promptFragments: ["情绪表达", "主题一致性"]
    })
  ];
}

function option(label: string, value: string, description?: string, mapsTo?: Record<string, unknown>): QuestionOption {
  return { optionKey: label, label, value, description, mapsTo };
}

function answerText(answer: QuestionAnswer) {
  if (answer.resolvedText) return answer.resolvedText;
  if (typeof answer.resolvedValue === "string") return answer.resolvedValue;
  if (Array.isArray(answer.resolvedValue)) return answer.resolvedValue.join("；");
  if (isRecord(answer.resolvedValue) && typeof answer.resolvedValue.text === "string") return answer.resolvedValue.text;
  return JSON.stringify(answer.resolvedValue);
}

function buildStepPrompt(task: ArtistTask, step?: SopStep) {
  if (!step) return `已选择「${task.label}」。SOP 已完成，可以生成创作包。`;
  return `已选择「${task.label}」。第 ${task.sop.findIndex((item) => item.id === step.id) + 1} 步：${step.question}`;
}

function buildArtistSystemPrompt(task: ArtistTask, roles: ArtistRoleKey[]) {
  return [
    "你是 RDGCS 的 AI 艺术家协作台。",
    "用户已经按业务 SOP 填写需求。请基于 SOP 答案整理为严格 JSON，不要输出 markdown。",
    "字段：goal, background, audience, boundary, artistRoles, style, storyboard, prompt, providerStrategy。",
    `任务类型：${task.label}，交付：${task.outputLabel}。`,
    `已选择角色：${roles.join(", ")}。`,
    "artistRoles 只能从 painter, photographer, designer, poet, novelist, director, comic_storyboard, creative_director 中选择。",
    "storyboard 输出 4 条中文节点。",
    "prompt 输出适合当前任务的高准确率生成/创作提示词，必须保留用户核心意图和 SOP 中的约束。"
  ].join("\n");
}

function buildSopContext(task: ArtistTask, roles: ArtistRoleKey[], answers: Record<string, string>) {
  return [
    `任务：${task.label}`,
    `推荐交付：${task.outputLabel}`,
    `角色：${roles.map(roleLabel).join(" / ")}`,
    ...task.sop.map((step) => `${step.label}：${answers[step.id] || "未填写"}`)
  ].join("\n");
}

function parsePackageJson(text: string): Partial<ArtistPackage> {
  const trimmed = text.trim();
  const jsonText = trimmed.startsWith("```") ? trimmed.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim() : trimmed;
  try {
    const parsed = JSON.parse(jsonText) as Partial<ArtistPackage>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function normalizeArtistPackage(input: Partial<ArtistPackage>, fallback: ArtistPackage): ArtistPackage {
  const roles = Array.isArray(input.artistRoles)
    ? input.artistRoles.filter((role): role is ArtistRoleKey => artistRoles.some((item) => item.key === role))
    : fallback.artistRoles;
  const storyboard = Array.isArray(input.storyboard) ? input.storyboard.map(String).filter(Boolean).slice(0, 4) : fallback.storyboard;
  return {
    ...fallback,
    ...input,
    taskKey: fallback.taskKey,
    taskLabel: fallback.taskLabel,
    artistRoles: roles.length ? roles : fallback.artistRoles,
    storyboard: normalizeStoryboard(storyboard),
    prompt: input.prompt?.trim() || fallback.prompt
  };
}

function buildPackageFromSop(task: ArtistTask, roles: ArtistRoleKey[], answers: Record<string, string>): ArtistPackage {
  const first = answers[task.sop[0]?.id ?? ""] ?? "";
  const goal = readAnswer(task, answers, ["claim", "brief", "story", "product", "emotion", "premise"]) || first || `完成「${task.label}」创作任务`;
  const background = readAnswer(task, answers, ["context", "scene", "characters", "buyer", "imagery"]) || first || "等待用户补充创作背景。";
  const audience = readAnswer(task, answers, ["audience", "buyer", "commerce", "length"]) || "目标受众待确认。";
  const boundary = readAnswer(task, answers, ["tone", "constraints", "commerce", "continuity"]) || "保留用户核心意图，避免主体漂移和不必要改写。";
  const style = readAnswer(task, answers, ["style", "layout", "lighting", "form", "shots"]) || "根据任务类型保持清晰、可执行、可生成。";
  const storyboard = normalizeStoryboard(buildStoryboard(task, answers));
  const basePackage: ArtistPackage = {
    taskKey: task.key,
    taskLabel: task.label,
    goal,
    background,
    audience,
    boundary,
    artistRoles: roles,
    style,
    storyboard,
    prompt: "",
    providerStrategy: task.key === "text_poem"
      ? "文本任务优先输出创作包；如需视觉化，可切换到单张视觉或观点海报任务。"
      : "优先使用当前 AI Center image route；失败或质量不足时保存为创意资产，等待第二 API 或其他模型。",
    sopAnswers: answers
  };
  return {
    ...basePackage,
    prompt: buildPromptFromPackage(basePackage)
  };
}

function readAnswer(task: ArtistTask, answers: Record<string, string>, ids: string[]) {
  for (const id of ids) {
    if (task.sop.some((step) => step.id === id) && answers[id]?.trim()) return answers[id].trim();
  }
  return "";
}

function buildStoryboard(task: ArtistTask, answers: Record<string, string>) {
  if (task.key === "comic_2x2") {
    const beats = answers.beats?.trim();
    return beats ? beats.split(/[；;。.\n]/).filter(Boolean).slice(0, 4) : ["铺垫角色和场景", "制造冲突", "出现转折", "完成收束"];
  }
  if (task.key === "argument_poster") {
    return [
      answers.claim || "核心观点",
      answers.context || "现实背景",
      answers.metaphor || "视觉隐喻",
      answers.layout || "海报交付"
    ];
  }
  if (task.key === "product_photo") {
    return [answers.product || "产品主体", answers.set || "布景道具", answers.lighting || "灯光镜头", answers.commerce || "商业边界"];
  }
  if (task.key === "text_poem") {
    return [answers.emotion || "核心情绪", answers.imagery || "意象系统", answers.voice || "叙述语气", answers.length || "交付长度"];
  }
  if (task.key === "short_drama") {
    return [answers.premise || "故事前提", answers.characters || "人物冲突", answers.shots || "镜头语言", answers.continuity || "连续性"];
  }
  return [answers.brief || "画面需求", answers.subject || "主体", answers.scene || "场景", answers.style || "风格"];
}

function normalizeStoryboard(items: string[]) {
  const cleaned = items.map((item) => item.trim()).filter(Boolean).slice(0, 4);
  while (cleaned.length < 4) cleaned.push(`补充节点 ${cleaned.length + 1}`);
  return cleaned;
}

function buildPromptFromPackage(input: Pick<ArtistPackage, "taskLabel" | "goal" | "background" | "audience" | "boundary" | "style" | "storyboard" | "artistRoles">) {
  return [
    `任务类型：${input.taskLabel}`,
    `创作目标：${input.goal}`,
    `创作背景：${input.background}`,
    `目标受众：${input.audience}`,
    `艺术家角色：${input.artistRoles.map(roleLabel).join(" / ")}`,
    `风格策略：${input.style}`,
    `结构节点：${input.storyboard.join("；")}`,
    `边界约束：${input.boundary}`,
    "输出要求：高质量、主体清晰、构图稳定、细节一致，避免文字乱码、错误肢体和不符合 brief 的漂移。"
  ].filter(Boolean).join("\n");
}

function summarizeArtistPackage(input: ArtistPackage) {
  return `已根据「${input.taskLabel}」SOP 生成创作包。\n目标：${input.goal}\n角色：${input.artistRoles.map(roleLabel).join(" / ")}\n下一步：可保存为创意资产、创建 Prompt Artifact 或提交生成。`;
}

function roleLabel(role: ArtistRoleKey) {
  return artistRoles.find((item) => item.key === role)?.label ?? role;
}

function buildEditableNodes(input: ArtistPackage): ArtistEditableNode[] {
  return [
    { nodeId: "goal", label: "创作目标", type: "goal", kind: "field" },
    { nodeId: "background", label: "创作背景", type: "background", kind: "field" },
    { nodeId: "audience", label: "受众", type: "audience", kind: "field" },
    { nodeId: "boundary", label: "表达边界", type: "boundary", kind: "field" },
    { nodeId: "style", label: "风格和媒介", type: "style", kind: "field" },
    { nodeId: "providerStrategy", label: "Provider 策略", type: "providerStrategy", kind: "field" },
    { nodeId: "prompt", label: "Prompt", type: "prompt", kind: "field" },
    ...input.storyboard.map((_, index) => ({
      nodeId: `storyboard.${index}` as const,
      label: `节点 ${index + 1}`,
      type: "storyboard" as const,
      kind: "storyboard" as const,
      index
    }))
  ];
}

function isPackageFieldNode(node: ArtistEditableNode): node is ArtistEditableFieldNode {
  return node.kind === "field" && node.type !== "prompt";
}

function buildInitialNodeVersions(input: ArtistPackage, source: ArtistNodeVersion["source"] = "sop"): ArtistNodeVersionMap {
  const now = new Date().toISOString();
  const entries: ArtistNodeVersionMap = {};
  for (const node of buildEditableNodes(input)) {
    const content = node.kind === "field" ? input[node.type] : input.storyboard[node.index] ?? "";
    entries[node.nodeId] = [{
      nodeId: node.nodeId,
      nodeType: node.type,
      label: node.label,
      content,
      version: 1,
      source,
      changedAt: now,
      summary: "初始节点"
    }];
  }
  entries.artistRoles = [{
    nodeId: "artistRoles",
    nodeType: "artist_role",
    label: "AI 角色",
    content: input.artistRoles.map(roleLabel),
    version: 1,
    source,
    changedAt: now,
    summary: "初始角色组合"
  }];
  return entries;
}

function appendNodeVersion(current: ArtistNodeVersionMap, input: Omit<ArtistNodeVersion, "version" | "changedAt">): ArtistNodeVersionMap {
  const history = current[input.nodeId] ?? [];
  const latest = history[history.length - 1];
  if (latest && sameNodeContent(latest.content, input.content)) return current;
  return {
    ...current,
    [input.nodeId]: [
      ...history,
      {
        ...input,
        version: (latest?.version ?? 0) + 1,
        changedAt: new Date().toISOString()
      }
    ]
  };
}

function mergeNodeVersionMaps(current: ArtistNodeVersionMap, fallback: ArtistNodeVersionMap): ArtistNodeVersionMap {
  const merged = { ...current };
  for (const [nodeId, versions] of Object.entries(fallback)) {
    if (!merged[nodeId]?.length) merged[nodeId] = versions;
  }
  return merged;
}

function latestNodeVersion(map: ArtistNodeVersionMap, nodeId: string) {
  const latest = map[nodeId]?.at(-1);
  return latest?.version ?? 1;
}

function recentNodeVersions(map: ArtistNodeVersionMap) {
  return Object.values(map)
    .flat()
    .sort((a, b) => b.changedAt.localeCompare(a.changedAt))
    .slice(0, 8);
}

function sameNodeContent(a: string | string[], b: string | string[]) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function stringifyNodeContent(value: string | string[]) {
  return Array.isArray(value) ? value.join("；") : value;
}

function parseNodeInstruction(input: string): { node: ArtistEditableNode; content: string } | null {
  const content = input.replace(/^.*?(?:改成|修改为|改为|变成|设为|为|：|:)\s*/u, "").trim();
  const panelMatch = input.match(/(?:第\s*)?([一二三四1234])\s*(?:格|节点|段)/u);
  if (panelMatch) {
    const index = panelIndex(panelMatch[1] ?? "1");
    return {
      node: { nodeId: `storyboard.${index}` as const, label: `节点 ${index + 1}`, type: "storyboard", kind: "storyboard", index },
      content: content === input ? "" : content
    };
  }
  const mappings: Array<[RegExp, ArtistPackageTextField, string]> = [
    [/provider|模型|route|路由|策略/iu, "providerStrategy", "Provider 策略"],
    [/风格|媒介|画风|style/iu, "style", "风格和媒介"],
    [/受众|观众|用户|audience/iu, "audience", "受众"],
    [/边界|禁忌|约束|boundary/iu, "boundary", "表达边界"],
    [/背景|语境|context/iu, "background", "创作背景"],
    [/目标|主题|goal/iu, "goal", "创作目标"],
    [/prompt|提示词/iu, "prompt", "Prompt"]
  ];
  for (const [pattern, field, label] of mappings) {
    if (pattern.test(input)) {
      return {
        node: { nodeId: field, label, type: field, kind: "field" },
        content: content === input ? "" : content
      };
    }
  }
  return null;
}

function panelIndex(value: string) {
  const zh: Record<string, number> = { 一: 0, 二: 1, 三: 2, 四: 3 };
  const parsed = zh[value] ?? Number(value) - 1;
  return Math.max(0, Math.min(3, Number.isFinite(parsed) ? parsed : 0));
}

function readPackageFromProject(project: ProjectDto | null): ArtistPackage | null {
  const value = project?.metadata?.aiArtistWorkbench;
  if (!isRecord(value) || !isRecord(value.artistPackage)) return null;
  const raw = value.artistPackage as Partial<ArtistPackage>;
  const task = artistTasks.find((item) => item.key === raw.taskKey) ?? defaultTask;
  const roles = Array.isArray(raw.artistRoles)
    ? raw.artistRoles.filter((role): role is ArtistRoleKey => artistRoles.some((item) => item.key === role))
    : task.defaultRoles;
  const answers = isRecord(raw.sopAnswers) ? Object.fromEntries(Object.entries(raw.sopAnswers).map(([key, val]) => [key, String(val)])) : {};
  return normalizeArtistPackage(raw, buildPackageFromSop(task, roles, answers));
}

function readQuestionAnswersFromProject(project: ProjectDto | null): Record<string, QuestionAnswer> {
  const value = project?.metadata?.aiArtistWorkbench;
  if (!isRecord(value)) return {};
  const raw = value.questionAnswers;
  const answers = Array.isArray(raw)
    ? raw
    : isRecord(raw)
      ? Object.values(raw)
      : [];
  return Object.fromEntries(
    answers
      .filter(isQuestionAnswer)
      .map((answer) => [answer.questionKey, answer])
  );
}

function readNodeVersionsFromProject(project: ProjectDto | null, artistPackage: ArtistPackage): ArtistNodeVersionMap {
  const value = project?.metadata?.aiArtistWorkbench;
  const raw = isRecord(value) ? value.nodeVersions : null;
  if (!isRecord(raw)) return buildInitialNodeVersions(artistPackage);
  const entries: ArtistNodeVersionMap = {};
  for (const [nodeId, versions] of Object.entries(raw)) {
    if (!Array.isArray(versions)) continue;
    const parsed = versions.filter(isArtistNodeVersion);
    if (parsed.length) entries[nodeId] = parsed;
  }
  return mergeNodeVersionMaps(entries, buildInitialNodeVersions(artistPackage));
}

async function ensureProject(
  props: WorkbenchViewProps,
  artistPackage: ArtistPackage,
  messages: ChatMessage[],
  questionAnswers: Record<string, QuestionAnswer>,
  nodeVersions: ArtistNodeVersionMap
) {
  if (props.project) return props.project;
  const project = await postJson<ProjectDto>("/api/projects", {
    type: "image",
    title: artistPackage.goal.slice(0, 48) || "AI 艺术家项目",
    description: artistPackage.background,
    metadata: buildArtistMetadata(artistPackage, messages, questionAnswers, nodeVersions)
  });
  props.actions.syncProject(project);
  return project;
}

async function persistArtistPackage(
  projectId: string,
  props: WorkbenchViewProps,
  artistPackage: ArtistPackage,
  messages: ChatMessage[],
  questionAnswers: Record<string, QuestionAnswer>,
  nodeVersions: ArtistNodeVersionMap
) {
  return patchJson<ProjectDto>(`/api/projects/${projectId}`, {
    metadata: buildArtistMetadata(artistPackage, messages, questionAnswers, nodeVersions, props.promptArtifact?.id)
  });
}

function buildArtistMetadata(
  artistPackage: ArtistPackage,
  messages: ChatMessage[],
  questionAnswers: Record<string, QuestionAnswer>,
  nodeVersions: ArtistNodeVersionMap,
  promptArtifactId?: string
) {
  return {
    aiArtistWorkbench: {
      version: 4,
      artistPackage,
      questionAnswers: Object.values(questionAnswers),
      questionAnswerMaps: mergeQuestionAnswerMaps(questionAnswers),
      nodeVersions,
      messages,
      workflowNodes: packageToWorkflowNodes(artistPackage, questionAnswers, nodeVersions),
      promptArtifactId: promptArtifactId ?? null,
      updatedAt: new Date().toISOString()
    }
  };
}

function packageToWorkflowNodes(input: ArtistPackage, questionAnswers: Record<string, QuestionAnswer>, nodeVersions: ArtistNodeVersionMap) {
  return [
    { id: "taskKey", type: "task_type", content: input.taskKey, status: "confirmed", version: 1 },
    { id: "goal", type: "creative_goal", content: input.goal, status: "confirmed", version: latestNodeVersion(nodeVersions, "goal") },
    { id: "background", type: "creative_background", content: input.background, status: "confirmed", version: latestNodeVersion(nodeVersions, "background") },
    { id: "audience", type: "audience", content: input.audience, status: "confirmed", version: latestNodeVersion(nodeVersions, "audience") },
    { id: "boundary", type: "boundary", content: input.boundary, status: "confirmed", version: latestNodeVersion(nodeVersions, "boundary") },
    { id: "artistRoles", type: "artist_role", content: input.artistRoles, status: "confirmed", version: latestNodeVersion(nodeVersions, "artistRoles") },
    { id: "style", type: "style_direction", content: input.style, status: "confirmed", version: latestNodeVersion(nodeVersions, "style") },
    { id: "storyboard", type: "storyboard", content: input.storyboard, status: "confirmed", version: Math.max(...input.storyboard.map((_, index) => latestNodeVersion(nodeVersions, `storyboard.${index}`))) },
    { id: "prompt", type: "prompt", content: input.prompt, status: input.prompt ? "confirmed" : "draft", version: latestNodeVersion(nodeVersions, "prompt") },
    { id: "providerStrategy", type: "provider_strategy", content: input.providerStrategy, status: "confirmed", version: latestNodeVersion(nodeVersions, "providerStrategy") },
    ...["evaluation", "revision_plan"].flatMap((nodeId) => {
      const latest = latestVersionEntry(nodeVersions, nodeId);
      return latest
        ? [{
            id: nodeId,
            type: latest.nodeType,
            content: latest.content,
            status: "confirmed",
            version: latest.version,
            metadata: {
              source: latest.source,
              changedAt: latest.changedAt,
              summary: latest.summary
            }
          }]
        : [];
    }),
    ...Object.entries(input.sopAnswers).map(([key, value]) => ({
      type: `sop.${key}`,
      content: value,
      status: "confirmed",
      version: 1
    })),
    ...Object.values(questionAnswers).map((answer) => ({
      type: `question.${answer.questionKey}`,
      content: answer.resolvedValue,
      status: "confirmed",
      version: answer.version,
      metadata: {
        selectedOptionKeys: answer.selectedOptionKeys,
        selectedOptionValues: answer.selectedOptionValues,
        customText: answer.customText,
        resolvedText: answer.resolvedText,
        mapsTo: answer.mapsTo,
        source: answer.source,
        answeredAt: answer.answeredAt
      }
    }))
  ];
}

function mergeQuestionAnswerMaps(questionAnswers: Record<string, QuestionAnswer>) {
  const merged: Record<string, unknown> = {};
  for (const answer of Object.values(questionAnswers)) {
    if (!answer.mapsTo) continue;
    for (const [key, value] of Object.entries(answer.mapsTo)) {
      const current = merged[key];
      if (Array.isArray(current)) {
        merged[key] = Array.isArray(value) ? [...current, ...value] : [...current, value];
      } else if (current !== undefined) {
        merged[key] = Array.isArray(value) ? [current, ...value] : [current, value];
      } else {
        merged[key] = value;
      }
    }
  }
  return merged;
}

async function ensureCreativeAssetPack() {
  const response = await getJson<{ items: ContentPackDto[] }>("/api/libraries/content/packs?includeDisabled=true");
  const current = response.items.find((pack) => pack.packKey === "ai_artist_creative_assets");
  if (current) return current;
  const created = await postJson<{ contentPack: ContentPackDto }>("/api/libraries/content/packs", {
    packKey: "ai_artist_creative_assets",
    name: "AI 艺术家创意资产",
    description: "AI 艺术家协作工作台保存的可复用创意任务。",
    sourceType: "manual",
    license: "user_project",
    language: "zh",
    enabled: true,
    reviewStatus: "draft",
    metadata: { source: "ai_artist_workbench" }
  });
  return created.contentPack;
}

function readNodeVersionsFromContentItem(dimensions: Record<string, unknown>, artistPackage: ArtistPackage): ArtistNodeVersionMap {
  const raw = dimensions.nodeVersions;
  if (!isRecord(raw)) return buildInitialNodeVersions(artistPackage, "restore");
  const entries: ArtistNodeVersionMap = {};
  for (const [nodeId, versions] of Object.entries(raw)) {
    if (!Array.isArray(versions)) continue;
    const parsed = versions.filter(isArtistNodeVersion);
    if (parsed.length) entries[nodeId] = parsed;
  }
  return mergeNodeVersionMaps(entries, buildInitialNodeVersions(artistPackage, "restore"));
}

function creativeAssetSnapshot(item: ContentItemDto): {
  artistPackage: ArtistPackage;
  questionAnswers: QuestionAnswer[];
  nodeVersions: ArtistNodeVersionMap;
  messages: ChatMessage[];
} | null {
  const dimensions = item.dimensions;
  const rawPackage = dimensions.artistPackage;
  if (!isRecord(rawPackage)) return null;
  const task = artistTasks.find((entry) => entry.key === rawPackage.taskKey) ?? defaultTask;
  const roles = Array.isArray(rawPackage.artistRoles)
    ? rawPackage.artistRoles.filter((role): role is ArtistRoleKey => artistRoles.some((entry) => entry.key === role))
    : task.defaultRoles;
  const answers = isRecord(rawPackage.sopAnswers)
    ? Object.fromEntries(Object.entries(rawPackage.sopAnswers).map(([key, value]) => [key, String(value)]))
    : {};
  const artistPackage = normalizeArtistPackage(rawPackage as Partial<ArtistPackage>, buildPackageFromSop(task, roles, answers));
  const questionAnswers = Array.isArray(dimensions.questionAnswers)
    ? dimensions.questionAnswers.filter(isQuestionAnswer)
    : [];
  const messages = Array.isArray(dimensions.messages)
    ? dimensions.messages.filter(isChatMessage)
    : [];
  const nodeVersions = readNodeVersionsFromContentItem(dimensions, artistPackage);
  return { artistPackage, questionAnswers, nodeVersions, messages };
}

async function recordArtistPromptGraph(
  projectId: string,
  promptArtifactId: string,
  artistPackage: ArtistPackage,
  questionAnswers: Record<string, QuestionAnswer>,
  nodeVersions: ArtistNodeVersionMap
) {
  const baseNodeEdges = [
    {
      nodeId: "taskKey",
      nodeType: "task_type",
      label: "当前任务",
      content: artistPackage.taskLabel,
      version: 1
    },
    {
      nodeId: "artistRoles",
      nodeType: "artist_role",
      label: "AI 角色",
      content: artistPackage.artistRoles.map(roleLabel).join(" / "),
      version: latestNodeVersion(nodeVersions, "artistRoles")
    }
  ];
  const editableNodeEdges = buildEditableNodes(artistPackage).map((node) => {
    const version = latestVersionEntry(nodeVersions, node.nodeId);
    const content = node.kind === "field" ? artistPackage[node.type] : artistPackage.storyboard[node.index] ?? "";
    return {
      nodeId: node.nodeId,
      nodeType: node.type,
      label: node.label,
      content: stringifyNodeContent(content),
      version: version?.version ?? 1
    };
  });
  const nodeEdges = [...baseNodeEdges, ...editableNodeEdges].map((node) => ({
      sourceType: "artist_workflow_node",
      sourceId: node.nodeId,
      targetType: "prompt_artifact",
      targetId: promptArtifactId,
      relationType: "compiled_from",
      confidence: 1,
      metadata: {
        label: node.label,
        nodeType: node.nodeType,
        version: node.version,
        contentPreview: node.content.slice(0, 240),
        source: "ai_artist_workbench"
      }
  }));
  const questionEdges = Object.values(questionAnswers).map((answer) => ({
    sourceType: "question_answer",
    sourceId: answer.questionKey,
    targetType: "prompt_artifact",
    targetId: promptArtifactId,
    relationType: "compiled_from",
    confidence: 0.9,
    metadata: {
      version: answer.version,
      selectedOptionKeys: answer.selectedOptionKeys,
      selectedOptionValues: answer.selectedOptionValues,
      resolvedText: answer.resolvedText,
      mapsTo: answer.mapsTo,
      source: "ai_artist_workbench"
    }
  }));
  const questionToNodeEdges = Object.values(questionAnswers).flatMap((answer) => {
    const nodeId = questionAnswerTargetNode(answer);
    return nodeId
      ? [{
          sourceType: "question_answer",
          sourceId: answer.questionKey,
          targetType: "artist_workflow_node",
          targetId: nodeId,
          relationType: "answers",
          confidence: 0.8,
          metadata: {
            version: answer.version,
            source: "ai_artist_workbench"
          }
        }]
      : [];
  });
  const edges = [...nodeEdges, ...questionEdges, ...questionToNodeEdges];
  if (!edges.length) return;
  await postJson(`/api/projects/${projectId}/creative-graph/edges`, { edges });
}

function latestVersionEntry(map: ArtistNodeVersionMap, nodeId: string) {
  const history = map[nodeId] ?? [];
  return history[history.length - 1] ?? null;
}

function questionAnswerTargetNode(answer: QuestionAnswer) {
  if (answer.questionKey === "artist.task_type") return "taskKey";
  if (answer.questionKey.startsWith("artist.roles.")) return "artistRoles";
  const sopMatch = answer.questionKey.match(/^artist_sop\.[^.]+\.([^.]+)$/);
  if (!sopMatch) return null;
  const stepId = sopMatch[1];
  const mapping: Record<string, string> = {
    brief: "goal",
    claim: "goal",
    story: "goal",
    product: "goal",
    emotion: "goal",
    premise: "goal",
    context: "background",
    scene: "background",
    characters: "background",
    buyer: "audience",
    audience: "audience",
    tone: "boundary",
    constraints: "boundary",
    commerce: "boundary",
    continuity: "boundary",
    style: "style",
    layout: "style",
    lighting: "style",
    form: "style",
    shots: "style",
    beats: "storyboard.0",
    dialogue: "storyboard.3",
    metaphor: "storyboard.2",
    set: "storyboard.1",
    imagery: "storyboard.1",
    voice: "storyboard.2",
    length: "storyboard.3",
    episodes: "storyboard.0"
  };
  return stepId ? mapping[stepId] ?? null : null;
}

function readProviderLabRecords(): ProviderLabRecord[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(providerLabStorageKey) ?? "[]") as ProviderLabRecord[];
    return Array.isArray(parsed) ? parsed.filter(isProviderLabRecord) : [];
  } catch {
    return [];
  }
}

function recommendProviderRoute(
  imageRoutes: AiRouteDto[],
  records: ProviderLabRecord[],
  jobs: GenerationJobDto[],
  taskKey: ArtistTaskKey
): ProviderRecommendation | null {
  if (!imageRoutes.length) return null;
  const scored = imageRoutes.map((route) => {
    const routeRecords = records.filter((record) => record.routeKey === route.routeKey);
    const routeJobs = jobs.filter((job) => job.providerKey === route.providerKey && job.modelKey === route.modelKey && job.modality === route.modality);
    const failures = routeRecords.filter((record) => record.status === "failed").length + routeJobs.filter((job) => job.status === "failed").length;
    const successes = routeRecords.filter((record) => record.status === "completed" || record.status === "queued").length + routeJobs.filter((job) => job.status === "completed").length;
    const taskBonus = routeRecords.some((record) => providerRecordMatchesTask(record, taskKey)) ? 8 : 0;
    const sampleScore = successes * 12 - failures * 18 + taskBonus;
    const latencyPenalty = averageNumber(routeRecords.map((record) => record.latencyMs)) / 10000;
    const score = sampleScore - latencyPenalty + (route.routeKey === "image" ? 3 : 0);
    return {
      routeKey: route.routeKey,
      providerKey: route.providerKey,
      modelKey: route.modelKey,
      score,
      reason: buildProviderRecommendationReason(route, successes, failures, routeRecords, taskKey)
    };
  });
  return scored.sort((a, b) => b.score - a.score)[0] ?? null;
}

function providerRecordMatchesTask(record: ProviderLabRecord, taskKey: ArtistTaskKey) {
  if (taskKey === "argument_poster") return record.testKind === "social_argument";
  if (taskKey === "visual_image" || taskKey === "product_photo") return record.testKind === "safe_landscape";
  return Boolean(record.testKind);
}

function buildProviderRecommendationReason(
  route: AiRouteDto,
  successes: number,
  failures: number,
  records: ProviderLabRecord[],
  taskKey: ArtistTaskKey
) {
  if (successes + failures === 0) {
    return `缺少历史样本，暂以 ${route.routeKey} 作为候选；建议在 Provider Lab 对「${taskKey}」跑一次对比。`;
  }
  if (failures === 0) {
    return `历史样本未记录失败，适合作为当前 ${taskKey} 的主 route。`;
  }
  const latestFailure = records.find((record) => record.status === "failed");
  return `已有 ${successes} 个成功/入队样本、${failures} 个失败样本；${latestFailure ? `最近失败：${latestFailure.message}` : "建议保留备选 route。"}`;
}

function averageNumber(values: number[]) {
  const usable = values.filter((value) => Number.isFinite(value));
  return usable.length ? usable.reduce((sum, value) => sum + value, 0) / usable.length : 0;
}

function humanizeJobFailure(job: GenerationJobDto) {
  const raw = [job.errorCode, job.errorMessage].filter(Boolean).join("：") || "Provider 返回失败，未给出详细原因。";
  if (failureLooksLikePolicy(job)) return `内容策略或安全边界触发：${raw}`;
  if (/timeout|timed out|超时/i.test(raw)) return `Provider 响应超时：${raw}`;
  if (/rate|quota|limit|429|限流/i.test(raw)) return `额度或限流问题：${raw}`;
  if (/auth|key|401|403|权限/i.test(raw)) return `Provider 鉴权或权限问题：${raw}`;
  return raw;
}

function failureLooksLikePolicy(job: GenerationJobDto) {
  return /policy|safety|moderation|content|unsafe|拒绝|安全|内容策略/i.test([job.errorCode, job.errorMessage].filter(Boolean).join(" "));
}

function buildFailureProviderStrategy(job: GenerationJobDto, route: Pick<AiRouteDto, "routeKey" | "providerKey" | "modelKey">) {
  return [
    `失败任务：${job.id}`,
    `原 provider：${job.providerKey}/${job.modelKey}`,
    `失败原因：${humanizeJobFailure(job)}`,
    `切换 route：${route.routeKey}`,
    `新 provider：${route.providerKey}/${route.modelKey}`,
    "策略：保留核心创意，优先换 provider 重试；如果仍触发内容边界，先保存创意资产并等待用户确认修改方向。"
  ].join("\n");
}

function summarizeEvaluationReport(report: EvaluationReportDto) {
  return [
    `AI 审稿完成：综合评分 ${Math.round(report.scoreOverall)}。`,
    report.strengths.length ? `优点：${report.strengths.slice(0, 3).join("；")}` : "",
    report.issues.length ? `问题：${report.issues.slice(0, 3).join("；")}` : "",
    report.improvementSuggestions.length ? `建议：${report.improvementSuggestions.slice(0, 3).join("；")}` : "",
    `推荐策略：${evaluationStrategyLabel(report.recommendedStrategy)}。`
  ].filter(Boolean).join("\n");
}

function summarizeImprovementPlan(plan: ImprovementPlanDto) {
  return [
    `改稿方案：${plan.title}`,
    plan.summary,
    plan.promptDelta.positiveAdditions.length ? `Prompt 增量：${plan.promptDelta.positiveAdditions.slice(0, 4).join("；")}` : "",
    plan.promptDelta.negativeAdditions.length ? `Negative 增量：${plan.promptDelta.negativeAdditions.slice(0, 4).join("；")}` : "",
    `策略：${evaluationStrategyLabel(plan.strategy)}。`
  ].filter(Boolean).join("\n");
}

function summarizeRevisionPlanApplied(plan: ImprovementPlanDto, promptArtifact: PromptArtifactDto | null) {
  return promptArtifact
    ? `已采用「${plan.title}」，生成新的 Prompt Artifact v${promptArtifact.version}。可以继续重新入队生成。`
    : `已采用「${plan.title}」，项目改稿信息已更新。`;
}

function buildPromptFromImprovementPlan(currentPrompt: string, plan: ImprovementPlanDto) {
  return [
    currentPrompt,
    "",
    "AI 审稿改稿增量：",
    ...plan.promptDelta.positiveAdditions.map((item) => `- ${item}`)
  ].filter(Boolean).join("\n");
}

function evaluationScoreEntries(report: EvaluationReportDto): Array<[string, number]> {
  return [
    ["定位匹配", report.scores.briefAlignment],
    ["画面质量", report.scores.visualQuality],
    ["角色一致", report.scores.characterConsistency],
    ["叙事清晰", report.scores.narrativeClarity],
    ["Prompt 遵循", report.scores.promptAdherence],
    ["交付可用", report.scores.commercialUsability]
  ];
}

function evaluationStrategyLabel(strategy: EvaluationReportDto["recommendedStrategy"]) {
  const labels: Record<EvaluationReportDto["recommendedStrategy"], string> = {
    none: "保留当前版本",
    retry_same_prompt: "重试同 Prompt",
    revise_prompt: "修改 Prompt",
    new_variation: "生成新变体",
    manual_review: "人工复核"
  };
  return labels[strategy];
}

async function createArtistPrompt(project: ProjectDto, props: WorkbenchViewProps, artistPackage: ArtistPackage, route?: AiRouteDto) {
  const targetProvider = route?.providerKey ?? props.imageRoute?.providerKey;
  const targetModel = route?.modelKey ?? props.imageRoute?.modelKey;
  return postJson<{ promptArtifact: PromptArtifactDto }>(`/api/projects/${project.id}/prompts/artist-image`, {
    title: `${project.title} - AI 艺术家 Prompt`,
    positivePrompt: artistPackage.prompt || buildPromptFromPackage(artistPackage),
    negativePrompt: "低质量，错误肢体，文字乱码，过度噪点，主体漂移，不符合创作目标",
    targetProvider,
    targetModel,
    parameters: {
      route: route?.routeKey ?? "image",
      mode: "standard",
      source: "ai_artist_workbench",
      taskKey: artistPackage.taskKey
    },
    artistPackage
  });
}

async function createPromptArtifactForGeneration(
  props: WorkbenchViewProps,
  artistPackage: ArtistPackage,
  messages: ChatMessage[],
  questionAnswers: Record<string, QuestionAnswer>,
  nodeVersions: ArtistNodeVersionMap,
  route?: AiRouteDto
) {
  const project = await ensureProject(props, artistPackage, messages, questionAnswers, nodeVersions);
  const updated = await persistArtistPackage(project.id, props, artistPackage, messages, questionAnswers, nodeVersions);
  const response = await createArtistPrompt(updated, props, artistPackage, route);
  await recordArtistPromptGraph(updated.id, response.promptArtifact.id, artistPackage, questionAnswers, nodeVersions);
  return { project: updated, promptArtifact: response.promptArtifact };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isChatMessage(value: unknown): value is ChatMessage {
  return (
    isRecord(value) &&
    (value.role === "user" || value.role === "artist" || value.role === "system") &&
    typeof value.text === "string"
  );
}

function isQuestionAnswer(value: unknown): value is QuestionAnswer {
  if (!isRecord(value)) return false;
  return (
    typeof value.questionKey === "string" &&
    Array.isArray(value.selectedOptionKeys) &&
    "resolvedValue" in value &&
    typeof value.answeredAt === "string" &&
    typeof value.version === "number"
  );
}

function isArtistNodeVersion(value: unknown): value is ArtistNodeVersion {
  if (!isRecord(value)) return false;
  const content = value.content;
  return (
    typeof value.nodeId === "string" &&
    typeof value.nodeType === "string" &&
    typeof value.label === "string" &&
    (typeof content === "string" || (Array.isArray(content) && content.every((item) => typeof item === "string"))) &&
    typeof value.version === "number" &&
    (
      value.source === "sop" ||
      value.source === "manual" ||
      value.source === "restore" ||
      value.source === "prompt_rebuild" ||
      value.source === "evaluation" ||
      value.source === "revision_plan"
    ) &&
    typeof value.changedAt === "string"
  );
}

function isProviderLabRecord(value: unknown): value is ProviderLabRecord {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.routeKey === "string" &&
    typeof value.providerKey === "string" &&
    typeof value.modelKey === "string" &&
    typeof value.modality === "string" &&
    typeof value.prompt === "string" &&
    (value.status === "completed" || value.status === "failed" || value.status === "queued") &&
    typeof value.latencyMs === "number" &&
    typeof value.message === "string" &&
    typeof value.createdAt === "string"
  );
}
