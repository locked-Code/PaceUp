import { addTaskCommentAction, setTaskStatusAction, toggleChecklistAction } from "@/server/actions/projects";

const QUEUE_KEY = "paceup:offline-queue:v1";
export const QUEUE_EVENT = "paceup:offline-queue-changed";

export type QueuedChange =
  | {
      id: string;
      kind: "task.status";
      projectId: string;
      taskId: string;
      status: string;
      reason?: string;
      createdAt: string;
    }
  | {
      id: string;
      kind: "task.comment";
      projectId: string;
      taskId: string;
      body: string;
      createdAt: string;
    }
  | {
      id: string;
      kind: "task.checklist";
      projectId: string;
      taskId: string;
      itemId: string;
      done: boolean;
      createdAt: string;
    };

export type QueuedChangeInput =
  | {
      kind: "task.status";
      projectId: string;
      taskId: string;
      status: string;
      reason?: string;
    }
  | {
      kind: "task.comment";
      projectId: string;
      taskId: string;
      body: string;
    }
  | {
      kind: "task.checklist";
      projectId: string;
      taskId: string;
      itemId: string;
      done: boolean;
    };

function read(): QueuedChange[] {
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? (JSON.parse(raw) as QueuedChange[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(changes: QueuedChange[]): void {
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(changes));
    window.dispatchEvent(new Event(QUEUE_EVENT));
  } catch {
    /* storage unavailable */
  }
}

export function pendingChanges(): QueuedChange[] {
  return read();
}

export function pendingChangeCount(): number {
  return read().length;
}

export function enqueueChange(change: QueuedChangeInput): void {
  const queued = read();
  const duplicate =
    change.kind === "task.status"
      ? queued.find(
          (item) => item.kind === "task.status" && item.taskId === change.taskId && item.projectId === change.projectId
        )
      : undefined;
  const next = duplicate
    ? queued.filter((item) => item.id !== duplicate.id)
    : queued;
  next.push({ ...change, id: crypto.randomUUID(), createdAt: new Date().toISOString() } as QueuedChange);
  write(next);
}

export function clearQueuedChanges(): void {
  write([]);
}

export async function uploadQueuedChanges(): Promise<{ uploaded: number; failed: number }> {
  if (!navigator.onLine) return { uploaded: 0, failed: pendingChangeCount() };
  const queued = read();
  if (!queued.length) return { uploaded: 0, failed: 0 };
  const remaining: QueuedChange[] = [];
  let uploaded = 0;
  for (const change of queued) {
    const result =
      change.kind === "task.status"
        ? await setTaskStatusAction(change.projectId, change.taskId, {
            status: change.status,
            ...(change.reason ? { reason: change.reason } : {}),
          })
        : change.kind === "task.comment"
          ? await addTaskCommentAction(change.projectId, change.taskId, change.body)
          : await toggleChecklistAction(change.projectId, change.taskId, change.itemId, change.done);
    if (result.ok) uploaded += 1;
    else remaining.push(change);
  }
  write(remaining);
  return { uploaded, failed: remaining.length };
}
