import { saveR2File, r2DownloadUrl, deleteR2File, r2Configured } from "../src/server/services/r2";

const objectPath = `paceup/_diagnostics/probe-${Date.now()}.txt`;
const body = Buffer.from(`paceup r2 probe ${new Date().toISOString()}`);

async function main() {
  console.log("configured:", r2Configured());
  if (!r2Configured()) process.exit(1);
  await saveR2File(body, objectPath, "text/plain");
  console.log("upload: ok");
  const res = await fetch(await r2DownloadUrl(objectPath));
  const got = Buffer.from(await res.arrayBuffer());
  console.log("download:", res.ok && got.equals(body) ? "ok" : `failed (${res.status})`);
  await deleteR2File(objectPath);
  console.log("delete: ok");
  const again = await fetch(await r2DownloadUrl(objectPath));
  console.log("after-delete status:", again.status);
}

main().catch((error) => {
  console.error("FAILED:", String((error as Error).message ?? error).slice(0, 300));
  process.exit(1);
});
