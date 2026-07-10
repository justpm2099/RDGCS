# RDGCS ComfyUI 工作流模式接入评估与任务拆解

日期：2026-07-10

状态：候选需求，暂缓执行。

依据：`project_context.md`、`README.md`、`docs/tasks/待开发任务列表.md`、`docs/tasks/前端路由模块化与API稳定性任务拆解.md`、当前 AI Center / generation worker / Creative Graph 实现，以及 ComfyUI Workflow API 的异步执行模式。

## 1. 当前结论

现阶段不立即接入 ComfyUI 工作流模式。

原因：

- 当前主要瓶颈仍是生图模型本身的质量、稳定性、速度和内容边界，而不是 RDGCS 工作台缺少节点式工作流。
- RDGCS 已经具备自然语言需求、Creative Profile、Detail Matrix、Prompt Artifact、队列、资产、反馈、审稿和改稿计划闭环；这些是产品层核心，不应被 ComfyUI 节点图替代。
- 在更多生成 API 接入并完成真实质量验证前，过早引入 ComfyUI 会增加 GPU、模型文件、自定义节点、workflow 版本和运行环境维护成本。
- ComfyUI 更适合作为专业生成后端和可选 provider，而不是当前普通用户主流程入口。

推荐方向：

```text
RDGCS 创作决策层保持不变
-> AI Center 增加 ComfyUI provider
-> Prompt / Matrix / Asset / Character Reference 映射到 workflow input slots
-> ComfyUI 执行节点图
-> 结果回写 RDGCS generation_jobs / assets / workflow_runs / creative_graph
```

## 2. 暂缓条件与启动条件

### 2.1 暂缓条件

满足以下任一情况时，不进入实现：

- 主图片 provider 质量、成功率或延迟尚未稳定。
- 还没有完成 2-3 个以上真实图片生成 API 的横向质量验证。
- 漫画 Batch、角色一致性或高清修复需求尚未被真实验收证明为核心瓶颈。
- 本地/VPS 运行环境尚未准备 GPU 或稳定 ComfyUI 服务。
- 仍在推进前端路由、API 稳定性、生成 API 接入等更基础任务。

### 2.2 启动条件

建议同时满足以下条件后再启动：

1. 已接入并验证多个生图 API，形成质量、价格、速度、失败率对比。
2. 已明确哪些场景当前 provider 无法稳定解决，例如角色一致性、姿态控制、参考图复刻、局部重绘、高清修复。
3. 已确认 ComfyUI 在这些场景中比现有 API provider 有明显质量或可控性优势。
4. 已有可复用的 2-3 个稳定 workflow 模板。
5. 已确认部署方式：本机 ComfyUI、VPS GPU、独立 GPU 服务或第三方 ComfyUI API 托管。

## 3. 功能定位

ComfyUI 不作为 RDGCS 的主交互界面。

用户侧仍使用：

- 项目 Wizard
- 标签确认
- Creative Detail Matrix
- Prompt 版本
- 漫画 Storyboard
- 资产 Drawer
- 任务队列
- AI 审稿和改稿计划

ComfyUI 只作为隐藏在 AI Center 后面的执行能力：

- workflow 模板选择
- input slots 填充
- seed / sampler / steps / size 等参数管理
- 参考图、角色图、线稿、姿态图输入
- 异步执行和结果回收

## 4. 适合优先验证的场景

| 场景 | 价值 | 优先级 |
|---|---|---|
| 漫画 Batch 角色一致性 | 可通过参考图、LoRA、IPAdapter、ControlNet 等提升连续性 | 高 |
| 草图确认后的高清修复 | 适合 upscale、detailer、局部增强 | 高 |
| 16 宫格方向卡 | 可批量 seed / 参数探索，降低单次试错成本 | 中 |
| 角色库参考图生成变体 | 可围绕同一角色生成服装、表情、姿态变化 | 中 |
| 线稿上色 / 分镜草图精修 | 适合漫画和故事板工作流 | 中 |
| 普通单张图快速生成 | 当前 API provider 更轻，ComfyUI 优势不稳定 | 低 |

## 5. 架构接入原则

### 5.1 保持 RDGCS 产品层稳定

ComfyUI 不改变以下核心对象：

- `prompt_artifacts`
- `generation_jobs`
- `generation_batches`
- `assets`
- `workflow_runs`
- `workflow_steps`
- `creative_graph_edges`
- `evaluation_reports`
- `improvement_plans`

ComfyUI 执行信息写入现有对象的 metadata / response payload / workflow step。

### 5.2 作为 AI Center provider 接入

建议新增 provider key：

```text
comfyui
```

建议新增 route：

```text
image_comfy_workflow
image_comfy_draft
image_comfy_refine
comic_comfy_panel
```

第一版不需要暴露给普通用户，可在 AI Center 或高级设置中启用。

### 5.3 Workflow Template 作为内容资产

建议把 ComfyUI workflow 管成模板，而不是散落在代码里：

- workflow key
- workflow version
- display name
- scenario
- required models
- required custom nodes
- input slots
- output node mapping
- default parameters
- compatibility notes

示例：

```text
comic_panel_consistency_v1
draft_direction_cards_v1
image_refine_upscale_v1
character_reference_variation_v1
lineart_to_color_v1
```

## 6. 数据模型建议

第一阶段优先复用现有表，不新增复杂 schema。

可以先在 `generation_jobs.request_payload` 中保存：

```json
{
  "route": "image_comfy_workflow",
  "providerKey": "comfyui",
  "workflowTemplateKey": "comic_panel_consistency_v1",
  "workflowTemplateVersion": "1.0.0",
  "inputSlots": {
    "positivePrompt": "...",
    "negativePrompt": "...",
    "referenceAssetId": "...",
    "seed": 12345
  }
}
```

可以在 `generation_jobs.response_payload` 中保存：

```json
{
  "promptId": "comfyui-prompt-id",
  "workflowTemplateKey": "comic_panel_consistency_v1",
  "outputs": [
    {
      "nodeId": "save_image",
      "filename": "..."
    }
  ]
}
```

后续若模板数量增加，再考虑新增：

- `workflow_templates`
- `workflow_template_versions`
- `workflow_template_runs`

## 7. 任务拆分

### CFY-M0：验证前准备

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CFY-M0-001 | P2 | Deferred | 完成多个生图 API 的质量验证 | 至少有 2-3 个 provider 的质量、速度、失败率、成本对比 |
| CFY-M0-002 | P2 | Deferred | 明确 ComfyUI 目标场景 | 选定 1-2 个当前 provider 明显不足的场景 |
| CFY-M0-003 | P2 | Deferred | 收集稳定 workflow 模板 | 至少 2 个模板可重复运行并有样例输出 |
| CFY-M0-004 | P2 | Deferred | 确认运行环境 | 本机/VPS/托管 ComfyUI 方案明确 |

### CFY-M1：ComfyUI Provider MVP

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CFY-M1-001 | P2 | Deferred | 新增 ComfyUI provider 配置设计 | AI Center 能展示 ComfyUI provider 状态 |
| CFY-M1-002 | P2 | Deferred | 实现 workflow submit / status / history / asset fetch adapter | 可提交 workflow 并拿回图片结果 |
| CFY-M1-003 | P2 | Deferred | 将 ComfyUI 结果写回 generation_jobs/assets | 结果进入资产库，任务状态完整 |
| CFY-M1-004 | P2 | Deferred | provider 错误标准化 | 节点错误、模型缺失、超时、连接失败可读 |

### CFY-M2：Workflow Template MVP

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CFY-M2-001 | P2 | Deferred | 定义 workflow template manifest | 包含 key/version/input slots/output mapping |
| CFY-M2-002 | P2 | Deferred | Prompt Artifact 到 input slots 的映射 | positive/negative/size/seed/reference asset 可填入 workflow |
| CFY-M2-003 | P2 | Deferred | 支持参考资产输入 | 已有 asset 可作为 ComfyUI image input |
| CFY-M2-004 | P2 | Deferred | 记录 workflow template 版本 | job 和 asset metadata 可追溯模板版本 |

### CFY-M3：漫画与角色一致性验证

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CFY-M3-001 | P2 | Deferred | 漫画 panel workflow 验证 | 同一角色多 panel 输出一致性优于当前 provider |
| CFY-M3-002 | P2 | Deferred | 角色参考图变体验证 | 同一角色生成服装/表情/姿态变化可控 |
| CFY-M3-003 | P2 | Deferred | 质量评价接入 Evaluation Agent | ComfyUI 输出可进入 AI 审稿与 Improve Plan |
| CFY-M3-004 | P2 | Deferred | 与现有 provider A/B 对比 | 同 brief 下 ComfyUI 与 API provider 有清晰对比记录 |

### CFY-M4：产品化入口

| 编号 | 优先级 | 状态 | 任务 | 验收 |
|---|---|---|---|---|
| CFY-M4-001 | P3 | Deferred | AI Center 增加高级 workflow route 管理 | 可启用/停用 ComfyUI routes |
| CFY-M4-002 | P3 | Deferred | 生成配置中增加高级 workflow 选择 | 普通用户默认隐藏，高级用户可选 |
| CFY-M4-003 | P3 | Deferred | Workflow run/step 审计增强 | 展示 workflow submit、queue、execute、fetch、persist 阶段 |
| CFY-M4-004 | P3 | Deferred | Workflow 模板库 UI | 可查看模板、输入槽、依赖模型和样例输出 |

## 8. 风险与控制

| 风险 | 影响 | 控制策略 |
|---|---|---|
| 模型文件和自定义节点不可复现 | 换机器后 workflow 失效 | 模板 manifest 记录依赖和版本 |
| ComfyUI API 错误复杂 | 用户难判断失败原因 | adapter 标准化错误码和可读提示 |
| GPU 资源不足 | 队列阻塞、生成慢 | 独立 worker、限流、并发控制 |
| 工作流模板失控 | RDGCS 产品层被节点细节污染 | 普通用户只看任务和结果，高级入口单独隐藏 |
| 质量收益不稳定 | 增加复杂度但产出不提升 | 先做 A/B 验证，未达标不产品化 |

## 9. 当前建议排期

当前不进入执行。

建议优先级顺序：

1. 继续接入更多图片生成 API。
2. 建立真实生图质量验证表，记录质量、成功率、延迟、成本和拒绝原因。
3. 从验证结果中识别当前 provider 确实解决不好的场景。
4. 只针对这些场景试验 ComfyUI workflow。
5. 如果 ComfyUI 在漫画一致性、参考图控制或高清修复上显著胜出，再进入 CFY-M1。

一句话原则：

> 先验证模型质量瓶颈，再决定是否引入 ComfyUI 工作流复杂度。
