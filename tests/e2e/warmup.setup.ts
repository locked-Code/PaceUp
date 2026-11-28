import { chromium, type FullConfig } from "@playwright/test";
import { ADMIN_EMAIL, ADMIN_PASSWORD } from "./constants";

// Next.js dev compiles routes on first request. Warming every route here (with
// generous timeouts) keeps individual tests from tripping over 30–60s cold
// compiles on slower machines. Failures are ignored — some routes redirect.
const ROUTES = [
  "/",
  "/pricing",
  "/legal/terms",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password?token=warmup",
  "/verify-phone",
  "/onboarding",
  "/dev/mail",
  "/app",
  "/app/projects",
  "/app/projects/new",
  "/app/tasks",
  "/app/calendar",
  "/app/messages",
  "/app/notifications",
  "/app/settings",
  "/app/billing",
  "/app/ai",
  "/app/portfolio",
  "/app/storage",
  "/app/invitations",
  "/app/search?q=warmup",
  "/app/admin",
  "/app/admin/users",
  "/app/admin/pricing",
  "/app/admin/settings",
  "/app/admin/audit",
];

export default async function warmup(_config: FullConfig) {
  const base = process.env.APP_URL ?? "http://localhost:3100";
  for (const route of ROUTES) {
    const started = Date.now();
    try {
      await fetch(`${base}${route}`, { signal: AbortSignal.timeout(120_000), redirect: "manual" });
    } catch {
      /* warming only */
    }
    const elapsed = Date.now() - started;
    if (elapsed > 5_000) console.log(`[warmup] ${route} ${elapsed}ms`);
  }
  // Route GETs do not compile server actions; the first POST in a run pays the
  // full module compile. Perform one real sign-in so the login action is warm.
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${base}/login`);
    await page.getByLabel("Email").fill(ADMIN_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(ADMIN_PASSWORD);
    const submit = page.getByRole("button", { name: "Sign in" });
    await submit.waitFor({ state: "visible" });
    await submit.click();
    await page.waitForURL(/\/app/, { timeout: 240_000 });
    console.log("[warmup] login action warm");
  } catch (error) {
    console.log(`[warmup] login warmup skipped: ${(error as Error).message.split("\n")[0]}`);
  } finally {
    await browser.close();
  }
}