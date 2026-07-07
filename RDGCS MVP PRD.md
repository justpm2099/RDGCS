# RDGCS MVP PRD

版本：MVP v0.1
日期：2026-07-06

## 1. 产品定位

RDGCS 是一个 AI 创作意图编译系统。它通过 AI 交互理解用户自然语言，将模糊需求转化为可确认、可编辑、可复用的结构化标签，再基于角色库、提示词库和模型适配器，生成适用于图片、视频、短剧等 AI 生成模型的专业 prompt 与生产资产。

一句话定位：

> RDGCS 是普通用户自然语言与 AI 生成模型之间的专业桥梁。

核心闭环：

```text
用户需求 -> AI 理解与优化 -> 标签化二次确认 -> Prompt/生产包编译
        -> 多模型生成 -> 资产存储 -> 复用与循环修改
```

## 2. 背景与问题

AI 图片、视频、短剧生成模型会持续增强，但普通用户仍然面临三个长期问题：

- 不知道如何表达专业创作需求。
- 不知道当前需求缺少哪些关键信息。
- 不懂不同生成模型所需要的 prompt 格式、参数、镜头语言和连续性约束。

例如用户输入“生成一个赛博朋克雨夜少女”，对于生图模型而言仍然缺少主体细节、构图、镜头、光线、风格、比例、负面约束等信息。

视频生成更复杂，用户通常不了解镜头、景别、运镜、时长、动作节奏、微表情、首尾帧、角色一致性、场景连续性等专业表达。

短剧创作还需要把小说或故事转化为剧本、角色、场景、分镜、微动作、视频 prompt 等可执行生产资产。

RDGCS 不直接替代 GPT Image、Grok、Seedance、Kling、Veo、Runway、Pika 等生成模型，而是成为这些模型之前的意图组织层、专业表达层和复用资产层。

## 3. MVP 目标

MVP 的目标不是一次完成完整影视生产，而是验证“用户自然语言 -> 结构化标签 -> 专业 prompt/生产包 -> 生成与复用”的核心价值。

MVP 必须完成：

1. 支持用户用自然语言输入图片、视频、短剧创作需求。
2. 使用 AI 解析用户意图，识别内容类型、目标、已知信息和缺失信息。
3. 将 AI 解析结果转化为可交互标签和选项，让用户二次确认。
4. 基于确认后的标签，生成不同模型可用的 prompt 或生产包。
5. 支持至少一个图片生成接口的真实调用。
6. 支持视频 prompt pack 输出，预留视频模型接口。
7. 支持短剧/小说导入后的结构化转化，不要求 MVP 直接生成完整视频。
8. 存储用户需求、标签、prompt、模型参数、生成资产和修改记录，支持复用。

MVP 不做：

- 不做完整视频剪辑工作站。
- 不做 10-30 分钟长视频自动生产。
- 不做公开模板市场。
- 不做复杂多人协作。
- 不承诺所有模型一次生成都达到可商用质量。

## 4. 用户画像

### 4.1 核心用户

- 普通 AI 图片生成用户：会描述想法，但不会写专业 prompt。
- 短视频创作者：需要把一句创意转成镜头和视频 prompt。
- AI 视觉创作者：需要复用角色、风格、场景和提示词模板。
- 小说/短剧创作者：需要把故事转成可生成视频的分镜与生产资产。
- 广告、电商、内容运营人员：需要稳定生成符合品牌风格的图片和短视频素材。

### 4.2 用户核心需求

- 我不懂专业 prompt，但希望 AI 帮我补全。
- 我不想只得到一段黑盒 prompt，我想看懂并确认每个关键选择。
- 我希望同一个角色、风格、场景可以反复使用。
- 我希望系统能适配不同图片/视频模型。
- 我希望生成结果不好时，可以基于上一次的标签和资产继续修改。

## 5. MVP 产品形态

推荐形态：Web App。

首屏不是营销页，而是创作工作台。

基础布局：

- 左侧：自然语言输入、历史项目、素材库。
- 中间：AI 理解结果、标签化选项、交互确认。
- 右侧：Prompt/生产包预览、模型选择、生成结果。

三种入口：

1. 图片 Prompt 工作流
2. 视频 Prompt Pack 工作流
3. 小说/故事转短剧生产包工作流

## 6. 核心流程

### 6.1 通用流程

```text
1. 用户输入自然语言需求
2. AI Intent Interpreter 解析需求
3. Tagging Engine 输出标签与待确认选项
4. 用户通过选择、删除、替换、补充完成二次确认
5. Prompt Compiler 编译 prompt 或生产包
6. Model Adapter 适配不同模型
7. Generation Service 调用模型或输出可复制 prompt
8. Asset Store 存储结果、标签、prompt、参数、资产
9. Feedback Loop 支持评分、修改、复用
```

### 6.2 图片生成流程

用户输入：

```text
我想生成一个赛博朋克风格的雨夜少女，适合做手机壁纸。
```

AI 解析：

- 内容类型：图片
- 目标用途：手机壁纸
- 主体：少女
- 场景：雨夜街头
- 风格：赛博朋克
- 缺失：年龄、服装、构图、镜头、光线、比例、负面约束

标签确认：

- 风格：赛博朋克 / 日系电影感 / 写实电影 / 动漫
- 构图：全身 / 半身 / 特写 / 远景
- 镜头：35mm / 50mm / 85mm / 广角
- 光线：霓虹 / 逆光 / 低调光 / 柔光
- 情绪：孤独 / 浪漫 / 冷峻 / 神秘
- 比例：9:16 / 1:1 / 16:9 / 4:5

输出：

- 中文解释版 prompt
- 英文模型 prompt
- negative prompt
- 模型参数建议
- GPT Image 系列适配 prompt
- Grok 图像模型适配 prompt
- 通用 SDXL/Flux 类 prompt
- 生成结果与历史版本

### 6.3 视频生成流程

用户输入：

```text
做一个 30 秒短视频，一个男人在旧手机里发现了明天的记忆。
```

AI 解析：

- 内容类型：视频
- 时长：30 秒
- 类型：悬疑短片
- 角色：男人
- 核心道具：旧手机
- 核心事件：发现未来记忆
- 缺失：场景、镜头数量、视觉风格、节奏、角色动作、结尾形式

角色库参与：

- 导演角色：确定主题、情绪弧线、叙事节奏。
- 编剧角色：拆成 3-5 个剧情节拍。
- 摄影角色：转成景别、镜头、运镜。
- 表演角色：补充动作、微表情、停顿和眼神。
- 美术角色：统一场景、色彩、道具和风格。
- 剪辑角色：控制时长、镜头衔接和节奏。
- Critic 角色：检查一致性、可生成性和缺失信息。

输出：

- 视频总 prompt
- 镜头表
- 每镜头 prompt
- 首帧/尾帧描述
- 角色一致性描述
- 场景一致性描述
- 微动作与表演说明
- 音效/旁白建议
- Seedance/Kling/Veo/Runway/Pika 等视频模型适配字段

MVP 中视频入口默认输出 prompt pack，可选接入一个视频生成模型作为实验能力。

### 6.4 短剧/小说转化流程

用户输入：

- 粘贴小说片段
- 上传 TXT/DOCX/PDF
- 输入故事梗概

AI 处理：

- 长文本解析
- 剧情压缩
- 角色提取
- 场景提取
- 剧集/场次拆分
- 分镜拆分
- 微动作补全
- 角色/场景一致性检查

输出：

- 剧本结构
- 角色表
- 场景表
- 分镜表
- 镜头级 prompt
- 角色视觉设定
- 场景视觉设定
- 微动作与表演描述
- 可生成视频的 production bible

MVP 中短剧入口只要求完成“小说/故事 -> 结构化生产包”，不要求完成全自动视频生成。

## 7. 核心模块

### 7.1 AI Intent Interpreter

负责理解用户自然语言。

输入：

- 用户原始需求
- 用户历史偏好
- 当前工作流类型
- 已选择标签

输出：

```json
{
  "content_type": "image",
  "user_goal": "mobile wallpaper",
  "intent_summary": "cyberpunk rainy night portrait of a lonely girl",
  "known_fields": ["subject", "scene", "style", "usage"],
  "missing_fields": ["composition", "lighting", "camera", "aspect_ratio"],
  "confidence": 0.82
}
```

### 7.2 Tagging Engine

负责将 AI 理解结果转成可交互标签。

标签类型：

- 内容类型：image / video / short_drama
- 主体：人物 / 商品 / 场景 / 角色 / 道具
- 风格：写实 / 动漫 / 电影感 / 商业广告 / 水彩 / 黑白胶片
- 构图：特写 / 中景 / 远景 / 俯拍 / 仰拍 / 中心构图
- 光线：自然光 / 霓虹 / 逆光 / 低调光 / 柔光
- 镜头：35mm / 50mm / 85mm / wide angle / macro
- 情绪：温暖 / 孤独 / 紧张 / 梦幻 / 冷峻
- 动作：走路 / 回头 / 凝视 / 拿起 / 停顿
- 视频维度：时长 / 镜头数 / 运镜 / 节奏 / 转场 / 音效
- 约束：不要文字 / 不要水印 / 不要畸形手 / 保持角色一致

### 7.3 User Confirmation UI

负责让用户完成二次确认。

必须支持：

- 标签卡片增删改。
- 多候选选项选择。
- 低置信字段提示。
- 用户自然语言补充修改。
- 保存为模板。
- 使用历史偏好快速填充。

### 7.4 Prompt Compiler

负责把标签、角色、场景、镜头和参数编译成模型可用表达。

输入：

- 已确认标签
- 角色模板
- 提示词模板
- 模型适配配置
- 用户偏好

输出：

- 通用 prompt
- 模型专用 prompt
- negative prompt
- 参数建议
- 结构化 JSON production bible

### 7.5 Model Adapter

负责不同模型接口的适配。

MVP 适配层要求：

- 模型配置不写死，使用 provider + model + capability 配置。
- 图片模型和视频模型分开。
- 支持同步返回和异步轮询。
- 记录模型输入、输出、耗时、成本、错误。
- 同一份标签可以编译成不同模型 prompt。

初始建议支持：

- 图片：GPT Image 系列、Grok 图像模型、通用 OpenAI 兼容接口。
- 视频：Seedance 优先，Kling/Veo/Runway/Pika 作为后续适配。

### 7.6 Role Library

角色库用于提高稳定性，避免每次从零 prompt。

MVP 角色：

- Intent Analyst：理解用户需求和缺失信息。
- Image Prompt Expert：生成图片 prompt。
- Video Director：统一视频主题、节奏、风格。
- Screenwriter：拆解故事结构。
- Storyboard Artist：生成分镜。
- Cinematographer：生成镜头语言。
- Performance Director：补充微动作和表演。
- Art Director：统一视觉风格、场景、道具。
- Continuity Critic：检查角色、场景、风格连续性。

角色模板字段：

```json
{
  "role_id": "cinematographer",
  "name": "Cinematographer",
  "domain": "video",
  "system_prompt": "",
  "input_schema": {},
  "output_schema": {},
  "version": 1,
  "enabled": true
}
```

### 7.7 Prompt Library

提示词库用于管理可复用模板。

模板类型：

- 图片风格模板
- 视频镜头模板
- 角色视觉模板
- 场景视觉模板
- 微动作模板
- 负面提示词模板
- 模型适配模板
- Critic 检查模板

必须支持：

- 模板版本管理。
- 模板预览。
- 模板验证。
- 模板按项目覆盖。
- 模板导入导出。

### 7.8 Asset Store

存储对象：

- 用户原始需求
- AI 解析结果
- 标签确认版本
- 生成 prompt
- 模型调用参数
- 生成图片/视频
- 角色资产
- 场景资产
- 分镜资产
- 用户反馈

## 8. 数据结构

### 8.1 Project

```json
{
  "project_id": "proj_001",
  "type": "image",
  "title": "cyberpunk rainy girl",
  "created_at": "",
  "updated_at": "",
  "status": "draft"
}
```

### 8.2 IntentSession

```json
{
  "session_id": "intent_001",
  "project_id": "proj_001",
  "raw_input": "我想生成一个赛博朋克风格的雨夜少女，适合做手机壁纸。",
  "intent_summary": "",
  "content_type": "image",
  "missing_fields": [],
  "confidence": 0.82
}
```

### 8.3 TagSet

```json
{
  "tag_set_id": "tags_001",
  "project_id": "proj_001",
  "version": 3,
  "tags": {
    "subject": ["young woman"],
    "scene": ["rainy night", "neon street"],
    "style": ["cyberpunk", "cinematic"],
    "composition": ["medium shot"],
    "lighting": ["neon rim light"],
    "aspect_ratio": "9:16"
  },
  "confirmed_by_user": true
}
```

### 8.4 PromptArtifact

```json
{
  "prompt_id": "prompt_001",
  "project_id": "proj_001",
  "tag_set_id": "tags_001",
  "target_model": "generic_image",
  "positive_prompt": "",
  "negative_prompt": "",
  "parameters": {
    "aspect_ratio": "9:16"
  },
  "version": 1
}
```

### 8.5 GenerationJob

```json
{
  "job_id": "job_001",
  "project_id": "proj_001",
  "prompt_id": "prompt_001",
  "provider": "openai",
  "model": "image",
  "status": "completed",
  "cost_estimate": 0,
  "latency_ms": 0,
  "error": null
}
```

### 8.6 Shot

```json
{
  "shot_id": "shot_001",
  "project_id": "proj_002",
  "scene_id": "scene_001",
  "order": 1,
  "duration_seconds": 5,
  "shot_size": "medium close-up",
  "camera_movement": "slow dolly in",
  "subject_action": "man unlocks an old phone and freezes",
  "micro_actions": ["thumb hesitates", "eyes widen", "breath stops briefly"],
  "first_frame_prompt": "",
  "video_prompt": "",
  "continuity_notes": []
}
```

## 9. MVP 功能清单

### 9.1 P0 必须完成

- 自然语言输入。
- AI 意图解析。
- 标签化输出与用户确认。
- 图片 prompt 编译。
- 图片模型调用。
- 图片结果存储。
- 标签、prompt、结果版本记录。
- 角色库基础配置。
- 提示词库基础配置。
- 模型适配器基础框架。

### 9.2 P1 优先完成

- 视频 prompt pack 生成。
- 镜头表生成。
- 首帧/尾帧 prompt 生成。
- 用户偏好保存和复用。
- Prompt 模板版本管理。
- 单次生成的反馈评分。
- 生成失败重试和错误记录。

### 9.3 P2 可延后

- 短剧/小说导入。
- 长文本分段与角色提取。
- 场景/分镜批量生成。
- 视频模型真实调用。
- 生成结果对比。
- VLM 质量检查。
- 多用户协作。

## 10. 交互原则

- AI 先理解，不急着生成。
- 用户通过标签确认需求，而不是被迫写长 prompt。
- 对低置信信息给出选项，不让用户面对空白输入框。
- 每次生成都可追溯到原始需求、标签、prompt、模型和参数。
- 用户可以从任意历史版本继续修改。
- 生成模型只是执行层，标签和资产才是核心沉淀。

## 11. 技术架构建议

推荐采用模块化架构，便于复用现有 Python/TypeScript 开源项目。

```text
Web UI
  -> API Gateway
  -> Intent Engine
  -> Tagging Engine
  -> Prompt Compiler
  -> Workflow Runner
  -> Model Adapters
  -> Asset Store
  -> Feedback Loop
```

建议技术拆分：

- Web UI：React / Next.js / Vue 均可，优先选团队熟悉技术。
- Agent/Workflow：Python FastAPI worker，便于复用 ViMax、story-shot-agent 等项目。
- 模型适配：可用 TypeScript 或 Python 独立模块，统一 provider 接口。
- 存储：Postgres 或 SQLite 起步，资产用本地文件或对象存储。
- 队列：MVP 可用数据库任务表，后续迁移 Redis/Celery/BullMQ/Cloudflare Queue。
- 对象存储：本地文件起步，后续接 R2/S3/TOS。

## 12. 成功指标

MVP 可量化指标：

- 80% 的图片需求可以在 1 次标签确认后生成完整 prompt。
- 图片 prompt 生成耗时小于 10 秒，不含模型生图时间。
- 用户二次修改时，可以复用上一次标签，不需要重新输入完整需求。
- 视频需求可以稳定输出 3-5 个镜头的 prompt pack。
- 短剧/小说入口可以输出角色、场景、分镜三类结构化资产。
- 每次生成都有完整可追溯记录。

## 13. 风险与应对

### 13.1 AI 解析不稳定

应对：

- 用结构化 JSON schema 约束输出。
- 对低置信字段转为用户选项。
- 使用角色库和提示词库降低随机性。

### 13.2 用户不想复杂选择

应对：

- 默认提供“快速生成”和“专业调整”两种模式。
- 快速生成只确认 3-5 个关键标签。
- 专业调整展开全部维度。

### 13.3 多模型适配成本高

应对：

- 先做统一内部 prompt schema。
- 每个模型只做 adapter，不让业务逻辑绑定模型。
- 模型能力用配置声明。

### 13.4 生成结果质量不可控

应对：

- MVP 先把重点放在 prompt 和资产结构。
- 后续加入 VLM/Critic 质量检查。
- 保存失败样本，用于优化标签和模板。

## 14. MVP 里程碑

### Phase 1：图片 Prompt MVP

- 自然语言输入
- AI 意图解析
- 标签确认
- 图片 prompt 编译
- 一个图片模型调用
- 历史记录和复用

### Phase 2：视频 Prompt Pack

- 视频需求解析
- 角色库引入
- 镜头表生成
- 首帧/尾帧 prompt
- 视频模型 adapter 预留

### Phase 3：短剧生产包

- 小说/故事导入
- 长文本拆分
- 角色/场景/分镜生成
- continuity critic
- production bible 导出

## 15. 产品核心资产

RDGCS 的长期资产不是单次生成结果，而是：

- 标签体系
- 角色库
- 提示词库
- 模型适配规则
- 用户偏好库
- 项目资产库
- 生成反馈数据

这些资产会让系统越用越准，也会让项目区别于普通 prompt 工具。
