import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import {
  addBatch,
  addPhase,
  addTask,
  activateProject,
  createProject,
  dismissTour,
  expectToast,
  openProjectTab,
  openTask,
  signUpAndOnboard,
  submitTaskForReview,
} from "./helpers";

const PHASE_TITLE = "Build";
const BATCH_TITLE = "Landing page";
const TASK_TITLE = "Ship responsive hero section";

test.describe.serial("team invitations and reviewer approval", () => {
  let ownerContext: BrowserContext;
  let reviewerContext: BrowserContext;
  let ownerPage: Page;
  let reviewerPage: Page;
  let projectId = "";
  let reviewerName = "E2E Reviewer";
  let reviewerEmail = "";

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    test.setTimeout(600_000); // first spec to exercise hierarchy/task server actions
    ownerContext = await browser.newContext();
    ownerPage = await ownerContext.newPage();
    await signUpAndOnboard(ownerPage, { name: "E2E Owner" });
    projectId = await createProject(ownerPage, "E2E Review Pipeline");
    await activateProject(ownerPage);
    await openProjectTab(ownerPage, projectId, "plan");
    await addPhase(ownerPage, PHASE_TITLE);
    await addBatch(ownerPage, BATCH_TITLE);
    await openProjectTab(ownerPage, projectId, "tasks");
    await addTask(ownerPage, {
      title: TASK_TITLE,
      phaseTitle: PHASE_TITLE,
      batchTitle: BATCH_TITLE,
      assignee: "E2E Owner",
    });
    const dialog = await openTask(ownerPage, TASK_TITLE);
    await submitTaskForReview(ownerPage, dialog, "Hero section implemented and verified on mobile and desktop breakpoints.");

    reviewerContext = await browser.newContext();
    reviewerPage = await reviewerContext.newPage();
    const reviewer = await signUpAndOnboard(reviewerPage, { name: reviewerName });
    reviewerEmail = reviewer.email;
  });

  test.afterAll(async () => {
    await ownerContext?.close();
    await reviewerContext?.close();
  });

  test("the owner invites an existing account as reviewer", async () => {
    await openProjectTab(ownerPage, projectId, "members");
    await ownerPage.getByRole("button", { name: "Invite member" }).click();
    const dialog = ownerPage.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: /Invite to E2E Review Pipeline/ })).toBeVisible();
    await dialog.getByPlaceholder("teammate@example.com").fill(reviewerEmail);
    await dialog.getByRole("combobox").click();
    await ownerPage.getByRole("option", { name: /Reviewer/ }).click();
    await dialog.getByRole("button", { name: "Send invitation" }).click();
    await expectToast(ownerPage, /invitation/i);
    await expect(ownerPage.getByText("Pending invitations")).toBeVisible();
    await expect(ownerPage.getByText(reviewerEmail)).toBeVisible();
  });

  test("the invited member accepts and joins the project", async () => {
    await reviewerPage.goto("/app/invitations");
    await expect(reviewerPage.getByText("E2E Review Pipeline").first()).toBeVisible();
    await reviewerPage.getByRole("button", { name: "Accept & join" }).click();
    await expectToast(reviewerPage, /joined/i);
    await reviewerPage.goto("/app/invitations");
    await expect(reviewerPage.getByText("No pending invitations")).toBeVisible();
  });

  test("the submission appears in the reviewer's queue and is approved", async () => {
    await reviewerPage.goto("/app/tasks");
    await reviewerPage.getByRole("button", { name: "Waiting on my review" }).click();
    const taskLink = reviewerPage.getByRole("link", { name: new RegExp(TASK_TITLE) }).first();
    await expect(taskLink).toBeVisible();
    await taskLink.click();
    const dialog = reviewerPage.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: TASK_TITLE })).toBeVisible();
    await expect(dialog.getByText("Review this submission")).toBeVisible();
    await dialog.getByPlaceholder("Explain your decision (required)").fill("Verified responsive behaviour and sign-off criteria.");
    await dialog.getByRole("button", { name: "Record decision" }).click();
    await expectToast(reviewerPage, "Task approved and marked complete.");
  });

  test("approved work becomes locked history", async () => {
    await reviewerPage.goto(`/app/projects/${projectId}?tab=tasks`);
    const dialog = await openTask(reviewerPage, TASK_TITLE);
    await expect(dialog.getByText("Approved tasks are locked as history.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Edit" })).toBeHidden();
    await expect(dialog.getByRole("button", { name: "Delete" })).toBeHidden();
  });

  test("the owner's review queue no longer lists the task", async () => {
    await ownerPage.goto("/app/tasks");
    await ownerPage.getByRole("button", { name: "Waiting on my review" }).click();
    await expect(ownerPage.getByText("Nothing waiting on your review")).toBeVisible();
    await dismissTour(ownerPage);
  });
});