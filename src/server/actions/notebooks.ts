"use server";

import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { parseWithFields, runAction } from "@/server/action-utils";
import { notebookSaveSchema } from "@/lib/validators";
import { deleteNotebook, saveNotebook, type NotebookInput } from "@/server/services/notebooks";

export async function saveNotebookAction(projectId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(notebookSaveSchema, input) as NotebookInput;
    const notebook = await saveNotebook(projectId, user, data);
    return ok({ id: notebook.id }, "Note saved.");
  });
}

export async function deleteNotebookAction(projectId: string, id: string): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    const notebookId = parseWithFields(z.string().min(1).max(64), id);
    await deleteNotebook(projectId, notebookId, user);
    return ok(null, "Note deleted.");
  });
}