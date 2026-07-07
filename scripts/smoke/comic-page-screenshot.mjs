#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const webUrl = process.env.WEB_URL ?? "http://127.0.0.1:21173/";
const apiUrl = (process.env.API_URL ?? "http://127.0.0.1:21187").replace(/\/$/, "");
const chromeExecutable = process.env.CHROME_BIN ?? "/usr/bin/google-chrome";
const debugPort = Number(process.env.CHROME_DEBUG_PORT ?? 21215);
const debugBaseUrl = `http://127.0.0.1:${debugPort}`;
const runId = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
const outputDir = join(process.cwd(), "storage", "ui-baseline");
const userDataDir = mkdtemp();

let cdp = null;
let chrome = null;

class CdpClient {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (!message.id) return;
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
    });
  }

  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    return new CdpClient(socket);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    this.socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP command timed out: ${method}`));
      }, 15000);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        }
      });
    });
  }

  close() {
    this.socket.close();
  }
}

try {
  await assertRuntimeReady();
  const fixture = await createComicFixture();
  await openComicPage(fixture);
  mkdirSync(outputDir, { recursive: true });

  const desktopPath = join(outputDir, "comic-batch-desktop.png");
  await setViewport(1440, 960, 1);
  await waitForComicLayout();
  const desktopCheck = await layoutCheck();
  assert.equal(desktopCheck.hasHorizontalOverflow, false, "Desktop comic page has horizontal overflow.");
  await captureScreenshot(desktopPath);

  const narrowPath = join(outputDir, "comic-batch-narrow.png");
  await setViewport(390, 920, 2);
  await waitForComicLayout();
  await evaluate("document.querySelector('.batch-filter-bar')?.scrollIntoView({ block: 'start' })");
  await sleep(250);
  const narrowCheck = await layoutCheck();
  assert.equal(narrowCheck.hasHorizontalOverflow, false, "Narrow comic page has horizontal overflow.");
  await captureScreenshot(narrowPath);

  const report = {
    ok: true,
    webUrl,
    apiUrl,
    runId,
    projectId: fixture.project.id,
    promptArtifactId: fixture.promptArtifactId,
    completedBatchId: fixture.completedBatchId,
    cancelledBatchId: fixture.cancelledBatchId,
    screenshots: {
      desktop: desktopPath,
      narrow: narrowPath
    },
    checks: {
      desktop: desktopCheck,
      narrow: narrowCheck
    }
  };
  const reportPath = join(outputDir, "comic-batch-screenshot-report.json");
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ ...report, reportPath }, null, 2));
} finally {
  if (cdp) cdp.close();
  await stopChrome(chrome);
  await removeDirectory(userDataDir);
}

async function assertRuntimeReady() {
  const webHealth = await fetch(webUrl);
  assert.equal(webHealth.ok, true, `Web server is not reachable at ${webUrl}`);
  const health = await fetchJson(`${apiUrl}/health`);
  assert.equal(health.ok, true, "API health failed.");
  const db = await fetchJson(`${apiUrl}/health/db`);
  assert.equal(db.ok, true, "DB health failed.");
}

async function createComicFixture() {
  const project = await fetchJson(`${apiUrl}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "image",
      title: `Comic Screenshot ${runId}`,
      description: "漫画页面截图和窄屏检查 fixture。",
      metadata: { smoke: true, runId, source: "comic-page-screenshot" }
    })
  });

  const tagSet = await fetchJson(`${apiUrl}/api/projects/${project.id}/tag-sets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: `Comic screenshot tags ${runId}`,
      tags: {
        subject: ["cyberpunk courier", "glowing phone"],
        style: ["cinematic comic", "sequential panels"],
        scene: ["rainy neon street"],
        mood: ["quiet tension"],
        composition: ["readable comic panels"],
        color: ["teal", "magenta", "warm amber"]
      },
      missingFields: [],
      confirmedByUser: false
    })
  });
  const confirmedTagSet = await fetchJson(`${apiUrl}/api/tag-sets/${tagSet.id}/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirmationSummary: "截图 fixture 标签确认。" })
  });
  const compiled = await fetchJson(`${apiUrl}/api/projects/${project.id}/prompts/compile-image`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tagSetId: confirmedTagSet.id,
      title: `Comic screenshot base prompt ${runId}`
    })
  });

  const payload = {
    basePromptArtifactId: compiled.promptArtifact.id,
    name: `Comic Screenshot Completed ${runId}`,
    storyline:
      "Mira finds an old glowing phone. A stranger appears in tomorrow's memory. Mira chooses to change the scene.",
    panelCount: 6,
    character: {
      name: "Mira",
      description: "A calm young courier with short black hair and a translucent raincoat.",
      visualTraits: ["short black hair", "bright amber eyes", "subtle cheek scar"],
      wardrobe: ["transparent raincoat", "black messenger bag", "white sneakers"],
      colorPalette: ["teal", "magenta", "warm amber"],
      consistencyNotes: ["same hairstyle in every panel", "same raincoat and bag"]
    },
    route: "image",
    mode: "draft",
    quality: "low",
    size: "1024x1024",
    priority: 100,
    maxAttempts: 1,
    metadata: { smoke: true, runId }
  };

  const preview = await fetchJson(`${apiUrl}/api/projects/${project.id}/images/comic-storyboard/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const completed = await fetchJson(`${apiUrl}/api/projects/${project.id}/images/comic-batches`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, panels: preview.storyboard })
  });
  await runMockWorkerUntilBatchCompleted(completed.batch.id, 6);

  const cancelledPreview = await fetchJson(`${apiUrl}/api/projects/${project.id}/images/comic-storyboard/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, name: `Comic Screenshot Cancelled ${runId}`, panelCount: 3 })
  });
  const cancelled = await fetchJson(`${apiUrl}/api/projects/${project.id}/images/comic-batches`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      name: `Comic Screenshot Cancelled ${runId}`,
      panelCount: 3,
      panels: cancelledPreview.storyboard
    })
  });
  await fetchJson(`${apiUrl}/api/generation-batches/${cancelled.batch.id}/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({})
  });

  return {
    project,
    promptArtifactId: compiled.promptArtifact.id,
    completedBatchId: completed.batch.id,
    cancelledBatchId: cancelled.batch.id
  };
}

async function openComicPage(fixture) {
  chrome = spawn(
    chromeExecutable,
    [
      "--headless=new",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--no-sandbox",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-allow-origins=*",
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      "about:blank"
    ],
    { stdio: ["ignore", "ignore", "ignore"] }
  );

  await waitFor(async () => {
    try {
      const version = await fetchJson(`${debugBaseUrl}/json/version`);
      return Boolean(version.webSocketDebuggerUrl);
    } catch {
      return false;
    }
  }, "Chrome DevTools endpoint");

  const target = await fetchJson(`${debugBaseUrl}/json/new?${encodeURIComponent("about:blank")}`, { method: "PUT" });
  cdp = await CdpClient.connect(target.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await setViewport(1440, 960, 1);
  await cdp.send("Page.navigate", { url: webUrl });
  await waitFor(async () => (await evaluate("document.readyState")) === "complete", "page load");

  const seed = buildWorkbenchSeed(fixture.project);
  await evaluate(`localStorage.setItem('rdgcsWorkbenchSeed', ${JSON.stringify(JSON.stringify(seed))})`);
  await cdp.send("Page.navigate", { url: webUrl });
  await waitFor(async () => (await snapshot()).body.includes("图片生成流程"), "seeded workspace");
  assert.equal(await clickButton("刷新"), true, "Could not refresh project history.");
  assert.equal(await clickNav("Prompt 版本"), true, "Could not open Prompt Version view.");
  await waitFor(async () => evaluate("Boolean(document.querySelector('.history-select'))"), "prompt history");
  await evaluate("document.querySelector('.history-select')?.click()");
  assert.equal(await clickNav("漫画套图"), true, "Could not open Comic view.");
  await waitFor(async () => (await snapshot()).body.includes("Comic Screenshot Completed"), "comic fixture visible");
}

async function setViewport(width, height, deviceScaleFactor) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor,
    mobile: width < 600
  });
}

async function waitForComicLayout() {
  await waitFor(async () => {
    const result = await evaluate(`(() => ({
      ready: Boolean(document.querySelector('.comic-workspace') && document.querySelector('.batch-filter-bar')),
      cards: document.querySelectorAll('.panel-asset-card').length
    }))()`);
    return result.ready && result.cards > 0;
  }, "comic layout");
}

async function layoutCheck() {
  return evaluate(`(() => {
    const selectors = ['.app-shell', '.comic-workspace', '.comic-workspace-grid', '.batch-filter-bar', '.batch-asset-group', '.panel-asset-card'];
    const viewportWidth = window.innerWidth;
    const overflowing = [];
    for (const selector of selectors) {
      for (const element of document.querySelectorAll(selector)) {
        const rect = element.getBoundingClientRect();
        if (rect.width > 0 && rect.right > viewportWidth + 2) {
          overflowing.push({ selector, right: Math.round(rect.right), viewportWidth });
        }
      }
    }
    return {
      viewportWidth,
      bodyScrollWidth: document.body.scrollWidth,
      hasHorizontalOverflow: overflowing.length > 0 || document.body.scrollWidth > viewportWidth + 2,
      overflowing: overflowing.slice(0, 8),
      panelCardCount: document.querySelectorAll('.panel-asset-card').length,
      filterBarVisible: Boolean(document.querySelector('.batch-filter-bar'))
    };
  })()`);
}

async function captureScreenshot(path) {
  const result = await cdp.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false
  });
  writeFileSync(path, Buffer.from(result.data, "base64"));
}

async function runMockWorkerUntilBatchCompleted(batchId, expectedJobs) {
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const worker = spawnSync("pnpm", ["worker:once"], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: {
        ...process.env,
        AI_IMAGE_GENERATION_MOCK: "true",
        GENERATION_WORKER_CONCURRENCY: "8",
        GENERATION_WORKER_ID: `comic-screenshot-${runId}-${attempt}`
      }
    });
    if (worker.status !== 0) {
      throw new Error(`Mock worker failed:\n${worker.stdout}\n${worker.stderr}`);
    }
    const batch = await fetchJson(`${apiUrl}/api/generation-batches/${batchId}`);
    if (batch.jobs.length === expectedJobs && batch.jobs.every((job) => job.status === "completed")) return;
    await sleep(250);
  }
  throw new Error(`Batch did not complete: ${batchId}`);
}

function buildWorkbenchSeed(project) {
  const tagDraft = {
    subject: ["cyberpunk courier", "glowing phone"],
    style: ["cinematic comic"],
    scene: ["rainy neon street"],
    mood: ["quiet tension"],
    composition: ["readable comic panels"]
  };

  return {
    project: {
      id: project.id,
      type: project.type,
      title: project.title
    },
    analysis: {
      content_type: "image",
      user_goal: "漫画页面截图验收 fixture。",
      intent_summary: "赛博朋克快递员在雨夜发现发光旧手机的漫画套图。",
      known_fields: Object.keys(tagDraft),
      missing_fields: [],
      suggested_tags: tagDraft,
      suggested_questions: [],
      confidence: 0.9
    },
    tagDraft
  };
}

async function clickNav(label) {
  return evaluate(`((label) => {
    const buttons = Array.from(document.querySelectorAll('nav[aria-label="主导航"] button'));
    const button = buttons.find((item) => item.innerText.includes(label));
    if (!button) return false;
    button.click();
    return true;
  })(${JSON.stringify(label)})`);
}

async function clickButton(label) {
  return evaluate(`((label) => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const button = buttons.find((item) => item.innerText.includes(label) && !item.disabled);
    if (!button) return false;
    button.click();
    return true;
  })(${JSON.stringify(label)})`);
}

async function snapshot() {
  return evaluate(`(() => ({ body: document.body?.innerText ?? '' }))()`);
}

async function evaluate(expression) {
  const response = await cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.text || "Runtime evaluation failed.");
  }
  return response.result.value;
}

async function fetchJson(url, init) {
  const response = await fetch(url, init);
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}: ${text}`);
  }
  return text ? JSON.parse(text) : null;
}

async function waitFor(check, label, timeoutMs = 15000, intervalMs = 250) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await check()) return;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out waiting for ${label}.`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function stopChrome(processHandle) {
  if (!processHandle || processHandle.exitCode !== null) return;
  processHandle.kill("SIGTERM");
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (processHandle.exitCode === null) processHandle.kill("SIGKILL");
      resolve();
    }, 1500);
    processHandle.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function removeDirectory(path) {
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      rmSync(path, { recursive: true, force: true });
      return;
    } catch (error) {
      if (attempt === 5) throw error;
      await sleep(200);
    }
  }
}

function mkdtemp() {
  return join(tmpdir(), `rdgcs-comic-screenshot-${process.pid}-${Date.now()}`);
}
