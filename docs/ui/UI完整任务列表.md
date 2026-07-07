# RDGCS UI 完整任务列表

日期：2026-07-07

用途：本文件是前端 UI 产品化重构的完整执行清单。后续开发按任务编号领取、实施、验证和更新状态。

关联文档：

- `docs/ui/UI风格规范.md`
- `docs/ui/UI优化任务清单.md`
- `project_context.md`

## 1. 状态标记

| 状态 | 含义 |
|---|---|
| Todo | 尚未开始 |
| Doing | 正在开发 |
| Review | 已完成代码，待验证 |
| Done | 已验证通过 |
| Blocked | 被依赖或外部条件阻塞 |

## 2. 优先级

| 优先级 | 含义 |
|---|---|
| P0 | UI 架构重构必须完成，否则后续功能会继续堆在旧三栏里 |
| P1 | 图片和漫画产品化必须完成 |
| P2 | 角色库、模板库、视频/短剧入口增强 |
| P3 | 工程化、自动化回归、部署体验 |

## 3. 第一轮目标

第一轮只做 UI 架构迁移，不新增复杂业务能力。

完成后应达到：

1. 左侧有稳定导航。
2. 顶部有当前页面标题、当前项目、主操作按钮。
3. 主内容区以展示为主。
4. 项目创建和 AI 解析需求从按钮打开弹窗。
5. 图片生成、漫画套图、资产、Prompt、任务队列拆成独立 view。
6. 原有 API 调用和核心流程不丢失。
7. `pnpm typecheck` 和 `pnpm build` 通过。

## 4. 完整任务总表

### UI-M0：基线与迁移准备

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M0-001 | P0 | Done | 盘点当前 `App.tsx` 中所有状态、API 调用、业务函数 | 无 | 已记录到 `docs/ui/UI迁移基线.md` |
| UI-M0-002 | P0 | Done | 记录当前三栏工作台功能位置 | UI-M0-001 | 已记录到 `docs/ui/UI迁移基线.md` |
| UI-M0-003 | P0 | Done | 截图当前首页、标签确认、Prompt、漫画 batch、资产、队列区域 | 本地前端可启动 | 已保存 `storage/ui-baseline/ui-shell-first-pass.png`、`comic-batch-desktop.png`、`comic-batch-narrow.png` |
| UI-M0-004 | P0 | Done | 确认 mock worker 和真实 worker 验收边界 | 无 | 已记录到 `docs/ui/UI迁移基线.md` |
| UI-M0-005 | P1 | Done | 建立 UI 任务状态更新习惯 | 无 | 本文件和 `project_context.md` 已随本轮更新 |

### UI-M1：App Shell

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M1-001 | P0 | Done | 创建 `AppShell` 组件 | UI-M0 | 页面具备 sidebar、toolbar、main 三段结构 |
| UI-M1-002 | P0 | Done | 创建 `SidebarNav` 组件 | UI-M1-001 | 左侧导航可渲染全部模块 |
| UI-M1-003 | P0 | Done | 创建 `TopToolbar` 组件 | UI-M1-001 | 显示页面标题、当前项目、主操作 |
| UI-M1-004 | P0 | Done | 创建 view state | UI-M1-002 | 可切换 `dashboard/image/comic/assets/prompts/queue` |
| UI-M1-005 | P0 | Done | 把旧三栏替换为新 shell 容器 | UI-M1-001 | 主布局已改为 sidebar + toolbar + main |
| UI-M1-006 | P1 | Done | 增加导航 active 状态 | UI-M1-004 | 当前 view 清楚可见 |
| UI-M1-007 | P1 | Done | 增加窄屏导航适配 | UI-M1-002 | `pnpm smoke:comic-screenshot` 390px 无横向溢出，主导航和核心页面窄屏可访问 |

### UI-M2：基础组件

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M2-001 | P0 | Done | 创建 `Button` 样式规范 | UI-M1 | primary、secondary、ghost、danger 可用 |
| UI-M2-002 | P0 | Done | 创建 `Modal` 组件 | UI-M1 | 支持标题、关闭、内容、底部操作 |
| UI-M2-003 | P0 | Done | 创建 `Drawer` 组件 | UI-M1 | 右侧打开，宽度稳定 |
| UI-M2-004 | P0 | Done | 创建 `ConfirmDialog` | UI-M2-002 | 删除/取消/回滚确认组件已可复用 |
| UI-M2-005 | P1 | Done | 创建 `StatusBadge` | UI-M1 | job、batch、asset 状态统一 |
| UI-M2-006 | P1 | Done | 创建 `EmptyState` | UI-M1 | 无项目、无资产、无任务状态统一 |
| UI-M2-007 | P1 | Done | 创建 `PageHeader` | UI-M1 | 页面标题和操作区统一 |
| UI-M2-008 | P1 | Done | 创建 `Toast` 或全局状态提示 | UI-M2-002 | 已新增 `NotificationCenter` 站内提醒 |

### UI-M3：项目与意图解析

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M3-001 | P0 | Done | 创建 `ProjectCreateModal` | UI-M2-002 | 已由 `WorkflowModal` 承载项目创建流程，顶部入口和 Dashboard 空状态均可打开 |
| UI-M3-002 | P0 | Done | 创建 `IntentAnalyzeModal` | UI-M2-002 | 已由 `WorkflowModal` 承载 AI 解析需求流程，保留输入、示例和 AI 优化建议 |
| UI-M3-003 | P0 | Done | 迁移 `startWorkflow` 到弹窗流程 | UI-M3-001 | 成功后关闭弹窗并进入图片生成 view |
| UI-M3-004 | P0 | Done | 保留 AI 优化建议入口 | UI-M3-002 | Modal 中保留 AI 优化建议入口 |
| UI-M3-005 | P1 | Done | 创建 `ProjectSummary` | UI-M1 | Dashboard 显示当前项目标题、类型、标签/Prompt/资产/队列摘要 |
| UI-M3-006 | P1 | Done | 创建无项目状态 | UI-M2-006 | Dashboard 首屏展示“开始或继续项目”、AI 解析入口和最近项目 |
| UI-M3-007 | P1 | Done | 创建最近项目列表入口 | API 项目列表 | Dashboard 可读取最近项目，并通过 `openProject` 加载已有项目 |

### UI-M4：工作台 Dashboard

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M4-001 | P0 | Done | 创建 `DashboardView` | UI-M1 | 作为默认 view |
| UI-M4-002 | P0 | Done | 展示当前项目下一步建议 | UI-M3-005 | Dashboard 已展示项目、标签、Prompt、资产、队列摘要 |
| UI-M4-003 | P1 | Done | 展示最近资产摘要 | assets API | Dashboard 最近资产区可见最新图片缩略图 |
| UI-M4-004 | P1 | Done | 展示活跃任务摘要 | generation jobs API | Dashboard 展示 active/pending/failed/cost 和活跃任务列表 |
| UI-M4-005 | P1 | Done | 展示最近 Prompt 版本 | prompts API | Dashboard 可查看最近 Prompt 版本并切换当前 Prompt |

### UI-M5：图片生成视图

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M5-001 | P0 | Done | 创建 `ImageWorkspaceView` | UI-M1 | 图片生成入口独立 |
| UI-M5-002 | P0 | Done | 迁移标签展示到图片视图 | 当前 tag state | 当前标签可见 |
| UI-M5-003 | P0 | Done | 创建 `TagConfirmDrawer` | UI-M2-003 | `pnpm smoke:ui` 已覆盖保存标签、确认标签 |
| UI-M5-004 | P0 | Done | 迁移 `compileImagePrompt` | UI-M5-003 | `pnpm smoke:ui` 已验证 Prompt artifact 生成 |
| UI-M5-005 | P0 | Done | 创建 `ImagePromptEditor` | UI-M2-003 | `pnpm smoke:ui` 已覆盖 Positive/Negative 编辑并保存新版本 |
| UI-M5-006 | P0 | Done | 迁移草图生成入口 | generation API | 图片 Prompt 面板已提供草图/意向图入队入口，`pnpm smoke:ui` 覆盖 mock 草图生成和来源选择 |
| UI-M5-007 | P0 | Done | 迁移高清图生成入口 | generation API | 图片 Prompt 面板已提供高清图入队入口，真实小样已验证草图 -> 高清图链路 |
| UI-M5-008 | P1 | Done | 草图确认状态可视化 | asset confirm API | 多草图比较、当前高清来源和 UI smoke 选择来源已完成 |
| UI-M5-009 | P1 | Done | 基于草图优化高清 Prompt 入口 | refine API | 资产页当前高清来源区已提供优化入口，真实小样已验证生成高清 Prompt 后再生成高清图 |
| UI-M5-010 | P1 | Done | 图片流程步骤条 | UI-M5 | `pnpm smoke:ui` 已覆盖图片生成流程入口 |
| UI-M5-011 | P1 | Done | 图片生成失败详情面板 | generation jobs API | 图片工作流内展示 provider 错误、尝试次数、下一次执行/重试时间，`pnpm smoke:ui` 已覆盖重试入口 |

### UI-M6：漫画套图视图

详细任务拆解见：`docs/tasks/漫画Batch产品化任务拆解.md`。

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M6-001 | P0 | Done | 创建 `ComicBatchView` | UI-M1 | 漫画套图独立页面 |
| UI-M6-002 | P0 | Done | 创建 `ComicBatchCreateModal` | UI-M2-002 | 已迁入 Batch Modal，角色、故事线、格数、生成模式/质量可配置 |
| UI-M6-003 | P0 | Done | 迁移 storyboard preview | comic preview API | Chrome smoke 已覆盖生成可编辑分镜 |
| UI-M6-004 | P0 | Done | 创建 `StoryboardEditor` | UI-M6-003 | 已拆独立组件，支持故事节拍、场景、动作、镜头、对白、构图、光线、补充 Prompt |
| UI-M6-005 | P0 | Done | 保留新增、删除、复制、重排 | UI-M6-004 | 入队前 order/panelId 连续校验 |
| UI-M6-006 | P0 | Done | 迁移 comic batch 入队 | comic batch API | 已增加入队前摘要确认，Chrome smoke 覆盖确认弹窗后再入队 |
| UI-M6-007 | P0 | Done | 迁移 `BatchAssetGroupedView` | generation jobs/assets API | 已拆为 `BatchGroupedAssetsPanel`，按 batch -> panel -> asset 展示，并支持 batch/status/panel 筛选 |
| UI-M6-008 | P1 | Done | panel 详情 Drawer | UI-M2-003 | Storyboard panel Drawer 和资产侧 panel 详情 Drawer 均已完成，资产侧支持大图 viewer 和快捷操作 |
| UI-M6-009 | P1 | Done | 失败 panel 单项重试 | retry API | 失败/取消项可在 panel 卡片和 Drawer 中重试 |
| UI-M6-010 | P1 | Done | 一键重试当前 batch 失败项 | UI-M8-003 | Batch 卡片已支持聚合失败项重试 |

### UI-M7：资产库

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M7-001 | P0 | Done | 创建 `AssetLibraryView` | UI-M1 | 资产库独立页面 |
| UI-M7-002 | P0 | Done | 创建 `AssetGrid` | assets API | 资产库按草图/高清/其他分区展示缩略图，`pnpm smoke:ui` 覆盖资产渲染和草图来源选择 |
| UI-M7-003 | P0 | Done | 迁移收藏、归档、恢复、删除 | asset APIs | 资产详情 Drawer 和漫画 panel Drawer 均保留收藏、归档、恢复、删除入口 |
| UI-M7-004 | P1 | Done | 增加资产筛选栏 | UI-M7-002 | 已支持阶段、状态、收藏筛选，`pnpm smoke:ui` 覆盖收藏筛选 |
| UI-M7-005 | P1 | Done | 增加 batch/prompt/job 筛选 | 数据字段 | 资产库定位输入可按 batch/prompt/job/title/metadata 搜索 |
| UI-M7-006 | P1 | Done | 创建 `AssetDetailDrawer` | UI-M2-003 | Drawer 已展示 asset/job/prompt/batch/panel 来源信息，支持上一项/下一项、大图 viewer 和资产操作 |
| UI-M7-007 | P1 | Done | 分组视图内资产操作 | UI-M6-007 | panel 详情 Drawer 内可精选、归档、删除 |
| UI-M7-008 | P2 | Done | 物理删除对象存储脚本入口占位 | storage 维护脚本 | 已新增维护 API、dry-run UI 扫描入口和 `pnpm maintenance:purge-deleted-assets` |

### UI-M8：Prompt 版本

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M8-001 | P0 | Done | 创建 `PromptVersionView` | UI-M1 | Prompt 版本独立页面 |
| UI-M8-002 | P0 | Done | 迁移版本列表 | prompts API | Prompt 版本页已列出历史版本并支持选择为当前版本 |
| UI-M8-003 | P0 | Done | 迁移 Prompt 对比 | compare API | `pnpm smoke:ui` 已覆盖当前版本与历史版本对比 |
| UI-M8-004 | P0 | Done | 迁移回滚派生 | rollback API | Prompt 版本页已提供回滚按钮，动作派生新版本而不覆盖历史 |
| UI-M8-005 | P1 | Done | 保存版本时支持命名和备注 | edit API 字段 | Prompt Drawer 已支持标题和编辑摘要，`pnpm smoke:ui` 验证入库 |
| UI-M8-006 | P1 | Done | 字段级 diff UI | compare payload | Positive、Negative、Parameters 已分字段展示当前/目标差异 |
| UI-M8-007 | P2 | Done | 一键采用差异 | diff UI | 可采用单字段或全部差异回填 Prompt Drawer，`pnpm smoke:ui` 已覆盖 |

### UI-M9：任务队列

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M9-001 | P0 | Done | 创建 `GenerationQueueView` | UI-M1 | 队列独立页面 |
| UI-M9-002 | P0 | Done | 迁移 job 列表 | generation jobs API | 队列页展示 pending/running/completed/failed/cancelled job，详情 Drawer 可追溯错误、Prompt 和资产 |
| UI-M9-003 | P0 | Done | 迁移 batch 列表 | generation batches API | 队列页展示 batch 状态、完成数、失败数、成本和预计时间 |
| UI-M9-004 | P0 | Done | 迁移单任务取消和重试 | cancel/retry API | 队列页、图片问题面板、漫画分组页均保留单 job 取消/重试入口，smoke 覆盖失败重试 |
| UI-M9-005 | P1 | Done | 增加任务详情 Drawer | UI-M2-003 | 错误、尝试次数、成本、预计时间、Prompt 和资产可见 |
| UI-M9-006 | P1 | Done | Batch 级取消入口 | batch cancel API | 队列页可取消整个 batch |
| UI-M9-007 | P1 | Done | Batch 级暂停/恢复入口 | 后端 API 待补 | 已实现 pending jobs pause/resume MVP |
| UI-M9-008 | P1 | Done | 失败项聚合 | jobs filter | 队列页 batch 卡片展示失败/取消数量并可批量重试 |
| UI-M9-009 | P2 | Done | 任务完成/失败站内提醒 | Toast/notification | 已新增任务完成/失败/取消站内提醒 |
| UI-M9-010 | P1 | Done | 队列观测摘要 | queue summary API | 队列页展示活跃任务、失败率、平均耗时、成本估算和最近失败原因 |

### UI-M10：角色库

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M10-001 | P1 | Done | 创建 `CharacterLibraryView` | UI-M1 | 角色库页面可访问 |
| UI-M10-002 | P1 | Done | 创建角色空状态 | UI-M2-006 | 已展示角色库下一轮任务骨架 |
| UI-M10-003 | P1 | Done | 创建 `CharacterCreateModal` | content library/role API | 已可保存项目角色，`pnpm smoke:ui` 覆盖角色库创建后的显示 |
| UI-M10-004 | P1 | Done | 角色列表和详情 Drawer | UI-M2-003 | 已支持角色列表、详情 Drawer、编辑、归档 |
| UI-M10-005 | P1 | Done | 漫画 batch 选择角色 | UI-M6-002 | 漫画 Batch 创建 Modal 可选择项目角色并回填结构化字段 |
| UI-M10-006 | P2 | Done | 角色版本和复用记录 | schema/API 待评估 | 已新增 `character_versions`，编辑会派生新版本，详情 Drawer 展示版本记录 |

### UI-M11：模板库

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M11-001 | P2 | Done | 创建 `TemplateLibraryView` | UI-M1 | 模板库页面可访问 |
| UI-M11-002 | P2 | Done | 展示标签模板 | libraries API | 可查看 image/video/short_drama 模板 |
| UI-M11-003 | P2 | Done | 展示 Prompt 模板 | libraries API | 可查看模板名称和用途 |
| UI-M11-004 | P2 | Done | 模板详情 Drawer | UI-M2-003 | Prompt/Tag 模板均可打开详情 Drawer，查看正文、schema、tags、dimensions |
| UI-M11-005 | P3 | Done | 模板 CRUD | 后端 API 待补 | 已支持 Prompt/Tag 模板创建、编辑、启用/禁用，禁用后不进入默认候选 |
| UI-M11-006 | P2 | Done | 模板套用入口 | 当前项目/tag set/prompt flow | 标签模板可派生 Tag Set，image Prompt 模板可派生 Prompt Artifact，UI/API smoke 已覆盖 |

### UI-M12：AI Center 与设置

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M12-001 | P1 | Done | 创建 `AiCenterView` | ai-center config API | 路由、provider、模型状态和成本估算配置可见 |
| UI-M12-002 | P1 | Done | 显示 assistant/image/image_draft 路由 | config API | AI Center 已展示 assistant、intent、review、image、image_draft 的 route/provider/model/default parameters；intent route 支持 timeout/cache/fallback 配置 |
| UI-M12-003 | P1 | Done | 显示密钥配置状态，不显示密钥 | config API | AI Center 仅展示 `apiKeyConfigured` 配置状态，不渲染密钥明文 |
| UI-M12-004 | P2 | Done | 显示成本估算配置 | env/config 待补 | low/medium/auto/high 成本、单位和来源可见；漫画入队确认读取同一配置 |
| UI-M12-005 | P2 | Todo | 设置页占位 | UI-M1 | 后续账号、偏好、部署配置有入口 |

### UI-M13：样式与响应式

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M13-001 | P0 | Done | 重写主布局 CSS | UI-M1 | 主断点已放宽到 1120px，核心工作区窄屏降为单栏 |
| UI-M13-002 | P0 | Done | 定义 CSS 变量 | UI 风格规范 | 已补控件、选中态、状态背景、危险/归档提示、阴影等语义变量 |
| UI-M13-003 | P1 | Done | 统一按钮、输入、列表项样式 | UI-M2 | 基础控件、按钮 hover/focus、列表卡片选中态已统一 |
| UI-M13-004 | P1 | Done | 统一状态色 | UI-M2-005 | pending/running/completed/failed/cancelled 状态色使用语义变量 |
| UI-M13-005 | P1 | Done | 桌面端 1366/1440/1920 检查 | 页面完成 | `pnpm smoke:comic-screenshot` 1440px 无横向溢出；UI smoke 覆盖主页面渲染 |
| UI-M13-006 | P1 | Done | 窄屏检查 | 页面完成 | `pnpm smoke:comic-screenshot` 390px 无横向溢出，filter bar 可见 |
| UI-M13-007 | P1 | Done | 移除旧三栏遗留样式 | 新视图稳定 | 旧三栏关键挤压点已收口，workspace/filter/history/job 等响应式规则已补齐 |

### UI-M14：回归测试与验收

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M14-001 | P0 | Done | `pnpm typecheck` | 每轮开发 | 通过 |
| UI-M14-002 | P0 | Done | `pnpm build` | 每轮开发 | 通过 |
| UI-M14-003 | P0 | Done | 固化 Chrome UI smoke | UI-M1 到 UI-M11 | 已覆盖导航、角色库、模板库、图片流程、Prompt、草图来源、资产筛选、失败任务、漫画入队、队列 pause/resume |
| UI-M14-004 | P0 | Done | API + worker mock smoke | API/worker | `pnpm smoke:api` 覆盖漫画 batch、失败单格 retry、batch cancel、pause/resume、queue summary、资产清理 dry-run、旧 smoke pending 清理 |
| UI-M14-005 | P1 | Done | 人工验收清单 | UI-M14-003 | 已新增 `docs/validation/人工验收清单.md`，用户可按页面逐项验收 |
| UI-M14-006 | P1 | Done | 真实生图小样验收 | 用户确认消耗额度 | 已完成真实草图 -> 选择来源 -> 高清 Prompt -> 高清图，输出在 `storage/real-image-samples/20260706160005/` |
| UI-M14-007 | P1 | Done | 端口清理检查 | 每轮收尾 | 2026-07-07 日终已记录：Web/API/Postgres/MinIO 正在监听，Python worker 未监听 |

### UI-M15：文档与交接

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M15-001 | P0 | Done | 更新 `project_context.md` | 每轮完成 | 最新进度可交接 |
| UI-M15-002 | P1 | Done | 更新 README 前端验收说明 | UI 架构稳定 | 已补 smoke、真实图片/漫画小样保护命令 |
| UI-M15-003 | P1 | Done | 更新 UI 文档任务状态 | 每轮完成 | 本文件状态准确 |
| UI-M15-004 | P2 | Todo | 记录已废弃旧布局说明 | UI-M13-007 | 后续不回退三栏 |

### UI-M16：前端功能模块化

| 编号 | 优先级 | 状态 | 任务 | 依赖 | 验收 |
|---|---|---|---|---|---|
| UI-M16-001 | P0 | Done | 抽离 API client | 当前 App action | `apps/web/src/api/` 统一封装 GET/POST/PATCH/DELETE |
| UI-M16-002 | P0 | Done | 抽离 `useWorkbenchController` | UI-M16-001 | `App.tsx` 只负责 shell、toolbar、view routing |
| UI-M16-003 | P0 | Done | 建立 feature 目录 | UI-M16-002 | `features/image/comic/assets/prompts/queue` 可独立维护 |
| UI-M16-004 | P0 | Done | 将 `views/panels.tsx` 拆入对应 feature | UI-M16-003 | 单文件不再承担多个业务域 |
| UI-M16-005 | P1 | Done | 拆分 feature 内 hooks | UI-M16-003 | image/comic/assets/prompts/queue action 已拆到 feature hook |
| UI-M16-006 | P1 | Done | 拆分 feature 内 types 和 mappers | UI-M16-003 | image/assets/comic/prompts/queue 均已有局部 types/mappers；Prompt/queue 面板已减少完整 `WorkbenchViewProps` 依赖 |
| UI-M16-007 | P1 | Done | 增加 barrel exports | UI-M16-003 | view 层导入路径稳定 |
| UI-M16-008 | P1 | Done | 固化模块化回归 smoke | UI-M14-003 | typecheck/build/Chrome smoke/API mock smoke 已可重复执行 |

## 5. 现有功能迁移对照表

| 现有能力 | 当前位置 | 目标位置 | 迁移任务 |
|---|---|---|---|
| 自然语言需求输入 | 左栏常驻 | `IntentAnalyzeModal` | UI-M3-002 |
| 解析并创建项目 | 左栏按钮 | 顶部按钮 + Modal | UI-M3-001, UI-M3-003 |
| AI 优化建议 | 左栏按钮 | Modal 内或顶部操作 | UI-M3-004 |
| 标签化确认 | 中栏 | `TagConfirmDrawer` | UI-M5-003 |
| 编译图片 Prompt | 中栏按钮 | 图片生成 view 操作 | UI-M5-004 |
| Prompt 编辑 | 右栏 | `ImagePromptEditor` | UI-M5-005 |
| 草图/高清图生成 | 右栏按钮 | 图片生成 view 操作区 | UI-M5-006, UI-M5-007 |
| 草图确认和高清优化 | 右栏资产区 | 图片生成 view + 资产详情 | UI-M5-008, UI-M5-009 |
| 漫画 batch 表单 | 右栏 | `ComicBatchCreateModal` | UI-M6-002 |
| Storyboard 编辑 | 右栏嵌入表单 | `StoryboardEditor` | UI-M6-004 |
| batch/panel 资产分组 | 右栏 | `ComicBatchView` | UI-M6-007 |
| 资产历史 | 右栏 | `AssetLibraryView` | UI-M7-001 |
| 收藏/归档/删除 | 右栏资产卡片 | 资产库和分组视图 | UI-M7-003, UI-M7-007 |
| Prompt 版本历史 | 右栏 | `PromptVersionView` | UI-M8-001 |
| Prompt 对比/回滚 | 右栏 | `PromptVersionView` | UI-M8-003, UI-M8-004 |
| 任务队列 | 右栏 | `GenerationQueueView` | UI-M9-001 |
| 单任务取消/重试 | 右栏 | `GenerationQueueView` | UI-M9-004 |
| AI Center 状态 | 左栏底部 | `AiCenterView` + sidebar 状态 | UI-M12-001 |
| 调试数据 | 右栏 details | 开发模式/设置页 | UI-M12-005 |

## 6. 第一批执行包

建议下一次实际编码只做这一批，控制风险：

| 执行顺序 | 任务 |
|---|---|
| 1 | UI-M0-001 到 UI-M0-004 |
| 2 | UI-M1-001 到 UI-M1-005 |
| 3 | UI-M2-001 到 UI-M2-004 |
| 4 | UI-M3-001 到 UI-M3-004 |
| 5 | UI-M4-001 到 UI-M4-002 |
| 6 | UI-M14-001 到 UI-M14-004 |
| 7 | UI-M15-001 到 UI-M15-003 |

第一批完成标准：

- 新 shell 可以运行。
- 项目创建/AI 解析进入 Modal。
- Dashboard 可显示当前项目上下文。
- 旧图片和漫画核心流程至少仍能通过入口访问。
- typecheck/build 通过。

## 7. 第二批执行包

| 执行顺序 | 任务 |
|---|---|
| 1 | UI-M5 图片生成完整迁移 |
| 2 | UI-M6 漫画套图完整迁移 |
| 3 | UI-M7 资产库迁移 |
| 4 | UI-M8 Prompt 版本迁移 |
| 5 | UI-M9 任务队列迁移 |
| 6 | UI-M13 样式和响应式修正 |
| 7 | UI-M14 回归测试补齐 |

第二批完成标准：

- 旧三栏功能完全迁移到新 view。
- 主页面以内容展示为主。
- 资产、Prompt、任务、漫画 batch 均有独立入口。
- mock worker 下可完成图片和漫画 batch UI 验收。

## 8. 第三批执行包

| 执行顺序 | 任务 |
|---|---|
| 1 | UI-M10 角色库 |
| 2 | UI-M11 模板库 |
| 3 | UI-M12 AI Center/设置增强 |
| 4 | UI-M9 batch 暂停/恢复和通知增强 |
| 5 | UI-M8 Prompt diff 升级 |
| 6 | UI-M7 高级资产筛选 |

第三批完成标准：

- 漫画 batch 可复用角色库角色。
- 模板库有可查看入口。
- AI Center 配置状态更清楚。
- 图片产品化体验进入可长期使用状态。

## 9. 每轮开发收尾清单

每轮 UI 开发完成后必须执行：

- [x] 更新本文件对应任务状态。
- [x] 更新 `project_context.md`。
- [x] 执行 `pnpm typecheck`。
- [x] 执行 `pnpm build`。
- [x] 如启动过服务，检查并说明 RDGCS 端口状态。
- [x] 如创建临时测试文件或截图，清理或移动到约定目录。
- [x] 明确下一轮建议任务。

2026-07-07 收口说明：P0 Review 项已复验并关闭，图片、资产、Prompt、队列、AI Center、响应式和模块化状态不再悬空。本轮已通过 `pnpm typecheck`、`pnpm build`、`pnpm smoke:ui`、`pnpm smoke:api`。P1 模板库详情/CRUD/套用入口、大图结果 viewer、Prompt/queue 局部 types/mappers、AI Center 设置增强、人工验收清单、Intent Analysis 延迟优化已完成；P2-001 Video Prompt Compiler 深化、P2-002 视频镜头列表编辑 UI、P2-003 视频生成队列接入、P2-004 短剧 pipeline 深化、P2-005 导出能力和 P2-006 反馈闭环已完成；P3-001 Docker Compose 完整化、P3-002 VPS 部署文档和 P3-003 Cloudflare 兼容迁移文档已完成，下一轮建议进入 P3-004 日志与观测。
