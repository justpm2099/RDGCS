import { useEffect, useMemo, useState, type ReactNode } from "react";

import { getJson, patchJson, postJson } from "../api/http";
import { Button, Drawer, EmptyState, Modal, PageHeader, StatusBadge, SubTabs } from "../components/ui";
import type { PromptArtifactDto, PromptTemplateDto, TagSetDto, TagTemplateDto, WorkbenchViewProps } from "../types";

type TemplateKind = "prompt" | "tag";
type TemplateSubTab = "templates" | "pipeline";

type LibraryResponse = {
  prompts: PromptTemplateDto[];
  tagTemplates: TagTemplateDto[];
};

type SelectedTemplate =
  | { kind: "prompt"; item: PromptTemplateDto }
  | { kind: "tag"; item: TagTemplateDto }
  | null;

type PromptTemplateForm = {
  templateKey: string;
  name: string;
  category: string;
  description: string;
  templateBody: string;
  variablesSchemaText: string;
  outputSchemaText: string;
  enabled: boolean;
};

type TagTemplateForm = {
  templateKey: string;
  name: string;
  contentType: "image" | "video" | "short_drama";
  tagsText: string;
  dimensionsText: string;
  enabled: boolean;
};

export function TemplateLibraryView(props: WorkbenchViewProps) {
  const [prompts, setPrompts] = useState<PromptTemplateDto[]>([]);
  const [tagTemplates, setTagTemplates] = useState<TagTemplateDto[]>([]);
  const [selected, setSelected] = useState<SelectedTemplate>(null);
  const [editing, setEditing] = useState<SelectedTemplate | { kind: TemplateKind; item: null }>(null);
  const [promptForm, setPromptForm] = useState<PromptTemplateForm>(emptyPromptForm());
  const [tagForm, setTagForm] = useState<TagTemplateForm>(emptyTagForm());
  const [status, setStatus] = useState("正在读取模板库...");
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<TemplateSubTab>("templates");

  const videoTemplates = useMemo(
    () => tagTemplates.filter((template) => template.contentType === "video" || template.contentType === "short_drama"),
    [tagTemplates]
  );
  const activePromptCount = prompts.filter((template) => template.enabled).length;
  const activeTagCount = tagTemplates.filter((template) => template.enabled).length;

  useEffect(() => {
    void loadTemplates();
  }, []);

  async function loadTemplates() {
    setBusy(true);
    try {
      const response = await getJson<LibraryResponse>("/api/libraries/templates?includeDisabled=true");
      setPrompts(response.prompts);
      setTagTemplates(response.tagTemplates);
      setStatus("模板库已加载");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "模板库读取失败");
    } finally {
      setBusy(false);
    }
  }

  function openCreate(kind: TemplateKind) {
    setEditing({ kind, item: null });
    setPromptForm(emptyPromptForm());
    setTagForm(emptyTagForm());
  }

  function openEdit(template: SelectedTemplate) {
    if (!template) return;
    setEditing(template);
    if (template.kind === "prompt") setPromptForm(promptFormFromTemplate(template.item));
    if (template.kind === "tag") setTagForm(tagFormFromTemplate(template.item));
  }

  async function savePromptTemplate() {
    setBusy(true);
    try {
      const payload = {
        templateKey: promptForm.templateKey.trim(),
        name: promptForm.name.trim(),
        category: promptForm.category.trim() || "image",
        description: promptForm.description.trim(),
        templateBody: promptForm.templateBody,
        variablesSchema: parseJsonObject(promptForm.variablesSchemaText, "Variables Schema"),
        outputSchema: parseJsonObject(promptForm.outputSchemaText, "Output Schema"),
        enabled: promptForm.enabled
      };
      const editingPrompt = editing?.kind === "prompt" ? editing.item : null;
      const response = editingPrompt
        ? await patchJson<{ promptTemplate: PromptTemplateDto }>(
            `/api/libraries/templates/prompts/${editingPrompt.id}`,
            payload
          )
        : await postJson<{ promptTemplate: PromptTemplateDto }>("/api/libraries/templates/prompts", payload);
      setPrompts((current) => upsertTemplate(current, response.promptTemplate));
      setSelected({ kind: "prompt", item: response.promptTemplate });
      setEditing(null);
      setStatus(editingPrompt ? "Prompt 模板已更新" : "Prompt 模板已创建");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Prompt 模板保存失败");
    } finally {
      setBusy(false);
    }
  }

  async function saveTagTemplate() {
    setBusy(true);
    try {
      const payload = {
        templateKey: tagForm.templateKey.trim(),
        name: tagForm.name.trim(),
        contentType: tagForm.contentType,
        tags: parseTagMap(tagForm.tagsText),
        dimensions: parseJsonObject(tagForm.dimensionsText, "Dimensions"),
        enabled: tagForm.enabled
      };
      const editingTag = editing?.kind === "tag" ? editing.item : null;
      const response = editingTag
        ? await patchJson<{ tagTemplate: TagTemplateDto }>(`/api/libraries/templates/tags/${editingTag.id}`, payload)
        : await postJson<{ tagTemplate: TagTemplateDto }>("/api/libraries/templates/tags", payload);
      setTagTemplates((current) => upsertTemplate(current, response.tagTemplate));
      setSelected({ kind: "tag", item: response.tagTemplate });
      setEditing(null);
      setStatus(editingTag ? "标签模板已更新" : "标签模板已创建");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "标签模板保存失败");
    } finally {
      setBusy(false);
    }
  }

  async function togglePromptTemplate(template: PromptTemplateDto) {
    setBusy(true);
    try {
      const response = await patchJson<{ promptTemplate: PromptTemplateDto }>(
        `/api/libraries/templates/prompts/${template.id}`,
        { enabled: !template.enabled }
      );
      setPrompts((current) => upsertTemplate(current, response.promptTemplate));
      setSelected({ kind: "prompt", item: response.promptTemplate });
      setStatus(response.promptTemplate.enabled ? "Prompt 模板已启用" : "Prompt 模板已禁用");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Prompt 模板状态更新失败");
    } finally {
      setBusy(false);
    }
  }

  async function toggleTagTemplate(template: TagTemplateDto) {
    setBusy(true);
    try {
      const response = await patchJson<{ tagTemplate: TagTemplateDto }>(
        `/api/libraries/templates/tags/${template.id}`,
        { enabled: !template.enabled }
      );
      setTagTemplates((current) => upsertTemplate(current, response.tagTemplate));
      setSelected({ kind: "tag", item: response.tagTemplate });
      setStatus(response.tagTemplate.enabled ? "标签模板已启用" : "标签模板已禁用");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "标签模板状态更新失败");
    } finally {
      setBusy(false);
    }
  }

  async function applyTagTemplate(template: TagTemplateDto) {
    if (!props.project) {
      setStatus("请先创建或打开项目");
      return;
    }
    setBusy(true);
    try {
      const response = await postJson<{ tagTemplate: TagTemplateDto; tagSet: TagSetDto }>(
        `/api/projects/${props.project.id}/templates/tags/${template.id}/apply`,
        {
          baseTagSetId: props.tagSet?.id,
          mergeStrategy: props.tagSet ? "merge" : "replace",
          name: `${template.name} applied`,
          confirmedByUser: false
        }
      );
      props.setTagSet(response.tagSet);
      props.setTagDraft(response.tagSet.tags);
      props.setActiveView("image");
      setSelected({ kind: "tag", item: response.tagTemplate });
      setStatus(`已套用标签模板：${template.name}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "标签模板套用失败");
    } finally {
      setBusy(false);
    }
  }

  async function applyPromptTemplate(template: PromptTemplateDto) {
    if (!props.project) {
      setStatus("请先创建或打开项目");
      return;
    }
    setBusy(true);
    try {
      const response = await postJson<{ promptTemplate: PromptTemplateDto; promptArtifact: PromptArtifactDto }>(
        `/api/projects/${props.project.id}/templates/prompts/${template.id}/apply`,
        {
          tagSetId: props.tagSet?.id,
          title: `${template.name} applied`,
          variables: buildPromptVariables(props)
        }
      );
      props.setPromptArtifact(response.promptArtifact);
      await props.actions.refreshProjectHistory();
      props.setActiveView("image");
      setSelected({ kind: "prompt", item: response.promptTemplate });
      setStatus(`已套用 Prompt 模板：${template.name}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Prompt 模板套用失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="view-stack">
      <section className="panel">
        <PageHeader
          title="模板库"
          description="维护标签模板和 Prompt 模板，并把启用模板套用到当前项目。"
          actions={
            <>
              <Button onClick={() => openCreate("tag")} disabled={busy}>
                新建标签模板
              </Button>
              <Button variant="primary" onClick={() => openCreate("prompt")} disabled={busy}>
                新建 Prompt 模板
              </Button>
              <Button onClick={loadTemplates} disabled={busy}>
                刷新模板
              </Button>
            </>
          }
        />

        <div className="template-library-summary">
          <TemplateMetric label="Prompt 模板" value={`${activePromptCount}/${prompts.length}`} />
          <TemplateMetric label="标签模板" value={`${activeTagCount}/${tagTemplates.length}`} />
          <TemplateMetric label="当前项目" value={props.project?.type ?? "未选择"} />
          <TemplateMetric label="状态" value={status} />
        </div>

        <SubTabs<TemplateSubTab>
          ariaLabel="模板库分区"
          activeId={activeTab}
          onChange={setActiveTab}
          items={[
            { id: "templates", label: "模板管理", description: "Prompt/标签模板 CRUD 与套用", count: prompts.length + tagTemplates.length },
            { id: "pipeline", label: "视频短剧骨架", description: "视频和短剧模板能力概览", count: videoTemplates.length }
          ]}
        />

        {activeTab === "templates" ? (
          <div className="subtab-panel-stack">
            {prompts.length > 0 || tagTemplates.length > 0 ? (
              <div className="library-columns">
                <TemplateColumn
                  title="Prompt 模板"
                  description="用于生成或派生 Prompt artifact。image 类型可套用到当前图片项目。"
                  items={prompts}
                  render={(template) => (
                    <PromptTemplateCard
                      template={template}
                      canApply={canApplyPromptTemplate(template, props)}
                      busy={busy}
                      onSelect={() => setSelected({ kind: "prompt", item: template })}
                      onEdit={() => openEdit({ kind: "prompt", item: template })}
                      onToggle={() => togglePromptTemplate(template)}
                      onApply={() => applyPromptTemplate(template)}
                    />
                  )}
                />
                <TemplateColumn
                  title="标签模板"
                  description="用于快速创建当前项目的标签版本，支持 merge 到现有 Tag Set。"
                  items={tagTemplates}
                  render={(template) => (
                    <TagTemplateCard
                      template={template}
                      canApply={canApplyTagTemplate(template, props)}
                      busy={busy}
                      onSelect={() => setSelected({ kind: "tag", item: template })}
                      onEdit={() => openEdit({ kind: "tag", item: template })}
                      onToggle={() => toggleTagTemplate(template)}
                      onApply={() => applyTagTemplate(template)}
                    />
                  )}
                />
              </div>
            ) : (
              <EmptyState title="暂无模板" description={status} />
            )}
          </div>
        ) : (
          <div className="pipeline-skeleton subtab-panel-stack">
            <div>
              <span>Video Prompt Compiler</span>
              <strong>镜头表 / 首尾帧 / 微动作 / 运镜 / 时长</strong>
            </div>
            <div>
              <span>短剧拆解</span>
              <strong>小说导入 / 角色 / 场景 / 剧本 / 分镜 / 视频 Prompt Pack</strong>
            </div>
            <div>
              <span>可用模板</span>
              <strong>{videoTemplates.filter((template) => template.enabled).length} 个 video/short_drama 标签模板</strong>
            </div>
          </div>
        )}
      </section>

      <TemplateDetailDrawer
        selected={selected}
        projectType={props.project?.type ?? null}
        canApply={
          selected?.kind === "prompt"
            ? canApplyPromptTemplate(selected.item, props)
            : selected?.kind === "tag"
              ? canApplyTagTemplate(selected.item, props)
              : false
        }
        busy={busy}
        onClose={() => setSelected(null)}
        onEdit={() => openEdit(selected)}
        onToggle={() => {
          if (selected?.kind === "prompt") void togglePromptTemplate(selected.item);
          if (selected?.kind === "tag") void toggleTagTemplate(selected.item);
        }}
        onApply={() => {
          if (selected?.kind === "prompt") void applyPromptTemplate(selected.item);
          if (selected?.kind === "tag") void applyTagTemplate(selected.item);
        }}
      />

      <TemplateEditModal
        editing={editing}
        busy={busy}
        promptForm={promptForm}
        tagForm={tagForm}
        setPromptForm={setPromptForm}
        setTagForm={setTagForm}
        onClose={() => setEditing(null)}
        onSavePrompt={savePromptTemplate}
        onSaveTag={saveTagTemplate}
      />
    </div>
  );
}

function TemplateColumn<T>(props: {
  title: string;
  description: string;
  items: T[];
  render: (item: T) => ReactNode;
}) {
  return (
    <div>
      <div className="template-column-heading">
        <h3>{props.title}</h3>
        <p>{props.description}</p>
      </div>
      <div className="library-grid">{props.items.map(props.render)}</div>
    </div>
  );
}

function PromptTemplateCard(props: {
  template: PromptTemplateDto;
  canApply: boolean;
  busy: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onToggle: () => void;
  onApply: () => void;
}) {
  return (
    <article className={`library-card template-card ${props.template.enabled ? "active" : "disabled"}`}>
      <div className="template-card-header">
        <span>{props.template.category}</span>
        <StatusBadge status={props.template.enabled ? "active" : "archived"} label={props.template.enabled ? "启用" : "禁用"} />
      </div>
      <strong>{props.template.name}</strong>
      <p>{props.template.description}</p>
      <small>{props.template.templateKey} · v{props.template.currentVersion}</small>
      <div className="template-card-actions">
        <Button onClick={props.onSelect}>详情</Button>
        <Button onClick={props.onEdit} disabled={props.busy}>
          编辑
        </Button>
        <Button onClick={props.onToggle} disabled={props.busy}>
          {props.template.enabled ? "禁用" : "启用"}
        </Button>
        <Button variant="primary" onClick={props.onApply} disabled={props.busy || !props.canApply}>
          套用
        </Button>
      </div>
    </article>
  );
}

function TagTemplateCard(props: {
  template: TagTemplateDto;
  canApply: boolean;
  busy: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onToggle: () => void;
  onApply: () => void;
}) {
  return (
    <article className={`library-card template-card ${props.template.enabled ? "active" : "disabled"}`}>
      <div className="template-card-header">
        <span>{props.template.contentType}</span>
        <StatusBadge status={props.template.enabled ? "active" : "archived"} label={props.template.enabled ? "启用" : "禁用"} />
      </div>
      <strong>{props.template.name}</strong>
      <p>{Object.keys(props.template.tags).join(" / ") || "暂无字段"}</p>
      <small>{props.template.templateKey}</small>
      <div className="template-card-actions">
        <Button onClick={props.onSelect}>详情</Button>
        <Button onClick={props.onEdit} disabled={props.busy}>
          编辑
        </Button>
        <Button onClick={props.onToggle} disabled={props.busy}>
          {props.template.enabled ? "禁用" : "启用"}
        </Button>
        <Button variant="primary" onClick={props.onApply} disabled={props.busy || !props.canApply}>
          套用
        </Button>
      </div>
    </article>
  );
}

function TemplateDetailDrawer(props: {
  selected: SelectedTemplate;
  projectType: string | null;
  canApply: boolean;
  busy: boolean;
  onClose: () => void;
  onEdit: () => void;
  onToggle: () => void;
  onApply: () => void;
}) {
  const selected = props.selected;
  return (
    <Drawer
      open={Boolean(selected)}
      title={selected ? selected.item.name : "模板详情"}
      description={selected ? `${selected.kind === "prompt" ? "Prompt" : "Tag"} Template · 当前项目 ${props.projectType ?? "未选择"}` : undefined}
      onClose={props.onClose}
      footer={
        selected ? (
          <>
            <Button onClick={props.onEdit} disabled={props.busy}>
              编辑模板
            </Button>
            <Button onClick={props.onToggle} disabled={props.busy}>
              {selected.item.enabled ? "禁用模板" : "启用模板"}
            </Button>
            <Button variant="primary" onClick={props.onApply} disabled={props.busy || !props.canApply}>
              套用到当前项目
            </Button>
          </>
        ) : null
      }
    >
      {selected ? (
        <div className="template-detail">
          <section className="panel-detail-section">
            <h3>基础信息</h3>
            <DetailRow label="Key" value={selected.item.templateKey} />
            <DetailRow label="状态" value={selected.item.enabled ? "启用" : "禁用"} />
            {"category" in selected.item ? <DetailRow label="分类" value={selected.item.category} /> : null}
            {"contentType" in selected.item ? <DetailRow label="内容类型" value={selected.item.contentType} /> : null}
            <DetailRow label="更新时间" value={selected.item.updatedAt} />
          </section>

          {selected.kind === "prompt" ? (
            <section className="panel-detail-section">
              <h3>Prompt Body</h3>
              <pre className="panel-prompt-preview">{selected.item.templateBody}</pre>
              <h3>Variables Schema</h3>
              <pre className="panel-prompt-preview">{JSON.stringify(selected.item.variablesSchema, null, 2)}</pre>
            </section>
          ) : (
            <section className="panel-detail-section">
              <h3>Tags</h3>
              <pre className="panel-prompt-preview">{JSON.stringify(selected.item.tags, null, 2)}</pre>
              <h3>Dimensions</h3>
              <pre className="panel-prompt-preview">{JSON.stringify(selected.item.dimensions, null, 2)}</pre>
            </section>
          )}
        </div>
      ) : null}
    </Drawer>
  );
}

function TemplateEditModal(props: {
  editing: SelectedTemplate | { kind: TemplateKind; item: null };
  busy: boolean;
  promptForm: PromptTemplateForm;
  tagForm: TagTemplateForm;
  setPromptForm: (form: PromptTemplateForm) => void;
  setTagForm: (form: TagTemplateForm) => void;
  onClose: () => void;
  onSavePrompt: () => Promise<void>;
  onSaveTag: () => Promise<void>;
}) {
  if (!props.editing) return null;
  const isPrompt = props.editing.kind === "prompt";

  return (
    <Modal
      title={props.editing.item ? "编辑模板" : isPrompt ? "新建 Prompt 模板" : "新建标签模板"}
      description={isPrompt ? "维护 Prompt 模板正文、变量 schema 和启用状态。" : "维护标签字段模板和启用状态。"}
      onClose={props.onClose}
      footer={
        <>
          <Button onClick={props.onClose} disabled={props.busy}>
            取消
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              void (isPrompt ? props.onSavePrompt() : props.onSaveTag());
            }}
            disabled={props.busy}
          >
            保存模板
          </Button>
        </>
      }
    >
      {isPrompt ? (
        <PromptTemplateFormView form={props.promptForm} onChange={props.setPromptForm} />
      ) : (
        <TagTemplateFormView form={props.tagForm} onChange={props.setTagForm} />
      )}
    </Modal>
  );
}

function PromptTemplateFormView(props: { form: PromptTemplateForm; onChange: (form: PromptTemplateForm) => void }) {
  const update = <Key extends keyof PromptTemplateForm>(key: Key, value: PromptTemplateForm[Key]) => {
    props.onChange({ ...props.form, [key]: value });
  };
  return (
    <div className="template-form">
      <label>
        Template Key
        <input value={props.form.templateKey} onChange={(event) => update("templateKey", event.target.value)} />
      </label>
      <label>
        名称
        <input value={props.form.name} onChange={(event) => update("name", event.target.value)} />
      </label>
      <label>
        分类
        <select value={props.form.category} onChange={(event) => update("category", event.target.value)}>
          <option value="image">image</option>
          <option value="intent">intent</option>
          <option value="video">video</option>
          <option value="short_drama">short_drama</option>
        </select>
      </label>
      <label className="checkbox-label">
        <input type="checkbox" checked={props.form.enabled} onChange={(event) => update("enabled", event.target.checked)} />
        启用
      </label>
      <label>
        描述
        <input value={props.form.description} onChange={(event) => update("description", event.target.value)} />
      </label>
      <label>
        Template Body
        <textarea value={props.form.templateBody} onChange={(event) => update("templateBody", event.target.value)} />
      </label>
      <label>
        Variables Schema JSON
        <textarea value={props.form.variablesSchemaText} onChange={(event) => update("variablesSchemaText", event.target.value)} />
      </label>
      <label>
        Output Schema JSON
        <textarea value={props.form.outputSchemaText} onChange={(event) => update("outputSchemaText", event.target.value)} />
      </label>
    </div>
  );
}

function TagTemplateFormView(props: { form: TagTemplateForm; onChange: (form: TagTemplateForm) => void }) {
  const update = <Key extends keyof TagTemplateForm>(key: Key, value: TagTemplateForm[Key]) => {
    props.onChange({ ...props.form, [key]: value });
  };
  return (
    <div className="template-form">
      <label>
        Template Key
        <input value={props.form.templateKey} onChange={(event) => update("templateKey", event.target.value)} />
      </label>
      <label>
        名称
        <input value={props.form.name} onChange={(event) => update("name", event.target.value)} />
      </label>
      <label>
        内容类型
        <select
          value={props.form.contentType}
          onChange={(event) => update("contentType", event.target.value as TagTemplateForm["contentType"])}
        >
          <option value="image">image</option>
          <option value="video">video</option>
          <option value="short_drama">short_drama</option>
        </select>
      </label>
      <label className="checkbox-label">
        <input type="checkbox" checked={props.form.enabled} onChange={(event) => update("enabled", event.target.checked)} />
        启用
      </label>
      <label>
        Tags JSON
        <textarea value={props.form.tagsText} onChange={(event) => update("tagsText", event.target.value)} />
      </label>
      <label>
        Dimensions JSON
        <textarea value={props.form.dimensionsText} onChange={(event) => update("dimensionsText", event.target.value)} />
      </label>
    </div>
  );
}

function TemplateMetric(props: { label: string; value: string }) {
  return (
    <div>
      <span>{props.label}</span>
      <strong>{props.value}</strong>
    </div>
  );
}

function DetailRow(props: { label: string; value: string }) {
  return (
    <div className="panel-detail-row">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
    </div>
  );
}

function emptyPromptForm(): PromptTemplateForm {
  return {
    templateKey: `image_prompt_template_${Date.now()}`,
    name: "图片 Prompt 模板",
    category: "image",
    description: "",
    templateBody: "Create an image for {{projectTitle}} with {{subject}}, {{style}}, {{lighting}}.",
    variablesSchemaText: "{}",
    outputSchemaText: "{}",
    enabled: true
  };
}

function emptyTagForm(): TagTemplateForm {
  return {
    templateKey: `image_tag_template_${Date.now()}`,
    name: "图片标签模板",
    contentType: "image",
    tagsText: JSON.stringify({ subject: [], scene: [], style: [], lighting: [], constraints: ["no watermark"] }, null, 2),
    dimensionsText: "{}",
    enabled: true
  };
}

function promptFormFromTemplate(template: PromptTemplateDto): PromptTemplateForm {
  return {
    templateKey: template.templateKey,
    name: template.name,
    category: template.category,
    description: template.description,
    templateBody: template.templateBody,
    variablesSchemaText: JSON.stringify(template.variablesSchema, null, 2),
    outputSchemaText: JSON.stringify(template.outputSchema, null, 2),
    enabled: template.enabled
  };
}

function tagFormFromTemplate(template: TagTemplateDto): TagTemplateForm {
  return {
    templateKey: template.templateKey,
    name: template.name,
    contentType: template.contentType,
    tagsText: JSON.stringify(template.tags, null, 2),
    dimensionsText: JSON.stringify(template.dimensions, null, 2),
    enabled: template.enabled
  };
}

function parseJsonObject(text: string, label: string): Record<string, unknown> {
  const parsed = JSON.parse(text || "{}");
  if (!isRecord(parsed)) throw new Error(`${label} 必须是 JSON object`);
  return parsed;
}

function parseTagMap(text: string): Record<string, string[]> {
  const parsed = parseJsonObject(text, "Tags");
  const tags: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(parsed)) {
    tags[key] = Array.isArray(value) ? value.map(String) : [];
  }
  return tags;
}

function upsertTemplate<T extends { id: string }>(items: T[], next: T) {
  const exists = items.some((item) => item.id === next.id);
  return exists ? items.map((item) => (item.id === next.id ? next : item)) : [next, ...items];
}

function canApplyTagTemplate(template: TagTemplateDto, props: WorkbenchViewProps) {
  return Boolean(props.project && template.enabled && props.project.type === template.contentType);
}

function canApplyPromptTemplate(template: PromptTemplateDto, props: WorkbenchViewProps) {
  return Boolean(props.project && template.enabled && props.project.type === "image" && template.category === "image");
}

function buildPromptVariables(props: WorkbenchViewProps) {
  const flattenedTags = Object.fromEntries(
    Object.entries(props.tagDraft).map(([key, value]) => [key, value.join(", ")])
  );
  return {
    projectTitle: props.project?.title ?? "",
    tagSetVersion: props.tagSet?.version ?? "",
    ...flattenedTags
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
