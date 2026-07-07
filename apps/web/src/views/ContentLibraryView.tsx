import { useEffect, useMemo, useState } from "react";

import { getJson, patchJson, postJson } from "../api/http";
import { Button, Drawer, EmptyState, Modal, PageHeader, StatusBadge, SubTabs } from "../components/ui";
import type { ContentItemDto, ContentItemType, ContentPackDto, WorkbenchViewProps } from "../types";
import { formatDateTime } from "../utils";

type ContentTab = "items" | "packs";
type ContentTypeFilter = "all" | ContentItemType;
type PackFilter = "all" | string;
type ContentContentTypeFilter = "all" | "image" | "video" | "short_drama";
type RiskFilter = "all" | "safe" | "review" | "blocked";
type EnabledFilter = "enabled" | "all" | "disabled";
type ImportSourceMode = "paste" | "file" | "github";
type ImportStep = "source" | "mapping" | "preview";

type ImportDraftItem = {
  localId: string;
  itemKey: string;
  type: ContentItemType;
  nameZh: string;
  nameEn: string;
  promptZh: string;
  promptEn: string;
  tags: string[];
  duplicate: boolean;
  raw: string;
};

type ImportFormState = {
  step: ImportStep;
  mode: ImportSourceMode;
  fileName: string;
  githubUrl: string;
  rawText: string;
  packKey: string;
  packName: string;
  description: string;
  license: string;
  language: string;
  defaultType: ContentItemType;
  applicableContentTypes: Array<"image" | "video" | "short_drama">;
};

type ContentSeedResponse = {
  packs: ContentPackDto[];
  items: ContentItemDto[];
  typeCounts: Record<string, number>;
};

const contentTypeOptions: Array<{ id: ContentTypeFilter; label: string }> = [
  { id: "all", label: "全部类型" },
  { id: "scene", label: "场景" },
  { id: "character_archetype", label: "角色原型" },
  { id: "profession", label: "职业/身份" },
  { id: "expression", label: "微表情" },
  { id: "pose", label: "动作/姿态" },
  { id: "makeup", label: "妆造" },
  { id: "outfit", label: "服装" },
  { id: "prop", label: "道具" },
  { id: "lighting", label: "灯光" },
  { id: "camera", label: "镜头" },
  { id: "composition", label: "构图" },
  { id: "mood", label: "情绪氛围" },
  { id: "style", label: "风格" },
  { id: "negative_constraint", label: "负面约束" }
];

const contentTypeLabels = Object.fromEntries(contentTypeOptions.map((item) => [item.id, item.label])) as Record<
  ContentTypeFilter,
  string
>;

const sourceLabels: Record<ContentPackDto["sourceType"], string> = {
  built_in: "内置",
  github: "GitHub",
  local_file: "本地文件",
  manual: "手动"
};

const contentTargetLabels: Record<"image" | "video" | "short_drama", string> = {
  image: "图片",
  video: "视频",
  short_drama: "短剧"
};

export function ContentLibraryView(_props: WorkbenchViewProps) {
  const [packs, setPacks] = useState<ContentPackDto[]>([]);
  const [items, setItems] = useState<ContentItemDto[]>([]);
  const [selected, setSelected] = useState<ContentItemDto | null>(null);
  const [activeTab, setActiveTab] = useState<ContentTab>("items");
  const [packFilter, setPackFilter] = useState<PackFilter>("all");
  const [typeFilter, setTypeFilter] = useState<ContentTypeFilter>("all");
  const [targetFilter, setTargetFilter] = useState<ContentContentTypeFilter>("all");
  const [riskFilter, setRiskFilter] = useState<RiskFilter>("all");
  const [enabledFilter, setEnabledFilter] = useState<EnabledFilter>("enabled");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("正在读取素材库...");
  const [busy, setBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importForm, setImportForm] = useState<ImportFormState>(emptyImportForm());
  const [importPreview, setImportPreview] = useState<ImportDraftItem[]>([]);

  useEffect(() => {
    void loadLibrary();
  }, []);

  const packById = useMemo(() => new Map(packs.map((pack) => [pack.id, pack])), [packs]);
  const filteredItems = useMemo(
    () =>
      items.filter((item) => {
        if (packFilter !== "all" && item.packId !== packFilter) return false;
        if (typeFilter !== "all" && item.type !== typeFilter) return false;
        if (targetFilter !== "all" && !item.applicableContentTypes.includes(targetFilter)) return false;
        if (riskFilter !== "all" && item.riskLevel !== riskFilter) return false;
        if (enabledFilter === "enabled" && !item.enabled) return false;
        if (enabledFilter === "disabled" && item.enabled) return false;
        const keyword = query.trim().toLowerCase();
        if (!keyword) return true;
        return [
          item.itemKey,
          item.nameZh,
          item.nameEn ?? "",
          item.promptZh,
          item.promptEn ?? "",
          item.tags.join(" "),
          packById.get(item.packId)?.name ?? ""
        ]
          .join(" ")
          .toLowerCase()
          .includes(keyword);
      }),
    [enabledFilter, items, packById, packFilter, query, riskFilter, targetFilter, typeFilter]
  );
  const enabledCount = items.filter((item) => item.enabled).length;
  const builtInCount = packs.filter((pack) => pack.sourceType === "built_in").length;
  const typeCount = new Set(items.map((item) => item.type)).size;

  async function loadLibrary() {
    setBusy(true);
    try {
      await postJson<ContentSeedResponse>("/api/libraries/content/seed?includeDisabled=true", {});
      const [packResponse, itemResponse] = await Promise.all([
        getJson<{ items: ContentPackDto[] }>("/api/libraries/content/packs?includeDisabled=true"),
        getJson<{ items: ContentItemDto[] }>("/api/libraries/content/items?includeDisabled=true&limit=500")
      ]);
      setPacks(packResponse.items);
      setItems(itemResponse.items);
      setSelected((current) => itemResponse.items.find((item) => item.id === current?.id) ?? current);
      setStatus(`素材库已加载：${itemResponse.items.length} 条素材`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "素材库读取失败");
    } finally {
      setBusy(false);
    }
  }

  async function toggleItem(item: ContentItemDto) {
    setBusy(true);
    try {
      const response = await patchJson<{ contentItem: ContentItemDto }>(`/api/libraries/content/items/${item.id}`, {
        enabled: !item.enabled
      });
      setItems((current) => current.map((entry) => (entry.id === response.contentItem.id ? response.contentItem : entry)));
      setSelected(response.contentItem);
      setStatus(response.contentItem.enabled ? "素材已启用" : "素材已禁用");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "素材状态更新失败");
    } finally {
      setBusy(false);
    }
  }

  async function buildImportPreview() {
    try {
      setBusy(true);
      let rawText = importForm.rawText;
      if (importForm.mode === "github") {
        const url = normalizeGithubRawUrl(importForm.githubUrl.trim());
        const response = await fetch(url);
        if (!response.ok) throw new Error(`GitHub 内容读取失败：HTTP ${response.status}`);
        rawText = await response.text();
      }
      if (!rawText.trim()) throw new Error("请先提供可导入内容。");
      const sourceName = importForm.fileName || importForm.githubUrl || "pasted-content";
      const parsed = parseImportText(rawText, importForm.defaultType);
      const knownKeys = new Set(items.map((item) => item.itemKey));
      const knownNames = new Set(items.map((item) => item.nameZh.trim().toLowerCase()));
      const preview = parsed.map((entry, index) => {
        const itemKey = buildImportItemKey(importForm.packKey, entry.type, entry.nameZh, index);
        return {
          ...entry,
          localId: `${itemKey}-${index}`,
          itemKey,
          duplicate: knownKeys.has(itemKey) || knownNames.has(entry.nameZh.trim().toLowerCase()),
          raw: entry.raw || entry.promptZh
        };
      });
      setImportPreview(preview);
      setImportForm((current) => ({
        ...current,
        rawText,
        fileName: current.fileName || sourceName,
        step: "preview"
      }));
      setStatus(`已解析 ${preview.length} 条素材，等待确认导入`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "素材导入预览失败");
    } finally {
      setBusy(false);
    }
  }

  async function confirmImport() {
    const importableItems = importPreview.filter((item) => !item.duplicate);
    if (!importableItems.length) {
      setStatus("没有可导入的新素材");
      return;
    }
    setBusy(true);
    try {
      const packResponse = await postJson<{ contentPack: ContentPackDto }>("/api/libraries/content/packs", {
        packKey: importForm.packKey,
        name: importForm.packName,
        description: importForm.description,
        sourceType: importForm.mode === "github" ? "github" : importForm.mode === "file" ? "local_file" : "manual",
        sourceUrl: importForm.mode === "github" ? normalizeGithubRawUrl(importForm.githubUrl.trim()) : null,
        license: importForm.license,
        language: importForm.language,
        enabled: true,
        reviewStatus: "draft",
        metadata: {
          source: "content_import_wizard",
          mode: importForm.mode,
          fileName: importForm.fileName || null,
          importedAt: new Date().toISOString(),
          stagedItemCount: importPreview.length,
          skippedDuplicateCount: importPreview.length - importableItems.length
        }
      });

      const createdItems: ContentItemDto[] = [];
      for (const item of importableItems) {
        const response = await postJson<{ contentItem: ContentItemDto }>("/api/libraries/content/items", {
          packId: packResponse.contentPack.id,
          itemKey: item.itemKey,
          type: item.type,
          nameZh: item.nameZh,
          nameEn: item.nameEn || undefined,
          promptZh: item.promptZh,
          promptEn: item.promptEn || undefined,
          tags: item.tags,
          dimensions: {
            importMode: importForm.mode,
            originalValue: item.raw
          },
          applicableContentTypes: importForm.applicableContentTypes,
          riskLevel: "review",
          enabled: true,
          sourceRef: importForm.mode === "github" ? normalizeGithubRawUrl(importForm.githubUrl.trim()) : importForm.fileName || "pasted-content",
          metadata: {
            source: "content_import_wizard",
            importedAt: new Date().toISOString(),
            packKey: importForm.packKey
          }
        });
        createdItems.push(response.contentItem);
      }

      setPacks((current) => [packResponse.contentPack, ...current.filter((pack) => pack.id !== packResponse.contentPack.id)]);
      setItems((current) => [...createdItems, ...current]);
      setImportOpen(false);
      setImportForm(emptyImportForm());
      setImportPreview([]);
      setStatus(`已导入素材包：${packResponse.contentPack.name}，新增 ${createdItems.length} 条素材`);
      setActiveTab("items");
      setPackFilter(packResponse.contentPack.id);
      setEnabledFilter("all");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "素材导入失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="view-stack">
      <section className="panel">
        <PageHeader
          title="素材库"
          description="浏览和筛选场景、角色原型、职业、微表情、妆造、服装、道具、灯光、镜头、风格与负面约束。"
          actions={
            <>
              <Button onClick={() => setImportOpen(true)} disabled={busy}>
                导入素材
              </Button>
              <Button onClick={loadLibrary} disabled={busy}>
                刷新素材
              </Button>
            </>
          }
        />

        <div className="content-library-summary">
          <ContentMetric label="素材总数" value={`${enabledCount}/${items.length}`} />
          <ContentMetric label="素材类型" value={`${typeCount} 类`} />
          <ContentMetric label="素材包" value={`${packs.length} 个`} />
          <ContentMetric label="内置包" value={`${builtInCount} 个`} />
          <ContentMetric label="状态" value={status} />
        </div>

        <SubTabs<ContentTab>
          activeId={activeTab}
          onChange={setActiveTab}
          ariaLabel="素材库分区"
          items={[
            { id: "items", label: "素材项", description: "按类型、来源和适用流程筛选", count: filteredItems.length },
            { id: "packs", label: "素材包", description: "查看来源、license 和审核状态", count: packs.length }
          ]}
        />
      </section>

      {activeTab === "items" ? (
        <section className="panel">
          <div className="content-filter-bar">
            <label>
              搜索
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索霓虹、雨街、服装、镜头、负面约束..."
              />
            </label>
            <label>
              素材包
              <select value={packFilter} onChange={(event) => setPackFilter(event.target.value)}>
                <option value="all">全部素材包</option>
                {packs.map((pack) => (
                  <option key={pack.id} value={pack.id}>
                    {pack.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              素材类型
              <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as ContentTypeFilter)}>
                {contentTypeOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              适用流程
              <select
                value={targetFilter}
                onChange={(event) => setTargetFilter(event.target.value as ContentContentTypeFilter)}
              >
                <option value="all">全部流程</option>
                <option value="image">图片</option>
                <option value="video">视频</option>
                <option value="short_drama">短剧</option>
              </select>
            </label>
            <label>
              风险
              <select value={riskFilter} onChange={(event) => setRiskFilter(event.target.value as RiskFilter)}>
                <option value="all">全部风险</option>
                <option value="safe">安全</option>
                <option value="review">待复核</option>
                <option value="blocked">阻止</option>
              </select>
            </label>
            <label>
              状态
              <select value={enabledFilter} onChange={(event) => setEnabledFilter(event.target.value as EnabledFilter)}>
                <option value="enabled">仅启用</option>
                <option value="all">全部</option>
                <option value="disabled">仅禁用</option>
              </select>
            </label>
          </div>

          <div className="content-library-count-line">
            <span>{filteredItems.length} 条结果</span>
            <span>{typeFilter === "all" ? "全部类型" : contentTypeLabels[typeFilter]}</span>
            <span>{targetFilter === "all" ? "全部流程" : contentTargetLabels[targetFilter]}</span>
          </div>

          {filteredItems.length ? (
            <div className="content-item-grid">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`content-item-card ${item.enabled ? "" : "disabled"}`}
                  onClick={() => setSelected(item)}
                >
                  <div className="content-item-card-head">
                    <span>{contentTypeLabels[item.type]}</span>
                    <StatusBadge status={item.enabled ? "active" : "archived"} label={item.enabled ? "启用" : "禁用"} />
                  </div>
                  <strong>{item.nameZh}</strong>
                  <p>{item.promptZh}</p>
                  <div className="content-chip-row">
                    {item.applicableContentTypes.map((type) => (
                      <small key={type}>{contentTargetLabels[type]}</small>
                    ))}
                    <small>{riskLabel(item.riskLevel)}</small>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState title="没有匹配素材" description="调整素材类型、适用流程、状态或关键词后再查看。" />
          )}
        </section>
      ) : (
        <section className="panel">
          <div className="content-pack-grid">
            {packs.map((pack) => (
              <article className={`content-pack-card ${pack.enabled ? "" : "disabled"}`} key={pack.id}>
                <div className="content-pack-card-head">
                  <span>{sourceLabels[pack.sourceType]}</span>
                  <StatusBadge status={pack.reviewStatus === "reviewed" ? "active" : "paused"} label={reviewLabel(pack.reviewStatus)} />
                </div>
                <strong>{pack.name}</strong>
                <p>{pack.description}</p>
                <dl>
                  <div>
                    <dt>License</dt>
                    <dd>{pack.license}</dd>
                  </div>
                  <div>
                    <dt>语言</dt>
                    <dd>{pack.language}</dd>
                  </div>
                  <div>
                    <dt>素材数</dt>
                    <dd>{items.filter((item) => item.packId === pack.id).length}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        </section>
      )}

      <Drawer
        open={Boolean(selected)}
        title={selected?.nameZh ?? "素材详情"}
        description={selected ? `${contentTypeLabels[selected.type]} / ${packById.get(selected.packId)?.name ?? "未知素材包"}` : ""}
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <Button onClick={() => void toggleItem(selected)} disabled={busy}>
                {selected.enabled ? "禁用素材" : "启用素材"}
              </Button>
              <Button variant="primary" onClick={() => setSelected(null)}>
                完成
              </Button>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="content-detail">
            <div className="content-detail-meta">
              <span>{selected.itemKey}</span>
              <span>{selected.nameEn ?? "无英文名"}</span>
              <span>{riskLabel(selected.riskLevel)}</span>
              <span>{selected.enabled ? "启用" : "禁用"}</span>
            </div>

            <section>
              <h3>中文 Prompt</h3>
              <p>{selected.promptZh}</p>
            </section>
            <section>
              <h3>英文 Prompt</h3>
              <p>{selected.promptEn || "未填写"}</p>
            </section>

            <div className="content-detail-grid">
              <DetailBlock title="适用流程" value={selected.applicableContentTypes.map((type) => contentTargetLabels[type]).join(" / ")} />
              <DetailBlock title="素材包" value={packById.get(selected.packId)?.name ?? selected.packId} />
              <DetailBlock title="来源" value={selected.sourceRef ?? "未记录"} />
              <DetailBlock title="更新时间" value={formatDateTime(selected.updatedAt)} />
            </div>

            <section>
              <h3>标签</h3>
              <div className="content-chip-row">
                {selected.tags.length ? selected.tags.map((tag) => <small key={tag}>{tag}</small>) : <small>无标签</small>}
              </div>
            </section>

            <details className="content-json-panel">
              <summary>Dimensions</summary>
              <pre>{JSON.stringify(selected.dimensions, null, 2)}</pre>
            </details>
            <details className="content-json-panel">
              <summary>Metadata</summary>
              <pre>{JSON.stringify(selected.metadata, null, 2)}</pre>
            </details>
          </div>
        ) : null}
      </Drawer>

      <ContentImportModal
        open={importOpen}
        form={importForm}
        preview={importPreview}
        busy={busy}
        onChange={setImportForm}
        onClose={() => setImportOpen(false)}
        onPreview={buildImportPreview}
        onConfirm={confirmImport}
      />
    </div>
  );
}

function ContentMetric(props: { label: string; value: string }) {
  return (
    <div>
      <span>{props.label}</span>
      <strong>{props.value}</strong>
    </div>
  );
}

function DetailBlock(props: { title: string; value: string }) {
  return (
    <div>
      <span>{props.title}</span>
      <strong>{props.value}</strong>
    </div>
  );
}

function ContentImportModal(props: {
  open: boolean;
  form: ImportFormState;
  preview: ImportDraftItem[];
  busy: boolean;
  onChange: (form: ImportFormState) => void;
  onClose: () => void;
  onPreview: () => Promise<void>;
  onConfirm: () => Promise<void>;
}) {
  if (!props.open) return null;
  const importableCount = props.preview.filter((item) => !item.duplicate).length;
  const update = <Key extends keyof ImportFormState>(key: Key, value: ImportFormState[Key]) => {
    props.onChange({ ...props.form, [key]: value });
  };

  async function readFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    props.onChange({
      ...props.form,
      mode: "file",
      fileName: file.name,
      rawText: text,
      packName: props.form.packName || file.name.replace(/\.[^.]+$/, ""),
      packKey: props.form.packKey === emptyImportForm().packKey ? buildPackKeyFromName(file.name) : props.form.packKey
    });
  }

  return (
    <Modal
      title="导入素材"
      description="先解析并预览内容，确认后才会创建素材包和素材项。"
      onClose={props.onClose}
      footer={
        <>
          <Button onClick={props.onClose}>关闭</Button>
          {props.form.step !== "source" ? (
            <Button onClick={() => update("step", props.form.step === "preview" ? "mapping" : "source")}>上一步</Button>
          ) : null}
          {props.form.step === "preview" ? (
            <Button variant="primary" onClick={props.onConfirm} disabled={props.busy || importableCount === 0}>
              确认导入 {importableCount} 条
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={() => {
                if (props.form.step === "source") update("step", "mapping");
                else void props.onPreview();
              }}
              disabled={props.busy}
            >
              {props.form.step === "source" ? "下一步" : "生成预览"}
            </Button>
          )}
        </>
      }
    >
      <div className="content-import-wizard">
        <div className="wizard-progress">
          <span className={props.form.step === "source" ? "active" : ""}>来源</span>
          <span className={props.form.step === "mapping" ? "active" : ""}>映射</span>
          <span className={props.form.step === "preview" ? "active" : ""}>预览确认</span>
        </div>

        {props.form.step === "source" ? (
          <div className="content-import-section">
            <div className="wizard-option-grid">
              {([
                ["paste", "粘贴内容", "适合从 GitHub README、wildcard 或笔记里先复制一段。"],
                ["file", "本地文件", "支持 .txt、.md、.json 和简单 .yaml/.yml。"],
                ["github", "GitHub URL", "支持 github.com blob URL 和 raw.githubusercontent.com。"]
              ] as Array<[ImportSourceMode, string, string]>).map(([mode, title, description]) => (
                <button
                  className={props.form.mode === mode ? "active" : ""}
                  key={mode}
                  type="button"
                  onClick={() => update("mode", mode)}
                >
                  <strong>{title}</strong>
                  <span>{description}</span>
                </button>
              ))}
            </div>

            {props.form.mode === "file" ? (
              <label>
                选择文件
                <input
                  type="file"
                  accept=".txt,.md,.json,.yaml,.yml"
                  onChange={(event) => {
                    void readFile(event.target.files?.[0]);
                  }}
                />
              </label>
            ) : null}

            {props.form.mode === "github" ? (
              <label>
                GitHub Raw 或 Blob URL
                <input
                  value={props.form.githubUrl}
                  onChange={(event) => update("githubUrl", event.target.value)}
                  placeholder="https://github.com/owner/repo/blob/main/wildcards/scenes.txt"
                />
              </label>
            ) : null}

            {props.form.mode !== "file" ? (
              <label>
                内容
                <textarea
                  value={props.form.rawText}
                  onChange={(event) => update("rawText", event.target.value)}
                  placeholder={"霓虹雨街\n旧公寓楼道\n- 透明雨衣\n- 冷色办公室顶光"}
                />
              </label>
            ) : (
              <p className="status-line">{props.form.fileName ? `已读取：${props.form.fileName}` : "选择文件后会在浏览器本地解析，不会自动入库。"}</p>
            )}
          </div>
        ) : null}

        {props.form.step === "mapping" ? (
          <div className="content-import-section">
            <div className="content-import-grid">
              <label>
                素材包 Key
                <input value={props.form.packKey} onChange={(event) => update("packKey", sanitizeKey(event.target.value))} />
              </label>
              <label>
                素材包名称
                <input value={props.form.packName} onChange={(event) => update("packName", event.target.value)} />
              </label>
              <label>
                默认素材类型
                <select
                  value={props.form.defaultType}
                  onChange={(event) => update("defaultType", event.target.value as ContentItemType)}
                >
                  {contentTypeOptions
                    .filter((option) => option.id !== "all")
                    .map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                License
                <input value={props.form.license} onChange={(event) => update("license", event.target.value)} />
              </label>
              <label>
                语言
                <input value={props.form.language} onChange={(event) => update("language", event.target.value)} />
              </label>
              <label>
                描述
                <input value={props.form.description} onChange={(event) => update("description", event.target.value)} />
              </label>
            </div>

            <div className="content-import-checkboxes">
              {(["image", "video", "short_drama"] as const).map((contentType) => (
                <label key={contentType}>
                  <input
                    type="checkbox"
                    checked={props.form.applicableContentTypes.includes(contentType)}
                    onChange={(event) => {
                      const next = event.target.checked
                        ? [...props.form.applicableContentTypes, contentType]
                        : props.form.applicableContentTypes.filter((item) => item !== contentType);
                      update("applicableContentTypes", next.length ? next : ["image"]);
                    }}
                  />
                  {contentTargetLabels[contentType]}
                </label>
              ))}
            </div>
          </div>
        ) : null}

        {props.form.step === "preview" ? (
          <div className="content-import-section">
            <div className="content-library-count-line">
              <span>解析 {props.preview.length} 条</span>
              <span>可导入 {importableCount} 条</span>
              <span>重复 {props.preview.length - importableCount} 条</span>
            </div>
            <div className="content-import-preview">
              {props.preview.slice(0, 80).map((item) => (
                <article className={item.duplicate ? "duplicate" : ""} key={item.localId}>
                  <span>{contentTypeLabels[item.type]}</span>
                  <strong>{item.nameZh}</strong>
                  <p>{item.promptZh}</p>
                  <small>{item.duplicate ? "重复，确认时跳过" : item.itemKey}</small>
                </article>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

function riskLabel(risk: ContentItemDto["riskLevel"]) {
  if (risk === "safe") return "安全";
  if (risk === "review") return "待复核";
  return "阻止";
}

function reviewLabel(status: ContentPackDto["reviewStatus"]) {
  if (status === "reviewed") return "已审核";
  if (status === "draft") return "草稿";
  return "已拒绝";
}

function emptyImportForm(): ImportFormState {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  return {
    step: "source",
    mode: "paste",
    fileName: "",
    githubUrl: "",
    rawText: "",
    packKey: `import_content_${stamp}`,
    packName: `导入素材 ${stamp}`,
    description: "通过素材导入 Wizard 创建，确认后进入素材库。",
    license: "to-be-reviewed",
    language: "zh",
    defaultType: "scene",
    applicableContentTypes: ["image"]
  };
}

function parseImportText(rawText: string, defaultType: ContentItemType): Array<Omit<ImportDraftItem, "localId" | "itemKey" | "duplicate">> {
  const trimmed = rawText.trim();
  if (!trimmed) return [];
  if (looksLikeJson(trimmed)) return parseJsonImport(trimmed, defaultType);
  return parseLineImport(trimmed, defaultType);
}

function parseJsonImport(rawText: string, defaultType: ContentItemType): Array<Omit<ImportDraftItem, "localId" | "itemKey" | "duplicate">> {
  const parsed = JSON.parse(rawText) as unknown;
  const entries: Array<{ value: unknown; type?: ContentItemType }> = [];
  if (Array.isArray(parsed)) {
    parsed.forEach((value) => entries.push({ value }));
  } else if (isRecord(parsed) && Array.isArray(parsed.items)) {
    parsed.items.forEach((value) => entries.push({ value }));
  } else if (isRecord(parsed)) {
    Object.entries(parsed).forEach(([key, value]) => {
      const type = contentTypeFromText(key) ?? defaultType;
      if (Array.isArray(value)) value.forEach((entry) => entries.push({ value: entry, type }));
    });
  }
  return entries.map((entry, index) => normalizeImportEntry(entry.value, entry.type ?? defaultType, index)).filter(Boolean);
}

function parseLineImport(rawText: string, defaultType: ContentItemType): Array<Omit<ImportDraftItem, "localId" | "itemKey" | "duplicate">> {
  const result: Array<Omit<ImportDraftItem, "localId" | "itemKey" | "duplicate">> = [];
  let currentType = defaultType;
  rawText.split(/\r?\n/).forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("//")) return;
    const heading = trimmed.replace(/^#+\s*/, "").replace(/:$/, "");
    const headingType = contentTypeFromText(heading);
    if (headingType && !trimmed.startsWith("-")) {
      currentType = headingType;
      return;
    }
    const value = trimmed
      .replace(/^[-*]\s*/, "")
      .replace(/^\d+[.)]\s*/, "")
      .replace(/^["']|["']$/g, "")
      .trim();
    if (!value || contentTypeFromText(value)) return;
    result.push(normalizeImportEntry(value, currentType, index));
  });
  return result;
}

function normalizeImportEntry(value: unknown, type: ContentItemType, index: number): Omit<ImportDraftItem, "localId" | "itemKey" | "duplicate"> {
  if (isRecord(value)) {
    const name = readString(value.nameZh) || readString(value.name) || readString(value.title) || readString(value.promptZh) || readString(value.prompt) || `导入素材 ${index + 1}`;
    const prompt = readString(value.promptZh) || readString(value.prompt) || name;
    const entryType = contentTypeFromText(readString(value.type)) ?? type;
    return {
      type: entryType,
      nameZh: name,
      nameEn: readString(value.nameEn) || "",
      promptZh: prompt,
      promptEn: readString(value.promptEn) || "",
      tags: readStringArray(value.tags, entryType),
      raw: JSON.stringify(value)
    };
  }
  const text = String(value ?? "").trim();
  return {
    type,
    nameZh: trimName(text),
    nameEn: isMostlyAscii(text) ? trimName(text) : "",
    promptZh: text,
    promptEn: isMostlyAscii(text) ? text : "",
    tags: ["import", type],
    raw: text
  };
}

function contentTypeFromText(text: string | undefined): ContentItemType | null {
  const normalized = (text ?? "").toLowerCase().replace(/[\s-]+/g, "_");
  const aliases: Record<string, ContentItemType> = {
    scenes: "scene",
    scene: "scene",
    场景: "scene",
    characters: "character_archetype",
    character: "character_archetype",
    archetype: "character_archetype",
    角色: "character_archetype",
    professions: "profession",
    profession: "profession",
    职业: "profession",
    expressions: "expression",
    expression: "expression",
    表情: "expression",
    poses: "pose",
    pose: "pose",
    动作: "pose",
    makeup: "makeup",
    妆造: "makeup",
    outfits: "outfit",
    outfit: "outfit",
    clothing: "outfit",
    服装: "outfit",
    props: "prop",
    prop: "prop",
    道具: "prop",
    lighting: "lighting",
    light: "lighting",
    灯光: "lighting",
    camera: "camera",
    镜头: "camera",
    composition: "composition",
    构图: "composition",
    mood: "mood",
    氛围: "mood",
    style: "style",
    styles: "style",
    风格: "style",
    negative: "negative_constraint",
    negative_constraint: "negative_constraint",
    constraints: "negative_constraint",
    负面约束: "negative_constraint"
  };
  return aliases[normalized] ?? null;
}

function looksLikeJson(text: string) {
  return (text.startsWith("[") && text.endsWith("]")) || (text.startsWith("{") && text.endsWith("}"));
}

function normalizeGithubRawUrl(url: string) {
  const match = url.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/);
  if (!match) return url;
  return `https://raw.githubusercontent.com/${match[1]}/${match[2]}/${match[3]}/${match[4]}`;
}

function buildPackKeyFromName(name: string) {
  return `import_${sanitizeKey(name.replace(/\.[^.]+$/, ""))}_${Date.now().toString(36)}`.slice(0, 120);
}

function buildImportItemKey(packKey: string, type: ContentItemType, name: string, index: number) {
  return `${sanitizeKey(packKey)}_${type}_${sanitizeKey(name).slice(0, 48)}_${index + 1}`.slice(0, 150);
}

function sanitizeKey(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9_\u4e00-\u9fa5]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 120) || `import_${Date.now().toString(36)}`
  );
}

function trimName(value: string) {
  return value.length > 48 ? `${value.slice(0, 48)}...` : value;
}

function isMostlyAscii(value: string) {
  if (!value) return false;
  const ascii = value.split("").filter((char) => char.charCodeAt(0) < 128).length;
  return ascii / value.length > 0.85;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function readStringArray(value: unknown, type: ContentItemType) {
  if (!Array.isArray(value)) return ["import", type];
  const tags = value.map((item) => String(item).trim()).filter(Boolean);
  return tags.length ? tags : ["import", type];
}
