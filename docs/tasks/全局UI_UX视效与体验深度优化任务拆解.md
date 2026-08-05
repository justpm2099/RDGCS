# RDGCS 全局 UI/UX 视效与现代工作台体验深度优化任务拆解

Document ID: RDGCS-TASK-009
Document type: Task Breakdown
Artifact kind: SPEC
Last updated: 2026-08-05
Lifecycle status: Active
Implementation state: In Progress
Authority role: Operational guidance
Owner: PM
AI assisted: yes

更新日期：2026-08-05

## 1. 优化背景与目标

根据当前工作台界面走查与用户反馈，RDGCS 界面在色彩层次、错误提示优雅度、导航 Icon 视觉指引以及空状态启发性上仍有提升空间。遵循 ASOP 规范，本任务拆解旨在将 RDGCS 打造为一个**具备现代玻璃质感、色彩丰富且视觉震撼的 AI 创意工作台**。

---

## 2. 任务列表

### [Task 1] 导航与布局视效升级 (Sidebar Nav & Chrome Upgrade)
- [ ] 为左侧导航栏分类与每个菜单项补充精美 Emoji/SVG Icon，提升快速扫读效率。
- [ ] 优化侧边栏激活项 (Active Item) 样式，增加现代渐变背景与微弱亮色指示边框。
- [ ] 优化顶部工具栏 (TopToolbar) 的微调布局与阴影层次。

### [Task 2] 离线/错误提示优雅降级 (Graceful Error & Toast Notifications)
- [ ] 将硬编码的“API 断开”强硬警告改造为顶部非入侵式的 Toast/Banner 提示。
- [ ] 当 API 离线时，支持一键重连，并在视图空状态中优雅提示“一键启动后端服务”。

### [Task 3] 启发式空状态 (启发式 Empty States)
- [ ] 重构“草稿箱为空”、“资产库为空”等 Empty State 界面。
- [ ] 增加灵感提示引导、模版快捷生成卡片与美化图形。

### [Task 4] 暗色模式与质感主题 (Modern Dark/Glassmorphism Theme)
- [ ] 引入 `theme-dark` 高质感配色方案（深灰/近黑卡片配合翡翠绿/霓虹紫微弱发光）。
- [ ] 为 Drawer、Modal 增加毛玻璃（Backdrop blur）与富渐变微动画。

---

## 3. 验收标准

1. 左侧侧边栏具备清晰 Icon 图标与高亮激活态。
2. 断连错误提示不再占用大面积页面，呈现为优雅 Toast 通知。
3. 空状态展示启发性推荐卡片，页面风格提升。
4. `pnpm typecheck` 及 ASOP 规范走查 100% 通过。
