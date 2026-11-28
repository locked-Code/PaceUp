import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import {
  createProject,
  expectToast,
  login,
  logout,
  signUpAndOnboard,
} from "./helpers";

test.describe.serial("files, profile, appearance, security and data controls", () => {
  let context: BrowserContext;
  let page: Page;
  let projectId = "";
  let account: { email: string; password: string };

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    account = await signUpAndOnboard(page, { name: "E2E Settings" });
    projectId = await createProject(page, "E2E Files & Settings");
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("a file uploads through the local storage driver and appears in the project", async () => {
    await page.goto(`/app/projects/${projectId}?tab=resources`);
    await page.getByRole("button", { name: "Upload file" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Upload a file" })).toBeVisible();
    await dialog.locator('input[type="file"]').setInputFiles({
      name: "e2e-notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("PaceUp end-to-end upload verification."),
    });
    await dialog.getByRole("button", { name: "Upload", exact: true }).click();
    await expectToast(page, /uploaded/i);
    await expect(page.getByText("e2e-notes.txt").first()).toBeVisible();
  });

  test("storage page reports the active driver and usage", async () => {
    await page.goto("/app/storage");
    await expect(page.getByText(/Stored on this server \(local driver\)/)).toBeVisible();
    await expect(page.getByText("Used", { exact: true })).toBeVisible();
    await expect(page.getByText("Files", { exact: true })).toBeVisible();
  });

  test("a resource can be deleted with confirmation", async () => {
    await page.goto(`/app/projects/${projectId}?tab=resources`);
    await page.getByRole("button", { name: "Delete resource" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: /Delete “e2e-notes.txt”/ })).toBeVisible();
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expectToast(page, "Resource deleted.");
    await expect(page.getByText("e2e-notes.txt")).toHaveCount(0, { timeout: 30_000 });
  });

  test("profile changes persist", async () => {
    await page.goto("/app/settings");
    await page.getByPlaceholder("Add a skill and press Enter").fill("Accessibility testing");
    await page.getByPlaceholder("Add a skill and press Enter").press("Enter");
    await page.getByPlaceholder("A short introduction for your portfolio").fill("Testing PaceUp end to end.");
    await page.getByRole("button", { name: "Save profile" }).click();
    await expectToast(page, "Profile saved.");
    await page.reload();
    await expect(page.getByText("Accessibility testing", { exact: false }).first()).toBeVisible();
  });

  test("appearance theme and accent persist across reloads", async () => {
    await page.goto("/app/settings");
    await page.getByRole("tab", { name: "Appearance" }).click();
    await page.getByRole("button", { name: "dark", exact: true }).click();
    await page.getByRole("button", { name: "Emerald", exact: true }).click();
    await page.getByRole("button", { name: "Save appearance" }).click();
    await expectToast(page, "Appearance saved.");
    await page.reload();
    await page.getByRole("tab", { name: "Appearance" }).click();
    await expect(page.getByRole("button", { name: "Emerald", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("changing the password rotates the session and the new password works", async () => {
    await page.goto("/app/settings");
    await page.getByRole("tab", { name: "Security" }).click();
    const fields = page.locator('input[type="password"]');
    await fields.nth(0).fill(account.password);
    await fields.nth(1).fill("RotatedPass123!");
    await fields.nth(2).fill("RotatedPass123!");
    await page.getByRole("button", { name: "Update password" }).click();
    await expectToast(page, "Password changed. Other sessions were signed out.");

    await logout(page);
    await login(page, account.email, "RotatedPass123!");
    account.password = "RotatedPass123!";
  });

  test("account data export downloads a JSON document", async () => {
    await page.goto("/app/settings");
    await page.getByRole("tab", { name: "Data & account" }).click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Download my data" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.json$/i);
  });

  test("delete-account dialog enforces typed confirmation and actually deletes the account", async ({ browser }) => {
    const other = await browser.newContext();
    const p = await other.newPage();
    const creds = await signUpAndOnboard(p, { name: "Delete Me" });
    await p.goto("/app/settings");
    await p.getByRole("tab", { name: "Data & account" }).click();
    await p.getByRole("button", { name: "Delete my account" }).click();
    const dialog = p.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Delete your account" })).toBeVisible();
    const deleteButton = dialog.getByRole("button", { name: "Delete account" });
    await expect(deleteButton).toBeDisabled();
    await dialog.locator('input[type="password"]').fill(creds.password);
    await dialog.getByPlaceholder("DELETE").fill("DELETE");
    await expect(deleteButton).toBeEnabled();
    await deleteButton.click();
    await expect(p.locator("[data-sonner-toast]").filter({ hasText: "Your account has been deleted." }).first()).toBeVisible({ timeout: 15_000 });

    await p.goto("/login");
    await p.getByLabel("Email").fill(creds.email);
    await p.getByLabel("Password", { exact: true }).fill(creds.password);
    await p.getByRole("button", { name: "Sign in" }).click();
    await expect(p.getByRole("alert")).toBeVisible();
    await other.close();
  });
});