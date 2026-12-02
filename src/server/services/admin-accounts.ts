import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { hashPassword, validatePassword } from "@/lib/auth/password";
import { emailSchema } from "@/lib/validators";
import { nowIso } from "@/lib/utils";
import type { User } from "@/lib/types";
import { logAudit } from "@/server/access";
import { findUserByEmail } from "@/server/services/auth";

export interface AdminAccountRow {
  id: string;
  name: string;
  email: string;
  status: User["status"];
  createdAt: string;
  lastLoginAt: string | null;
}

export async function listAdminAccounts(): Promise<AdminAccountRow[]> {
  const rows = await getStore()
    .collection<User>("users")
    .find({ where: { role: "admin" } });
  return rows
    .filter((row) => row.status !== "deleted")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      status: row.status,
      createdAt: row.createdAt,
      lastLoginAt: row.lastLoginAt ?? null,
    }));
}

export interface CreateAdminInput {
  name: string;
  email: string;
  password: string;
}

/**
 * Creates a super-admin sign-in directly from the console. The password is hashed
 * before storage and never returned; the account is email-verified because the
 * super admin provisions it in person.
 */
export async function createAdminAccount(actor: User, input: CreateAdminInput): Promise<User> {
  const email = emailSchema.parse(input.email);
  validatePassword(input.password);
  const name = input.name.trim();
  if (name.length < 2) throw new AppError("Enter the admin's name.", { status: 400 });
  if (name.length > 80) throw new AppError("Keep the name under 80 characters.", { status: 400 });

  const existing = await findUserByEmail(email);
  if (existing) {
    throw new AppError("An account with this email already exists. Promote it from the users table instead.", {
      code: "email_taken",
      status: 409,
    });
  }

  const now = nowIso();
  const normalized = email.trim().toLowerCase();
  const user: User = {
    id: crypto.randomUUID(),
    email: normalized,
    emailNormalized: normalized,
    passwordHash: await hashPassword(input.password),
    name,
    phone: null,
    phoneVerified: false,
    emailVerified: true,
    passcodeHash: null,
    passcodeSetAt: null,
    passcodeScopes: null,
    signupDeviceId: null,
    orgId: null,
    orgRole: null,
    referralCode: null,
    referredBy: null,
    referralDaysEarned: 0,
    referralDaysAvailable: 0,
    tester: false,
    testerInviteId: null,
    policyAcceptances: {},
    country: null,
    timezone: "UTC",
    profession: null,
    skills: [],
    experience: null,
    bio: null,
    website: null,
    socials: {},
    role: "admin",
    status: "active",
    profileVisibility: "members",
    prefs: {
      theme: "system",
      accent: "paceup",
      density: "comfortable",
      fontScale: 100,
      reducedMotion: false,
    },
    onboardingComplete: true,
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
  await logAudit({
    actor,
    action: "admin.account.create",
    targetType: "user",
    targetId: user.id,
    meta: { email: normalized },
  });
  return user;
}

export async function resetAdminPassword(actor: User, userId: string, password: string): Promise<User> {
  validatePassword(password);
  const store = getStore().collection<User>("users");
  const target = await store.get(userId);
  if (!target || target.status === "deleted") throw new AppError("Admin account not found.", { status: 404 });
  if (target.role !== "admin") throw new AppError("This account is not an admin account.", { status: 400 });
  const updated = await store.update(target.id, {
    passwordHash: await hashPassword(password),
    tokenVersion: target.tokenVersion + 1,
    updatedAt: nowIso(),
  });
  if (!updated) throw new AppError("Admin account not found.", { status: 404 });
  await logAudit({
    actor,
    action: "admin.account.password_reset",
    targetType: "user",
    targetId: target.id,
    meta: { email: target.email },
  });
  return updated;
}
