# RDGCS

RDGCS is an AI creative intent compiler. It turns natural-language creative requests into structured tags, reusable creative assets, model-specific prompts, generation jobs, and traceable creative outputs.

## Current Status

The local MVP is now a productized single-user creative workstation:

- Project wizard with AI/manual/template/import entry modes.
- Creative Profile and Creative Detail Matrix for intent quality control.
- Image workflow: intent analysis, tag confirmation, prompt compile/edit/versioning, draft/final generation, asset storage.
- Comic workflow: storyboard editing, role lock, batch generation, panel assets, retry/cancel/reuse.
- Video workflow: 3-8 shot Video Prompt Pack, shot editing, mock video queue and asset persistence.
- Short drama workflow: story import, Production Bible, episode/shot structure and exports.
- Content libraries: character library, template library, material/content library, built-in seeds and import flow.
- Queue/observability: PostgreSQL-backed jobs/batches, worker, retry/cancel, workflow run/step audit, logs and metrics.
- Validation: API/UI smoke tests, real image guarded samples, four-seasons product validation.

Current deliberate pauses:

- `P3-005` user/permission system is paused because the project is currently single-user.
- `CONTENT-006` license/risk filtering is paused for research/learning mode.
- Real video provider integration is not yet the acceptance target; video currently validates prompt pack and queue flow.

## Repository Map

- `apps/web`: React/Vite creative workstation.
- `apps/api`: Hono + TypeScript API and generation worker.
- `workers/agent`: Python FastAPI worker skeleton for future agent-heavy workflows.
- `packages/core`: shared Zod schemas and TypeScript types.
- `packages/model-adapters`: provider-facing adapter interfaces.
- `infra`: local Docker Compose services and SQL bootstrap.
- `docs`: project documents, grouped by product, tasks, UI, architecture, deployment, operations, validation, and research.
- `project_context.md`: live handoff memory and current development state.

## Documentation

Start here:

- Handoff memory: `project_context.md`
- Documentation index: `docs/README.md`
- Current task ledger: `docs/tasks/待开发任务列表.md`
- MVP PRD: `docs/product/RDGCS MVP PRD.md`
- Technical selection: `docs/architecture/技术选型建议.md`
- Manual acceptance checklist: `docs/validation/人工验收清单.md`

Deployment notes:

- Local full stack: `infra/docker-compose.yml`
- Single VPS: `docs/deployment/VPS部署文档.md`
- Cloudflare migration: `docs/deployment/Cloudflare兼容迁移文档.md`

## Local Development

### Docker Compose Full Stack

For a new machine that already has Docker and Node/pnpm available:

```bash
cp .env.example .env
pnpm compose:dev
```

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

### Host Development

```bash
cp .env.example .env
pnpm install
pnpm dev:local
```

Useful separate commands:

```bash
pnpm dev:infra
pnpm dev:api
pnpm dev:web
pnpm dev:worker
pnpm worker:once
pnpm typecheck
pnpm build
pnpm smoke:api
pnpm smoke:ui
```

Stop local infrastructure:

```bash
pnpm dev:infra:stop
```

Default local ports:

- Web: `127.0.0.1:21173`
- API: `127.0.0.1:21187`
- Python agent worker: `127.0.0.1:21110`
- PostgreSQL container: `127.0.0.1:21432`
- MinIO API/console: `127.0.0.1:21900` / `127.0.0.1:21901`

## AI Center

AI Center routes provider/model calls by business route:

- Config/status: `GET /api/ai-center/config`
- Text assistant: `POST /api/ai-center/assistant`
- Image generation queue: `POST /api/projects/:projectId/images/generate`
- Image batch queue: `POST /api/projects/:projectId/images/batches`
- Job status/results: `GET /api/generation-jobs/:jobId`
- Queue summary: `GET /api/projects/:projectId/queue/summary`

Local secrets are read at runtime from `AI_CENTER_SECRETS_FILE`, defaulting to `/home/z/Desktop/RDGCS/API-Key/OPENAI API KEY.md`. The `API-Key/` directory is ignored by git and must not be copied into logs or docs.

## Validation

No-cost smoke tests:

```bash
pnpm smoke:api
pnpm smoke:ui
```

Product validation:

```bash
pnpm validation:ai-artist-loop
pnpm validation:four-seasons-profile
```

Guarded paid-provider samples:

```bash
REAL_IMAGE_SAMPLE=true pnpm smoke:real-image
REAL_COMIC_SAMPLE=true pnpm smoke:real-comic
VALIDATION_FOUR_SEASONS=true pnpm validation:four-seasons
```

Maintenance scripts default to dry-run:

```bash
pnpm maintenance:purge-deleted-assets
pnpm maintenance:cleanup-smoke-pending
```

Set `PURGE_DELETED_ASSETS=true` or `CLEANUP_SMOKE_PENDING=true` only when you intend to perform the destructive cleanup.

## Handoff Notes

Before continuing development:

1. Read `project_context.md`.
2. Read `docs/tasks/待开发任务列表.md`.
3. Run `git status --short` and preserve unrelated local changes.
4. Prefer `pnpm typecheck`, `pnpm build`, and targeted smoke tests before pushing.
