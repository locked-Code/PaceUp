import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import { emitToProject } from "@/lib/realtime";
import { getEntitlements, requireFeature } from "@/server/entitlements";
import { requireProjectAccess } from "@/server/access";
import { logActivity } from "@/server/services/projects";
import type { CanvasEdge, CanvasNode, CanvasShape, CanvasVersion, ProjectCanvas, User } from "@/lib/types";
import { runAiAssist } from "@/server/services/ai";

export interface CanvasVersionView {
  id: string;
  version: number;
  savedByName: string;
  savedAt: string;
  nodeCount: number;
  edgeCount: number;
}

export interface CanvasView {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  version: number;
  updatedAt: string | null;
  updatedByName: string | null;
  canEdit: boolean;
  versions: CanvasVersionView[];
}

async function loadCanvas(projectId: string): Promise<ProjectCanvas | null> {
  const rows = await getStore()
    .collection<ProjectCanvas>("canvases")
    .find({ where: { projectId }, limit: 1 });
  return rows[0] ?? null;
}

async function loadVersions(projectId: string): Promise<CanvasVersion[]> {
  return getStore()
    .collection<CanvasVersion>("canvas_versions")
    .find({ where: { projectId }, orderBy: { field: "version", direction: "desc" }, limit: 12 });
}

/** Keep the last N snapshots and delete older ones on the same project. */
async function trimVersions(projectId: string): Promise<void> {
  const rows = await getStore()
    .collection<CanvasVersion>("canvas_versions")
    .find({ where: { projectId }, orderBy: { field: "version", direction: "desc" } });
  for (const row of rows.slice(12)) {
    await getStore().collection<CanvasVersion>("canvas_versions").remove(row.id);
  }
}

async function snapshot(projectId: string, version: number, nodes: CanvasNode[], edges: CanvasEdge[], user: User) {
  const now = nowIso();
  await getStore()
    .collection<CanvasVersion>("canvas_versions")
    .insert({
      id: crypto.randomUUID(),
      projectId,
      version,
      nodes,
      edges,
      savedBy: user.id,
      savedByName: user.name,
      createdAt: now,
      updatedAt: now,
    });
  await trimVersions(projectId);
}

export async function getCanvas(projectId: string, user: User): Promise<CanvasView> {
  await requireProjectAccess(projectId, user, "project.view");
  const ctx = await getEntitlements(user);
  const record = await loadCanvas(projectId);
  let updatedByName: string | null = null;
  if (record?.updatedBy) {
    updatedByName = (await getStore().collection<User>("users").get(record.updatedBy))?.name ?? null;
  }
  const versions = await loadVersions(projectId);
  return {
    nodes: record?.nodes ?? [],
    edges: record?.edges ?? [],
    version: record?.version ?? 0,
    updatedAt: record?.updatedAt ?? null,
    updatedByName,
    canEdit: ctx.plan.entitlements.canvas,
    versions: versions.map((row) => ({
      id: row.id,
      version: row.version,
      savedByName: row.savedByName,
      savedAt: row.createdAt,
      nodeCount: row.nodes.length,
      edgeCount: row.edges.length,
    })),
  };
}

function sanitizeEdges(nodes: CanvasNode[], edges: CanvasEdge[]): CanvasEdge[] {
  const nodeIds = new Set(nodes.map((node) => node.id));
  return edges.filter((edge) => nodeIds.has(edge.from) && nodeIds.has(edge.to) && edge.from !== edge.to);
}

export async function saveCanvas(
  user: User,
  projectId: string,
  input: { version: number; nodes: CanvasNode[]; edges: CanvasEdge[] }
): Promise<CanvasView> {
  await requireProjectAccess(projectId, user, "structure.manage");
  const ctx = await getEntitlements(user);
  requireFeature(ctx, "canvas");

  const edges = sanitizeEdges(input.nodes, input.edges);

  const existing = await loadCanvas(projectId);
  if (existing && input.version !== existing.version) {
    throw new AppError("Someone else saved the canvas while you were editing. Reload the canvas to continue.", {
      status: 409,
      code: "canvas_conflict",
    });
  }

  const now = nowIso();
  const nextVersion = (existing?.version ?? 0) + 1;
  if (!existing) {
    const created: ProjectCanvas = {
      id: crypto.randomUUID(),
      projectId,
      nodes: input.nodes,
      edges,
      version: nextVersion,
      updatedBy: user.id,
      createdAt: now,
      updatedAt: now,
    };
    await getStore().collection<ProjectCanvas>("canvases").insert(created);
  } else {
    await getStore()
      .collection<ProjectCanvas>("canvases")
      .update(existing.id, { nodes: input.nodes, edges, version: nextVersion, updatedBy: user.id, updatedAt: now });
  }

  await snapshot(projectId, nextVersion, input.nodes, edges, user);
  emitToProject(projectId, "canvas.updated", { version: nextVersion });
  await logActivity({
    projectId,
    actor: user,
    type: "canvas.saved",
    targetType: "canvas",
    summary: `${user.name} updated the planning canvas`,
  });

  return getCanvas(projectId, user);
}

/** Restore a previous snapshot as a new version (never rewrites history). */
export async function restoreCanvasVersion(user: User, projectId: string, versionId: string): Promise<CanvasView> {
  await requireProjectAccess(projectId, user, "structure.manage");
  const ctx = await getEntitlements(user);
  requireFeature(ctx, "canvas");

  const record = await getStore().collection<CanvasVersion>("canvas_versions").get(versionId);
  if (!record || record.projectId !== projectId) {
    throw new AppError("That canvas version no longer exists.", { status: 404, code: "version_missing" });
  }

  const existing = await loadCanvas(projectId);
  const now = nowIso();
  const nextVersion = (existing?.version ?? 0) + 1;
  const edges = sanitizeEdges(record.nodes, record.edges);

  if (!existing) {
    await getStore()
      .collection<ProjectCanvas>("canvases")
      .insert({
        id: crypto.randomUUID(),
        projectId,
        nodes: record.nodes,
        edges,
        version: nextVersion,
        updatedBy: user.id,
        createdAt: now,
        updatedAt: now,
      });
  } else {
    await getStore()
      .collection<ProjectCanvas>("canvases")
      .update(existing.id, { nodes: record.nodes, edges, version: nextVersion, updatedBy: user.id, updatedAt: now });
  }

  await snapshot(projectId, nextVersion, record.nodes, edges, user);
  emitToProject(projectId, "canvas.updated", { version: nextVersion });
  await logActivity({
    projectId,
    actor: user,
    type: "canvas.restored",
    targetType: "canvas",
    summary: `${user.name} restored canvas version ${record.version}`,
  });

  return getCanvas(projectId, user);
}

const AI_SHAPES: CanvasShape[] = ["box", "circle", "diamond", "note", "actor", "usecase", "class", "component", "database"];
const AI_COLORS = ["#2563eb", "#16a34a", "#d97706", "#dc2626", "#7c3aed", "#0f766e", "#475569"];
const AI_SIZES: Record<string, [number, number]> = {
  box: [170, 64],
  circle: [120, 120],
  diamond: [150, 96],
  note: [190, 110],
  actor: [90, 130],
  usecase: [170, 80],
  class: [200, 140],
  component: [190, 90],
  database: [140, 110],
};

export interface CanvasDraft {
  summary: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

/**
 * Ask the assistant for a complementary diagram anchored in the project tree.
 * Output is returned as an unsaved draft — a person must review, move and save it.
 */
export async function generateCanvasDraft(user: User, projectId: string, prompt: string): Promise<CanvasDraft> {
  await requireProjectAccess(projectId, user, "structure.manage");
  const ctx = await getEntitlements(user);
  requireFeature(ctx, "canvas");
  const text = prompt.trim();
  if (text.length < 5) throw new AppError("Describe the diagram you want in a sentence.", { status: 422 });
  if (text.length > 1500) throw new AppError("Keep the description under 1500 characters.", { status: 422 });

  const record = await loadCanvas(projectId);
  const existing = (record?.nodes ?? []).slice(0, 40).map((node) => node.label);
  const composed = [
    existing.length
      ? `The board already contains these elements (do not repeat them; extend or complement them): ${existing.join(" | ")}`
      : "The board is currently empty.",
    `Request: ${text}`,
  ].join("\n\n");

  const result = await runAiAssist(user, "canvas_diagram", { projectId, prompt: composed });
  const raw = result.text.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new AppError("The assistant did not return a diagram. Try describing it more concretely.", { status: 502 });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    throw new AppError("The assistant returned an unreadable diagram. Try again.", { status: 502 });
  }
  const payload = parsed as {
    summary?: unknown;
    nodes?: unknown;
    edges?: unknown;
  };
  const incomingNodes = Array.isArray(payload.nodes) ? payload.nodes.slice(0, 20) : [];
  if (!incomingNodes.length) {
    throw new AppError("The assistant returned no shapes. Try a more specific description.", { status: 502 });
  }

  const baseY = (record?.nodes ?? []).reduce((max, node) => Math.max(max, node.y + node.height), 0) + 60;
  const startY = Math.min(2600, Math.max(60, baseY));
  const idByKey = new Map<string, string>();
  const nodes: CanvasNode[] = [];
  incomingNodes.forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const row = item as Record<string, unknown>;
    const key = String(row.key ?? `n${index}`).slice(0, 40);
    const label = String(row.label ?? "").trim().slice(0, 120);
    if (!label) return;
    const shape = AI_SHAPES.includes(row.shape as CanvasShape) ? (row.shape as CanvasShape) : "box";
    const [width, height] = AI_SIZES[shape] ?? AI_SIZES.box;
    const column = index % 4;
    const line = Math.floor(index / 4);
    const id = crypto.randomUUID();
    idByKey.set(key, id);
    nodes.push({
      id,
      x: 80 + column * 260,
      y: startY + line * 190,
      width,
      height,
      label,
      detail: typeof row.detail === "string" ? row.detail.slice(0, 300) : undefined,
      shape,
      color: AI_COLORS[index % AI_COLORS.length],
      align: shape === "class" || shape === "note" ? "left" : "center",
      layer: Math.min(2, Math.max(0, Number(row.layer) || 0)),
    });
  });

  const incomingEdges = Array.isArray(payload.edges) ? payload.edges.slice(0, 40) : [];
  const edges: CanvasEdge[] = [];
  for (const item of incomingEdges) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const from = idByKey.get(String(row.from ?? ""));
    const to = idByKey.get(String(row.to ?? ""));
    if (!from || !to || from === to) continue;
    const kind = ["association", "inheritance", "dependency", "aggregation"].includes(String(row.kind))
      ? (row.kind as CanvasEdge["kind"])
      : "association";
    edges.push({
      id: crypto.randomUUID(),
      from,
      to,
      label: typeof row.label === "string" ? row.label.slice(0, 80) : undefined,
      kind,
      dashed: kind === "dependency" || kind === "inheritance",
    });
  }

  return {
    summary: typeof payload.summary === "string" ? payload.summary.slice(0, 400) : `${nodes.length} shapes drafted.`,
    nodes,
    edges,
  };
}
