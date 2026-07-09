import { useEffect, useMemo, useState } from "react";

import { getJson, patchJson, postJson } from "../api/http";
import { Button, Drawer, EmptyState, Modal, PageHeader, StatusBadge, SubTabs } from "../components/ui";
import { ContentAssetPicker } from "../features/content/ContentAssetPicker";
import type { CharacterDto, CharacterVersionDto, ContentItemDto, ContentItemType, ProjectDto, WorkbenchViewProps } from "../types";
import { formatDateTime } from "../utils";

type CharacterFormState = {
  category: CharacterCategory;
  presetKey: string;
  name: string;
  description: string;
  ageIdentity: string;
  facialFeatures: string;
  hairstyle: string;
  visualTraits: string;
  wardrobe: string;
  colorPalette: string;
  bodyType: string;
  expression: string;
  consistencyNotes: string;
  forbiddenChanges: string;
};

type CharacterCategory = "protagonist" | "supporting" | "antagonist" | "ensemble" | "replica";
type CharacterCategoryFilter = "all" | CharacterCategory | "archived";
type CharacterSubTab = "characters" | "presets";

type CharacterPreset = {
  key: string;
  category: CharacterCategory;
  title: string;
  summary: string;
  form: CharacterFormState;
};

const characterContentTypes: ContentItemType[] = [
  "character_archetype",
  "profession",
  "expression",
  "pose",
  "makeup",
  "outfit",
  "prop",
  "negative_constraint"
];

const characterCategories: Array<{ id: CharacterCategory; label: string; description: string }> = [
  { id: "protagonist", label: "主角", description: "可承载故事主线和多场景连续性。" },
  { id: "supporting", label: "配角", description: "服务主角关系、信息递送和场景互动。" },
  { id: "antagonist", label: "反派", description: "制造冲突、压迫感或行动阻力。" },
  { id: "ensemble", label: "群像", description: "适合团队、家族、组织或多角色组合。" },
  { id: "replica", label: "复刻原型", description: "从参考风格抽象出原创/授权角色原型。" }
];

const emptyForm: CharacterFormState = {
  category: "protagonist",
  presetKey: "",
  name: "主角",
  description: "",
  ageIdentity: "",
  facialFeatures: "",
  hairstyle: "",
  visualTraits: "",
  wardrobe: "",
  colorPalette: "",
  bodyType: "",
  expression: "",
  consistencyNotes: "same face, same hairstyle, same outfit",
  forbiddenChanges: "different hairstyle, changed outfit, age shift"
};

const characterPresets: CharacterPreset[] = [
  {
    key: "cyberpunk_rain_girl",
    category: "protagonist",
    title: "赛博朋克雨夜少女",
    summary: "高一致性封面/漫画女主，霓虹雨夜、透明雨衣、琥珀眼。",
    form: {
      ...emptyForm,
      presetKey: "cyberpunk_rain_girl",
      name: "雨夜快递少女 Mira",
      description: "年轻城市快递员，在霓虹雨夜穿梭旧城区，冷静、警觉，像随时准备逃离追踪。",
      ageIdentity: "20 岁左右的城市快递员",
      facialFeatures: "琥珀色眼睛, 左脸细小疤痕, 冷白肤色",
      hairstyle: "短黑发, 雨水打湿后贴近脸侧",
      visualTraits: "冷静眼神, 紧绷肩线, 雨滴反光轮廓",
      wardrobe: "透明雨衣, 蓝紫色霓虹反光外套, 黑色斜挎包, 白色运动鞋",
      colorPalette: "teal, magenta, warm amber",
      bodyType: "slender, quick movement",
      expression: "calm but tense",
      consistencyNotes: "same face, same short black hair, same raincoat and messenger bag",
      forbiddenChanges: "different hairstyle, changed outfit, changed eye color, older age"
    }
  },
  {
    key: "urban_detective",
    category: "protagonist",
    title: "都市悬疑侦探",
    summary: "短剧/漫画推理角色，风衣、旧笔记本、疲惫但敏锐。",
    form: {
      ...emptyForm,
      presetKey: "urban_detective",
      name: "旧案侦探 林野",
      description: "三十多岁的私家侦探，长期追查旧案，外表疲惫但观察力极强。",
      ageIdentity: "35 岁左右的私家侦探",
      facialFeatures: "深眼窝, 轻微胡茬, 眼下阴影",
      hairstyle: "略乱黑发, 侧分",
      visualTraits: "低头思考, 手持旧笔记本, 警觉回望",
      wardrobe: "灰色风衣, 深色衬衫, 旧皮鞋, 磨损手表",
      colorPalette: "charcoal, faded olive, sodium yellow",
      bodyType: "lean, slightly hunched posture",
      expression: "tired but sharp",
      consistencyNotes: "same tired eyes, same gray trench coat, same notebook",
      forbiddenChanges: "clean youthful face, bright comedy styling, luxury suit"
    }
  },
  {
    key: "wuxia_swordsman",
    category: "supporting",
    title: "古风侠客",
    summary: "武侠/古风辅助角色，利落轮廓、长剑、克制配色。",
    form: {
      ...emptyForm,
      category: "supporting",
      presetKey: "wuxia_swordsman",
      name: "青衫侠客 沈照",
      description: "寡言的江湖剑客，守信重诺，常在关键时刻出现保护主角。",
      ageIdentity: "28 岁左右的游侠剑客",
      facialFeatures: "眉骨清晰, 鼻梁高, 眼神疏离",
      hairstyle: "高束长发, 竹簪固定",
      visualTraits: "长剑背负, 站姿挺直, 衣摆随风",
      wardrobe: "青灰长衫, 黑色护腕, 旧剑鞘, 布靴",
      colorPalette: "mist green, ink black, muted silver",
      bodyType: "tall, agile, balanced stance",
      expression: "restrained, watchful",
      consistencyNotes: "same sword, same hair bun, same teal-gray robe",
      forbiddenChanges: "modern clothing, ornate crown, exaggerated armor"
    }
  },
  {
    key: "mecha_pilot",
    category: "ensemble",
    title: "科幻机甲驾驶员",
    summary: "团队群像核心成员，驾驶服、编号徽章、强识别色。",
    form: {
      ...emptyForm,
      category: "ensemble",
      presetKey: "mecha_pilot",
      name: "机甲驾驶员 Nova-7",
      description: "年轻机甲驾驶员，属于前线小队，外表冷静，行动果断。",
      ageIdentity: "24 岁左右的机甲驾驶员",
      facialFeatures: "锐利眼神, 右眉断痕, 健康小麦肤色",
      hairstyle: "银灰短发, 后颈剃短",
      visualTraits: "编号肩章, 头盔夹在臂弯, 蓝色 HUD 反光",
      wardrobe: "白灰驾驶服, 橙色编号徽章, 黑色战术手套",
      colorPalette: "off white, signal orange, electric blue",
      bodyType: "athletic, compact posture",
      expression: "focused, controlled",
      consistencyNotes: "same pilot suit, same orange unit badge, same eyebrow scar",
      forbiddenChanges: "fantasy armor, loose casual clothes, changed unit color"
    }
  },
  {
    key: "campus_lead",
    category: "protagonist",
    title: "校园青春主角",
    summary: "青春短剧主角，干净校服、自然表情、生活化动作。",
    form: {
      ...emptyForm,
      presetKey: "campus_lead",
      name: "校园主角 许晴",
      description: "普通但有韧性的高中生，面对友情和升学压力时仍保持明亮感。",
      ageIdentity: "17 岁高中生",
      facialFeatures: "圆眼, 自然肤色, 微笑时有浅酒窝",
      hairstyle: "黑色中长发, 低马尾",
      visualTraits: "抱着课本, 书包挂单肩, 小跑回头",
      wardrobe: "蓝白校服外套, 白衬衫, 深色百褶裙, 帆布鞋",
      colorPalette: "school blue, white, soft sunlight yellow",
      bodyType: "average build, lively movement",
      expression: "bright but uncertain",
      consistencyNotes: "same school uniform, same low ponytail, same canvas shoes",
      forbiddenChanges: "adult styling, heavy makeup, fantasy costume"
    }
  },
  {
    key: "villain_ceo",
    category: "antagonist",
    title: "反派企业家",
    summary: "都市/短剧压迫型反派，西装、冷光、克制微笑。",
    form: {
      ...emptyForm,
      category: "antagonist",
      presetKey: "villain_ceo",
      name: "幕后企业家 周砚",
      description: "掌控资源的企业家反派，语气温和但极具压迫感。",
      ageIdentity: "42 岁企业集团负责人",
      facialFeatures: "薄唇, 高鼻梁, 眼神冷淡",
      hairstyle: "整齐后梳黑发, 少量银丝",
      visualTraits: "低头整理袖扣, 玻璃幕墙倒影, 克制微笑",
      wardrobe: "深灰定制西装, 黑色高领, 银色袖扣",
      colorPalette: "graphite, black, cold silver",
      bodyType: "tall, composed, still posture",
      expression: "polite and threatening",
      consistencyNotes: "same slicked-back hair, same charcoal suit, same silver cufflinks",
      forbiddenChanges: "messy casual look, comic exaggeration, warm friendly styling"
    }
  }
];

export function CharacterLibraryView(props: WorkbenchViewProps) {
  const [characters, setCharacters] = useState<CharacterDto[]>([]);
  const [versions, setVersions] = useState<CharacterVersionDto[]>([]);
  const [selected, setSelected] = useState<CharacterDto | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<CharacterFormState>(emptyForm);
  const [categoryFilter, setCategoryFilter] = useState<CharacterCategoryFilter>("all");
  const [status, setStatus] = useState("等待选择项目");
  const [activeTab, setActiveTab] = useState<CharacterSubTab>("characters");
  const filteredCharacters = useMemo(
    () =>
      characters.filter((item) => {
        if (categoryFilter === "archived") return item.status === "archived";
        if (categoryFilter === "all") return true;
        return item.status !== "archived" && readCharacterCategory(item) === categoryFilter;
      }),
    [characters, categoryFilter]
  );

  useEffect(() => {
    if (!props.project?.id) {
      setCharacters([]);
      setSelected(null);
      setVersions([]);
      setStatus("请先创建或选择项目");
      return;
    }
    void refreshCharacters();
  }, [props.project?.id]);

  useEffect(() => {
    if (!selected) {
      setVersions([]);
      return;
    }
    let cancelled = false;
    getJson<{ items: CharacterVersionDto[] }>(`/api/characters/${selected.id}/versions`)
      .then((response) => {
        if (!cancelled) setVersions(response.items);
      })
      .catch((error) => {
        if (!cancelled) setStatus(error instanceof Error ? error.message : "角色版本读取失败");
      });
    return () => {
      cancelled = true;
    };
  }, [selected?.id]);

  async function refreshCharacters() {
    if (!props.project?.id) return;
    setStatus("正在读取角色库...");
    try {
      const response = await getJson<{ items: CharacterDto[] }>(`/api/projects/${props.project.id}/characters`);
      setCharacters(response.items);
      setSelected((current) => response.items.find((item) => item.id === current?.id) ?? current);
      setStatus(`角色库已加载：${response.items.length} 个角色`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "角色库读取失败");
    }
  }

  async function createCharacter() {
    if (!props.project?.id) return;
    setStatus("正在创建角色...");
    try {
      const item = await postJson<CharacterDto>(`/api/projects/${props.project.id}/characters`, formToPayload(form));
      setCharacters((current) => [item, ...current]);
      setSelected(item);
      setCreateOpen(false);
      setForm(emptyForm);
      setStatus(`已创建角色：${item.name}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "角色创建失败");
    }
  }

  async function saveCharacterVersion() {
    if (!selected) return;
    setStatus("正在保存角色新版本...");
    try {
      const item = await patchJson<CharacterDto>(`/api/characters/${selected.id}`, formToPayload(form));
      setCharacters((current) => current.map((character) => (character.id === item.id ? item : character)));
      setSelected(item);
      setEditing(false);
      setStatus(`已保存 ${item.name} v${item.currentVersion}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "角色保存失败");
    }
  }

  async function archiveCharacter() {
    if (!selected) return;
    setStatus("正在归档角色...");
    try {
      const item = await patchJson<CharacterDto>(`/api/characters/${selected.id}`, {
        ...formToPayload(versionToForm(selected.latestVersion)),
        status: "archived"
      });
      setCharacters((current) => current.map((character) => (character.id === item.id ? item : character)));
      setSelected(item);
      setStatus(`已归档角色：${item.name}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "角色归档失败");
    }
  }

  function openCreate() {
    setForm(emptyForm);
    setActiveTab("characters");
    setCreateOpen(true);
  }

  function openEdit(character: CharacterDto) {
    setSelected(character);
    setForm(versionToForm(character.latestVersion));
    setEditing(true);
  }

  function applyPreset(preset: CharacterPreset) {
    setForm(preset.form);
    setStatus(`已套用预设：${preset.title}`);
  }

  async function applyContentItemToCharacter(item: ContentItemDto) {
    setForm((current) => formWithContentItem(current, item));
    setStatus(`已套用素材到角色表单：${item.nameZh}`);

    if (!props.project?.id) return;
    try {
      await postJson(`/api/projects/${props.project.id}/content-usages`, {
        contentItemId: item.id,
        targetType: "character",
        targetId: editing && selected ? selected.id : undefined,
        usageContext: `Applied content item ${item.itemKey} to character form.`,
        metadata: {
          source: "character_form",
          characterId: editing && selected ? selected.id : null,
          fieldHint: characterFieldForContentItem(item)
        }
      });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "素材使用记录写入失败");
    }
  }

  function openCreateFromPreset(preset: CharacterPreset) {
    setForm(preset.form);
    setActiveTab("characters");
    setCreateOpen(true);
    setStatus(`已套用预设：${preset.title}`);
  }

  function openComicBatchFromCharacterLibrary() {
    window.sessionStorage.setItem("rdgcsOpenComicBatchModal", "true");
    props.setActiveView("comic");
  }

  return (
    <div className="view-stack">
      <section className="panel">
        <PageHeader
          title="角色库"
          description={props.project ? "维护可复用角色设定，并在漫画 Batch 中直接选择。" : "请先创建项目，再维护角色。"}
          actions={
            <>
              <Button onClick={() => void refreshCharacters()} disabled={!props.project}>
                刷新
              </Button>
              <Button variant="primary" onClick={openCreate} disabled={!props.project}>
                新建角色
              </Button>
              <Button onClick={openComicBatchFromCharacterLibrary} disabled={!props.project}>
                创建漫画 Batch
              </Button>
            </>
          }
        />

        <SubTabs<CharacterSubTab>
          ariaLabel="角色库分区"
          activeId={activeTab}
          onChange={setActiveTab}
          items={[
            {
              id: "characters",
              label: "角色列表",
              description: "筛选、详情、编辑和归档项目角色",
              count: filteredCharacters.length
            },
            {
              id: "presets",
              label: "预设库",
              description: "从常用角色原型快速创建",
              count: characterPresets.length
            }
          ]}
        />

        {activeTab === "characters" ? (
          <div className="subtab-panel-stack">
            <div className="character-library-toolbar">
              <label>
                分类筛选
                <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value as CharacterCategoryFilter)}>
                  <option value="all">全部角色</option>
                  {characterCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.label}
                    </option>
                  ))}
                  <option value="archived">已归档</option>
                </select>
              </label>
              <div className="character-library-stats">
                <span>角色 {characters.length}</span>
                <span>筛选 {filteredCharacters.length}</span>
                <span>{status}</span>
              </div>
            </div>

            <div className="character-category-grid">
              {characterCategories.map((category) => (
                <button
                  className={categoryFilter === category.id ? "active" : ""}
                  key={category.id}
                  type="button"
                  onClick={() => setCategoryFilter(category.id)}
                >
                  <strong>{category.label}</strong>
                  <span>{category.description}</span>
                </button>
              ))}
            </div>

            {filteredCharacters.length > 0 ? (
              <div className="library-grid">
                {filteredCharacters.map((character) => (
                  <article className="library-card" key={character.id}>
                    <span>{character.status === "active" ? characterCategoryLabel(readCharacterCategory(character)) : "已归档"}</span>
                    <strong>{character.name}</strong>
                    <p>{character.description}</p>
                    <small>v{character.currentVersion} · {formatDateTime(character.updatedAt)}</small>
                    <div className="inline-actions">
                      <Button onClick={() => setSelected(character)}>详情</Button>
                      <Button onClick={() => openEdit(character)} disabled={character.status !== "active"}>
                        编辑
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                title="还没有项目角色"
                description={props.project ? status : "创建项目后，可以把漫画角色沉淀为可复用资产。"}
                actionLabel={props.project ? "新建角色" : undefined}
                onAction={props.project ? openCreate : undefined}
              />
            )}
          </div>
        ) : (
          <CharacterPresetCatalog
            presets={characterPresets}
            canCreate={Boolean(props.project)}
            onUsePreset={openCreateFromPreset}
          />
        )}
      </section>

      <CharacterFormModal
        open={createOpen}
        title="新建角色"
        description="保存一份结构化角色锁定设定，后续可在漫画 Batch 中复用。"
        form={form}
        setForm={setForm}
        presets={characterPresets}
        onApplyPreset={applyPreset}
        projectType={props.project?.type}
        onApplyContentItem={applyContentItemToCharacter}
        onClose={() => setCreateOpen(false)}
        onSubmit={createCharacter}
        submitLabel="保存角色"
      />

      <CharacterFormModal
        open={editing}
        title="编辑角色"
        description="编辑会生成新的角色版本，旧版本保留用于追溯。"
        form={form}
        setForm={setForm}
        presets={characterPresets}
        onApplyPreset={applyPreset}
        projectType={props.project?.type}
        onApplyContentItem={applyContentItemToCharacter}
        onClose={() => setEditing(false)}
        onSubmit={saveCharacterVersion}
        submitLabel="保存新版本"
      />

      <Drawer
        open={Boolean(selected) && !editing}
        title={selected?.name ?? "角色详情"}
        description={selected ? `当前版本 v${selected.currentVersion}` : undefined}
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <Button onClick={openComicBatchFromCharacterLibrary}>前往漫画套图</Button>
              <Button onClick={() => openEdit(selected)} disabled={selected.status !== "active"}>
                编辑角色
              </Button>
              <Button variant="danger" onClick={() => void archiveCharacter()} disabled={selected.status !== "active"}>
                归档
              </Button>
            </>
          ) : null
        }
      >
        {selected?.latestVersion ? (
          <CharacterVersionDetails character={selected} version={selected.latestVersion} versions={versions} />
        ) : null}
      </Drawer>
    </div>
  );
}

function CharacterPresetCatalog(props: {
  presets: CharacterPreset[];
  canCreate: boolean;
  onUsePreset: (preset: CharacterPreset) => void;
}) {
  return (
    <div className="character-preset-panel character-preset-catalog">
      <div className="character-preset-heading">
        <strong>预设库</strong>
        <span>按角色职能浏览常用原型，并从预设直接创建项目角色。</span>
      </div>
      <div className="character-preset-grid">
        {props.presets.map((preset) => (
          <button key={preset.key} type="button" onClick={() => props.onUsePreset(preset)} disabled={!props.canCreate}>
            <strong>{preset.title}</strong>
            <span>{characterCategoryLabel(preset.category)} · {preset.summary}</span>
            <small>{props.canCreate ? "套用并新建" : "请先创建项目"}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

function CharacterFormModal(props: {
  open: boolean;
  title: string;
  description: string;
  form: CharacterFormState;
  setForm: (form: CharacterFormState) => void;
  presets: CharacterPreset[];
  onApplyPreset: (preset: CharacterPreset) => void;
  projectType?: ProjectDto["type"];
  onApplyContentItem: (item: ContentItemDto) => void | Promise<void>;
  onClose: () => void;
  onSubmit: () => void;
  submitLabel: string;
}) {
  if (!props.open) return null;
  return (
    <Modal
      title={props.title}
      description={props.description}
      onClose={props.onClose}
      footer={
        <>
          <Button onClick={props.onClose}>关闭</Button>
          <Button variant="primary" onClick={props.onSubmit} disabled={!props.form.name.trim() || !props.form.description.trim()}>
            {props.submitLabel}
          </Button>
        </>
      }
    >
      <CharacterPresetPicker presets={props.presets} onApplyPreset={props.onApplyPreset} />
      <ContentAssetPicker
        projectType={props.projectType}
        allowedTypes={characterContentTypes}
        applyTarget="character"
        onApply={props.onApplyContentItem}
      />
      <CharacterForm form={props.form} setForm={props.setForm} />
    </Modal>
  );
}

function CharacterPresetPicker(props: {
  presets: CharacterPreset[];
  onApplyPreset: (preset: CharacterPreset) => void;
}) {
  return (
    <div className="character-preset-panel">
      <div className="character-preset-heading">
        <strong>预设角色起点</strong>
        <span>选择后会填充结构化角色卡字段。</span>
      </div>
      <div className="character-preset-grid">
        {props.presets.map((preset) => (
          <button key={preset.key} type="button" onClick={() => props.onApplyPreset(preset)}>
            <strong>{preset.title}</strong>
            <span>{characterCategoryLabel(preset.category)} · {preset.summary}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function CharacterForm(props: {
  form: CharacterFormState;
  setForm: (form: CharacterFormState) => void;
}) {
  function update(field: keyof CharacterFormState, value: string) {
    props.setForm({
      ...props.form,
      [field]: field === "category" ? readCategory(value) ?? "protagonist" : value
    });
  }

  return (
    <div className="comic-create-form">
      <label>
        角色分类
        <select value={props.form.category} onChange={(event) => update("category", event.target.value)}>
          {characterCategories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        角色名称
        <input value={props.form.name} onChange={(event) => update("name", event.target.value)} />
      </label>
      <label>
        基础描述
        <textarea value={props.form.description} onChange={(event) => update("description", event.target.value)} />
      </label>
      <div className="comic-character-structured-grid">
        <label>
          年龄/身份
          <input value={props.form.ageIdentity} onChange={(event) => update("ageIdentity", event.target.value)} />
        </label>
        <label>
          面部特征
          <input value={props.form.facialFeatures} onChange={(event) => update("facialFeatures", event.target.value)} />
        </label>
        <label>
          发型
          <input value={props.form.hairstyle} onChange={(event) => update("hairstyle", event.target.value)} />
        </label>
        <label>
          视觉特征
          <input value={props.form.visualTraits} onChange={(event) => update("visualTraits", event.target.value)} />
        </label>
        <label>
          服装
          <input value={props.form.wardrobe} onChange={(event) => update("wardrobe", event.target.value)} />
        </label>
        <label>
          色板
          <input value={props.form.colorPalette} onChange={(event) => update("colorPalette", event.target.value)} />
        </label>
        <label>
          体型/姿态
          <input value={props.form.bodyType} onChange={(event) => update("bodyType", event.target.value)} />
        </label>
        <label>
          表情基调
          <input value={props.form.expression} onChange={(event) => update("expression", event.target.value)} />
        </label>
        <label>
          一致性约束
          <input value={props.form.consistencyNotes} onChange={(event) => update("consistencyNotes", event.target.value)} />
        </label>
        <label>
          禁用变化项
          <input value={props.form.forbiddenChanges} onChange={(event) => update("forbiddenChanges", event.target.value)} />
        </label>
      </div>
    </div>
  );
}

function CharacterVersionDetails(props: {
  character: CharacterDto;
  version: CharacterVersionDto;
  versions: CharacterVersionDto[];
}) {
  const chips = [
    ...props.version.visualTraits,
    ...props.version.wardrobe,
    ...props.version.colorPalette,
    ...props.version.consistencyNotes
  ].slice(0, 12);

  return (
    <div className="drawer-stack">
      <StatusBadge status={props.character.status} label={props.character.status === "active" ? "可复用" : "已归档"} />
      <div className="character-detail-meta">
        <span>{characterCategoryLabel(readCharacterCategory(props.character))}</span>
        <span>{readPresetLabel(props.character) ?? "自定义角色"}</span>
      </div>
      <div className="detail-block">
        <span>基础描述</span>
        <p>{props.version.description}</p>
      </div>
      <div className="comic-chip-list">
        {chips.map((chip) => <code key={chip}>{chip}</code>)}
      </div>
      <div className="detail-grid">
        <div>
          <span>年龄/身份</span>
          <strong>{props.version.ageIdentity ?? "未填写"}</strong>
        </div>
        <div>
          <span>发型</span>
          <strong>{props.version.hairstyle ?? "未填写"}</strong>
        </div>
        <div>
          <span>体型/姿态</span>
          <strong>{props.version.bodyType ?? "未填写"}</strong>
        </div>
        <div>
          <span>表情基调</span>
          <strong>{props.version.expression ?? "未填写"}</strong>
        </div>
      </div>
      <div className="detail-block">
        <span>版本记录</span>
        <div className="skeleton-task-list">
          {props.versions.map((version) => (
            <span key={version.id}>v{version.version} · {formatDateTime(version.createdAt)}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function formToPayload(form: CharacterFormState) {
  return {
    name: form.name.trim(),
    description: form.description.trim(),
    ageIdentity: form.ageIdentity.trim() || undefined,
    facialFeatures: splitList(form.facialFeatures),
    hairstyle: form.hairstyle.trim() || undefined,
    visualTraits: splitList(form.visualTraits),
    wardrobe: splitList(form.wardrobe),
    colorPalette: splitList(form.colorPalette),
    bodyType: form.bodyType.trim() || undefined,
    expression: form.expression.trim() || undefined,
    consistencyNotes: splitList(form.consistencyNotes),
    forbiddenChanges: splitList(form.forbiddenChanges),
    metadata: {
      source: "character-library",
      category: form.category,
      presetKey: form.presetKey || null
    }
  };
}

function formWithContentItem(form: CharacterFormState, item: ContentItemDto): CharacterFormState {
  const value = characterValueForContentItem(item);
  if (item.type === "character_archetype") {
    return {
      ...form,
      description: appendText(form.description, value),
      visualTraits: appendText(form.visualTraits, item.nameZh)
    };
  }
  if (item.type === "profession") return { ...form, ageIdentity: appendText(form.ageIdentity, value) };
  if (item.type === "expression") return { ...form, expression: appendText(form.expression, value) };
  if (item.type === "pose") return { ...form, bodyType: appendText(form.bodyType, value), visualTraits: appendText(form.visualTraits, item.nameZh) };
  if (item.type === "makeup") return { ...form, visualTraits: appendText(form.visualTraits, value) };
  if (item.type === "outfit") return { ...form, wardrobe: appendText(form.wardrobe, value) };
  if (item.type === "prop") return { ...form, visualTraits: appendText(form.visualTraits, value) };
  if (item.type === "negative_constraint") return { ...form, forbiddenChanges: appendText(form.forbiddenChanges, value) };
  return { ...form, description: appendText(form.description, value) };
}

function characterFieldForContentItem(item: ContentItemDto) {
  if (item.type === "character_archetype") return "description";
  if (item.type === "profession") return "ageIdentity";
  if (item.type === "expression") return "expression";
  if (item.type === "pose") return "bodyType";
  if (item.type === "outfit") return "wardrobe";
  if (item.type === "negative_constraint") return "forbiddenChanges";
  return "visualTraits";
}

function characterValueForContentItem(item: ContentItemDto) {
  return item.promptZh.trim() || item.nameZh;
}

function appendText(current: string, value: string) {
  const normalized = value.trim();
  if (!normalized) return current;
  const parts = splitList(current);
  if (parts.includes(normalized)) return current;
  return [...parts, normalized].join(", ");
}

function versionToForm(version: CharacterVersionDto | null): CharacterFormState {
  if (!version) return emptyForm;
  return {
    category: readVersionCategory(version),
    presetKey: typeof version.metadata.presetKey === "string" ? version.metadata.presetKey : "",
    name: version.name,
    description: version.description,
    ageIdentity: version.ageIdentity ?? "",
    facialFeatures: version.facialFeatures.join(", "),
    hairstyle: version.hairstyle ?? "",
    visualTraits: version.visualTraits.join(", "),
    wardrobe: version.wardrobe.join(", "),
    colorPalette: version.colorPalette.join(", "),
    bodyType: version.bodyType ?? "",
    expression: version.expression ?? "",
    consistencyNotes: version.consistencyNotes.join(", "),
    forbiddenChanges: version.forbiddenChanges.join(", ")
  };
}

function characterCategoryLabel(category: CharacterCategory) {
  return characterCategories.find((item) => item.id === category)?.label ?? "角色";
}

function readCharacterCategory(character: CharacterDto): CharacterCategory {
  const metadataCategory = readCategory(character.metadata.category);
  if (metadataCategory) return metadataCategory;
  return readVersionCategory(character.latestVersion);
}

function readVersionCategory(version: CharacterVersionDto | null): CharacterCategory {
  return readCategory(version?.metadata.category) ?? "protagonist";
}

function readCategory(value: unknown): CharacterCategory | null {
  return characterCategories.some((item) => item.id === value) ? (value as CharacterCategory) : null;
}

function readPresetLabel(character: CharacterDto) {
  const key =
    typeof character.metadata.presetKey === "string"
      ? character.metadata.presetKey
      : typeof character.latestVersion?.metadata.presetKey === "string"
        ? character.latestVersion.metadata.presetKey
        : "";
  if (!key) return null;
  return characterPresets.find((preset) => preset.key === key)?.title ?? key;
}

function splitList(value: string) {
  return value
    .split(/[,，\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}
