# 漫画 Batch 产品化任务拆解

日期：2026-07-07

目标：在图片工作流已完成稳定闭环后，把“漫画套图”从可验证功能升级为可交付产品流程。重点不是重新造一套生成链路，而是复用现有图片 Prompt、任务队列、资产存储、失败重试和资产管理能力，让用户可以稳定完成“角色锁定 -> 分镜编辑 -> 批量生成 -> 分格管理 -> 局部重试/复用”。

## 1. 产品闭环

目标闭环：

```text
当前图片 Prompt / 项目风格
-> 漫画 Batch 创建
-> 角色锁定
-> 故事线拆分为可编辑 Storyboard
-> 逐格确认故事节拍、场景、动作、镜头、对白、补充 Prompt
-> 批量编译 panel Prompt
-> 生成 Batch / Jobs
-> Worker 批量生成
-> 按 batch -> panel -> asset 分组展示
-> 失败单格重试 / Batch 操作 / 资产操作
-> 后续复用到角色库、短剧/视频 pipeline
```

## 2. 当前代码盘点

### 2.1 前端

| 模块 | 文件 | 当前能力 | 主要缺口 |
|---|---|---|---|
| 漫画页面组合 | `apps/web/src/views/ComicBatchView.tsx` | 组合 `ComicBatchPanel`、`BatchGroupedAssetsPanel`、`BatchListPanel`，已形成漫画工作台 + 资产/队列布局；截图和筛选验收已覆盖 | 角色库正式复用和模板化仍待后续 |
| 漫画创建与分镜 | `apps/web/src/features/comic/index.tsx`、`StoryboardEditor.tsx`、`ComicBatchQueueConfirmModal.tsx` | 创建进入 Modal；角色锁定已结构化；Storyboard 已拆独立组件；panel Drawer 可编辑关键字段；支持新增/复制/删除/重排；入队前已有摘要确认 | 后续接角色库选择和版本复用 |
| 漫画 actions | `apps/web/src/features/comic/useComicActions.ts`、`features/queue/useQueueActions.ts` | preview、batch 入队、逐格编辑、重排、清空；batch cancel；batch pause/resume；失败项批量 retry；入队后更新 batches/jobs/prompts | 后续可补批量优先级/计划时间 UI |
| 分组资产视图 | `apps/web/src/features/comic/BatchGroupedAssetsPanel.tsx` | 按 batch -> panel -> job/assets 展示；失败聚合；panel 详情 Drawer；上一格/下一格；单格取消/重试；资产精选/归档/删除；batch/status/panel 筛选已完成 | 后续可补大图专用 viewer |
| 队列视图复用 | `apps/web/src/features/queue/index.tsx` | queue summary、batch 列表、job 列表、单 job 取消/重试；queue actions 已提供 batch cancel、pause/resume、failed jobs retry | 队列页本身仍未聚焦当前漫画 batch，可后续增加 batch 快速定位 |
| 状态和类型 | `apps/web/src/types.ts`、`apps/web/src/utils.ts`、`features/comic/types.ts`、`features/comic/mappers.ts` | 已新增 comic 局部 types/mappers；`ComicPanelDto`、`BatchAssetGroup`、comic payload/summary 已可复用 | `BatchAssetGroup`、`normalizeComicPanels` 等工具仍有部分留在全局 types/utils |
| 自动验收 | `scripts/smoke/api-mock-smoke.mjs`、`scripts/smoke/chrome-ui-smoke.mjs`、`scripts/smoke/comic-page-screenshot.mjs` | API mock、Chrome UI smoke、桌面/窄屏截图验收已覆盖漫画主链路、失败重试、batch cancel、筛选、入队前摘要确认 | 待补真实漫画小样保护脚本 |

### 2.2 后端/API

| 模块 | 文件 | 当前能力 | 主要缺口 |
|---|---|---|---|
| Core schema | `packages/core/src/index.ts` | `ComicCharacterLockSchema`、`ComicPanelSchema`、`CreateComicImageBatchRequestSchema` | schema 已足够 MVP；后续角色库需要 `characterId/versionId` 等引用字段 |
| Storyboard/Prompt | `apps/api/src/comic-batch.ts` | 故事线拆分、基础场景/动作推断、panel Prompt 编译、成本估算 | 拆分逻辑仍是规则型；后续可接 AI Center 进行专业分镜；成本配置还在 env 默认值 |
| Comic routes | `apps/api/src/index.ts` | `/images/comic-storyboard/preview`、`/images/comic-batches` | 已能创建 batch/jobs/prompts；batch cancel/pause/resume 复用 generation batch API；失败项批量重试当前由前端聚合调用 job retry |
| Batch routes | `apps/api/src/index.ts` | `GET /api/generation-batches/:batchId`、`POST /api/generation-batches/:batchId/cancel`、`/pause`、`/resume` | pause/resume 当前为 pending jobs MVP，不强行中断 running jobs |
| Queue/repository | `apps/api/src/repositories.ts` | generation_batches、generation_jobs、cancel batch、pause/resume pending jobs、刷新 batch stats、queue summary | pause/resume 当前为 scheduled/metadata MVP，不强行中断 running jobs；后续可做更完整的队列状态机 |
| Worker | `apps/api/src/worker.ts`、`apps/api/src/generation-runner.ts` | image job 消费、mock/真实 provider、失败重试 | 漫画复用 image worker；不需要新 worker，但需要更好的 batch 级进度和失败暴露 |

## 3. 产品化原则

1. 主页面以展示为主：漫画页面展示当前 Batch 状态、Storyboard 摘要、资产分组和下一步建议。
2. 创建和配置进入 Modal/Drawer：Batch 创建、角色锁定编辑、panel 详情编辑都不长期占据主页面。
3. Storyboard 是专注工作区：逐格编辑可以保留在页面主体，但需要更清晰的 panel 卡片、详情 Drawer 和状态提示。
4. 复用图片链路：生图、存储、失败重试、资产操作尽量复用现有 image/assets/queue 能力。
5. 先做 mock 可重复验收，再考虑真实漫画生成。真实漫画多图成本高，不纳入日常 smoke。

## 4. 大任务列表

### CMB-M0：基线与现状验收

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CMB-M0-001 | P0 | Done | 盘点当前 comic 前端/API/schema/worker/smoke | 本文档已记录 |
| CMB-M0-002 | P0 | Done | 单独跑一次当前 comic API mock smoke，记录 batch/job/asset 输出 | `pnpm smoke:api` 通过，batch `8802f074-61e7-4b22-bb07-e2e90167d063` |
| CMB-M0-003 | P0 | Done | 记录当前漫画页面截图和交互痛点 | 已保存 `storage/ui-baseline/comic-batch-desktop.png`、`comic-batch-narrow.png` 和检查报告 |

### CMB-M1：漫画页面信息架构

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CMB-M1-001 | P0 | Done | 重排 `ComicBatchView`：顶部状态/当前 Batch 摘要，下方 Storyboard/资产分组/队列 | 已改为 comic workspace + summary + 下方资产/队列区 |
| CMB-M1-002 | P0 | Done | 创建 `ComicBatchCreateModal` 或 Drawer | 已创建 Batch Modal，角色、故事线、格数、生成模式/质量/重试策略进入操作层 |
| CMB-M1-003 | P1 | Done | 创建空状态和下一步建议 | 无 Prompt、无 storyboard 时都有明确入口 |
| CMB-M1-004 | P1 | Done | 显示当前 route/mode/quality/cost estimate | route/mode/quality/重试已展示；入队前摘要确认展示成本估算，`low = 0.02 estimate_units` 当前不再阻塞 |

### CMB-M2：角色锁定产品化

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CMB-M2-001 | P0 | Done | 将角色描述拆成结构化编辑：名称、视觉特征、服装、色板、一致性约束 | payload 仍符合并扩展 `ComicCharacterLockSchema` |
| CMB-M2-002 | P1 | Done | 主页面展示角色锁定摘要卡 | 用户能快速确认当前 batch 的角色一致性设定 |
| CMB-M2-003 | P1 | Done | 角色设定变更时提示会清空旧 storyboard | 已用确认提示避免无意丢失分镜 |
| CMB-M2-004 | P2 | Done | 预留角色库引用字段设计 | 已预留 `characterId`、`characterVersionId` |

### CMB-M3：Storyboard 编辑器增强

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CMB-M3-001 | P0 | Done | 把 storyboard UI 拆成 `StoryboardEditor` feature 组件 | 已新增 `apps/web/src/features/comic/StoryboardEditor.tsx`，comic 主组件瘦身 |
| CMB-M3-002 | P0 | Done | 增加 panel 详情 Drawer | 已可编辑 storyBeat、scene、action、camera、composition、lighting、dialogue、extraPrompt |
| CMB-M3-003 | P0 | Done | 卡片主视图只展示关键信息和状态 | 主页面改为扫读卡片，详细字段进入 Drawer |
| CMB-M3-004 | P0 | Done | 保留新增/复制/删除/重排，并强化 order 连续校验 | 入队前校验 `panel-1..n` 和 `order 1..n` 连续 |
| CMB-M3-005 | P1 | Done | 增加逐格 Prompt 预览入口 | Panel Drawer 已展示逐格 Prompt 预览 |

### CMB-M4：Batch 入队与队列控制

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CMB-M4-001 | P0 | Done | 入队前显示 batch 摘要：格数、模式、质量、成本、失败重试策略 | 已新增 `ComicBatchQueueConfirmModal`，用户确认后再创建 batch |
| CMB-M4-002 | P0 | Done | 前端接入 `POST /api/generation-batches/:batchId/cancel` | 已在套图资产分组中支持 pending/running batch 取消 |
| CMB-M4-003 | P1 | Done | 失败 panel 聚合显示 | Batch 卡片已展示失败/取消 panel 聚合条和数量指标 |
| CMB-M4-004 | P1 | Done | 一键重试当前 batch 失败项 | 已通过前端批量调用 job retry，失败/取消 panel jobs 可重新入队 |
| CMB-M4-005 | P2 | Done | 设计 batch pause/resume API | 已实现 pending jobs 暂停/恢复 MVP，并接入队列页和 API smoke |

### CMB-M5：Panel 资产分组产品化

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CMB-M5-001 | P0 | Done | 分组视图增加 panel 详情 Drawer | 已可查看 panel、job、prompt、assets |
| CMB-M5-002 | P0 | Done | 分组内资产支持收藏、归档、删除 | 已在 panel 详情 Drawer 内完成，不必跳转到资产库 |
| CMB-M5-003 | P1 | Done | 分组内支持确认某张图为该 panel 来源/精选图 | 已用资产 favorite 作为 panel 精选标识；后续漫画高清化可继续扩展为 panel source |
| CMB-M5-004 | P1 | Done | 支持按 batch/status/panel 过滤 | 已支持 batch 下拉、状态筛选、panel 编号/id/故事节拍搜索 |
| CMB-M5-005 | P1 | Done | 缩略图稳定尺寸与空状态优化 | 桌面/窄屏截图检查无横向溢出，panel 卡片和空状态尺寸稳定 |

### CMB-M6：模块化与类型整理

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CMB-M6-001 | P0 | Done | 新增 `apps/web/src/features/comic/types.ts` | 已新增 comic 局部类型 |
| CMB-M6-002 | P0 | Done | 新增 `apps/web/src/features/comic/mappers.ts` | 已集中 workspace summary、角色摘要和 batch payload 构造 |
| CMB-M6-003 | P1 | Done | 从 `utils.ts` 迁移 comic 专属工具 | 已迁入 `apps/web/src/features/comic/panelUtils.ts` |
| CMB-M6-004 | P1 | Done | `useComicActions` 只保留 action，payload builder 拆出 | batch payload builder 已拆到 comic mapper |

### CMB-M7：自动化验收

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CMB-M7-001 | P0 | Done | 固化漫画 UI smoke | Chrome smoke 已覆盖创建、预览、详情 Drawer 编辑、入队、panel prompt 字段写入，并清理本轮 comic jobs |
| CMB-M7-002 | P0 | Done | 扩展 API mock smoke：失败单格重试、batch cancel | 已覆盖失败 mock worker、单格 retry、batch cancel，不消耗真实模型 |
| CMB-M7-003 | P1 | Done | 增加截图验收 | `pnpm smoke:comic-screenshot` 已覆盖 1440px 和 390px，无横向溢出 |
| CMB-M7-004 | P2 | Done | 真实漫画小样脚本保护式占位 | 已新增 `REAL_COMIC_SAMPLE=true pnpm smoke:real-comic`，默认拒绝真实调用 |

## 5. 下一阶段大任务块执行顺序

第一轮和本轮漫画 Batch 产品化主链路已完成：页面重构、结构化角色锁定、Storyboard Drawer、入队前摘要确认、batch/panel 资产分组、失败聚合、筛选、pause/resume、连续查看、截图和 smoke 均已覆盖。下一阶段按大任务块推进：

1. 角色库正式复用：Done，已完成角色创建、详情 Drawer、版本记录、归档和漫画 Batch 选择角色。
2. 漫画模板库：四格、分镜短篇、角色设定页、表情包套图等模板。
3. 大图结果 viewer：在当前 Drawer 连续切换基础上增加更适合审图的大图模式。
4. Dashboard 概览：把漫画/图片任务、最近资产和最近 Prompt 摘要同步到首页。
5. 视频/短剧复用：将结构化角色和 storyboard 能力复用到 Video Prompt Compiler 和短剧 pipeline。

### 2026-07-07 日终交接

今日已完成“资产与队列收尾”，与漫画 Batch 相关的可复用基础设施已经补齐：

- 队列页新增 queue summary，可查看活跃任务、失败率、平均耗时、成本估算和最近失败原因。
- 资产软删除后的物理对象清理已有维护 API 和脚本，默认 dry-run。
- 旧 smoke pending job 清理已有维护 API 和脚本，避免后续测试遗留等待任务。
- API smoke 已覆盖 queue summary、资产清理 dry-run、旧 pending job 清理。
- UI smoke 和漫画截图 smoke 均通过，桌面和 390px 窄屏无横向溢出。

明天建议直接从“角色库正式复用”开始：

1. 设计角色库 schema/API：角色、角色版本、角色来源、项目引用关系。
2. 创建角色库页面 CRUD：创建 Modal、详情 Drawer、版本记录。
3. 漫画 Batch 创建时支持选择已有角色，并回填结构化角色锁定字段。
4. 继续保持真实生成默认保护，日常回归优先使用 mock/smoke。

当前服务状态见 `project_context.md` 的“2026-07-07 日终交接”。

### 2026-07-07 P0 角色库复用完成记录

- 已新增项目角色库数据表和角色版本表。
- 角色库页面已支持创建、详情 Drawer、编辑派生新版本、归档和版本记录。
- 漫画 Batch 创建 Modal 已支持选择已有角色，并回填结构化角色锁定字段。
- 后端 storyboard preview 和 batch 入队会校验角色版本属于当前项目，并在 batch metadata/request payload 中保留 `characterId/characterVersionId`。
- `pnpm typecheck`、`pnpm build`、`pnpm smoke:api`、`pnpm smoke:ui` 通过。

## 6. 第一轮完成标准

- 漫画页面不再是常驻大表单，主页面以当前 batch/storyboard/assets 展示为主。
- 用户可以在 Modal/Drawer 中创建漫画 Batch。
- 用户可以逐格编辑所有关键分镜字段。
- 用户可以从 panel 详情查看 job/prompt/asset。
- Batch 入队后能清楚看到每格状态、失败项和可重试入口。
- 分组视图内可以直接收藏/归档/删除资产。
- `pnpm typecheck`、`pnpm build`、`pnpm smoke` 通过。
- Chrome UI smoke 覆盖至少一次漫画 Batch 从预览到入队的主链路。
