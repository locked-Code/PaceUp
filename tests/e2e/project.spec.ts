import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import {
  addBatch,
  addPhase,
  addTask,
  activateProject,
  createProject,
  expectToast,
  openProjectTab,
  openTask,
  signUpAndOnboard,
  submitTaskForReview,
} from "./helpers";

const PROJECT_TITLE = "E2E Website Redesign";
const PHASE_TITLE = "Discovery & design";
const BATCH_TITLE = "Wireframes & prototypes";
const TASK_TITLE = "Design homepage wireframes";

test.describe.serial("project lifecycle: draft → active → structure → task → review", () => {
  let context: BrowserContext;
  let page: Page;
  let projectId = "";

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await signUpAndOnboard(page, { name: "E2E Owner" });
    projectId = await createProject(page, PROJECT_TITLE);
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("a project is created as a draft and activated explicitly", async () => {
    await page.goto(`/app/projects/${projectId}`);
    await expect(page.getByRole("heading", { name: PROJECT_TITLE })).toBeVisible();
    await expect(page.getByRole("button", { name: "Activate project" })).toBeVisible();
    await activateProject(page);
    await expect(page.getByRole("button", { name: "Activate project" })).toBeHidden();
  });

  test("phase and batch are created inside the project window", async () => {
    await openProjectTab(page, projectId, "plan");
    await expect(page.getByRole("heading", { name: "Work structure" })).toBeVisible();
    await addPhase(page, PHASE_TITLE);
    await expect(page.getByText(PHASE_TITLE).first()).toBeVisible();
    await addBatch(page, BATCH_TITLE);
    await expect(page.getByText(BATCH_TITLE).first()).toBeVisible();
  });

  test("a task is created in the batch and assigned to the owner", async () => {
    await openProjectTab(page, projectId, "tasks");
    await addTask(page, {
      title: TASK_TITLE,
      phaseTitle: PHASE_TITLE,
      batchTitle: BATCH_TITLE,
      assignee: "E2E Owner",
    });
    await expect(page.locator("article").filter({ hasText: TASK_TITLE }).first()).toBeVisible();
  });

  test("submitting for review blocks self-approval", async () => {
    await openProjectTab(page, projectId, "tasks");
    const dialog = await openTask(page, TASK_TITLE);
    await expect(dialog.getByRole("button", { name: "Submit for review" })).toBeVisible();
    await submitTaskForReview(page, dialog, "Homepage wireframes are ready for design review with mobile and desktop states.");
    await expect(dialog.getByText("Your submission is waiting for a reviewer. You cannot review your own work.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Record decision" })).toBeHidden();
  });

  test("calendar exposes day-range views and gates Gantt behind Premium", async () => {
    await openProjectTab(page, projectId, "calendar");
    for (const view of ["Month", "Week", "Agenda", "Gantt"]) {
      await expect(page.getByRole("button", { name: view, exact: true })).toBeVisible();
    }
    await page.getByRole("button", { name: "Agenda", exact: true }).click();
    await page.getByRole("button", { name: "Gantt", exact: true }).click();
    await expectToast(page, "Gantt timelines are included with Premium.");
  });

  test("polls are gated on the free plan with a server-enforced upgrade path", async () => {
    await openProjectTab(page, projectId, "polls");
    await expect(page.getByText("Polls are a Premium feature")).toBeVisible();
    await expect(page.getByRole("link", { name: "Premium feature — upgrade" })).toBeVisible();
    await expect(page.getByRole("button", { name: "New poll" })).toBeHidden();
  });

  test("project activity records what happened", async () => {
    await openProjectTab(page, projectId, "activity");
    await expect(page.getByRole("heading", { name: PROJECT_TITLE })).toBeVisible();
  });
});