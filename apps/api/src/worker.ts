import "./env";
import { closePool } from "./db";
import { processImageGenerationJob, processVideoGenerationJob } from "./generation-runner";
import { ensureDatabaseSchema } from "./migrations";
import { claimGenerationJobs, type GenerationJobDto } from "./repositories";

const workerId = process.env.GENERATION_WORKER_ID || `rdgcs-worker-${process.pid}`;
const concurrency = Number(process.env.GENERATION_WORKER_CONCURRENCY || 1);
const pollIntervalMs = Number(process.env.GENERATION_WORKER_POLL_INTERVAL_MS || 2500);
const lockSeconds = Number(process.env.GENERATION_WORKER_LOCK_SECONDS || 600);
const imageCooldownSeconds = Number(process.env.GENERATION_WORKER_IMAGE_COOLDOWN_SECONDS ?? 180);
const once = process.argv.includes("--once") || process.env.GENERATION_WORKER_ONCE === "true";
let stopping = false;

await ensureDatabaseSchema();

console.log(
  `RDGCS generation worker ${workerId} started (concurrency=${concurrency}, lockSeconds=${lockSeconds})`
);
logWorkerEvent("worker_started", {
  concurrency,
  lockSeconds,
  imageCooldownSeconds,
  pollIntervalMs,
  once
});

process.on("SIGINT", () => {
  stopping = true;
});

process.on("SIGTERM", () => {
  stopping = true;
});

try {
  do {
    const jobs = await claimGenerationJobs({
      workerId,
      limit: concurrency,
      lockSeconds,
      modalities: ["image", "video"]
    });

    if (jobs.length === 0) {
      if (once) break;
      await sleep(pollIntervalMs);
      continue;
    }

    await Promise.allSettled(jobs.map(processJob));
    if (!once && imageCooldownSeconds > 0 && jobs.some((job) => job.modality === "image")) {
      logWorkerEvent("image_cooldown_started", {
        seconds: imageCooldownSeconds
      });
      await sleep(imageCooldownSeconds * 1000);
    }
  } while (!stopping);
} finally {
  await closePool();
}

async function processJob(job: GenerationJobDto) {
  const startedAt = Date.now();
  try {
    console.log(`Processing generation job ${job.id} (${job.providerKey}/${job.modelKey})`);
    logWorkerEvent("job_started", {
      jobId: job.id,
      projectId: job.projectId,
      providerKey: job.providerKey,
      modelKey: job.modelKey,
      modality: job.modality,
      attemptCount: job.attemptCount,
      maxAttempts: job.maxAttempts
    });
    const result =
      job.modality === "video"
        ? await processVideoGenerationJob(job)
        : await processImageGenerationJob(job);
    console.log(
      `Completed generation job ${result.generationJob.id} with ${result.assets.length} asset(s)`
    );
    logWorkerEvent("job_completed", {
      jobId: result.generationJob.id,
      projectId: result.generationJob.projectId,
      providerKey: result.generationJob.providerKey,
      modelKey: result.generationJob.modelKey,
      modality: result.generationJob.modality,
      latencyMs: result.generationJob.latencyMs ?? Date.now() - startedAt,
      costEstimate: result.generationJob.costEstimate,
      resultAssetCount: result.assets.length
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown worker error";
    console.error(`Generation job ${job.id} failed: ${message}`);
    logWorkerEvent("job_failed", {
      jobId: job.id,
      projectId: job.projectId,
      providerKey: job.providerKey,
      modelKey: job.modelKey,
      modality: job.modality,
      latencyMs: Date.now() - startedAt,
      errorMessage: message
    });
  }
}

function logWorkerEvent(event: string, payload: Record<string, unknown>) {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      component: "generation-worker",
      workerId,
      event,
      ...payload
    })
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
