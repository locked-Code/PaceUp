"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStore } from "@/lib/db";
import { AppError, fail, ok, type ActionResult } from "@/lib/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashToken } from "@/lib/auth/tokens";
import { clearSessionCookie, clientIp, getCurrentUser, requireUser, setSessionCookie } from "@/lib/auth/session";
import { logAudit } from "@/server/access";
import {
  authenticate,
  changePassword,
  createAccount,
  issueEmailVerification,
  issuePhoneOtp,
  requestPasswordReset,
  resetPasswordWithToken,
  verifyEmailToken,
  verifyPhoneCode,
} from "@/server/services/auth";
import { parse, runAction } from "@/server/action-utils";
import {
  appearanceSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  onboardingSchema,
  phoneSchema,
  profileSchema,
  registerSchema,
  resetPasswordSchema,
  type RegisterInput,
} from "@/lib/validators";
import type { User } from "@/lib/types";
import { nowIso, safeNextPath } from "@/lib/utils";

const HOUR = 60 * 60 * 1000;
const FIFTEEN_MIN = 15 * 60 * 1000;
// Tunable so load/acceptance runs from one IP can register many accounts.
const REGISTER_LIMIT = Number(process.env.REGISTER_RATE_LIMIT ?? 6);

function limit(key: string, count: number, windowMs: number, message: string) {
  const result = checkRateLimit(key, count, windowMs);
  if (!result.ok) {
    throw new AppError(`${message} Try again in ${Math.ceil(result.retryAfterMs / 1000)} seconds.`, {
      status: 429,
      code: "rate_limited",
    });
  }
}

export async function registerAction(input: RegisterInput): Promise<
  ActionResult<{ redirectTo: string; devOtpCode?: string; devVerificationToken?: string }>
> {
  return runAction(async () => {
    const ip = await clientIp();
    limit(`register:${ip}`, REGISTER_LIMIT, HOUR, "Too many sign-up attempts.");
    const data = parse(registerSchema, input);
    const { user, devOtpCode, devVerificationToken } = await createAccount(data, ip);
    await setSessionCookie(user);
    return ok({ redirectTo: "/verify-phone", devOtpCode, devVerificationToken }, "Account created.");
  });
}

export async function loginAction(input: {
  email: string;
  password: string;
  next?: string;
}): Promise<ActionResult<{ redirectTo: string }>> {
  return runAction(async () => {
    const ip = await clientIp();
    const data = parse(loginSchema, input);
    limit(`login:${ip}:${data.email.toLowerCase()}`, 8, FIFTEEN_MIN, "Too many sign-in attempts.");
    const user = await authenticate(data.email, data.password, ip);
    await setSessionCookie(user);
    const redirectTo = !user.phoneVerified
      ? "/verify-phone"
      : !user.onboardingComplete
        ? "/onboarding"
        : safeNextPath(input.next);
    return ok({ redirectTo });
  });
}

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  await clearSessionCookie();
  if (user) {
    await logAudit({ actor: user, action: "auth.logout", targetType: "user", targetId: user.id });
  }
  redirect("/");
}

export async function forgotPasswordAction(input: { email: string }): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const ip = await clientIp();
    limit(`forgot:${ip}`, 5, HOUR, "Too many reset requests.");
    const data = parse(forgotPasswordSchema, input);
    await requestPasswordReset(data.email);
    return ok(undefined, "If an account exists for that email, a reset link is on its way.");
  });
}

export async function resetPasswordAction(input: {
  token: string;
  password: string;
  confirm: string;
}): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const ip = await clientIp();
    limit(`reset:${ip}`, 8, HOUR, "Too many attempts.");
    const data = parse(resetPasswordSchema, input);
    await resetPasswordWithToken(data.token, data.password);
    return ok(undefined, "Password updated. You can sign in now.");
  });
}

export async function verifyEmailAction(token: string): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await verifyEmailToken(token);
    revalidatePath("/app", "layout");
    return ok(undefined, `Email verified for ${user.email}.`);
  });
}

export async function resendVerificationAction(): Promise<ActionResult<{ devToken?: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    limit(`resend-verify:${user.id}`, 3, HOUR, "Too many verification emails.");
    if (user.emailVerified) return ok(undefined, "Your email is already verified.");
    const { devVerificationToken } = await issueEmailVerification(user);
    return ok(
      { devToken: process.env.NODE_ENV === "development" ? devVerificationToken : undefined },
      "Verification email sent."
    );
  });
}

export async function verifyPhoneAction(input: { code: string }): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    limit(`verify-phone:${user.id}`, 10, FIFTEEN_MIN, "Too many code attempts.");
    if (!/^\d{6}$/.test(input.code.trim())) return fail("Enter the 6-digit code.");
    await verifyPhoneCode(user.id, input.code);
    revalidatePath("/app", "layout");
    return ok(undefined, "Phone number verified.");
  });
}

export async function startPhoneVerificationAction(input: {
  phone: string;
}): Promise<ActionResult<{ devCode?: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    limit(`start-phone:${user.id}`, 5, FIFTEEN_MIN, "Too many verification attempts.");
    const parsed = phoneSchema.safeParse(input?.phone);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Enter a valid phone number.");
    const updated = (await getStore()
      .collection<User>("users")
      .update(user.id, { phone: parsed.data, phoneVerified: false, updatedAt: nowIso() }))!;
    const code = await issuePhoneOtp(updated);
    return ok({ devCode: process.env.NODE_ENV === "development" ? code : undefined }, "Verification code sent.");
  });
}

export async function resendPhoneAction(): Promise<ActionResult<{ devCode?: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    limit(`resend-otp:${user.id}`, 3, FIFTEEN_MIN, "Too many codes requested.");
    const code = await issuePhoneOtp(user);
    return ok({ devCode: process.env.NODE_ENV === "development" ? code : undefined }, "A new code was sent.");
  });
}

export async function updateProfileAction(input: unknown): Promise<ActionResult<{ requiresPhoneVerification: boolean }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(profileSchema, input);
    const phoneChanged = (data.phone ?? "") !== (user.phone ?? "");
    const updated = await getStore()
      .collection<User>("users")
      .update(user.id, {
        name: data.name,
        phone: data.phone || null,
        ...(phoneChanged ? { phoneVerified: false } : {}),
        country: data.country ? data.country.toUpperCase() : null,
        timezone: data.timezone,
        profession: data.profession || null,
        skills: data.skills,
        experience: data.experience || null,
        bio: data.bio || null,
        website: data.website || null,
        avatarUrl: data.avatarUrl || null,
        socials: data.socials ?? {},
        profileVisibility: data.profileVisibility,
        updatedAt: nowIso(),
      });
    if (phoneChanged && updated?.phone) {
      await issuePhoneOtp(updated);
    }
    revalidatePath("/app", "layout");
    return ok({ requiresPhoneVerification: phoneChanged && Boolean(data.phone) }, "Profile saved.");
  });
}

export async function updateAppearanceAction(input: unknown): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    const prefs = parse(appearanceSchema, input);
    await getStore().collection<User>("users").update(user.id, { prefs, updatedAt: nowIso() });
    revalidatePath("/app", "layout");
    return ok(undefined, "Appearance saved.");
  });
}

export async function changePasswordAction(input: {
  current: string;
  password: string;
  confirm: string;
}): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(changePasswordSchema, input);
    await changePassword(user, data.current, data.password);
    const refreshed = (await getStore().collection<User>("users").get(user.id))!;
    await setSessionCookie(refreshed);
    return ok(undefined, "Password changed. Other sessions were signed out.");
  });
}

export async function completeOnboardingAction(input: unknown): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(onboardingSchema, input);
    await getStore()
      .collection<User>("users")
      .update(user.id, {
        name: data.name,
        profession: data.profession || null,
        country: data.country ? data.country.toUpperCase() : null,
        timezone: data.timezone,
        skills: data.skills,
        bio: data.bio || null,
        onboardingComplete: true,
        updatedAt: nowIso(),
      });
    revalidatePath("/app", "layout");
    return ok(undefined, "Profile ready.");
  });
}

export async function resetTutorialsAction(): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    await getStore()
      .collection<User>("users")
      .update(user.id, { tutorialState: {}, updatedAt: nowIso() });
    return ok(undefined, "Product tour reset.");
  });
}

export async function completeTutorialAction(input: { tutorial: string }): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    await getStore().collection<User>("users").update(user.id, {
      tutorialState: { ...user.tutorialState, [input.tutorial]: true },
      updatedAt: nowIso(),
    });
    return ok(undefined);
  });
}

export async function deleteAccountAction(input: {
  password: string;
  confirm: string;
}): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    if (input.confirm.trim().toUpperCase() !== "DELETE") {
      return fail("Type DELETE to confirm account deletion.");
    }
    const db = getStore();
    if (user.passwordHash) {
      const { verifyPassword } = await import("@/lib/auth/password");
      const valid = await verifyPassword(input.password, user.passwordHash);
      if (!valid) return fail("Password is incorrect.");
    }
    const now = nowIso();
    await db.collection<User>("users").update(user.id, {
      status: "deleted",
      deletedAt: now,
      name: "Deleted member",
      email: `deleted+${user.id}@paceup.invalid`,
      emailNormalized: `deleted+${user.id}@paceup.invalid`,
      phone: null,
      avatarUrl: null,
      bio: null,
      website: null,
      socials: {},
      profession: null,
      skills: [],
      passwordHash: null,
      firebaseUid: null,
      tokenVersion: user.tokenVersion + 1,
      updatedAt: now,
    });
    const tokens = await db.collection("verification_tokens").find({ where: { userId: user.id } });
    for (const token of tokens) await db.collection("verification_tokens").remove(token.id);
    const otps = await db.collection("phone_otps").find({ where: { userId: user.id } });
    for (const otp of otps) await db.collection("phone_otps").remove(otp.id);
    const shares = await db.collection("portfolio_shares").find({ where: { userId: user.id } });
    for (const share of shares) {
      await db.collection("portfolio_shares").update(share.id, { revokedAt: now, updatedAt: now });
    }
    const subscriptions = await db.collection("subscriptions").find({ where: { userId: user.id } });
    for (const sub of subscriptions) {
      await db.collection("subscriptions").update(sub.id, { status: "canceled", canceledAt: now, updatedAt: now });
    }
    await logAudit({ actor: user, action: "account.delete", targetType: "user", targetId: user.id });
    await clearSessionCookie();
    return ok(undefined, "Your account has been deleted.");
  });
}

export async function verifyEmailFromSettingsAction(): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    return ok(undefined, user.emailVerified ? "Your email is already verified." : "Check your inbox.");
  });
}

export async function markAllNotificationsReadAction(): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    const db = getStore();
    const pending = await db
      .collection("notifications")
      .find({ where: { userId: user.id, readAt: null, dismissedAt: null } });
    const now = nowIso();
    for (const notification of pending) {
      await db.collection("notifications").update(notification.id, { readAt: now });
    }
    revalidatePath("/app", "layout");
    return ok(undefined);
  });
}

export async function dismissNotificationAction(id: string): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    const db = getStore();
    const notification = await db.collection("notifications").get(id);
    if (!notification || notification.userId !== user.id) return fail("Notification not found.");
    await db.collection("notifications").update(id, {
      dismissedAt: nowIso(),
      readAt: notification.readAt ?? nowIso(),
    });
    revalidatePath("/app", "layout");
    return ok(undefined);
  });
}

export async function revokeAllSessionsAction(): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    const updated = (await getStore()
      .collection<User>("users")
      .update(user.id, { tokenVersion: user.tokenVersion + 1, updatedAt: nowIso() }))!;
    await setSessionCookie(updated);
    await logAudit({ actor: user, action: "auth.sessions_revoked", targetType: "user", targetId: user.id });
    return ok(undefined, "All other sessions were signed out.");
  });
}

export async function markWelcomeSeenAction(): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    await getStore()
      .collection("notifications")
      .find({ where: { userId: user.id, type: "system", readAt: null } })
      .then(async (rows) => {
        for (const row of rows) {
          await getStore().collection("notifications").update(row.id, { readAt: nowIso() });
        }
      });
    return ok(undefined);
  });
}

// Re-exported for auth pages that need token validation without a session.
export async function checkEmailTokenAction(token: string): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const rows = await getStore()
      .collection("verification_tokens")
      .find({ where: { tokenHash: hashToken(token), type: "email_verification", usedAt: null }, limit: 1 });
    const record = rows[0];
    if (!record) return fail("This verification link is invalid or already used.");
    if (new Date(record.expiresAt).getTime() < Date.now()) return fail("This verification link has expired.");
    return ok(undefined);
  });
}
