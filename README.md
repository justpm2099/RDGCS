# RDGCS

RDGCS is an AI creative intent compiler. It turns natural-language creative requests into structured tags, reusable creative assets, model-specific prompts, and generation jobs.

## Current Skeleton

- `apps/web`: React/Vite creative workstation.
- `apps/api`: Hono API that can run on Node first and be adapted to Cloudflare Workers.
- `workers/agent`: Python FastAPI worker for AI workflows and future reuse of Python projects such as ViMax and story-shot-agent.
- `packages/core`: shared schemas and types.
- `packages/model-adapters`: provider interfaces for image/video generation.
- `infra`: local development services and SQL bootstrap.
- `docs`: technical selection and architecture notes.
- `project_context.md`: project memory, current progress, and unfinished task handoff list.

Deployment notes:

- Local full stack: `infra/docker-compose.yml`
- Single VPS: `docs/VPS部署文档.md`
- Cloudflare migration: `docs/Cloudflare兼容迁移文档.md`

## AI Center

API routes provider/model calls through AI Center:

- Config/status: `GET /api/ai-center/config`
- Text assistant: `POST /api/ai-center/assistant`
- Queue image generation from a compiled prompt: `POST /api/projects/:projectId/images/generate`
- Read generation job status/results: `GET /api/generation-jobs/:jobId`
- Queue image batches: `POST /api/projects/:projectId/images/batches`
- Preview editable comic storyboard: `POST /api/projects/:projectId/images/comic-storyboard/preview`
- Queue comic image batches: `POST /api/projects/:projectId/images/comic-batches`
- Retry failed/cancelled generation job: `POST /api/generation-jobs/:jobId/retry`
- Cancel generation batch: `POST /api/generation-batches/:batchId/cancel`
- Pause/resume pending jobs in a batch: `POST /api/generation-batches/:batchId/pause`, `POST /api/generation-batches/:batchId/resume`
- Queue summary: `GET /api/projects/:projectId/queue/summary`
- Maintenance dry-run/cleanup for deleted asset objects: `POST /api/maintenance/assets/purge-deleted`
- Maintenance dry-run/cleanup for old smoke pending jobs: `POST /api/maintenance/jobs/cleanup-smoke-pending`
- Content library seed: `GET /api/libraries/templates`

Local secrets are read at runtime from `AI_CENTER_SECRETS_FILE`, defaulting to
`/home/z/Desktop/RDGCS/API-Key/OPENAI API KEY.md`. The `API-Key/` directory is ignored by git.
The API also loads the repository `.env` file on startup, while shell environment variables still take precedence.

## Local Development

### Docker Compose Full Stack

For a new machine that already has Docker and Node/pnpm available, this is the shortest full-stack path:

```bash
cp .env.example .env
pnpm compose:dev
```

This starts PostgreSQL, MinIO, API, Web, and the generation worker in Docker Compose. The first run installs workspace dependencies inside the mounted repository, so it can take a little longer.

Useful Compose commands:

```bash
pnpm compose:dev:detached
pnpm compose:logs
pnpm compose:dev:down
```

The Compose app profile uses no-cost generation defaults:

- `AI_IMAGE_GENERATION_MOCK=true`
- `AI_VIDEO_GENERATION_MOCK=true`
- `AI_INTENT_FALLBACK_TO_MOCK=true`

Optional Python agent profile:

```bash
pnpm compose:dev:agent
```

If a local process already uses the default ports, override only the host mappings:

```bash
RDGCS_WEB_PORT=22173 RDGCS_API_PORT=22187 pnpm compose:dev
```

The app remains available at the mapped host ports, while containers still talk to each other on the internal service names.
Node containers run as UID/GID `1000:1000` by default so generated workspace files stay writable on Linux hosts; override `RDGCS_CONTAINER_UID` and `RDGCS_CONTAINER_GID` in `.env` if your local user uses different ids.

### Host Development

```bash
cp .env.example .env
pnpm install
pnpm dev:local
```

`pnpm dev:local` starts PostgreSQL, MinIO, API, Web, and the generation worker. Image generation is asynchronous:
the API creates `generation_jobs`, the worker consumes pending jobs, then assets are stored in MinIO/local/S3.

Useful separate commands:

```bash
pnpm dev:api
pnpm dev:web
pnpm dev:worker
pnpm worker:once
pnpm typecheck
pnpm build
pnpm smoke
pnpm smoke:comic-screenshot
pnpm maintenance:purge-deleted-assets
pnpm maintenance:cleanup-smoke-pending
```

Manual acceptance checklist:

```text
docs/人工验收清单.md
```

Stop local infrastructure:

```bash
pnpm dev:infra:stop
```

RDGCS local services use a dedicated development range to avoid existing local production services:

- Web: `127.0.0.1:21173`
- API: `127.0.0.1:21187`
- Python agent worker: `127.0.0.1:21110`
- PostgreSQL container: `127.0.0.1:21432`
- MinIO API/console: `127.0.0.1:21900` / `127.0.0.1:21901`

Generated image assets are uploaded before database insert. Local development can use MinIO with the S3-compatible settings in `.env.example`; VPS deployments can use local file storage (`ASSET_STORAGE_DRIVER=local`); Cloudflare R2 uses the same S3-compatible adapter by setting `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY`.

Maintenance scripts default to dry-run. To physically delete objects for assets already soft-deleted in the DB:

```bash
PURGE_DELETED_ASSETS=true pnpm maintenance:purge-deleted-assets
```

To clean old pending smoke jobs:

```bash
CLEANUP_SMOKE_PENDING=true pnpm maintenance:cleanup-smoke-pending
```

Python worker:

```bash
cd workers/agent
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn rdgcs_agent.main:app --reload --host 127.0.0.1 --port 21110
```

For no-cost queue smoke tests, start the worker with `AI_IMAGE_GENERATION_MOCK=true` and `AI_VIDEO_GENERATION_MOCK=true`; real image generation uses the configured AI Center image route, while video currently uses the mock video runner until a real provider adapter is wired.

Real image sample acceptance is intentionally guarded because it calls the paid image provider:

```bash
REAL_IMAGE_SAMPLE=true pnpm smoke:real-image
```

The script runs draft -> confirm source -> refined final prompt -> final image, then downloads PNG files into `storage/real-image-samples/<runId>/`.

Real comic sample acceptance is also guarded:

```bash
REAL_COMIC_SAMPLE=true pnpm smoke:real-comic
```

The script runs a 2-panel comic batch through the real image route and downloads panel PNG files into `storage/real-comic-samples/<runId>/`.
