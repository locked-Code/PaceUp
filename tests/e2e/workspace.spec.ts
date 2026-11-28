import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import {
  addBatch,
  addPhase,
  addTask,
  activateProject,
  createProject,
  expectHonestAiBanner,
  openProjectTab,
  signUpAndOnboard,
} from "./helpers";

const PROJECT_TITLE = "E2E Workspace Hub";
const TASK_TITLE = "Wire the workspace notifications";

test.describe.serial("workspace surfaces: search, chat, notifications, calendar, AI, portfolio", () => {
  let context: BrowserContext;
  let page: Page;
  let projectId = "";

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await signUpAndOnboard(page, { name: "E2E Workspace" });
    projectId = await createProject(page, PROJECT_TITLE);
    await activateProject(page);
    await openProjectTab(page, projectId, "plan");
    await addPhase(page, "Delivery");
    await addBatch(page, "Notifications");
    await openProjectTab(page, projectId, "tasks");
    await addTask(page, {
      title: TASK_TITLE,
      phaseTitle: "Delivery",
      batchTitle: "Notifications",
      assignee: "E2E Workspace",
    });
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("global search finds projects and tasks with q", async () => {
    await page.goto("/app/search?q=Workspace");
    await expect(page.getByRole("heading", { name: /Results for “Workspace”/ })).toBeVisible();
    await expect(page.getByText(PROJECT_TITLE).first()).toBeVisible();
    await expect(page.getByText(TASK_TITLE).first()).toBeVisible();
  });

  test("notifications can be marked read", async () => {
    await page.goto("/app/notifications");
    await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
    const markAll = page.getByRole("button", { name: /Mark all read/ });
    if (await markAll.count()) {
      await markAll.click();
      await expect(page.getByText("All notifications marked as read.")).toBeVisible();
    } else {
      await expect(page.getByText("You're all caught up")).toBeVisible();
    }
  });

  test("project chat posts and renders a message", async () => {
    await openProjectTab(page, projectId, "chat");
    await expect(page.getByText("Project chat")).toBeVisible();
    const message = `E2E chat message ${Date.now()}`;
    await page.getByPlaceholder(/Write a message/).fill(message);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText(message)).toBeVisible();
  });

  test("global calendar switches between month, week and agenda", async () => {
    await page.goto("/app/calendar");
    await page.getByRole("button", { name: /^week$/i }).click();
    await page.getByRole("button", { name: /^agenda$/i }).click();
    await page.getByRole("button", { name: /^month$/i }).click();
    await expect(page.getByRole("button", { name: "Today" })).toBeVisible();
  });

  test("messages page lists workspace conversations", async () => {
    await page.goto("/app/messages");
    await expect(page.getByRole("heading", { name: "Messages" })).toBeVisible();
  });

  test("AI studio reports unconfigured Gemini honestly and offers no fake output", async () => {
    await page.goto("/app/ai");
    await expect(page.getByRole("heading", { name: /AI studio/i })).toBeVisible();
    await expectHonestAiBanner(page);
  });

  test("portfolio and pricing surfaces render", async () => {
    await page.goto("/app/portfolio");
    await expect(page.getByRole("heading", { name: "Portfolio", level: 1 })).toBeVisible();
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { name: "Plans that scale with the work" })).toBeVisible();
    await expect(page.getByText("Premium", { exact: false }).first()).toBeVisible();
  });
});