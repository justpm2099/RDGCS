# RDGCS AI 艺术家协作工作台任务拆解

日期：2026-07-11

依据：`docs/product/RDGCS MVP PRD.md` v0.2、`docs/tasks/Creative OS 优化任务拆解.md`、当前项目创建/Prompt/任务队列/Creative Graph/内容资产库实现，以及 2026-07-10 至 2026-07-11 的真实 provider 验证记录。

## 1. 背景判断

RDGCS 已经具备从自然语言到标签、Prompt、任务队列、资产、反馈、Creative Graph 的基础闭环。但当前主交互仍偏固定工作流和工程对象：

- 用户需要理解“项目、标签、Prompt、任务、资产”等系统术语。
- 创建项目主要依赖表单/步骤，不够像真实创作协商。
- 当前 provider 的内容边界、速度和稳定性差异很大，失败任务需要沉淀为创意资产并等待其他模型执行。
- 普通用户更自然的表达方式是“和懂创作的人聊想法”，不是填写复杂参数。

追加确认：

- 当前项目原有功能骨架已经较丰富，图片、漫画、视频、短剧、Prompt、任务队列、资产库、Creative Graph、反馈、内容资产库和 AI Center 均可作为新功能底座。
- AI 艺术家协作工作台第一阶段是“新增前端测试验证操作台”，不是推倒原有系统从零开始。
- 后端 API、数据库表、任务队列、内容资产、Prompt Artifact 和项目 metadata 优先复用现有实现。
- 只有当现有对象无法表达 Chatbox 会话、动态节点、Provider 测试记录或模型能力档案时，才新增 API 或数据库表。
- 目标是把原功能升级为更自然的协作入口，同时保留现有工作流作为结构化编辑、审计和高级操作能力。

因此下一阶段应把 RDGCS 的主入口升级为“AI 艺术家协作工作台”：

```text
普通用户提供想法、背景、偏好和判断
-> AI 艺术家以画家/摄影师/平面设计师/诗人/小说作家/导演等角色协商创作方案
-> 对话结果落成可回溯的创作节点
-> 用户确认后提交给合适模型或工具链
-> 结果进入资产与评价闭环
-> 可回到任意节点继续修改
```

## 2. 产品原则

1. AI 艺术家不是单一人格，而是专业角色集合。
2. Chatbox 不是普通聊天窗口，而是动态工作流编辑器。
3. 固定工作流不废弃，转为结构化视图、审计视图和高级编辑视图。
4. Prompt 不是最高层用户资产；最高层资产是创作目标、背景、角色、风格、分镜、版本关系和评价结果。
5. 生成失败不是创意失败；任务应可保存为创意资产，后续换 provider 继续执行。
6. Provider Lab 是必要页面，用于记录模型能力边界，而不是把所有失败都归因于 prompt。
7. 所有自动修改都必须可解释、可回退、可被用户确认。

## 3. 目标形态

### 3.1 AI 艺术家页面

建议新增前端测试验证主入口：`AI 艺术家`。

第一阶段不要替换现有图片、漫画、视频、短剧页面，而是新增一个并行操作台，用来验证 Chatbox + 动态工作流是否能复用并串联现有能力。验证稳定后，再决定是否把它升级为默认入口。

第一版布局：

```text
左侧 / 主区：Chatbox 对话协商
右侧：创作包结构化预览
底部操作：保存创意资产 / 提交生成 / 切换 provider / 打开节点编辑
```

创作包预览至少包含：

- 创作目标
- 创作背景
- 表达观点
- 受众共识
- 表达边界
- 艺术家角色
- 风格和媒介
- 场景/角色/物件
- 分镜或版式
- Prompt 版本
- Provider 策略
- 生成/失败/资产状态

### 3.2 艺术家角色

第一版预设角色：

| 角色 | 负责内容 | 典型输出 |
|---|---|---|
| 画家 | 色彩、笔触、艺术风格、画面气质 | 绘画风格建议、色彩板、画面语言 |
| 摄影师 | 镜头、焦段、光线、构图、质感 | 摄影 prompt、镜头语言、光线方案 |
| 平面设计师 | 版式、视觉层级、传播效率 | 海报结构、信息层级、社媒图方案 |
| 诗人 | 意象、隐喻、节奏、短句 | 标题、短文案、意象系统 |
| 小说作家 | 人物、叙事、世界观、冲突 | 故事梗概、人物动机、章节/场景 |
| 导演 | 分镜、节奏、场面调度、表演 | shot list、分镜节奏、动作设计 |
| 漫画分镜师 | 格间节奏、角色连续性、动作可读性 | 2x2 / 多格漫画 storyboard |
| 广告创意总监 | 受众、卖点、传播场景、品牌语气 | 广告创意 brief、传播角度 |

### 3.3 动态工作流节点

建议新增 `artist_workflow_nodes` 或先复用现有 Project metadata + Prompt metadata，第一版可不急于建新表。

节点类型建议：

- `creative_goal`
- `creative_background`
- `audience`
- `boundary`
- `artist_role`
- `creative_method`
- `style_direction`
- `scene_design`
- `character_design`
- `storyboard`
- `layout`
- `prompt`
- `provider_strategy`
- `generation_result`
- `evaluation`
- `revision_plan`

每个节点应记录：

- 节点类型
- 当前内容
- 来源对话消息
- 状态：draft / confirmed / superseded
- 版本
- 更新时间

### 3.4 Provider Lab

建议新增页面：`Provider Lab / 模型实验室`。

能力：

- 选择 provider、model、route。
- 输入或选择创意资产 / Prompt Artifact。
- 发起功能测试或真实生成。
- 记录状态码、耗时、错误码、样图、provider 原始返回摘要。
- 将测试结论写入模型能力档案。
- 支持标注适用范围：普通风景、商业图、漫画、儿童题材、成人审美、视频等。
- 支持把失败任务保存为创意资产并标记待第二 API 执行。

### 3.5 Question Selection / 题库与答案库

AI 艺术家 SOP、项目创建、标签确认、创作细节矩阵、Provider 策略、生成失败后的下一步选择、评价后的改稿确认，本质上都会反复进入 Q&A 模式。

因此第一版应把当前 AI 艺术家页面里的“单窗口选择题向导”抽象成通用 `QuestionSelection` 组件，而不是只作为 `ArtistWorkbenchView` 的内联 UI。

产品判断：

- Question Selection 不是普通表单，而是“创作决策采集器”。
- 问题和答案都应是可持久化、可回溯、可复用的数据。
- 大部分答案并不是无限自由文本，而是有限选择范围：标签、维度、风格、媒介、受众、边界、Provider 能力、生成策略、改稿策略等。
- 自定义回答仍然需要保留，但应归一化为结构化答案，并可沉淀为新的候选选项。
- Chatbox 可以负责解释和追问，但真正进入系统记忆的应是 `question -> answer -> workflow node / tag / metadata` 的结构化结果。

第一版交互能力：

- 单选题。
- 多选题。
- 自定义补充。
- 可跳过。
- 可上一题回改。
- 展示当前题进度。
- 展示已选答案摘要。
- 输出标准化 `QuestionAnswer`。

短期先不急于新增数据库表。第一阶段把题库定义在前端配置或内容库 metadata 中，把答案写入 `projects.metadata.aiArtistWorkbench.questionAnswers`，并同步映射到 `workflowNodes`。当 AI 艺术家、项目创建、标签确认等多个功能都稳定复用后，再升级为正式题库/答案库表。

## 4. 数据与 API 方向

### 4.0 实现策略

第一阶段实现原则：

- 前端新增页面和局部状态，尽量复用已有 API。
- 项目创建、Prompt 编译、任务入队、资产入库、反馈、内容资产保存仍走现有后端链路。
- 动态工作流节点可先写入 `projects.metadata` 或 Prompt/content item metadata。
- Chatbox 会话可先作为项目 metadata 或内容资产扩展字段保存；只有需要独立检索、分页、版本对比时再新增表。
- Provider Lab 第一版可先复用 AI Center config、真实生成接口和本地样图记录；稳定后再新增 `provider_capability_reports`。

### 4.1 短期复用现有对象

第一阶段优先复用：

- `projects.metadata.creativeProfile`
- `projects.metadata.creativeBackground`
- `projects.metadata.creativeVisualRole`
- `prompt_artifacts`
- `generation_jobs`
- `assets`
- `content_packs/content_items/content_usages`
- `creative_graph_edges`
- `workflow_runs/workflow_steps`

保存创意资产时：

- 使用内容库 `content_items` 保存可复用创意任务。
- 使用 `content_usages` 关联项目、Prompt、分镜或 production bible。
- 在项目 metadata 写入 `creativeAssetStatus`，标记 pending provider、失败原因和后续建议。

Question Selection 第一阶段优先复用：

- `projects.metadata.aiArtistWorkbench.questionAnswers`
- `projects.metadata.aiArtistWorkbench.workflowNodes`
- `projects.metadata.creativeProfile`
- `projects.metadata.creativeDetailMatrix`
- `content_packs/content_items`，用于后续沉淀可复用题库、选项库或行业模板。

### 4.2 后续新增对象

当 Chatbox 动态工作流稳定后，再评估新增：

- `artist_sessions`
- `artist_messages`
- `artist_workflow_nodes`
- `provider_capability_reports`
- `question_banks`
- `question_items`
- `question_options`
- `question_answers`

不要一开始就重构所有现有表。

### 4.3 Question Selection 数据模型草案

建议先在前端 TypeScript 层定义以下模型，稳定后再迁移到数据库：

```ts
type QuestionType = "single" | "multiple" | "text" | "scale" | "hybrid";

type QuestionDefinition = {
  questionKey: string;
  domain: "artist_sop" | "project_creation" | "image" | "comic" | "provider" | "feedback";
  type: QuestionType;
  title: string;
  description?: string;
  required?: boolean;
  outputNodeType?: string;
  options: QuestionOption[];
  version: number;
  metadata?: Record<string, unknown>;
};

type QuestionOption = {
  optionKey: string;
  label: string;
  value: string;
  description?: string;
  tags?: string[];
  mapsTo?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
};

type QuestionAnswer = {
  questionKey: string;
  selectedOptionKeys: string[];
  customText?: string;
  resolvedValue: string | string[] | number | Record<string, unknown>;
  source: "user" | "ai_suggested" | "default";
  answeredAt: string;
  version: number;
};
```

映射关系：

- `QuestionAnswer.questionKey` 可映射到 SOP step、tag dimension、matrix field、workflow node type。
- `QuestionOption.mapsTo` 可映射到标签、风格、Provider 策略、Prompt 片段、内容资产引用。
- `QuestionAnswer.resolvedValue` 是后续 Prompt 编译、工作流节点、资产保存真正消费的结构化值。

当前入库策略结论：

- 第一阶段继续使用前端 question bank 配置 + `projects.metadata.aiArtistWorkbench.questionAnswers` / `questionAnswerMaps`。
- 可复用题库模板优先沉淀到 `content_packs/content_items`，便于与素材库、模板库共用审核、启用、来源和 license 机制。
- 暂不新增 `question_*` 表；当至少 3 个功能模块稳定复用 Question Engine，且出现独立检索、分页、题库版本对比、题库权限需求时，再迁移到正式题库表。

## 5. 任务拆分

### ARTIST-M0：产品与信息架构收口

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| ARTIST-M0-001 | P0 | Done | 更新 PRD 产品定位为“人类与 AI 艺术家协作工作台” | `docs/product/RDGCS MVP PRD.md` 已更新 |
| ARTIST-M0-002 | P0 | Done | 新增 AI 艺术家协作任务拆解文档 | 本文档已新增 |
| ARTIST-M0-003 | P0 | Done | 梳理现有对象到动态工作流节点的映射 | 已以 `projects.metadata.aiArtistWorkbench.workflowNodes` 映射 goal/background/audience/boundary/role/style/storyboard/prompt/provider_strategy |
| ARTIST-M0-004 | P1 | Done | 确认导航与命名调整 | 主入口已增加“AI 艺术家”；现有工作流作为结构化视图保留 |

### ARTIST-M1：AI 艺术家 Chatbox MVP

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| ARTIST-M1-001 | P0 | Done | 新增 AI 艺术家页面骨架 | 已新增左侧 Chatbox、右侧创作包预览、底部操作栏 |
| ARTIST-M1-002 | P0 | Done | 定义 Artist Role schema 与预设角色 | 已支持画家/摄影师/平面设计师/诗人/小说作家/导演/漫画分镜师/广告创意总监 |
| ARTIST-M1-003 | P0 | Done | Chatbox 生成结构化创作包 | 对话后可得到 goal/background/audience/boundary/role/style/storyboard/prompt/provider_strategy |
| ARTIST-M1-006 | P0 | Done | 修正为业务 SOP 驱动交互 | 用户先选择任务类型和 AI 角色，再由右侧 SOP 引导 Chatbox 一步步完成需求 |
| ARTIST-M1-007 | P0 | Done | 修正为单窗口选择题向导 | 不再一次性铺满任务/角色/SOP；用户每次只处理一道选择题，选完自动进入下一题，可上一题回改 |
| ARTIST-M1-008 | P0 | Done | 抽象通用 QuestionSelection 组件 | 已新增 `features/questions/QuestionSelection.tsx`，AI 艺术家页面改用组件渲染问题 |
| ARTIST-M1-009 | P0 | Done | 定义 QuestionDefinition / QuestionOption / QuestionAnswer 前端类型 | 已新增 `features/questions/types.ts`，任务选择、角色选择、SOP 问题均转换为标准 question/answer |
| ARTIST-M1-004 | P1 | Done | 支持从 Chatbox 创建项目 | AI 艺术家保存、提交或从创意资产恢复时可创建项目并写入 metadata |
| ARTIST-M1-005 | P1 | Done | 支持从 Chatbox 修改已有节点 | AI 艺术家页新增节点修改指令，可识别“回到第 N 格 / 修改风格 / 改受众 / 改 Provider 策略”等意图 |

### ARTIST-M2：动态工作流节点与版本

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| ARTIST-M2-001 | P0 | Done | 第一版节点模型落地到 metadata | AI 艺术家页面可将 confirmed workflow nodes 写入 project metadata |
| ARTIST-M2-005 | P0 | Done | QuestionAnswer 落地到项目 metadata | 保存项目、保存创意资产、创建 Prompt Artifact、提交生成时均写入 `projects.metadata.aiArtistWorkbench.questionAnswers` |
| ARTIST-M2-006 | P0 | Done | QuestionAnswer 映射 workflow node | 已在 metadata 中保留原创作包节点，并追加 `question.*` workflow nodes 记录标准化答案 |
| ARTIST-M2-002 | P1 | Done | 节点版本记录 | `aiArtistWorkbench.nodeVersions` 已记录节点历史，确认编辑追加版本，可恢复上一版 |
| ARTIST-M2-003 | P1 | Done | 节点与 Prompt Artifact 关系写入 Creative Graph | 创建 AI 艺术家 Prompt 后写入 `question_answer/artist_workflow_node -> prompt_artifact` 关系 |
| ARTIST-M2-004 | P2 | Done | 节点级编辑 UI | 结构化创作包和分镜节点支持草稿、确认、取消、上一版 |

### ARTIST-M3：创意资产保存与再执行

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| ARTIST-M3-001 | P0 | Done | 将“保存为创意资产”做成正式入口 | AI 艺术家页面可保存到 `ai_artist_creative_assets` 内容包，并在有 Prompt 时写 usage |
| ARTIST-M3-002 | P0 | Done | 创意资产列表与筛选 | AI 艺术家页已新增创意资产工作台，可按任务、状态、关键词/provider/失败原因筛选 |
| ARTIST-M3-003 | P1 | Done | 创意资产重新打开为项目 | 可从内容资产恢复 artistPackage/questionAnswers/messages，并恢复为新项目 |
| ARTIST-M3-004 | P1 | Done | 创意资产提交给不同 provider | 可选择 AI Center image route，将创意资产重新创建 Prompt Artifact 并入队 |

### ARTIST-M4：Provider Lab / 模型实验室

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| ARTIST-M4-001 | P0 | Done | 新增 Provider Lab 页面 | 已可选择 provider/model/route，输入测试 prompt |
| ARTIST-M4-002 | P0 | Done | 保存测试记录 | 第一版记录状态、耗时、错误和 job id 到 localStorage，后续再入库 |
| ARTIST-M4-003 | P1 | Done | 模型能力档案 | Provider Lab 已综合 route、localStorage 测试记录和 observability 展示适用标签、速度、失败模式、内容边界 |
| ARTIST-M4-004 | P1 | Done | 同一 Prompt 多模型比较 | Provider Lab 支持勾选多个 route，用同一 Prompt 依次创建测试/队列记录 |
| ARTIST-M4-005 | P1 | Done | Provider 建议策略 | AI 艺术家页根据 Provider Lab 样本和当前项目 job 历史推荐主提交 route，并可写回 Provider 策略节点 |

### ARTIST-M5：生成与评价闭环接入

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| ARTIST-M5-001 | P0 | Done | Chatbox 提交生成接入现有队列 | AI 艺术家创作包可创建 image prompt artifact 并提交到 `generation_jobs` |
| ARTIST-M5-002 | P1 | Done | 生成失败后自动建议下一步 | AI 艺术家页展示失败 job 的用户可读原因，并提供保存资产、换 provider、修改节点、重试、进入 Provider Lab |
| ARTIST-M5-003 | P1 | Done | 评价结果回写 Chatbox | AI 艺术家页可对已生成资产发起审稿，报告会写回 Chatbox 并形成 `evaluation` 节点版本 |
| ARTIST-M5-004 | P2 | Done | 用户可通过对话确认改稿方案 | 改稿方案会形成 `revision_plan` 节点，确认应用后派生 Prompt，或直接重新入队 |

### ARTIST-M6：Question Selection 题库与答案库

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| ARTIST-M6-001 | P0 | Done | 创建通用 `QuestionSelection` 组件 | 已支持 single/multiple/hybrid/text，输出标准 `QuestionAnswer` |
| ARTIST-M6-002 | P0 | Done | 将 AI 艺术家 SOP 改为 QuestionSelection 驱动 | `ArtistWorkbenchView` 已改为状态编排，问题选择 UI 由 `QuestionSelection` 承载 |
| ARTIST-M6-003 | P0 | Done | 将任务选择、角色选择、SOP 问题统一为 QuestionDefinition | 当前 AI 艺术家向导所有题目都由同一 schema 渲染 |
| ARTIST-M6-004 | P0 | Done | 将答案保存到项目 metadata | 已保存到 `aiArtistWorkbench.questionAnswers`，并与 `workflowNodes` 同步 |
| ARTIST-M6-005 | P1 | Done | 支持多选题与自定义补充混合模式 | `QuestionSelection` 已支持 multiple/hybrid 多选、自定义补充、resolvedText、selectedOptionValues |
| ARTIST-M6-006 | P1 | Done | 题库选项映射标签/维度/Prompt 片段 | `QuestionOption.mapsTo` 已写入 `QuestionAnswer.mapsTo`、`questionAnswerMaps` 和 `question.*` workflow node metadata |
| ARTIST-M6-007 | P1 | Done | 评估题库入库策略 | 当前结论：短期前端配置 + `content_items`，暂不建 `question_*` 表，待 3 个以上模块稳定复用后再迁移 |
| ARTIST-M6-008 | P2 | Done | 题库管理 UI | 已新增 `QuestionBankPanel`，可查看当前题库、选项、版本和 mapsTo 映射 |

## 6. 未完成任务合并执行块

为降低任务碎片化，后续不再按单个 Pending 小项逐个推进，而是按“可一起设计、一起实现、一起验收”的大任务块执行。小任务编号继续保留，用于验收追踪和防止遗漏。

### BLOCK-A：Question Engine 产品化

状态：Done（2026-07-11）

目标：把 `QuestionSelection` 从“AI 艺术家页面可用组件”升级为可被项目创建、标签确认、失败处理、改稿确认等流程复用的题库/答案基础设施。

覆盖任务：

- `ARTIST-M6-005`：支持多选题与自定义补充混合模式。
- `ARTIST-M6-006`：题库选项映射标签/维度/Prompt 片段。
- `ARTIST-M6-007`：评估题库入库策略。
- `ARTIST-M6-008`：题库管理 UI。

交付内容：

- `QuestionAnswer` 支持“多选 + 自定义补充”的混合 resolved value。
- `QuestionOption.mapsTo` 可被创作包生成、Prompt 编译、metadata/workflow node 消费。
- 明确题库先继续使用前端配置 / `content_items`，还是新增 `question_*` 表。
- 第一版题库管理能力至少支持查看题目、选项、版本、启用状态。

验收标准：

- AI 艺术家角色、风格、边界等问题可多选并追加用户文本。
- 保存项目后，答案、选项 key、自定义文本、映射结果均可在 metadata 中回溯。
- 至少一个非 AI 艺术家流程能够复用 `QuestionSelection` 或其 schema。

### BLOCK-B：创意资产工作台

状态：Done（2026-07-11）

目标：让 AI 艺术家生成的创作包不只是能保存，而是能被检索、重新打开、换 provider 再执行。

覆盖任务：

- `ARTIST-M1-004`：支持从 Chatbox 创建项目。
- `ARTIST-M3-002`：创意资产列表与筛选。
- `ARTIST-M3-003`：创意资产重新打开为项目。
- `ARTIST-M3-004`：创意资产提交给不同 provider。

交付内容：

- 创意资产列表页或内容库筛选视图，支持按任务类型、题材、状态、provider strategy、失败原因筛选。
- 从创意资产恢复项目上下文、`artistPackage`、`questionAnswers`、workflow nodes。
- 从创意资产直接创建项目或绑定已有项目。
- 支持选择当前 provider、第二 API、mock provider 或 Provider Lab route 重新入队。

验收标准：

- 保存的 `ai_artist_creative_assets` 可在 UI 中被找到、打开、恢复和再执行。
- 失败或等待 provider 的创意资产不丢失，能继续进入生成队列。
- 重新执行后可关联新 Prompt Artifact / generation job。

### BLOCK-C：节点编辑、版本与 Creative Graph

状态：Done（2026-07-11）

目标：把创作包从“可保存的结构化结果”升级为“可回到任意节点修改、保留版本、进入 Creative Graph 的创作链路”。

覆盖任务：

- `ARTIST-M1-005`：支持从 Chatbox 修改已有节点。
- `ARTIST-M2-002`：节点版本记录。
- `ARTIST-M2-003`：节点与 Prompt Artifact 关系写入 Creative Graph。
- `ARTIST-M2-004`：节点级编辑 UI。

交付内容：

- 右侧结构化创作包支持节点级编辑、确认、取消和恢复上一版。
- Chatbox 可识别“回到第 N 格 / 修改风格 / 改受众 / 改 Provider 策略”等节点修改意图。
- 节点修改后保留历史版本，当前版本可生成新 Prompt。
- Creative Graph 写入“问题答案/节点 -> Prompt -> Job -> Asset”的关系。

完成记录：

- AI 艺术家结构化创作包已改为节点级草稿编辑，支持确认、取消和恢复上一版。
- 新增 `aiArtistWorkbench.nodeVersions`，老项目或创意资产缺少版本时会从当前 `artistPackage` 自动生成 v1。
- 新增 Chatbox 节点修改指令输入，可将“修改风格 / 改受众 / 改 Provider 策略 / 回到第 N 格”等意图映射到具体节点。
- 新增项目级 Creative Graph 写边 API，AI 艺术家 Prompt 创建后会写入 `question_answer -> artist_workflow_node -> prompt_artifact` 和 `artist_workflow_node -> prompt_artifact` 关系。

验收标准：

- 修改任一节点不会覆盖历史版本。
- 从 Prompt、Job、Asset 回看时能追溯到关键 QuestionAnswer 和 workflow node。
- 用户能从结构化预览或 Chatbox 回改节点并派生新 Prompt。

### BLOCK-D：Provider Intelligence 与失败恢复

状态：Done（2026-07-11）

目标：把 Provider Lab 从“测试记录页面”升级为模型能力档案和失败恢复策略中心。

覆盖任务：

- `ARTIST-M4-003`：模型能力档案。
- `ARTIST-M4-004`：同一 Prompt 多模型比较。
- `ARTIST-M4-005`：Provider 建议策略。
- `ARTIST-M5-002`：生成失败后自动建议下一步。

交付内容：

- Provider 能力档案：题材适用范围、速度、失败模式、内容边界、最近样本。
- 同一 Prompt 可选择多个 route/provider 对比测试。
- AI 艺术家根据题材、风险、历史失败模式推荐 provider。
- 生成失败后提供明确选择：保存创意资产、换 provider、修改节点、重试、进入 Provider Lab。

完成记录：

- Provider Lab 新增 Provider 能力档案，综合 AI Center route、浏览器本地测试记录和 `/api/observability/summary` 的 provider stats。
- Provider Lab 支持勾选多个 route，对同一 Prompt 依次创建测试记录或图片队列任务，用于比较 provider/model。
- AI 艺术家页新增主提交 route 选择和 Provider Intelligence 面板，可应用推荐 provider 并写回 `providerStrategy` 节点版本。
- AI 艺术家页会展示最近失败 generation job，并将 errorCode/errorMessage 转成人可读原因，提供保存创意资产、换 provider、修改节点、重试、进入 Provider Lab 的动作。

验收标准：

- 失败 job 的错误信息可转成用户可理解的下一步建议。
- Provider Lab 记录可反向影响 AI 艺术家的 providerStrategy。
- 同一创意至少可对比两个 route/provider 的结果或队列记录。

### BLOCK-E：评价回写与改稿闭环

状态：Done（2026-07-11）

目标：把 AI 审稿、反馈和改稿建议接回 Chatbox 与节点系统，让用户可以用对话确认改稿方案。

覆盖任务：

- `ARTIST-M5-003`：评价结果回写 Chatbox。
- `ARTIST-M5-004`：用户可通过对话确认改稿方案。

交付内容：

- 评价结果可在 AI 艺术家对话中解释，并形成 `evaluation` / `revision_plan` 节点。
- 用户说“采用第 2 条建议”“只改色彩”“保留构图但换风格”时，可派生新节点版本和新 Prompt。
- 改稿方案与原 asset、evaluation report、prompt artifact 建立关联。

完成记录：

- AI 艺术家页新增“评价回写与改稿”面板，可选择已生成资产并读取/刷新审稿记录。
- 可从 AI 艺术家页直接调用资产 AI 审稿，审稿摘要会写回 Chatbox，并追加 `evaluation` 节点版本。
- 可从审稿报告生成改稿方案，方案摘要会写回 Chatbox，并追加 `revision_plan` 节点版本。
- 用户可确认应用改稿方案，生成新的 Prompt Artifact 并同步当前 Prompt 节点版本；也可应用方案并重新入队生成。
- 改稿链路继续复用现有 Evaluation Report / Improvement Plan API 和 Creative Graph `reviewed_by/improves` 关系。

验收标准：

- 从一个已生成 asset 发起审稿后，AI 艺术家页面能看到审稿总结和改稿选项。
- 用户确认改稿方案后，可生成新 Prompt Artifact 并重新入队。
- 改稿链路可在 Creative Graph 或 metadata 中追溯。

## 7. 执行顺序

1. ARTIST-M0-003：节点映射设计。
2. ARTIST-M1-001：AI 艺术家页面骨架。
3. ARTIST-M1-002：Artist Role schema 与预设角色。
4. ARTIST-M1-003：Chatbox 到创作包结构化输出。
5. ARTIST-M3-001：保存为创意资产正式入口。
6. ARTIST-M4-001：Provider Lab 页面骨架。

Question Selection 基础组件、`BLOCK-A`、`BLOCK-B`、`BLOCK-C`、`BLOCK-D` 和 `BLOCK-E` 已完成。完整闭环验收已通过，并已进入产品验收后收口：

1. 补充 AI 艺术家完整闭环人工 UI 验收清单。
2. 修复审稿/改稿闭环中的细节交互。
3. 评估题库 / Provider 档案是否正式入库。

### 7.1 2026-07-11 完整闭环验收记录

新增可重复验收脚本：

```bash
pnpm validation:ai-artist-loop
```

本轮已使用 mock 图片 worker 跑通：

```text
SOP -> 创作包 -> Prompt -> 生成 -> 审稿 -> 改稿 -> 再生成
```

验收结果：

- 创建 AI 艺术家项目并写入 `aiArtistWorkbench.artistPackage/questionAnswers/nodeVersions/workflowNodes`。
- 创建 AI 艺术家 Prompt Artifact。
- 写入 `question_answer/artist_workflow_node -> prompt_artifact` Creative Graph 关系。
- 提交 image generation job，mock worker 生成初始 asset。
- 对初始 asset 创建 Evaluation Report。
- 从 Evaluation Report 创建 Improvement Plan。
- 确认应用 Improvement Plan，派生新 Prompt Artifact。
- 使用改稿 Prompt 重新入队，mock worker 生成再生成 asset。
- Creative Graph 验证包含 `asset -> evaluation_report`、`evaluation_report -> improvement_plan`、`improvement_plan -> prompt_artifact`、`improvement_plan -> generation_job`。

最近一次验收输出：

```text
projectId: 418e745f-a889-4965-9293-444603f6e9df
initialAssetId: 8b204035-39f4-4829-bac3-972598ca175f
evaluationReportId: 5c8dcbf6-8601-4912-b474-83dbdb48b229
improvementPlanId: 81b36793-8681-4153-8a97-1a963b6aaef3
appliedPromptArtifactId: 68bf236e-9df9-4ae2-a2e1-fcbcbd8652a2
regeneratedJobId: e16dbdad-b9e2-4453-b211-55a94ce4ba9b
regeneratedAssetId: 43dce537-f01a-4103-a637-8b75096925b1
graphEdges: 31
```

### 7.2 2026-07-11 验收后收口结论

人工 UI 验收清单已补充到 `docs/validation/人工验收清单.md`，新增 `AI 艺术家完整闭环验收`，覆盖：

- `QuestionSelection` SOP 问答、题库面板与答案回写。
- 创作包节点编辑、节点版本、Chatbox 节点修改指令。
- Prompt Artifact、生成队列、资产回收、创意资产工作台。
- Provider Lab、Provider Intelligence、失败恢复动作。
- Evaluation Report、Improvement Plan、应用方案、重新入队与 Creative Graph 追溯。
- 桌面与 390px 窄屏的人工视觉检查。

本轮修复的细节交互：

- `regenerateRevisionPlan` 重新入队时同步写入 Prompt 节点版本，并向 Chatbox 追加“采用并重新入队”消息，避免用户看不到 Prompt 已被改稿方案接管。
- `EvaluationList` 不再用评价文本本身作为 React key，避免相同建议项导致列表 key 冲突。

题库正式入库评估：

- 当前结论：暂不新增 `question_*` 表。
- 继续使用前端题库配置、`projects.metadata.aiArtistWorkbench.questionAnswers/questionAnswerMaps` 和 `content_items` 承载可复用模板。
- 原因：目前已经跨 AI 艺术家与 Provider Lab 复用，但还没有稳定到需要独立检索、分页、权限、版本对比和运营管理的程度。
- 触发迁移条件：至少 3 个模块稳定复用 Question Engine，且出现独立题库管理、题目版本发布、答案统计分析、权限隔离或跨项目检索需求。
- 下一步候选：项目创建 Wizard、标签确认、创作细节矩阵、失败恢复选择、评价后改稿确认接入同一 schema。达到触发条件后再设计 `question_banks/question_definitions/question_options/question_answers`。

Provider 档案正式入库评估：

- 当前结论：暂不新增正式 Provider 档案表。
- 继续使用 AI Center route/provider 配置、`generation_jobs` 观测数据、`/api/observability/summary` 和 Provider Lab localStorage 样本。
- 原因：能力档案目前仍以本地实验、mock/少量样本和单用户体验为主，尚未形成需要团队共享、跨浏览器持久化、审核状态或长期趋势分析的强需求。
- 触发迁移条件：需要跨浏览器保存 Provider Lab 样本、多人共享能力评分、追踪 provider/model 历史表现、按标签检索成功案例、或把推荐策略作为可审计配置发布。
- 下一步候选：先设计 `provider_test_runs/provider_capability_reports` 草案，待人工 UI 验收发现真实使用频率后再建表迁移。

第一轮不直接重构 generation worker，也不重写现有项目/标签/Prompt 表。先把新前端测试操作台跑通，验证它能调用并串联原有项目、Prompt、任务队列、资产和内容库能力，再逐步加深数据模型。

## 8. 验收样例

样例 1：社会议题图

```text
用户：我想表达“童年不该被以后绑架”。
AI 艺术家：建议使用平面设计师 + 绘本插画师 + 导演。
系统形成 2x2 四格创作包。
当前 provider 超时后，保存为创意资产，标记待第二 API。
```

样例 2：普通低风险风景图

```text
用户：宁静的夏天，乡村，树荫，河流，江南。
AI 艺术家：建议摄影师/风景画家角色。
系统生成风景 Prompt，提交当前主 provider。
结果入草稿箱，记录 provider 成功样本。
```

## 9. 风险与边界

| 风险 | 说明 | 应对 |
|---|---|---|
| Chatbox 变成无结构闲聊 | 对话结果无法复用 | 每轮对话必须尝试落到结构化节点 |
| 过早重构数据模型 | 影响已稳定图片/漫画闭环 | 第一阶段复用 metadata/content_items/graph |
| 把新功能误当成重做系统 | 破坏原有成熟流程 | 新增并行测试操作台，复用原后端与数据库 |
| AI 艺术家擅自改用户意图 | 作品漂移 | 所有关键节点需用户确认，可回退 |
| Provider 能力被误判 | 当前模型限制被当成创意限制 | Provider Lab 单独记录模型边界 |
| UI 复杂度上升 | 普通用户迷失 | Chatbox 为主，高级结构视图可折叠 |

## 10. 开发前用户确认清单

以下事项需要在正式编码前优先确认。确认后即可进入第一轮开发，不再额外等待产品讨论。

### 10.1 必须确认

| 编号 | 确认项 | 建议默认值 | 影响任务 |
|---|---|---|---|
| CONFIRM-001 | 新页面名称 | `AI 艺术家` | ARTIST-M1-001、导航入口 |
| CONFIRM-002 | 新功能定位 | 并行测试验证操作台，不替换现有图片/漫画/视频/短剧页面 | ARTIST-M1-001、ARTIST-M5-001 |
| CONFIRM-003 | 第一版数据策略 | 优先复用 `projects.metadata`、`prompt_artifacts`、`content_items`、`generation_jobs`、`assets`，暂不新建核心表 | ARTIST-M0-003、ARTIST-M2-001、ARTIST-M3-001 |
| CONFIRM-004 | 第一版 AI 艺术家角色 | 画家、摄影师、平面设计师、诗人、小说作家、导演、漫画分镜师、广告创意总监 | ARTIST-M1-002 |
| CONFIRM-005 | Chatbox 第一版能力边界 | 先做结构化创作包生成，不做完整多轮长期记忆系统 | ARTIST-M1-003、ARTIST-M2-001 |
| CONFIRM-006 | 创作包首批节点 | goal、background、audience、boundary、artist_roles、style、storyboard、prompt、provider_strategy | ARTIST-M0-003、ARTIST-M1-003 |
| CONFIRM-007 | 保存创意资产入口 | AI 艺术家页面底部主操作 + 失败任务详情入口 | ARTIST-M3-001 |
| CONFIRM-008 | Provider Lab 第一版范围 | 先做 provider/model/route 选择、测试 prompt、耗时/错误/样图记录；模型能力档案后置 | ARTIST-M4-001、ARTIST-M4-002 |

### 10.2 可默认执行

以下事项如无反对，可按建议默认值直接执行：

| 编号 | 默认事项 | 默认执行方式 | 影响任务 |
|---|---|---|---|
| DEFAULT-001 | 页面实现方式 | 新增独立 React view，并接入现有 sidebar/nav/router | ARTIST-M1-001 |
| DEFAULT-002 | UI 结构 | 左侧 Chatbox，右侧创作包预览，底部操作栏 | ARTIST-M1-001 |
| DEFAULT-003 | API 策略 | 先复用现有 project/prompt/generation/content APIs，不足处再补小 API | ARTIST-M1-M5 |
| DEFAULT-004 | 存储策略 | 第一版把动态节点写入 project/prompt/content metadata | ARTIST-M2-001 |
| DEFAULT-005 | 验收样例 | 使用“童年不该被以后绑架”和“宁静的夏天，乡村，树荫，河流，江南”作为首批 smoke 场景 | ARTIST-M1-003、ARTIST-M3-001、ARTIST-M4-001 |

### 10.3 确认后执行顺序

确认 `CONFIRM-001` 至 `CONFIRM-008` 后，第一轮执行顺序调整为：

1. ARTIST-M0-003：梳理现有对象到动态工作流节点的映射。
2. ARTIST-M1-001：新增 AI 艺术家页面骨架。
3. ARTIST-M1-002：定义 Artist Role schema 与预设角色。
4. ARTIST-M1-003：Chatbox 生成结构化创作包。
5. ARTIST-M2-001：第一版节点模型落地到 metadata。
6. ARTIST-M3-001：将“保存为创意资产”做成正式入口。
7. ARTIST-M4-001：新增 Provider Lab 页面。
8. ARTIST-M5-001：Chatbox 提交生成接入现有队列。
