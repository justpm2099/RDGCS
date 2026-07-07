# RDGCS Cloudflare 兼容迁移文档

日期：2026-07-07

目标：在不破坏现有 VPS/Compose 稳定链路的前提下，把 RDGCS 逐步迁移到 Cloudflare Pages/Workers/R2/Queues/Hyperdrive，并明确哪些模块可以先迁、哪些必须继续留在 VPS 或 Python worker。

官方参考入口：

- Cloudflare Pages React 部署：<https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/>
- Cloudflare Workers Static Assets：<https://developers.cloudflare.com/workers/static-assets/>
- Cloudflare R2 S3 API：<https://developers.cloudflare.com/r2/api/s3/api/>
- Cloudflare Queues：<https://developers.cloudflare.com/queues/get-started/>
- Cloudflare Hyperdrive：<https://developers.cloudflare.com/hyperdrive/get-started/>

## 1. 当前结论

RDGCS 不建议“一步纯 Cloudflare 化”。推荐迁移顺序：

```text
Phase 0  VPS baseline
Phase 1  Web -> Cloudflare Pages or Workers Static Assets
Phase 2  Assets -> R2
Phase 3  Edge gateway Worker -> auth/rate limit/cache/proxy
Phase 4  Light APIs -> Workers + Hyperdrive
Phase 5  Queue ingress -> Cloudflare Queues, heavy generation stays on VPS first
Phase 6  Optional deeper migration -> Workers queue consumers / Workflows / D1 adapter
```

保留在 VPS 的模块：

- generation worker：图片/视频生成、provider 轮询、失败重试。
- Python Agent：短剧/长文本/后续 ViMax 或 story-shot-agent 复用。
- PostgreSQL 主库：当前 schema 使用 `jsonb`、复杂关系和 DB-backed queue，继续以 Postgres 为主。
- 真实模型调用的重任务：尤其是视频和长链路任务。

优先迁到 Cloudflare 的模块：

- Web 静态工作台。
- 生成资产对象存储。
- 轻量边缘 API：鉴权、限流、缓存、健康检查、反代。
- 后续低风险读接口和 webhook/queue ingress。

## 2. 当前代码兼容性盘点

| 模块 | 当前实现 | Cloudflare 兼容判断 | 迁移动作 |
|---|---|---|---|
| Web | React/Vite，构建输出 `apps/web/dist` | 高 | 可直接上 Pages 或 Workers Static Assets |
| API routes | Hono + `@hono/node-server` | 中 | 需要拆出纯 `app`，Node server entry 与 Worker entry 分离 |
| DB | `pg.Pool` + `DATABASE_URL` | 中 | Worker 侧需用 Hyperdrive connection string 或单独 DB adapter |
| Storage | local fs 或 S3 SDK | 中高 | VPS 可先用 R2 S3 API；Worker 侧建议用 R2 binding |
| Queue | PostgreSQL-backed `generation_jobs` | 中 | 先保留 DB queue；Cloudflare Queues 作为 ingress/事件层 |
| Worker runner | 长驻 Node process 轮询 DB | 低 | 不直接搬到 Workers；后续拆短任务 consumer |
| AI Center secrets | env 或本地 key 文件 | 中 | Cloudflare 上必须改为 secrets/env，不依赖文件读取 |
| Python Agent | FastAPI | 低 | 保留 VPS，必要时用 Cloudflare Tunnel/Access 暴露私网入口 |

现有阻塞点：

- [apps/api/src/index.ts](/home/z/Desktop/RDGCS/apps/api/src/index.ts) 在文件底部直接 `serve()`，需要拆出 `app` export。
- [apps/api/src/db.ts](/home/z/Desktop/RDGCS/apps/api/src/db.ts) 使用 Node `pg.Pool` 和 `process.env.DATABASE_URL`。
- [apps/api/src/storage.ts](/home/z/Desktop/RDGCS/apps/api/src/storage.ts) 使用 Node `fs`、`path`、`stream`，Worker 侧不能复用 local storage 路径。
- [apps/api/src/ai-center/config.ts](/home/z/Desktop/RDGCS/apps/api/src/ai-center/config.ts) 支持读取本地 key 文件，Cloudflare 上应改成 secrets-only。

## 3. 目标架构

### 3.1 第一阶段目标

```text
Browser
-> Cloudflare Pages or Workers Static Assets
   -> /api/* edge gateway Worker
      -> VPS API over HTTPS or Tunnel
VPS API
-> PostgreSQL
-> R2 via S3-compatible adapter
-> generation worker
-> Python Agent
```

这一阶段不迁移核心 API 逻辑，只把 Web、资产和边缘入口切到 Cloudflare。

### 3.2 中期目标

```text
Browser
-> Cloudflare Workers Static Assets
   -> Hono Worker API for light routes
      -> Hyperdrive -> PostgreSQL
      -> R2 binding
      -> Queues producer
   -> Service binding / fetch -> VPS heavy API
VPS
-> generation worker
-> Python Agent
```

Workers 只承接轻量接口，例如：

- `/health`
- `/api/ai-center/config` 的脱敏只读版本
- `/api/projects` 列表/读取
- `/api/assets/:assetId/content` 的 R2 读取或签名跳转
- webhook、queue ingress、auth/rate limit

### 3.3 长期可选目标

```text
Workers API
-> Hyperdrive/Postgres
-> R2
-> Queues
-> Worker queue consumers for short/idempotent tasks
-> VPS/Python for long-running and provider-heavy tasks
```

不建议短期切到 D1 作为主库。D1 是 SQLite 路线，和当前 Postgres `jsonb`、索引、事务、队列表结构差异明显，除非后续做独立的轻量 Cloudflare-only 版本。

## 4. Phase 1：Web 静态迁移

可选两条路径：

### 4.1 Cloudflare Pages

适合保持独立静态站点和预览部署：

```text
Build command: pnpm install --frozen-lockfile && pnpm --filter @rdgcs/web build
Build output: apps/web/dist
Root directory: repository root
```

建议配置：

- Production branch：`main` 或发布分支。
- Preview deployments：保留，用于验收 UI。
- Custom domain：`rdgcs.example.com`。
- SPA fallback：Pages 默认适合 SPA；如后续有深链接问题，再补 `_redirects`。

当前前端全部使用相对 `/api` 请求，因此推荐同域：

```text
https://rdgcs.example.com/
https://rdgcs.example.com/api/...
```

如果 API 仍在 VPS，先用 Cloudflare Worker 或 Pages Function 反代 `/api/*` 到 VPS，避免直接改前端 API base URL。

### 4.2 Workers Static Assets

适合把静态资源和边缘 API 放进同一个 Worker 项目：

```jsonc
{
  "name": "rdgcs-web",
  "main": "cloudflare/worker.ts",
  "compatibility_date": "2026-07-07",
  "assets": {
    "directory": "apps/web/dist",
    "not_found_handling": "single-page-application"
  }
}
```

适用条件：

- 准备写边缘 gateway。
- 希望同一个 Worker 处理静态资源、API 反代、auth/rate limit。
- 后续可能把部分 Hono API 搬到 Worker。

## 5. Phase 2：资产迁移到 R2

当前 RDGCS 已有 S3-compatible storage adapter，VPS 侧可先无代码迁移到 R2。

环境变量：

```dotenv
ASSET_STORAGE_DRIVER=s3
R2_ACCOUNT_ID=<cloudflare-account-id>
R2_BUCKET=rdgcs-assets
R2_ACCESS_KEY_ID=<r2-token-access-key>
R2_SECRET_ACCESS_KEY=<r2-token-secret>
R2_PUBLIC_BASE_URL=https://assets.example.com
S3_REGION=auto
S3_FORCE_PATH_STYLE=true
S3_AUTO_CREATE_BUCKET=false
```

推荐步骤：

1. 创建 R2 bucket：`rdgcs-assets`。
2. 创建最小权限 R2 API token，生产应用只给 object read/write。
3. 配置 bucket 自定义域名，例如 `assets.example.com`。
4. 在 VPS `/etc/rdgcs/rdgcs.env` 切换到 R2。
5. 新生成资产先写 R2，旧 local/MinIO 资产保持可读。
6. 编写一次性迁移脚本，将旧对象上传 R2，并更新 DB 中 asset `uri/metadata`。

注意事项：

- R2 S3 SDK 必须使用 `region=auto`。
- Worker 侧读取 R2 时更推荐使用 R2 binding，而不是 S3 access key。
- 不要把 R2 admin token 放进前端或 Pages env。
- 如需要客户端直传，后续单独设计 presigned URL 和内容校验。

## 6. Phase 3：Edge Gateway Worker

边缘网关先承担横切能力，不搬业务核心：

- 同域 `/api/*` 反代到 VPS API。
- 加 Cloudflare Access、Basic Auth 或自定义 session 验证。
- 加速 `/api/assets/:assetId/content` 或重定向到 R2 public/custom domain。
- 对维护接口、真实生成接口做额外保护。
- 统一安全响应头。

最小 Worker 结构：

```typescript
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/health")) {
      return fetch(new URL(url.pathname + url.search, env.VPS_API_ORIGIN), request);
    }

    return env.ASSETS.fetch(request);
  }
};
```

`wrangler.jsonc` 示例：

```jsonc
{
  "name": "rdgcs-edge",
  "main": "cloudflare/edge.ts",
  "compatibility_date": "2026-07-07",
  "assets": {
    "directory": "apps/web/dist",
    "not_found_handling": "single-page-application"
  },
  "vars": {
    "VPS_API_ORIGIN": "https://vps-api.example.com"
  },
  "observability": {
    "enabled": true
  }
}
```

上线前要确认：

- VPS API 只接受来自 Cloudflare 或受保护入口的请求。
- 真实生成、维护、清理接口有更严格鉴权。
- 反代保留 method、body、query string 和必要 headers。

## 7. Phase 4：轻量 API 迁移到 Workers + Hyperdrive

要把 Hono API 搬到 Workers，需要先做代码拆分：

```text
apps/api/src/app.ts          -> export const app = new Hono()
apps/api/src/node-server.ts  -> import app; serve()
apps/api/src/worker-entry.ts -> export default app
```

DB 层需要抽象：

```text
Repository
-> NodePostgresDriver: pg.Pool + DATABASE_URL
-> HyperdrivePostgresDriver: pg Client + env.HYPERDRIVE.connectionString
```

优先迁移的接口：

- 健康检查和只读配置。
- 项目列表、资产列表、Prompt 历史列表。
- 反馈 summary、queue summary 只读聚合。
- R2 asset content 读取。

暂不迁移的接口：

- 触发真实图片/视频生成。
- worker claim/lock 和长事务处理。
- 短剧/长文本/Python Agent 调用。
- maintenance destructive endpoints。

Hyperdrive 配置示例：

```bash
npx wrangler hyperdrive create rdgcs-postgres \
  --connection-string="postgres://rdgcs:***@db.example.com:5432/rdgcs"
```

```jsonc
{
  "compatibility_date": "2026-07-07",
  "compatibility_flags": ["nodejs_compat"],
  "placement": { "mode": "smart" },
  "hyperdrive": [
    {
      "binding": "HYPERDRIVE",
      "id": "<hyperdrive-id>",
      "localConnectionString": "postgres://rdgcs:rdgcs@localhost:21432/rdgcs"
    }
  ]
}
```

注意事项：

- Worker invocation 内连接数有限，DB client 必须及时 `end()`。
- 多查询请求建议启用 Smart Placement，让 Worker 更靠近数据库。
- 不要把长事务或长查询放到 Worker 路径。
- 迁移前先给 repository 加测试，保证 Node 和 Worker DB driver 行为一致。

## 8. Phase 5：Cloudflare Queues 兼容

当前 DB-backed queue 是 RDGCS 主队列。Cloudflare Queues 先作为边缘入口，不替代 generation worker。

### 8.1 推荐过渡形态

```text
Worker API
-> writes generation_jobs in Postgres
-> sends queue message { jobId, projectId, modality }
Cloudflare Queue
-> small consumer or HTTP pull bridge
-> wakes VPS worker / records event / retries ingress
VPS generation worker
-> still claims from generation_jobs
```

这样 DB 仍是 source of truth，Queues 只是削峰、唤醒和事件驱动层。

消息格式建议：

```json
{
  "type": "generation.job.created",
  "jobId": "uuid",
  "projectId": "uuid",
  "modality": "image",
  "createdAt": "ISO timestamp"
}
```

设计要求：

- 消息使用 JSON，便于 dashboard 和 pull consumer 观察。
- consumer 必须按消息 `ack/retry`，不要让单条失败导致整批重试。
- 以 `jobId` 做幂等键；重复消息只应唤醒同一 job。
- 配置 dead letter queue，永久失败进入 DLQ 后人工检查。

### 8.2 什么时候可以用 Worker consumer

只适合短、幂等、无重依赖的任务：

- 写入轻量 audit/event 表。
- 清理临时 metadata。
- 推送通知或 webhook。
- R2 event notification 后生成轻量索引。

不适合：

- 真实图片/视频生成。
- 长时间等待外部模型。
- Python Agent 工作流。
- 需要本地文件系统的任务。

## 9. Phase 6：Cloudflare-only 可选路线

这不是近期目标，只作为长期方向：

| 能力 | Cloudflare-only 选择 | 代价 |
|---|---|---|
| Web | Workers Static Assets | 低 |
| API | Hono on Workers | 需要拆 Node entry、DB/storage adapters |
| Assets | R2 binding | 需要迁移旧对象和 public URL 策略 |
| Queue | Queues + DLQ | 需要幂等、短任务拆分 |
| DB | D1 或 external Postgres + Hyperdrive | D1 需重做 schema adapter |
| Agent | Agents SDK / Workflows / external Python | Python 生态复用仍有限 |
| Auth | Access / custom Worker auth | 需要用户/权限设计先落地 |

如果要走 D1：

- 先冻结 Postgres schema。
- 设计 D1 版本 schema，替代 `jsonb`、索引和事务。
- 抽象 repository 层，跑同一套 smoke。
- 只迁低并发、小数据版本，不作为主生产线第一选择。

## 10. 环境变量和 Secrets 映射

| 当前变量 | Cloudflare 目标 | 说明 |
|---|---|---|
| `DATABASE_URL` | Hyperdrive binding 或 Worker secret | Worker 不直接读取本地 `.env` 文件 |
| `ASSET_STORAGE_DRIVER=s3` | R2 binding 或 R2 S3 token | VPS 用 S3 API；Worker 用 binding |
| `R2_ACCOUNT_ID` | Worker var | 仅 S3 API 路径需要 |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | Worker/VPS secret | 不进 git、不进前端 |
| `AI_CENTER_SECRETS_FILE` | Worker secret/env | Cloudflare 不使用本地 key 文件 |
| `OPENAI_API_KEY` / `GPT_IMAGE_2_API_KEY` | Worker/VPS secret | 真实生成优先留 VPS |
| `AGENT_WORKER_URL` | Tunnel/Access URL 或 private VPS URL | Python Agent 不建议公网裸露 |
| `AI_IMAGE_GENERATION_MOCK` | Worker/VPS var | preview 环境默认 true |
| `AI_VIDEO_GENERATION_MOCK` | Worker/VPS var | 真实视频 adapter 完成前保持 true |

Wrangler secret 示例：

```bash
npx wrangler secret put GPT_IMAGE_2_API_KEY --env production
npx wrangler secret put R2_SECRET_ACCESS_KEY --env production
```

Pages secret 示例：

```bash
npx wrangler pages secret put API_TOKEN --project-name rdgcs-web
```

## 11. 建议仓库结构

后续迁移可新增：

```text
cloudflare/
  edge.ts              # static assets + /api proxy
  api-worker.ts        # future Hono Worker API entry
  queue-consumer.ts    # future Cloudflare Queues consumer
  wrangler.edge.jsonc
  wrangler.api.jsonc
```

API 拆分可新增：

```text
apps/api/src/app.ts
apps/api/src/node-server.ts
apps/api/src/worker-entry.ts
apps/api/src/db/node-postgres.ts
apps/api/src/db/hyperdrive-postgres.ts
apps/api/src/storage/node-storage.ts
apps/api/src/storage/r2-binding-storage.ts
```

不要在同一轮同时迁移 Web、DB、queue 和 worker runner。每一步都保持 smoke 可回滚。

## 12. 阶段验收清单

### Phase 1 Web

- [ ] Pages 或 Workers Assets 能打开首页。
- [ ] SPA 深链接刷新不 404。
- [ ] `/api/ai-center/config` 同域请求成功。
- [ ] `pnpm smoke:ui` 可指向 Cloudflare URL。

### Phase 2 R2

- [ ] 新生成资产写入 R2。
- [ ] `/api/assets/:assetId/content` 可读取 R2 对象。
- [ ] 已软删除资产 dry-run 能识别 R2 对象。
- [ ] 旧 local/MinIO 资产仍可读，迁移脚本有回滚方案。

### Phase 3 Edge Gateway

- [ ] `/api/*` 反代到 VPS 成功。
- [ ] 维护接口和真实生成接口被额外保护。
- [ ] Cloudflare logs 可看到 API 错误。
- [ ] VPS API 不再直接裸露公网或只允许受控来源。

### Phase 4 Workers API

- [ ] Hono app 可同时在 Node 和 Worker runtime 跑同一批核心 route。
- [ ] Repository adapter 单测覆盖 Node Postgres 与 Hyperdrive。
- [ ] 只读接口 smoke 通过。
- [ ] 长任务接口仍回退到 VPS。

### Phase 5 Queues

- [ ] Queue message 使用 `jobId` 幂等。
- [ ] consumer 对每条消息显式 ack/retry。
- [ ] DLQ 已配置并有人工处理流程。
- [ ] DB `generation_jobs` 仍是最终状态来源。

## 13. 风险与回滚

| 风险 | 回滚 |
|---|---|
| Pages/Workers 静态部署失败 | DNS 切回 VPS Caddy/Nginx |
| R2 写入异常 | 切回 MinIO/local storage，保持旧对象不删除 |
| Edge gateway 反代异常 | 关闭 Worker route，直连 VPS 域名 |
| Hyperdrive 查询异常 | Worker route 回退 VPS API |
| Queues 重复消费 | 以 DB job lock/幂等检查兜底，暂停 queue consumer |
| Secrets 配置错误 | 使用 preview 环境验证后再切 production |

## 14. 下一步实际开发建议

1. 新增 `cloudflare/edge.ts` 和 `wrangler.edge.jsonc`，先只做 Workers Static Assets + `/api` 反代。
2. 把 `apps/api/src/index.ts` 拆成 `app.ts` 和 `node-server.ts`，为 Worker entry 做准备。
3. 给 storage 增加 R2 binding adapter，同时保持现有 S3 SDK adapter。
4. 设计 queue message schema 和 DLQ 策略，但暂不替换 DB-backed queue。
5. 在 P3-004 日志与观测中，把 Cloudflare Workers logs、VPS journald、DB queue summary 串成统一验收口径。
