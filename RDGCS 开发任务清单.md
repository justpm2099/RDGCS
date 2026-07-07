# RDGCS 开发任务清单

版本：MVP v0.1
日期：2026-07-06

## 1. 开发目标

第一阶段开发目标是跑通 RDGCS 的核心闭环：

```text
用户自然语言需求
-> AI 意图解析
-> 标签化二次确认
-> Prompt 编译
-> 图片模型生成
-> 资产存储
-> 基于历史结果循环修改
```

MVP 不追求一次完成完整视频生产系统，而是先验证“自然语言到 AI 生成模型的桥梁”是否成立。

## 2. 开发原则

- 先建立内部标准数据结构，再接模型。
- 先做图片生成闭环，再做视频 prompt pack。
- 角色库、提示词库、模型适配器必须从第一版就存在。
- 每次生成必须可追溯：原始需求、标签、prompt、模型、参数、资产、反馈。
- 外部开源项目优先以 adapter 方式接入，不直接污染核心业务结构。
- UI 先做三栏工作台，不做复杂无限画布。

## 3. 推荐技术分层

```text
apps/web
  用户工作台、标签确认、prompt 预览、资产历史

apps/api
  项目、标签、模板、模型、生成任务、资产 API

workers/agent
  AI 意图解析、标签生成、Prompt 编译、视频/短剧结构化处理

packages/core
  核心类型、JSON Schema、Prompt IR、业务规则

packages/model-adapters
  GPT Image / Grok / Seedance / Kling / Veo 等适配器

packages/prompt-library
  角色模板、提示词模板、编译模板
```

如果第一版要更快，可先用单体应用实现，但代码目录仍建议按上述边界划分。

## 4. 里程碑

### M0：项目骨架与基础设施

目标：让团队可以开始并行开发。

交付：

- Web 应用骨架
- API 服务骨架
- 数据库 schema
- 基础任务状态
- 模型 provider 配置占位
- 核心类型定义

验收：

- 可以创建项目。
- 可以保存一条原始自然语言需求。
- 可以查看项目详情。
- 数据库迁移可重复执行。

### M1：图片 Prompt MVP

目标：跑通图片生成闭环。

交付：

- 自然语言输入
- AI 意图解析
- 标签化确认
- 图片 Prompt Compiler
- 一个图片模型 provider
- 图片生成任务
- 结果资产存储
- 历史版本复用

验收：

- 用户输入一句图片需求后，系统能生成标签选项。
- 用户确认标签后，系统能生成 positive prompt、negative prompt 和参数。
- 系统能调用至少一个图片生成模型。
- 生成结果能保存，并能从历史记录再次修改。

### M2：视频 Prompt Pack

目标：将一句视频需求转成专业视频生成表达。

交付：

- 视频 Intent 解析
- 视频角色库
- 镜头表生成
- 每镜头 prompt
- 首帧/尾帧描述
- 微动作与表演描述
- 视频模型 adapter 占位

验收：

- 用户输入 15-60 秒视频需求后，系统能输出 3-8 个镜头。
- 每个镜头有景别、运镜、动作、微动作、时长、prompt。
- 可以导出 video prompt pack JSON。

### M3：短剧/小说生产包

目标：把故事或小说片段转成可视频生成的结构化生产包。

交付：

- 小说/故事导入
- 长文本分段
- 角色提取
- 场景提取
- 剧本结构
- 分镜结构
- Production Bible
- Continuity Critic

验收：

- 用户导入一段故事后，系统能生成角色表、场景表、分镜表。
- 每个角色有视觉设定。
- 每个场景有视觉设定。
- 每个镜头有可用于视频模型的 prompt。

## 5. P0 任务清单

| ID | 模块 | 任务 | 产出 | 验收标准 |
|---|---|---|---|---|
| P0-001 | 项目 | 初始化代码仓库结构 | Web/API/Worker/Core 基础目录 | 本地可启动基础应用 |
| P0-002 | 数据库 | 创建第一版数据表 | migration 或 schema 文件 | 可创建项目、需求、标签、prompt、资产 |
| P0-003 | Core | 定义核心类型 | TypeScript/Python 类型或 JSON Schema | `IntentAnalysis`、`TagSet`、`PromptArtifact` 可被 API 使用 |
| P0-004 | API | 项目 CRUD | `/projects` API | 可创建、查询、更新、删除项目 |
| P0-005 | API | Intent Session API | `/intent-sessions` API | 可保存用户原始需求和 AI 解析结果 |
| P0-006 | UI | 三栏工作台布局 | 输入区、标签区、预览区 | 用户可进入项目工作台 |
| P0-007 | 模板 | 角色库基础表与种子数据 | 初始角色模板 | 至少有 Intent Analyst、Image Prompt Expert |
| P0-008 | 模板 | 提示词库基础表与种子数据 | 初始提示词模板 | 至少有图片意图解析和图片 prompt 编译模板 |
| P0-009 | 模型 | Model Provider 配置 | Provider/Model 表 | 可配置图片模型 provider |
| P0-010 | 存储 | 资产存储抽象 | 本地文件或对象存储接口 | 生成图片可以保存为 asset |

## 6. P1 图片闭环任务

| ID | 模块 | 任务 | 产出 | 验收标准 |
|---|---|---|---|---|
| P1-001 | AI | Intent Interpreter | 自然语言转结构化意图 | 输入图片需求后返回 JSON |
| P1-002 | AI | Missing Fields Detector | 缺失字段识别 | 能识别主体、风格、构图、光线、比例等缺失 |
| P1-003 | 标签 | Tagging Engine | 标签候选生成 | 返回可交互标签和候选选项 |
| P1-004 | UI | 标签确认组件 | 标签卡片、候选选择、删除、补充 | 用户可确认或修改标签 |
| P1-005 | Prompt | Image Prompt Compiler | 图片 prompt 编译 | 输出 positive、negative、parameters |
| P1-006 | Prompt | Prompt 预览与编辑 | Prompt Preview UI | 用户可查看和手动修改 prompt |
| P1-007 | 模型 | 图片模型适配器 | `generateImage()` | 可真实调用一个图片模型 |
| P1-008 | 任务 | Generation Job | 任务创建、状态更新 | pending/running/completed/failed 状态正常 |
| P1-009 | 资产 | 图片结果入库 | Asset 记录 | 图片、prompt、模型参数可追溯 |
| P1-010 | 反馈 | 评分与修改入口 | Feedback API/UI | 用户可标记满意、不满意、继续修改 |
| P1-011 | 复用 | 从历史标签继续生成 | Reuse Flow | 用户可从旧 TagSet 派生新版本 |

## 7. P1 推荐 Prompt 模板

### 7.1 Intent Analyst

用途：识别用户需求类型、目标、已知字段和缺失字段。

输入：

- 用户原始需求
- 当前项目类型
- 历史偏好

输出：

- `content_type`
- `intent_summary`
- `known_fields`
- `missing_fields`
- `suggested_questions`
- `confidence`

### 7.2 Image Prompt Expert

用途：将确认后的标签编译成图片模型 prompt。

输入：

- `TagSet`
- 目标模型
- 模型能力

输出：

- `positive_prompt`
- `negative_prompt`
- `parameters`
- `explanation`

## 8. P2 视频 Prompt Pack 任务

| ID | 模块 | 任务 | 产出 | 验收标准 |
|---|---|---|---|---|
| P2-001 | AI | 视频需求解析 | Video Intent JSON | 识别主题、时长、类型、角色、缺失字段 |
| P2-002 | 角色 | Video Director | 导演 brief | 输出主题、风格、情绪弧线 |
| P2-003 | 角色 | Screenwriter | 剧情节拍 | 生成 3-8 个 beats |
| P2-004 | 角色 | Storyboard Artist | 镜头表 | 每个 beat 转成镜头 |
| P2-005 | 角色 | Cinematographer | 镜头语言 | 景别、镜头、运镜、光线 |
| P2-006 | 角色 | Performance Director | 微动作 | 表情、停顿、手势、眼神 |
| P2-007 | Prompt | Video Prompt Compiler | Video Prompt Pack | 输出镜头级 prompt JSON |
| P2-008 | UI | 镜头列表编辑 | Shot List UI | 用户可编辑镜头字段 |
| P2-009 | 导出 | JSON/Markdown 导出 | Export | 可复制到 Seedance/Kling/Veo 等模型 |
| P2-010 | Critic | Prompt Pack 检查 | Critic Report | 检查缺失、重复、连续性问题 |

## 9. P3 短剧/小说任务

| ID | 模块 | 任务 | 产出 | 验收标准 |
|---|---|---|---|---|
| P3-001 | 导入 | 文本上传/粘贴 | Story Import | 支持 TXT，后续 DOCX/PDF |
| P3-002 | 文本 | 长文本分段 | Chunks | 按章节/场景/语义分段 |
| P3-003 | AI | 剧情压缩 | Story Outline | 保留主线、冲突、转折 |
| P3-004 | AI | 角色提取 | Character List | 角色名称、关系、视觉设定 |
| P3-005 | AI | 场景提取 | Scene List | 场景地点、时间、氛围、视觉设定 |
| P3-006 | AI | 剧本转化 | Script Draft | 场次、对白、旁白 |
| P3-007 | AI | 分镜转化 | Shot List | 镜头级动作与 prompt |
| P3-008 | Critic | 连续性检查 | Continuity Report | 角色、服装、场景、道具不冲突 |
| P3-009 | 输出 | Production Bible | JSON/Markdown | 可导出完整生产包 |
| P3-010 | UI | 分镜看板 | Shot Kanban | 按状态查看镜头 |

## 10. 横向能力任务

### 10.1 模板与版本

| ID | 任务 | 验收标准 |
|---|---|---|
| C-001 | Prompt Template CRUD | 可创建、编辑、禁用模板 |
| C-002 | Prompt Template Version | 每次修改保留版本 |
| C-003 | Role Template CRUD | 可管理角色 system prompt |
| C-004 | 模板预览 | 输入样例可预览输出 |
| C-005 | 模板导入导出 | JSON 导出/导入 |

### 10.2 模型适配

| ID | 任务 | 验收标准 |
|---|---|---|
| C-101 | Provider Factory | 根据 provider/model 路由调用 |
| C-102 | API Key 管理 | API key 不落前端、不写日志 |
| C-103 | 图片同步/异步结果 | 支持直接返回或轮询 |
| C-104 | 视频异步占位 | 可创建 video job 并轮询状态 |
| C-105 | 错误标准化 | provider 错误统一入库 |

## 11. 当前完成状态（2026-07-06）

已完成：

- AI Center 路由：`assistant`、`intent`、`review`、`image`、`image_draft`。
- OpenAI Responses 助理接口真实可用。
- Intent Analysis 已从 Python mock 切换到 AI Center 结构化 JSON，Python worker 保留为 `AI_INTENT_ANALYZER=worker` fallback。
- 图片 Prompt Compiler 已落库到 `prompt_artifacts`。
- 图片生成任务已接 `generation_jobs`，provider 成功后会先上传对象存储，再写 `assets`。
- 本地 MinIO / Cloudflare R2 走同一套 S3-compatible storage adapter。
- 草图/意向图路由：`gpt-image-1-mini`、`1024x1024`、`quality=low`。
- 草图确认、基于草图 refine 高清 prompt、正式图生成入口已完成 API/UI。
- 角色库、提示词库、标签模板库 seed 与查询 API 已完成。
- Video Prompt Compiler MVP 已完成，可输出 `video_prompt_pack`。
- 短剧 Production Bible MVP 已完成，可输出角色、场景、集纲和首集视频生产包。

当前外部阻塞：

- 当前 provider group 尚未开通图片生成权限，图片生成请求返回 `Image generation is not enabled for this group`。代码路径、失败任务入库、对象存储 adapter 已验证。

## 12. 下一步执行顺序

1. 图片 provider 权限开通后，复测 `image_draft` 与 `image` 真实生成，并验证 `assets.uri` 为对象存储 URI。
2. 增加资产历史面板：按项目展示草图、高清图、确认状态、来源 prompt、生成参数。
3. 增加 Prompt 手动编辑与版本派生：让用户在 refine 前后可以直接改 positive/negative prompt。
4. 给 Intent Analysis 增加超时、缓存、低延迟模型路由；当前真实调用约 54 秒，需要优化。
5. 扩展模板库 CRUD：角色模板、提示词模板、标签模板可在 UI 中编辑和启停。
6. 扩展 Video Prompt Compiler：从 1 个镜头升级到 3-8 个镜头，并加入镜头列表编辑 UI。
7. 扩展短剧 pipeline：长文本分段、角色视觉锁定、场景库、连续性检查。
8. 接入视频生成 provider：Seedance/Kling/Veo adapter、异步 job、轮询与视频资产入库。
9. 增加导出能力：JSON、Markdown、模型专用 prompt 包。
10. 增加反馈闭环：满意/不满意、问题标签、再次生成策略。

### 10.3 任务与日志

| ID | 任务 | 验收标准 |
|---|---|---|
| C-201 | Workflow Run | 每次 AI/生成流程都有 run |
| C-202 | Workflow Step | 每个步骤有状态和耗时 |
| C-203 | 日志脱敏 | 不记录 API key 和隐私字段 |
| C-204 | 失败重试 | 可手动重试失败任务 |
| C-205 | 审计追踪 | 可追溯谁在何时改了标签/prompt |

### 10.4 资产与复用

| ID | 任务 | 验收标准 |
|---|---|---|
| C-301 | Asset Library | 项目内资产列表 |
| C-302 | 标签模板保存 | TagSet 可保存为 preset |
| C-303 | 角色资产复用 | 角色可跨项目复用 |
| C-304 | 场景资产复用 | 场景可跨项目复用 |
| C-305 | 历史版本派生 | 可从旧版本复制生成新版本 |

## 11. 开源项目接入任务

### 11.1 story-shot-agent 评估

| ID | 任务 | 产出 |
|---|---|---|
| O-001 | license 和依赖核验 | 许可与依赖报告 |
| O-002 | 运行官方示例 | 本地运行记录 |
| O-003 | 评估 script parser | 输入小说/剧本，输出结构 |
| O-004 | 评估 shot segmenter | 输出镜头结构 |
| O-005 | 评估 prompt converter | 输出视频 prompt |
| O-006 | 设计 adapter | `ScriptToStoryboardAdapter` |

### 11.2 AIComicBuilder 评估

| ID | 任务 | 产出 |
|---|---|---|
| O-101 | 阅读 provider factory | 多模型接口借鉴方案 |
| O-102 | 阅读 prompt registry | 模板管理借鉴方案 |
| O-103 | 阅读 task queue | MVP 任务队列方案 |
| O-104 | 阅读 shot kanban | 分镜 UI 借鉴方案 |
| O-105 | 提取可迁移模式 | 设计说明 |

### 11.3 ViMax 评估

| ID | 任务 | 产出 |
|---|---|---|
| O-201 | 阅读 agents | 角色库设计参考 |
| O-202 | 阅读 pipelines | 视频/短剧流程参考 |
| O-203 | 阅读 prompts | prompt 模板参考 |
| O-204 | 设计角色映射 | RDGCS Role Library 初版 |

### 11.4 Auteur / SeeReel 评估

| ID | 任务 | 产出 |
|---|---|---|
| O-301 | Auteur 状态机阅读 | Pipeline Run 设计参考 |
| O-302 | Auteur preset 阅读 | 标签模板/版本方案 |
| O-303 | SeeReel workflow model 阅读 | 长期画布方案 |
| O-304 | SeeReel VLM review 阅读 | 后续质量检查方案 |

## 12. 第一版 API 建议

### 项目

- `POST /api/projects`
- `GET /api/projects`
- `GET /api/projects/:id`
- `PATCH /api/projects/:id`
- `DELETE /api/projects/:id`

### 意图解析

- `POST /api/projects/:id/intent-sessions`
- `POST /api/intent/analyze`
- `GET /api/intent-sessions/:id`

### 标签

- `POST /api/projects/:id/tag-sets`
- `GET /api/projects/:id/tag-sets`
- `PATCH /api/tag-sets/:id`
- `POST /api/tag-sets/:id/confirm`
- `POST /api/tag-sets/:id/derive`

### Prompt

- `POST /api/prompts/compile`
- `GET /api/projects/:id/prompts`
- `PATCH /api/prompts/:id`

### 生成

- `POST /api/generation-jobs`
- `GET /api/generation-jobs/:id`
- `POST /api/generation-jobs/:id/retry`

### 资产

- `GET /api/projects/:id/assets`
- `GET /api/assets/:id`
- `PATCH /api/assets/:id`

### 模板

- `GET /api/role-templates`
- `POST /api/role-templates`
- `GET /api/prompt-templates`
- `POST /api/prompt-templates`
- `POST /api/prompt-templates/:id/versions`

## 13. 验收 Demo 脚本

### Demo 1：图片

输入：

```text
生成一个赛博朋克雨夜少女，适合手机壁纸。
```

系统应完成：

1. 判断为图片需求。
2. 输出主体、场景、风格、构图、光线、比例等标签。
3. 用户选择 `9:16`、`cinematic`、`neon rim light`。
4. 生成图片 prompt。
5. 调用图片模型。
6. 保存结果。
7. 用户点击“基于此版本修改”，增加“红色雨伞”标签，再次生成。

### Demo 2：视频

输入：

```text
做一个 30 秒短片，一个男人在旧手机里发现了明天的记忆。
```

系统应完成：

1. 判断为视频需求。
2. 输出导演 brief。
3. 生成 5 个镜头。
4. 每镜头包含时长、景别、运镜、动作、微动作、prompt。
5. 导出 video prompt pack。

### Demo 3：短剧

输入：

```text
导入一段 1000-3000 字故事。
```

系统应完成：

1. 提取角色。
2. 提取场景。
3. 生成剧本结构。
4. 生成分镜表。
5. 导出 production bible。

## 14. 近期推荐执行顺序

1. 建立数据表和核心类型。
2. 做三栏工作台静态 UI。
3. 做项目和 intent session 保存。
4. 做 Intent Analyst 的结构化输出。
5. 做标签确认 UI。
6. 做 Image Prompt Compiler。
7. 接一个图片模型。
8. 做资产存储和历史版本。
9. 做视频 prompt pack。
10. 接入/评估 story-shot-agent。

## 15. 风险清单

| 风险 | 影响 | 应对 |
|---|---|---|
| AI 输出 JSON 不稳定 | 标签和 prompt 编译失败 | 使用 JSON Schema、重试、修复器 |
| 用户嫌标签太多 | 转化率下降 | 快速模式只展示关键标签 |
| 模型接口差异大 | adapter 复杂 | 统一 Prompt IR，模型能力配置化 |
| 开源代码许可不清 | 法务风险 | 复制代码前做 license 核验 |
| 视频生成成本高 | 测试慢、费用高 | MVP 先输出 prompt pack |
| 长文本处理不稳定 | 短剧效果差 | 分段、摘要、连续性记忆 |

## 16. Definition of Done

一个功能完成必须满足：

- 有数据结构定义。
- 有 API 或服务入口。
- 有 UI 或可调用示例。
- 有失败处理。
- 有最小测试或手动验收脚本。
- 有生成记录可追溯。
- 不泄露 API key。
- 不破坏已有项目数据。
