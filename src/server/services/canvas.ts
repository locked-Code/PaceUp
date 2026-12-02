import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import { emitToProject } from "@/lib/realtime";
import { getEntitlements, requireFeature } from "@/server/entitlements";
import { requireProjectAccess } from "@/server/access";
import { logActivity } from "@/server/services/projects";
import type { CanvasEdge, CanvasNode, ProjectCanvas, User } from "@/lib/types";

export interface CanvasView {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  version: number;
  updatedAt: string | null;
  updatedByName: string | null;
  canEdit: boolean;
}

async function loadCanvas(projectId: string): Promise<ProjectCanvas | null> {
  const rows = await getStore()
    .collection<ProjectCanvas>("canvases")
    .find({ where: { projectId }, limit: 1 });
  return rows[0] ?? null;
}

export async function getCanvas(projectId: string, user: User): Promise<CanvasView> {
  await requireProjectAccess(projectId, user, "project.view");
  const ctx = await getEntitlements(user);
  const record = await loadCanvas(projectId);
  let updatedByName: string | null = null;
  if (record?.updatedBy) {
    updatedByName = (await getStore().collection<User>("users").get(record.updatedBy))?.name ?? null;
  }
  return {
    nodes: record?.nodes ?? [],
    edges: record?.edges ?? [],
    version: record?.version ?? 0,
    updatedAt: record?.updatedAt ?? null,
    updatedByName,
    canEdit: ctx.plan.entitlements.canvas,
  };
}

export async function saveCanvas(
  user: User,
  projectId: string,
  input: { version: number; nodes: CanvasNode[]; edges: CanvasEdge[] }
): Promise<CanvasView> {
  await requireProjectAccess(projectId, user, "structure.manage");
  const ctx = await getEntitlements(user);
  requireFeature(ctx, "canvas");

  const nodeIds = new Set(input.nodes.map((node) => node.id));
  const edges = input.edges.filter((edge) => nodeIds.has(edge.from) && nodeIds.has(edge.to) && edge.from !== edge.to);

  const existing = await loadCanvas(projectId);
  if (existing && input.version !== existing.version) {
    throw new AppError("Someone else saved the canvas while you were editing. Reload the canvas to continue.", {
      status: 409,
      code: "canvas_conflict",
    });
  }

  const now = nowIso();
  if (!existing) {
    const created: ProjectCanvas = {
      id: crypto.randomUUID(),
      projectId,
      nodes: input.nodes,
      edges,
      version: 1,
      updatedBy: user.id,
      createdAt: now,
      updatedAt: now,
    };
    await getStore().collection<ProjectCanvas>("canvases").insert(created);
  } else {
    await getStore()
      .collection<ProjectCanvas>("canvases")
      .update(existing.id, { nodes: input.nodes, edges, version: existing.version + 1, updatedBy: user.id, updatedAt: now });
  }

  emitToProject(projectId, "canvas.updated", { version: existing ? existing.version + 1 : 1 });
  await logActivity({
    projectId,
    actor: user,
    type: "canvas.saved",
    targetType: "canvas",
    summary: `${user.name} updated the planning canvas`,
  });

  return getCanvas(projectId, user);
}