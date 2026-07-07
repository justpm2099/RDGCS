# RDGCS VPS 部署文档

日期：2026-07-07

目标：把 RDGCS 部署到单机 Ubuntu VPS，跑通 Web、Node API、generation worker、PostgreSQL、对象存储和可选 Python Agent。

本文件以“先稳定单机，再迁移 Cloudflare”为原则。推荐生产路径是：

```text
Public Internet
-> Caddy or Nginx
   -> static Web files
   -> Node API on 127.0.0.1:21187
   -> optional MinIO console on private/VPN only
Node API
-> PostgreSQL
-> local file storage or MinIO
-> generation worker
-> optional Python Agent on 127.0.0.1:21110
```

## 1. 部署模式选择

### 1.1 推荐：systemd + Caddy/Nginx

适合长期单机 VPS：

- Web 静态文件由 Caddy/Nginx 直接服务。
- API 和 generation worker 用 systemd 常驻。
- PostgreSQL 用系统包或托管数据库。
- 对象存储优先用 `ASSET_STORAGE_DRIVER=local`，需要 S3 API 时再启 MinIO。
- Python Agent 作为可选 systemd 服务。

### 1.2 可选：Docker Compose 单机

适合演示、内测或迁移前预演：

```bash
cp .env.example .env
pnpm compose:dev:detached
```

注意：当前 Compose `app` profile 默认使用 mock 图片/视频生成，适合无成本验收。生产启用真实模型前，需要在 `.env` 中明确调整 `AI_IMAGE_GENERATION_MOCK`、`AI_VIDEO_GENERATION_MOCK`、模型密钥和对象存储配置。

## 2. 基础准备

示例系统：Ubuntu 24.04 LTS。

```bash
sudo apt update
sudo apt install -y curl git build-essential postgresql postgresql-contrib
```

安装 Node.js 22 和 pnpm：

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
corepack enable
corepack prepare pnpm@9.15.0 --activate
```

创建部署用户和目录：

```bash
sudo useradd --system --create-home --shell /bin/bash rdgcs
sudo mkdir -p /opt/rdgcs /var/lib/rdgcs/assets /var/log/rdgcs /etc/rdgcs
sudo chown -R rdgcs:rdgcs /opt/rdgcs /var/lib/rdgcs /var/log/rdgcs
```

拉取代码：

```bash
sudo -u rdgcs git clone <your-repo-url> /opt/rdgcs/app
cd /opt/rdgcs/app
sudo -u rdgcs pnpm install --frozen-lockfile
sudo -u rdgcs pnpm build
```

## 3. PostgreSQL

创建数据库和用户：

```bash
sudo -u postgres psql
```

```sql
create user rdgcs with password 'CHANGE_ME_STRONG_PASSWORD';
create database rdgcs owner rdgcs;
\q
```

生产环境建议只监听本机或内网。`DATABASE_URL` 示例：

```text
postgres://rdgcs:CHANGE_ME_STRONG_PASSWORD@127.0.0.1:5432/rdgcs
```

RDGCS API 启动时会执行 `ensureDatabaseSchema()` 补齐运行时 schema；首次上线也可以手动导入 SQL 作为基线：

```bash
psql "$DATABASE_URL" -f infra/sql/001_initial_schema.sql
psql "$DATABASE_URL" -f infra/sql/003_asset_status.sql
psql "$DATABASE_URL" -f infra/sql/004_generation_queue.sql
psql "$DATABASE_URL" -f infra/sql/006_template_library_crud.sql
psql "$DATABASE_URL" -f infra/sql/007_feedback_loop.sql
```

## 4. 环境变量

生产环境不要把 `.env` 放进仓库提交。推荐统一放在 `/etc/rdgcs/rdgcs.env`：

```bash
sudo install -o rdgcs -g rdgcs -m 0600 /dev/null /etc/rdgcs/rdgcs.env
sudo editor /etc/rdgcs/rdgcs.env
```

最小生产配置：

```dotenv
RDGCS_ENV=production
API_HOST=127.0.0.1
API_PORT=21187
WEB_PORT=21173

DATABASE_URL=postgres://rdgcs:CHANGE_ME_STRONG_PASSWORD@127.0.0.1:5432/rdgcs

ASSET_STORAGE_DRIVER=local
ASSET_LOCAL_DIR=/var/lib/rdgcs/assets

AI_CENTER_SECRETS_FILE=/etc/rdgcs/openai.key
AI_CENTER_IMAGE_SECRETS_FILE=/etc/rdgcs/image.key
AI_CENTER_DEFAULT_PROVIDER=openai
AI_CENTER_ASSISTANT_PROVIDER=openai
AI_CENTER_INTENT_PROVIDER=openai
AI_CENTER_IMAGE_PROVIDER=gpt-image-2
IMAGE_GENERATION_PROVIDER=gpt-image-2

AI_IMAGE_GENERATION_MOCK=false
AI_VIDEO_GENERATION_MOCK=true
AI_INTENT_FALLBACK_ON_TIMEOUT=true
AI_INTENT_FALLBACK_TO_MOCK=false

GPT_IMAGE_2_MODEL=gpt-image-2
GPT_IMAGE_2_SIZE=1024x1024
GPT_IMAGE_2_QUALITY=high
GPT_IMAGE_2_TIMEOUT_SECONDS=180
```

密钥文件权限：

```bash
sudo install -o rdgcs -g rdgcs -m 0600 /dev/null /etc/rdgcs/openai.key
sudo install -o rdgcs -g rdgcs -m 0600 /dev/null /etc/rdgcs/image.key
```

也可以不用密钥文件，直接在 `/etc/rdgcs/rdgcs.env` 设置 `OPENAI_API_KEY`、`GPT_IMAGE_2_API_KEY` 等变量。

## 5. 对象存储

### 5.1 local file storage

推荐单机 MVP 使用：

```dotenv
ASSET_STORAGE_DRIVER=local
ASSET_LOCAL_DIR=/var/lib/rdgcs/assets
```

优点：

- 依赖少，备份简单。
- 适合单机 VPS。

注意：

- `/api/assets/:assetId/content` 由 API 读取本地文件返回。
- 必须备份 `/var/lib/rdgcs/assets`。
- 迁移到 R2/S3 时，要迁移 DB 中资产 URI 对应的对象。

### 5.2 MinIO

需要 S3-compatible API 或后续平滑迁移 R2/S3 时使用：

```dotenv
ASSET_STORAGE_DRIVER=s3
S3_ENDPOINT=http://127.0.0.1:9000
S3_REGION=auto
S3_BUCKET=rdgcs-assets
S3_ACCESS_KEY_ID=CHANGE_ME
S3_SECRET_ACCESS_KEY=CHANGE_ME
S3_FORCE_PATH_STYLE=true
S3_AUTO_CREATE_BUCKET=true
```

MinIO API 和 console 不建议直接暴露公网。只在本机、内网、VPN 或受保护子域访问。

## 6. systemd 服务

### 6.1 API

创建 `/etc/systemd/system/rdgcs-api.service`：

```ini
[Unit]
Description=RDGCS Node API
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
Type=simple
User=rdgcs
Group=rdgcs
WorkingDirectory=/opt/rdgcs/app
EnvironmentFile=/etc/rdgcs/rdgcs.env
ExecStart=/usr/bin/pnpm --filter @rdgcs/api start
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ReadWritePaths=/var/lib/rdgcs /var/log/rdgcs /opt/rdgcs/app

[Install]
WantedBy=multi-user.target
```

### 6.2 generation worker

创建 `/etc/systemd/system/rdgcs-worker.service`：

```ini
[Unit]
Description=RDGCS Generation Worker
After=network-online.target postgresql.service rdgcs-api.service
Wants=network-online.target

[Service]
Type=simple
User=rdgcs
Group=rdgcs
WorkingDirectory=/opt/rdgcs/app
EnvironmentFile=/etc/rdgcs/rdgcs.env
Environment=GENERATION_WORKER_ID=rdgcs-vps-worker-1
Environment=GENERATION_WORKER_CONCURRENCY=1
ExecStart=/usr/bin/pnpm --filter @rdgcs/api start:worker
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ReadWritePaths=/var/lib/rdgcs /var/log/rdgcs /opt/rdgcs/app

[Install]
WantedBy=multi-user.target
```

### 6.3 Python Agent 可选服务

如果 `AI_INTENT_ANALYZER=worker` 或后续视频/短剧逻辑需要 Python Agent，创建 venv：

```bash
cd /opt/rdgcs/app/workers/agent
sudo -u rdgcs python3 -m venv .venv
sudo -u rdgcs .venv/bin/pip install -r requirements.txt
```

创建 `/etc/systemd/system/rdgcs-agent.service`：

```ini
[Unit]
Description=RDGCS Python Agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=rdgcs
Group=rdgcs
WorkingDirectory=/opt/rdgcs/app/workers/agent
EnvironmentFile=/etc/rdgcs/rdgcs.env
ExecStart=/opt/rdgcs/app/workers/agent/.venv/bin/python -m uvicorn rdgcs_agent.main:app --host 127.0.0.1 --port 21110
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

启用服务：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now rdgcs-api rdgcs-worker
# 可选
sudo systemctl enable --now rdgcs-agent
```

查看日志：

```bash
journalctl -u rdgcs-api -f
journalctl -u rdgcs-worker -f
journalctl -u rdgcs-agent -f
```

## 7. Web 静态文件

构建后 Web 文件位于：

```text
/opt/rdgcs/app/apps/web/dist
```

生产不建议使用 Vite dev server。Caddy/Nginx 应直接服务 `apps/web/dist`，并把 `/api/*` 和 `/health*` 反代到 `127.0.0.1:21187`。

由于 API 当前 CORS 只放行本地开发域名，生产推荐同域反代 API：

```text
https://rdgcs.example.com/
https://rdgcs.example.com/api/...
https://rdgcs.example.com/health
```

## 8. Caddy 配置

安装 Caddy 后，配置 `/etc/caddy/Caddyfile`：

```caddyfile
rdgcs.example.com {
	root * /opt/rdgcs/app/apps/web/dist

	encode zstd gzip

	handle /api/* {
		reverse_proxy 127.0.0.1:21187
	}

	handle /health* {
		reverse_proxy 127.0.0.1:21187
	}

	handle {
		try_files {path} /index.html
		file_server
	}
}
```

重载：

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

## 9. Nginx 配置

如果使用 Nginx，配置示例：

```nginx
server {
    listen 80;
    server_name rdgcs.example.com;

    root /opt/rdgcs/app/apps/web/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:21187;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /health {
        proxy_pass http://127.0.0.1:21187;
        proxy_set_header Host $host;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

启用 HTTPS 可以用 Certbot，也可以优先选择 Caddy 自动证书。

## 10. 防火墙与暴露面

公网只开放：

- `80/tcp`
- `443/tcp`
- `22/tcp`，建议改 SSH 端口、禁用密码登录或限制来源 IP。

保持本机监听：

- API：`127.0.0.1:21187`
- Python Agent：`127.0.0.1:21110`
- PostgreSQL：`127.0.0.1:5432` 或内网地址
- MinIO：本机/内网/VPN

UFW 示例：

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

## 11. 验收

服务状态：

```bash
systemctl status rdgcs-api rdgcs-worker
curl -fsS http://127.0.0.1:21187/health
curl -fsS http://127.0.0.1:21187/health/db
curl -I https://rdgcs.example.com/
```

应用 smoke：

```bash
API_URL=https://rdgcs.example.com pnpm smoke:api
WEB_URL=https://rdgcs.example.com/ API_URL=https://rdgcs.example.com pnpm smoke:ui
```

无成本验收建议：

```bash
AI_IMAGE_GENERATION_MOCK=true AI_VIDEO_GENERATION_MOCK=true pnpm --filter @rdgcs/api start:worker
```

真实图片/漫画验收必须显式打开保护变量：

```bash
REAL_IMAGE_SAMPLE=true API_URL=https://rdgcs.example.com pnpm smoke:real-image
REAL_COMIC_SAMPLE=true API_URL=https://rdgcs.example.com pnpm smoke:real-comic
```

## 12. 升级与回滚

推荐升级流程：

```bash
cd /opt/rdgcs/app
sudo -u rdgcs git fetch --all
sudo -u rdgcs git checkout <release-or-commit>
sudo -u rdgcs pnpm install --frozen-lockfile
sudo -u rdgcs pnpm build
sudo systemctl restart rdgcs-api rdgcs-worker
curl -fsS http://127.0.0.1:21187/health/db
```

回滚：

```bash
cd /opt/rdgcs/app
sudo -u rdgcs git checkout <previous-known-good-commit>
sudo -u rdgcs pnpm install --frozen-lockfile
sudo -u rdgcs pnpm build
sudo systemctl restart rdgcs-api rdgcs-worker
```

如果 schema 已迁移，回滚前先确认新旧代码对数据库结构兼容。

## 13. 备份

PostgreSQL：

```bash
pg_dump "$DATABASE_URL" | gzip > /var/backups/rdgcs-db-$(date +%F).sql.gz
```

local assets：

```bash
tar -czf /var/backups/rdgcs-assets-$(date +%F).tar.gz /var/lib/rdgcs/assets
```

MinIO：

- 备份 MinIO data volume 或 bucket。
- 同时备份 access key、secret key 和 bucket policy。

建议至少备份：

- `/etc/rdgcs/rdgcs.env`
- `/etc/rdgcs/*.key`
- PostgreSQL dump
- `/var/lib/rdgcs/assets` 或 MinIO bucket
- 当前部署 commit hash

## 14. 当前限制与后续任务

- 当前没有多用户鉴权；公网部署前至少要放在受信任环境、VPN、Basic Auth 或反代访问控制之后。
- API CORS 当前面向本地开发；生产推荐同域反代，不建议直接暴露独立 API 域名。
- generation worker 当前是 DB-backed queue，适合单机 MVP；高并发后再升级 Redis/BullMQ、Cloudflare Queues 或工作流系统。
- 视频真实 provider adapter 尚未完整接入，生产默认 `AI_VIDEO_GENERATION_MOCK=true`。
- Python Agent 目前是可选轻量 worker，后续需要进一步明确与 TypeScript API 的责任边界。
