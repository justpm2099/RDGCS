> **RDGCS（Role-Decomposed Generative Creative System）角色分解生成式创作协同系统**
---

# 📄 产品需求文档 PRD

# RDGCS（Role-Decomposed Generative Creative System）

---

# 1. 产品概述

## 1.1 产品定位

RDGCS 是一个基于多角色 Agent 协作的 AI 创作系统，通过模拟真实影视/艺术制作团队，将创作任务拆解为多个专业角色，并通过统一调度引擎协同生成高质量内容（视频/图像/分镜/脚本等）。

---

## 1.2 核心理念

> 将“Prompt工程”升级为“虚拟创作团队协作系统”

系统将 AI 从单一生成器转变为：

* 编剧团队
* 导演团队
* 摄影团队
* 美术团队
* 服化团队
* 审核团队

---

## 1.3 产品目标

### 核心目标：

* 提升 AI 创作内容质量（结构化 + 一致性）
* 降低用户 prompt 门槛
* 支持影视级内容生成流程

### 次级目标：

* 支持视频生成 pipeline
* 支持图像/分镜输出
* 支持风格可控性

---

# 2. 用户画像

## 2.1 目标用户

* 短视频创作者（TikTok / 抖音）
* AI 视觉创作者
* 独立导演 / 动画创作者
* 游戏叙事设计师
* 广告创意人员

---

## 2.2 用户需求

* 不会写专业 prompt，但希望输出专业作品
* 希望 AI 能“像团队一样思考”
* 希望控制风格一致性
* 希望快速生成可用脚本/视频结构

---

# 3. 产品整体架构

## 3.1 系统架构（核心）

```
User Input
    ↓
[Director Layer]
    ↓
[Task Decomposer]
    ↓
[Role Agent Pool]
    ↓
[Creative Artifact Generator]
    ↓
[Composer Aggregator]
    ↓
[Critic & Refinement Loop]
    ↓
Final Output
```

---

## 3.2 核心模块

### 1️⃣ Director Layer（导演层）

负责：

* 主题解释
* 风格定义
* 情绪曲线
* 故事目标

输出：

```json
{
  "theme": "",
  "genre": "",
  "visual_style": "",
  "emotional_arc": "",
  "reference_works": []
}
```

---

### 2️⃣ Task Decomposer（任务拆解器）

将导演输出拆解为角色任务：

```json
{
  "script": "story writer task",
  "shot_list": "cinematographer task",
  "character_design": "art director task",
  "scene_design": "production designer task",
  "costume_makeup": "costume designer task"
}
```

---

### 3️⃣ Role Agent Pool（角色代理池）

每个角色是独立 prompt agent：

#### 标准角色集合：

* 编剧（Story Writer）
* 分镜师（Storyboard Designer）
* 摄影指导（Cinematographer）
* 美术指导（Art Director）
* 服化设计（Costume Designer）
* 音效设计（Sound Designer）
* 剪辑思维（Editor）
* 评论家（Critic Agent）

---

### 4️⃣ Role Output Schema（统一输出格式）

每个角色必须输出结构化数据：

```json
{
  "role": "cinematographer",
  "outputs": {
    "shots": [
      {
        "shot_id": 1,
        "type": "wide shot",
        "lens": "35mm",
        "lighting": "low key",
        "movement": "slow dolly in",
        "emotion": "loneliness"
      }
    ]
  }
}
```

---

### 5️⃣ Composer Aggregator（合成器）

负责：

* 对齐所有角色输出
* 解决冲突（例如风格不一致）
* 生成最终创作包

输出格式：

* 视频生成 prompt pack
* 分镜脚本
* 图像生成 prompt
* JSON production bible

---

### 6️⃣ Critic Loop（评审系统）

包含多个评审 Agent：

* Narrative Critic（叙事）
* Visual Consistency Critic（视觉一致性）
* Audience Simulation Critic（观众模拟）
* Commercial Value Critic（商业价值）

输出：

```json
{
  "issues": [],
  "suggestions": [],
  "revisions_required": true
}
```

---

# 4. 功能需求

## 4.1 MVP 功能

### ✔ 输入创作主题

用户输入：

* 一句话创意（例如“赛博朋克爱情故事”）

---

### ✔ 自动生成导演视角

输出：

* 风格设定
* 情绪曲线
* 视觉参考

---

### ✔ 多角色分工生成

并行生成：

* 剧本
* 分镜
* 场景
* 摄影
* 人物设计

---

### ✔ 一键合成创作包

输出：

* 视频 prompt（可用于 Runway / Pika）
* 分镜表
* 图像 prompt

---

### ✔ Critic优化循环（至少1轮）

自动修正：

* 风格冲突
* 情节断裂
* 镜头重复

---

## 4.2 V2 功能

* 用户可自定义角色
* 可添加“哲学家 / 艺术家 / 历史学家角色”
* 风格模板市场
* 多版本生成（A/B test）
* 角色权重调节

---

## 4.3 V3 功能

* 视频生成 pipeline（自动调用模型）
* AI导演实时控制
* 长视频结构生成（10-30分钟）
* 剧集生成模式

---

# 5. 技术架构建议

## 5.1 后端

推荐：

* Cloudflare Workers（轻量调度）
* Durable Objects（状态管理）
* KV / R2（存储作品）
* Queue（任务分发）

---

## 5.2 Agent系统

实现方式：

* LLM function calling 或 prompt templates
* 每个角色 = 独立 system prompt
* Orchestrator 控制流

---

## 5.3 数据结构核心

### Project

```json
{
  "project_id": "",
  "user_input": "",
  "director_output": {},
  "role_outputs": {},
  "final_output": {}
}
```

---

# 6. 核心创新点（必须写进产品说明）

## 6.1 Role-based Cognitive Decomposition

不是 prompt，而是：

> 把创作能力拆解成专业认知角色

---

## 6.2 Multi-Agent Creative Consensus

不是单模型生成，而是：

> 多角色“协商式生成”

---

## 6.3 Critic-driven Self Refinement

系统自带：

> 审美 + 结构 + 观众反馈闭环

---

# 7. MVP 技术路线（建议）

### Phase 1（1-2周）

* Director + 3个角色（编剧 / 分镜 / 摄影）
* JSON输出结构
* 单轮生成

---

### Phase 2（3-4周）

* 完整角色系统
* Composer
* Critic loop

---

### Phase 3

* UI工作台
* 多版本生成
* 风格模板

---

# 8. 产品形态建议

## Web App（推荐）

类似：

* “AI电影工作室”
* 左侧：输入
* 中间：角色协作流
* 右侧：输出预览

---

# 9. 成功指标（KPI）

* 单次生成可用率 > 60%
* 用户二次编辑率下降
* 平均生成时间 < 30s（MVP）
* 多角色一致性评分提升

---

# 10. 一句话总结产品

> RDGCS 是一个用“虚拟专业创作团队”驱动的 AI 内容生成操作系统，它把 prompt 变成了“电影工业流水线”。

---

继续做三件更关键的东西：

1. 🔧 **MVP 技术架构图（Cloudflare + Agent flow）**
2. 🧠 **每个角色的 system prompt 模板（可直接用）**
3. 🎬 **第一个可运行 demo（从输入到视频 prompt）**


