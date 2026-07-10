# AI Center 配置

AI Center 是 RDGCS 的模型路由层。业务接口只传 `route`，由 AI Center 决定实际 provider、model、base URL 和默认参数。

## 当前路由

- `assistant`: 文本助理，用于需求澄清、标签建议、prompt 优化。
- `intent`: 文本意图分析，用于把自然语言转成结构化标签候选。
- `review`: 文本审阅，用于后续质量检查。
- `image`: 图片生成，用于已编译 `image_prompt` 的生成任务。
- `image_draft`: 草图/意向图生成，默认使用当前 API 支持的最小生成尺寸 `1024x1024` 和 `quality=low`。
- `video`: 视频生成，用于已编译 `video_prompt_pack` 的生成任务；当前先接入队列和 mock provider，后续替换真实视频 provider adapter。

## 草图/意向图策略

GPT Image 2 当前配置文档给出的尺寸为 `1024x1024`。因此 MVP 的草图策略是：

- 使用 `image_draft` 路由。
- 默认模型跟随 `GPT_IMAGE_2_MODEL`，当前为 `gpt-image-2`。
- 默认尺寸 `1024x1024`。
- 默认质量 `low`。
- 生成成功后作为意向图资产入库，后续再用 `image` 路由生成正式图。

## 生图内容边界

RDGCS 图片生成遵循 `docs/product/生图规则.md`：

- 产品硬边界：禁止生殖器明确暴露；禁止幼龄化、未成年人或疑似未成年人参与任何性化表达。
- 硬边界之外，不额外设置比当前生图平台/provider 更严格的默认创作边界。
- 当前 `gpt-image-2` provider 的 2026-07-10 实测边界已记录在 `docs/product/生图规则.md`：主接口为 `http://kid214.top/v1`，稳定成人尺度上沿约为 5.2/10，半透明/透明/贴近露点方向会触发拒绝或超时，不再继续色情尺度探测。
- “性感”“暴露”“风尘感”“情色气质”等词不自动等同于色情或违规，应回到创作背景、人物年龄、主体性、镜头尺度和 provider 返回中判断。
- provider 拒绝、超时或内容策略错误应记录到任务和反馈链路，作为 prompt 调整依据，不自动等同于作品主题不成立。
- provider 明确内容策略拒绝或系统拦截时，任务应暂停为失败状态，不自动重试，不自动改写为偏离 brief 的安全替代图；必须等待用户确认新的表达方向。
- 如果项目配置了 `metadata.creativeConsistencyGate`，图片任务入队前会先检查 prompt 是否仍满足核心主题、年龄/身份、审美定义、视觉角色和交付类型；不通过时返回 `creative_consistency_gate_failed`，不会创建生成任务。

## 本地密钥与分离配置

助理/意图分析默认读取：

```bash
AI_CENTER_SECRETS_FILE=/home/z/Desktop/RDGCS/API-Key/OPENAI API KEY.md
```

图片生成默认读取：

```bash
AI_CENTER_IMAGE_SECRETS_FILE=/home/z/Desktop/RDGCS/API-Key/openai-api key-image 2.md
```

该文件只在运行时读取，不写入源码；`API-Key/` 已加入 `.gitignore`。

## 常用环境变量

```bash
AI_CENTER_DEFAULT_PROVIDER=openai
AI_CENTER_ASSISTANT_PROVIDER=openai
AI_CENTER_INTENT_PROVIDER=openai
AI_CENTER_INTENT_MODEL=
AI_CENTER_INTENT_FALLBACK_PROVIDERS=gpt-image-2
AI_CENTER_INTENT_FALLBACK_MODEL=
AI_CENTER_IMAGE_PROVIDER=gpt-image-2
AI_CENTER_IMAGE_TEXT_ENABLED=true
AI_CENTER_IMAGE_TEXT_MODEL=
AI_CENTER_VIDEO_PROVIDER=seedance
AI_CENTER_VIDEO_MODEL=seedance-video
IMAGE_GENERATION_PROVIDER=gpt-image-2
OPENAI_BASE_URL=
OPENAI_ASSISTANT_MODEL=
OPENAI_REVIEW_MODEL=
AI_INTENT_TIMEOUT_SECONDS=25
AI_INTENT_CACHE_TTL_SECONDS=3600
AI_INTENT_FALLBACK_ON_TIMEOUT=true
AI_INTENT_FALLBACK_TO_MOCK=false
GPT_IMAGE_2_BASE_URL=http://kid214.top
GPT_IMAGE_2_MODEL=gpt-image-2
GPT_IMAGE_2_TEXT_MODEL=
GPT_IMAGE_2_SIZE=1024x1024
GPT_IMAGE_2_QUALITY=auto
GPT_IMAGE_2_TIMEOUT_SECONDS=180
OPENAI_IMAGE_DRAFT_SIZE=1024x1024
OPENAI_IMAGE_DRAFT_QUALITY=low
AI_VIDEO_RESOLUTION=720p
AI_VIDEO_FORMAT=mp4
AI_VIDEO_GENERATION_MOCK=true
IMAGE_COST_CURRENCY=estimate_units
IMAGE_COST_LOW=0.02
IMAGE_COST_MEDIUM=0.04
IMAGE_COST_AUTO=0.04
IMAGE_COST_HIGH=0.08
```

如需接入兼容 OpenAI 协议的代理或其他 provider，优先改环境变量和 provider adapter，不改项目、标签、prompt 的业务接口。

## 视频生成队列

`video` route 默认使用 `seedance` provider：

- `AI_CENTER_VIDEO_PROVIDER`：视频 route provider，默认 `seedance`。
- `AI_CENTER_VIDEO_MODEL` / `SEEDANCE_MODEL`：视频 route model，默认 `seedance-video`。
- `AI_VIDEO_RESOLUTION`：视频生成默认分辨率，默认 `720p`。
- `AI_VIDEO_FORMAT`：视频资产格式，默认 `mp4`。
- `AI_VIDEO_GENERATION_MOCK`：视频 worker 是否使用 mock 输出，默认未设为 `false` 时按 mock 路径处理。

当前 MVP 已把 `video_prompt_pack` 接入 `generation_jobs/generation_batches`，worker 会处理 `modality=video` 的任务并将 `type=video` 资产写入 `assets`。真实视频 provider 接入时，应保持 `/api/projects/:projectId/videos/generate` 和 worker 输出资产契约不变。

## Intent Analysis 延迟策略

`intent` 路由可以独立于 `assistant` 配置 provider/model，用于接入低延迟文本模型：

- `AI_CENTER_INTENT_PROVIDER`：intent route provider；默认跟随 `AI_CENTER_ASSISTANT_PROVIDER`。
- `AI_CENTER_INTENT_MODEL`：intent route model；未设置时跟随 assistant model。
- `AI_INTENT_TIMEOUT_SECONDS`：intent 解析超时，默认 `25` 秒。
- `AI_INTENT_CACHE_TTL_SECONDS`：相同 raw input/content type/provider/model 的内存缓存时间，默认 `3600` 秒。
- `AI_CENTER_INTENT_FALLBACK_PROVIDERS`：intent 主 provider 失败时依次尝试的兼容 provider，逗号分隔；默认会在图片 provider 声明 text 能力时尝试图片 provider。
- `AI_CENTER_INTENT_FALLBACK_MODEL`：intent fallback provider 使用的文本模型；未设置时跟随 `AI_CENTER_INTENT_MODEL` 或 assistant 模型。
- `AI_INTENT_FALLBACK_ON_TIMEOUT`：超时时是否降级到本地 mock analysis，默认开启；设为 `false` 可关闭。
- `AI_INTENT_FALLBACK_TO_MOCK`：任意 intent provider/worker 错误都降级到 mock，默认关闭，适合离线演示。
- `AI_CENTER_IMAGE_TEXT_ENABLED`：图片 provider 是否同时作为 OpenAI-compatible 文本 provider 使用，默认开启；设为 `false` 可关闭。
- `AI_CENTER_IMAGE_TEXT_MODEL` / `GPT_IMAGE_2_TEXT_MODEL`：图片 provider 兼容文本调用时使用的模型。

AI Center 支持文本路由健康检测：

```bash
curl -X POST http://127.0.0.1:21187/api/ai-center/health-check \
  -H 'Content-Type: application/json' \
  -d '{"routeKeys":["intent","assistant"],"live":true}'
```

`live=true` 会对文本路由发起一次极小的真实 completion 请求；图片/视频路由只检查配置，不会为了检测而生成媒体资产。

前端创建项目时会先调用 `/api/intent/analyze`，随后把同一个 `analysis` 提交到 `/api/projects/:projectId/intent-sessions`，避免二次模型调用。若服务端收到不带 `analysis` 的 intent session 请求，会继续使用同一套缓存和降级策略。

## 成本估算配置

`GET /api/ai-center/config` 会返回 `runtime.costEstimates`，前端 AI Center、漫画入队确认和队列成本摘要使用同一套口径。

- `IMAGE_COST_CURRENCY`：成本单位，默认 `estimate_units`。
- `IMAGE_COST_LOW`：草图/低质量单张估算，默认 `0.02`。
- `IMAGE_COST_MEDIUM`：标准质量单张估算，默认 `0.04`。
- `IMAGE_COST_AUTO`：`quality=auto` 单张估算，默认跟随 `IMAGE_COST_MEDIUM`。
- `IMAGE_COST_HIGH`：高清/高质量单张估算，默认 `0.08`。

这些值只是排队、批量任务和 UI 摘要的本地估算，不代表 provider 账单原文。AI Center 页面只展示 `apiKeyConfigured`，不渲染密钥明文。

## 数据库存储

`GET /api/ai-center/config` 会把当前运行时 provider/model 同步到：

- `model_providers`
- `model_configs`

图片/视频生成会产生：

- `generation_jobs`
- `assets`

## 对象存储

图片生成 provider 返回 base64 时，API 会先上传到对象存储，再把 URI 写入 `assets.uri`，避免把 base64 长期写进数据库。

本地推荐：

```bash
ASSET_STORAGE_DRIVER=s3
S3_ENDPOINT=http://localhost:21900
S3_BUCKET=rdgcs-assets
S3_ACCESS_KEY_ID=rdgcs
S3_SECRET_ACCESS_KEY=rdgcs-dev-secret
S3_FORCE_PATH_STYLE=true
S3_AUTO_CREATE_BUCKET=true
```

Cloudflare R2 推荐：

```bash
ASSET_STORAGE_DRIVER=s3
R2_ACCOUNT_ID=your-account-id
R2_BUCKET=rdgcs-assets
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_PUBLIC_BASE_URL=https://files.example.com
```

如果是单机 VPS 且暂时不接对象存储，可使用：

```bash
ASSET_STORAGE_DRIVER=local
ASSET_LOCAL_DIR=/home/z/Desktop/RDGCS/storage/assets
```
