"use server";

import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { parseWithFields, runAction } from "@/server/action-utils";
import { canvasSaveSchema } from "@/lib/validators";
import type { CanvasEdge, CanvasNode } from "@/lib/types";
import { restoreCanvasVersion, saveCanvas, generateCanvasDraft, type CanvasView } from "@/server/services/canvas";

export async function saveCanvasAction(projectId: string, input: unknown): Promise<ActionResult<CanvasView>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(canvasSaveSchema, input);
    const canvas = await saveCanvas(user, projectId, data);
    return ok(canvas, "Canvas saved.");
  });
}

export async function restoreCanvasVersionAction(projectId: string, versionId: string): Promise<ActionResult<CanvasView>> {
  return runAction(async () => {
    const user = await requireUser();
    const id = parseWithFields(z.string().min(1).max(64), versionId);
    const canvas = await restoreCanvasVersion(user, projectId, id);
    return ok(canvas, "Version restored as a new save.");
  });
}

export async function generateCanvasDraftAction(
  projectId: string,
  input: unknown
): Promise<ActionResult<{ summary: string; nodes: CanvasNode[]; edges: CanvasEdge[] }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(z.object({ prompt: z.string().trim().min(5).max(1500) }), input);
    const draft = await generateCanvasDraft(user, projectId, data.prompt);
    return ok(
      { summary: draft.summary, nodes: draft.nodes, edges: draft.edges },
      "Diagram drafted — review it, move shapes, then save."
    );
  });
}
