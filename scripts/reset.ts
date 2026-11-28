/**
 * Destructive local reset: deletes the local JSON database and uploaded media.
 * Refuses to run in production and requires CONFIRM_RESET=yes.
 *
 * Only touches the local driver's DATA_DIR. Firestore data is never deleted by
 * this script — use Firebase tooling with a verified backup for that.
 */
import fs from "node:fs/promises";
import path from "node:path";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("reset refuses to run in production.");
  if (process.env.CONFIRM_RESET !== "yes") {
    throw new Error("Set CONFIRM_RESET=yes to confirm deleting the local database and media.");
  }

  const dataDir = path.resolve(process.cwd(), process.env.DATA_DIR || ".data");
  const dbPath = path.join(dataDir, "db.json");
  const mediaDir = path.join(dataDir, "media");

  await fs.rm(dbPath, { force: true });
  await fs.rm(mediaDir, { recursive: true, force: true });
  console.log(`[reset] Removed ${dbPath} and ${mediaDir}.`);
  console.log("[reset] Platform defaults will be recreated on the next request (or run npm run db:seed).");
}

main().catch((error) => {
  console.error("[reset] Failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
