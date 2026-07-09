# RDGCS 前端路由模块化与 API 稳定性任务拆解

日期：2026-07-09

依据：`project_context.md`、`README.md`、`docs/tasks/待开发任务列表.md`、当前 `apps/web` 与 `apps/api` 实现。

目标：把当前工作台从“本地 activeView 单页切换”升级为“URL 路由驱动的模块化页面”，同时解决本地网络访问中出现的页面不可访问、刷新无内容、API 不稳定或状态丢失问题。后续开发以本文档作为执行清单。

## 1. 背景判断

当前 RDGCS 已经完成第一轮前端拆分：

- `App.tsx` 已经较薄，只负责 AppShell、Sidebar、Toolbar、Modal、Notification 和当前 view 分发。
- `views/` 已承载 Dashboard、Projects、Image、Comic、Video、Short Drama、Assets、Prompts、Queue、Library、AI Center 等页面。
- `features/` 已承载图片、漫画、资产、Prompt、队列、反馈等较重业务组件。
- `useWorkbenchController` 集中管理工作台状态、API action、队列轮询和页面 props。

但当前仍存在三个核心问题：

| 问题 | 当前表现 | 影响 |
|---|---|---|
| 页面不是 URL 路由 | 依赖 `activeView` 本地状态和 `WorkbenchRouter` switch | 刷新后不能稳定回到当前功能页；无法深链到具体项目页面 |
| 页面 props 过宽 | `WorkbenchViewProps` 把所有页面状态、setter、action 一次性传入 | 单页调整容易触碰全局类型和 controller，维护边界不清 |
| 本地网络稳定性不足 | 局域网访问时可能页面不可访问、刷新无内容、API 请求失败 | 影响真实设备验收、多人局域网测试和长任务查看 |

结论：下一步不应只“加一个路由库”，而应按“路由化 -> 页面 props 收敛 -> 数据加载稳定化 -> API 健康与错误恢复”的顺序推进。

## 2. 产品与工程目标

### 2.1 前端页面目标

1. 每个主功能页面都有稳定 URL。
2. 刷新页面后能恢复当前项目上下文和目标页面。
3. 浏览器前进/后退可以切换功能页。
4. 单个页面改动只影响该页面 route、hook、props 和 feature，不需要改动全局大 props。
5. 支持后续按页面懒加载，降低首屏包体和页面互相影响。

### 2.2 API 稳定性目标

1. Web 与 API 在本机和局域网访问时地址解析稳定。
2. 页面刷新时，如果已有 `projectId`，能够重新拉取项目快照，而不是依赖内存状态。
3. API 不可用、超时、返回非 JSON、网络断开时，前端显示明确错误和重试入口。
4. 长任务页面轮询失败时不造成空白页，保留上一次有效数据。
5. 提供本地网络验收清单，覆盖 `127.0.0.1`、局域网 IP、刷新、深链、API 健康检查。

## 3. 路由设计

### 3.1 第一阶段路由表

建议先使用 browser history 路由。Vite dev server 本身支持 SPA fallback；生产部署时再补 nginx/Cloudflare Pages fallback 规则。

| URL | 页面 | 项目依赖 | 说明 |
|---|---|---|---|
| `/` | Redirect | 否 | 跳转 `/dashboard` |
| `/dashboard` | Dashboard | 否 | 无项目时展示最近项目和新建入口 |
| `/projects` | Projects | 否 | 项目库 |
| `/projects/:projectId` | Project Dashboard | 是 | 打开项目后默认概览 |
| `/projects/:projectId/image` | Image Workspace | 是 | 图片生成 |
| `/projects/:projectId/comic` | Comic Batch | 是 | 漫画套图 |
| `/projects/:projectId/video` | Video Prompt | 是 | 视频镜头 |
| `/projects/:projectId/short-drama` | Short Drama | 是 | 短剧拆解 |
| `/projects/:projectId/drafts` | Draft Box | 是 | 草稿箱 |
| `/projects/:projectId/assets` | Asset Library | 是 | 当前项目资产库 |
| `/projects/:projectId/prompts` | Prompt Versions | 是 | Prompt 版本 |
| `/projects/:projectId/queue` | Generation Queue | 是 | 当前项目任务 |
| `/projects/:projectId/characters` | Character Library | 是 | 当前项目角色 |
| `/library/content` | Content Library | 否 | 全局素材库 |
| `/library/templates` | Template Library | 否 | 全局模板库 |
| `/queue` | Global Queue | 否 | 全局生产任务台，可后续增强 |
| `/ai-center` | AI Center | 否 | AI Center 配置与健康 |

### 3.2 页面导航规则

- 有当前项目时，侧边栏项目相关导航指向 `/projects/:projectId/...`。
- 无当前项目时，项目相关导航可以指向 `/projects` 或打开新建项目 Modal。
- 创建项目成功后，根据项目类型跳转：
  - image -> `/projects/:projectId/image`
  - video -> `/projects/:projectId/video`
  - short_drama -> `/projects/:projectId/short-drama`
- 打开历史项目后跳转 `/projects/:projectId`。
- 从资产、Prompt、队列详情跳转时优先携带项目路径，避免进入无项目状态。

## 4. 状态与数据加载设计

### 4.1 全局状态保留范围

全局 Workbench Provider 只保留跨页面共享状态：

- 当前项目 `project`
- 当前项目快照：intent session、tag set、prompt history、assets、jobs、batches、queue summary
- AI Center 配置
- 通知中心
- 创建项目 Modal 状态
- 队列轮询状态

### 4.2 页面状态下沉范围

以下状态应逐步从 `useWorkbenchController` 下沉到对应 route hook：

| 状态 | 目标位置 |
|---|---|
| 图片 Prompt 编辑表单 | `routes/image/useImageWorkspaceRoute.ts` 或 `features/image` |
| 草图 refine instruction | 图片 route |
| 漫画角色临时表单 | `routes/comic/useComicBatchRoute.ts` |
| 漫画 storyline/panel count/storyboard 草稿 | 漫画 route |
| 视频 pack 编辑 Drawer 状态 | 视频 route |
| 短剧 compile 表单 | 短剧 route |
| 模板库编辑表单 | 模板库 route |
| 素材库编辑表单 | 素材库 route |
| 角色库编辑表单 | 角色库 route |

### 4.3 项目快照加载

新增或改造 `useProjectSnapshot(projectId)`：

- 首次进入 `/projects/:projectId/...` 时拉取项目快照。
- 如果内存中已有相同项目，可以先显示缓存，再后台刷新。
- 请求失败时保留旧数据并展示错误条。
- `404` 时显示项目不存在页面。
- API 超时或网络错误时显示重试按钮。

项目快照至少包含：

- project
- latest intent session
- confirmed 或 latest tag set
- prompt history
- assets
- generation jobs
- generation batches
- queue summary

## 5. API 稳定性设计

### 5.1 本地网络访问风险点

| 风险点 | 可能原因 | 处理方向 |
|---|---|---|
| 页面不可访问 | Web dev server 只监听 `127.0.0.1`，局域网设备无法访问 | 明确 `WEB_HOST=0.0.0.0` 或 `pnpm dev:lan` |
| 页面能打开但 API 失败 | Vite proxy 目标为 `localhost`，浏览器直连或部署后 API base 不明确 | 引入统一 API base 解析和环境变量 |
| 刷新后无内容 | 当前页面状态只在内存，URL 没有 projectId/view 信息 | 路由携带 projectId 并刷新时重拉快照 |
| API 偶发返回空白或非 JSON | 网络中断、服务未启动、反向代理错误页 | `requestJson` 兼容非 JSON 错误和超时 |
| 长任务轮询打爆或失败清空 | polling 未区分临时失败和真实空结果 | 轮询失败保留旧数据、退避重试 |

### 5.2 HTTP Client 加固

改造 `apps/web/src/api/http.ts`：

- 支持 `VITE_API_BASE_URL`。
- 支持请求超时，默认 30 秒，长操作可覆盖。
- 支持非 JSON 响应错误读取。
- 支持 `AbortController`。
- 给错误增加结构化字段：`status`、`url`、`method`、`kind`。
- 对网络错误、超时、服务端错误输出不同用户文案。

### 5.3 API 健康检查

新增前端启动健康检查：

- `GET /health`
- `GET /health/db`
- `GET /api/ai-center/config`

AI Center 页面和顶部状态区显示：

- API connected / disconnected
- DB connected / disconnected
- AI config loaded / failed
- 最近一次检查时间
- 手动重试按钮

### 5.4 轮询稳定性

队列轮询策略：

- 正常活跃任务：5 秒轮询。
- 连续失败 1-2 次：保留旧数据，状态提示“正在重连”。
- 连续失败 3 次以上：退避到 15-30 秒，并显示重试按钮。
- 页面隐藏时暂停或降频。
- 页面恢复可见时立即刷新一次。

## 6. 任务拆分

### ROUTE-M0：基线与文档

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| ROUTE-M0-001 | P0 | Done | 创建路由模块化与 API 稳定性任务文档 | 本文档存在，并被总任务表引用 |
| ROUTE-M0-002 | P0 | Done | 盘点当前页面、props、API 调用和本地网络风险点 | 已按当前 `App`、`WorkbenchRouter`、`useWorkbenchController`、`api/http` 和 polling 现状执行 |
| ROUTE-M0-003 | P0 | Done | 明确路由命名、跳转规则和刷新恢复策略 | 已落地 URL route mapper、导航规则和 project snapshot 恢复 |

### ROUTE-M1：引入 URL 路由

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| ROUTE-M1-001 | P0 | Done | 引入 `react-router-dom` | `apps/web/package.json` 增加依赖，typecheck 通过 |
| ROUTE-M1-002 | P0 | Done | 新增 `app/routes.tsx` 或同等路由配置 | `/dashboard`、`/projects`、`/ai-center` 可访问 |
| ROUTE-M1-003 | P0 | Done | 用 route 替换 `activeView` 作为页面来源 | 侧边栏点击改变 URL，刷新保持页面 |
| ROUTE-M1-004 | P0 | Done | 创建 route 与 nav item 映射 | Toolbar 标题、侧边栏 active 状态由当前 URL 推导 |
| ROUTE-M1-005 | P0 | Done | 保留旧 `setActiveView` 兼容层 | 旧页面内部跳转统一映射到 `navigate`，并使用 route project id fallback |

### ROUTE-M2：项目深链与刷新恢复

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| ROUTE-M2-001 | P0 | Done | 新增 `useProjectSnapshot(projectId)` | URL 带 projectId 时会读取项目、资产、Prompt、任务和队列摘要 |
| ROUTE-M2-002 | P0 | Done | 创建项目成功后跳转项目类型页面 | image/video/short_drama 分别进入对应 URL |
| ROUTE-M2-003 | P0 | Done | 打开历史项目后跳转项目 Dashboard | `/projects/:projectId` 路径可恢复项目快照 |
| ROUTE-M2-004 | P0 | Done | 项目不存在和 API 失败状态页 | 失败会保留状态、推送通知并显示可读错误 |
| ROUTE-M2-005 | P0 | Done | smoke 覆盖刷新恢复 | UI smoke 覆盖 seed 刷新、路由跳转和多页面深链流程 |

### ROUTE-M3：页面 props 收敛

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| ROUTE-M3-001 | P1 | Partial | 拆分 `WorkbenchViewProps` 为页面级 props | 已先收敛 Prompt 版本页，不再嵌入完整图片编辑器；完整页面级 props 待继续 |
| ROUTE-M3-002 | P1 | Todo | 新增页面 props mapper 或 selector | controller 输出页面专属 props，页面只接收所需字段 |
| ROUTE-M3-003 | P1 | Partial | 图片页面状态下沉 | 已增加跨路由打开 Prompt Drawer 的一次性意图；完整状态下沉待继续 |
| ROUTE-M3-004 | P1 | Partial | 漫画页面状态下沉 | 已增加跨路由打开漫画 Batch Modal 的一次性意图；完整状态下沉待继续 |
| ROUTE-M3-005 | P1 | Partial | 大文件页面拆分 | Prompt 版本页先去除图片编辑器耦合；Content/Character/Template/Dashboard 待继续 |

### API-M1：HTTP Client 与错误恢复

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| API-M1-001 | P0 | Done | 改造 `api/http.ts` 支持 base URL | `VITE_API_BASE_URL` 可控制 API 地址，默认保持 Vite proxy |
| API-M1-002 | P0 | Done | 增加请求超时与 AbortController | API 卡住时页面不无限等待，长操作可覆盖 timeout |
| API-M1-003 | P0 | Done | 兼容非 JSON 错误响应 | API 服务关闭或代理错误时显示可读错误 |
| API-M1-004 | P0 | Done | 结构化前端 API 错误 | 已增加 `ApiRequestError`，区分 timeout/network/http/parse |
| API-M1-005 | P0 | Done | 关键页面增加重试入口 | 顶部 API health 可手动重试，AI Center 进入页会重试配置读取 |

### API-M2：健康检查与本地网络模式

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| API-M2-001 | P0 | Done | 前端启动健康检查 | 顶部显示 API 正常/降级/断开，并可重试 |
| API-M2-002 | P0 | Done | 明确 LAN 开发配置 | `.env.example` 已增加浏览器侧 `VITE_API_BASE_URL` 说明 |
| API-M2-003 | P0 | Done | 校验 CORS origin 与 LAN 访问 | API 继续支持 `LAN_ACCESS=true` 时 CORS wildcard |
| API-M2-004 | P1 | Done | API 增加 request id | API middleware 返回 `x-request-id` |
| API-M2-005 | P1 | Done | API readiness endpoint | 新增 `/ready`，区分 api/db/aiCenter readiness |

### API-M3：轮询与长任务稳定性

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| API-M3-001 | P1 | Done | 队列轮询失败保留旧数据 | 临时 API 失败不会清空任务列表 |
| API-M3-002 | P1 | Done | 轮询退避与恢复 | 连续失败降频，恢复后自动刷新 |
| API-M3-003 | P1 | Done | 页面隐藏时暂停或降频 | 浏览器后台降频，页面恢复可见时立即刷新 |
| API-M3-004 | P1 | Todo | 任务详情请求失败局部错误 | Drawer 错误不影响整个页面 |
| API-M3-005 | P1 | Partial | 长任务 smoke | UI/API smoke 已覆盖常规长任务和轮询路径；模拟 API 短暂失败待补专门脚本 |

## 7. 推荐执行顺序

第一轮必须先做 P0：

1. ROUTE-M0：确认文档和基线。
2. API-M1：先加固 HTTP Client，避免路由化后刷新深链时错误体验更明显。
3. ROUTE-M1：引入 URL 路由，但保留兼容层，降低改动范围。
4. ROUTE-M2：项目深链和刷新恢复。
5. API-M2：健康检查与 LAN 配置验收。

第二轮做 P1：

1. ROUTE-M3：页面 props 收敛和大文件拆分。
2. API-M3：轮询和长任务稳定性。
3. API request id/readiness endpoint 等观测增强。

## 8. 验收清单

### 8.1 本机路由验收

- [ ] 打开 `/dashboard`，显示工作台。
- [ ] 打开 `/projects`，显示项目库。
- [ ] 打开 `/ai-center`，显示 AI Center。
- [ ] 从侧边栏切换页面，URL 同步变化。
- [ ] 浏览器后退/前进能切换页面。
- [ ] 刷新当前页面后内容不丢失。

### 8.2 项目深链验收

- [ ] 打开 `/projects/:projectId`，显示项目概览。
- [ ] 打开 `/projects/:projectId/image`，能显示标签、Prompt、资产、任务。
- [ ] 打开 `/projects/:projectId/assets`，能显示当前项目资产。
- [ ] 打开 `/projects/:projectId/queue`，能显示当前项目任务。
- [ ] 不存在的 projectId 显示明确错误。

### 8.3 局域网验收

- [ ] `pnpm dev:lan` 后可从局域网设备访问 Web。
- [ ] 局域网设备刷新深链页面仍有内容。
- [ ] 局域网设备访问时 API 请求成功。
- [ ] API 服务关闭时页面显示断连状态和重试入口。
- [ ] API 恢复后页面可重新加载数据。

### 8.4 长任务验收

- [ ] 图片/漫画/视频任务入队后，切换页面再返回仍能看到任务。
- [ ] 刷新任务页面后仍能看到任务状态。
- [ ] 轮询临时失败不会清空任务。
- [ ] 任务完成后通知和资产列表刷新正常。

## 9. 暂不做事项

- 暂不重构后端 API 路由文件结构，除非稳定性任务需要。
- 暂不引入 React Query/SWR，第一阶段先用现有 fetch helper 和自定义 hooks 收敛风险。
- 暂不做用户权限和多租户路由。
- 暂不做服务端渲染。
- 暂不改动真实模型调用链路，避免与路由/API 稳定性目标混线。
