import { getStore } from "@/lib/db";
import type { User, VerificationToken } from "@/lib/types";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { hashToken, randomToken } from "@/lib/auth/tokens";
import { nowIso } from "@/lib/utils";
import { sendPasswordResetEmail, sendVerificationEmail } from "@/lib/mail";
import { notify } from "@/lib/notify";
import { logAudit } from "@/server/access";
import { AppError } from "@/lib/errors";
import type { RegisterInput } from "@/lib/validators";
import { policyAcceptanceRecord, startTrial } from "./trials";
import { redeemTesterCode, validateTesterCode } from "./testers";

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;

function makeReferralCode(): string {
  return `PU${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

function defaultUserFields(email: string): Pick<User, "email" | "emailNormalized"> {
  const normalized = email.trim().toLowerCase();
  return { email: normalized, emailNormalized: normalized };
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const rows = await getStore()
    .collection<User>("users")
    .find({ where: { emailNormalized: email.trim().toLowerCase() }, limit: 1 });
  return rows[0] ?? null;
}

export async function findUserByFirebaseUid(uid: string): Promise<User | null> {
  const rows = await getStore()
    .collection<User>("users")
    .find({ where: { firebaseUid: uid }, limit: 1 });
  return rows[0] ?? null;
}

interface CreatedAccount {
  user: User;
  devOtpCode?: string;
  devVerificationToken?: string;
  trialStarted?: boolean;
}

export async function createAccount(input: RegisterInput, ip: string, deviceId: string): Promise<CreatedAccount> {
  const existing = await findUserByEmail(input.email);
  if (existing) {
    throw new AppError("An account with this email already exists. Try signing in instead.", {
      code: "email_taken",
      status: 409,
    });
  }
  const testerCode = input.testerCode?.trim();
  if (testerCode) await validateTesterCode(testerCode);

  const now = nowIso();
  const id = crypto.randomUUID();
  const referralCode = makeReferralCode();
  const user: User = {
    id,
    ...defaultUserFields(input.email),
    passwordHash: await hashPassword(input.password),
    name: input.name.trim(),
    phone: input.phone?.trim() || null,
    phoneVerified: false,
    emailVerified: false,
    passcodeHash: null,
    passcodeSetAt: null,
    signupDeviceId: deviceId,
    referralCode,
    referredBy: null,
    referralDaysEarned: 0,
    referralDaysAvailable: 0,
    policyAcceptances: policyAcceptanceRecord(),
    country: input.country ? input.country.toUpperCase() : null,
    timezone: input.timezone || "UTC",
    profession: input.profession?.trim() || null,
    skills: [],
    experience: null,
    bio: null,
    website: null,
    socials: {},
    role: "user",
    status: "active",
    profileVisibility: "members",
    prefs: {
      theme: "system",
      accent: "paceup",
      density: "comfortable",
      fontScale: 100,
      reducedMotion: false,
    },
    onboardingComplete: false,
    tutorialState: {},
    lastLoginAt: null,
    tokenVersion: 1,
    storagePackageId: null,
    extraStorageMb: 0,
    firebaseUid: null,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<User>("users").insert(user);

  const { devVerificationToken } = await issueEmailVerification(user);
  let tester = null;
  if (testerCode) {
    tester = await redeemTesterCode(testerCode, user.id);
    await getStore().collection<User>("users").update(user.id, {
      tester: true,
      testerInviteId: tester.id,
      updatedAt: nowIso(),
    });
    user.tester = true;
    user.testerInviteId = tester.id;
  }
  const trial = await startTrial(user, deviceId, { force: Boolean(tester) });

  await notify({
    userId: user.id,
    type: "system",
    title: tester ? "Tester access started" : trial.started ? "Your 7-day trial has started" : "Welcome back to PaceUp",
    body: trial.started
      ? `Create up to 3 projects, invite your team and plan your first delivery. ${tester ? "Tester access lasts 7 days, then the workspace moves to the Free plan." : "After the 7-day trial you keep the Free plan with 2 projects and 20 MB of storage."}`
      : "This device has already used its 7-day trial, so your account starts on the Free plan: 2 projects, 20 MB of storage and 20 AI assists per month. Upgrade anytime for more.",
    href: trial.started ? "/onboarding" : "/app/billing",
  });

  await logAudit({
    actor: { id: user.id, email: user.email },
    action: "auth.register",
    targetType: "user",
    targetId: user.id,
    ip,
    meta: { deviceId, trialStarted: trial.started },
  });

  return {
    user,
    devVerificationToken: process.env.NODE_ENV === "development" ? devVerificationToken : undefined,
    trialStarted: trial.started,
  };
}

export async function issueEmailVerification(user: User): Promise<{ devVerificationToken?: string }> {
  const db = getStore();
  const tokens = db.collection<VerificationToken>("verification_tokens");
  const older = await tokens.find({
    where: { userId: user.id, type: "email_verification", usedAt: null },
  });
  for (const old of older) await tokens.update(old.id, { usedAt: nowIso() });

  const token = randomToken(32);
  const now = nowIso();
  await tokens.insert({
    id: crypto.randomUUID(),
    userId: user.id,
    type: "email_verification",
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS).toISOString(),
    usedAt: null,
    createdAt: now,
    updatedAt: now,
  });
  await sendVerificationEmail(user.email, token);
  return { devVerificationToken: token };
}

export async function verifyEmailToken(token: string): Promise<User> {
  const tokens = getStore().collection<VerificationToken>("verification_tokens");
  const rows = await tokens.find({
    where: { tokenHash: hashToken(token), type: "email_verification", usedAt: null },
    limit: 1,
  });
  const record = rows[0];
  if (!record) throw new AppError("This verification link is invalid or has already been used.", { status: 400 });
  if (new Date(record.expiresAt).getTime() < Date.now()) {
    throw new AppError("This verification link has expired. Request a new one from your settings.", {
      status: 400,
    });
  }
  const user = await getStore().collection<User>("users").get(record.userId);
  if (!user) throw new AppError("Account not found.", { status: 404 });
  const now = nowIso();
  await tokens.update(record.id, { usedAt: now });
  return (await getStore().collection<User>("users").update(user.id, { emailVerified: true, updatedAt: now }))!;
}

export async function authenticate(email: string, password: string, ip: string): Promise<User> {
  const user = await findUserByEmail(email);
  if (!user || user.deletedAt) {
    throw new AppError("Email or password is incorrect.", { status: 401, code: "invalid_credentials" });
  }
  if (user.status === "suspended") {
    throw new AppError("This account is suspended. Contact support if you believe this is a mistake.", {
      status: 403,
      code: "suspended",
    });
  }
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    await logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: "auth.login_failed",
      targetType: "user",
      targetId: user.id,
      ip,
    });
    throw new AppError("Email or password is incorrect.", { status: 401, code: "invalid_credentials" });
  }
  const updated = (await getStore()
    .collection<User>("users")
    .update(user.id, { lastLoginAt: nowIso() }))!;
  await logAudit({
    actor: { id: user.id, email: user.email },
    action: "auth.login",
    targetType: "user",
    targetId: user.id,
    ip,
  });
  return updated;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const user = await findUserByEmail(email);
  if (!user || user.deletedAt) return;
  const db = getStore();
  const tokens = db.collection<VerificationToken>("verification_tokens");
  const older = await tokens.find({ where: { userId: user.id, type: "password_reset", usedAt: null } });
  for (const old of older) await tokens.update(old.id, { usedAt: nowIso() });

  const token = randomToken(32);
  const now = nowIso();
  await tokens.insert({
    id: crypto.randomUUID(),
    userId: user.id,
    type: "password_reset",
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + RESET_TTL_MS).toISOString(),
    usedAt: null,
    createdAt: now,
    updatedAt: now,
  });
  await sendPasswordResetEmail(user.email, token);
  await logAudit({ actorId: user.id, actorEmail: user.email, action: "auth.password_reset_requested", targetType: "user", targetId: user.id });
}

export async function resetPasswordWithToken(token: string, newPassword: string): Promise<void> {
  const db = getStore();
  const tokens = db.collection<VerificationToken>("verification_tokens");
  const rows = await tokens.find({
    where: { tokenHash: hashToken(token), type: "password_reset", usedAt: null },
    limit: 1,
  });
  const record = rows[0];
  if (!record) throw new AppError("This reset link is invalid or has already been used.", { status: 400 });
  if (new Date(record.expiresAt).getTime() < Date.now()) {
    throw new AppError("This reset link has expired. Request a new one.", { status: 400 });
  }
  const user = await db.collection<User>("users").get(record.userId);
  if (!user) throw new AppError("Account not found.", { status: 404 });
  const now = nowIso();
  await tokens.update(record.id, { usedAt: now });
  await db.collection<User>("users").update(user.id, {
    passwordHash: await hashPassword(newPassword),
    tokenVersion: user.tokenVersion + 1,
    updatedAt: now,
  });
  await logAudit({ actor: { id: user.id, email: user.email }, action: "auth.password_reset", targetType: "user", targetId: user.id });
}

export async function changePassword(user: User, current: string, next: string): Promise<void> {
  const valid = await verifyPassword(current, user.passwordHash);
  if (!valid) {
    if (!user.passwordHash) {
      throw new AppError("This account uses social sign-in. Set a password via password reset.", {
        status: 400,
      });
    }
    throw new AppError("Your current password is incorrect.", { status: 400 });
  }
  await getStore().collection<User>("users").update(user.id, {
    passwordHash: await hashPassword(next),
    tokenVersion: user.tokenVersion + 1,
    updatedAt: nowIso(),
  });
  await logAudit({ actor: user, action: "auth.password_changed", targetType: "user", targetId: user.id });
}

export async function provisionFirebaseUser(input: {
  uid: string;
  email: string;
  name?: string;
  avatarUrl?: string;
}): Promise<User> {
  const db = getStore();
  let user = await findUserByFirebaseUid(input.uid);
  if (!user) user = await findUserByEmail(input.email);
  const now = nowIso();

  if (!user) {
    const id = crypto.randomUUID();
    const created: User = {
      id,
      ...defaultUserFields(input.email),
      passwordHash: null,
      name: input.name?.trim() || input.email.split("@")[0],
      avatarUrl: input.avatarUrl ?? null,
      phone: null,
      phoneVerified: false,
      emailVerified: true,
      country: null,
      timezone: "UTC",
      profession: null,
      skills: [],
      experience: null,
      bio: null,
      website: null,
      socials: {},
      role: "user",
      status: "active",
      profileVisibility: "members",
      prefs: { theme: "system", accent: "paceup", density: "comfortable", fontScale: 100, reducedMotion: false },
      onboardingComplete: false,
      tutorialState: {},
      lastLoginAt: now,
      tokenVersion: 1,
      storagePackageId: null,
      extraStorageMb: 0,
      firebaseUid: input.uid,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await db.collection<User>("users").insert(created);
    return created;
  }

  if (user.status === "suspended") throw new AppError("This account is suspended.", { status: 403 });
  return (await db.collection<User>("users").update(user.id, {
    firebaseUid: input.uid,
    emailVerified: true,
    lastLoginAt: now,
    updatedAt: now,
  }))!;
}
