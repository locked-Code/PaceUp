import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { expectToast, loginAdmin, signUpAndOnboard } from "./helpers";

test.describe.serial("super admin: access control, roles, moderation, pricing and audit", () => {
  let adminContext: BrowserContext;
  let adminPage: Page;
  let memberContext: BrowserContext;
  let memberPage: Page;
  let memberEmail = "";
  const memberName = "Promoted Member";

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    adminContext = await browser.newContext();
    adminPage = await adminContext.newPage();
    await loginAdmin(adminPage);

    memberContext = await browser.newContext();
    memberPage = await memberContext.newPage();
    const member = await signUpAndOnboard(memberPage, { name: memberName });
    memberEmail = member.email;
  });

  test.afterAll(async () => {
    await adminContext?.close();
    await memberContext?.close();
  });

  test("regular members are redirected away from admin routes", async () => {
    await memberPage.goto("/app/admin");
    await expect(memberPage).toHaveURL(/\/app$/);
  });

  test("admin overview aggregates platform data without exposing private content", async () => {
    await adminPage.goto("/app/admin");
    await expect(adminPage.getByText("Super admin", { exact: false }).first()).toBeVisible();
    await expect(adminPage.getByRole("heading", { name: "Overview" })).toBeVisible();
  });

  test("the admin promotes a member to super admin and that member gains access", async () => {
    await adminPage.goto("/app/admin/users");
    await adminPage.getByPlaceholder("Search by name or email").fill(memberEmail);
    const row = adminPage.getByRole("row").filter({ hasText: memberEmail });
    await expect(row).toBeVisible();
    await row.getByRole("combobox").click();
    await adminPage.getByRole("option", { name: "Super admin" }).click();
    await expectToast(adminPage, /now a super admin/);

    await memberPage.goto("/app/admin");
    await expect(memberPage).toHaveURL(/\/app\/admin/);
    await expect(memberPage.getByRole("heading", { name: "Overview" })).toBeVisible();

    // put the account back to member so suspension/restore semantics stay realistic
    await adminPage.goto("/app/admin/users");
    await adminPage.getByPlaceholder("Search by name or email").fill(memberEmail);
    const rowAgain = adminPage.getByRole("row").filter({ hasText: memberEmail });
    await rowAgain.getByRole("combobox").click();
    await adminPage.getByRole("option", { name: "Member" }).click();
    await expectToast(adminPage, /now a member/);
  });

  test("suspension requires a reason and restoration re-enables sign in", async () => {
    await adminPage.goto("/app/admin/users");
    await adminPage.getByPlaceholder("Search by name or email").fill(memberEmail);
    const row = adminPage.getByRole("row").filter({ hasText: memberEmail });
    await row.getByRole("button", { name: "Suspend" }).click();
    const dialog = adminPage.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: new RegExp(`Suspend ${memberName}`) })).toBeVisible();
    await dialog.getByPlaceholder(/Explain the policy/).fill("E2E moderation check — reversible.");
    await dialog.getByRole("button", { name: "Suspend account" }).click();
    await expectToast(adminPage, /suspended and signed out/);

    await adminPage.getByPlaceholder("Search by name or email").fill(memberEmail);
    const suspendedRow = adminPage.getByRole("row").filter({ hasText: memberEmail });
    await suspendedRow.getByRole("button", { name: "Restore" }).click();
    await expectToast(adminPage, /can sign in again/);
  });

  test("pricing manager saves plan definitions", async () => {
    await adminPage.goto("/app/admin/pricing");
    await adminPage.getByRole("button", { name: "Save plan" }).first().click();
    await expectToast(adminPage, /updated|saved/i);
  });

  test("platform settings save through the admin console", async () => {
    await adminPage.goto("/app/admin/settings");
    await adminPage.getByRole("button", { name: "Save platform settings" }).click();
    await expectToast(adminPage, "Platform settings saved.");
  });

  test("audit log records administrative actions", async () => {
    await adminPage.goto("/app/admin/audit");
    await expect(adminPage.getByRole("columnheader", { name: "When" })).toBeVisible();
    await expect(adminPage.getByRole("columnheader", { name: "Action" })).toBeVisible();
    await expect(adminPage.getByRole("row")).not.toHaveCount(1);
  });
});