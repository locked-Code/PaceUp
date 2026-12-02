import { recordClientLogsAction } from "@/server/actions/app-log";

export type ClientLogCategory = "click" | "navigation" | "upload" | "download" | "offline" | "sync" | "system";
export type ClientLogStatus = "info" | "started" | "queued" | "success" | "failed";

interface PendingLog {
  category: ClientLogCategory;
  action: string;
  status: ClientLogStatus;
  summary: string;
  path: string | null;
}

const FLUSH_DELAY_MS = 3_500;
const queue: PendingLog[] = [];
const recent = new Map<string, number>();
let timer: number | null = null;
let sending = false;

function schedule() {
  if (typeof window === "undefined" || timer !== null) return;
  timer = window.setTimeout(() => {
    timer = null;
    void flushLogs();
  }, FLUSH_DELAY_MS);
}

export function logEvent(
  category: ClientLogCategory,
  action: string,
  summary: string,
  status: ClientLogStatus = "info",
  path: string | null = typeof window === "undefined" ? null : window.location.pathname + window.location.search
): void {
  if (typeof window === "undefined") return;
  const cleanSummary = summary.replace(/\s+/g, " ").trim().slice(0, 300);
  if (!cleanSummary) return;
  const key = `${category}|${action}|${cleanSummary}|${path}`;
  const now = Date.now();
  const last = recent.get(key);
  if (last && now - last < 1_500) return;
  recent.set(key, now);
  if (recent.size > 200) recent.clear();

  queue.push({ category, action, status, summary: cleanSummary, path });
  if (queue.length > 60) queue.splice(0, queue.length - 60);
  schedule();
}

export async function flushLogs(): Promise<void> {
  if (sending || queue.length === 0) return;
  sending = true;
  const batch = queue.splice(0, 20);
  try {
    const result = await recordClientLogsAction(batch);
    if (!result.ok) queue.unshift(...batch);
  } catch {
    // Logging must never break the feature it observes; drop the batch.
  } finally {
    sending = false;
    if (queue.length > 0) schedule();
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => void flushLogs());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flushLogs();
  });
}
