import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { createProject, expectToast, openProjectTab, signUpAndOnboard } from "./helpers";

test.describe.serial("billing sandbox activation and premium polls", () => {
  let context: BrowserContext;
  let page: Page;
  let projectId = "";

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    await signUpAndOnboard(page, { name: "Billing Owner" });
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("sandbox checkout runs the real server activation pipeline", async () => {
    await page.goto("/app/billing");
    await expect(page.getByText("Sandbox checkout for local testing", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: /Upgrade to Premium/ }).click();
    await expect(page).toHaveURL(/\/app\/billing\/sandbox\/[0-9a-f-]{8,}/, { timeout: 30_000 });
    await page.getByRole("button", { name: "Confirm sandbox payment" }).click();
    await expectToast(page, "Sandbox payment verified");
  });

  test("entitlements are activated server-side after verification", async () => {
    await page.goto("/app/billing");
    await expect(page.getByText("Current plan")).toBeVisible();
    await expect(page.getByText("Premium", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("0 / 2000")).toBeVisible();
    await expect(page.getByText("100 MB", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Succeeded", { exact: true })).toBeVisible();
  });

  test("a premium project poll can be created, voted and closed", async () => {
    projectId = await createProject(page, "E2E Premium Polls");
    await openProjectTab(page, projectId, "polls");
    await page.getByRole("button", { name: "New poll" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "New poll" })).toBeVisible();
    await dialog.getByRole("textbox").first().fill("Which visual direction fits the homepage best?");
    await dialog.getByPlaceholder("Option 1").fill("Bold and editorial");
    await dialog.getByPlaceholder("Option 2").fill("Clean and calm");
    await dialog.getByRole("button", { name: "Publish poll" }).click();
    await expectToast(page, "Poll published.");

    await expect(page.getByText("Which visual direction fits the homepage best?")).toBeVisible();
    await page.getByRole("button", { name: /Bold and editorial/ }).click();
    await page.getByRole("button", { name: "Vote", exact: true }).click();
    await expect(page.getByText("1 voter")).toBeVisible();
    await page.getByRole("button", { name: "Update vote" }).click();
    await expectToast(page, /vote|updated/i);

    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expectToast(page, "Poll closed.");
    await expect(page.getByText("Closed", { exact: true })).toBeVisible();
  });
});