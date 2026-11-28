import { test, expect } from "@playwright/test";
import {
  completeOnboarding,
  dismissTour,
  login,
  logout,
  signUp,
  signUpAndOnboard,
  uniqueEmail,
} from "./helpers";

test.describe("authentication and onboarding", () => {
  test("marketing landing page renders the product and pricing entry points", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Plan smart/i })).toBeVisible();
    await expect(page.getByRole("link", { name: "Pricing", exact: true }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Start free|Open dashboard/ }).first()).toBeVisible();
  });

  test("protected routes redirect anonymous visitors to sign in", async ({ page }) => {
    await page.goto("/app/projects");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: "Sign in to PaceUp" })).toBeVisible();
  });

  test("registration requires accepting the terms", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Terms Tester");
    await page.getByLabel("Email").fill(uniqueEmail("terms"));
    await page.getByLabel("Phone number").fill("+254700111222");
    await page.getByLabel("Password", { exact: true }).fill("StrongPass123!");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("You must accept the terms and privacy notice.")).toBeVisible();
    await expect(page).toHaveURL(/\/register/);
  });

  test("sign up, phone OTP verification and onboarding reach the dashboard", async ({ page }) => {
    const user = await signUp(page);

    await completeOnboarding(page);
    await expect(page).toHaveURL(/\/app(\?.*)?$/);

    // Fresh accounts see a role-aware guided tour, not fabricated sample data.
    await expect(page.getByText("Getting started")).toBeVisible();
    await dismissTour(page);
    await expect(page.getByText("Getting started")).toBeHidden();

    // Session-management: signing out revokes access.
    await logout(page);
    await login(page, user.email, user.password);
    await expect(page.getByRole("heading", { name: /Good (morning|afternoon|evening)/ })).toBeVisible();
  });

  test("welcome-back sign in and wrong-password rejection", async ({ page }) => {
    const user = await signUpAndOnboard(page);
    await logout(page);

    await page.goto("/login");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill("WrongPass123!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);

    await login(page, user.email, user.password);
    await expect(page.getByRole("heading", { name: /Good (morning|afternoon|evening)/ })).toBeVisible();
  });

  test("forgot-password request shows the check-your-inbox state", async ({ page }) => {
    const user = await signUpAndOnboard(page);
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(user.email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to sign in" })).toBeVisible();
  });

  test("password reset rejects an invalid token", async ({ page }) => {
    await page.goto("/reset-password?token=definitely-not-a-real-token");
    await page.getByLabel("New password").fill("AnotherPass123!");
    await page.getByLabel("Confirm password").fill("AnotherPass123!");
    await page.getByRole("button", { name: "Update password" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
  });
});