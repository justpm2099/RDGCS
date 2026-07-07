# RDGCS UI 迁移基线

日期：2026-07-06

用途：记录三栏验证型工作台中的现有功能，作为迁移到项目型创作管理工作台的基线。

## 1. 当前代码入口

- 主文件：`apps/web/src/App.tsx`
- 样式文件：`apps/web/src/styles.css`
- 当前状态：单文件承载主要状态、API 调用、业务函数和页面 JSX。

## 2. 当前核心状态

| 状态 | 用途 | 目标归属 |
|---|---|---|
| `rawInput` | 自然语言需求 | Project/Intent Modal |
| `project` | 当前项目 | AppShell/TopToolbar/Dashboard |
| `intentSession` | 当前意图会话 | Dashboard/Image view |
| `analysis` | AI 意图解析结果 | Image view/Tag drawer |
| `tagDraft` | 标签草稿 | Tag drawer |
| `tagSet` | 已保存标签版本 | Image view |
| `promptArtifact` | 当前 Prompt | Image view/Prompt view |
| `promptHistory` | Prompt 版本历史 | Prompt view |
| `aiConfig` | AI Center route/provider 状态 | Sidebar/AI Center view |
| `assistantReply` | AI 优化建议 | Intent Modal/Dashboard |
| `generatedAssets` | 当前生成资产 | Image view/Asset view |
| `projectAssets` | 项目资产历史 | Asset view |
| `generationJobs` | 生成任务 | Queue view |
| `generationBatches` | 批量任务 | Queue/Comic view |
| `confirmedAssetId` | 已确认草图 | Image view |
| `promptComparison` | Prompt 对比结果 | Prompt view |
| `comicStoryboard` | 漫画分镜 | Comic view/Storyboard editor |

## 3. 当前业务函数迁移

| 函数 | 当前用途 | 目标归属 |
|---|---|---|
| `startWorkflow` | AI 解析并创建项目 | Project/Intent Modal |
| `askAssistant` | AI 优化建议 | Intent Modal |
| `saveTagSet` | 保存标签 | Tag drawer |
| `confirmTagSet` | 确认标签 | Tag drawer |
| `compileImagePrompt` | 编译图片 Prompt | Image view |
| `generateImage` | 入队草图/高清图 | Image view |
| `confirmDraftAsset` | 确认草图资产 | Image/Asset view |
| `refinePromptFromDraft` | 基于草图优化高清 Prompt | Image view |
| `saveEditedPromptVersion` | 保存 Prompt 新版本 | Prompt/Image view |
| `refreshProjectHistory` | 刷新资产/Prompt/任务历史 | TopToolbar/各 view |
| `cancelQueuedJob` | 取消单任务 | Queue view |
| `retryQueuedJob` | 重试单任务 | Queue/Comic view |
| `previewComicStoryboard` | 生成分镜预览 | Comic view |
| `createComicBatch` | 漫画 batch 入队 | Comic view |
| `addComicPanel` | 新增分镜 | Storyboard editor |
| `duplicateComicPanel` | 复制分镜 | Storyboard editor |
| `deleteComicPanel` | 删除分镜 | Storyboard editor |
| `moveComicPanel` | 重排分镜 | Storyboard editor |
| `comparePromptVersion` | 对比 Prompt | Prompt view |
| `rollbackPromptVersion` | 回滚 Prompt | Prompt view |
| `toggleAssetFavorite` | 收藏资产 | Asset view |
| `archiveAsset` | 归档资产 | Asset view |
| `restoreAsset` | 恢复资产 | Asset view |
| `deleteAsset` | 软删除资产 | Asset view |

## 4. 当前 JSX 区块迁移

| 当前区块 | 旧位置 | 新位置 |
|---|---|---|
| 自然语言需求输入 | 左栏 | Project/Intent Modal |
| 示例需求 | 左栏 | Project/Intent Modal |
| AI Center 状态 | 左栏底部 | Sidebar + AI Center view |
| 标签化确认 | 中栏 | Image view / Tag drawer |
| Prompt 编辑 | 右栏 | Image view / Prompt view |
| 图片生成按钮 | 右栏 | Image view 操作区 |
| 漫画 batch 表单 | 右栏 | Comic view |
| Storyboard 编辑 | 右栏 | Comic view / Storyboard editor |
| 批量进度 | 右栏 | Queue view / Comic view |
| batch/panel 资产分组 | 右栏 | Comic view |
| 生成任务队列 | 右栏 | Queue view |
| 资产网格 | 右栏 | Asset view |
| Prompt 版本历史 | 右栏 | Prompt view |
| 调试数据 | 右栏 | Dashboard 开发折叠区，后续迁移到设置 |

## 5. 验收边界

日常 UI 回归默认使用 mock worker，避免消耗真实图片生成额度。

真实生图验收单独执行，且需要用户明确确认。
