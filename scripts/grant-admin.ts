/**
 * Grants the Super admin role to an existing account.
 *
 *   npm run admin:grant -- you@example.com
 *
 * Reads .env.local so the Firestore driver gets the same credentials as the
 * app. Refuses to invent accounts: register through the app first. This is the
 * only supported bootstrap path on a fresh production database.
 */
import { existsSync, readFileSync } from "node:fs";
import { getStore } from "../src/lib/db";
import { nowIso } from "../src/lib/utils";
import type { User } from "../src/lib/types";

function loadLocalEnv() {
  if (!existsSync(".env.local")) return;
  for (const raw of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

async function main() {
  loadLocalEnv();
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  if (!email) {
    console.error("Usage: npm run admin:grant -- you@example.com");
    process.exit(1);
  }

  const users = getStore().collection<User>("users");
  const [user] = await users.find({ where: { emailNormalized: email }, limit: 1 });
  if (!user) {
    console.error(`No account exists for ${email}. Register through the app, then run this again.`);
    process.exit(1);
  }
  if (user.status !== "active" || user.deletedAt) {
    console.error(`The account for ${email} is not active. Resolve that before granting admin.`);
    process.exit(1);
  }
  if (user.role === "admin") {
    console.log(`${user.email} is already a Super admin.`);
    return;
  }

  await users.update(user.id, { role: "admin", updatedAt: nowIso() });
  console.log(`Granted Super admin to ${user.email} (${user.id}).`);
  console.log(`Backend: ${process.env.PACEUP_BACKEND === "firestore" ? "Firestore" : "local JSON"}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});