import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";
import { ADMIN_EMAIL, ADMIN_PASSWORD, E2E_DATA_DIR } from "./constants";

// Runs before the Next.js server starts (webServer command), so the seeded
// database is on disk before the server's in-memory store is first loaded.
const root = process.cwd();
rmSync(path.join(root, E2E_DATA_DIR), { recursive: true, force: true });
execSync("npx tsx scripts/seed.ts", {
  cwd: root,
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_ENV: "development",
    DATA_DIR: E2E_DATA_DIR,
    SEED_ADMIN_EMAIL: ADMIN_EMAIL,
    SEED_ADMIN_PASSWORD: ADMIN_PASSWORD,
  },
});