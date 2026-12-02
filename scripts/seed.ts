/**
 * Seeds platform defaults (plans, storage packages, platform settings).
 *
 * Optional bootstrap admin (local/dev only, never hardcoded):
 *   SEED_ADMIN_EMAIL=you@example.com SEED_ADMIN_PASSWORD='strong-secret' npm run db:seed
 *
 * Production: run with SEED_ALLOW_PRODUCTION=true when NODE_ENV=production.
 * On the Firestore backend this seeds defaults only and never creates an
 * account — register through the app, then use `npm run admin:grant`.
 */
import { ensureDefaults } from "../src/lib/bootstrap";
import { getStore } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth/password";
import { nowIso } from "../src/lib/utils";
import type { Plan, PlatformSettings, StoragePackage, User } from "../src/lib/types";

const productionBackend = process.env.PACEUP_BACKEND === "firestore";

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW_PRODUCTION !== "true") {
    throw new Error(
      "db:seed refuses to run with NODE_ENV=production. Set SEED_ALLOW_PRODUCTION=true to seed platform defaults only."
    );
  }

  await ensureDefaults();
  const db = getStore();
  const [settings, plans, packages] = await Promise.all([
    db.collection<PlatformSettings>("platform_settings").get("platform"),
    db.collection<Plan>("plan_definitions").count(),
    db.collection<StoragePackage>("storage_packages").count(),
  ]);

  console.log("[seed] Platform defaults ready.");
  console.log(`[seed] Support email: ${settings?.supportEmail ?? "(missing)"}`);
  console.log(`[seed] Plans: ${plans} · Storage packages: ${packages}`);

  if (productionBackend) {
    console.log("[seed] Firestore backend — platform defaults only; no admin was created.");
    console.log("[seed] Register through the app, then promote the account:");
    console.log("[seed]   npm run admin:grant -- you@example.com");
    return;
  }

  const email = process.env.SEED_ADMIN_EMAIL?.trim();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.log("[seed] No SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD provided — no admin created.");
    console.log("[seed] Register through the app, then promote the account from the Super admin → Users page.");
    return;
  }
  if (password.length < 10) throw new Error("SEED_ADMIN_PASSWORD must be at least 10 characters.");

  const users = db.collection<User>("users");
  const existing = await users.find({ where: { emailNormalized: email.toLowerCase() }, limit: 1 });
  if (existing.length) {
    console.log(`[seed] Account ${email} already exists — leaving it untouched.`);
    return;
  }

  const now = nowIso();
  await users.insert({
    id: crypto.randomUUID(),
    email,
    emailNormalized: email.toLowerCase(),
    passwordHash: await hashPassword(password),
    name: "Platform administrator",
    phone: null,
    phoneVerified: true,
    emailVerified: true,
    country: null,
    timezone: "UTC",
    profession: null,
    skills: [],
    experience: null,
    bio: null,
    website: null,
    socials: {},
    avatarUrl: null,
    role: "admin",
    status: "active",
    profileVisibility: "private",
    prefs: { theme: "system", accent: "paceup", density: "comfortable", fontScale: 100, reducedMotion: false },
    onboardingComplete: true,
    tutorialState: { dashboardTour: true },
    lastLoginAt: null,
    tokenVersion: 1,
    storagePackageId: null,
    extraStorageMb: 0,
    firebaseUid: null,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  });
  console.log(`[seed] Created super admin ${email}. Sign in with the password you supplied.`);
}

main().catch((error) => {
  console.error("[seed] Failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
