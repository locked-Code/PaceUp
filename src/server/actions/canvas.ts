"use server";

import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { parseWithFields, runAction } from "@/server/action-utils";
import { canvasSaveSchema } from "@/lib/validators";
import { saveCanvas, type CanvasView } from "@/server/services/canvas";

export async function saveCanvasAction(projectId: string, input: unknown): Promise<ActionResult<CanvasView>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(canvasSaveSchema, input);
    const canvas = await saveCanvas(user, projectId, data);
    return ok(canvas, "Canvas saved.");
  });
}