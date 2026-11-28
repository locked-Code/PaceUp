import { test, expect } from "@playwright/test";

test.describe("mobile layout smoke", () => {
  test("landing page and auth entry render on a phone viewport", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Plan smart/i })).toBeVisible();
    await page.getByRole("link", { name: /Log in|Open dashboard/ }).first().click();
    await expect(page.getByRole("heading", { name: "Sign in to PaceUp" })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  });

  test("registration form is usable on a phone viewport", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await expect(page.getByLabel("Full name")).toBeVisible();
    await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
  });
});