import { getStore } from "@/lib/db";
import type { PhoneOtp, User, VerificationToken } from "@/lib/types";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { hashToken, numericCode, randomToken, safeEqual } from "@/lib/auth/tokens";
import { nowIso } from "@/lib/utils";
import { sendPasswordResetEmail, sendSms, sendVerificationEmail } from "@/lib/mail";
import { notify } from "@/lib/notify";
import { logAudit } from "@/server/access";
import { AppError } from "@/lib/errors";
import type { RegisterInput } from "@/lib/validators";

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;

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
}

export async function createAccount(input: RegisterInput, ip: string): Promise<CreatedAccount> {
  const existing = await findUserByEmail(input.email);
  if (existing) {
    throw new AppError("An account with this email already exists. Try signing in instead.", {
      code: "email_taken",
      status: 409,
    });
  }

  const now = nowIso();
  const id = crypto.randomUUID();
  const user: User = {
    id,
    ...defaultUserFields(input.email),
    passwordHash: await hashPassword(input.password),
    name: input.name.trim(),
    phone: input.phone?.trim() || null,
    phoneVerified: false,
    emailVerified: false,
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
  const devOtpCode = await issuePhoneOtp(user);

  await notify({
    userId: user.id,
    type: "system",
    title: "Welcome to PaceUp",
    body: "Verify your phone number, complete your profile and create your first project.",
    href: "/app",
  });

  await logAudit({
    actor: { id: user.id, email: user.email },
    action: "auth.register",
    targetType: "user",
    targetId: user.id,
    ip,
  });

  return {
    user,
    devOtpCode: process.env.NODE_ENV === "development" ? devOtpCode : undefined,
    devVerificationToken: process.env.NODE_ENV === "development" ? devVerificationToken : undefined,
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

export async function issuePhoneOtp(user: User): Promise<string> {
  if (!user.phone) throw new AppError("Add a phone number to your profile first.", { status: 400 });
  const db = getStore();
  const otps = db.collection<PhoneOtp>("phone_otps");
  const older = await otps.find({ where: { userId: user.id, usedAt: null } });
  for (const old of older) await otps.update(old.id, { usedAt: nowIso() });

  const code = numericCode(6);
  const now = nowIso();
  await otps.insert({
    id: crypto.randomUUID(),
    userId: user.id,
    phone: user.phone,
    codeHash: hashToken(code),
    expiresAt: new Date(Date.now() + OTP_TTL_MS).toISOString(),
    attempts: 0,
    usedAt: null,
    createdAt: now,
    updatedAt: now,
  });
  await sendSms(user.phone, `Your PaceUp verification code is ${code}. It expires in 10 minutes.`, "otp");
  return code;
}

export async function verifyPhoneCode(userId: string, code: string): Promise<User> {
  const db = getStore();
  const otps = db.collection<PhoneOtp>("phone_otps");
  const rows = await otps.find({ where: { userId, usedAt: null }, orderBy: { field: "createdAt", direction: "desc" }, limit: 1 });
  const record = rows[0];
  if (!record) throw new AppError("Request a new verification code.", { status: 400 });
  if (new Date(record.expiresAt).getTime() < Date.now()) {
    throw new AppError("This code has expired. Request a new one.", { status: 400 });
  }
  if (record.attempts >= 5) {
    throw new AppError("Too many incorrect attempts. Request a new code.", { status: 429 });
  }
  if (!safeEqual(hashToken(code.trim()), record.codeHash)) {
    await otps.update(record.id, { attempts: record.attempts + 1 });
    throw new AppError("That code is not correct.", { status: 400 });
  }
  const now = nowIso();
  await otps.update(record.id, { usedAt: now });
  const user = await db.collection<User>("users").update(record.userId, { phoneVerified: true, updatedAt: now });
  if (!user) throw new AppError("Account not found.", { status: 404 });
  await logAudit({ actor: { id: user.id, email: user.email }, action: "auth.phone_verified", targetType: "user", targetId: user.id });
  return user;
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
