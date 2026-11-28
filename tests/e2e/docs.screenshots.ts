import { test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import {
  activateProject,
  createProject,
  loginAdmin,
  signUpAndOnboard,
} from "./helpers";

// Not part of the default suite. Run explicitly with:
//   npx playwright test --project=docs
// Generates the screenshots referenced from the README and docs.

const OUT = path.join(process.cwd(), "docs", "screenshots");

async function shot(page: import("@playwright/test").Page, name: string) {
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false });
}

test.describe.configure({ mode: "serial" });

test("capture member-facing screenshots", async ({ page }) => {
  test.setTimeout(600_000); // first specs to compile auth/project/billing actions
  mkdirSync(OUT, { recursive: true });

  await page.goto("/");
  await shot(page, "01-landing");
  await page.goto("/pricing");
  await shot(page, "02-pricing");
  await page.goto("/login");
  await shot(page, "03-sign-in");

  await signUpAndOnboard(page, { name: "Ada Okonkwo" });
  await shot(page, "04-dashboard");

  await createProject(page, "Website Redesign", "Marketing site refresh for Q4.");
  await activateProject(page);
  await shot(page, "05-project-overview");
  await page.goto(page.url().replace(/\?.*$/, "") + "?tab=plan");
  await shot(page, "06-project-plan");
  await page.goto("/app/calendar");
  await shot(page, "07-calendar");
  await page.goto("/app/billing");
  await shot(page, "08-billing");
  await page.goto("/app/ai");
  await shot(page, "09-ai-studio");
});

test("capture admin screenshots", async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await loginAdmin(page);
  await page.goto("/app/admin");
  await shot(page, "10-admin-overview");
  await page.goto("/app/admin/pricing");
  await shot(page, "11-admin-pricing");
});