import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { emitToProject } from "@/lib/realtime";
import { nowIso } from "@/lib/utils";
import type { User } from "@/lib/types";
import { requireProjectAccess } from "@/server/access";

export type OrderKind = "phase" | "batch" | "task";

/**
 * Persists a new display order for one sibling group. The caller must send the
 * full group so partial lists cannot scramble the rest.
 */
export async function reorderUnits(
  user: User,
  projectId: string,
  kind: OrderKind,
  ids: string[],
  parentId?: string
): Promise<void> {
  await requireProjectAccess(projectId, user, kind === "task" ? "task.edit" : "structure.manage");
  const unique = new Set(ids);
  if (unique.size !== ids.length) throw new AppError("Duplicate items in the new order.", { status: 422 });
  const db = getStore();
  const now = nowIso();

  if (kind === "phase") {
    const rows = await db.collection("phases").find({ where: { projectId } });
    if (rows.length !== ids.length || rows.some((row) => !unique.has(row.id))) {
      throw new AppError("The phase order is out of date. Refresh and try again.", { status: 409 });
    }
    for (const [index, id] of ids.entries()) {
      await db.collection("phases").update(id, { order: index + 1, updatedAt: now });
    }
    emitToProject(projectId, "phase", { reordered: ids });
    return;
  }

  if (kind === "batch") {
    if (!parentId) throw new AppError("Choose the phase whose batches are moving.", { status: 422 });
    const rows = await db.collection("batches").find({ where: { projectId, phaseId: parentId } });
    if (rows.length !== ids.length || rows.some((row) => !unique.has(row.id))) {
      throw new AppError("The batch order is out of date. Refresh and try again.", { status: 409 });
    }
    for (const [index, id] of ids.entries()) {
      await db.collection("batches").update(id, { order: index + 1, updatedAt: now });
    }
    emitToProject(projectId, "batch", { reordered: ids });
    return;
  }

  if (!parentId) throw new AppError("Choose the batch whose tasks are moving.", { status: 422 });
  const rows = await db.collection("tasks").find({ where: { projectId, batchId: parentId } });
  if (rows.length !== ids.length || rows.some((row) => !unique.has(row.id))) {
    throw new AppError("The task order is out of date. Refresh and try again.", { status: 409 });
  }
  for (const [index, id] of ids.entries()) {
    await db.collection("tasks").update(id, { order: index + 1, updatedAt: now });
  }
  emitToProject(projectId, "task", { reordered: ids, batchId: parentId });
}