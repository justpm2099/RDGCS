import { useMemo, useState } from "react";

import { postJson } from "../../api/http";
import { AddTagControl, Button, Drawer, EmptyState, PageHeader } from "../../components/ui";
import { ContentAssetPicker } from "../content/ContentAssetPicker";
import type { ContentItemDto, WorkbenchViewProps } from "../../types";
import { buildImageGenerationStatusSummary, buildImageWorkflowSteps, summarizeTagDraft } from "./mappers";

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

export function PromptEditorPanel(props: WorkbenchViewProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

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
      {props.promptArtifact ? (
        <>
          <div className="prompt-summary">
            <div className="prompt-meta">
              <span>v{props.promptArtifact.version}</span>
              <span>
                {props.promptArtifact.targetProvider ?? "provider"} / {props.promptArtifact.targetModel ?? "model"}
              </span>
            </div>
            <p className="prompt-preview-text">{props.promptArtifact.positivePrompt ?? "当前 Prompt 暂无内容。"}</p>
          </div>

          <div className="action-row">
            <Button onClick={() => setDrawerOpen(true)} disabled={props.loading}>
              编辑 Prompt
            </Button>
            <Button onClick={() => props.actions.generateImage("image_draft", "draft")} disabled={props.loading}>
              生成草图/意向图
            </Button>
            <Button variant="primary" onClick={() => props.actions.generateImage("image", "final")} disabled={props.loading}>
              生成高清图
            </Button>
          </div>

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
