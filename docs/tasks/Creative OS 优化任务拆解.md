# RDGCS Creative OS 优化任务拆解

日期：2026-07-08

依据：`project_context.md`、`GPT-discussion/项目外审意见.md`、`docs/tasks/创作定位与细节矩阵任务拆解.md`、`docs/tasks/素材内容库增强任务拆解.md`、`docs/tasks/漫画Batch产品化任务拆解.md`、当前 schema/API/UI 实现。

## 1. 背景判断

外审意见中最值得采纳的判断是：RDGCS 的下一阶段不应继续只堆模型接口，而要把现有图片、漫画、视频、短剧、资产、反馈能力提升为“创作操作系统”的底层骨架。

当前项目已经具备：

- Creative Profile：作品用途、受众、平台、表达语气、细腻等级。
- Creative Detail Matrix：主体、场景、视觉语言、人物细节、叙事象征、负向约束。
- 角色库与角色版本：`characters`、`character_versions`。
- 素材内容库：`content_packs`、`content_items`、`content_usages`。
- Prompt Artifact、Generation Job、Asset、Feedback、Workflow Run/Step 审计。
- 漫画 Batch、视频 Prompt Pack、短剧 Production Bible。

因此，下一步不是从零开始做“创作认知层”，而是把这些已经存在的对象串成可查询、可解释、可评价、可迭代的 Creative OS。

目标闭环：

```text
Creative Brief / Profile
-> Creative Detail Matrix
-> Creative Graph Projection
-> Prompt / Storyboard / Production Pack
-> Generation Jobs
-> Assets
-> Evaluation Agent
-> Feedback / Improve Plan
-> New Version
```

## 2. 产品原则

1. 不急于引入图数据库。第一阶段使用 PostgreSQL 表和 JSONB projection，避免基础设施过早复杂化。
2. Prompt 继续保留为可审计、可导出、可复现的编译产物，但不再作为最高层用户资产。
3. 最高层资产应是 Creative Brief、角色、世界观/场景、风格指南、分镜、版本关系和评价结果。
4. AI Critic 先做“评价与建议”，再做人机确认后的 Prompt 修订；不要一开始全自动重生成。
5. UI 语言逐步降低工程感：`Intent/Tag/Prompt` 可以保留在高级视图，但主流程优先表达为“创作简报、创作设定、生产包、审稿意见、改稿版本”。
6. 所有新增能力必须能被 smoke 或人工验收清单验证；真实模型调用仍用显式环境变量保护。

## 3. 当前缺口

| 缺口 | 当前状态 | 影响 |
|---|---|---|
| 创作对象关系分散 | 各对象已有外键或 metadata，但缺统一关系视图 | 难回答“这个资产为什么这样生成” |
| 版本关系不完整 | Prompt、Tag、Character 有版本，Project/Matrix/Feedback 关系较弱 | 难回溯“哪次设定变更导致结果变化” |
| 反馈未进入质量评价 | 已能记录满意度和问题标签，但没有 AI Critic 总结 | 用户仍需自行判断改稿方向 |
| 改稿计划未结构化 | retry/revise/new variation 有策略字段，但缺 improve plan | 不能稳定从评价生成下一版 Prompt/Matrix |
| UI 术语偏工程 | Prompt、Tag、Job 等概念仍是主视图核心词 | 普通创作者感知像开发工具 |

## 4. 数据模型方向

### 4.1 Creative Graph MVP

建议新增统一关系表，而不是马上替换现有业务表。

建议实体类型：

- `project`
- `creative_profile`
- `creative_detail_matrix`
- `tag_set`
- `prompt_artifact`
- `character`
- `character_version`
- `content_item`
- `comic_panel`
- `video_shot`
- `production_bible`
- `generation_batch`
- `generation_job`
- `asset`
- `feedback_item`
- `evaluation_report`

建议关系类型：

- `derived_from`
- `compiled_from`
- `uses_character`
- `uses_content_item`
- `generated_by`
- `produced_asset`
- `reviewed_by`
- `improves`
- `supersedes`
- `belongs_to_batch`
- `belongs_to_panel`

第一阶段可以新增：

- `creative_graph_edges`
  - `id`
  - `project_id`
  - `source_type`
  - `source_id`
  - `target_type`
  - `target_id`
  - `relation_type`
  - `confidence`
  - `metadata`
  - `created_by`
  - `created_at`

### 4.2 Evaluation Agent MVP

建议新增评价报告表：

- `evaluation_reports`
  - `id`
  - `project_id`
  - `asset_id`
  - `generation_job_id`
  - `prompt_artifact_id`
  - `evaluator_provider`
  - `evaluator_model`
  - `status`
  - `score_overall`
  - `scores`
  - `problem_tags`
  - `strengths`
  - `issues`
  - `improvement_suggestions`
  - `recommended_strategy`
  - `metadata`
  - `created_at`
  - `updated_at`

建议评分维度先固定为：

- Brief alignment：是否符合用途、受众、平台。
- Visual quality：构图、光影、清晰度、完成度。
- Character consistency：角色一致性。
- Narrative clarity：叙事/分镜是否清楚。
- Prompt adherence：是否遵循 Prompt/Matrix。
- Commercial usability：是否具备发布/交付可用性。

## 5. 任务拆分

### COS-M0：基线与路线收口

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| COS-M0-001 | P0 | Done | 阅读外审意见并对照当前代码/文档判断采纳范围 | 已确认采纳 Creative Graph、Evaluation Agent、Version Intelligence 方向 |
| COS-M0-002 | P0 | Done | 创建 Creative OS 优化任务文档 | 本文档已新增 |
| COS-M0-003 | P0 | Done | 盘点现有对象关系来源 | 已输出 project/tag/prompt/job/asset/feedback/character/content usage 的关系映射表 |

### 5.1.1 现有对象关系映射

第一版 Creative Graph 不需要重写业务逻辑，优先从现有 repository 写入点生成关系边。

| 来源写入点 | 当前对象 | 可生成关系 | 目标对象 | 建议 relation_type | 备注 |
|---|---|---|---|---|---|
| `createPromptArtifact` | `tag_set` | Tag Set 编译为 Prompt Artifact | `prompt_artifact` | `compiled_from` | `prompt_artifacts.tag_set_id` 已有外键 |
| `createPromptArtifact` | `prompt_artifact` | Prompt 回滚/编辑派生新版本 | `prompt_artifact` | `derived_from` / `supersedes` | 现有 metadata 有 `source_prompt_artifact_id`、`rollback_from_prompt_artifact_id` |
| `createGenerationBatch` | `prompt_artifact` | Prompt 进入批量生成 | `generation_batch` | `generated_by` | 图片/视频/漫画 batch 都可记录 |
| `createGenerationJob` | `prompt_artifact` | Prompt 进入单个任务 | `generation_job` | `generated_by` | `generation_jobs.prompt_artifact_id` 已有外键 |
| `createGenerationJob` | `generation_batch` | Job 属于 Batch | `generation_job` | `belongs_to_batch` | `generation_jobs.batch_id` 已有外键 |
| `createAsset` | `generation_job` | Job 产出资产 | `asset` | `produced_asset` | `assets.generation_job_id` 已有外键 |
| `createAsset` | `prompt_artifact` | Prompt 产出资产 | `asset` | `produced_asset` | `assets.prompt_artifact_id` 已有外键 |
| `createFeedbackItem` | `asset` | 资产被用户反馈 | `feedback_item` | `reviewed_by` | 反馈可同时关联 asset/job/prompt |
| `createFeedbackItem` | `generation_job` | 任务被用户反馈 | `feedback_item` | `reviewed_by` | 当前 API 会自动补齐可推导关联 |
| `createFeedbackItem` | `prompt_artifact` | Prompt 被用户反馈 | `feedback_item` | `reviewed_by` | 支撑后续改稿建议 |
| `createCharacter` | `asset` | 资产成为角色来源 | `character_version` | `derived_from` | `source_asset_id` 已预留 |
| `createCharacter` | `prompt_artifact` | Prompt 成为角色来源 | `character_version` | `derived_from` | `source_prompt_artifact_id` 已预留 |
| `updateCharacter` | `character_version` | 角色版本派生 | `character_version` | `supersedes` | 可从当前版本号推导上一版 |
| `createContentUsage` | `content_item` | 素材被套用 | `tag_set` / `character` / `comic_panel` / `video_shot` / `production_bible` | `uses_content_item` | `target_type` 已覆盖多个创作对象 |
| 漫画 Batch 创建 | `character_version` | Batch 使用角色版本 | `generation_batch` | `uses_character` | request payload/metadata 已保存 `characterVersionId` |
| 漫画 Batch 创建 | `comic_panel` | Panel 属于 Batch | `generation_job` / `asset` | `belongs_to_panel` | panel 当前在 request payload/metadata 中，第一版可作为虚拟 node |

节点生成策略：

- 对已有真实表的对象，用 `type + id` 作为节点主键。
- 对 `creative_profile`、`creative_detail_matrix`、`comic_panel`、`video_shot` 这类暂存在 metadata/prompt_json/request_payload 内的对象，先用虚拟节点：`project:{id}:creative_profile`、`project:{id}:matrix`、`batch:{id}:panel:{panelId}`。
- Projection API 负责合并真实节点和虚拟节点，避免第一阶段引入过多新表。

### COS-M1：Creative Graph MVP

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| COS-M1-001 | P0 | Done | 新增 `creative_graph_edges` schema 与 repository | 已新增 `infra/sql/010_creative_graph.sql`、运行时 ensure、CRUD helper 和 projection mapper |
| COS-M1-002 | P0 | Done | 在关键写入路径记录 graph edge | tag->prompt、prompt->job、batch->job、job/prompt->asset、asset/job/prompt->feedback、character/content usage 关系可落库 |
| COS-M1-003 | P0 | Done | 新增项目级 graph projection API | `GET /api/projects/:projectId/creative-graph` 已返回 nodes/edges/summary |
| COS-M1-004 | P1 | Done | Dashboard 增加“创作脉络”摘要 | 已展示节点/关系数量、Prompt/资产/审稿/改稿方案指标、关系类型和最近关系 |
| COS-M1-005 | P1 | Done | 资产/Prompt/任务 Drawer 展示来源链路 | 已通过共享 CreativeLineagePanel 展示资产、Prompt 和任务的上下游关系、相邻延展与关系流 |
| COS-M1-006 | P1 | Done | Dashboard 增加项目级创作时间线 | 已基于 graph edges 按时间分组展示 Prompt/任务/资产/审稿/改稿事件，并支持类型筛选 |

### 5.2.1 2026-07-08 Creative Graph MVP 完成记录

- 新增 `creative_graph_edges` 表，支持 `source_type/source_id -> target_type/target_id` 与 `relation_type`。
- 新增运行时迁移 `ensureCreativeGraphSchema`，并新增 SQL 文件 `infra/sql/010_creative_graph.sql`。
- 新增 repository 能力：
  - `createCreativeGraphEdge`
  - `listCreativeGraphEdges`
  - `getCreativeGraphProjection`
- 已在通用写入路径自动记录基础关系：
  - `tag_set -> prompt_artifact`：`compiled_from`
  - `prompt_artifact -> prompt_artifact`：`derived_from`
  - `prompt_artifact -> generation_batch`：`generated_by`
  - `prompt_artifact -> generation_job`：`generated_by`
  - `generation_batch -> generation_job`：`belongs_to_batch`
  - `generation_job/prompt_artifact -> asset`：`produced_asset`
  - `asset/generation_job/prompt_artifact -> feedback_item`：`reviewed_by`
  - `character_version -> character_version`：`supersedes`
  - `content_item -> target`：`uses_content_item`
- 新增 API：`GET /api/projects/:projectId/creative-graph`。
- 验证记录：
  - `pnpm typecheck` 通过。
  - `pnpm build` 通过。
  - `pnpm smoke:api` 通过，smoke project `c93a737f-8499-42d5-9910-c76424b4f432`。
- Creative Graph API 返回 `nodeCount=24`、`edgeCount=31`，包含 `compiled_from/generated_by/belongs_to_batch/produced_asset/reviewed_by/uses_content_item/supersedes`。

### 5.2.2 2026-07-08 Creative Graph 可视化完成记录

- Dashboard 已新增“创作脉络”面板：
  - 展示 graph 节点数、关系数、Prompt、资产、AI 审稿、改稿方案数量。
  - 展示关系类型统计，如编译自、生成任务、产出资产、审稿/反馈、改进等。
  - 展示最近关系流，帮助用户理解项目从设定到生成、审稿、改稿的推进过程。
- 资产详情 Drawer 已新增“创作脉络”面板：
  - 展示项目级节点/关系数量。
  - 展示当前资产直接相关的来源和后续关系，例如 `generation_job -> asset`、`prompt_artifact -> asset`、`asset -> evaluation_report`。
- 前端新增 Creative Graph DTO 类型，复用 `GET /api/projects/:projectId/creative-graph`。
- 验证记录：
  - `pnpm typecheck` 通过。
  - `pnpm build` 通过。
  - `pnpm smoke:ui` 通过，UI smoke project `aa02536c-3755-45ba-94af-b8d83768bdea`。

### 5.2.3 2026-07-08 Prompt/任务 Drawer 来源链路完成记录

- 新增共享前端组件 `CreativeLineagePanel`：
  - 复用 `GET /api/projects/:projectId/creative-graph`。
  - 围绕指定节点展示项目节点数、直接关系数、上游、下游。
  - 以关系流形式展示 `source -> relation -> target`，并补充上游来源、下游去向和一跳相邻延展。
- Prompt 编辑 Drawer 已新增“Prompt 来源链路”：
  - 聚焦当前 `prompt_artifact`。
  - 可查看其来自标签/改稿方案等来源，以及后续生成任务、资产、审稿链路。
- 任务详情 Drawer 已新增“任务来源链路”：
  - 聚焦当前 `generation_job`。
  - 可查看 Prompt 入队来源、资产产出，以及资产后续审稿/改稿延展。
- 资产详情 Drawer 已切换为共享 `CreativeLineagePanel`，避免 graph 标签与展示逻辑重复。
- 验证记录：
  - `pnpm typecheck` 通过。
  - `pnpm build` 通过，保留既有 Vite chunk size 提醒。
  - `pnpm smoke:ui` 通过，UI smoke project `2bd03bc4-97d2-48aa-9380-206531e7ee65`。

### 5.2.4 2026-07-08 Dashboard 创作时间线完成记录

- Dashboard “创作脉络”面板已新增项目级 Creative Timeline：
  - 复用 `GET /api/projects/:projectId/creative-graph` 返回的 edges。
  - 将关系转成用户可读事件，如 Prompt 已编译、任务已入队、资产已产出、AI 审稿完成、改稿链路更新。
  - 按日期分组展示最近 40 条事件。
  - 支持按全部、Prompt、任务、资产、审稿、改稿筛选。
- `CreativeLineagePanel` 补齐后端实际 relation 标签：`produced_asset`、`uses_content_item`、`belongs_to_batch`。
- 验证记录：
  - `pnpm typecheck` 通过。
  - `pnpm build` 通过，保留既有 Vite chunk size 提醒。
  - `pnpm smoke:ui` 通过，UI smoke project `3be8f591-330d-48fd-9d5e-b41a8a9619ab`。

### COS-M2：Version Intelligence

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| COS-M2-001 | P0 | Todo | 定义版本关系写入规范 | Prompt 回滚、Prompt 编辑、角色编辑、Matrix 保存都能写 `supersedes/derived_from` |
| COS-M2-002 | P1 | Todo | Prompt/Matrix/角色变更摘要标准化 | 每次版本变化都有 title/summary/change reason |
| COS-M2-003 | P1 | Todo | 项目级版本时间线 API | 可按时间查看 Brief/Matrix/Prompt/Asset/Feedback 关键版本事件 |
| COS-M2-004 | P2 | Todo | UI 增加“为什么变成现在这样”时间线 | 从项目或资产进入，展示关键设定和生成结果演化 |

### COS-M3：Evaluation Agent MVP

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| COS-M3-001 | P0 | Done | 新增 `evaluation_reports` schema 与 core schema | 已新增表、Zod schema、DTO、repository |
| COS-M3-002 | P0 | Done | 新增 mock evaluator | 已支持根据 Prompt/metadata 生成稳定评分、问题标签和建议 |
| COS-M3-003 | P0 | Done | 新增评价 API | 已新增 `POST /api/assets/:assetId/evaluate`、`GET /api/projects/:projectId/evaluations`、`GET /api/assets/:assetId/evaluations` |
| COS-M3-004 | P1 | Done | 资产 Drawer 接入“AI 审稿”面板 | 用户可发起评价、查看分数、问题、建议和推荐策略 |
| COS-M3-005 | P1 | Todo | 漫画 panel Drawer 接入 panel 级评价 | 可评价单格角色一致性、叙事清晰度、构图问题 |
| COS-M3-006 | P2 | Todo | 接入真实多模态 evaluator route | 使用 AI Center `review/critic` route，显式开关保护真实调用 |

### 5.4.1 2026-07-08 Evaluation Agent MVP 完成记录

- 新增 `evaluation_reports` 表和运行时迁移，SQL 文件为 `infra/sql/011_evaluation_reports.sql`。
- `packages/core` 已新增评价报告请求、评分维度和推荐策略 schema。
- 后端新增 mock evaluator：
  - 读取 asset、generation job、prompt artifact。
  - 输出综合评分、6 个维度评分、问题标签、优点、问题、改稿建议和推荐策略。
  - 日常使用 mock，不触发真实模型调用。
- 新增 API：
  - `POST /api/assets/:assetId/evaluate`
  - `GET /api/assets/:assetId/evaluations`
  - `GET /api/projects/:projectId/evaluations`
- Evaluation report 已写入 Creative Graph：
  - `asset -> evaluation_report`
  - `generation_job -> evaluation_report`
  - `prompt_artifact -> evaluation_report`
  - relation type 使用 `reviewed_by`。
- 资产详情 Drawer 已新增“AI 审稿”面板，可读取历史审稿、发起审稿、展示综合评分、维度评分、问题标签、优点、问题和改稿建议。
- API smoke 已覆盖评价链路和 Creative Graph 节点/边断言。
- 验证记录：
  - `pnpm typecheck` 通过。
  - `pnpm build` 通过。
  - `pnpm smoke:api` 通过，smoke project `5db614f3-2c23-4b57-8110-eca2b0425dc0`，evaluation report `cb460204-ae6b-4531-a30e-a22a7664031b`，scoreOverall `75`。

### COS-M4：Improve Plan 与再生成闭环

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| COS-M4-001 | P0 | Done | 定义 `improvement_plan` 结构 | 已新增 target、problem tags、prompt delta、matrix delta、strategy、user approval/status |
| COS-M4-002 | P1 | Done | 从 Evaluation 生成改稿建议 | 评价报告可转成 prompt/matrix 改稿方案 |
| COS-M4-003 | P1 | Done | 用户确认后派生 Prompt 新版本 | 不覆盖当前版本，应用方案会生成新 Prompt Artifact 并记录 graph edge |
| COS-M4-004 | P2 | Done | 评价->改稿->再生成 smoke | mock 链路已覆盖评价、采纳建议、新版本和 Matrix 写回；重新入队留给下一段生成闭环 |

### 5.5.1 2026-07-08 Improve Plan MVP 完成记录

- 新增 `improvement_plans` 表和运行时迁移，SQL 文件为 `infra/sql/012_improvement_plans.sql`。
- `packages/core` 已新增 Improvement Plan 创建与应用请求 schema。
- 后端新增能力：
  - `createImprovementPlanFromEvaluation`
  - `listAssetImprovementPlans`
  - `applyImprovementPlan`
- 新增 API：
  - `POST /api/evaluation-reports/:evaluationReportId/improvement-plan`
  - `GET /api/assets/:assetId/improvement-plans`
  - `GET /api/improvement-plans/:improvementPlanId`
  - `POST /api/improvement-plans/:improvementPlanId/apply`
- 改稿方案包含：
  - `promptDelta.positiveAdditions`
  - `promptDelta.negativeAdditions`
  - `matrixDelta`，覆盖 visualLanguage、characterDetail、narrativeSymbol、negative 等可追加维度。
- 应用方案时：
  - 派生新的 Prompt Artifact，不覆盖当前版本。
  - 将 Matrix 增量合并写回 `project.metadata.creativeDetailMatrix`。
  - 在 Creative Graph 中记录 `evaluation_report -> improvement_plan`、`improvement_plan -> prompt_artifact`、`improvement_plan -> creative_detail_matrix` 的 `improves` 关系。
- 资产详情 Drawer 已在“AI 审稿”面板内新增“生成改稿方案”和“确认应用方案”，可展示 Prompt/Matrix 增量。
- API smoke 已覆盖 evaluation -> improvement plan -> apply -> new prompt artifact -> matrix metadata -> regenerate job -> regenerated asset -> creative graph improves。
- 验证记录：
  - `pnpm typecheck` 通过。
  - `pnpm build` 通过。
  - `pnpm smoke:api` 通过，smoke project `95b5d229-20c4-4efa-b324-0d6362563ec9`，improvement plan `5936799b-aa7f-43ee-b5eb-d6eb085c2ba5`，applied prompt artifact `f03ff123-5efc-4e67-ad54-157580f7c3a7`，regeneration job `f7eb3bec-7a09-40e0-b0c3-5a276833dd05`，regenerated asset `bb655c29-dc51-4462-938f-b6fb34b9d8cf`。

### COS-M5：产品语言与 UI 收口

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| COS-M5-001 | P1 | Todo | 术语映射规范 | 明确 Intent/Tag/Prompt/Job 在 UI 中对应的创作者语言 |
| COS-M5-002 | P1 | Todo | 新建项目/图片工作台文案降技术感 | 主路径使用“创作简报、创作设定、生产包、审稿意见” |
| COS-M5-003 | P2 | Todo | 高级技术视图保留 Prompt/JSON | 专业用户仍可查看、编辑、导出 Prompt 和 provider pack |

### COS-M6：验收与文档

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| COS-M6-001 | P0 | Todo | 更新人工验收清单 | 增加 Creative Graph、AI 审稿、改稿闭环手动验收 |
| COS-M6-002 | P0 | Progress | 更新 API smoke | 已覆盖 mock graph/evaluation/improve plan/重新入队生成；UI smoke 待后续任务 |
| COS-M6-003 | P1 | Progress | 更新 project_context | 已记录 Creative Graph、Evaluation Agent MVP 和 Improve Plan MVP；后续任务继续滚动更新 |

## 6. 推荐执行顺序

第一轮建议只做可闭环的最小骨架：

```text
COS-M0-003
-> COS-M1-001/002/003
-> COS-M3-001/002/003
-> COS-M3-004
-> COS-M4-001/002/003
-> COS-M6-001/002
```

这条路径能最快证明 RDGCS 的下一阶段价值：

```text
用户不是只看到一张图，
而是看到这张图来自哪个 Brief、哪些设定、哪个 Prompt、哪个任务、哪些反馈，
并能让系统给出审稿意见和下一版改稿方案。
```
