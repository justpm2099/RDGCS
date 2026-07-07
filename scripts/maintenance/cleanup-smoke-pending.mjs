#!/usr/bin/env node

const apiUrl = (process.env.API_URL ?? "http://127.0.0.1:21187").replace(/\/$/, "");
const dryRun = process.env.CLEANUP_SMOKE_PENDING !== "true";
const olderThanMinutes = readNumber(process.env.CLEANUP_SMOKE_PENDING_OLDER_THAN_MINUTES, 30);
const limit = readNumber(process.env.CLEANUP_SMOKE_PENDING_LIMIT, 100);

const payload = {
  dryRun,
  olderThanMinutes,
  limit,
  ...(dryRun ? {} : { confirm: "CLEANUP_SMOKE_PENDING" })
};

const result = await post("/api/maintenance/jobs/cleanup-smoke-pending", payload);

console.log(
  JSON.stringify(
    {
      ok: true,
      apiUrl,
      dryRun,
      olderThanMinutes,
      limit,
      candidates: result.candidates,
      cleaned: result.cleaned,
      jobs: result.jobs.map((job) => ({
        id: job.id,
        projectId: job.projectId,
        batchId: job.batchId,
        status: job.status,
        scheduledAt: job.scheduledAt
      }))
    },
    null,
    2
  )
);

async function post(path, body) {
  const response = await fetch(`${apiUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(`POST ${path} failed: ${response.status} ${response.statusText}\n${text}`);
  }
  return payload;
}

function readNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
