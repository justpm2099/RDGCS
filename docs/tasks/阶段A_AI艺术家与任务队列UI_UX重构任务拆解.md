# [Task Spec] RDGCS 阶段 A 重点模块 (AI 艺术家 & 任务队列) UI/UX 视效重构任务拆解

Document ID: RDGCS-TASK-SPEC-012
Document type: Task Breakdown Spec
Artifact kind: SPEC
Last updated: 2026-08-05
Lifecycle status: Active
Implementation state: In progress
Authority role: Task management specification
Owner: PM
AI assisted: yes

遵循 ASOP (AI Software Organization Protocol) 规范，保存阶段 A 核心模块的 UI/UX 重构任务规范。

---

## 1. 任务拆解与设计规范

### 🎨 模块 1：AI 艺术家 (`ArtistWorkbenchView.tsx`)
- **双栏解耦**：解耦左右布局，`.artist-chat-pane` 与 `.artist-preview-pane` 独立滚动。
- **固底输入框**：Chatbox 输入框与操作按钮固定在左侧面板最底端。
- **IR 标签芯片化**：Tag 标签以 Flex 芯片形式包裹展现，提升灵感度。

### ⚡ 模块 2：任务列表 (`GenerationQueueView.tsx`)
- **Tab 状态收纳**：增加 `全部` / `运行中` / `已完成` / `失败` 切换 Filter。
- **高密度 Data Table**：采用结构化表格收纳 Job ID、耗时、模型、创建时间与重试/查看详情入口。

---

## 2. 验收计划
- `npx pnpm typecheck` 通过 0 报错。
- 前端 `http://127.0.0.1:21173` 页面交互与视效正常。
