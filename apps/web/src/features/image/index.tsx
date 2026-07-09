import { useEffect, useMemo, useState } from "react";
import type { CreativeDetailLevel, CreativeDetailMatrix } from "@rdgcs/core";

import { postJson } from "../../api/http";
import { CreativeLineagePanel } from "../../components/CreativeLineagePanel";
import { AddTagControl, Button, Drawer, EmptyState, PageHeader, SubTabs } from "../../components/ui";
import { buildInitialCreativeDetailMatrix, joinMatrixValues, splitMatrixInput } from "../../creativeDetailMatrix";
import { ContentAssetPicker } from "../content/ContentAssetPicker";
import type { ContentItemDto, WorkbenchViewProps } from "../../types";
import { buildImageGenerationStatusSummary, buildImageWorkflowSteps, summarizeTagDraft } from "./mappers";

type MatrixTab = "core" | "visual" | "character" | "symbol" | "negative";
type MatrixSection = Exclude<keyof CreativeDetailMatrix, "version" | "detailLevel">;

type ImageDirectionCardDto = {
  cardId: string;
  index: number;
  title: string;
  summary: string;
  dimensions: Record<string, string>;
  tags: Record<string, string[]>;
};

const matrixTabItems = [
  { id: "core", label: "核心设定", description: "主体、场景、季节和身体语言" },
  { id: "visual", label: "视觉语言", description: "构图、光线、色彩、镜头和质感" },
  { id: "character", label: "人物细节", description: "服装、妆造、表情、动作和一致性" },
  { id: "symbol", label: "叙事象征", description: "隐喻、道具、情绪弧线和主题词" },
  { id: "negative", label: "负向约束", description: "避免事项、质量风险和平台风险" }
] as const;

const detailLevelLabels: Record<CreativeDetailLevel, string> = {
  basic: "基础",
  controlled: "可控",
  rich: "细腻",
  director: "导演级"
};

const matrixFields: Record<MatrixTab, Array<{ section: MatrixSection; field: string; label: string }>> = {
  core: [
    { section: "subject", field: "identity", label: "主体身份" },
    { section: "subject", field: "bodyLanguage", label: "身体语言" },
    { section: "subject", field: "expression", label: "表情状态" },
    { section: "scene", field: "location", label: "场景地点" },
    { section: "scene", field: "seasonWeather", label: "季节 / 天气" },
    { section: "scene", field: "atmosphere", label: "场景氛围" }
  ],
  visual: [
    { section: "visualLanguage", field: "composition", label: "构图" },
    { section: "visualLanguage", field: "lighting", label: "光线" },
    { section: "visualLanguage", field: "colorPalette", label: "色彩" },
    { section: "visualLanguage", field: "camera", label: "镜头" },
    { section: "visualLanguage", field: "texture", label: "材质 / 质感" },
    { section: "scene", field: "spatialLayers", label: "空间层次" }
  ],
  character: [
    { section: "characterDetail", field: "wardrobe", label: "服装" },
    { section: "characterDetail", field: "makeupHair", label: "妆造 / 发型" },
    { section: "characterDetail", field: "microExpression", label: "微表情" },
    { section: "characterDetail", field: "action", label: "动作" },
    { section: "characterDetail", field: "consistency", label: "一致性" },
    { section: "subject", field: "relationship", label: "角色关系" }
  ],
  symbol: [
    { section: "narrativeSymbol", field: "metaphor", label: "隐喻" },
    { section: "narrativeSymbol", field: "props", label: "道具 / 符号物" },
    { section: "narrativeSymbol", field: "emotionArc", label: "情绪弧线" },
    { section: "narrativeSymbol", field: "themeKeywords", label: "主题关键词" }
  ],
  negative: [
    { section: "negative", field: "avoid", label: "避免事项" },
    { section: "negative", field: "qualityRisks", label: "质量风险" },
    { section: "negative", field: "platformRisks", label: "平台风险" }
  ]
};

export function ImageWorkflowPanel(props: WorkbenchViewProps) {
  const steps = useMemo(
    () =>
      buildImageWorkflowSteps({
        analysis: props.analysis,
        tagSet: props.tagSet,
        promptArtifact: props.promptArtifact,
        assetGallery: props.assetGallery,
        confirmedAssetId: props.confirmedAssetId,
        activeJobCount: props.activeJobCount
      }),
    [
      props.activeJobCount,
      props.analysis,
      props.assetGallery,
      props.confirmedAssetId,
      props.promptArtifact,
      props.tagSet
    ]
  );

  return (
    <section className="panel image-workflow-panel">
      <PageHeader
        title="图片生成流程"
        description="从自然语言需求到标签、Prompt、草图和高清图，逐步确认后再生成。"
      />
      <ol className="workflow-steps">
        {steps.map((step, index) => (
          <li className={`workflow-step ${step.status}`} key={step.key}>
            <span>{index + 1}</span>
            <div>
              <strong>{step.label}</strong>
              <small>{step.detail}</small>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function ImageGenerationStatusPanel(props: WorkbenchViewProps) {
  const summary = useMemo(
    () => buildImageGenerationStatusSummary(props.generationJobs),
    [props.generationJobs]
  );

  if (summary.cards.length === 0) return null;

  return (
    <section className="panel image-generation-status-panel">
      <PageHeader
        title="图片生成问题"
        description="图片任务失败或等待时，在这里查看 provider 错误、尝试次数和下一次重试时间。"
        actions={
          <Button onClick={props.actions.refreshProjectHistory} disabled={props.loading || !props.project}>
            刷新任务
          </Button>
        }
      />

      <div className="image-generation-metrics">
        <div>
          <span>失败任务</span>
          <strong>{summary.failedCount}</strong>
        </div>
        <div>
          <span>可重试</span>
          <strong>{summary.retryableCount}</strong>
        </div>
        <div>
          <span>运行/等待</span>
          <strong>{summary.activeCount}</strong>
        </div>
      </div>

      <div className="image-generation-issue-list">
        {summary.cards.map((job) => (
          <article className={`image-generation-issue ${job.status}`} key={job.id}>
            <div className="image-generation-issue-main">
              <div className="image-generation-issue-title">
                <strong>
                  {job.modeLabel} · {job.statusLabel}
                </strong>
                <span>{job.providerLabel}</span>
              </div>

              <div className="image-generation-job-meta">
                <span>
                  尝试 <strong>{job.attemptLabel}</strong>
                </span>
                <span>
                  进度 <strong>{job.progressLabel}</strong>
                </span>
                <span>{job.nextActionLabel}</span>
              </div>

              {job.errorMessage ? (
                <p className="image-generation-error">
                  <span>{job.errorTitle}</span>
                  {job.errorMessage}
                </p>
              ) : null}
            </div>

            <div className="image-generation-issue-actions">
              {job.canCancel ? (
                <Button onClick={() => props.actions.cancelQueuedJob(job.id)} disabled={props.loading}>
                  取消任务
                </Button>
              ) : null}
              {job.canRetry ? (
                <Button variant="primary" onClick={() => props.actions.retryQueuedJob(job.id)} disabled={props.loading}>
                  重试此任务
                </Button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function TagConfirmationPanel(props: WorkbenchViewProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [contentApplyStatus, setContentApplyStatus] = useState("可从素材库写入标签草稿");
  const summary = summarizeTagDraft(props.tagDraft, props.analysis?.missing_fields);

  function updateTagDraft(category: string, value: string) {
    props.setTagDraft((current) => ({
      ...current,
      [category]: value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    }));
  }

  async function applyContentItemToTags(item: ContentItemDto) {
    const field = tagFieldForContentItem(item, props.project?.type ?? props.analysis?.content_type ?? "image");
    const value = tagValueForContentItem(item);
    props.setTagDraft((current) => ({
      ...current,
      [field]: appendUnique(current[field] ?? [], value)
    }));
    setContentApplyStatus(`已写入 ${field}：${item.nameZh}`);

    if (!props.project?.id) return;
    try {
      await postJson(`/api/projects/${props.project.id}/content-usages`, {
        contentItemId: item.id,
        targetType: "tag_set",
        targetId: props.tagSet?.id,
        usageContext: `Applied content item ${item.itemKey} to tag draft field ${field}.`,
        metadata: {
          source: "tag_confirmation_drawer",
          field,
          tagSetId: props.tagSet?.id ?? null
        }
      });
    } catch (error) {
      setContentApplyStatus(error instanceof Error ? error.message : "素材使用记录写入失败");
    }
  }

  return (
    <section className="panel tags-panel">
      <PageHeader
        title="标签化确认"
        description="主页面只显示标签状态，编辑和确认进入右侧 Drawer。"
        actions={
          props.analysis ? (
            <Button variant="primary" onClick={() => setDrawerOpen(true)}>
              编辑标签
            </Button>
          ) : null
        }
      />
      {!props.analysis ? (
        <EmptyState
          title="还没有意图解析"
          description="先通过顶部按钮创建项目或解析需求，系统会生成标签草稿。"
          actionLabel="AI 解析需求"
          onAction={() => props.setActiveModal("intent")}
        />
      ) : (
        <>
          <div className="summary tag-summary">
            <span>{props.analysis.content_type}</span>
            <strong>{props.analysis.intent_summary}</strong>
            <small>
              {props.tagSet?.confirmedByUser
                ? `标签 v${props.tagSet.version} 已确认`
                : props.tagSet
                  ? `标签 v${props.tagSet.version} 待确认`
                  : "标签草稿尚未保存"}
            </small>
          </div>

          <div className="tag-summary-grid">
            <div>
              <span>字段</span>
              <strong>{summary.fieldCount}</strong>
            </div>
            <div>
              <span>标签</span>
              <strong>{summary.tagCount}</strong>
            </div>
            <div>
              <span>待补充</span>
              <strong>{summary.missingCount}</strong>
            </div>
          </div>

          {summary.preview.length > 0 ? (
            <div className="tag-preview-grid">
              {summary.preview.map((item) => (
                <div className="tag-category" key={item.category}>
                  <strong>{item.category}</strong>
                  <span>{item.values.length > 0 ? item.values.join(", ") : "待填写"}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="empty-state">暂无标签内容，打开 Drawer 后可以手动添加字段。</p>
          )}

          <div className="action-row">
            <Button onClick={() => setDrawerOpen(true)} disabled={props.loading}>
              打开标签 Drawer
            </Button>
            <Button
              variant="primary"
              onClick={props.actions.compileImagePrompt}
              disabled={props.loading || !props.canCompile}
            >
              编译图片 Prompt
            </Button>
          </div>

          <Drawer
            open={drawerOpen}
            title="标签确认"
            description="编辑标签字段，保存为版本，再确认用于 Prompt 编译。"
            onClose={() => setDrawerOpen(false)}
            footer={
              <>
                <Button onClick={props.actions.saveTagSet} disabled={props.loading}>
                  保存标签
                </Button>
                <Button onClick={props.actions.confirmTagSet} disabled={props.loading || !props.tagSet}>
                  确认标签
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    void props.actions.compileImagePrompt().then(() => setDrawerOpen(false));
                  }}
                  disabled={props.loading || !props.canCompile}
                >
                  编译 Prompt
                </Button>
              </>
            }
          >
            <div className="tag-drawer">
              <div className="summary">
                <span>{props.analysis.content_type}</span>
                <strong>{props.analysis.intent_summary}</strong>
              </div>

              <h3>标签草稿</h3>
              <div className="tag-editor">
                {Object.entries(props.tagDraft).map(([category, values]) => (
                  <label key={category}>
                    {category}
                    <input
                      value={values.join(", ")}
                      onChange={(event) => updateTagDraft(category, event.target.value)}
                    />
                  </label>
                ))}
              </div>

              <AddTagControl onAdd={(category) => props.setTagDraft((current) => ({ ...current, [category]: [] }))} />

              <ContentAssetPicker
                projectType={props.project?.type ?? props.analysis.content_type}
                applyTarget="tag"
                onApply={applyContentItemToTags}
              />
              <p className="status-line">{contentApplyStatus}</p>

              <h3>待补充字段</h3>
              <div className="tag-grid">
                {props.analysis.missing_fields.map((field) => (
                  <button
                    className="tag muted"
                    key={field}
                    type="button"
                    onClick={() => props.setTagDraft((current) => ({ ...current, [field]: current[field] ?? [] }))}
                  >
                    {field}
                  </button>
                ))}
              </div>
            </div>
          </Drawer>
        </>
      )}
    </section>
  );
}

export function CreativeDetailMatrixPanel(props: WorkbenchViewProps) {
  const [activeTab, setActiveTab] = useState<MatrixTab>("core");
  const activeFields = matrixFields[activeTab];
  const detailCount = useMemo(() => countMatrixDetails(props.creativeDetailMatrix), [props.creativeDetailMatrix]);

  function updateDetailLevel(detailLevel: CreativeDetailLevel) {
    props.setCreativeDetailMatrix((current) => ({ ...current, detailLevel }));
  }

  function updateMatrixField(section: MatrixSection, field: string, value: string) {
    props.setCreativeDetailMatrix((current) => ({
      ...current,
      [section]: {
        ...current[section],
        [field]: splitMatrixInput(value)
      }
    }));
  }

  function resetFromTags() {
    props.setCreativeDetailMatrix(buildInitialCreativeDetailMatrix(props.project, props.tagDraft));
  }

  return (
    <section className="panel creative-detail-matrix-panel">
      <PageHeader
        title="创作细节矩阵"
        description="把作品拆成主体、视觉、人物、叙事和负向约束，提升生成表达的细腻度。"
        actions={
          <>
            <Button onClick={resetFromTags} disabled={props.loading}>
              从标签重建
            </Button>
            <Button variant="primary" onClick={props.actions.saveCreativeDetailMatrix} disabled={props.loading || !props.project}>
              保存矩阵
            </Button>
          </>
        }
      />
      {!props.project ? (
        <EmptyState title="未选择项目" description="创建或打开项目后，可以维护该项目的创作细节矩阵。" />
      ) : (
        <>
          <div className="creative-detail-summary">
            <div>
              <span>细腻等级</span>
              <select
                value={props.creativeDetailMatrix.detailLevel}
                onChange={(event) => updateDetailLevel(event.target.value as CreativeDetailLevel)}
              >
                {Object.entries(detailLevelLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span>已填写维度</span>
              <strong>{detailCount}</strong>
            </div>
            <div>
              <span>当前分区</span>
              <strong>{matrixTabItems.find((item) => item.id === activeTab)?.label}</strong>
            </div>
          </div>

          <SubTabs
            ariaLabel="创作细节矩阵分区"
            items={matrixTabItems.map((item) => ({
              id: item.id,
              label: item.label,
              description: item.description,
              count: countTabDetails(props.creativeDetailMatrix, item.id)
            }))}
            activeId={activeTab}
            onChange={setActiveTab}
          />

          <div className="creative-detail-field-grid">
            {activeFields.map((field) => (
              <label key={`${field.section}.${field.field}`}>
                {field.label}
                <textarea
                  value={joinMatrixValues(readMatrixValues(props.creativeDetailMatrix, field.section, field.field))}
                  onChange={(event) => updateMatrixField(field.section, field.field, event.target.value)}
                />
              </label>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function tagFieldForContentItem(item: ContentItemDto, contentType: "image" | "video" | "short_drama") {
  if (item.type === "negative_constraint") return "constraints";
  if (item.type === "character_archetype" || item.type === "profession" || item.type === "makeup" || item.type === "outfit") {
    return contentType === "image" ? "subject" : "character_visuals";
  }
  if (item.type === "expression" || item.type === "pose") {
    return contentType === "image" ? "subject" : "micro_actions";
  }
  if (item.type === "prop") return "props";
  return item.type;
}

function tagValueForContentItem(item: ContentItemDto) {
  return item.promptEn?.trim() || item.nameEn?.trim() || item.promptZh.trim() || item.nameZh;
}

function appendUnique(values: string[], value: string) {
  return values.includes(value) ? values : [...values, value];
}

function readMatrixValues(matrix: CreativeDetailMatrix, section: MatrixSection, field: string) {
  const value = matrix[section][field as keyof (typeof matrix)[typeof section]];
  return Array.isArray(value) ? value : [];
}

function countTabDetails(matrix: CreativeDetailMatrix, tab: MatrixTab) {
  return matrixFields[tab].reduce((sum, field) => sum + readMatrixValues(matrix, field.section, field.field).length, 0);
}

function countMatrixDetails(matrix: CreativeDetailMatrix) {
  return matrixTabItems.reduce((sum, tab) => sum + countTabDetails(matrix, tab.id), 0);
}

export function PromptEditorPanel(props: WorkbenchViewProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const hasEditorDraft =
    Boolean(props.promptArtifact) ||
    Boolean(props.promptEditorPositive.trim()) ||
    Boolean(props.promptEditorNegative.trim()) ||
    props.promptEditorParametersText.trim() !== "{}";

  useEffect(() => {
    if (window.sessionStorage.getItem("rdgcsOpenPromptDrawer") !== "true") return;
    window.sessionStorage.removeItem("rdgcsOpenPromptDrawer");
    setDrawerOpen(true);
  }, []);

  return (
    <section className="panel preview-panel">
      <PageHeader
        title="图片 Prompt"
        description="主页面展示当前版本和生成入口，编辑内容进入 Drawer。"
        actions={
          <Button onClick={props.actions.refreshProjectHistory} disabled={props.loading || !props.project}>
            刷新历史
          </Button>
        }
      />
      {hasEditorDraft ? (
        <>
          <div className="prompt-summary">
            <div className="prompt-meta">
              <span>{props.promptArtifact ? `v${props.promptArtifact.version}` : "编辑草稿"}</span>
              <span>
                {props.promptArtifact?.targetProvider ?? "provider"} / {props.promptArtifact?.targetModel ?? "model"}
              </span>
            </div>
            <p className="prompt-preview-text">
              {props.promptArtifact?.positivePrompt ?? props.promptEditorPositive ?? "当前 Prompt 暂无内容。"}
            </p>
          </div>

          <div className="action-row">
            <Button onClick={() => setDrawerOpen(true)}>
              编辑 Prompt
            </Button>
            <Button onClick={() => props.actions.generateImage("image_draft", "draft")} disabled={props.loading}>
              生成草图/意向图
            </Button>
            <Button variant="primary" onClick={() => props.actions.generateImage("image", "final")} disabled={props.loading}>
              生成高清图
            </Button>
          </div>

          <DirectionCardsPanel {...props} />

          <Drawer
            open={drawerOpen}
            title="Prompt 编辑"
            description="编辑后会派生为新的 Prompt 版本，不覆盖历史版本。"
            onClose={() => setDrawerOpen(false)}
            footer={
              <>
                <Button
                  onClick={() => {
                    void props.actions.saveEditedPromptVersion().then(() => setDrawerOpen(false));
                  }}
                  disabled={props.loading || !props.promptEditorPositive.trim()}
                >
                  保存为新版本
                </Button>
                <Button variant="primary" onClick={() => props.actions.generateImage("image_draft", "draft")} disabled={props.loading}>
                  生成草图
                </Button>
              </>
            }
          >
            {props.promptArtifact ? (
              <CreativeLineagePanel
                projectId={props.promptArtifact.projectId ?? props.project?.id}
                focus={{
                  id: props.promptArtifact.id,
                  type: "prompt_artifact",
                  label: props.promptArtifact.title ?? `Prompt v${props.promptArtifact.version}`
                }}
                title="Prompt 来源链路"
                emptyDescription="编译、生成、审稿或改稿后，会显示当前 Prompt 的来源和后续任务。"
                className="panel-detail-section"
              />
            ) : null}
            <div className="drawer-prompt-editor">
              <label>
                版本标题
                <input value={props.promptEditTitle} onChange={(event) => props.setPromptEditTitle(event.target.value)} />
              </label>

              <label>
                Positive Prompt
                <textarea
                  value={props.promptEditorPositive}
                  onChange={(event) => props.setPromptEditorPositive(event.target.value)}
                />
              </label>

              <label>
                Negative Prompt
                <textarea
                  value={props.promptEditorNegative}
                  onChange={(event) => props.setPromptEditorNegative(event.target.value)}
                />
              </label>

              <label>
                Parameters JSON
                <textarea
                  className="parameters-editor"
                  value={props.promptEditorParametersText}
                  onChange={(event) => props.setPromptEditorParametersText(event.target.value)}
                />
              </label>

              <label className="refine-control">
                编辑摘要
                <input value={props.promptEditSummary} onChange={(event) => props.setPromptEditSummary(event.target.value)} />
              </label>
            </div>
          </Drawer>
        </>
      ) : (
        <EmptyState
          title="还没有图片 Prompt"
          description="先保存并确认标签，然后编译图片 Prompt。"
          actionLabel="前往标签确认"
          onAction={() => props.setActiveView("image")}
        />
      )}
    </section>
  );
}

function DirectionCardsPanel(props: WorkbenchViewProps) {
  const [rawInput, setRawInput] = useState("少妇的风情");
  const [cards, setCards] = useState<ImageDirectionCardDto[]>([]);
  const [status, setStatus] = useState("等待预览");
  const [busy, setBusy] = useState(false);

  async function previewCards() {
    if (!props.project || !rawInput.trim()) return;
    setBusy(true);
    setStatus("正在拆分语义维度...");
    try {
      const response = await postJson<{ cards: ImageDirectionCardDto[] }>(
        `/api/projects/${props.project.id}/images/direction-cards/preview`,
        {
          rawInput: rawInput.trim(),
          count: 16,
          targetProvider: props.draftImageRoute?.providerKey,
          targetModel: props.draftImageRoute?.modelKey
        }
      );
      setCards(response.cards);
      setStatus(`已生成 ${response.cards.length} 个方向卡，可继续批量生成草图`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "方向卡预览失败");
    } finally {
      setBusy(false);
    }
  }

  async function generateCards() {
    if (!props.project || !rawInput.trim()) return;
    setBusy(true);
    setStatus("正在创建16宫格草图任务...");
    try {
      const response = await postJson<{
        batch: { id: string; name: string; totalJobs: number; estimatedReadyAt?: string };
        cards: ImageDirectionCardDto[];
      }>(`/api/projects/${props.project.id}/images/direction-cards/generate`, {
        rawInput: rawInput.trim(),
        count: 16,
        route: "image_draft",
        mode: "draft",
        size: "1024x1024",
        quality: "low",
        priority: 80,
        maxAttempts: 1
      });
      setCards(response.cards);
      setStatus(`已入队 ${response.batch.totalJobs} 张方向草图，稍后可在任务列表和草稿箱查看`);
      await props.actions.refreshProjectHistory();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "方向卡草图入队失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="direction-card-panel">
      <div className="direction-card-head">
        <div>
          <h3>16宫格方向卡</h3>
          <p>把短需求拆成 16 组成人审美向的维度组合，每张草图都会绑定自己的标签和 Prompt。</p>
        </div>
        <span>{cards.length || 16} 方向</span>
      </div>
      <div className="direction-card-controls">
        <input value={rawInput} onChange={(event) => setRawInput(event.target.value)} placeholder="输入短需求" />
        <Button onClick={previewCards} disabled={props.loading || busy || !props.project || !rawInput.trim()}>
          预览方向
        </Button>
        <Button variant="primary" onClick={generateCards} disabled={props.loading || busy || !props.project || !rawInput.trim()}>
          生成16张草图
        </Button>
      </div>
      <p className="status-line">{status}</p>
      {cards.length > 0 ? (
        <div className="direction-card-grid">
          {cards.map((card) => (
            <article className="direction-card" key={card.cardId}>
              <strong>{card.title}</strong>
              <p>{card.summary}</p>
              <dl>
                {Object.entries(card.dimensions).map(([key, value]) => (
                  <div key={key}>
                    <dt>{directionDimensionLabel(key)}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function directionDimensionLabel(key: string) {
  const labels: Record<string, string> = {
    age: "年龄",
    bodyType: "体型",
    hair: "发型",
    expression: "表情",
    posture: "姿态",
    wardrobe: "衣着",
    scene: "场景",
    style: "风格"
  };
  return labels[key] ?? key;
}
