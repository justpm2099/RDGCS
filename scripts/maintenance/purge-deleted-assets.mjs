#!/usr/bin/env node

const apiUrl = (process.env.API_URL ?? "http://127.0.0.1:21187").replace(/\/$/, "");
const dryRun = process.env.PURGE_DELETED_ASSETS !== "true";
const olderThanDays = readNumber(process.env.PURGE_DELETED_ASSETS_OLDER_THAN_DAYS, 0);
const limit = readNumber(process.env.PURGE_DELETED_ASSETS_LIMIT, 100);

const payload = {
  dryRun,
  olderThanDays,
  limit,
  ...(dryRun ? {} : { confirm: "PURGE_DELETED_ASSETS" })
};

const result = await post("/api/maintenance/assets/purge-deleted", payload);

console.log(
  JSON.stringify(
    {
      ok: true,
      apiUrl,
      dryRun,
      olderThanDays,
      limit,
      candidates: result.candidates,
      purged: result.purged,
      skipped: result.skipped,
      items: result.items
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
