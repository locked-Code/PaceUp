import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { logAudit } from "@/server/access";
import type { User } from "@/lib/types";
import { findUserByEmail, findUserByFirebaseUid } from "./auth";

export interface OAuthProfile {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  avatarUrl: string | null;
  provider: "google" | "github";
}

function clientConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID
  );
}

/** OAuth buttons render only when the browser-side Firebase config exists. */
export function oauthProvidersVisible(): { google: boolean; github: boolean } {
  const visible = clientConfigured();
  return { google: visible, github: visible };
}

export async function verifyFirebaseIdToken(idToken: string): Promise<OAuthProfile> {
  if (!process.env.FIREBASE_PROJECT_ID) {
    throw new AppError(
      "Social sign-in is not available on this deployment. Configure Firebase Admin credentials or continue with email.",
      { status: 501, code: "oauth_not_configured" }
    );
  }

  const { getApps, initializeApp, cert, applicationDefault } = await import("firebase-admin/app");
  const { getAuth } = await import("firebase-admin/auth");

  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const key = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
    initializeApp(
      key && clientEmail
        ? { credential: cert({ projectId, clientEmail, privateKey: key }), projectId }
        : { credential: applicationDefault(), projectId }
    );
  }

  let decoded;
  try {
    decoded = await getAuth().verifyIdToken(idToken, true);
  } catch {
    throw new AppError("That sign-in token could not be verified. Please try again.", {
      status: 401,
      code: "invalid_token",
    });
  }

  const providerId = decoded.firebase?.sign_in_provider ?? "";
  const provider = providerId === "github.com" ? "github" : "google";
  if (providerId !== "github.com" && providerId !== "google.com") {
    throw new AppError("Only Google and GitHub sign-in are supported.", { status: 400, code: "provider_unsupported" });
  }
  if (!decoded.email || !decoded.email_verified) {
    throw new AppError("Your provider did not return a verified email address.", {
      status: 400,
      code: "email_unverified",
    });
  }

  return {
    uid: decoded.uid,
    email: decoded.email.trim().toLowerCase(),
    emailVerified: true,
    name: (decoded.name as string | undefined)?.trim() || decoded.email.split("@")[0],
    avatarUrl: (decoded.picture as string | undefined) ?? null,
    provider,
  };
}

export async function provisionOAuthUser(profile: OAuthProfile, ip: string): Promise<User> {
  const users = getStore().collection<User>("users");
  const existing = (await findUserByFirebaseUid(profile.uid)) ?? (await findUserByEmail(profile.email));

  if (existing) {
    if (existing.deletedAt) {
      throw new AppError("This account has been deleted.", { status: 403, code: "account_deleted" });
    }
    if (existing.status !== "active") {
      throw new AppError("This account is suspended. Contact support if you believe this is a mistake.", {
        status: 403,
        code: "suspended",
      });
    }
    const now = nowIso();
    const updated = (await users.update(existing.id, {
      firebaseUid: existing.firebaseUid ?? profile.uid,
      emailVerified: true,
      avatarUrl: existing.avatarUrl ?? profile.avatarUrl,
      lastLoginAt: now,
      updatedAt: now,
    }))!;
    await logAudit({
      actor: { id: updated.id, email: updated.email },
      action: `auth.login_${profile.provider}`,
      targetType: "user",
      targetId: updated.id,
      ip,
    });
    return updated;
  }

  const now = nowIso();
  const user: User = {
    id: crypto.randomUUID(),
    email: profile.email,
    emailNormalized: profile.email,
    passwordHash: null,
    name: profile.name.slice(0, 80),
    avatarUrl: profile.avatarUrl,
    avatarPublicId: null,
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
    firebaseUid: profile.uid,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await users.insert(user);
  await notify({
    userId: user.id,
    type: "system",
    title: "Welcome to PaceUp",
    body: "Add and verify your phone number, then complete your profile to get started.",
    href: "/verify-phone",
  });
  await logAudit({
    actor: { id: user.id, email: user.email },
    action: `auth.register_${profile.provider}`,
    targetType: "user",
    targetId: user.id,
    ip,
  });
  return user;
}
