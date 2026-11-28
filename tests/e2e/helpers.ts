import { expect, type Locator, type Page } from "@playwright/test";
import { ADMIN_EMAIL, ADMIN_PASSWORD, STRONG_PASSWORD } from "./constants";

let seq = 0;

export function uniqueEmail(prefix = "user") {
  seq += 1;
  return `${prefix}.${Date.now()}.${seq}@example.com`;
}

export function uniquePhone() {
  seq += 1;
  return `+2547${String(10000000 + (Date.now() % 89999999) + seq).slice(0, 8)}`;
}

export type Credentials = { name: string; email: string; password: string };

export async function signUp(
  page: Page,
  opts: { name?: string; email?: string; password?: string; phone?: string } = {}
): Promise<Credentials> {
  const credentials: Credentials = {
    name: opts.name ?? "E2E Owner",
    email: opts.email ?? uniqueEmail("owner"),
    password: opts.password ?? STRONG_PASSWORD,
  };
  await page.goto("/register");
  await page.getByLabel("Full name").fill(credentials.name);
  await page.getByLabel("Email").fill(credentials.email);
  await page.getByLabel("Phone number").fill(opts.phone ?? uniquePhone());
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("checkbox").click();
  const submit = page.getByRole("button", { name: "Create account" });
  await expect(submit).toBeEnabled();
  await Promise.all([page.waitForURL(/\/verify-phone/, { timeout: 90_000 }), submit.click()]);

  await expect(page.getByRole("heading", { name: "Verify your phone" })).toBeVisible();
  const otp = await page.evaluate(() => sessionStorage.getItem("paceup_dev_otp"));
  if (!otp) throw new Error("Dev OTP was not exposed — SMS provider may be configured in this environment.");
  await page.getByLabel("6-digit code").fill(otp);
  await Promise.all([
    page.waitForURL(/\/onboarding/, { timeout: 60_000 }),
    page.getByRole("button", { name: "Verify and continue" }).click(),
  ]);
  return credentials;
}

export async function completeOnboarding(page: Page) {
  await expect(page.getByRole("heading", { name: "Make PaceUp yours" })).toBeVisible();
  await page.getByLabel(/Profession/).fill("Product designer");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator("#country").selectOption({ label: "Kenya" });
  await page.locator("#timezone").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByPlaceholder("What do you work on? What are you known for?").fill("E2E test account for PaceUp workflows.");
  await Promise.all([
    page.waitForURL(/\/app(\?.*)?$/, { timeout: 60_000 }),
    page.getByRole("button", { name: "Finish setup" }).click(),
  ]);
}

export async function signUpAndOnboard(page: Page, opts: Parameters<typeof signUp>[1] = {}) {
  const credentials = await signUp(page, opts);
  await completeOnboarding(page);
  return credentials;
}

export async function dismissTour(page: Page) {
  const dismiss = page.getByRole("button", { name: "Dismiss tour" });
  if (await dismiss.count()) {
    await dismiss.first().click().catch(() => undefined);
  }
}

export async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const submit = page.getByRole("button", { name: "Sign in" });
  await expect(submit).toBeEnabled();
  await Promise.all([page.waitForURL(/\/app/, { timeout: 90_000 }), submit.click()]);
  await dismissTour(page);
}

export async function loginAdmin(page: Page) {
  await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
}

export async function logout(page: Page) {
  await page.getByRole("button", { name: "Account menu" }).click();
  const signOut = page.getByRole("button", { name: "Sign out" });
  await signOut.waitFor({ state: "visible" });
  await Promise.all([page.waitForURL(/\/(login|)$/, { timeout: 90_000 }), signOut.click()]);
}

export async function expectToast(page: Page, text: string | RegExp) {
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: text });
  await expect(toast.first()).toBeVisible({ timeout: 15_000 });
}

export async function chooseRadix(page: Page, trigger: Locator, option: string | RegExp) {
  await trigger.click();
  await page.getByRole("option", { name: option }).click();
}

export async function createProject(page: Page, title: string, description = "End-to-end verification project.") {
  await page.goto("/app/projects/new");
  await page.getByPlaceholder("e.g. Mobile app launch — Q1").fill(title);
  await page.getByPlaceholder(/What is this project/).fill(description);
  await Promise.all([
    page.waitForURL(/\/app\/projects\/[0-9a-f-]{8,}/, { timeout: 60_000 }),
    page.getByRole("button", { name: "Create draft project" }).click(),
  ]);
  const projectId = new URL(page.url()).pathname.split("/").pop()!;
  return projectId;
}

export async function activateProject(page: Page) {
  await page.getByRole("button", { name: "Activate project" }).click();
  await expectToast(page, "Project activated");
}

export async function openProjectTab(page: Page, projectId: string, tab: string) {
  await page.goto(`/app/projects/${projectId}?tab=${tab}`);
}

export async function addPhase(page: Page, title: string) {
  await page.getByRole("button", { name: /Create phase/i }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: /New phase/i })).toBeVisible();
  await dialog.getByRole("textbox").first().fill(title);
  await dialog.getByRole("button", { name: "Create phase" }).click();
  await expectToast(page, /added|saved/i);
  await expect(dialog).toBeHidden({ timeout: 30_000 });
}

export async function addBatch(page: Page, title: string) {
  await page.getByRole("button", { name: /^Batch$/ }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: /New batch/i })).toBeVisible();
  await dialog.getByRole("textbox").first().fill(title);
  await dialog.getByRole("button", { name: "Create batch" }).click();
  await expectToast(page, /added|saved/i);
  await expect(dialog).toBeHidden({ timeout: 30_000 });
}

export async function addTask(
  page: Page,
  opts: { title: string; phaseTitle: string; batchTitle: string; assignee: string }
) {
  await page.getByRole("button", { name: "New task" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "New task" })).toBeVisible();
  await dialog.getByRole("textbox").first().fill(opts.title);

  const combos = dialog.getByRole("combobox");
  await chooseRadix(page, combos.nth(0), opts.phaseTitle);
  await chooseRadix(page, combos.nth(1), opts.batchTitle);

  await dialog.getByRole("checkbox", { name: new RegExp(opts.assignee, "i") }).first().click();
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expectToast(page, /Task created/);

  const detail = page.getByRole("dialog");
  if (await detail.count()) {
    const close = detail.getByRole("button", { name: "Close", exact: true });
    if (await close.count()) await close.first().click();
  }
}

export async function openTask(page: Page, title: string) {
  await page.locator("article").filter({ hasText: title }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: title })).toBeVisible();
  return dialog;
}

export async function submitTaskForReview(page: Page, dialog: Locator, note: string) {
  await dialog.getByRole("button", { name: "Submit for review" }).click();
  await dialog.locator("textarea").first().fill(note);
  await dialog.getByRole("button", { name: "Submit", exact: true }).click();
  await expectToast(page, "Submitted for review.");
}

export async function expectHonestAiBanner(page: Page) {
  await expect(page.getByText(/Gemini is not configured on this deployment/)).toBeVisible();
}