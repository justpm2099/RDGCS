#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const webUrl = process.env.WEB_URL ?? "http://127.0.0.1:21173/";
const apiUrl = (process.env.API_URL ?? "http://127.0.0.1:21187").replace(/\/$/, "");
const chromeExecutable = process.env.CHROME_BIN ?? "/usr/bin/google-chrome";
const debugPort = Number(process.env.CHROME_DEBUG_PORT ?? 21214);
const debugBaseUrl = `http://127.0.0.1:${debugPort}`;
const runId = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);

const views = [
  { label: "图片生成", expectedText: "图片生成流程" },
  { label: "漫画套图", expectedText: "Storyboard" },
  { label: "视频镜头", expectedText: "视频镜头列表" },
  { label: "短剧拆解", expectedText: "Production Bible" },
  { label: "草稿箱", expectedText: "草稿箱" },
  { label: "资产库", expectedText: "资产库" },
  { label: "Prompt 版本", expectedText: "Prompt 版本" },
  { label: "任务列表", expectedText: "生成任务队列" },
  { label: "角色库", expectedText: "角色库" },
  { label: "素材库", expectedText: "素材库" },
  { label: "模板库", expectedText: "模板库" },
  { label: "AI Center", expectedText: "模型路由" }
];

const userDataDir = mkdtempSync(join(tmpdir(), "rdgcs-chrome-smoke-"));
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
      if (message.error) {
        pending.reject(new Error(message.error.message));
      } else {
        pending.resolve(message.result);
      }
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
    const payload = JSON.stringify({ id, method, params });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP command timed out: ${method}`));
      }, 10000);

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

      this.socket.send(payload);
    });
  }

  close() {
    this.socket.close();
  }
}

try {
  const health = await fetch(webUrl);
  assert.equal(health.ok, true, `Web server is not reachable at ${webUrl}`);
  await fetchJson(`${apiUrl}/health`);
  await fetchJson(`${apiUrl}/health/db`);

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
    { stdio: ["ignore", "ignore", "pipe"] }
  );

  let chromeStderr = "";
  chrome.stderr.on("data", (chunk) => {
    chromeStderr += chunk.toString();
  });

  await waitFor(
    async () => {
      try {
        const version = await fetchJson(`${debugBaseUrl}/json/version`);
        return Boolean(version.webSocketDebuggerUrl);
      } catch {
        return false;
      }
    },
    "Chrome DevTools endpoint",
    10000
  );

  const target = await fetchJson(`${debugBaseUrl}/json/new?${encodeURIComponent("about:blank")}`, {
    method: "PUT"
  });
  cdp = await CdpClient.connect(target.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Page.navigate", { url: webUrl });

  await waitFor(async () => (await evaluate(cdp, "document.readyState")) === "complete", "page load");
  await waitFor(async () => (await snapshot()).body.includes("创作意图编译器"), "React app render");

  const firstSnapshot = await snapshot();
  assert.equal(firstSnapshot.title, "RDGCS");
  assert.ok(firstSnapshot.navCount >= 10, `Expected at least 10 nav items, got ${firstSnapshot.navCount}`);
  assert.ok(firstSnapshot.body.includes("开始或继续项目"), "Dashboard did not render expected content.");

  const projectWizardSmoke = await runProjectWizardSmoke();
  const projectLibrarySmoke = await runProjectLibrarySmoke(projectWizardSmoke);
  const manualProjectCreationSmoke = await runManualProjectCreationSmoke();

  const visited = [];
  for (const view of views) {
    const clicked = await clickNav(view.label);
    assert.equal(clicked, true, `Could not click nav item: ${view.label}`);
    await waitFor(async () => (await snapshot()).body.includes(view.expectedText), view.label);
    visited.push(view.label);
  }

  const aiCenterSmoke = await runAiCenterSmoke();
  const videoPromptUiSmoke = await runVideoPromptUiSmoke();
  const shortDramaUiSmoke = await runShortDramaUiSmoke();
  const drawerSmoke = await runTagDrawerSmoke();
  const characterLibrarySmoke = await runCharacterLibrarySmoke(drawerSmoke);
  const contentLibrarySmoke = await runContentLibrarySmoke();
  const templateLibrarySmoke = await runTemplateLibrarySmoke(drawerSmoke);
  const promptEditSmoke = await runPromptEditSmoke(drawerSmoke);
  const promptComparisonAdoptSmoke = await runPromptComparisonAdoptSmoke(promptEditSmoke);
  const draftSourceSmoke = await runDraftSourceSmoke(drawerSmoke);
  const failedImageJobSmoke = await runFailedImageJobSmoke(drawerSmoke);
  const comicStoryboardSmoke = await runComicStoryboardSmoke(drawerSmoke);
  const { project: _project, ...drawerSmokeSummary } = drawerSmoke;

  console.log(
    JSON.stringify(
      {
        ok: true,
        webUrl,
        apiUrl,
        navCount: firstSnapshot.navCount,
        projectWizardSmoke,
        manualProjectCreationSmoke,
        projectLibrarySmoke,
        visited,
        aiCenterSmoke,
        videoPromptUiSmoke,
        shortDramaUiSmoke,
        drawerSmoke: drawerSmokeSummary,
        characterLibrarySmoke,
        contentLibrarySmoke,
        templateLibrarySmoke,
        promptEditSmoke,
        promptComparisonAdoptSmoke,
        draftSourceSmoke,
        failedImageJobSmoke,
        comicStoryboardSmoke
      },
      null,
      2
    )
  );

  void chromeStderr;
} finally {
  if (cdp) cdp.close();
  await stopChrome(chrome);
  await removeDirectory(userDataDir);
}

async function snapshot() {
  return evaluate(
    cdp,
    `(() => ({
      title: document.title,
      body: document.body ? document.body.innerText : "",
      navCount: document.querySelectorAll('nav[aria-label="主导航"] button').length
    }))()`
  );
}

async function clickNav(label) {
  return evaluate(
    cdp,
    `((label) => {
      const buttons = Array.from(document.querySelectorAll('nav[aria-label="主导航"] button'));
      const button = buttons.find((item) => item.innerText.includes(label));
      if (!button) return false;
      button.click();
      return true;
    })(${JSON.stringify(label)})`
  );
}

async function clickButton(label) {
  return evaluate(
    cdp,
    `((label) => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const button = buttons.find((item) => item.innerText.includes(label) && !item.disabled);
      if (!button) return false;
      button.click();
      return true;
    })(${JSON.stringify(label)})`
  );
}

async function setInputByPlaceholder(placeholder, value) {
  return evaluate(
    cdp,
    `((placeholder, value) => {
      const input = Array.from(document.querySelectorAll('input')).find((item) =>
        item.placeholder.includes(placeholder)
      );
      if (!input) return false;
      input.focus();
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })(${JSON.stringify(placeholder)}, ${JSON.stringify(value)})`
  );
}

async function hasEnabledButton(label) {
  return evaluate(
    cdp,
    `((label) => {
      const buttons = Array.from(document.querySelectorAll('button'));
      return buttons.some((item) => item.innerText.includes(label) && !item.disabled);
    })(${JSON.stringify(label)})`
  );
}

async function hasModal() {
  return evaluate(cdp, "Boolean(document.querySelector('.modal-panel'))");
}

async function readModalText() {
  return evaluate(cdp, "document.querySelector('.modal-panel')?.innerText ?? ''");
}

async function clickDrawerButton(label) {
  return evaluate(
    cdp,
    `((label) => {
      const buttons = Array.from(document.querySelectorAll('.drawer-panel button'));
      const button = buttons.find((item) => item.innerText.includes(label) && !item.disabled);
      if (!button) return false;
      button.click();
      return true;
    })(${JSON.stringify(label)})`
  );
}

async function clickModalButton(label) {
  const rect = await evaluate(
    cdp,
    `((label) => {
      const buttons = Array.from(document.querySelectorAll('.modal-panel button'));
      const button =
        buttons.find((item) => item.innerText.trim() === label && !item.disabled) ??
        buttons.find((item) => item.innerText.includes(label) && !item.disabled);
      if (!button) return null;
      const rect = button.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, text: button.innerText };
    })(${JSON.stringify(label)})`
  );
  if (!rect) return false;
  if (process.env.SMOKE_DEBUG === "true") {
    console.error(`clickModalButton ${label}: ${JSON.stringify(rect)}`);
  }
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: rect.x,
    y: rect.y,
    button: "left",
    clickCount: 1
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: rect.x,
    y: rect.y,
    button: "left",
    clickCount: 1
  });
  return true;
}

async function clickModalButtonDirect(label) {
  return evaluate(
    cdp,
    `((label) => {
      const buttons = Array.from(document.querySelectorAll('.modal-panel button'));
      const button =
        buttons.find((item) => item.innerText.trim() === label && !item.disabled) ??
        buttons.find((item) => item.innerText.includes(label) && !item.disabled);
      if (!button) return false;
      button.click();
      return true;
    })(${JSON.stringify(label)})`
  );
}

async function clickModalContentApplyButton() {
  return evaluate(
    cdp,
    `(() => {
      const button = document.querySelector('.modal-panel .content-apply-item button');
      if (!button || button.disabled) return false;
      button.click();
      return true;
    })()`
  );
}

async function modalDebugSnapshot() {
  return evaluate(
    cdp,
    `(() => {
      const panel = document.querySelector('.modal-panel');
      return {
        text: panel?.innerText ?? "",
        applyItems: document.querySelectorAll('.modal-panel .content-apply-item').length,
        buttons: Array.from(document.querySelectorAll('.modal-panel button')).map((button) => button.innerText)
      };
    })()`
  );
}

async function hasEnabledDrawerButton(label) {
  return evaluate(
    cdp,
    `((label) => {
      const buttons = Array.from(document.querySelectorAll('.drawer-panel button'));
      return buttons.some((item) => item.innerText.includes(label) && !item.disabled);
    })(${JSON.stringify(label)})`
  );
}

async function clickViewerButton(label) {
  return evaluate(
    cdp,
    `((label) => {
      const buttons = Array.from(document.querySelectorAll('.image-viewer-panel button'));
      const button = buttons.find((item) =>
        (item.innerText.includes(label) || item.getAttribute('aria-label')?.includes(label)) && !item.disabled
      );
      if (!button) return false;
      button.click();
      return true;
    })(${JSON.stringify(label)})`
  );
}

async function clickInactiveHistoryAction(label) {
  return evaluate(
    cdp,
    `((label) => {
      const items = Array.from(document.querySelectorAll('.history-item:not(.active)'));
      for (const item of items) {
        const button = Array.from(item.querySelectorAll('button')).find((candidate) =>
          candidate.innerText.includes(label)
        );
        if (button) {
          button.click();
          return true;
        }
      }
      return false;
    })(${JSON.stringify(label)})`
  );
}

async function clickFirstHistorySelect() {
  return evaluate(
    cdp,
    `(() => {
      const button = document.querySelector('.history-select');
      if (!button) return false;
      button.click();
      return true;
    })()`
  );
}

async function clickFirstPanelDetail() {
  return evaluate(
    cdp,
    `(() => {
      const buttons = Array.from(document.querySelectorAll('.panel-asset-card button'));
      const button = buttons.find((item) => item.innerText.includes('详情'));
      if (!button) return false;
      button.click();
      return true;
    })()`
  );
}

async function clickFirstJobDetail() {
  return evaluate(
    cdp,
    `(() => {
      const rows = Array.from(document.querySelectorAll('.job-item'));
      for (const row of rows) {
        const button = Array.from(row.querySelectorAll('button')).find((item) =>
          item.innerText.includes('详情') && !item.disabled
        );
        if (button) {
          button.click();
          return true;
        }
      }
      return false;
    })()`
  );
}

async function clickProjectRowAction(projectTitle, actionLabel) {
  const rect = await evaluate(
    cdp,
    `((projectTitle, actionLabel) => {
      const rows = Array.from(document.querySelectorAll('.project-list-item'));
      const row = rows.find((item) => item.innerText.includes(projectTitle));
      if (!row) return null;
      row.scrollIntoView({ block: 'center' });
      const button = Array.from(row.querySelectorAll('button')).find((item) =>
        item.innerText.trim() === actionLabel && !item.disabled
      );
      if (!button) {
        if (${process.env.SMOKE_DEBUG === "true"}) console.error(row.innerText);
        return null;
      }
      const rect = button.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    })(${JSON.stringify(projectTitle)}, ${JSON.stringify(actionLabel)})`
  );
  if (!rect) return false;
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: rect.x,
    y: rect.y,
    button: "left",
    clickCount: 1
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: rect.x,
    y: rect.y,
    button: "left",
    clickCount: 1
  });
  return true;
}

async function hasProjectRow(projectTitle) {
  return evaluate(
    cdp,
    `((projectTitle) =>
      Array.from(document.querySelectorAll('.project-list-item')).some((item) => item.innerText.includes(projectTitle))
    )(${JSON.stringify(projectTitle)})`
  );
}

async function readProjectRowText(projectTitle) {
  return evaluate(
    cdp,
    `((projectTitle) => {
      const rows = Array.from(document.querySelectorAll('.project-list-item'));
      const row = rows.find((item) => item.innerText.includes(projectTitle));
      if (!row) return null;
      return {
        text: row.innerText,
        buttons: Array.from(row.querySelectorAll('button')).map((button) => ({
          text: button.innerText,
          disabled: button.disabled
        }))
      };
    })(${JSON.stringify(projectTitle)})`
  );
}

async function runProjectWizardSmoke() {
  const title = `Wizard Smoke ${runId}`;
  const description = "Chrome UI smoke project created through the new project wizard.";
  const rawInput = "创建一个本地验收用图片项目：赛博朋克雨夜少女，竖屏封面，霓虹雨滴，主体清晰。";

  assert.equal(await clickButton("新建项目"), true, "Could not open project wizard.");
  await waitFor(async () => (await snapshot()).body.includes("创建方式"), "project wizard method step");

  assert.equal(await clickModalButton("下一步"), true, "Could not continue to project type step.");
  await waitFor(async () => (await snapshot()).body.includes("适合单图"), "project wizard type step");

  assert.equal(await clickModalButton("图片项目"), true, "Could not select image project type.");
  await delay(100);
  assert.equal(await clickModalButton("下一步"), true, "Could not continue to project profile step.");
  await waitFor(async () => (await snapshot()).body.includes("作品定位"), "project wizard creative profile step");

  assert.equal(await clickModalButton("插画作品"), true, "Could not select creative profile preset.");
  await delay(100);
  assert.equal(await clickModalButton("下一步"), true, "Could not continue to project content step.");
  await waitFor(async () => (await snapshot()).body.includes("自然语言需求"), "project wizard content step");

  assert.equal(await setFieldValueByIndex(".project-wizard input", 0, title, "input"), true, "Could not fill wizard title.");
  assert.equal(
    await setFieldValueByIndex(".project-wizard input", 1, description, "input"),
    true,
    "Could not fill wizard description."
  );
  assert.equal(
    await setFieldValueByIndex(".project-wizard textarea", 0, rawInput, "input"),
    true,
    "Could not fill wizard initial content."
  );

  await delay(100);
  assert.equal(await clickModalButton("下一步"), true, "Could not continue to project review step.");
  await waitFor(async () => (await snapshot()).body.includes("确认创建"), "project wizard review step");
  assert.equal(await clickModalButton("创建项目"), true, "Could not create project from wizard.");
  await waitFor(async () => (await snapshot()).body.includes("图片生成流程"), "wizard created image project workspace", 30000);
  await waitFor(async () => (await snapshot()).body.includes(title), "wizard created project title", 30000);

  const projects = await fetchJson(`${apiUrl}/api/projects`);
  const created = projects.items.find((item) => item.title === title);
  assert.ok(created, "Project created through wizard was not returned by project list.");
  assert.equal(created.type, "image", "Wizard project type should be image.");
  assert.equal(
    created.metadata?.creativeProfile?.usage,
    "illustration",
    "Wizard project creative profile was not persisted."
  );

  return {
    projectId: created.id,
    title: created.title,
    type: created.type,
    creativeUsage: created.metadata.creativeProfile.usage
  };
}

async function runManualProjectCreationSmoke() {
  const title = `Manual Wizard Smoke ${runId}`;
  const description = "Chrome UI smoke project created through manual wizard mode.";
  const rawInput = "手动创建图片项目，后续再补充标签和 Prompt。";

  assert.equal(await clickNav("项目库"), true, "Could not open project library before manual creation.");
  await waitFor(async () => (await snapshot()).body.includes("项目库"), "project library before manual creation");
  assert.equal(await clickButton("新建项目"), true, "Could not open project wizard for manual creation.");
  await waitFor(async () => (await snapshot()).body.includes("创建方式"), "manual wizard method step");
  await delay(150);
  assert.equal(await clickModalButtonDirect("手动创建"), true, "Could not select manual project creation.");
  await delay(100);
  assert.equal(await clickModalButtonDirect("下一步"), true, "Could not continue to manual project type step.");
  if (process.env.SMOKE_DEBUG === "true") {
    await delay(500);
    console.error(`manual after next:\n${await readModalText()}`);
  }
  await waitFor(async () => (await snapshot()).body.includes("适合单图"), "manual wizard type step");
  assert.equal(await clickModalButtonDirect("下一步"), true, "Could not continue to manual profile step.");
  await waitFor(async () => (await snapshot()).body.includes("目标受众"), "manual wizard profile step");
  assert.equal(await clickModalButtonDirect("下一步"), true, "Could not continue to manual content step.");
  await waitFor(async () => (await snapshot()).body.includes("项目标题"), "manual wizard content step");

  assert.equal(await setFieldValueByIndex(".project-wizard input", 0, title, "input"), true, "Could not fill manual title.");
  assert.equal(
    await setFieldValueByIndex(".project-wizard input", 1, description, "input"),
    true,
    "Could not fill manual description."
  );
  assert.equal(
    await setFieldValueByIndex(".project-wizard textarea", 0, rawInput, "input"),
    true,
    "Could not fill manual initial content."
  );
  assert.equal(await clickModalButtonDirect("下一步"), true, "Could not continue to manual review step.");
  await waitFor(async () => (await snapshot()).body.includes("确认创建"), "manual wizard review step");

  const startedAt = Date.now();
  assert.equal(await clickModalButtonDirect("创建项目"), true, "Could not create manual project.");
  await waitFor(async () => !(await hasModal()), "manual project modal closed", 3000);
  await waitFor(async () => (await snapshot()).body.includes(title), "manual project title visible", 5000);
  const elapsedMs = Date.now() - startedAt;
  assert.ok(elapsedMs < 5000, `Manual project creation should not wait for AI intent timeout, took ${elapsedMs}ms.`);

  const projects = await fetchJson(`${apiUrl}/api/projects`);
  const created = projects.items.find((item) => item.title === title);
  assert.ok(created, "Manual project was not returned by project list.");
  assert.equal(created.metadata?.creationMode, "manual", "Manual project creation mode was not persisted.");
  assert.equal(created.metadata?.creativeProfile?.usage, "commercial_poster", "Manual project profile was not persisted.");

  return {
    projectId: created.id,
    title: created.title,
    elapsedMs,
    creationMode: created.metadata.creationMode,
    creativeUsage: created.metadata.creativeProfile.usage
  };
}

async function runProjectLibrarySmoke(projectWizardSmoke) {
  const editedTitle = `Wizard Smoke Edited ${runId}`;
  const editedDescription = `Edited from project library ${runId}`;

  assert.equal(await clickNav("项目库"), true, "Could not open project library.");
  await waitFor(async () => (await snapshot()).body.includes("统一查看、打开和编辑所有创作项目"), "project library view");
  await waitFor(async () => await hasProjectRow(projectWizardSmoke.title), "wizard project visible in library");

  assert.equal(await clickProjectRowAction(projectWizardSmoke.title, "编辑"), true, "Could not edit wizard project from library.");
  await waitFor(async () => (await snapshot()).body.includes("修改项目基础信息"), "project edit modal");
  assert.equal(await setFieldValueByIndex(".project-edit-form input", 0, editedTitle, "input"), true, "Could not edit project title.");
  assert.equal(
    await setFieldValueByIndex(".project-edit-form textarea", 0, editedDescription, "input"),
    true,
    "Could not edit project description."
  );
  assert.equal(
    await setSelectValueByIndex(".project-edit-form select", 1, "video_cover"),
    true,
    "Could not edit project creative profile usage."
  );
  assert.equal(
    await setFieldValueByIndex(".project-edit-form input", 1, `短视频封面受众 ${runId}`, "input"),
    true,
    "Could not edit project creative profile audience."
  );
  assert.equal(await clickModalButtonDirect("保存项目"), true, "Could not save project edit.");
  await waitFor(async () => (await snapshot()).body.includes(editedTitle), "edited project title visible");

  const updated = await fetchJson(`${apiUrl}/api/projects/${projectWizardSmoke.projectId}`);
  assert.equal(updated.title, editedTitle, "Project edit title was not persisted.");
  assert.equal(updated.description, editedDescription, "Project edit description was not persisted.");
  assert.equal(updated.metadata?.creativeProfile?.usage, "video_cover", "Project creative profile usage was not persisted.");
  assert.equal(
    updated.metadata?.creativeProfile?.audience,
    `短视频封面受众 ${runId}`,
    "Project creative profile audience was not persisted."
  );

  assert.equal(await clickProjectRowAction(editedTitle, "打开"), true, "Could not open edited project from library.");
  if (process.env.SMOKE_DEBUG === "true") {
    await delay(500);
    console.error((await snapshot()).body.slice(-1200));
  }
  await waitFor(
    async () => (await snapshot()).body.includes("当前项目已进入内容管理工作台"),
    "opened edited project dashboard"
  );
  await waitFor(async () => (await snapshot()).body.includes(editedTitle), "opened edited project title");

  assert.equal(await clickNav("图片生成"), true, "Could not open image workspace for creative matrix.");
  await waitFor(async () => (await snapshot()).body.includes("创作细节矩阵"), "creative detail matrix panel");
  const matrixSubject = `矩阵主体 ${runId}`;
  assert.equal(
    await setFieldValueByIndex(".creative-detail-field-grid textarea", 0, matrixSubject, "input"),
    true,
    "Could not edit creative detail matrix subject."
  );
  assert.equal(await clickButton("保存矩阵"), true, "Could not save creative detail matrix.");
  await waitFor(async () => (await snapshot()).body.includes("创作细节矩阵已保存"), "creative detail matrix saved");
  const matrixUpdated = await fetchJson(`${apiUrl}/api/projects/${projectWizardSmoke.projectId}`);
  assert.equal(
    matrixUpdated.metadata?.creativeDetailMatrix?.subject?.identity?.[0],
    matrixSubject,
    "Creative detail matrix subject was not persisted."
  );

  return {
    projectId: updated.id,
    title: updated.title,
    description: updated.description,
    matrixSubject
  };
}

async function clickTemplateCardAction(templateName, actionLabel) {
  return evaluate(
    cdp,
    `((templateName, actionLabel) => {
      const cards = Array.from(document.querySelectorAll('.library-card'));
      const card = cards.find((item) => item.innerText.includes(templateName));
      if (!card) return false;
      const button = Array.from(card.querySelectorAll('button')).find((item) =>
        item.innerText.includes(actionLabel) && !item.disabled
      );
      if (!button) return false;
      button.click();
      return true;
    })(${JSON.stringify(templateName)}, ${JSON.stringify(actionLabel)})`
  );
}

async function countPanelAssetCards() {
  return evaluate(cdp, `document.querySelectorAll('.panel-asset-card').length`);
}

async function setFirstTagInput(value) {
  return setFieldValue(".tag-editor input", value, "input");
}

async function setFieldValue(selector, value, eventName) {
  return evaluate(
    cdp,
    `((selector, value, eventName) => {
      const input = document.querySelector(selector);
      if (!input) return false;
      const prototype = input instanceof HTMLTextAreaElement
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
      setter?.call(input, value);
      input.dispatchEvent(new Event(eventName, { bubbles: true }));
      return true;
    })(${JSON.stringify(selector)}, ${JSON.stringify(value)}, ${JSON.stringify(eventName)})`
  );
}

async function setFieldValueByIndex(selector, index, value, eventName) {
  return evaluate(
    cdp,
    `((selector, index, value, eventName) => {
      const input = Array.from(document.querySelectorAll(selector))[index];
      if (!input) return false;
      const prototype = input instanceof HTMLTextAreaElement
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
      setter?.call(input, value);
      input.dispatchEvent(new Event(eventName, { bubbles: true }));
      return true;
    })(${JSON.stringify(selector)}, ${JSON.stringify(index)}, ${JSON.stringify(value)}, ${JSON.stringify(eventName)})`
  );
}

async function getFieldValueByIndex(selector, index) {
  return evaluate(
    cdp,
    `((selector, index) => {
      const input = Array.from(document.querySelectorAll(selector))[index];
      return input && 'value' in input ? input.value : null;
    })(${JSON.stringify(selector)}, ${JSON.stringify(index)})`
  );
}

async function setSelectValueByIndex(selector, index, value) {
  return evaluate(
    cdp,
    `((selector, index, value) => {
      const select = Array.from(document.querySelectorAll(selector))[index];
      if (!(select instanceof HTMLSelectElement)) return false;
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })(${JSON.stringify(selector)}, ${JSON.stringify(index)}, ${JSON.stringify(value)})`
  );
}

async function runTagDrawerSmoke() {
  const project = await createSmokeProject();
  const seed = buildWorkbenchSeed(project);

  await evaluate(
    cdp,
    `localStorage.setItem('rdgcsWorkbenchSeed', ${JSON.stringify(JSON.stringify(seed))})`
  );
  await cdp.send("Page.navigate", { url: webUrl });
  await waitFor(async () => (await snapshot()).body.includes("图片生成流程"), "seeded image workspace");
  await waitFor(async () => (await snapshot()).body.includes(project.title), "seeded project title");

  assert.equal(await clickButton("编辑标签"), true, "Could not open TagConfirmDrawer.");
  await waitFor(async () => (await snapshot()).body.includes("标签草稿"), "tag drawer open");

  assert.equal(await setFirstTagInput("cinematic comic, smoke edited style"), true, "Could not edit tag input.");
  await waitFor(async () => (await snapshot()).body.includes("素材套用"), "tag content picker rendered");
  await waitFor(async () => (await snapshot()).body.includes("可套用素材"), "tag content picker loaded");
  assert.equal(await setInputByPlaceholder("搜索场景、服装", "霓虹雨街"), true, "Could not search content assets in tag drawer.");
  await waitFor(async () => (await snapshot()).body.includes("霓虹雨街"), "tag content search result");
  assert.equal(await clickDrawerButton("写入标签"), true, "Could not apply content item to tag draft.");
  await waitFor(async () => (await snapshot()).body.includes("已写入 scene：霓虹雨街"), "content item applied to tag draft");
  assert.equal(await clickButton("保存标签"), true, "Could not save tag set from drawer.");
  await waitFor(async () => (await snapshot()).body.includes("已保存标签"), "tag set saved");

  assert.equal(await clickButton("确认标签"), true, "Could not confirm tag set from drawer.");
  await waitFor(async () => (await snapshot()).body.includes("标签已确认"), "tag set confirmed");

  assert.equal(await clickButton("编译 Prompt"), true, "Could not compile prompt from drawer.");
  await waitFor(async () => (await snapshot()).body.includes("Prompt v"), "prompt compiled");

  const tagSets = await fetchJson(`${apiUrl}/api/projects/${project.id}/tag-sets`);
  const prompts = await fetchJson(`${apiUrl}/api/projects/${project.id}/prompts`);
  const contentUsages = await fetchJson(`${apiUrl}/api/projects/${project.id}/content-usages?targetType=tag_set`);
  const confirmedTagSet = tagSets.items.find((item) => item.confirmedByUser);

  assert.ok(confirmedTagSet, "No confirmed tag set found after drawer smoke.");
  assert.ok(
    confirmedTagSet.tags.scene?.some((value) => value.includes("neon") || value.includes("霓虹")),
    "Applied content item was not saved into tag set."
  );
  assert.ok(contentUsages.items.length >= 1, "Content usage was not recorded for tag set application.");
  assert.ok(prompts.items.length > 0, "No prompt artifact found after drawer smoke.");

  return {
    project,
    projectId: project.id,
    confirmedTagSetId: confirmedTagSet.id,
    promptArtifactId: prompts.items[0].id,
    contentUsageCount: contentUsages.items.length
  };
}

async function runAiCenterSmoke() {
  const body = (await snapshot()).body;
  assert.ok(body.includes("路由配置"), "AI Center route configuration section did not render.");
  assert.ok(body.includes("Provider 状态"), "AI Center provider status section did not render.");
  assert.ok(body.includes("成本估算"), "AI Center cost estimate section did not render.");
  assert.ok(body.includes("assistant"), "AI Center assistant route did not render.");
  assert.ok(body.includes("image_draft"), "AI Center draft image route did not render.");
  assert.ok(body.includes("密钥已配置") || body.includes("密钥未配置"), "AI Center key status did not render.");

  const config = await fetchJson(`${apiUrl}/api/ai-center/config`);
  assert.ok(config.runtime.costEstimates?.image?.low !== undefined, "AI Center config missing low image cost.");
  assert.ok(config.runtime.costEstimates?.image?.high !== undefined, "AI Center config missing high image cost.");
  assert.ok(config.runtime.routes?.assistant, "AI Center config missing assistant route.");
  assert.ok(config.runtime.routes?.image_draft, "AI Center config missing image_draft route.");

  return {
    routeCount: Object.keys(config.runtime.routes).length,
    providerCount: Object.keys(config.runtime.providers).length,
    currency: config.runtime.costEstimates.currency,
    lowImageCost: config.runtime.costEstimates.image.low,
    highImageCost: config.runtime.costEstimates.image.high
  };
}

async function runVideoPromptUiSmoke() {
  const project = await fetchJson(`${apiUrl}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "video",
      title: `UI Video Prompt ${runId}`,
      description: "Chrome UI smoke seed project for video prompt editor.",
      metadata: { smoke: true, runId, source: "chrome-ui-video-smoke" }
    })
  });
  const tagSet = await fetchJson(`${apiUrl}/api/projects/${project.id}/tag-sets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: `UI video tags ${runId}`,
      tags: {
        subject: ["Mira with the glowing old phone"],
        scene: ["rainy rooftop", "neon stairwell"],
        style: ["cinematic realism"],
        aspect_ratio: ["9:16"],
        duration: ["16 seconds"],
        shot_count: ["4"],
        narrative_beats: [
          "Mira steps into rain; she hears the phone buzz; the screen reveals tomorrow; she hides as footsteps approach"
        ],
        camera_movement: ["slow push-in", "handheld follow", "static hold", "tilt down"],
        micro_actions: ["rain blink", "tight breath", "thumb hover", "quick glance"],
        constraints: ["no subtitles", "no watermark"]
      },
      missingFields: [],
      confirmedByUser: true,
      confirmationSummary: "Created by Chrome UI smoke."
    })
  });
  const compiled = await fetchJson(`${apiUrl}/api/projects/${project.id}/prompts/compile-video`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tagSetId: tagSet.id,
      title: `UI video pack ${runId}`,
      shotCount: 4,
      durationSeconds: 16
    })
  });
  const seed = buildVideoWorkbenchSeed(project, tagSet, compiled.promptArtifact);

  await evaluate(cdp, `localStorage.setItem('rdgcsWorkbenchSeed', ${JSON.stringify(JSON.stringify(seed))})`);
  await cdp.send("Page.navigate", { url: webUrl });
  await waitFor(async () => (await snapshot()).body.includes("视频镜头列表"), "seeded video prompt workspace");
  await waitFor(async () => (await snapshot()).body.includes("编辑镜头列表"), "video shot edit action");

  assert.equal(await clickButton("编辑镜头列表"), true, "Could not open video shot editor drawer.");
  await waitFor(async () => (await snapshot()).body.includes("视频镜头列表编辑"), "video shot editor drawer");
  const editedBeat = `UI smoke edited video beat ${runId}`;
  const editedPrompt = `UI smoke edited video prompt ${runId}, rain freezes around the glowing phone`;
  assert.equal(
    await setFieldValueByIndex(".video-shot-edit-card input", 0, editedBeat, "input"),
    true,
    "Could not edit first video shot story beat."
  );
  assert.equal(
    await setFieldValueByIndex(".video-shot-edit-card textarea", 3, editedPrompt, "input"),
    true,
    "Could not edit first video shot prompt."
  );
  assert.equal(await clickDrawerButton("保存为新版本"), true, "Could not save video prompt pack edit.");
  await waitFor(async () => (await snapshot()).body.includes("已保存视频 Prompt Pack"), "video prompt pack edit saved");

  const prompts = await fetchJson(`${apiUrl}/api/projects/${project.id}/prompts`);
  const edited = prompts.items.find((item) => item.positivePrompt?.includes(editedPrompt));
  assert.ok(edited, "Edited video prompt pack was not saved.");
  assert.equal(edited.promptJson.shots[0].story_beat, editedBeat, "Edited video story beat was not persisted.");

  assert.equal(await clickButton("加入视频队列"), true, "Could not queue video generation from UI.");
  await waitFor(async () => (await snapshot()).body.includes("视频任务已入队"), "video job queued from UI");
  let completedVideoJob = null;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const videoWorker = spawnSync("pnpm", ["worker:once"], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: {
        ...process.env,
        AI_VIDEO_GENERATION_MOCK: "true",
        GENERATION_WORKER_CONCURRENCY: "4",
        GENERATION_WORKER_ID: `ui-video-smoke-${runId}-${attempt}`
      }
    });
    if (videoWorker.status !== 0) {
      throw new Error(`Video mock worker failed:\n${videoWorker.stdout}\n${videoWorker.stderr}`);
    }
    const jobsState = await fetchJson(`${apiUrl}/api/projects/${project.id}/generation-jobs`);
    completedVideoJob = jobsState.items.find((job) => job.modality === "video" && job.status === "completed");
    if (completedVideoJob) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.equal(await clickButton("刷新"), true, "Could not refresh after video worker.");
  await waitFor(async () => (await snapshot()).body.includes("生成结果"), "video result subtab after worker");
  assert.equal(await clickButton("生成结果"), true, "Could not open video result subtab.");
  await waitFor(async () => (await snapshot()).body.includes("Assets"), "video assets section after worker");
  const jobs = await fetchJson(`${apiUrl}/api/projects/${project.id}/generation-jobs`);
  const assets = await fetchJson(`${apiUrl}/api/projects/${project.id}/assets`);
  completedVideoJob = jobs.items.find((job) => job.modality === "video" && job.status === "completed");
  const generatedVideoAsset = assets.items.find((asset) => asset.type === "video");
  assert.ok(completedVideoJob, "UI video generation job did not complete.");
  assert.ok(generatedVideoAsset, "UI video generation did not create a video asset.");

  return {
    projectId: project.id,
    tagSetId: tagSet.id,
    originalPromptArtifactId: compiled.promptArtifact.id,
    editedPromptArtifactId: edited.id,
    shotCount: edited.promptJson.shots.length,
    editedBeat,
    completedVideoJobId: completedVideoJob.id,
    generatedVideoAssetId: generatedVideoAsset.id
  };
}

async function runShortDramaUiSmoke() {
  const project = await fetchJson(`${apiUrl}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "short_drama",
      title: `UI Short Drama ${runId}`,
      description: "Chrome UI smoke seed project for short drama production bible.",
      metadata: { smoke: true, runId, source: "chrome-ui-short-drama-smoke" }
    })
  });
  const seed = buildShortDramaWorkbenchSeed(project);

  await evaluate(cdp, `localStorage.setItem('rdgcsWorkbenchSeed', ${JSON.stringify(JSON.stringify(seed))})`);
  await cdp.send("Page.navigate", { url: webUrl });
  await waitFor(async () => (await snapshot()).body.includes("短剧拆解"), "seeded short drama workspace");
  await waitFor(async () => (await snapshot()).body.includes("生成 Production Bible"), "short drama compile action");

  const story = `UI smoke 短剧 ${runId}：女主在雨夜医院发现旧手机，屏幕展示明天的事故。丈夫、医生和老板围绕秘密互相隐瞒，她必须在公司和医院之间找到真相。`;
  assert.equal(await setFieldValue(".short-drama-compile-panel textarea", story, "input"), true, "Could not edit short drama source text.");
  assert.equal(await setFieldValueByIndex(".short-drama-compile-panel input", 0, `UI short drama bible ${runId}`, "input"), true, "Could not edit short drama title.");
  assert.equal(await setFieldValueByIndex(".short-drama-compile-panel input", 1, "3", "input"), true, "Could not edit short drama episode count.");
  assert.equal(await setFieldValueByIndex(".short-drama-compile-panel input", 2, "24", "input"), true, "Could not edit short drama episode duration.");
  assert.equal(await setFieldValueByIndex(".short-drama-compile-panel input", 3, "4", "input"), true, "Could not edit short drama shots per episode.");
  assert.equal(await clickButton("生成 Production Bible"), true, "Could not compile short drama production bible.");
  await waitFor(async () => (await snapshot()).body.includes("已生成 3 集 Production Bible"), "short drama bible generated");
  assert.equal(await clickButton("集纲分镜"), true, "Could not open short drama episode subtab.");
  await waitFor(async () => (await snapshot()).body.includes("集纲与分镜"), "short drama episodes rendered");
  assert.equal(await clickButton("导出 Markdown"), true, "Could not export short drama markdown.");
  await waitFor(async () => (await snapshot()).body.includes("已导出 Markdown"), "short drama markdown exported");
  assert.equal(await clickButton("导出模型包"), true, "Could not export short drama provider pack.");
  await waitFor(async () => (await snapshot()).body.includes("已导出 模型包"), "short drama provider pack exported");

  const prompts = await fetchJson(`${apiUrl}/api/projects/${project.id}/prompts`);
  const bibleArtifact = prompts.items.find((item) => item.promptJson?.type === "production_bible");
  assert.ok(bibleArtifact, "Short drama UI did not save a production bible prompt artifact.");
  assert.equal(bibleArtifact.promptJson.episodes.length, 3, "Short drama UI saved incorrect episode count.");
  assert.equal(bibleArtifact.promptJson.video_prompt_pack.shots.length, 4, "Short drama UI saved incorrect shot count.");

  return {
    projectId: project.id,
    promptArtifactId: bibleArtifact.id,
    episodeCount: bibleArtifact.promptJson.episodes.length,
    shotCount: bibleArtifact.promptJson.video_prompt_pack.shots.length,
    exportButtonsVerified: true
  };
}

async function runCharacterLibrarySmoke(drawerSmoke) {
  const characterName = `UI Smoke Mira ${runId}`;
  const character = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/characters`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: characterName,
      description: "A reusable courier character created for UI smoke.",
      ageIdentity: "young adult courier",
      facialFeatures: ["amber eyes", "small cheek scar"],
      hairstyle: "short black hair",
      visualTraits: ["calm stance", "alert eyes"],
      wardrobe: ["transparent raincoat", "black messenger bag"],
      colorPalette: ["teal", "magenta", "warm amber"],
      bodyType: "slender",
      expression: "calm but tense",
      consistencyNotes: ["same face", "same raincoat"],
      forbiddenChanges: ["changed outfit", "different eye color"],
      metadata: { smoke: true, runId }
    })
  });

  assert.equal(await clickNav("角色库"), true, "Could not open Character Library view.");
  await waitFor(async () => (await snapshot()).body.includes(characterName), "character library rendered created role");
  assert.ok((await snapshot()).body.includes("分类筛选"), "Character category filter did not render.");
  assert.ok((await snapshot()).body.includes("预设库"), "Character preset subtab did not render.");

  assert.equal(await clickButton("新建角色"), true, "Could not open character create modal.");
  await waitFor(async () => (await snapshot()).body.includes("预设角色起点"), "character preset picker rendered");
  assert.equal(await clickModalButton("反派企业家"), true, "Could not apply villain character preset.");
  await waitFor(
    async () => (await getFieldValueByIndex(".modal-panel input", 1)) === "幕后企业家 周砚",
    "character preset filled name"
  );
  await waitFor(async () => (await snapshot()).body.includes("素材套用"), "character content picker rendered");
  await waitFor(async () => (await snapshot()).body.includes("可套用素材"), "character content picker loaded");
  assert.equal(await setInputByPlaceholder("搜索场景、服装", "透明雨衣"), true, "Could not search content assets in character modal.");
  await waitFor(async () => (await modalDebugSnapshot()).applyItems > 0, "character content search result");
  const contentAppliedToCharacter = await clickModalContentApplyButton();
  if (!contentAppliedToCharacter) {
    throw new Error(`Could not apply content item to character form: ${JSON.stringify(await modalDebugSnapshot())}`);
  }
  await waitFor(async () => (await snapshot()).body.includes("已套用素材到角色表单：透明雨衣"), "content item applied to character form");
  assert.equal(await clickModalButton("保存角色"), true, "Could not save preset character.");
  await waitFor(async () => (await snapshot()).body.includes("已创建角色：幕后企业家 周砚"), "preset character saved");
  const presetCharacters = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/characters`);
  const presetCharacter = presetCharacters.items.find((item) => item.name === "幕后企业家 周砚");
  assert.ok(presetCharacter, "Preset character was not persisted.");
  assert.equal(presetCharacter.metadata.category, "antagonist", "Preset character category metadata was not persisted.");
  assert.equal(presetCharacter.metadata.presetKey, "villain_ceo", "Preset character key metadata was not persisted.");
  assert.ok(
    presetCharacter.latestVersion.wardrobe.some((item) => item.includes("透明") || item.includes("雨衣")),
    "Applied content item was not saved into character wardrobe."
  );
  const characterContentUsages = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/content-usages?targetType=character`);
  assert.ok(characterContentUsages.items.length >= 1, "Content usage was not recorded for character form application.");

  assert.equal(await clickNav("漫画套图"), true, "Could not open Comic Batch view from character smoke.");
  await waitFor(async () => (await snapshot()).body.includes("漫画套图"), "comic view for character smoke");
  assert.equal(await clickButton("创建漫画 Batch"), true, "Could not open Comic Batch modal.");
  await waitFor(async () => (await snapshot()).body.includes("复用角色"), "comic character selector");
  await waitFor(async () => (await snapshot()).body.includes(characterName), "comic character options loaded");
  assert.equal(
    await setSelectValueByIndex(".modal-panel select", 0, character.latestVersion.id),
    true,
    "Could not select library character in comic modal."
  );
  await waitFor(async () => (await getFieldValueByIndex(".modal-panel input", 0)) === characterName, "character applied to comic modal");
  assert.equal(await clickButton("关闭"), true, "Could not close Comic Batch modal after character selection.");

  assert.equal(await clickNav("图片生成"), true, "Could not return to Image view after character smoke.");
  await waitFor(async () => (await snapshot()).body.includes("图片生成流程"), "image view after character smoke");

  return {
    projectId: drawerSmoke.projectId,
    characterId: character.id,
    characterVersionId: character.latestVersion.id,
    characterName,
    presetCharacterId: presetCharacter.id,
    characterContentUsageCount: characterContentUsages.items.length
  };
}

async function runContentLibrarySmoke() {
  const seed = await fetchJson(`${apiUrl}/api/libraries/content/seed?includeDisabled=true`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}"
  });
  assert.ok(seed.items.length >= 36, "Content library seed did not provide enough built-in items.");

  assert.equal(await clickNav("素材库"), true, "Could not open Content Library view.");
  await waitFor(async () => (await snapshot()).body.includes("RDGCS 基础创作素材包"), "content library built-in pack");
  await waitFor(async () => (await snapshot()).body.includes("霓虹雨街"), "content library built-in item");
  assert.ok((await snapshot()).body.includes("素材项"), "Content item subtab did not render.");
  assert.ok((await snapshot()).body.includes("素材包"), "Content pack subtab did not render.");

  assert.equal(await setInputByPlaceholder("搜索霓虹、雨街", "雨街"), true, "Could not search content library.");
  await waitFor(async () => (await snapshot()).body.includes("霓虹雨街"), "content search result");
  assert.equal(await clickButton("霓虹雨街"), true, "Could not open content item detail drawer.");
  await waitFor(async () => (await snapshot()).body.includes("中文 Prompt"), "content item detail drawer");
  assert.ok((await snapshot()).body.includes("neon rain street"), "Content item English prompt did not render.");
  assert.equal(await clickDrawerButton("完成"), true, "Could not close content item drawer.");

  assert.equal(await clickButton("素材包"), true, "Could not switch to content pack subtab.");
  await waitFor(async () => (await snapshot()).body.includes("License"), "content pack list rendered");

  const importedScene = `UI Smoke Imported Scene ${runId}`;
  assert.equal(await clickButton("导入素材"), true, "Could not open content import wizard.");
  await waitFor(async () => (await snapshot()).body.includes("导入素材"), "content import wizard opened");
  assert.equal(
    await setFieldValue(".modal-panel textarea", `${importedScene}\nUI Smoke Imported Prop ${runId}`, "input"),
    true,
    "Could not enter content import text."
  );
  assert.equal(await clickModalButton("下一步"), true, "Could not continue content import wizard.");
  await waitFor(async () => (await snapshot()).body.includes("默认素材类型"), "content import mapping step");
  assert.equal(await clickModalButton("生成预览"), true, "Could not generate content import preview.");
  await waitFor(async () => (await snapshot()).body.includes(importedScene), "content import preview item");
  assert.equal(await clickModalButton("确认导入"), true, "Could not confirm content import.");
  await waitFor(async () => (await snapshot()).body.includes("已导入素材包"), "content import completed");
  const importedItems = await fetchJson(
    `${apiUrl}/api/libraries/content/items?includeDisabled=true&q=${encodeURIComponent(importedScene)}`
  );
  assert.ok(importedItems.items.some((item) => item.nameZh === importedScene), "Imported content item was not persisted.");

  return {
    seededItems: seed.items.length,
    seededTypes: new Set(seed.items.map((item) => item.type)).size,
    searched: "雨街",
    importedItemId: importedItems.items.find((item) => item.nameZh === importedScene)?.id
  };
}

async function runTemplateLibrarySmoke(drawerSmoke) {
  const tagTemplateName = `UI Smoke Tags ${runId}`;
  const promptTemplateName = `UI Smoke Prompt ${runId}`;

  const tagTemplateResponse = await fetchJson(`${apiUrl}/api/libraries/templates/tags`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      templateKey: `ui_smoke_tags_${runId}`,
      name: tagTemplateName,
      contentType: "image",
      tags: {
        subject: ["ui template subject"],
        lighting: ["ui template rim light"],
        constraints: ["no watermark"]
      },
      dimensions: { smoke: true },
      enabled: true,
      metadata: { smoke: true, runId }
    })
  });

  const promptTemplateResponse = await fetchJson(`${apiUrl}/api/libraries/templates/prompts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      templateKey: `ui_smoke_prompt_${runId}`,
      name: promptTemplateName,
      category: "image",
      description: "UI smoke prompt template.",
      templateBody: "UI smoke template prompt for {{projectTitle}} with {{subject}}.",
      variablesSchema: {},
      outputSchema: {},
      enabled: true,
      metadata: { smoke: true, runId }
    })
  });

  assert.equal(await clickNav("模板库"), true, "Could not open Template Library view.");
  await waitFor(async () => (await snapshot()).body.includes(promptTemplateName), "prompt template rendered");
  await waitFor(async () => (await snapshot()).body.includes(tagTemplateName), "tag template rendered");

  assert.equal(
    await clickTemplateCardAction(promptTemplateName, "详情"),
    true,
    "Could not open prompt template detail drawer."
  );
  await waitFor(async () => (await snapshot()).body.includes("Prompt Body"), "prompt template detail drawer");
  assert.equal(await clickDrawerButton("套用到当前项目"), true, "Could not apply prompt template from detail drawer.");
  await waitFor(async () => (await snapshot()).body.includes("图片生成流程"), "returned to image after prompt template apply");

  const prompts = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/prompts`);
  const appliedPrompt = prompts.items.find((item) => item.title === `${promptTemplateName} applied`);
  assert.ok(appliedPrompt, "Prompt template apply did not create prompt artifact.");
  assert.ok(appliedPrompt.positivePrompt.includes("UI smoke template prompt"), "Applied prompt body was not persisted.");

  assert.equal(await clickNav("模板库"), true, "Could not reopen Template Library view.");
  await waitFor(async () => (await snapshot()).body.includes(tagTemplateName), "tag template after prompt apply");
  assert.equal(
    await clickTemplateCardAction(tagTemplateName, "套用"),
    true,
    "Could not apply tag template from template card."
  );
  await waitFor(async () => (await snapshot()).body.includes("图片生成流程"), "returned to image after tag template apply");

  const tagSets = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/tag-sets`);
  const appliedTagSet = tagSets.items.find((item) => item.name === `${tagTemplateName} applied`);
  assert.ok(appliedTagSet, "Tag template apply did not create tag set.");
  assert.ok(appliedTagSet.tags.subject.includes("ui template subject"), "Applied tag template tags were not persisted.");

  return {
    projectId: drawerSmoke.projectId,
    tagTemplateId: tagTemplateResponse.tagTemplate.id,
    promptTemplateId: promptTemplateResponse.promptTemplate.id,
    appliedPromptArtifactId: appliedPrompt.id,
    appliedTagSetId: appliedTagSet.id
  };
}

async function runPromptEditSmoke(drawerSmoke) {
  const before = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/prompts`);
  const beforeCount = before.items.length;
  const title = `UI smoke named prompt ${runId}`;
  const positive = `smoke edited positive prompt ${runId}, sharper subject silhouette, controlled neon reflections`;
  const negative = `smoke edited negative prompt ${runId}, blurry face, unreadable hands`;

  assert.equal(await clickButton("编辑 Prompt"), true, "Could not open Prompt Drawer.");
  await waitFor(async () => (await snapshot()).body.includes("Prompt 编辑"), "prompt drawer open");
  assert.equal(
    await setFieldValueByIndex(".drawer-prompt-editor input", 0, title, "input"),
    true,
    "Could not edit prompt title."
  );
  assert.equal(
    await setFieldValueByIndex(".drawer-prompt-editor textarea", 0, positive, "input"),
    true,
    "Could not edit positive prompt."
  );
  assert.equal(
    await setFieldValueByIndex(".drawer-prompt-editor textarea", 1, negative, "input"),
    true,
    "Could not edit negative prompt."
  );
  assert.equal(
    await setFieldValueByIndex(".drawer-prompt-editor input", 1, `UI smoke prompt edit ${runId}`, "input"),
    true,
    "Could not edit prompt summary."
  );
  assert.equal(await clickButton("保存为新版本"), true, "Could not save prompt edit.");
  await waitFor(async () => (await snapshot()).body.includes("已保存 Prompt"), "prompt edit saved");

  const after = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/prompts`);
  assert.ok(after.items.length > beforeCount, "Prompt edit did not create a new prompt artifact.");
  const edited = after.items.find((item) => item.positivePrompt?.includes(`smoke edited positive prompt ${runId}`));
  assert.ok(edited, "Edited prompt artifact with expected positive prompt was not found.");
  assert.equal(edited.title, title, "Edited prompt artifact title was not saved.");
  assert.ok(
    edited.negativePrompt?.includes(`smoke edited negative prompt ${runId}`),
    "Edited prompt artifact with expected negative prompt was not found."
  );

  return {
    projectId: drawerSmoke.projectId,
    originalPromptArtifactId: before.items[0]?.id,
    promptCountBefore: beforeCount,
    promptCountAfter: after.items.length,
    editedPromptArtifactId: edited.id,
    editedPositive: positive,
    editedNegative: negative
  };
}

async function runPromptComparisonAdoptSmoke(promptEditSmoke) {
  assert.equal(await clickNav("Prompt 版本"), true, "Could not open Prompt Version view.");
  await waitFor(async () => (await snapshot()).body.includes("Prompt 版本"), "prompt version view");
  await waitFor(async () => (await snapshot()).body.includes("版本反馈"), "prompt feedback panel");
  assert.equal(await clickButton("不满意"), true, "Could not mark prompt feedback down.");
  assert.equal(await clickButton("保存反馈"), true, "Could not save prompt feedback.");
  await waitFor(async () => (await snapshot()).body.includes("反馈已保存"), "prompt feedback saved");

  assert.equal(await clickInactiveHistoryAction("对比"), true, "Could not compare inactive prompt history item.");
  await waitFor(async () => (await snapshot()).body.includes("版本对比"), "prompt comparison rendered");
  await waitFor(async () => (await snapshot()).body.includes("采用全部差异"), "adopt all diff action");

  assert.equal(await clickButton("采用全部差异"), true, "Could not adopt all prompt differences.");
  await waitFor(async () => (await snapshot()).body.includes("已采用目标"), "prompt diff adopted status");

  assert.equal(await clickNav("图片生成"), true, "Could not return to image workspace.");
  await waitFor(async () => (await snapshot()).body.includes("图片 Prompt"), "image prompt panel after adopt");
  assert.equal(await clickButton("编辑 Prompt"), true, "Could not open Prompt Drawer after adopting diff.");
  await waitFor(async () => (await snapshot()).body.includes("Parameters JSON"), "prompt drawer parameters editor");

  const adoptedPositive = await getFieldValueByIndex(".drawer-prompt-editor textarea", 0);
  const adoptedNegative = await getFieldValueByIndex(".drawer-prompt-editor textarea", 1);
  const adoptedParameters = await getFieldValueByIndex(".drawer-prompt-editor textarea", 2);

  assert.ok(adoptedPositive, "Adopted positive prompt was empty.");
  assert.notEqual(
    adoptedPositive,
    promptEditSmoke.editedPositive,
    "Adopted positive prompt did not change from edited version."
  );
  assert.notEqual(
    adoptedNegative,
    promptEditSmoke.editedNegative,
    "Adopted negative prompt did not change from edited version."
  );
  assert.ok(adoptedParameters?.includes("{"), "Adopted parameters JSON was not available in editor.");

  return {
    projectId: promptEditSmoke.projectId,
    originalPromptArtifactId: promptEditSmoke.originalPromptArtifactId,
    editedPromptArtifactId: promptEditSmoke.editedPromptArtifactId,
    adoptedPositiveLength: adoptedPositive.length,
    adoptedNegativeLength: adoptedNegative?.length ?? 0,
    parametersEditorVerified: true,
    promptFeedbackVerified: true
  };
}

async function runDraftSourceSmoke(drawerSmoke) {
  for (let index = 1; index <= 2; index += 1) {
    await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/images/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        promptArtifactId: drawerSmoke.promptArtifactId,
        route: "image_draft",
        mode: "draft",
        priority: 100,
        maxAttempts: 1
      })
    });
  }

  const worker = spawnSync("pnpm", ["worker:once"], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...process.env,
      AI_IMAGE_GENERATION_MOCK: "true",
      GENERATION_WORKER_CONCURRENCY: "4",
      GENERATION_WORKER_ID: `ui-draft-source-smoke-${runId}`
    }
  });
  if (worker.status !== 0) {
    throw new Error(`Mock worker failed:\n${worker.stdout}\n${worker.stderr}`);
  }

  await evaluate(
    cdp,
    `localStorage.setItem('rdgcsWorkbenchSeed', ${JSON.stringify(
      JSON.stringify(buildWorkbenchSeed(drawerSmoke.project))
    )})`
  );
  await cdp.send("Page.navigate", { url: webUrl });
  await waitFor(async () => (await snapshot()).body.includes("图片生成流程"), "seeded image workspace for draft source");
  assert.equal(await clickButton("刷新"), true, "Could not refresh project history before draft source smoke.");
  await waitFor(async () => (await snapshot()).body.includes("多草图比较"), "draft comparison section");
  await waitFor(async () => (await snapshot()).body.includes("设为高清来源"), "draft source action");

  assert.equal(await clickButton("设为高清来源"), true, "Could not select draft source.");
  await waitFor(async () => (await snapshot()).body.includes("当前草图"), "current draft marker");
  assert.equal(await setSelectValueByIndex(".asset-filter-bar select", 2, "favorite"), true, "Could not filter favorite assets.");
  await waitFor(async () => (await snapshot()).body.includes("1/2"), "favorite asset filter");
  assert.equal(await clickButton("详情"), true, "Could not open favorite asset detail.");
  await waitFor(async () => (await snapshot()).body.includes("资产反馈"), "asset feedback panel");
  assert.equal(await clickButton("满意"), true, "Could not mark asset feedback up.");
  assert.equal(await clickButton("保存反馈"), true, "Could not save asset feedback.");
  await waitFor(async () => (await snapshot()).body.includes("反馈已保存"), "asset feedback saved");

  const assets = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/assets`);
  const confirmedAssets = assets.items.filter((asset) => asset.isFavorite === true);
  assert.ok(confirmedAssets.length > 0, "No asset was marked as selected draft source.");

  return {
    projectId: drawerSmoke.projectId,
    draftAssetCount: assets.items.filter((asset) => asset.metadata?.generationMode === "draft").length,
    selectedAssetId: confirmedAssets[0].id,
    favoriteFilterVerified: true,
    assetFeedbackVerified: true
  };
}

async function runFailedImageJobSmoke(drawerSmoke) {
  const enqueueResponse = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/images/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      promptArtifactId: drawerSmoke.promptArtifactId,
      route: "image_draft",
      mode: "draft",
      priority: 100,
      maxAttempts: 1
    })
  });

  const failedJobId = enqueueResponse.generationJob.id;
  const worker = spawnSync("pnpm", ["worker:once"], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...process.env,
      AI_IMAGE_GENERATION_MOCK: "true",
      AI_IMAGE_GENERATION_MOCK_FAIL: "true",
      GENERATION_WORKER_CONCURRENCY: "1",
      GENERATION_WORKER_ID: `ui-failed-image-smoke-${runId}`
    }
  });
  if (worker.status !== 0) {
    throw new Error(`Failing mock worker crashed:\n${worker.stdout}\n${worker.stderr}`);
  }

  const failedResponse = await fetchJson(`${apiUrl}/api/generation-jobs/${failedJobId}`);
  assert.equal(failedResponse.generationJob.status, "failed", "Image job was not marked failed.");
  assert.equal(failedResponse.generationJob.attemptCount, 1, "Failed job attempt count was not recorded.");
  assert.ok(
    failedResponse.generationJob.errorMessage?.includes("Mock image generation provider failed"),
    "Failed job did not persist provider error message."
  );

  await evaluate(
    cdp,
    `localStorage.setItem('rdgcsWorkbenchSeed', ${JSON.stringify(
      JSON.stringify(buildWorkbenchSeed(drawerSmoke.project))
    )})`
  );
  await cdp.send("Page.navigate", { url: webUrl });
  await waitFor(async () => (await snapshot()).body.includes("图片生成问题"), "image generation issue panel");
  await waitFor(
    async () => (await snapshot()).body.includes("Mock image generation provider failed"),
    "provider error message"
  );
  await waitFor(async () => (await snapshot()).body.includes("可立即重试"), "retry availability label");

  assert.equal(await clickButton("重试此任务"), true, "Could not retry failed image job.");
  await waitFor(async () => (await snapshot()).body.includes("失败任务已重新入队"), "failed job requeued");

  const retryResponse = await fetchJson(`${apiUrl}/api/generation-jobs/${failedJobId}`);
  assert.equal(retryResponse.generationJob.status, "pending", "Retry did not requeue failed image job.");
  assert.equal(retryResponse.generationJob.errorMessage, null, "Retry did not clear provider error message.");

  const cleanupResponse = await fetchJson(`${apiUrl}/api/generation-jobs/${failedJobId}/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({})
  });
  assert.equal(cleanupResponse.generationJob.status, "cancelled", "Smoke cleanup did not cancel requeued image job.");

  assert.equal(await clickNav("任务列表"), true, "Could not open queue view for job feedback.");
  await waitFor(async () => (await snapshot()).body.includes("任务列表生产台"), "production queue view for job feedback");
  await waitFor(async () => (await snapshot()).body.includes("运行观测"), "production observability panel");
  await waitFor(async () => (await snapshot()).body.includes("Provider Error"), "provider error observability panel");
  await waitFor(async () => (await snapshot()).body.includes("当前项目队列"), "queue subtabs for job feedback");
  await waitFor(async () => (await snapshot()).body.includes("项目关联"), "production queue project association");
  await waitFor(async () => (await snapshot()).body.includes("生成任务队列"), "queue view for job feedback");
  assert.equal(await clickFirstJobDetail(), true, "Could not open job detail for feedback.");
  await waitFor(async () => (await snapshot()).body.includes("Workflow 审计"), "workflow audit panel");
  await waitFor(async () => (await snapshot()).body.includes("generation_job."), "workflow audit steps");
  await waitFor(async () => (await snapshot()).body.includes("任务反馈"), "job feedback panel");
  assert.equal(await clickButton("不满意"), true, "Could not mark job feedback down.");
  assert.equal(await clickButton("保存反馈"), true, "Could not save job feedback.");
  await waitFor(async () => (await snapshot()).body.includes("反馈已保存"), "job feedback saved");

  const feedbackSummary = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/feedback/summary`);
  assert.ok(feedbackSummary.summary.total >= 3, "UI feedback summary did not include prompt/asset/job feedback.");

  return {
    projectId: drawerSmoke.projectId,
    failedJobId,
    attemptCount: failedResponse.generationJob.attemptCount,
    retryStatus: retryResponse.generationJob.status,
    cleanupStatus: cleanupResponse.generationJob.status,
    jobFeedbackVerified: true,
    feedbackTotal: feedbackSummary.summary.total
  };
}

async function runComicStoryboardSmoke(drawerSmoke) {
  await evaluate(
    cdp,
    `localStorage.setItem('rdgcsWorkbenchSeed', ${JSON.stringify(
      JSON.stringify(buildWorkbenchSeed(drawerSmoke.project))
    )})`
  );
  await cdp.send("Page.navigate", { url: webUrl });
  await waitFor(async () => (await snapshot()).body.includes("图片生成流程"), "seeded workspace for comic smoke");

  assert.equal(await clickButton("刷新"), true, "Could not refresh project history before comic smoke.");
  assert.equal(await clickNav("Prompt 版本"), true, "Could not open Prompt Version view for comic smoke.");
  await waitFor(async () => (await snapshot()).body.includes("Prompt 版本"), "prompt version view for comic smoke");
  await waitFor(
    async () => evaluate(cdp, `Boolean(document.querySelector('.history-select'))`),
    "prompt history loaded for comic smoke"
  );
  assert.equal(await clickFirstHistorySelect(), true, "Could not select prompt artifact for comic smoke.");

  assert.equal(await clickNav("漫画套图"), true, "Could not open Comic Batch view.");
  await waitFor(async () => (await snapshot()).body.includes("创建漫画 Batch"), "comic batch create entry");

  const beforePrompts = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/prompts`);
  const beforePromptIds = new Set(beforePrompts.items.map((item) => item.id));
  const beforeJobs = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/generation-jobs`);
  const beforeJobIds = new Set(beforeJobs.items.map((item) => item.id));
  const composition = `smoke diagonal split composition ${runId}`;
  const lighting = `smoke rim light rain reflection ${runId}`;
  const extraPrompt = `smoke storyboard extra prompt ${runId}`;

  assert.equal(await clickButton("创建漫画 Batch"), true, "Could not open comic batch modal.");
  await waitFor(async () => (await snapshot()).body.includes("禁用变化项"), "comic batch modal");
  assert.equal(await clickButton("生成可编辑分镜"), true, "Could not preview comic storyboard.");
  await waitFor(async () => (await snapshot()).body.includes("顺序连续"), "comic storyboard preview rendered");
  await waitFor(async () => (await snapshot()).body.includes("详情编辑"), "comic panel detail action rendered");

  assert.equal(await clickButton("详情编辑"), true, "Could not open storyboard panel drawer.");
  await waitFor(async () => (await snapshot()).body.includes("逐格 Prompt 预览"), "storyboard panel drawer rendered");
  assert.equal(
    await setFieldValueByIndex(".storyboard-drawer input", 5, composition, "input"),
    true,
    "Could not edit panel composition."
  );
  assert.equal(
    await setFieldValueByIndex(".storyboard-drawer input", 6, lighting, "input"),
    true,
    "Could not edit panel lighting."
  );
  assert.equal(
    await setFieldValueByIndex(".storyboard-drawer textarea", 1, extraPrompt, "input"),
    true,
    "Could not edit panel extra prompt."
  );
  await waitFor(async () => (await snapshot()).body.includes(extraPrompt), "panel prompt preview updated");
  assert.equal(await clickButton("完成"), true, "Could not close storyboard panel drawer.");
  await waitFor(async () => !(await snapshot()).body.includes("逐格 Prompt 预览"), "storyboard panel drawer closed");

  assert.equal(await clickButton("查看摘要并入队"), true, "Could not open comic batch queue confirmation.");
  await waitFor(async () => (await snapshot()).body.includes("确认漫画 Batch 入队"), "comic batch queue confirmation");
  await waitFor(async () => (await snapshot()).body.includes("预估成本"), "comic batch cost estimate summary");
  await waitFor(async () => (await snapshot()).body.includes("重试策略"), "comic batch retry policy summary");
  assert.equal(await clickButton("确认并入队"), true, "Could not enqueue comic batch from confirmation.");
  await waitFor(async () => (await snapshot()).body.includes("漫画套图已入队"), "comic batch enqueued");

  assert.equal(await clickNav("任务列表"), true, "Could not open queue view after comic batch enqueue.");
  await waitFor(async () => (await snapshot()).body.includes("当前项目队列"), "queue subtabs after comic enqueue");
  assert.equal(await clickButton("当前项目队列"), true, "Could not open current project queue subtab.");
  await waitFor(async () => (await snapshot()).body.includes("批量进度"), "queue batch list after comic enqueue");
  assert.equal(await clickButton("暂停"), true, "Could not pause comic batch from queue.");
  await waitFor(async () => (await snapshot()).body.includes("Batch 已暂停"), "comic batch paused from queue");
  assert.equal(await clickButton("恢复"), true, "Could not resume comic batch from queue.");
  await waitFor(async () => (await snapshot()).body.includes("Batch 已恢复"), "comic batch resumed from queue");
  assert.equal(await clickNav("漫画套图"), true, "Could not return to comic view after queue pause/resume.");
  await waitFor(async () => (await snapshot()).body.includes("套图资产分组"), "comic view after queue pause/resume");

  const afterPrompts = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/prompts`);
  const jobs = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/generation-jobs`);
  const newPanelPrompts = afterPrompts.items.filter((item) => !beforePromptIds.has(item.id));
  const newComicJobs = jobs.items.filter((item) => !beforeJobIds.has(item.id));
  const editedPanelPrompt = newPanelPrompts.find(
    (item) =>
      item.positivePrompt?.includes(composition) &&
      item.positivePrompt?.includes(lighting) &&
      item.positivePrompt?.includes(extraPrompt)
  );

  assert.ok(newPanelPrompts.length >= 4, "Comic batch did not create expected panel prompt artifacts.");
  assert.ok(newComicJobs.length >= 4, "Comic batch did not create expected generation jobs.");
  assert.ok(editedPanelPrompt, "Edited storyboard fields were not compiled into a panel prompt.");

  assert.equal(await clickButton("取消 Batch"), true, "Could not cancel comic batch from UI.");
  await waitFor(async () => (await snapshot()).body.includes("Batch 已取消"), "comic batch cancel status");
  const cancelledJobsResponse = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/generation-jobs`);
  const cancelledComicJobs = cancelledJobsResponse.items.filter((job) => newComicJobs.some((item) => item.id === job.id));
  assert.ok(
    cancelledComicJobs.every((job) => job.status === "cancelled"),
    "Comic batch cancel did not cancel all pending comic jobs."
  );

  const completedBatch = await createCompletedComicBatchForUiSmoke(drawerSmoke.projectId, drawerSmoke.promptArtifactId);
  await evaluate(
    cdp,
    `localStorage.setItem('rdgcsWorkbenchSeed', ${JSON.stringify(
      JSON.stringify(buildWorkbenchSeed(drawerSmoke.project))
    )})`
  );
  await cdp.send("Page.navigate", { url: webUrl });
  await waitFor(async () => (await snapshot()).body.includes("图片生成流程"), "seeded workspace for comic asset smoke");
  assert.equal(await clickButton("刷新"), true, "Could not refresh project history before comic asset smoke.");
  assert.equal(await clickNav("漫画套图"), true, "Could not open Comic Batch view for asset smoke.");
  await waitFor(async () => (await snapshot()).body.includes(completedBatch.batchName), "completed comic batch rendered");
  assert.equal(await clickFirstPanelDetail(), true, "Could not open comic panel asset drawer.");
  await waitFor(async () => (await snapshot()).body.includes("Assets ·"), "comic panel asset drawer opened");

  assert.equal(await clickDrawerButton("大图"), true, "Could not open panel image viewer.");
  await waitFor(async () => (await snapshot()).body.includes("大图查看"), "panel image viewer opened");
  assert.equal(await clickViewerButton("设为精选"), true, "Could not favorite panel asset from image viewer.");
  await waitFor(async () => (await snapshot()).body.includes("资产已收藏"), "panel asset favorite status");
  const favoritedAssets = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/assets`);
  assert.equal(
    favoritedAssets.items.find((asset) => asset.id === completedBatch.assetId)?.isFavorite,
    true,
    "Panel asset favorite state was not persisted."
  );
  assert.equal(await clickViewerButton("关闭大图"), true, "Could not close panel image viewer.");
  await waitFor(async () => !(await snapshot()).body.includes("大图查看"), "panel image viewer closed");

  assert.equal(await clickDrawerButton("关闭"), true, "Could not close panel asset drawer after favorite.");
  await waitFor(async () => !(await snapshot()).body.includes("Assets ·"), "panel asset drawer closed after favorite");
  assert.equal(await setSelectValueByIndex(".batch-filter-bar select", 1, "favorite"), true, "Could not filter favorite panel assets.");
  await waitFor(async () => (await countPanelAssetCards()) === 1, "favorite panel asset filter");
  assert.equal(await setSelectValueByIndex(".batch-filter-bar select", 0, completedBatch.batchId), true, "Could not filter comic batch.");
  assert.equal(await setSelectValueByIndex(".batch-filter-bar select", 1, "all"), true, "Could not reset panel status filter.");
  assert.equal(await setFieldValue(".batch-filter-bar input", "第 2 格", "input"), true, "Could not filter panel query.");
  await waitFor(async () => (await countPanelAssetCards()) === 1, "panel order query filter");
  assert.equal(await clickButton("清除筛选"), true, "Could not clear comic panel filters.");
  await waitFor(async () => (await countPanelAssetCards()) >= 2, "comic panel filters cleared");
  assert.equal(await clickFirstPanelDetail(), true, "Could not reopen comic panel asset drawer.");
  await waitFor(async () => (await snapshot()).body.includes("Assets ·"), "comic panel asset drawer reopened");

  await waitFor(async () => hasEnabledDrawerButton("归档"), "panel asset archive button enabled");
  assert.equal(await clickDrawerButton("归档"), true, "Could not archive panel asset.");
  await waitFor(
    async () => {
      const archivedAssets = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/assets`);
      return archivedAssets.items.find((asset) => asset.id === completedBatch.assetId)?.status === "archived";
    },
    "panel asset archive persisted"
  );

  await waitFor(async () => hasEnabledDrawerButton("删除"), "panel asset delete button enabled");
  assert.equal(await clickDrawerButton("删除"), true, "Could not delete panel asset.");
  await waitFor(
    async () => {
      const remainingAssets = await fetchJson(`${apiUrl}/api/projects/${drawerSmoke.projectId}/assets`);
      return !remainingAssets.items.some((asset) => asset.id === completedBatch.assetId);
    },
    "panel asset delete persisted"
  );

  return {
    projectId: drawerSmoke.projectId,
    createdPanelPrompts: newPanelPrompts.length,
    createdGenerationJobs: newComicJobs.length,
    uiCancelledJobs: cancelledComicJobs.filter((job) => job.status === "cancelled").length,
    editedPanelPromptId: editedPanelPrompt.id,
    assetPanelBatchId: completedBatch.batchId,
    assetPanelAssetId: completedBatch.assetId,
    assetPanelActionsVerified: true,
    imageViewerVerified: true,
    filtersVerified: true
  };
}

async function createCompletedComicBatchForUiSmoke(projectId, basePromptArtifactId) {
  const batchName = `UI smoke completed comic assets ${runId}`;
  const payload = {
    basePromptArtifactId,
    name: batchName,
    storyline:
      "Mira hears the phone ring again. She raises the glowing screen. The rain freezes for one impossible second.",
    panelCount: 2,
    character: {
      name: "Mira",
      description: "A calm young courier with short black hair and a translucent raincoat.",
      visualTraits: ["short black hair", "bright amber eyes"],
      wardrobe: ["transparent raincoat", "black messenger bag"],
      colorPalette: ["teal", "magenta", "warm amber"],
      consistencyNotes: ["same hairstyle in every panel", "same raincoat and bag"]
    },
    route: "image",
    mode: "draft",
    quality: "low",
    size: "1024x1024",
    priority: 100,
    maxAttempts: 1,
    metadata: { smoke: true, runId, source: "chrome-ui-comic-assets" }
  };
  const preview = await fetchJson(`${apiUrl}/api/projects/${projectId}/images/comic-storyboard/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const batchResponse = await fetchJson(`${apiUrl}/api/projects/${projectId}/images/comic-batches`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, panels: preview.storyboard })
  });

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const worker = spawnSync("pnpm", ["worker:once"], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: {
        ...process.env,
        AI_IMAGE_GENERATION_MOCK: "true",
        GENERATION_WORKER_CONCURRENCY: "4",
        GENERATION_WORKER_ID: `ui-comic-assets-smoke-${runId}-${attempt}`
      }
    });
    if (worker.status !== 0) {
      throw new Error(`Comic asset mock worker failed:\n${worker.stdout}\n${worker.stderr}`);
    }

    const batchState = await fetchJson(`${apiUrl}/api/generation-batches/${batchResponse.batch.id}`);
    if (batchState.jobs.every((job) => job.status === "completed")) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  const assets = await fetchJson(`${apiUrl}/api/projects/${projectId}/assets`);
  const jobIds = new Set(batchResponse.jobs.map((job) => job.id));
  const batchAssets = assets.items.filter((asset) => jobIds.has(asset.generationJobId));
  const firstPanelAsset = batchAssets.find((asset) => asset.generationJobId === batchResponse.jobs[0].id) ?? batchAssets[0];
  assert.ok(batchAssets.length > 0, "Completed comic batch did not generate panel assets.");
  assert.ok(firstPanelAsset, "Completed comic batch did not generate first panel asset.");

  return {
    batchId: batchResponse.batch.id,
    batchName,
    assetId: firstPanelAsset.id
  };
}

async function createSmokeProject() {
  return fetchJson(`${apiUrl}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "image",
      title: `UI Drawer Smoke ${runId}`,
      description: "Chrome UI smoke seed project for TagConfirmDrawer.",
      metadata: { smoke: true, runId, source: "chrome-ui-smoke" }
    })
  });
}

function buildWorkbenchSeed(project) {
  const tagDraft = {
    subject: ["rainy cyberpunk courier", "glowing old phone"],
    style: ["mobile wallpaper", "cinematic comic"],
    scene: ["neon rainy street"],
    mood: ["quiet tension"],
    composition: ["vertical composition", "clear focal subject"]
  };

  return {
    project: {
      id: project.id,
      type: project.type,
      title: project.title
    },
    analysis: {
      content_type: "image",
      user_goal: "生成一张可用于手机壁纸的赛博朋克雨夜少女图。",
      intent_summary: "赛博朋克雨夜少女手机壁纸，带发光旧手机和霓虹街景。",
      known_fields: ["subject", "style", "scene", "mood", "composition"],
      missing_fields: ["lighting", "camera"],
      suggested_tags: tagDraft,
      suggested_questions: [
        {
          field: "lighting",
          question: "光影应该更偏霓虹冷光还是暖色街灯？",
          options: ["霓虹冷光", "暖色街灯", "混合光"]
        }
      ],
      confidence: 0.86
    },
    tagDraft
  };
}

function buildVideoWorkbenchSeed(project, tagSet, promptArtifact) {
  return {
    project: {
      id: project.id,
      type: project.type,
      title: project.title
    },
    analysis: {
      content_type: "video",
      user_goal: "编辑一个视频镜头级 Prompt Pack。",
      intent_summary: "雨夜天台上角色发现发光旧手机，并按镜头生成可编辑视频 prompt。",
      known_fields: ["subject", "scene", "duration", "shot_count"],
      missing_fields: [],
      suggested_tags: tagSet.tags,
      suggested_questions: [],
      confidence: 0.9
    },
    tagDraft: tagSet.tags,
    tagSet,
    promptArtifact,
    promptHistory: [promptArtifact]
  };
}

function buildShortDramaWorkbenchSeed(project) {
  return {
    project: {
      id: project.id,
      type: project.type,
      title: project.title
    },
    analysis: {
      content_type: "short_drama",
      user_goal: "把故事片段拆解为短剧 Production Bible。",
      intent_summary: "雨夜医院、旧手机、隐藏秘密和连续反转的竖屏短剧。",
      known_fields: ["source_text", "episode_count", "aspect_ratio"],
      missing_fields: [],
      suggested_tags: {
        subject: ["雨夜医院女主"],
        scene: ["医院走廊", "办公室"],
        aspect_ratio: ["9:16"]
      },
      suggested_questions: [],
      confidence: 0.9
    },
    tagDraft: {
      subject: ["雨夜医院女主"],
      scene: ["医院走廊", "办公室"],
      aspect_ratio: ["9:16"]
    }
  };
}

async function evaluate(client, expression) {
  const response = await client.send("Runtime.evaluate", {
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
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`Timed out waiting for ${label}.`);
}

async function delay(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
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
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
}
