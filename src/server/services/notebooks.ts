import { AppError } from "@/lib/errors";
import { getStore } from "@/lib/db";
import { nowIso } from "@/lib/utils";
import { sanitizeRichText } from "@/lib/sanitize";
import type { Notebook, NotebookScope, User } from "@/lib/types";
import { requireProjectAccess, requireProjectMember } from "@/server/access";
import { getEntitlements } from "@/server/entitlements";
import { logActivity } from "@/server/services/projects";

export interface NotebookInput {
  id?: string;
  title: string;
  scopeType: NotebookScope;
  scopeId?: string;
  contentHtml: string;
}

async function resolveScope(projectId: string, scopeType: NotebookScope, scopeId?: string): Promise<string> {
  if (scopeType === "project") return projectId;
  if (!scopeId) throw new AppError("Choose what this note belongs to.", { status: 422 });
  const collection = scopeType === "phase" ? "phases" : scopeType === "batch" ? "batches" : "tasks";
  const row = await getStore().collection<{ projectId: string }>(collection).get(scopeId);
  if (!row || row.projectId !== projectId) {
    throw new AppError("That item does not belong to this project.", { status: 422 });
  }
  return scopeId;
}

export async function listNotebooks(projectId: string, user: User): Promise<Notebook[]> {
  await requireProjectMember(projectId, user);
  return getStore()
    .collection<Notebook>("notebooks")
    .find({ where: { projectId: { op: "==", value: projectId } } })
    .then((rows) => rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
}

export async function getNotebook(projectId: string, id: string, user: User): Promise<Notebook> {
  await requireProjectMember(projectId, user);
  const notebook = await getStore().collection<Notebook>("notebooks").get(id);
  if (!notebook || notebook.projectId !== projectId) throw new AppError("Note not found.", { status: 404 });
  return notebook;
}

export async function saveNotebook(projectId: string, user: User, input: NotebookInput): Promise<Notebook> {
  await requireProjectAccess(projectId, user, "notebook.edit");
  const ctx = await getEntitlements(user);
  if (!ctx.plan.entitlements.notebook) {
    throw new AppError("The Notebook editor is a $9/month add-on. Add it from Billing to create and edit notes.", {
      status: 403,
      code: "addon_required",
    });
  }
  const scopeId = await resolveScope(projectId, input.scopeType, input.scopeId);
  const contentHtml = sanitizeRichText(input.contentHtml);
  const now = nowIso();
  const store = getStore();
  const collection = store.collection<Notebook>("notebooks");

  let existing: Notebook | null = null;
  if (input.id) {
    existing = await collection.get(input.id);
    if (!existing || existing.projectId !== projectId) throw new AppError("Note not found.", { status: 404 });
  }

  if (existing) {
    const updated = await collection.update(existing.id, {
      title: input.title,
      scopeType: input.scopeType,
      scopeId,
      contentHtml,
      updatedBy: user.id,
      updatedByName: user.name,
      updatedAt: now,
    });
    await logActivity({
      projectId,
      actor: user,
      type: "notebook.updated",
      summary: `${user.name} updated the note “${input.title}”.`,
      targetType: "notebook",
      targetId: existing.id,
    });
    return updated ?? existing;
  }

  const created = await collection.insert({
    id: crypto.randomUUID(),
    projectId,
    scopeType: input.scopeType,
    scopeId,
    title: input.title,
    contentHtml,
    updatedBy: user.id,
    updatedByName: user.name,
    createdAt: now,
    updatedAt: now,
  } as Notebook);
  await logActivity({
    projectId,
    actor: user,
    type: "notebook.created",
    summary: `${user.name} created the note “${input.title}”.`,
    targetType: "notebook",
    targetId: created.id,
  });
  return created;
}

export async function deleteNotebook(projectId: string, id: string, user: User): Promise<void> {
  await requireProjectAccess(projectId, user, "notebook.edit");
  const store = getStore();
  const notebook = await store.collection<Notebook>("notebooks").get(id);
  if (!notebook || notebook.projectId !== projectId) throw new AppError("Note not found.", { status: 404 });
  await store.collection("notebooks").remove(id);
  await logActivity({
    projectId,
    actor: user,
    type: "notebook.deleted",
    summary: `${user.name} deleted the note “${notebook.title}”.`,
    targetType: "notebook",
    targetId: id,
  });
}