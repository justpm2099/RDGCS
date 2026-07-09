# RDGCS 运行边界与本机规范

日期：2026-07-06

依据：

- `/home/z/Desktop/Local Server/1_LocalServer_环境边界与运行现状.md`
- 当前只读核验：`ss -ltnp`、`docker ps`、`docker compose ls`

## 1. 总原则

RDGCS 是本机新开发项目，必须以“开发沙箱”的方式运行，不得影响当前本机已有生产/准生产服务。

必须遵守：

- 不占用 TSO Phase A、X MCN、Local Server Portal、host-level 服务端口。
- 不修改 nginx、systemd、native PostgreSQL、X MCN、TSO 的配置。
- 不停止、重建、删除 TSO 或 X MCN 的容器、volume、数据目录。
- 不使用历史已释放端口作为 RDGCS 常驻服务端口。
- 默认仅绑定 `127.0.0.1`，除非明确进入部署/联调窗口。
- 所有 RDGCS Docker 资源必须使用 `rdgcs-dev` 项目名或 `rdgcs-` 前缀。

## 2. 当前本机保留服务边界

### 2.1 Host-level 服务

| 端口 | 服务 | RDGCS 规则 |
|---:|---|---|
| `22` | SSH | 禁止触碰 |
| `80` | nginx | 禁止 reload/restart/改配置，除非明确维护窗口 |
| `5432` | native PostgreSQL 16 | 禁止作为 RDGCS 默认数据库 |
| `631` | CUPS | 禁止触碰 |
| `19443` | nginx / host listener | 禁止触碰 |

### 2.2 X MCN

| 端口 | 服务 | RDGCS 规则 |
|---:|---|---|
| `18000` | X MCN API | 禁止占用 |
| `3000` | X MCN Metabase | 禁止占用 |
| `55432` | X MCN PostgreSQL | 禁止占用 |
| `6379` | X MCN Redis | 禁止占用 |

项目路径：

```text
/home/z/Desktop/X MCN
```

禁止：

- 停止 `x-mcn-postgres`、`x-mcn-redis`、`x-mcn-metabase`
- 删除 `/home/z/Desktop/X MCN/storage/`
- 打印或读取敏感 token/session 内容

### 2.3 TSO Phase A

| 端口 | 服务 | RDGCS 规则 |
|---:|---|---|
| `18080` | TSO API | 禁止占用 |
| `18081` | TSO Web | 禁止占用 |
| `18432` | TSO PostgreSQL | 禁止占用 |

项目路径：

```text
/home/z/tso-phasea
```

禁止：

- 停止或重建 `tso-phasea` compose 项目
- 删除 TSO Docker volume 或日志目录
- 修改 TSO profile、交易配置或数据库

### 2.4 Local Server Portal

| 端口 | 服务 | RDGCS 规则 |
|---:|---|---|
| `18090` | Local Server Portal | 禁止占用 |

项目路径：

```text
/home/z/Desktop/Local Server/portal
```

## 3. 历史释放端口禁用规则

环境文档将以下端口列为历史释放端口，并建议若重新监听应作为异常处理：

```text
5000 5001 5173 8000 19001 19004 28789 28792
```

RDGCS 规则：

- 不使用 `5173` 作为 Vite 默认端口。
- 不使用 `8000` 作为 Python worker 默认端口。
- 不使用 `5000/5001` 作为 API 或调试端口。
- 不使用 `19001/19004/28789/28792` 作为常驻服务端口。

## 4. 当前额外监听观察

本次核验时还观察到以下监听：

| 端口 | 监听地址 | 观察 |
|---:|---|---|
| `8788` | `127.0.0.1` | Python 进程 |
| `8092` | `127.0.0.1` | Python 进程 |
| `18100` | `127.0.0.1` | Python 进程 |

RDGCS 规则：

- 不使用这些端口作为默认端口。
- 不停止这些进程，除非用户明确说明其归属并授权。

## 5. RDGCS 专属本地端口段

RDGCS 统一使用以下本地开发端口：

| 服务 | 端口 | 绑定地址 | 说明 |
|---|---:|---|---|
| Web | `21173` | `127.0.0.1` 默认，LAN 模式 `0.0.0.0` | React/Vite 工作台 |
| API | `21187` | `127.0.0.1` 默认，LAN 模式 `0.0.0.0` | Hono API |
| Python Agent Worker | `21110` | `127.0.0.1` | FastAPI worker |
| PostgreSQL container | `21432` | `127.0.0.1` | RDGCS 开发数据库 |
| MinIO API | `21900` | `127.0.0.1` | S3-compatible 本地对象存储 |
| MinIO Console | `21901` | `127.0.0.1` | MinIO 管理页面 |

默认配置：

```text
WEB_PORT=21173
WEB_HOST=127.0.0.1
API_PORT=21187
API_HOST=127.0.0.1
LAN_ACCESS=false
AGENT_PORT=21110
AGENT_WORKER_URL=http://localhost:21110
DATABASE_URL=postgres://rdgcs:rdgcs@localhost:21432/rdgcs
RDGCS_POSTGRES_PORT=21432
RDGCS_MINIO_API_PORT=21900
RDGCS_MINIO_CONSOLE_PORT=21901
```

## 6. Docker 边界

RDGCS Docker Compose 必须使用：

```yaml
name: rdgcs-dev
```

允许的 RDGCS 容器名模式：

```text
rdgcs-dev-postgres-1
rdgcs-dev-minio-1
```

禁止：

- 使用通用 compose 项目名，例如 `infra`、`server`、`app`。
- 使用 `tso-phasea` 或 `xmcn` compose 项目名。
- 使用默认 `5432`、`55432`、`18432` 映射数据库端口。
- 映射 MinIO 到默认 `9000/9001`，避免与其他项目常见对象存储冲突。

当前注意：

- 本项目此前开发校验中曾产生 stopped 容器 `infra-postgres-1`。后续 RDGCS 一律不再使用 `infra` compose 项目名。
- 清理该 stopped 容器或其 volume 前，应确认不会误删其他项目资源。

## 7. 启停规范

### 7.1 启动 RDGCS 本地依赖

```bash
docker compose -f infra/docker-compose.yml up -d postgres minio
```

### 7.2 停止 RDGCS 本地依赖

```bash
docker compose -f infra/docker-compose.yml stop postgres minio
```

### 7.3 禁止默认执行

除非用户明确要求，不执行：

```bash
docker compose down -v
docker volume rm ...
docker system prune
sudo systemctl restart nginx
sudo systemctl daemon-reload
sudo systemctl stop ...
```

### 7.4 端口核验

启动 RDGCS 前建议执行：

```bash
ss -ltnp | rg ':(21110|21173|21187|21432|21900|21901)\b' || true
docker compose ls
docker ps --format 'table {{.Names}}\t{{.Ports}}\t{{.Status}}'
```

## 8. 运行命令

### 8.1 API

```bash
API_PORT=21187 pnpm dev:api
```

### 8.2 Web

```bash
WEB_PORT=21173 pnpm dev:web
```

### 8.2.1 局域网访问

同一局域网内临时验收可使用：

```bash
pnpm dev:lan
```

该命令会让 Web/API 监听 `0.0.0.0`，局域网设备访问 `http://<本机局域网IP>:21173`。默认 `pnpm dev:local` 仍只监听本机回环地址。

### 8.3 Python Agent Worker

```bash
cd workers/agent
source .venv-agent/bin/activate
python -m uvicorn rdgcs_agent.main:app --reload --host 127.0.0.1 --port 21110
```

或：

```bash
AGENT_PORT=21110 pnpm dev:agent
```

## 9. Cloudflare / VPS 部署边界

### 9.1 Ubuntu VPS

推荐生产形态：

- Nginx/Caddy 作为入口。
- Web 静态文件独立服务。
- API Node 进程监听内网端口。
- Python Agent Worker 监听内网端口。
- PostgreSQL 使用独立服务或托管数据库。
- 对象存储使用 R2/S3/TOS，不在 VPS 上暴露 MinIO 管理口。

### 9.2 Cloudflare

适合迁移：

- Web -> Cloudflare Pages
- API light routes -> Cloudflare Workers
- Assets -> R2
- Async jobs -> Queues
- PostgreSQL -> 外部 Postgres + Hyperdrive

不建议直接放入 Cloudflare Workers：

- Python Agent Worker
- 长文本/短剧重处理
- 视频生成轮询与重型文件处理

## 10. 开发前检查清单

每次继续开发前，至少确认：

- `ss -ltnp` 中 RDGCS 专属端口未被其他服务占用。
- `docker compose ls` 中只看到 `tso-phasea`、`xmcn` 以及必要时的 `rdgcs-dev`。
- 未使用 `5173/8000/5432/55432/18432/18080/18081/18090/18000/3000/6379/80/19443`。
- `.env` 未提交真实 API key。
- API/Worker 默认只绑定 `127.0.0.1`。
- 未对 nginx、systemd、TSO、X MCN 执行变更命令。

## 11. 冲突处理

如果 RDGCS 端口被占用：

1. 先只读确认来源：

```bash
ss -ltnp | rg ':端口\b'
docker ps --format 'table {{.Names}}\t{{.Ports}}\t{{.Status}}'
```

2. 如果来源不是 RDGCS，不停止对方服务，改 RDGCS 端口。
3. 如果来源是 RDGCS 上一次运行残留，可以停止对应 RDGCS 进程或容器。
4. 对任何 TSO、X MCN、nginx、systemd 服务，必须先询问用户。
