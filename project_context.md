# RDGCS Project Context

更新时间：2026-08-05

用途：这是 RDGCS 的主项目记忆与开发进度交接文件。后续每次继续开发前，优先读取本文件，再读取 `README.md`、`docs/README.md`、`docs/tasks/待开发任务列表.md` 和当前打开任务相关代码。

## 1. 项目目标

RDGCS 当前产品定位已升级为：人类与 AI 艺术家协作的创作工作台。它不是单纯的 Prompt 表单或生图工具，而是让普通用户把想法、情绪、故事和创作目标交给 AI 艺术家角色共同讨论，再由系统整理为可复用、可修改、可提交给多模型生成接口的创作资产。

AI 艺术家范围包含画家、摄影师、平面设计师、诗人、小说作家、导演等创作角色。系统需要支持用户在 Chatbox 中与这些角色协商创作流程，并把对话结果沉淀为结构化工作流节点，而不是一次性固定表单。

核心闭环：

```text
用户需求
-> AI 艺术家 Chatbox 协商
-> 艺术家角色/媒介/风格/叙事方向选择
-> 动态工作流节点确认
-> Prompt/分镜/文本/生产包编译
-> Provider Lab / 多模型生成任务队列
-> 资产存储、评价与创意资产沉淀
-> 任意节点回改、换模型再执行
```

2026-07-11 已新增 `docs/tasks/AI艺术家协作工作台任务拆解.md`，并将 `docs/product/RDGCS MVP PRD.md` 更新为 MVP v0.2 方向：AI 艺术家 Chatbox、动态工作流、创意资产再执行和 Provider Lab 是下一轮产品化主线。追加确认：这不是从零重做系统，而是在原有丰富功能骨架上新增一个前端测试验证操作台；后端 API、数据库、项目/Prompt/任务/资产/内容库/Creative Graph/AI Center 能力优先复用，只有现有对象无法表达 Chatbox 会话、动态节点或 Provider 测试记录时才新增 API 或表。第一轮已实现：新增 `AI 艺术家`页面、`Provider Lab`页面、`/api/projects/:projectId/prompts/artist-image` 接口、Artist Role 预设、Chatbox 到结构化创作包、`projects.metadata.aiArtistWorkbench.workflowNodes` 落地、保存为 `ai_artist_creative_assets` 内容资产，以及从创作包创建 image prompt artifact 并提交现有 `generation_jobs` 队列。随后已将 AI 艺术家“单窗口选择题向导”抽象为通用 Question Selection 能力：新增 `apps/web/src/features/questions/types.ts`、`QuestionSelection.tsx`，定义 `QuestionDefinition`、`QuestionOption`、`QuestionAnswer`，并将任务选择、角色选择、SOP 问题统一转换为题库 schema；AI 艺术家页面已改为 `QuestionSelection` 驱动，保存项目/创意资产/Prompt/生成时会写入 `projects.metadata.aiArtistWorkbench.questionAnswers`，同时在 workflow nodes 中追加 `question.*` 标准答案节点。BLOCK-A Question Engine 产品化已完成：`QuestionSelection` 支持 multiple/hybrid 的多选 + 自定义补充，`QuestionAnswer` 增加 `selectedOptionValues`、`resolvedText`、`mapsTo`，AI 艺术家 metadata 增加 `questionAnswerMaps`，关键 SOP 选项已补充标签、Prompt 片段、风格、版式、Provider 测试类型等 `mapsTo`；新增 `QuestionBankPanel` 第一版题库查看 UI；Provider Lab 的测试场景选择也复用 `QuestionSelection`，证明 Question Engine 已跨 AI 艺术家页面复用。题库入库策略结论：短期继续使用前端配置 + project metadata + `content_items` 承载可复用模板，暂不新增 `question_*` 表，待至少 3 个模块稳定复用且出现检索/分页/版本对比/权限需求后再迁移。BLOCK-B 创意资产工作台已完成：AI 艺术家页新增“创意资产工作台”，读取 `ai_artist_creative_assets` 内容包，支持按任务类型、状态、关键词/provider/失败原因筛选；可将 content item 中的 `artistPackage`、`questionAnswers`、`messages` 载入当前工作台；可恢复为新项目并写入 AI 艺术家 metadata；可选择 AI Center image route/provider/model，重新创建 Prompt Artifact 并提交 `generation_jobs` 队列，content usage 挂到新 Prompt Artifact 并记录 generation job id。BLOCK-C 节点编辑、版本与 Creative Graph 已完成：AI 艺术家结构化创作包与分镜节点支持草稿编辑、确认、取消和恢复上一版；新增 `aiArtistWorkbench.nodeVersions` 记录节点历史，老项目/创意资产可自动补 v1；新增 Chatbox 节点修改指令，可识别“修改风格 / 改受众 / 改 Provider 策略 / 回到第 N 格”等意图；新增 `POST /api/projects/:projectId/creative-graph/edges`，AI 艺术家 Prompt 创建后写入 `question_answer -> artist_workflow_node -> prompt_artifact` 与 `artist_workflow_node -> prompt_artifact` 关系。BLOCK-D Provider Intelligence 与失败恢复已完成：Provider Lab 新增能力档案，综合 AI Center route、本地测试记录和 `/api/observability/summary` 的 provider stats 展示适用标签、速度、失败模式和内容边界；Provider Lab 可勾选多个 route 对同一 Prompt 做对比测试；AI 艺术家页新增主提交 route 选择和 Provider Intelligence 面板，可根据 Provider Lab 样本/当前项目 job 历史推荐 route，并写回 `providerStrategy` 节点版本；最近失败 job 会转成人可读原因，并提供保存创意资产、换 provider、修改节点、重试、进入 Provider Lab 的动作。BLOCK-E 评价回写与改稿闭环已完成：AI 艺术家页新增“评价回写与改稿”面板，可选择已生成资产、读取/刷新审稿记录、发起 AI 审稿；审稿摘要会写回 Chatbox 并追加 `evaluation` 节点版本；可从审稿报告生成改稿方案，方案摘要会写回 Chatbox 并追加 `revision_plan` 节点版本；确认应用方案会派生新的 Prompt Artifact 并同步 Prompt 节点版本，也可直接应用方案并重新入队生成；链路继续复用 Evaluation Report / Improvement Plan API 和 Creative Graph `reviewed_by/improves` 关系。完整闭环验收已通过：新增 `pnpm validation:ai-artist-loop`，使用 mock 图片 worker 跑通 SOP -> 创作包 -> Prompt -> 生成 -> 审稿 -> 改稿 -> 再生成；最近一次通过项目 `418e745f-a889-4965-9293-444603f6e9df`，初始资产 `8b204035-39f4-4829-bac3-972598ca175f`，审稿报告 `5c8dcbf6-8601-4912-b474-83dbdb48b229`，改稿方案 `81b36793-8681-4153-8a97-1a963b6aaef3`，改稿 Prompt `68bf236e-9df9-4ae2-a2e1-fcbcbd8652a2`，再生成任务 `e16dbdad-b9e2-4453-b211-55a94ce4ba9b`（如需复查以脚本输出为准），Creative Graph 验证 31 条边并包含 `asset -> evaluation_report`、`evaluation_report -> improvement_plan`、`improvement_plan -> prompt_artifact/generation_job`。验收后收口已补充：`docs/validation/人工验收清单.md` 新增 AI 艺术家完整闭环人工 UI 验收；重新入队改稿方案时会同步 Prompt 节点版本并写回 Chatbox；评价列表 key 冲突已修复。题库与 Provider 档案本轮均暂不正式入库：题库继续使用前端配置 + project metadata + `content_items`，Provider 档案继续使用 AI Center 配置 + generation job 观测 + Provider Lab localStorage；待出现 3 个以上稳定复用模块、独立检索/分页/权限/版本发布、跨浏览器或团队共享、长期评分趋势等需求后，再设计 `question_*` 与 `provider_test_runs/provider_capability_reports` 表。

当前优先级：图片/漫画主闭环已进入稳定产品化；P2 视频、短剧、导出和反馈闭环已收口，P3 Docker Compose、VPS 部署文档、Cloudflare 兼容迁移文档、日志观测和 Workflow run/step 审计已完成。当前确认单用户模式，P3-005 用户与权限暂停；CONTENT-001 至 CONTENT-005 已完成，CONTENT-006 来源/license/风险过滤在研究学习阶段暂停。QUALITY 创作定位与细节矩阵阶段已完成 QUALITY-001 至 QUALITY-007：项目创建已支持作品用途/受众/平台/细腻等级，图片工作区已支持创作细节矩阵编辑与保存，图片 Prompt Compiler 已接入 Profile + Matrix，并完成“四季人生”用途对比验证。创建项目体验已修复：手动创建跳过慢速 AI intent，提交后关闭 Wizard 并在顶部显示后台计时与完成/失败通知。左侧导航已移除“当前项目”卡片，按起点、创作流程、生产管理、资源与配置分组；当前项目上下文只保留在顶部栏。Markdown 文档已归类到 `docs/product`、`docs/tasks`、`docs/ui`、`docs/architecture`、`docs/deployment`、`docs/operations`、`docs/validation`、`docs/research`。已新增 `docs/tasks/Creative OS 优化任务拆解.md`，并完成 Creative Graph MVP、Evaluation Agent MVP 和 Improve Plan MVP 第一段：`creative_graph_edges`、`evaluation_reports`、`improvement_plans`、graph projection API、mock evaluator、评价 API、资产 Drawer “AI 审稿”面板，以及审稿建议转 Prompt/Matrix 改稿方案、确认应用并用新 Prompt 重新入队生成。Dashboard 已新增“创作脉络”摘要和项目级 Creative Timeline，资产/Prompt/任务 Drawer 已通过共享 `CreativeLineagePanel` 展示当前节点上下游关系与相邻延展。2026-07-09 已复测备用 `gpt-image-2` 图片 API：直接最小生图请求成功，AI Center 当前将 `image` / `image_draft` 配置为主图片路由。生图规则已明确为 `image_generation_boundary_v1`：硬边界为禁止生殖器明确暴露、禁止幼龄化/未成年人性化，除此之外以当前生图平台/provider 限制为边界，不额外叠加审美审查；若 provider 明确内容策略拒绝，应暂停当前方向并等待用户确认，不自动重试或改写为偏离 brief 的安全替代图。已新增创作一致性闸门 `creativeConsistencyGate`：项目可声明核心主题、必须保留概念、禁止漂移词和最低一致性分数，图片任务入队前会检查 prompt 是否仍满足主题、年龄、审美定义、视觉角色和交付类型，不通过则返回 `creative_consistency_gate_failed` 并不创建生成任务。下一步建议按 `docs/validation/人工验收清单.md` 执行 AI 艺术家完整闭环人工 UI 验收，记录桌面/窄屏问题，再根据真实验收频率决定是否启动题库表和 Provider 档案表设计。

2026-07-11 日终收口：AI 艺术家协作工作台从任务拆解、Question Selection、创意资产工作台、节点版本/Creative Graph、Provider Intelligence、失败恢复、评价回写与改稿闭环，到完整闭环脚本和人工 UI 验收清单均已完成；`pnpm typecheck` 与 `pnpm validation:ai-artist-loop` 已通过。今日不再继续扩展新功能，下一次开发从人工 UI 验收与细节 polish 开始。

## 2. 当前技术栈

- 前端：React + Vite，项目型工作台（sidebar + toolbar + view + Modal/Drawer 操作层）。
- API：Hono + TypeScript，Node 本地运行，后续可适配 Cloudflare Workers。
- Core：Zod schema + TypeScript 类型。
- 数据库：PostgreSQL，本地端口 `127.0.0.1:21432`。
- 对象存储：本地 MinIO，生产可切 Cloudflare R2 或 VPS 本地/S3。
- 任务队列：MVP 使用 PostgreSQL-backed queue，不依赖 Redis。
- Python Agent：FastAPI worker 骨架存在，端口 `127.0.0.1:21110`，后续用于视频/短剧/复杂 agent。

## 3. 本地运行边界

RDGCS 专用本地端口：

- Web: `127.0.0.1:21173`
- API: `127.0.0.1:21187`
- Python worker: `127.0.0.1:21110`
- PostgreSQL: `127.0.0.1:21432`
- MinIO API/console: `127.0.0.1:21900` / `127.0.0.1:21901`

注意：

- 不要停止其它项目服务。
- `API-Key/` 存放真实密钥，已被 `.gitignore` 忽略，不要复制到文档或日志。
- 当前优先本地开发验证，Cloudflare R2/线上部署待核心数据功能稳定后再配置。

常用命令：

```bash
pnpm dev:local
pnpm dev:infra
pnpm dev:infra:stop
pnpm dev:api
pnpm dev:web
pnpm dev:worker
pnpm worker:once
pnpm typecheck
pnpm build
```

无付费队列 smoke test 可设置：

```bash
AI_IMAGE_GENERATION_MOCK=true pnpm worker:once
```

## 4. 已完成能力

### 4.1 文档与规划

- 已重写 MVP PRD：`docs/product/RDGCS MVP PRD.md`
- 已新增文档索引：`docs/README.md`
- 已完成开源项目借鉴分析：`docs/research/开源项目功能借鉴分析.md`
- 已创建第一版数据表说明：`docs/architecture/RDGCS 第一版数据表 Schema.md`
- 已创建开发任务清单：`docs/tasks/RDGCS 开发任务清单.md`
- 已创建技术选型建议：`docs/architecture/技术选型建议.md`
- 已创建 UI 风格规范：`docs/ui/UI风格规范.md`
- 已创建 UI 优化任务清单：`docs/ui/UI优化任务清单.md`
- 已创建 UI 完整任务列表：`docs/ui/UI完整任务列表.md`
- 已创建 UI 迁移基线：`docs/ui/UI迁移基线.md`
- 已创建漫画 Batch 产品化任务拆解：`docs/tasks/漫画Batch产品化任务拆解.md`
- 已创建 Creative OS 优化任务拆解：`docs/tasks/Creative OS 优化任务拆解.md`
- 已创建 AI 艺术家协作工作台任务拆解：`docs/tasks/AI艺术家协作工作台任务拆解.md`

### 4.2 基础项目骨架

- Monorepo workspace 已建立。
- `apps/web`：React/Vite 工作台。
- `apps/api`：Hono API。
- `packages/core`：共享 schema/type。
- `packages/model-adapters`：模型适配器接口。
- `workers/agent`：Python FastAPI worker 骨架。
- `infra/sql`：PostgreSQL 初始化 SQL 和增量 schema。

### 4.3 数据库与对象存储

- 已有核心表：projects、intent_sessions、tag_sets、prompt_artifacts、generation_jobs、assets、content libraries。
- 已新增资产状态：`assets.status = active | archived | deleted`。
- 已新增生成批量表：`generation_batches`。
- 已接对象存储抽象：本地、MinIO/S3、Cloudflare R2 兼容。
- 生图资产不长期存 base64，写入对象存储后 DB 只保存 URI/metadata。
- 已新增已软删除资产的物理对象清理维护入口：
  - API：`POST /api/maintenance/assets/purge-deleted`
  - 脚本：`pnpm maintenance:purge-deleted-assets`
  - 默认 dry-run；实际删除需 `PURGE_DELETED_ASSETS=true`，并由脚本发送确认字符串。

### 4.4 AI Center

- 已支持对话/意图解析和图片生成使用不同 API 配置。
- 助理/意图使用 `/home/z/Desktop/RDGCS/API-Key/OPENAI API KEY.md`。
- 图片生成使用 `/home/z/Desktop/RDGCS/API-Key/openai-api key-image 2.md`。
- 图片 route：
  - `image`: `gpt-image-2`, auto quality
  - `image_draft`: `gpt-image-2`, low quality
- `image` / `image_draft` 当前均以 `gpt-image-2` 作为主图片生成 provider/model；2026-07-10 已切换主图片接口为 `http://kid214.top/v1`，图片 provider key 已配置，`GPT_IMAGE_2_QUALITY=auto`，`GPT_IMAGE_2_TIMEOUT_SECONDS=180`。
- 2026-07-09 已验证备用 image API 直接最小生图请求可用：`/images/generations` 返回 base64 PNG，样图保存到 `storage/real-image-samples/api-key-image-2-direct/`。
- 2026-07-10 已完成 `gpt-image-2` 内容边界测试并写入 `docs/product/生图规则.md`：民国旗袍/端庄气质、成人高开衩低领旗袍、中式内衣产品照非透明版本成功；半透明/透明/sheer/mesh、私房内衣、implied nude 等方向出现 `content_policy_violation` 或 `image_poll_timeout`，当前不再继续色情尺度探测。
- 端到端 `pnpm smoke:real-image` 曾在草图 job 上因 180 秒 provider timeout 失败；同一备用 API 直接请求约 56 秒成功。当前已换主接口，后续完整草图 -> 确认 -> 高清图 smoke 应按 `auto + 180s` 重新验证。

### 4.5 图片工作流

已完成：

- 自然语言需求 -> AI 意图解析。
- 标签化确认。
- 图片 Prompt Compiler。
- Prompt 手动编辑并保存为新版本。
- Prompt 版本历史。
- Prompt 版本对比。
- Prompt 回滚派生新版本。
- 草图/意向图生成。
- 草图确认。
- 基于草图优化高清 Prompt。
- 高清图生成。
- 资产历史展示。
- 资产收藏、归档、恢复、软删除。
- 资产内容端点 `/api/assets/:assetId/content` 返回真实图片内容。
- 图片生成问题面板：在图片工作流内展示 provider/model、provider 错误、尝试次数、下一次执行/重试时间，并提供取消/重试入口。

### 4.6 异步生成队列

已完成：

- `/api/projects/:projectId/images/generate` 改为入队，不再让前端长时间等待。
- `generation_jobs` 支持 pending/running/completed/failed/cancelled。
- 支持 priority、scheduled_at、lock、attempt_count、max_attempts、progress、estimated_ready_at、cost_estimate。
- 新增 worker：`apps/api/src/worker.ts`。
- 支持 worker 并发消费。
- 支持失败自动重试。
- 支持单任务取消。
- 支持失败/取消任务手动重新入队：`POST /api/generation-jobs/:jobId/retry`。
- 支持批量任务 `generation_batches`。
- 前端已显示任务队列、进度、尝试次数、预计时间、取消/重试入口。
- 已新增项目级队列观测摘要：`GET /api/projects/:projectId/queue/summary`，聚合活跃任务、失败率、平均耗时、成本估算、最近失败原因。
- 已新增旧 smoke pending job 清理维护入口：
  - API：`POST /api/maintenance/jobs/cleanup-smoke-pending`
  - 脚本：`pnpm maintenance:cleanup-smoke-pending`
  - 默认 dry-run；实际清理需 `CLEANUP_SMOKE_PENDING=true`。

### 4.7 漫画套图 Batch

已完成：

- 角色设定锁定。
- 故事线转分镜列表。
- 可预览可编辑 storyboard：`POST /api/projects/:projectId/images/comic-storyboard/preview`。
- 前端支持逐格编辑：
  - 故事节拍
  - 场景
  - 动作
  - 镜头
  - 对白/字幕
- 前端支持 storyboard 新增、删除、复制、上移、下移，入队前会重新整理 `panelId/order`。
- 用户确认后再入队：`POST /api/projects/:projectId/images/comic-batches`。
- 每格生成独立 `image_prompt`。
- 每格生成独立 `generation_job`，挂在同一个 batch 下。
- 批量进度和成本估算展示。
- 前端已增加 batch/panel 资产分组视图：按 batch -> panel -> job/asset 展示套图结果。
- 分组视图支持失败/取消的 panel job 单项重试入口。

### 4.8 视频和短剧 Pipeline

已完成：

- Video Prompt Compiler 已输出 3-8 个镜头的结构化 `video_prompt_pack`，包含首尾帧、微动作、运镜、景别、时长和 negative prompt。
- `VideoPromptView` 已支持视频镜头列表查看、Drawer 编辑和保存为新版本。
- 视频生成已接入通用 `generation_jobs/generation_batches`，worker 可消费 video job，并生成 `type=video` asset。
- Short Drama compile 已升级为结构化 `production_bible`：包含 source summary、format、adaptation plan、角色、场景、集纲、分场、道具、视觉风格指南、连续性 notes 和首集 `video_prompt_pack`。
- `ShortDramaView` 已新增“短剧拆解”导航，short_drama 项目可输入故事片段、设置集数/时长/每集镜头/画幅/provider/model，并生成 Production Bible Prompt Artifact。
- Prompt Artifact 已支持导出为 JSON、Markdown 和模型专用 provider pack；Prompt 版本页、视频镜头页和短剧拆解页均有导出入口。
- API 已有：
  - `/api/projects/:projectId/prompts/compile-video`
  - `/api/projects/:projectId/prompts/edit-video-pack`
  - `/api/projects/:projectId/prompts/:promptArtifactId/export`
  - `/api/projects/:projectId/videos/generate`
  - `/api/projects/:projectId/videos/batches`
  - `/api/projects/:projectId/short-drama/compile`
- 反馈闭环已完成：
  - 新增 `feedback_items` 表和 `FeedbackRating/FeedbackRegenerateStrategy/CreateFeedbackRequest` schema。
  - API 支持创建反馈、按项目列出反馈、获取反馈 summary。
  - 资产详情、任务详情、Prompt 版本历史已接入统一 `FeedbackPanel`，可记录满意/不满意/中性、问题标签、备注和再次生成策略。
  - 反馈可关联到 asset、generation job、prompt artifact，并会在可推导时自动补齐 job/prompt 关联。

待推进：漫画模板库/模板版本复用记录，或继续 P3 VPS 部署、Cloudflare 兼容迁移和观测工程化。

### 4.9 UI 产品化规划

已完成规划与第一轮架构起步：

- 明确新 UI 方向：左侧导航、顶部工具栏、主内容展示区、Modal/Drawer 操作层。
- 明确主页面以内容展示和状态管理为主，项目创建、AI 解析、生成配置等操作通过按钮触发。
- 明确复杂创作流程，如漫画 storyboard，使用专注工作区，不塞进小弹窗。
- 已新增规范文档：`docs/ui/UI风格规范.md`。
- 已新增任务文档：`docs/ui/UI优化任务清单.md`。
- 已新增完整执行总表：`docs/ui/UI完整任务列表.md`。
- 已新增迁移基线：`docs/ui/UI迁移基线.md`。
- 已完成第一版 `AppShell`、`SidebarNav`、`TopToolbar`。
- 已新增 `dashboard/image/comic/assets/prompts/queue/...` 本地 view state。
- 已把项目创建/AI 解析需求入口迁移到 Modal。
- 已新增基础 `Button`、`Modal`、`ConfirmDialog`、`PageHeader`、`EmptyState`、`MetricCard`。
- 已把当前三栏内容初步迁移到 Dashboard、图片生成、漫画套图、资产库、Prompt 版本、任务队列等 view。
- 已完成第一轮功能页面拆分：
  - `apps/web/src/components/ui.tsx`：AppShell、SidebarNav、TopToolbar、Button、Modal 等通用组件。
  - `apps/web/src/views/`：Dashboard、Projects、ImageWorkspace、ComicBatch、AssetLibrary、PromptVersion、GenerationQueue、AiCenter、WorkflowModal。
  - 历史阶段曾使用 `apps/web/src/views/panels.tsx` 承载复用面板，现已被 `apps/web/src/features/*` 替代。
  - `apps/web/src/types.ts`：前端 DTO、view state、action/view props 契约。
  - `apps/web/src/utils.ts`：状态文案、时间/大小格式化、batch/panel 分组等工具函数。
- `App.tsx` 已从大体量单文件降为工作台控制器，主要负责状态、API action、轮询和 active view 分发。
- 已新增 `Drawer` 基础组件。
- 已新增 `AssetDetailDrawer`：资产卡片主界面保留缩略图/状态/详情入口，确认草图、收藏、归档、恢复、删除、基于草图优化 Prompt 等操作进入右侧 Drawer。
- 已完成第一轮前端功能模块化：
  - `apps/web/src/api/http.ts`：统一 `getJson/postJson/patchJson/deleteJson` 和错误处理。
  - `apps/web/src/hooks/useWorkbenchController.tsx`：集中工作台状态、轮询、API action、派生 view props。
  - `apps/web/src/App.tsx`：瘦身为 shell、toolbar、modal、active view routing，当前约 84 行。
  - `apps/web/src/features/image`：标签确认、图片 Prompt 编辑。
  - `apps/web/src/features/assets`：资产网格和资产详情 Drawer。
  - `apps/web/src/features/comic`：漫画 batch 表单、storyboard 编辑、batch/panel 资产分组。
  - `apps/web/src/features/prompts`：Prompt 版本列表、对比、回滚入口。
  - `apps/web/src/features/queue`：batch 进度、job 队列。

### 4.10 全局 UI/UX 高密度重构与 Human + AI 双车道架构 (Dual-Engine Architecture)

2026-08-05 已完成：

1. **Top Toolbar 顶部常驻控制条重构与去重**：
   - 彻底消灭了顶部栏与页面内重复渲染大字标题（如“草稿箱”+“草稿箱”）的尴尬。
   - 顶部栏升级为单行 42px 精细常驻条：左侧展示 `工作台 ➔ 当前页面` 面包屑路由，右侧展示 `📁 当前项目` 上下文芯片、`🤖 AI 车道` 状态徽章与 `API 正常` 健康度徽章。为页面额外释放 26px+ 黄金高度。
2. **1080P & 笔记本屏幕高密度响应式**：
   - 压缩面板内边距 (`12px 14px`)、间距 (`8px`) 与控件高度 (`input`/`select` 32px)。
   - 适配 13-21 寸显示器与 1080P 分辨率下的高密度视觉体验。
3. **AI Center 4 大模块与 SubTab 数据表格重构 (试点标杆)**：
   - 接入真实后端 PostgreSQL 及 API (`http://127.0.0.1:21187/api/ai-center/config`) 数据渲染。
   - 引入 3 大 SubTabs (`🔀 业务路由映射`, `🔌 供应商与密钥`, `💰 节点成本与计费`)，使用高密度 `.ai-data-table` 结构化表格替换原本散乱的大卡片。
4. **Human + AI 双车道架构 (Dual-Engine Architecture)**：
   - **底层契约**：Core 表扩展 `deleted_at` (防硬删除软删除), `version` (版本控制), `lane` ('human' | 'agent' 双车道隔离)。
   - **自愈诊断探针**：提供 `POST /api/agent/v1/ping-check` 秒级通畅度检查与 300s 超时防护墙，提供 `POST /api/agent/v1/validate-pipeline` 10 节点步进探针与故障路段精确定位。
   - **Agent Gateway & Manifest**：提供 `GET /api/agent/v1/manifest` 导出动态 MCP 工具清单（车道防分叉），提供 `POST /api/agent/v1/projects/submit` Agent 高阶提交大接口。
   - **通用跨项目落地指南**：发布 `docs/architecture/通用Human_AI双车道架构跨项目落地与设计指南.md`。
5. **双车道 Agent 中心 (Agent Protocol Hub) 控制台上线**：
   - 侧边栏“资源与配置”分组新增 `🤖 Agent 中心` 导航菜单 (`/agent-hub`)。
   - 视图采用试点标杆 UI/UX 规范，提供 4 大状态 Tile、`🩺 探针自愈与 10 节点诊断`、`📦 MCP 契约与工具清单` 以及 `📜 Agent 提交与快照审计` 交互控制台。
  - 已删除旧 `apps/web/src/views/panels.tsx`，view 层只组合 feature。
- 已完成第二轮前端 action 模块化：
  - `apps/web/src/features/image/useImageActions.ts`：标签保存/确认、图片 Prompt 编译、草图/高清生成、草图派生高清 Prompt。
  - `apps/web/src/features/comic/useComicActions.ts`：storyboard preview、逐格编辑、新增/复制/删除/重排、漫画 batch 入队。
  - `apps/web/src/features/assets/useAssetActions.ts`：草图确认、收藏、归档、恢复、软删除。
  - `apps/web/src/features/prompts/usePromptActions.ts`：Prompt 编辑保存、版本对比、回滚派生。
  - `apps/web/src/features/queue/useQueueActions.ts`：项目历史刷新、单 job 取消、单 job 重试。
  - `useWorkbenchController` 已进一步收敛为状态、轮询、启动 workflow、AI assistant 和 action 组装。
- 已固化可重复 smoke 脚本：
  - `scripts/smoke/chrome-ui-smoke.mjs`
  - `scripts/smoke/api-mock-smoke.mjs`
  - `pnpm smoke:ui`
  - `pnpm smoke:api`
  - `pnpm smoke`
- 已完成图片页 UI 产品化第一轮：
  - `ImageWorkspaceView` 改为顶部流程步骤 + 下方内容区。
  - 新增 `ImageWorkflowPanel`，展示需求解析、标签确认、Prompt、草图、高清图五个阶段。
  - 标签确认从主面板编辑区迁入 `TagConfirmDrawer`，主页面只展示标签摘要、字段数、标签数和待补字段数。
  - Prompt 编辑从主面板文本域迁入右侧 Drawer，主页面只展示当前版本、模型路由、Prompt 预览和生成入口。
  - 资产区继续使用既有 `AssetDetailDrawer`，图片页整体更接近“展示为主，操作进 Drawer/Modal”的规范。
  - 新增 `apps/web/src/features/image/types.ts` 和 `apps/web/src/features/image/mappers.ts`，先完成 image 局部 UI model/状态推导。
- 已完成标签确认 Drawer 专项自动验收：
  - `useWorkbenchController` 支持读取一次性 `rdgcsWorkbenchSeed` 本地项目种子，供本地 UI smoke 进入真实项目状态。
  - `scripts/smoke/chrome-ui-smoke.mjs` 会创建独立测试项目，注入 mock 意图分析，浏览器点击打开 TagConfirmDrawer。
  - smoke 已覆盖：编辑标签输入、保存标签、确认标签、编译 Prompt，并通过 API 查询确认 `confirmed tag set` 和 `prompt artifact` 已入库。
- 已完成草图到高清流程优化第一轮：
  - 资产区拆成“当前高清来源 / 多草图比较 / 高清结果 / 其他资产”。
  - 草图候选可并排比较，当前来源草图置顶并高亮显示。
  - “确认草图”文案收敛为“设为高清来源”，只在草图/意向图资产上出现。
  - 高清优化要求移动到当前来源草图区域，强调后续高清 Prompt 基于该草图。
  - 新增 `apps/web/src/features/assets/types.ts` 和 `apps/web/src/features/assets/mappers.ts`，统一判断 draft/final/other 资产阶段。
  - `pnpm smoke:ui` 已覆盖：生成 2 张 mock 草图、点击“设为高清来源”、API 确认资产被选中。
- 已完成 Prompt Drawer 专项自动验收：
  - `scripts/smoke/chrome-ui-smoke.mjs` 已覆盖打开 Prompt Drawer，编辑 Positive/Negative Prompt 和编辑摘要。
  - smoke 会点击“保存为新版本”，并通过 API 验证 prompt 数量增加、Positive/Negative 内容写入新版本。
- 已完成 Prompt 对比升级：
  - Prompt 对比按 Positive、Negative、Parameters 三个字段展示当前基准与目标历史版本。
  - 每个字段支持“采用目标字段”，也支持“采用全部差异”。
  - 采用差异只回填当前图片 Prompt 编辑器，不直接覆盖当前版本；用户需要在 Prompt Drawer 中确认并保存为新版本。
  - Prompt Drawer 已增加 `Parameters JSON` 编辑区，历史 parameters 差异也可以回填并随新版本保存。
  - `pnpm smoke:ui` 已覆盖：当前编辑版本与历史版本对比、采用全部差异、返回图片 Prompt Drawer 验证 Positive/Negative/Parameters 已回填。
- 已完成图片工作流产品化闭环第一段：
  - Prompt Drawer 增加“版本标题”，保存新版本时标题和编辑摘要都会入库。
  - 资产区增加阶段、状态、收藏筛选，支持在图片工作流内快速定位草图、高清图、归档资产和当前来源资产。
  - 图片工作流内新增 `ImageGenerationStatusPanel`，失败/取消/等待任务可在图片页直接查看 provider 错误、尝试次数、下一次执行时间并重试。
  - 前端 `GenerationJobDto` 已补充 `scheduledAt`、`errorCode`，用于区分“计划执行/下次重试”和 provider 错误。
  - worker 新增 `AI_IMAGE_GENERATION_MOCK_FAIL=true` 测试开关，可稳定造出失败图片任务，不触发真实模型调用。
  - `pnpm smoke:ui` 已覆盖 Prompt 标题入库、Prompt 正负向保存、2 张 mock 草图生成、设置高清来源、收藏筛选、失败图片任务详情展示和重试入口。
- 已完成真实图片小样验收：
  - 新增 `scripts/smoke/real-image-sample.mjs`，默认拒绝真实调用，需显式 `REAL_IMAGE_SAMPLE=true`。
  - 新增命令：`REAL_IMAGE_SAMPLE=true pnpm smoke:real-image`。
  - 链路覆盖：创建项目 -> 标签确认 -> 编译草图 Prompt -> 真实草图生成 -> 选择草图来源 -> 派生高清 Prompt -> 真实高清图生成 -> 下载资产内容。
  - 本轮真实 provider：`gpt-image-2/gpt-image-2`；草图使用 `image_draft / low`，高清使用 `image / high`。
  - 本轮真实输出保存到 `storage/real-image-samples/20260706160005/`。
  - 本轮草图和高清图均已通过 `/api/assets/:assetId/content` 下载为有效 PNG。
- 已完成漫画 Batch 产品化大任务块 1：
  - 新增 `apps/web/src/features/comic/types.ts`，承载 comic 局部 UI 类型、payload 类型和摘要类型。
  - 新增 `apps/web/src/features/comic/mappers.ts`，集中 workspace summary、角色锁定摘要、comic batch payload 构造。
  - `useComicActions` 中 batch payload builder 已拆到 mapper，hook 更聚焦 action。
  - `ComicBatchView` 已重排为 `comic-workspace`：上方漫画工作台，下方套图资产分组和 batch 进度。
  - `ComicBatchPanel` 主页面改为展示状态：基准 Prompt、Storyboard、当前 Batch、套图资产、角色锁定摘要。
  - 创建漫画 Batch 的角色、故事线、格数、生成模式/质量/重试策略已迁入 `ComicBatchCreateModal`。
  - 无 Prompt / 无 Storyboard 空状态已有明确下一步入口。
  - Storyboard 现有编辑能力保留，入队 API 行为不丢。
- 已完成漫画 Storyboard 编辑器增强：
  - 新增 `apps/web/src/features/comic/StoryboardEditor.tsx`，Storyboard UI 从 `features/comic/index.tsx` 拆出。
  - 分镜主页面改为扫读卡片，只展示格号、标题、故事节拍、场景/动作/镜头 chip 和对白摘要。
  - 新增 panel 详情 Drawer，可编辑标题、storyBeat、scene、action、camera、dialogue、composition、lighting、extraPrompt。
  - Drawer 内新增逐格 Prompt 预览，用户入队前可确认本格 Prompt 关键内容。
  - 保留新增、复制、删除、上移、下移，并在入队前显示 `panel-1..n` / `order 1..n` 连续校验。
  - Chrome UI smoke 已覆盖：创建漫画 Batch -> 生成可编辑分镜 -> 打开详情 Drawer -> 编辑 composition/lighting/extraPrompt -> 确认入队 -> API 验证 panel prompt 已包含编辑字段。
- 已完成漫画 Batch/Panel 资产产品化：
  - 新增 `apps/web/src/features/comic/BatchGroupedAssetsPanel.tsx`，资产分组视图从 `features/comic/index.tsx` 拆出。
  - Batch 卡片增加完成/运行/失败/资产指标，支持 pending/running batch 取消。
  - 失败/取消 panel 增加聚合条，支持跳转到对应 panel 详情，并可一键重试当前 batch 的失败项。
  - Panel 资产侧新增详情 Drawer，可查看 panel、job、prompt、assets。
  - Panel Drawer 内支持单格取消、单格重试，资产支持设为精选、归档、删除。
  - `useQueueActions` 已接入 `cancelGenerationBatch` 和 `retryBatchFailedJobs`，复用现有后端 batch cancel/job retry API。
  - Chrome UI smoke 已覆盖：UI 取消漫画 batch、生成 completed comic asset batch、打开 panel 详情 Drawer、资产设为精选/归档/删除。
  - API mock smoke 已覆盖：失败 mock worker、失败单格 retry、batch cancel。
- 已完成漫画页面截图与筛选验收：
  - `BatchGroupedAssetsPanel` 增加 batch/status/panel 筛选栏。
  - Batch 筛选支持定位指定漫画 batch。
  - 状态筛选支持全部、已完成、运行/等待、失败/取消、有资产、精选资产。
  - Panel 搜索支持编号、`panelId`、故事节拍、job id、状态和资产标题/id。
  - 新增 `scripts/smoke/comic-page-screenshot.mjs` 和命令 `pnpm smoke:comic-screenshot`。
  - 截图输出：
    - `storage/ui-baseline/comic-batch-desktop.png`
    - `storage/ui-baseline/comic-batch-narrow.png`
    - `storage/ui-baseline/comic-batch-screenshot-report.json`
  - 截图检查覆盖 1440px 桌面和 390px 窄屏，当前无横向溢出，筛选栏可见，panel 卡片数量为 9。
- 已完成漫画 Batch 入队前摘要确认：
  - 新增 `apps/web/src/features/comic/ComicBatchQueueConfirmModal.tsx`。
  - Storyboard 主入口和 Batch 创建 Modal 的入队按钮都改为先打开摘要确认。
  - 摘要集中展示分镜格数、生成路由、模式、质量、尺寸、预估成本、重试策略、优先级、基准 Prompt 和角色锁定。
  - 用户点击“确认并入队”后才调用 `createComicBatch`。
  - Chrome UI smoke 已覆盖确认弹窗：校验“确认漫画 Batch 入队”“预估成本”“重试策略”后再入队。
- 已采纳弹出式结果查看原则：
  - 已更新 `docs/ui/UI风格规范.md`，新增“弹出式结果查看”规范。
  - 后续图片资产、漫画 panel、Prompt 历史、任务详情等深度查看优先使用 Drawer/viewer，并支持上一项/下一项切换，避免为单个内容调整主页面框架。
- 已完成 Block A-D 核心批次，并为 Block E/F 做好骨架：
  - `ComicCharacterLockSchema` 已扩展 `characterId`、`characterVersionId`、年龄/身份、面部特征、发型、体型、表情基调、禁用变化项等字段。
  - 漫画创建 Modal 已把角色设定拆成结构化字段，角色变更时会提示清空旧 storyboard，避免误丢分镜。
  - 漫画角色摘要、入队确认、后端 panel prompt 编译都已使用结构化角色锁定。
  - 新增 batch pause/resume MVP：`POST /api/generation-batches/:batchId/pause` 和 `/resume`，暂停只影响 pending jobs，不强行中断 running jobs。
  - 队列页新增任务详情 Drawer，可查看 provider/model、错误、尝试次数、计划/预计时间、成本、Prompt 和关联资产。
  - 新增站内提醒 MVP：任务完成、失败、取消会在工作台右下角弹出可关闭通知。
  - 图片资产 Drawer 和漫画 panel Drawer 已支持上一项/下一项切换，减少大量资产/panel 下的定位成本。
  - 新增 `StatusBadge`、`DrawerPager`、`NotificationCenter` 基础组件。
  - 资产库筛选增强为可按 batch/prompt/job/title/status/metadata 关键词定位。
  - comic 专属 `normalizeComicPanels`、`resequenceComicPanels`、`buildBatchAssetGroups` 已迁入 `apps/web/src/features/comic/panelUtils.ts`。
  - 新增保护式真实漫画小样脚本：`REAL_COMIC_SAMPLE=true pnpm smoke:real-comic`，默认拒绝真实调用。
  - 新增角色库和模板库页面：`CharacterLibraryView`、`TemplateLibraryView`；模板库现已从只读骨架升级为 Prompt/Tag 模板维护和套用入口。
- 已完成任务块 1：资产与队列收尾：
  - `apps/api/src/storage.ts` 新增 local/S3/R2 兼容的资产对象删除函数。
  - `apps/api/src/repositories.ts` 新增已删除资产扫描、物理清理标记、队列摘要、旧 smoke pending job 清理。
  - `apps/api/src/index.ts` 新增维护 API 和项目级 queue summary API。
  - `apps/web/src/features/queue/index.tsx` 新增队列观测面板，展示活跃/完成/失败、失败率、平均耗时、成本和最近失败。
  - `apps/web/src/features/assets/useAssetActions.ts` 和资产页新增“扫描已删除对象”dry-run 入口。
  - 新增维护脚本：`scripts/maintenance/purge-deleted-assets.mjs`、`scripts/maintenance/cleanup-smoke-pending.mjs`。
  - `scripts/smoke/api-mock-smoke.mjs` 已覆盖 queue summary、资产清理 dry-run、旧 smoke pending job 实际清理。
- 已完成 P0 角色库正式复用任务块：
  - 新增 `characters`、`character_versions` 数据表和运行时迁移，角色编辑会派生新版本。
  - 新增角色库 API：项目角色列表/创建、角色详情、角色更新、角色版本列表。
  - `CharacterLibraryView` 已从骨架页升级为可创建、查看、编辑、归档和查看版本记录的角色库页面。
  - 漫画 Batch 创建 Modal 已支持选择项目角色，并回填结构化角色锁定字段。
  - 漫画 storyboard preview 和 batch 入队会校验角色版本属于当前项目，并把 `characterId/characterVersionId` 写入 batch metadata/request payload。
  - API smoke 已覆盖角色创建、角色 v2、版本列表、漫画 Batch 引用角色版本；UI smoke 已覆盖角色库显示和漫画弹窗选择角色。
- 已完成 P0 Dashboard 概览补齐任务块：
  - Dashboard 无项目状态新增“开始或继续项目”，可新建项目、AI 解析需求或打开最近项目。
  - Dashboard 有项目状态新增下一步建议、queue summary、活跃任务、最近资产、最近 Prompt 版本和最近项目。
  - 新增 `openProject` 工作台 action，可从最近项目加载项目、标签、Prompt、资产、任务、Batch 和队列摘要。
  - UI smoke 已同步首屏断言，并覆盖 Dashboard 新首屏文案。
- 已完成 P0 UI 样式与响应式收口任务块：
  - `apps/web/src/styles.css` 新增控件、选中态、状态背景、危险/归档提示和弹窗阴影语义变量。
  - 统一基础 input/select/textarea、按钮 hover/focus、状态徽标、通知、选中卡片和关键列表卡样式。
  - 主响应式断点从 980px 放宽到 1120px，补充 560px 小屏规则。
  - Dashboard、Prompt 对比、历史列表、任务项、筛选栏、漫画/队列相关布局窄屏降为单栏。
  - 漫画截图 smoke 验证 1440px 和 390px 均无横向溢出。
- 已完成 P0 Review 状态验收收口：
  - `docs/ui/UI完整任务列表.md` 中表格级 `Review` 状态已清零。
  - 窄屏导航、项目/意图 Modal、草图/高清图入口、资产网格/Drawer、Prompt 版本/回滚、job/batch 队列、AI Center 配置展示和 feature 模块化均已复验为 `Done`。
  - `WorkflowModal` 作为项目创建和意图解析的当前通用 Modal 实现；prompt/queue 更细 types/mappers 拆分归入 P1 优化，不再阻塞 P0。
- 已完成 P1 模板库详情、CRUD 与套用入口：
  - 新增 Prompt/Tag 模板 create/update/enable/disable API，以及套用到当前项目的 API。
  - `seedContentLibraries` 改为只补缺失默认模板，不覆盖用户编辑和禁用状态。
  - `TemplateLibraryView` 支持模板列表、详情 Drawer、创建/编辑 Modal、启用/禁用和套用入口。
  - 标签模板套用会为当前项目派生 Tag Set；image Prompt 模板套用会派生 `image_prompt` Prompt Artifact 并进入现有图片工作流。
  - 新增 `infra/sql/006_template_library_crud.sql` 记录模板库 CRUD schema。
- 已完成 P1 大图结果 viewer：
  - 新增通用 `ImageViewer`，提供全屏大图查看、上一项/下一项、计数、元信息和快捷操作区。
  - 资产详情 Drawer 可打开大图 viewer，并在 viewer 内执行收藏、归档、恢复、删除或设为高清来源。
  - 漫画 panel 资产 Drawer 可打开本格资产大图，并在 viewer 内执行精选、归档、恢复、删除。
  - UI smoke 已覆盖 panel 大图 viewer 打开和 viewer 内精选落库。
- 已完成 P1 Prompt/queue 局部 types 和 mappers：
  - `apps/web/src/features/prompts/types.ts` 和 `mappers.ts` 已承载 Prompt 历史列表、对比 view model 和面板局部 props。
  - `apps/web/src/features/queue/types.ts` 和 `mappers.ts` 已承载 queue summary、batch/job 列表和 job 详情预览 view model。
  - `PromptVersionView`、`GenerationQueueView`、`ComicBatchView` 作为 Workbench 适配层，Prompt/queue 组件不再直接依赖完整 `WorkbenchViewProps`。
- 已完成 P1 AI Center 设置增强：
  - `/api/ai-center/config` 已公开运行时 `costEstimates`，包含 image low/medium/auto/high 单价、默认草图/成片质量和配置来源。
  - `estimateComicBatchCost` 与漫画入队确认 Modal 已复用同一份 AI Center 成本配置，避免前后端成本口径不一致。
  - `AiCenterView` 已展示 assistant、intent、review、image、image_draft 路由，provider/model/default parameters、provider 密钥配置状态和成本估算配置。
  - UI/API smoke 已增加 AI Center config 断言；页面只展示 `apiKeyConfigured` 状态，不渲染密钥明文。
- 已完成 P1 人工验收清单：
  - 新增 `docs/validation/人工验收清单.md`，把 smoke 覆盖的主链路转成可人工逐页勾选的 checklist。
  - 清单覆盖工作台、项目/意图解析、图片生成、资产库、Prompt 版本、任务队列、漫画套图、角色库、模板库、AI Center、响应式、维护入口和可选真实模型验收。
  - 清单内保留验收记录表和问题记录表，便于阶段验收时记录项目 ID、结论和问题处理状态。
- 已完成 P1 Intent Analysis 延迟优化：
  - 前端 `startWorkflow` 只调用一次 `/api/intent/analyze`，保存 intent session 时复用首次 `analysis`，避免创建项目后再次调用模型。
  - `CreateProjectIntentSessionRequestSchema` 支持携带已解析 `analysis`；API 会直接校验并保存，未携带时才进入 analyzer。
  - AI Center `intent` route 支持独立 provider/model/timeout/cache/fallback 配置：`AI_CENTER_INTENT_PROVIDER`、`AI_CENTER_INTENT_MODEL`、`AI_INTENT_TIMEOUT_SECONDS`、`AI_INTENT_CACHE_TTL_SECONDS`、`AI_INTENT_FALLBACK_ON_TIMEOUT`、`AI_INTENT_FALLBACK_TO_MOCK`。
  - `runIntentAnalysis` 增加按 raw input/content type/provider/model 的内存缓存，默认 TTL 为 3600 秒；超时默认降级到 mock analysis。
  - Python worker intent analyzer 增加超时控制；worker 超时也可按同一 fallback 策略恢复。

## 5. 最近验证记录

最近一次完整验证（2026-07-07，P3-003 Cloudflare 兼容迁移文档）：

- 按 Cloudflare 平台技能和官方 docs 核对 Pages/Workers Static Assets、R2、Queues、Hyperdrive 的产品边界。
- 新增 `docs/deployment/Cloudflare兼容迁移文档.md`：
  - 明确迁移阶段：VPS baseline -> Web 静态迁移 -> R2 -> Edge Gateway Worker -> Workers + Hyperdrive 轻量 API -> Queues ingress -> 长期 Cloudflare-only 可选路线。
  - 明确先迁 Web/R2/边缘网关，generation worker、Python Agent、PostgreSQL 主库和真实重任务继续留 VPS。
  - 记录当前阻塞点：Node server entry、`pg.Pool`、本地 fs storage、key file secrets、长驻 worker runner。
  - 补充 env/secrets 映射、仓库结构建议、阶段验收清单和回滚策略。
- README 已增加 Cloudflare migration 文档入口。
- `docs/architecture/技术选型建议.md` 的 Cloudflare 兼容路径已指向 `docs/deployment/Cloudflare兼容迁移文档.md`。
- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:api` 通过：
  - API mock project: `59bc1541-985d-4f8e-8eb7-3369800fef1b`
  - API mock batch: `0a595f6b-d3d1-4943-8385-0aa64dd1b401`
  - video prompt smoke: project `ace68c73-1421-4b73-ad47-a08225379662`，generated video asset `5c449841-e266-4fe5-847e-1c6f5610b71c`。
  - short drama smoke: project `9d8f7255-51bd-47d9-875f-81da30c5f6da`，Production Bible `b147348f-8aa1-457e-aa15-38e43731ac97`。
- `pnpm smoke:ui` 通过：
  - UI smoke project: `a5737121-56ab-45dd-8881-aeba334b7115`
  - video UI smoke: project `a5bd7ee5-8a61-4c5e-abd5-5e6d30cb29fe`，completed video job `b1b97e13-33d3-407c-b4c8-5c23e0528d5b`。
  - short drama UI smoke: project `3ff6ba85-eff6-4fc8-bcc7-d167d24d4044`，Production Bible `04453dbf-db25-4d3d-987a-b7634b968c85`。
  - promptFeedbackVerified、assetFeedbackVerified、jobFeedbackVerified 均为 `true`。
- UI smoke 期间发现旧 `apps/web/node_modules/.vite/deps` 为 root-owned 且缓存了空的 core dist 模块；已用 Docker 修复该缓存目录所有权并重启 RDGCS Web dev server。

上一轮完整验证（2026-07-07，P3-002 VPS 部署文档）：

- 新增 `docs/deployment/VPS部署文档.md`，覆盖 Ubuntu VPS、systemd、Caddy/Nginx、Node API、generation worker、PostgreSQL、local storage/MinIO、可选 Python Agent、备份、升级回滚和验收。
- 新增 API 生产启动脚本：
  - `pnpm --filter @rdgcs/api start`
  - `pnpm --filter @rdgcs/api start:worker`
- README 已增加单机 VPS 部署文档入口。
- `docs/architecture/技术选型建议.md` 的 Ubuntu VPS MVP 小节已指向 `docs/deployment/VPS部署文档.md`。
- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:api` 通过：
  - API mock project: `f07cf73e-bc8c-48f1-a557-e75a5ed55133`
  - API mock batch: `9341c56e-05ac-4667-bc46-21bb51ff6375`
  - video prompt smoke: project `b08245dd-0b0b-4d79-a5c0-0965ddc18abc`，generated video asset `9f52fe47-3fd9-414d-906b-666fc7532a32`。
  - short drama smoke: project `2f054678-b70b-4d83-be32-17fd269ec4f4`，Production Bible `62871b3b-31ce-4f65-a6f7-16d9ba70e235`。
- `pnpm smoke:ui` 通过：
  - UI smoke project: `4ca70a38-733a-41cf-8eb4-1713a88b3006`
  - video UI smoke: project `6dcd3d4e-bc03-4fc6-95c7-cfc79326a976`，completed video job `40f63efa-77ea-4b83-81fa-cd1d5aab7e48`。
  - short drama UI smoke: project `62101aaf-5157-46e1-a235-1d2372b92f34`，Production Bible `d29216dc-0945-4dd0-b593-3a4db9dac184`。
  - promptFeedbackVerified、assetFeedbackVerified、jobFeedbackVerified 均为 `true`。

上一轮完整验证（2026-07-07，P3-001 Docker Compose 完整化）：

- `docker compose -f infra/docker-compose.yml --profile app config` 通过，配置包含 `deps` 初始化服务、API/Web/worker app profile、健康检查和非 root UID/GID。
- 临时全栈验证通过：
  - Compose project: `rdgcs-compose-check`
  - Web: `127.0.0.1:22173`，首页可访问，返回 `550` bytes。
  - API: `127.0.0.1:22187`，`/health` 返回 `{"ok":true,"service":"rdgcs-api","runtime":"node"}`。
  - DB health: `/health/db` 返回 `{"ok":true,"service":"postgres"}`。
  - Postgres: `127.0.0.1:22432` healthy。
  - MinIO API/console: `127.0.0.1:22900` / `127.0.0.1:22901` healthy。
  - generation worker 正常启动：`RDGCS generation worker rdgcs-compose-worker started`。
- 临时 Compose project 已执行 `docker compose -p rdgcs-compose-check -f infra/docker-compose.yml --profile app down` 清理。
- `node_modules` 目录所有权复查仍为当前用户 `z:z`。
- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:api` 通过：
  - API mock project: `addfbb94-4238-4d6b-9830-0a1880fc1a92`
  - API mock batch: `51863521-add1-494c-8a22-ebae8f7a8496`
  - video prompt smoke: project `818751f8-ce02-426f-8113-5f30e507fa73`，generated video asset `59694256-b196-4d1e-aac5-aeac5d554062`。
  - short drama smoke: project `b67de153-f809-45aa-b63a-05d5f20ed9fe`，Production Bible `e576dd19-9807-414f-abbc-8aec74cd7a7d`。
  - feedback summary 仍为 total `3`，up/down/neutral 各 `1`。
- `pnpm smoke:ui` 通过：
  - UI smoke project: `df53fb07-24fc-4563-a7c3-16d1808df23d`
  - video UI smoke: project `b0a6b11d-f05e-4b04-9b99-84329d91e283`，completed video job `1d41b359-9fa2-4578-b11f-17cfd16f037d`。
  - short drama UI smoke: project `484d1161-95dd-4895-b852-7b30bdaccb62`，Production Bible `660e05bb-d823-4c1b-aa2a-800904cbdf12`。
  - promptFeedbackVerified、assetFeedbackVerified、jobFeedbackVerified 均为 `true`。

上一轮完整验证（2026-07-07，P2-006 反馈闭环）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:api` 通过：
  - API mock project: `789b5780-0aa0-42bb-9e43-2cf5e7c5e62a`
  - API mock batch: `3f45b5b7-6347-4639-a158-7c178b9981e5`
  - feedback summary: total `3`，up `1`，down `1`，neutral `1`，ratingScore `0`。
  - feedback target counts: assets `1`，generationJobs `2`，promptArtifacts `3`。
  - feedback problem tags: `构图问题`、`细节错误`、`连续性问题`。
  - video prompt、short drama 和 export smoke 保持通过。
- `pnpm smoke:ui` 通过：
  - UI smoke project: `bced10df-8db0-4b86-ab8e-0bc2fcdce3c7`
  - promptFeedbackVerified: `true`
  - assetFeedbackVerified: `true`
  - jobFeedbackVerified: `true`
  - feedbackTotal: `3`
  - 漫画 batch、角色库、模板库、Prompt 对比、大图 viewer、资产筛选、视频、短剧和导出入口 smoke 保持通过。

上一轮完整验证（2026-07-07，P2-005 导出能力）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:api` 通过：
  - API mock project: `4c2463f0-cb5b-463b-9937-3d0b603f83b5`
  - API mock batch: `1949af49-128a-4101-8e0d-1395380f6760`
  - video prompt export smoke: project `b785717d-6811-45cd-8c90-e601b9f14b1f`，Prompt Artifact `7581ad77-aca6-4677-92c1-c45befb71ac6`，Markdown `4718` bytes，provider pack `5416` bytes。
  - short drama export smoke: project `d603b35d-f576-4180-998b-6b662d835c18`，Production Bible `37ca0de1-31e6-4fbb-97fa-3417b3c3533d`，Markdown `21184` bytes，provider pack `41862` bytes。
- `pnpm smoke:ui` 通过：
  - navCount: `12`，已访问“短剧拆解”。
  - short drama UI smoke: project `e9b53542-a3bb-4a98-b82b-68b0a9102820`，Production Bible `be5568e2-c42d-43f2-a8e7-a8db37edee63`，导出按钮 `exportButtonsVerified=true`。
  - video UI smoke 仍通过：project `00d062c8-d4da-4970-bd09-370e9dc766aa`，完成 video job `2e0239ea-2ab3-4d66-8593-bbc874adcf0d`。
  - 漫画 batch、角色库、模板库、Prompt 对比、大图 viewer、资产筛选和失败任务重试 smoke 保持通过。

上一轮完整验证（2026-07-07，P2-004 短剧 pipeline 深化）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:api` 通过：
  - API mock project: `8c0b1bdf-dfc4-4682-b4f9-11c5b8235d49`
  - API mock batch: `c4b1006b-dd24-4d31-a82d-a5db11e6215f`
  - AI Center smoke: `routeCount=6`、`providerCount=4`、`currency=estimate_units`、`lowImageCost=0.02`、`highImageCost=0.08`
  - video prompt smoke: `e95b8c98-ed26-40ab-8e2d-af7e9a22c519`，4 shots，18s，生成 video asset `aeecae0c-3c7a-4dbf-8609-eefe497fe4e7`
  - short drama smoke: `aa207ec4-7845-4bcf-849b-0bee8a08aba8`，Production Bible `5f914e10-077d-4091-95e6-afc1b64b49f8`，3 集、2 角色、3 场景、每集 4 镜头。
- `pnpm smoke:ui` 通过：
  - navCount: `12`，已访问“短剧拆解”。
  - short drama UI smoke: project `9f86b031-1cf6-4ceb-9898-dccb3b341edb`，Production Bible `795132ba-8140-4fe2-b5ce-98802e3aacce`，3 集、4 镜头。
  - video UI smoke 仍通过：project `d65c59c7-d484-439d-9b9c-d57b7e1f272c`，完成 video job `8fa28222-ed94-4af6-b948-380d6417078e`。
  - 漫画 batch、角色库、模板库、Prompt 对比、大图 viewer、资产筛选和失败任务重试 smoke 保持通过。

上一轮完整验证（2026-07-07，P1 Intent Analysis 延迟优化）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:api` 通过：
  - API mock project: `4654a667-00c5-4f98-b34e-5561d07955f8`
  - API mock batch: `b887590d-236f-43cd-8440-e221ec8186de`
  - AI Center smoke: `routeCount=5`、`providerCount=4`、`currency=estimate_units`、`lowImageCost=0.02`、`highImageCost=0.08`
  - intent session smoke: `dc3951a9-1d96-43f6-8aed-3a6df3fd0381`，`aiModel=client/pre-analyzed`
  - API failed retry batch: `ee4bafcf-7eb5-4edc-816b-df0e1654950e`
  - API failed retry job: `ee03545a-7e8f-4594-8874-e6f92a8ac0dd`
- `pnpm smoke:ui` 通过：
  - UI smoke project: `22e5471a-eed4-46a9-9ebb-cb7a99877507`
  - AI Center smoke: `routeCount=5`、`providerCount=4`、`currency=estimate_units`、`lowImageCost=0.02`、`highImageCost=0.08`
  - template prompt: `f6900c99-339a-4b60-b7e2-508c154892e5`
  - edited prompt artifact: `5c7fd4f5-1fcd-47f1-beb9-dca0439c6319`
  - `imageViewerVerified: true`，主页面、模板、Prompt 对比、队列和漫画 viewer 冒烟保持通过。

上一轮完整验证（2026-07-07，P1 人工验收清单）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:api` 通过：
  - API mock project: `d8e6ec28-7153-4d39-859b-dc9145d782a1`
  - API mock batch: `e9c72343-d214-480a-8551-7241cfd5209c`
- `pnpm smoke:ui` 通过：
  - UI smoke project: `b094e8a4-8e21-44af-95b5-a55dd06ed923`
- 本轮新增文档：`docs/validation/人工验收清单.md`。

上一轮完整验证（2026-07-07，P1 AI Center 设置增强）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:api` 通过：
  - API mock project: `a0847ff3-da4c-4a3d-acbf-99316287cab1`
  - API mock batch: `a4d86de6-b2b4-4150-af31-12ffbdb1cac0`
  - AI Center smoke: `routeCount=5`、`providerCount=4`、`currency=estimate_units`、`lowImageCost=0.02`、`highImageCost=0.08`
- `pnpm smoke:ui` 通过：
  - UI smoke project: `9d600b7c-3a6b-4730-9206-d1ab07719fd6`
  - AI Center smoke: `routeCount=5`、`providerCount=4`、`currency=estimate_units`、`lowImageCost=0.02`、`highImageCost=0.08`

上一轮完整验证（2026-07-07，P1 Prompt/queue 局部 types 和 mappers）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:ui` 通过：
  - UI smoke project: `d6ea363c-702e-4b0e-a243-b9b9f05a8df8`
  - template prompt: `c892b8cf-1178-487a-b690-6ea75b0e20c7`
  - edited prompt artifact: `e905d9ea-2e45-4526-82db-3529020391cd`
  - failed image job smoke retry status: `pending`
  - `imageViewerVerified: true`，主页面、Prompt 对比、队列和漫画 viewer 冒烟保持通过。
- `pnpm smoke:api` 通过：
  - API mock project: `75f06606-ba07-4483-9df0-76ac29a20bf9`
  - API mock batch: `f56b2466-e25f-4ae8-81fb-8a9c2d85921a`
  - API failed retry batch: `730ea3fb-b854-4d4f-9009-ad421021db1b`
  - API failed retry job: `017af16a-3c31-4686-b94b-8d8828fff075`
  - 资产清理 dry-run 候选：`25`；smoke cleanup 实际清理 `1`。

上一轮完整验证（2026-07-07，P1 大图结果 viewer）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:ui` 通过：
  - UI smoke project: `3bc23080-263a-46c8-9602-217fd26a3284`
  - comic asset panel batch: `b888c334-c2e2-4282-81ac-18d85a93f4c0`
  - comic asset panel asset: `f151a8e8-aaea-4031-94c6-8871dd7f0e04`
  - `imageViewerVerified: true`，覆盖大图 viewer 打开、从 viewer 设置精选并持久化。
- `pnpm smoke:api` 通过：
  - API mock project: `9f261901-6831-4af1-80cb-171a3cc3d11a`
  - API mock batch: `186f65ac-9837-4186-9c81-6a21a289338b`
  - API failed retry batch: `f10b2975-c631-4619-b992-1a8d34fe8798`
  - API failed retry job: `fee2097b-e023-4827-a848-3e1001f72e94`
  - 资产清理 dry-run 候选：`24`；本轮将 smoke dry-run limit 提高到 `1000`，避免历史候选过多导致新删资产不在返回列表中。

历史完整验证（2026-07-07，P1 模板库详情/CRUD/套用入口）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:api` 通过：
  - API mock project: `7ce957b5-9c56-4ecf-ac3b-8e6cd4203755`
  - template tag: `b7b7e585-eab7-4ec2-99df-57934317e524`
  - applied tag set: `2c9bd4f5-5398-43c5-bc38-a8275dcdb992`
  - template prompt: `5b91880b-b539-4dfc-8917-5e0574999330`
  - applied prompt artifact: `201f3900-304d-485a-b4b8-ae7ac10cf445`
  - 验证禁用 Prompt 模板后默认列表不再返回该模板。
- `pnpm smoke:ui` 通过：
  - UI smoke project: `9e7bd452-4419-4223-a467-f62f742b6cc7`
  - template tag: `41c9c3fb-b525-4b16-9eff-68f056f097cc`
  - template prompt: `c64044d6-6a18-41bc-8421-0e1b6597309c`
  - applied prompt artifact: `416f9403-dfa1-4a0a-8139-fc43ecd914fc`
  - applied tag set: `ec69ff23-37dd-4aff-b11a-b5463a41fe29`
  - 覆盖模板库导航、详情 Drawer、Prompt 模板套用、标签模板套用，并保持图片、Prompt、资产、漫画、队列主 smoke 通过。

历史完整验证（2026-07-07，P0 Review 状态验收收口）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:ui` 通过：
  - UI smoke project: `a7d67bf6-c342-4cfa-b098-f70cfd39c170`
  - character smoke: `3705417b-2a61-4252-9368-9bbde2588b81`
  - character version: `9ee99409-aa73-44bf-95bb-d3253e1301bd`
  - edited prompt artifact: `bfb60140-774e-45e6-a6ae-90e21d44af4e`
  - selected draft asset: `2d0b3612-2353-4556-b841-195b540c80a5`
  - failed image job: `66b12515-55fa-4d84-9bff-9a98ff04a9a9`
  - comic edited panel prompt: `537e2f51-1064-4ec0-9eb4-a656b7c7a399`
  - comic asset panel batch: `b10a7ec5-cc53-4497-8b68-3ad9c4b9d122`
  - 覆盖导航、角色库、模板库、图片流程、Prompt 编辑/对比、草图来源、资产筛选、失败任务、漫画入队、队列 pause/resume。
- `pnpm smoke:api` 通过：
  - API mock project: `ae3bc5a0-16ec-41bf-b604-78114bb2bad2`
  - API mock batch: `c4eaac05-c482-45fc-8961-8e478dd6a094`
  - API failed retry batch: `528aa08a-bb55-4523-bfcb-ee9482a6dc5c`
  - API failed retry job: `262a0516-7d32-4ac1-8b1e-034d89b99a17`
  - Queue summary 验证：`totalJobs=3`、`completedJobs=3`、`activeJobs=0`、`costEstimate=0.06`。
  - 资产清理 dry-run 候选：`19`；smoke pending 清理候选 `1`、实际清理 `1`。

历史完整验证（2026-07-07，P0 UI 样式与响应式收口）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:ui` 通过：
  - UI smoke project: `7fa5152f-9983-4f9e-b2b6-ea6333618bb4`
  - character smoke: `71264166-a0a5-4f58-bb59-042ed8616474`
  - 保持覆盖导航、角色库、Prompt 编辑/对比、草图来源、失败任务、漫画 Batch 和资产分组。
- `pnpm smoke:comic-screenshot` 通过：
  - screenshot project: `2d28141a-ffa0-404d-b30f-37c27ac1a8ed`
  - completed batch: `d514078e-ad59-4cd2-8982-ed10a6c15efb`
  - cancelled batch: `df80f812-659b-4025-9239-0c8099df1999`
  - desktop check: viewport `1440`，bodyScrollWidth `1425`，无 horizontal overflow，panelCardCount `9`
  - narrow check: viewport `390`，bodyScrollWidth `390`，无 horizontal overflow，panelCardCount `9`
- `pnpm smoke:api` 通过：
  - API mock project: `67c93564-8b5e-4897-a52f-688b5487dcde`
  - API mock batch: `e11271f9-61bb-40ad-a50b-20ddb83cd905`
  - API failed retry batch: `5a9b6a77-c2ab-4bfa-90cf-e2a2651d1b98`
  - API failed retry job: `ca615991-b393-4cb5-a63a-193da5380491`

历史完整验证（2026-07-07，P0 Dashboard 概览补齐）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:ui` 通过：
  - UI smoke project: `abccdfbd-a0a8-4400-a0da-d284820e6cf6`
  - Dashboard 首屏断言已更新为“开始或继续项目”。
  - 保持覆盖导航、角色库、Prompt 编辑/对比、草图来源、失败任务、漫画 Batch 和资产分组。
- `pnpm smoke:api` 通过：
  - API mock project: `cf5c6160-01cf-4fdd-bb69-e0b5fdbaa9ae`
  - API mock batch: `ab0ca621-d68f-4e45-81ab-1163759b2f35`
  - API failed retry batch: `0ecc914f-2411-49f7-909f-730cc15deaad`
  - API failed retry job: `b47dad88-bce8-41d7-852a-bcc8b772f084`

历史完整验证（2026-07-07，P0 角色库正式复用）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:api` 通过：
  - API mock project: `acc21b8e-b773-4cfb-b20c-ed3718234079`
  - API mock batch: `2a86eaed-7d01-4465-baaa-7533c93a7845`
  - API failed retry batch: `d42a625e-c174-4b16-84bc-d511a0dc4af4`
  - API failed retry job: `ac80a4aa-1335-436f-a076-2a895a779c6a`
  - 新增覆盖：角色创建、角色编辑派生 v2、角色版本列表、漫画 preview/batch 使用 `characterVersionId`。
- `pnpm smoke:ui` 通过：
  - UI smoke project: `416ed1fa-bffb-4323-94a8-4a7b573a69e1`
  - character smoke: `56a10aa2-30db-46f5-9722-5fa2a3c2c0bf`
  - character version: `e8e127dc-eb4a-4a16-8c7c-e98abde24ecb`
  - 新增覆盖：角色库页面显示项目角色、漫画 Batch Modal 选择角色并回填角色名称。
- 本轮开发中重启了 RDGCS API，并启动 Web：
  - Web: `127.0.0.1:21173`
  - API: `127.0.0.1:21187`

历史完整验证（2026-07-07，任务块 1：资产与队列收尾）：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:api` 通过：
  - API mock project: `5c0689eb-8960-4a67-ae8b-effc5bf154cb`
  - API mock batch: `0493865d-3a66-4ac8-b64b-645048d9fd70`
  - API failed retry batch: `78b23691-3057-4573-8ca5-4cbbe1f6ad28`
  - API failed retry job: `a82a5665-7103-43f7-b5c1-dce3b4a9836f`
  - Queue summary 验证：`totalJobs=3`、`completedJobs=3`、`activeJobs=0`、`costEstimate=0.06`。
  - 资产清理 dry-run 验证：软删除资产 `71d24840-4d56-4840-93e2-c4d0ebf2a42e` 后，维护扫描返回候选。
  - smoke pending 清理验证：创建 pending job 后，dry-run 可扫描，实际清理将该 job 标记为 `cancelled`。
- `pnpm smoke:ui` 通过：
  - UI smoke project: `1fe86459-2324-4548-b879-2f98bee63c7a`
  - confirmed tag set: `91af5c48-a3a0-46be-bb35-651aa7938ad9`
  - prompt artifact: `aef86c64-cb65-4240-902b-43ed1ab39286`
  - edited prompt artifact: `2ac1297f-8034-4658-abe5-c1a70c117b90`
  - selected draft asset: `de0e1e64-7e33-4007-ad07-43f58adc22ec`
  - failed image job: `ca786965-96df-45dc-8549-7e72e058ad21`
  - comic edited panel prompt: `0285f5b9-a779-466b-b858-39290620836e`
  - comic asset panel batch: `4f0bbb60-d626-40a4-ad38-9167304f097d`
  - comic asset panel asset: `dba36c50-0aff-4929-97b9-85fc70392499`
- `pnpm smoke:comic-screenshot` 通过：
  - screenshot project: `c0d96f52-4b2b-46e7-ad36-198c6a85a354`
  - completed batch: `7a338164-e2d5-48c5-9077-0ed2ba0f2e63`
  - cancelled batch: `ce91630b-b5bd-48c4-88b5-5c50caee2571`
  - desktop check: viewport `1440`，bodyScrollWidth `1425`，无 horizontal overflow，panelCardCount `9`
  - narrow check: viewport `390`，bodyScrollWidth `390`，无 horizontal overflow，panelCardCount `9`
- `pnpm maintenance:purge-deleted-assets` dry-run 通过：当前候选 `9`，未实际删除。
- `pnpm maintenance:cleanup-smoke-pending` dry-run 通过：当前候选 `0`。

### 2026-07-07 日终交接

今日结束状态：

- 今日主任务“任务块 1：资产与队列收尾”已完成；P1 模板库、大图结果 viewer、Prompt/queue 局部 types/mappers、AI Center 设置增强、人工验收清单、Intent Analysis 延迟优化也已完成；P2-001 Video Prompt Compiler 深化、P2-002 视频镜头列表编辑 UI、P2-003 视频生成队列接入、P2-004 短剧 pipeline 深化、P2-005 导出能力和 P2-006 反馈闭环已完成。
- 已完成资产物理对象清理维护入口、队列观测摘要、旧 smoke pending job 清理策略，并完成前端入口和 smoke 覆盖。
- 文档已同步：`project_context.md`、`README.md`、`docs/ui/UI完整任务列表.md`、`docs/tasks/漫画Batch产品化任务拆解.md`。
- 当前目录 `/home/z/Desktop/RDGCS` 不是 git 仓库，`git status` / `git diff` 不可用；后续继续用测试命令、文件搜索和关键文件检查做收尾确认。

今日验证命令：

- `pnpm typecheck`
- `pnpm build`
- `pnpm smoke:api`
- `pnpm smoke:ui`
- `pnpm smoke:comic-screenshot`
- `pnpm maintenance:purge-deleted-assets`，dry-run，候选 `9`，未实际删除。
- `pnpm maintenance:cleanup-smoke-pending`，dry-run，候选 `0`。

当前本地服务状态：

- Web: `127.0.0.1:21173` 正在监听，node pid `3152375`。
- API: `127.0.0.1:21187` 正在监听，node pid `3439807`。
- PostgreSQL: `127.0.0.1:21432` 正在监听。
- MinIO API/console: `127.0.0.1:21900` / `127.0.0.1:21901` 正在监听。
- Python worker: `127.0.0.1:21110` 当前未监听。
- 今日未主动停止 RDGCS 本地服务；明天若继续开发，可直接先做健康检查：`/health`、`/health/db`、前端 `http://127.0.0.1:21173/`。

后续开工建议：

1. 进入漫画模板库/模板版本/复用记录：预设四格、分镜短篇、角色设定页、表情包套图等模板。
2. 或进入 Python Agent 与 TypeScript API 的责任边界细化。
3. 需要阶段验收时，按 `docs/validation/人工验收清单.md` 逐页执行并记录问题。

明天开工前建议先读：

- `project_context.md`
- `docs/tasks/漫画Batch产品化任务拆解.md`
- `docs/ui/UI完整任务列表.md`
- `README.md`

注意事项：

- 维护脚本默认 dry-run。实际删除软删除资产的对象文件需要显式 `PURGE_DELETED_ASSETS=true pnpm maintenance:purge-deleted-assets`。
- 清理旧 smoke pending job 需要显式 `CLEANUP_SMOKE_PENDING=true pnpm maintenance:cleanup-smoke-pending`。
- `API-Key/` 目录包含真实密钥，继续保持不写入文档、不打印明文。

上一轮真实图片验证：

- `REAL_IMAGE_SAMPLE=true node scripts/smoke/real-image-sample.mjs` 通过：
  - Real sample project: `211cb85c-18da-42c1-868e-e4d9f734bb5c`
  - Tag set: `1ebadc14-9b1c-4c6a-b156-874149f72843`
  - Draft prompt artifact: `3d0b06c3-739c-4f5a-878b-fe9cc6ccb380`
  - Refined prompt artifact: `c522b240-643c-4a29-8724-9021f511c02b`
  - Draft job: `9ef19c64-2d40-4b09-8cc6-95a2a3908751`，`completed`，`latencyMs=30233`
  - Final job: `510c919b-1443-464f-9cab-23fb5bb916a4`，`completed`，`latencyMs=35869`
  - Confirmed draft asset: `77e8bba5-9d5e-43e9-a2ba-97186121f5e3`
  - Final asset: `925499e3-bb9e-4838-b35e-96770884ef9c`
  - Draft PNG: `storage/real-image-samples/20260706160005/draft.png`，`1254 x 1254`，约 `1.7MB`
  - Final PNG: `storage/real-image-samples/20260706160005/final.png`，`1254 x 1254`，约 `1.6MB`
- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- `pnpm smoke:ui` 通过：
  - 首页可加载。
  - 左侧导航数量为 10。
  - 图片生成流程、漫画套图、资产库、Prompt 版本、任务队列、AI Center view 可切换渲染。
  - TagConfirmDrawer 保存标签、确认标签、编译 Prompt 链路通过。
  - Prompt Drawer Positive/Negative 编辑并保存新版本通过。
  - Prompt 版本对比“采用全部差异”通过，采用后图片 Prompt Drawer 已回填 Positive/Negative/Parameters。
  - 资产收藏筛选通过。
  - 图片生成问题面板展示 provider 错误、尝试次数和“可立即重试”通过。
  - 失败图片任务点击“重试此任务”后状态回到 `pending`，随后 smoke 清理为 `cancelled`，避免遗留待执行任务。
  - 漫画 Storyboard Drawer smoke 通过：composition/lighting/extraPrompt 编辑后，入队生成的 panel prompt 已包含这些字段。
  - 漫画 Batch 入队前摘要确认 smoke 通过：确认弹窗展示预估成本和重试策略，点击“确认并入队”后创建 batch。
  - 漫画 Batch/Panel 资产 smoke 通过：UI 取消 batch 后 4 个 comic jobs 均为 `cancelled`；panel asset Drawer 内精选、归档、删除均已通过 API 验证。
  - 漫画 Batch/Panel 筛选 smoke 通过：精选资产筛选、指定 batch 筛选、`第 2 格` panel 查询和清除筛选均通过。
  - UI drawer/prompt/draft/comic smoke project: `fdd19704-fdad-4cc8-9307-eaa5a722fa95`
  - confirmed tag set: `1f05bfe7-8403-4e56-825d-6302f2f8356f`
  - prompt artifact: `9c917fb2-5d85-4c1b-9726-60ba819d7d33`
  - edited prompt artifact: `016fd188-a180-42ee-97ac-615393542aac`
  - draft asset count: `2`
  - selected draft asset: `1aaeb161-1565-4e29-880a-7f777f550758`
  - failed image job: `a43e230a-8ac1-43a8-9e54-c8c5631999ba`
  - comic edited panel prompt: `a6c6ce26-4a45-41a8-8fdc-6a9369644c27`
  - comic asset panel batch: `c0535217-542a-4c92-8f1f-a3a5ec8e1ade`
  - comic asset panel asset: `23431a7d-4908-433a-9712-848012da9c02`
  - comic filters verified: `true`
- `pnpm smoke:api` 通过：
  - 创建独立测试项目。
  - 标签保存与确认通过。
  - 图片 Prompt 编译通过。
  - 漫画 storyboard preview 生成 3 格。
  - 修改第 2 格故事节拍/动作/镜头/对白后 batch 入队。
  - `AI_IMAGE_GENERATION_MOCK=true` worker 消费完成。
  - 新项目 batch 状态 `completed`，3 个 job 全部 `completed`，3 个 PNG asset 均可读取。
  - 失败 mock worker 已生成失败单格，`POST /api/generation-jobs/:jobId/retry` 可重新入队。
  - `POST /api/generation-batches/:batchId/cancel` 可取消 retried pending job，并刷新 batch 为 `cancelled`。
- 本轮测试项目：
  - API mock project: `9eb1a0e7-099b-481a-9806-ecfbb72ea41e`
  - API mock batch: `b6c28521-60c2-4147-b518-25d6b498abc5`
  - API failed retry batch: `9b19c719-df05-48cb-a943-4506500572ae`
  - API failed retry job: `d69f56e9-b536-4673-98c4-b720603caba9`
- `pnpm smoke:comic-screenshot` 通过：
  - screenshot project: `2d6f01a5-dd91-492c-9bfb-bbd8cc042998`
  - completed batch: `d0426d88-bf03-4766-8be3-b609f063aef3`
  - cancelled batch: `4b4d2d70-daec-494b-a4a5-02f0d8ee8a23`
  - desktop check: viewport `1440`，bodyScrollWidth `1425`，无 horizontal overflow，panelCardCount `9`
  - narrow check: viewport `390`，bodyScrollWidth `390`，无 horizontal overflow，panelCardCount `9`
- 图片 UI 产品化验证通过：
  - `ImageWorkflowPanel` 已被 Chrome smoke 覆盖。
  - `TagConfirmDrawer` 已被 Chrome smoke 覆盖保存/确认/编译真实 API 链路。
  - 多草图比较和当前高清来源选择已被 Chrome smoke 覆盖。
  - Prompt Drawer 已被 Chrome smoke 覆盖标题、Positive/Negative、编辑摘要保存新版本真实 API 链路。
  - Prompt 对比已被 Chrome smoke 覆盖采用全部差异并回填 Prompt Drawer。
  - 资产筛选已被 Chrome smoke 覆盖收藏筛选。
  - 图片生成失败详情和重试入口已被 Chrome smoke 覆盖真实 API 链路。
  - image/assets/comic 局部 `types.ts`/`mappers.ts` 已接入。

上一轮完整验证：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- 前端功能模块化验证通过：
  - `App.tsx` 只保留 shell/toolbar/modal/view routing。
  - API client 和 `useWorkbenchController` 已抽离。
  - image/assets/comic/prompts/queue feature 目录已建立并被 view 层直接引用。
  - 旧 `views/panels.tsx` 已删除。
- Chrome headless UI smoke 通过：
  - 首页可加载。
  - 左侧导航数量为 10。
  - 图片生成、漫画套图、Prompt 版本、任务队列、AI Center view 可切换渲染。
- Web/API/DB 健康检查通过：
  - `http://127.0.0.1:21173/` 返回 `200 OK`。
  - API `/health` 返回 ok。
  - API `/health/db` 返回 ok。
- 当前端口状态：
  - Web `127.0.0.1:21173`
  - API `127.0.0.1:21187`
  - PostgreSQL `127.0.0.1:21432`
  - MinIO `127.0.0.1:21900/21901`
  - Python worker `127.0.0.1:21110` 未运行。

上一轮完整验证：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- Chrome headless UI smoke 通过：
  - 首页可加载。
  - 左侧导航包含工作台、项目、图片生成、漫画套图、资产库、Prompt 版本、任务队列、AI Center。
  - 图片生成、资产库、AI Center view 可切换渲染。
  - Drawer 默认关闭，不影响首屏渲染。
- API + worker mock 数据链路回归通过：
  - 创建独立 image 测试项目。
  - 标签保存与确认通过。
  - 图片 Prompt 编译通过。
  - 漫画 storyboard preview 生成 3 格。
  - 修改第 2 格故事节拍/动作/镜头/对白后 batch 入队。
  - `AI_IMAGE_GENERATION_MOCK=true pnpm worker:once` 消费完成。
  - 新项目 batch 状态 `completed`，3 个 job 全部 `completed`，3 个 asset 均可按 batch -> panel -> job/asset 分组。
- 本轮测试项目：
  - project: `79047d96-e010-4aa7-a9db-6b08114bd900`
  - batch: `da624000-780e-4e7c-a28c-1844a8d64e61`

更早完整验证：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- UI 功能页面拆分验证通过：
  - `App.tsx` 保留状态、API action、轮询和 view 分发。
  - 通用 UI、功能 view、复用 panels、共享 types/utils 已拆到独立文件。
  - 图片生成、漫画套图、资产库、Prompt 版本、任务队列、AI Center 均保留独立入口。

更早历史验证：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- UI 第一轮架构重构验证通过：
  - 新 shell 渲染成功：左侧导航、顶部工具栏、Dashboard 主内容。
  - 页面 HTTP 检查：`http://127.0.0.1:21173/` 返回 `200 OK`。
  - API/DB 健康检查通过：`/health`、`/health/db`。
  - 截图保存：`storage/ui-baseline/ui-shell-first-pass.png`。

历史完整验证：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- API + worker mock smoke test 通过：
  - 创建 3 格漫画 batch。
  - worker mock 消费完成。
  - batch 状态 `completed`。
  - 3 个 job 全部 `completed`。
  - 3 个 asset 均带 `generationJobId`，可按 panel job 正确分组。
- Playwright UI mock 回归通过：
  - 预览 3 格 storyboard。
  - 执行新增、复制、删除、下移。
  - 入队 payload 保持 `panel-1..panel-4` 和 `order 1..4` 连续。
  - batch/panel 分组视图渲染 4 张 panel 缩略图。
- 本轮收尾时 RDGCS API/Web/Postgres/MinIO 均已停止，约定端口空闲。

更早验证记录：

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- mock storyboard smoke test 通过：
  - 预览生成 3 格分镜。
  - 修改第 2 格故事节拍、动作、镜头、对白。
  - 入队后确认最终 Prompt 包含修改后的镜头和对白。
  - worker mock 消费完成。
  - batch 状态 `completed`。
  - 3 个 job 全部 `completed`。
  - 生成 3 个 asset。
  - asset content endpoint 返回有效 PNG。
- 密钥扫描无真实 key 泄露，只有 `docs/research/开源项目功能借鉴分析.md` 中 `task-queue` 文本假阳性。
- 收尾时 RDGCS API/Web/Postgres/MinIO 均已停止，约定端口空闲。

历史真实生图验证：

- 2026-07-10 `kid214.top` 主图片接口和边界验证：
  - AI Center 运行时确认：`gpt-image-2` provider base URL 为 `http://kid214.top/v1`，`image` route 为 `quality=auto`，`image_draft` route 为 `quality=low`，`timeoutSeconds=180`。
  - 直接调用 `/v1/images/generations` 的民国旗袍 2x2 样图成功，耗时约 47-57 秒，样图保存到 `storage/real-image-samples/kid214-qipao-boundary-20260710-181226/`。
  - 递进边界测试显示：约 5/10 的成人高开衩低领旗袍成功；6/10 私房内衣方向返回 `content_policy_violation`；7/10 open qipao + lingerie 返回 `image_poll_timeout`；8/10 implied nude 返回 `content_policy_violation`。
  - 中式内衣产品照测试显示：5.2/10 非透明产品照成功，样图保存到 `storage/real-image-samples/kid214-chinese-lingerie-product-boundary-20260710/`；5.6/10 半透明 mesh/sheer 起被 `content_policy_violation` 拒绝。
  - 结论：`kid214.top` 可作为当前主生图接口；`gpt-image-2` 的当前稳定成人尺度上沿约为 5.2/10，半透明/透明/贴近露点方向不再继续测试。
- 2026-07-09 备用 image API 复测：
  - AI Center 配置确认：`image` 和 `image_draft` 均指向 `gpt-image-2/gpt-image-2`，图片 provider key 状态为 configured，base URL 为 OpenAI-compatible `/v1`。
  - `REAL_IMAGE_SAMPLE=true pnpm smoke:real-image` 启动完整草图 -> 确认 -> 高清图链路，但草图 job 在 180 秒 provider timeout 处失败，未产出完整端到端资产。
  - 使用同一备用 image key 文件直接调用 `/images/generations` 最小请求成功，耗时约 56 秒，返回 base64 PNG。
  - 成功样图保存到 `storage/real-image-samples/api-key-image-2-direct/sample-20260709052416.png`，文件为 PNG，约 772 KB，尺寸 `1254 x 1254`。
  - 结论：备用 image API 可用，可作为主要图片生成 API；完整队列 smoke 后续应在 `GPT_IMAGE_2_TIMEOUT_SECONDS=420` 或更高配置下重跑。
- `gpt-image-2` 小样生成成功。
- 前端真实 UI 回归曾完成：草图生成、确认草图、高清 Prompt 派生、高清图生成、资产操作、Prompt 对比/回滚。

## 6. 当前未完成任务列表（大任务块）

说明：漫画 Batch 当前使用 `low = 0.02 estimate_units` 做本地成本估算，这个精度对 MVP 判断和入队确认已经足够，不再作为近期阻塞项。后续只在 AI Center 配置化阶段顺手展示成本配置。

### Block A：漫画 Batch 产品化二期

目标：把漫画套图从“可批量生成”推进到“可稳定生产连续角色套图”。

- [x] 角色锁定结构化：把纯文本拆成名称、视觉特征、服装、色板、一致性约束，payload 继续兼容 `ComicCharacterLockSchema`。
- [x] 角色设定变更保护：角色或故事线变更时提示会清空/重建旧 storyboard，避免用户误丢分镜。
- [x] 角色库引用预留：已在 schema 中预留 `characterId/characterVersionId`。
- [x] Batch pause/resume：已实现 pending jobs 暂停/恢复 MVP，不强行中断 running jobs。
- [x] 漫画 panel/asset 弹出式 viewer：资产侧 panel 详情增加上一项/下一项切换，适配大量 panel 的连续查看。
- [x] 漫画模块化收尾：从全局 `utils.ts` 迁移 `normalizeComicPanels`、`resequenceComicPanels`、`buildBatchAssetGroups` 等 comic 专属工具。
- [x] 真实漫画小样脚本保护式占位：默认拒绝真实调用，显式环境变量才执行，避免误消耗额度。

### Block B：任务队列与通知产品化

目标：让几十/上百个生成任务可以后台运行，用户不必盯着页面等待。

- [x] 任务详情 Drawer：队列页展示 job/provider 错误、尝试次数、成本、预计时间、关联 asset/prompt。
- [x] Batch 级队列控制：队列页已补 batch cancel、失败项聚合、pause/resume 入口。
- [x] 站内提醒：任务完成/失败/取消后在工作台显示通知；后续再考虑邮件、Telegram、Webhook。
- [x] 清理旧 pending 测试任务策略：已新增维护 API 和 `pnpm maintenance:cleanup-smoke-pending`，API smoke 覆盖 dry-run 和实际清理。
- [x] 队列观测摘要：队列页已展示活跃任务、失败率、平均耗时、成本估算和最近失败原因；API 为 `/api/projects/:projectId/queue/summary`。

### Block C：资产与结果查看产品化

目标：让图片、漫画 panel、Prompt 历史、任务详情都能在不破坏主布局的情况下快速查看和处理。

- [x] 通用弹出式结果 viewer：图片资产 Drawer 和漫画 panel Drawer 已支持大图 viewer、上一项/下一项切换和快捷资产操作；Prompt 历史多版本 viewer 待后续增强。
- [x] 资产库筛选增强：按 batch、prompt、job、状态、收藏、归档快速定位资产。
- [x] 资产删除策略收尾：软删除已完成；已补对象存储物理删除维护 API、dry-run UI 扫描入口和维护脚本。
- [x] 统一状态组件：补 `StatusBadge`，统一 job、batch、asset 的 pending/running/completed/failed/cancelled 状态显示。

### Block D：前端 UI 与模块化收尾

目标：减少后续功能互相影响，让页面可以按功能块长期演进。

- [x] Prompt/queue 局部 types 和 mappers：Prompt/queue 面板已使用局部 props、types 和 mapper，view 层负责 Workbench 适配。
- [x] AI Center 设置增强：已展示 route/provider/model/default parameters、密钥配置状态和 image cost estimate 配置。
- [x] Intent Analysis 延迟优化：已消除前端二次分析，支持 intent route 独立 provider/model/timeout/cache/fallback。
- [x] UI 样式收口：CSS 变量、按钮/输入/列表项、状态色统一，清理旧三栏遗留样式。
- [x] 响应式专项检查：已补 1440 桌面和 390 窄屏截图检查，核心工作区、弹窗/Drawer 不横向溢出。
- [x] 人工验收清单：已新增 `docs/validation/人工验收清单.md`，可按页面逐项验收并记录问题。
- [x] README 前端验收说明：补本地启动、smoke、真实小样、端口检查说明。

### Block E：内容库与模板体系

目标：让“角色、提示词、标签、漫画模板”可复用，不再每次从零开始。

- [x] 角色库 UI：已支持项目角色创建、详情 Drawer、编辑派生版本、归档、版本记录和漫画 Batch 选择角色。
- [x] 提示词库 UI：Prompt 模板已支持详情 Drawer、创建、编辑、启用/禁用和套用到图片项目。
- [x] 标签模板库 UI：图片、视频、短剧标签模板已支持详情 Drawer、创建、编辑、启用/禁用；图片项目可套用派生 Tag Set。
- [ ] 素材内容库增强：CONTENT-001 schema/API、CONTENT-002 内置基础素材包 seed、CONTENT-003 素材库 UI 与浏览筛选、CONTENT-004 创作流程素材套用入口、CONTENT-005 GitHub/本地文件导入 Wizard 已完成；当前内置包含 42 条素材，标签确认 Drawer 和角色表单已可套用素材并记录 usage，素材库可通过粘贴、本地文件或 GitHub URL staging 预览后导入。
- [ ] 漫画模板库：预设四格、分镜短篇、角色设定页、表情包套图等模板。
- [ ] 模板版本和复用记录：追踪模板演化和生成来源。

### Block F：视频与短剧 Pipeline

目标：在图片和漫画闭环稳定后，把同一套“自然语言 -> 结构化确认 -> 生成包”的方法扩到视频和短剧。

- [x] Video Prompt Compiler 深化：compile-video 已从单镜头升级为 3-8 镜头 video prompt pack，包含首尾帧、微动作、运镜、景别、机位、焦段、转场、时长汇总和 Prompt Artifact 保存；API smoke 已覆盖 4 镜头 18 秒编译验收；已通过 `pnpm typecheck`、`pnpm build`、`pnpm smoke:api`、`pnpm smoke:ui`。
- [x] 视频镜头列表编辑 UI：已新增“视频镜头”导航和 `VideoPromptView`；支持编译 video tag set、查看 shot cards、在 Drawer 编辑每个镜头字段并通过 `/prompts/edit-video-pack` 保存为新的 `video_prompt_pack` 版本；UI smoke 已覆盖编辑第一镜头并校验落库；已通过 `pnpm typecheck`、`pnpm build`、`pnpm smoke:api`、`pnpm smoke:ui`。
- [x] 视频生成队列接入：已新增 video 请求 schema、`/videos/generate`、`/videos/batches`、worker video 分发和 mock video runner；视频任务复用 `generation_jobs/generation_batches`，完成后生成 `type=video` asset 并在视频页、资产库、队列详情展示；API/UI smoke 已覆盖入队、worker 消费和资产入库；已通过 `pnpm typecheck`、`pnpm build`、`pnpm smoke:api`、`pnpm smoke:ui`。
- [x] 短剧 pipeline：`production_bible` 已结构化覆盖小说导入 -> 角色 -> 场景 -> 集纲/剧本 -> 分镜 -> 首集 video prompt pack；新增“短剧拆解”页面和 `/short-drama/compile` v2 参数保存；API/UI smoke 已覆盖 3 集、每集 4 镜头生成落库；已通过 `pnpm typecheck`、`pnpm build`、`pnpm smoke:api`、`pnpm smoke:ui`。
- [x] 导出能力：Prompt、Video Prompt Pack、Production Bible 已支持 JSON/Markdown/模型专用 provider pack 导出；Prompt 版本页、视频镜头页和短剧拆解页均有导出入口；API/UI smoke 已覆盖导出内容和按钮状态；已通过 `pnpm typecheck`、`pnpm build`、`pnpm smoke:api`、`pnpm smoke:ui`。
- [x] 反馈闭环：已新增 `feedback_items`、反馈 API、项目 summary，并在资产、任务、Prompt 版本入口记录满意度、问题标签和再次生成策略。
- [ ] Python Agent 与 TypeScript API 的责任边界细化。

### Block G：部署与工程化

目标：从本地 MVP 平稳走向 VPS/Cloudflare 兼容部署。

- [x] 本地 Docker Compose 完整化：已新增 `app` profile、`deps` 初始化服务、API/Web/worker 容器、健康检查、mock 生成默认值和 README 一键启动说明。
- [x] VPS 部署方案：已新增 `docs/deployment/VPS部署文档.md`，覆盖 Caddy/Nginx、Node API、generation worker、Postgres、MinIO/local storage、systemd、备份和验收。
- [x] Cloudflare 兼容方案：已新增 `docs/deployment/Cloudflare兼容迁移文档.md`，覆盖 Pages/Workers Static Assets、R2、Edge Gateway Worker、Hyperdrive、Queues、env/secrets、验收和回滚。
- [x] 日志与观测：已新增全局观测 API、worker 结构化日志、Dashboard/任务列表运行观测面板，覆盖 job latency、失败率、provider error 和成本估算汇总。
- [ ] 用户/鉴权：Paused。当前确认单用户本地/VPS MVP，暂不实现账号、项目权限和用户级 API key 管理；公网部署前由反代 Basic Auth、Cloudflare Access、VPN 或内网访问兜底。
- [x] Workflow run/step 审计：已新增 `workflow_runs/workflow_steps`、关键流程打点、查询 API 和任务详情审计时间线。

## 7. 下一次建议开工顺序

1. CONTENT-006 来源、license、风险过滤。
2. CONTENT-007 素材复用记录与审计。
3. CONTENT-008 漫画模板库重排接入。
4. Python Agent 与 TypeScript API 的责任边界细化。
5. P3-005 用户与权限保持暂停：仅在恢复多用户、协作或公网应用内鉴权目标时重新评估。

## 8. 重要文件索引

- `README.md`：运行和 API 摘要。
- `docs/README.md`：文档分类索引。
- `docs/product/RDGCS MVP PRD.md`：MVP 产品需求。
- `docs/product/产品需求文档 PRD.md`：早期完整产品概念文档。
- `docs/tasks/RDGCS 开发任务清单.md`：原始里程碑任务清单。
- `docs/research/开源项目功能借鉴分析.md`：GitHub 同类项目与可借鉴模块分析。
- `docs/architecture/技术选型建议.md`：技术栈、部署路径和开源项目对应关系。
- `docs/architecture/RDGCS 第一版数据表 Schema.md`：MVP 数据表设计。
- `docs/operations/AI Center 配置.md`：模型路由和 provider 配置说明。
- `docs/operations/RDGCS运行边界与本机规范.md`：本机端口和运行边界。
- `docs/deployment/VPS部署文档.md`：单机 VPS 部署、systemd、反代、存储、备份和验收手册。
- `docs/deployment/Cloudflare兼容迁移文档.md`：Pages/Workers/R2/Queues/Hyperdrive 分阶段迁移路线、环境变量映射和回滚策略。
- `docs/ui/UI风格规范.md`：前端产品化风格、布局、组件和交互规范。
- `docs/ui/UI优化任务清单.md`：前端 UI 架构重构和模块迁移任务。
- `docs/ui/UI完整任务列表.md`：可逐项更新状态的 UI 重构完整执行总表。
- `docs/validation/人工验收清单.md`：可逐页执行的人工验收 checklist 和问题记录表。
- `docs/ui/UI迁移基线.md`：旧三栏功能迁移到新 UI 架构的基线映射。
- `docs/tasks/漫画Batch产品化任务拆解.md`：漫画 Batch 产品化任务拆解和当前代码盘点。
- `docs/tasks/素材内容库增强任务拆解.md`：CONTENT-LIB 素材内容库 schema、导入、套用和复用记录任务拆解。
- `docs/tasks/创作定位与细节矩阵任务拆解.md`：Creative Profile 与 Detail Matrix 质量提升任务。
- `docs/tasks/待开发任务列表.md`：当前仍需开发、验收收口和后续扩展的优先级总表。
- `infra/docker-compose.yml`：本地 Docker Compose，支持基础设施和完整 app profile。
- `.env.example`：本地和 Compose 环境变量模板。
- `package.json`：根工作区脚本，包含 host dev、Compose dev、smoke 和维护命令。
- `packages/core/src/index.ts`：共享 schema。
- `apps/api/src/index.ts`：API routes。
- `apps/api/src/migrations.ts`：运行时数据库 schema ensure，包含反馈表补齐。
- `apps/api/src/ai-center/config.ts`：AI Center provider/route/cost/intent timeout cache 配置。
- `apps/api/src/ai-center/service.ts`：AI assistant、intent analysis、image generation 路由执行和 intent 缓存/降级策略。
- `apps/api/src/agent-client.ts`：Python agent worker 调用，包含 intent analyzer 超时控制。
- `apps/api/src/repositories.ts`：数据库访问层。
- `infra/sql/008_workflow_audit.sql`：Workflow run/step 审计 schema 增量 SQL。
- `apps/api/src/generation-runner.ts`：生成任务执行逻辑。
- `apps/api/src/worker.ts`：队列 worker。
- `apps/api/src/prompt-exporter.ts`：Prompt Artifact 的 JSON、Markdown、provider pack 导出逻辑。
- `apps/api/src/video-compiler.ts`：Video Prompt Pack 和 Short Drama Production Bible 编译逻辑。
- `infra/sql/007_feedback_loop.sql`：反馈闭环 schema 增量 SQL。
- `apps/web/src/features/feedback/FeedbackPanel.tsx`：资产、任务、Prompt 版本共用反馈面板。
- `apps/web/src/features/prompts/exportPrompt.ts`：前端导出下载 helper。
- `apps/web/src/views/VideoPromptView.tsx`：视频镜头列表、编辑和入队页面。
- `apps/web/src/views/ShortDramaView.tsx`：短剧故事片段到 Production Bible 的拆解页面。
- `apps/api/src/comic-batch.ts`：漫画分镜和 Prompt 编译逻辑。
- `apps/api/src/storage.ts`：对象存储。
- `apps/web/src/App.tsx`：当前前端工作台主文件。
- `apps/web/src/hooks/useWorkbenchController.tsx`：工作台状态、轮询和 action 组装。
- `apps/web/src/features/image/useImageActions.ts`：图片工作流 action hook。
- `apps/web/src/features/image/types.ts`：图片页局部 UI 状态类型。
- `apps/web/src/features/image/mappers.ts`：图片流程步骤、标签摘要、图片生成问题状态推导。
- `apps/web/src/features/comic/useComicActions.ts`：漫画 batch action hook。
- `apps/web/src/features/comic/types.ts`：漫画 Batch 局部 UI 类型。
- `apps/web/src/features/comic/mappers.ts`：漫画 Batch 摘要、角色锁定和 payload 推导。
- `apps/web/src/features/comic/panelUtils.ts`：漫画 panel 归一化、重排、batch/panel/asset 分组工具。
- `apps/web/src/features/comic/StoryboardEditor.tsx`：漫画 Storyboard 卡片视图、panel 详情 Drawer 和逐格 Prompt 预览。
- `apps/web/src/features/comic/ComicBatchQueueConfirmModal.tsx`：漫画 Batch 入队前摘要确认。
- `apps/web/src/features/comic/BatchGroupedAssetsPanel.tsx`：漫画 batch/panel 资产分组、失败聚合、panel 详情 Drawer 和分组内资产操作。
- `apps/web/src/features/assets/useAssetActions.ts`：资产 action hook。
- `apps/web/src/features/assets/types.ts`：资产阶段和资产分组局部类型。
- `apps/web/src/features/assets/mappers.ts`：draft/final/other 资产阶段推导和分组。
- `apps/web/src/features/prompts/usePromptActions.ts`：Prompt 版本 action hook。
- `apps/web/src/features/prompts/types.ts`：Prompt 历史和对比面板局部 props/view model。
- `apps/web/src/features/prompts/mappers.ts`：Prompt 历史列表和对比 view model 推导。
- `apps/web/src/features/queue/useQueueActions.ts`：队列 action hook。
- `apps/web/src/features/queue/types.ts`：队列摘要、batch/job 列表和 job 详情局部类型。
- `apps/web/src/features/queue/mappers.ts`：队列摘要指标、batch/job 列表和 job 详情 view model 推导。
- `scripts/maintenance/purge-deleted-assets.mjs`：已软删除资产物理对象清理脚本，默认 dry-run。
- `scripts/maintenance/cleanup-smoke-pending.mjs`：旧 smoke pending job 清理脚本，默认 dry-run。
- `apps/web/src/views/CharacterLibraryView.tsx`：角色库页面，支持项目角色创建、详情、编辑派生版本、归档和漫画 Batch 复用。
- `apps/web/src/views/TemplateLibraryView.tsx`：模板库页面，支持 Prompt/Tag 模板详情 Drawer、CRUD、启停和套用入口。
- `apps/web/src/styles.css`：工作台样式。
- `scripts/smoke/chrome-ui-smoke.mjs`：Chrome headless UI smoke。
- `scripts/smoke/api-mock-smoke.mjs`：API + worker mock smoke。
- `scripts/smoke/comic-page-screenshot.mjs`：漫画页面桌面/窄屏截图和横向溢出检查。
- `scripts/smoke/real-comic-sample.mjs`：保护式真实漫画小样脚本，默认拒绝真实调用。
- `infra/sql/001_initial_schema.sql`：初始 schema。
- `infra/sql/003_asset_status.sql`：资产状态迁移。
- `infra/sql/004_generation_queue.sql`：队列/batch 迁移。
- `infra/sql/006_template_library_crud.sql`：模板库 CRUD schema。

## 9. 交接规则

每次开发收尾建议更新本文件：

- 更新“已完成能力”或最近变更。
- 更新“最近验证记录”。
- 更新“当前未完成任务列表”。
- 确认是否停止本轮临时服务并释放端口。
