import { useEffect, useMemo, useState } from "react";
import { creativeProfilePresets, type CreativeDetailLevel, type CreativeProfile } from "@rdgcs/core";

import { Button, Modal } from "../components/ui";
import type { ActiveModal, ProjectCreationMode, ProjectDto, WorkflowStartInput } from "../types";
import { examples } from "../types";

type WizardStep = "method" | "type" | "profile" | "content" | "review";

type CreationMethod = {
  id: ProjectCreationMode;
  label: string;
  description: string;
};

type ContentTypeOption = {
  id: ProjectDto["type"];
  label: string;
  description: string;
  sample: string;
};

const creationMethods: CreationMethod[] = [
  {
    id: "ai",
    label: "AI 解析需求",
    description: "用一段自然语言自动判断目标、标签和下一步工作区。"
  },
  {
    id: "manual",
    label: "手动创建",
    description: "先创建空项目，再在对应工作区逐步补齐标签和 Prompt。"
  },
  {
    id: "template",
    label: "从模板创建",
    description: "选择一个内置起点，快速填充基础需求并进入工作区。"
  },
  {
    id: "import",
    label: "导入内容",
    description: "把故事、分镜或批量需求粘贴进来，创建后继续拆解。"
  }
];

const contentTypes: ContentTypeOption[] = [
  {
    id: "image",
    label: "图片项目",
    description: "适合单图、角色图、壁纸、商品图和漫画前置视觉探索。",
    sample: examples[0] ?? "生成一个赛博朋克雨夜少女，适合手机壁纸。"
  },
  {
    id: "video",
    label: "视频项目",
    description: "适合 3-8 个镜头的 Video Prompt Pack、首尾帧和运镜设计。",
    sample: examples[1] ?? "做一个 30 秒短片，一个男人在旧手机里发现了明天的记忆。"
  },
  {
    id: "short_drama",
    label: "短剧项目",
    description: "适合小说、故事梗概、短剧脚本和 Production Bible 拆解。",
    sample: examples[2] ?? "把一篇都市悬疑小说转成短剧分镜。"
  }
];

const templatePrompts: Record<ProjectDto["type"], string[]> = {
  image: [
    "生成一个角色设定图：年轻女主角，现代都市背景，三视图参考，保持发型、服装和配色一致。",
    "生成一张竖屏封面图：强主体、电影感光影、清晰标题留白，适合短剧宣发。"
  ],
  video: [
    "制作一个 20 秒竖屏视频：主角在雨夜发现异常线索，包含 4 个镜头，强调悬疑节奏和手持跟拍。",
    "制作一个产品展示短片：开场特写、使用动作、场景反应、结尾定格，整体干净高级。"
  ],
  short_drama: [
    "把都市悬疑故事拆成 3 集短剧：每集 4 个镜头，保留反转、关键道具和角色关系。",
    "把甜宠小说片段拆成短剧 Production Bible：提取主角、场景、集纲、对白和首集镜头。"
  ]
};

export function WorkflowModal(props: {
  activeModal: ActiveModal;
  rawInput: string;
  assistantReply: string;
  loading: boolean;
  setRawInput: (value: string) => void;
  onClose: () => void;
  onAskAssistant: () => Promise<void>;
  onStartWorkflow: (input?: WorkflowStartInput) => Promise<void>;
}) {
  const [step, setStep] = useState<WizardStep>("method");
  const [creationMode, setCreationMode] = useState<ProjectCreationMode>("ai");
  const [contentType, setContentType] = useState<ProjectDto["type"]>("image");
  const [projectTitle, setProjectTitle] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [creativeProfile, setCreativeProfile] = useState<CreativeProfile>(createDefaultCreativeProfile);

  const selectedType = useMemo(
    () => contentTypes.find((item) => item.id === contentType) ?? contentTypes[0]!,
    [contentType]
  );
  const selectedMethod = useMemo(
    () => creationMethods.find((item) => item.id === creationMode) ?? creationMethods[0]!,
    [creationMode]
  );
  const selectedProfilePreset = useMemo(
    () => creativeProfilePresets.find((item) => item.id === creativeProfile.usage) ?? creativeProfilePresets[0]!,
    [creativeProfile.usage]
  );
  const rawInput = props.rawInput;
  const effectiveRawInput = buildEffectiveRawInput({
    creationMode,
    contentType,
    projectTitle,
    projectDescription,
    creativeProfile,
    rawInput
  });
  const canContinue = canContinueStep(step, {
    creationMode,
    projectTitle,
    rawInput,
    effectiveRawInput
  });

  useEffect(() => {
    if (!props.activeModal) return;
    const nextMode: ProjectCreationMode = props.activeModal === "intent" ? "ai" : "ai";
    setStep(props.activeModal === "intent" ? "type" : "method");
    setCreationMode(nextMode);
    setContentType("image");
    setProjectTitle("");
    setProjectDescription("");
    setCreativeProfile(createDefaultCreativeProfile());
    if (!props.rawInput.trim()) props.setRawInput(contentTypes[0]!.sample);
  }, [props.activeModal]);

  if (!props.activeModal) return null;

  function nextStep() {
    if (step === "method") {
      setStep("type");
      return;
    }
    if (step === "type") {
      setStep("profile");
      return;
    }
    if (step === "profile") {
      if ((creationMode === "ai" || creationMode === "template") && !rawInput.trim()) {
        props.setRawInput(selectedType.sample);
      }
      setStep("content");
      return;
    }
    if (step === "content") {
      setStep("review");
    }
  }

  function previousStep() {
    if (step === "review") {
      setStep("content");
      return;
    }
    if (step === "content") {
      setStep("profile");
      return;
    }
    if (step === "profile") {
      setStep("type");
      return;
    }
    if (step === "type") {
      setStep("method");
    }
  }

  function selectType(type: ProjectDto["type"]) {
    setContentType(type);
    if (creationMode === "ai" || creationMode === "template") {
      const option = contentTypes.find((item) => item.id === type);
      props.setRawInput(option?.sample ?? "");
    }
  }

  function selectTemplate(prompt: string) {
    props.setRawInput(prompt);
    if (!projectTitle.trim()) setProjectTitle(makeTitleFromText(prompt));
  }

  function selectCreativeProfile(presetId: string) {
    const preset = creativeProfilePresets.find((item) => item.id === presetId);
    if (!preset) return;
    setCreativeProfile(cloneCreativeProfile(preset.profile));
  }

  function updateCreativeProfile<Key extends keyof CreativeProfile>(key: Key, value: CreativeProfile[Key]) {
    setCreativeProfile((current) => ({ ...current, [key]: value }));
  }

  async function createProject() {
    await props.onStartWorkflow({
      rawInput: effectiveRawInput,
      projectTitle,
      projectDescription,
      contentType,
      creationMode,
      creativeProfile
    });
  }

  return (
    <Modal
      title="新建项目"
      description="从一个入口选择创建方式、项目类型和初始内容，创建后进入对应工作区。"
      onClose={props.onClose}
      footer={
        <>
          <Button onClick={props.onClose} disabled={props.loading}>
            取消
          </Button>
          {step !== "method" ? (
            <Button onClick={previousStep} disabled={props.loading}>
              上一步
            </Button>
          ) : null}
          {step === "content" && creationMode !== "manual" ? (
            <Button onClick={props.onAskAssistant} disabled={props.loading || !rawInput.trim()}>
              AI 优化建议
            </Button>
          ) : null}
          {step === "review" ? (
            <Button variant="primary" onClick={() => void createProject()} disabled={props.loading || !canContinue}>
              {props.loading ? "处理中..." : "创建项目"}
            </Button>
          ) : (
            <Button variant="primary" onClick={nextStep} disabled={props.loading || !canContinue}>
              下一步
            </Button>
          )}
        </>
      }
    >
      <div className="project-wizard">
        <WizardProgress step={step} />
        {step === "method" ? (
          <OptionGrid
            items={creationMethods}
            selectedId={creationMode}
            onSelect={(value) => setCreationMode(value as ProjectCreationMode)}
          />
        ) : null}
        {step === "type" ? (
          <OptionGrid
            items={contentTypes}
            selectedId={contentType}
            onSelect={(value) => selectType(value as ProjectDto["type"])}
          />
        ) : null}
        {step === "profile" ? (
          <div className="wizard-content-step">
            <div className="wizard-summary-strip">
              <span>{selectedType.label}</span>
              <strong>{selectedProfilePreset.label}</strong>
            </div>
            <OptionGrid
              items={creativeProfilePresets}
              selectedId={creativeProfile.usage}
              onSelect={selectCreativeProfile}
            />
            <div className="creative-profile-fields">
              <label>
                目标受众
                <input
                  value={creativeProfile.audience}
                  onChange={(event) => updateCreativeProfile("audience", event.target.value)}
                />
              </label>
              <label>
                发布平台 / 使用场景
                <input
                  value={creativeProfile.platform}
                  onChange={(event) => updateCreativeProfile("platform", event.target.value)}
                />
              </label>
              <label>
                表达语气
                <input value={creativeProfile.tone} onChange={(event) => updateCreativeProfile("tone", event.target.value)} />
              </label>
              <label>
                细腻等级
                <select
                  value={creativeProfile.detailLevel}
                  onChange={(event) => updateCreativeProfile("detailLevel", event.target.value as CreativeDetailLevel)}
                >
                  <option value="basic">基础</option>
                  <option value="controlled">可控</option>
                  <option value="rich">细腻</option>
                  <option value="director">导演级</option>
                </select>
              </label>
            </div>
            <label>
              视觉优先级
              <input
                value={creativeProfile.visualPriorities.join("、")}
                onChange={(event) => updateCreativeProfile("visualPriorities", splitPriorityInput(event.target.value))}
              />
            </label>
          </div>
        ) : null}
        {step === "content" ? (
          <div className="wizard-content-step">
            <div className="wizard-summary-strip">
              <span>{selectedMethod.label}</span>
              <strong>
                {selectedType.label} / {selectedProfilePreset.label}
              </strong>
            </div>
            <label>
              项目标题
              <input
                value={projectTitle}
                placeholder={makeTitleFromText(effectiveRawInput)}
                onChange={(event) => setProjectTitle(event.target.value)}
              />
            </label>
            <label>
              项目描述
              <input
                value={projectDescription}
                placeholder="可选：补充项目用途、交付目标或验收标准"
                onChange={(event) => setProjectDescription(event.target.value)}
              />
            </label>
            {creationMode === "template" ? (
              <div className="example-list">
                {templatePrompts[contentType].map((prompt) => (
                  <button key={prompt} type="button" onClick={() => selectTemplate(prompt)}>
                    {prompt}
                  </button>
                ))}
              </div>
            ) : null}
            <label>
              {creationMode === "manual" ? "初始说明" : creationMode === "import" ? "导入内容" : "自然语言需求"}
              <textarea value={rawInput} onChange={(event) => props.setRawInput(event.target.value)} />
            </label>
            {creationMode === "ai" ? (
              <div className="example-list">
                {examples.map((example) => (
                  <button key={example} type="button" onClick={() => props.setRawInput(example)}>
                    {example}
                  </button>
                ))}
              </div>
            ) : null}
            {props.assistantReply ? <p className="assistant-reply">{props.assistantReply}</p> : null}
          </div>
        ) : null}
        {step === "review" ? (
          <div className="wizard-review">
            <div>
              <span>创建方式</span>
              <strong>{selectedMethod.label}</strong>
            </div>
            <div>
              <span>项目类型</span>
              <strong>{selectedType.label}</strong>
            </div>
            <div>
              <span>作品定位</span>
              <strong>{selectedProfilePreset.label}</strong>
            </div>
            <div>
              <span>项目标题</span>
              <strong>{projectTitle.trim() || makeTitleFromText(effectiveRawInput)}</strong>
            </div>
            <div>
              <span>受众 / 平台</span>
              <strong>
                {creativeProfile.audience} / {creativeProfile.platform}
              </strong>
            </div>
            <div className="wizard-review-full">
              <span>初始内容</span>
              <p>{effectiveRawInput}</p>
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

function WizardProgress(props: { step: WizardStep }) {
  const steps: Array<{ id: WizardStep; label: string }> = [
    { id: "method", label: "创建方式" },
    { id: "type", label: "项目类型" },
    { id: "profile", label: "作品定位" },
    { id: "content", label: "初始内容" },
    { id: "review", label: "确认创建" }
  ];

  return (
    <div className="wizard-progress">
      {steps.map((step, index) => (
        <span className={step.id === props.step ? "active" : ""} key={step.id}>
          {index + 1}. {step.label}
        </span>
      ))}
    </div>
  );
}

function OptionGrid(props: {
  items: Array<{ id: string; label: string; description: string }>;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="wizard-option-grid">
      {props.items.map((item) => (
        <button
          className={item.id === props.selectedId ? "active" : ""}
          key={item.id}
          type="button"
          onClick={() => props.onSelect(item.id)}
        >
          <strong>{item.label}</strong>
          <span>{item.description}</span>
        </button>
      ))}
    </div>
  );
}

function canContinueStep(
  step: WizardStep,
  input: {
    creationMode: ProjectCreationMode;
    projectTitle: string;
    rawInput: string;
    effectiveRawInput: string;
  }
) {
  if (step === "method" || step === "type" || step === "profile") return true;
  if (input.creationMode === "manual") return Boolean(input.projectTitle.trim() || input.rawInput.trim());
  return Boolean(input.projectTitle.trim() || input.rawInput.trim());
}

function buildEffectiveRawInput(input: {
  creationMode: ProjectCreationMode;
  contentType: ProjectDto["type"];
  projectTitle: string;
  projectDescription: string;
  creativeProfile: CreativeProfile;
  rawInput: string;
}) {
  const rawInput = input.rawInput.trim();
  const title = input.projectTitle.trim();
  const description = input.projectDescription.trim();
  const typeLabel = contentTypes.find((item) => item.id === input.contentType)?.label ?? "项目";
  const content = rawInput || [`创建${typeLabel}`, title, description].filter(Boolean).join("：");
  return [buildCreativeProfileContext(input.creativeProfile), content ? `创作需求：${content}` : ""]
    .filter(Boolean)
    .join("\n");
}

function makeTitleFromText(value: string) {
  const cleaned = value.trim().replace(/\s+/g, " ");
  if (!cleaned) return "Untitled Project";
  return cleaned.length > 24 ? `${cleaned.slice(0, 24)}...` : cleaned;
}

function createDefaultCreativeProfile() {
  return cloneCreativeProfile(creativeProfilePresets[0]!.profile);
}

function cloneCreativeProfile(profile: CreativeProfile): CreativeProfile {
  return {
    ...profile,
    visualPriorities: [...profile.visualPriorities]
  };
}

function splitPriorityInput(value: string) {
  return value
    .split(/[、,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildCreativeProfileContext(profile: CreativeProfile) {
  return [
    `作品定位：${creativeProfilePresets.find((item) => item.id === profile.usage)?.label ?? profile.usage}`,
    `目标受众：${profile.audience}`,
    `发布平台：${profile.platform}`,
    `表达语气：${profile.tone}`,
    `细腻等级：${profile.detailLevel}`,
    profile.visualPriorities.length ? `视觉优先级：${profile.visualPriorities.join("、")}` : ""
  ]
    .filter(Boolean)
    .join("\n");
}
