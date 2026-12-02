import { z } from "zod";
import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import { toIsoStamp, validateDateRange, validateSiblingOverlap, validateWithinRange } from "@/lib/scheduling";
import { structuralUnitSchema } from "@/lib/validators";
import { emitToProject } from "@/lib/realtime";
import type { Batch, Phase, Project, Task, User } from "@/lib/types";
import { logAudit, requireProjectAccess } from "@/server/access";
import { logActivity } from "./projects";

type StructuralInput = z.infer<typeof structuralUnitSchema>;

function datePatch(input: StructuralInput) {
  return {
    title: input.title,
    description: input.description ?? null,
    startDate: toIsoStamp(input.startDate, input.startTime),
    endDate: toIsoStamp(input.endDate, input.endTime),
    status: input.status,
    priority: input.priority,
    dependencies: input.dependencies,
    resources: input.resources,
    links: input.links,
    responsibleId: input.responsibleId ?? null,
    parallel: input.parallel,
  };
}

/** An item may overlap its siblings when it is marked parallel or the project allows it. */
function overlapsAllowed(projectFlag: boolean, input: StructuralInput): boolean {
  return projectFlag || input.parallel;
}

function checkDependencies(ids: string[], allowed: Set<string>, label: string): void {
  for (const id of ids) {
    if (!allowed.has(id)) throw new AppError(`A ${label} dependency does not belong to this project.`, { status: 422 });
  }
}

export async function createPhase(user: User, projectId: string, input: StructuralInput): Promise<Phase> {
  const { project } = await requireProjectAccess(projectId, user, "structure.manage");
  const db = getStore();
  const phases = await db.collection<Phase>("phases").find({ where: { projectId } });
  const next = datePatch(input);
  const problem =
    validateWithinRange(
      { startDate: next.startDate, endDate: next.endDate },
      { startDate: project.startDate, endDate: project.endDate },
      project.hierarchyLabels.level1,
      "project"
    ) ??
    validateSiblingOverlap(
      { startDate: next.startDate, endDate: next.endDate, title: input.title },
      phases.filter((p) => !p.parallel),
      overlapsAllowed(project.allowParallelPhases, input),
      project.hierarchyLabels.level1
    );
  if (problem) throw new AppError(problem, { status: 422 });
  checkDependencies(input.dependencies, new Set(phases.map((p) => p.id)), "phase");

  const now = nowIso();
  const phase: Phase = {
    id: crypto.randomUUID(),
    projectId,
    ...next,
    description: input.description ?? undefined,
    responsibleId: input.responsibleId ?? null,
    order: phases.reduce((max, p) => Math.max(max, p.order), 0) + 1,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Phase>("phases").insert(phase);
  await logActivity({
    projectId,
    actor: user,
    type: "phase.created",
    summary: `${user.name} added ${project.hierarchyLabels.level1.toLowerCase()} “${phase.title}”.`,
    targetType: "phase",
    targetId: phase.id,
  });
  emitToProject(projectId, "phase", phase);
  return phase;
}

export async function updatePhase(user: User, projectId: string, phaseId: string, input: StructuralInput): Promise<Phase> {
  const { project } = await requireProjectAccess(projectId, user, "structure.manage");
  const db = getStore();
  const phase = await db.collection<Phase>("phases").get(phaseId);
  if (!phase || phase.projectId !== projectId) throw new AppError("Phase not found.", { status: 404 });
  const phases = await db.collection<Phase>("phases").find({ where: { projectId } });
  const next = datePatch(input);
  const problem =
    validateWithinRange(
      { startDate: next.startDate, endDate: next.endDate },
      { startDate: project.startDate, endDate: project.endDate },
      project.hierarchyLabels.level1,
      "project"
    ) ??
    validateSiblingOverlap(
      { startDate: next.startDate, endDate: next.endDate, title: input.title, id: phaseId },
      phases.filter((p) => !p.parallel),
      overlapsAllowed(project.allowParallelPhases, input),
      project.hierarchyLabels.level1
    );
  if (problem) throw new AppError(problem, { status: 422 });

  const [batches, tasks] = await Promise.all([
    db.collection<Batch>("batches").find({ where: { projectId, phaseId } }),
    db.collection<Task>("tasks").find({ where: { projectId, phaseId } }),
  ]);
  const outsideBatch = batches.find((b) => b.startDate < next.startDate || b.endDate > next.endDate);
  if (outsideBatch) {
    throw new AppError(
      `“${outsideBatch.title}” falls outside the new ${project.hierarchyLabels.level1.toLowerCase()} times. Adjust the ${project.hierarchyLabels.level2.toLowerCase()} first.`,
      { status: 409, code: "range_conflict" }
    );
  }
  const outsideTask = tasks.find((t) => t.startDate < next.startDate || t.dueDate > next.endDate);
  if (outsideTask) {
    throw new AppError(`Task “${outsideTask.title}” falls outside the new ${project.hierarchyLabels.level1.toLowerCase()} times.`, {
      status: 409,
    });
  }
  const updated = (await db.collection<Phase>("phases").update(phaseId, {
    ...next,
    updatedAt: nowIso(),
  }))!;
  await logActivity({
    projectId,
    actor: user,
    type: "phase.updated",
    summary: `${user.name} updated ${project.hierarchyLabels.level1.toLowerCase()} “${updated.title}”.`,
    targetType: "phase",
    targetId: phaseId,
  });
  emitToProject(projectId, "phase", updated);
  return updated;
}

export async function deletePhase(user: User, projectId: string, phaseId: string): Promise<void> {
  const { project } = await requireProjectAccess(projectId, user, "structure.manage");
  const db = getStore();
  const phase = await db.collection<Phase>("phases").get(phaseId);
  if (!phase || phase.projectId !== projectId) throw new AppError("Phase not found.", { status: 404 });
  const [batches, tasks] = await Promise.all([
    db.collection<Batch>("batches").find({ where: { projectId, phaseId } }),
    db.collection<Task>("tasks").find({ where: { projectId, phaseId } }),
  ]);
  if (batches.length || tasks.length) {
    throw new AppError("Move or delete the batches and tasks in this phase before deleting it.", { status: 409 });
  }
  await db.collection<Phase>("phases").remove(phaseId);
  await logAudit({ actor: user, action: "phase.delete", targetType: "phase", targetId: phaseId });
  await logActivity({
    projectId,
    actor: user,
    type: "phase.deleted",
    summary: `${user.name} deleted ${project.hierarchyLabels.level1.toLowerCase()} “${phase.title}”.`,
    targetType: "phase",
    targetId: phaseId,
  });
  emitToProject(projectId, "phase.deleted", { id: phaseId });
}

export async function createBatch(user: User, projectId: string, input: StructuralInput): Promise<Batch> {
  const { project } = await requireProjectAccess(projectId, user, "structure.manage");
  if (!input.phaseId) throw new AppError("Choose the phase this batch belongs to.", { status: 422 });
  const db = getStore();
  const phase = await db.collection<Phase>("phases").get(input.phaseId);
  if (!phase || phase.projectId !== projectId) throw new AppError("Phase not found.", { status: 404 });
  const siblings = await db.collection<Batch>("batches").find({ where: { projectId, phaseId: phase.id } });
  const next = datePatch(input);
  const problem =
    validateWithinRange(
      { startDate: next.startDate, endDate: next.endDate },
      { startDate: phase.startDate, endDate: phase.endDate },
      project.hierarchyLabels.level2,
      project.hierarchyLabels.level1
    ) ??
    validateSiblingOverlap(
      { startDate: next.startDate, endDate: next.endDate, title: input.title },
      siblings.filter((b) => !b.parallel),
      overlapsAllowed(project.allowParallelBatches, input),
      project.hierarchyLabels.level2
    );
  if (problem) throw new AppError(problem, { status: 422 });
  const allBatches = await db.collection<Batch>("batches").find({ where: { projectId } });
  checkDependencies(input.dependencies, new Set(allBatches.map((b) => b.id)), "batch");

  const now = nowIso();
  const batch: Batch = {
    id: crypto.randomUUID(),
    projectId,
    phaseId: phase.id,
    ...next,
    description: input.description ?? undefined,
    responsibleId: input.responsibleId ?? null,
    order: siblings.reduce((max, b) => Math.max(max, b.order), 0) + 1,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Batch>("batches").insert(batch);
  await logActivity({
    projectId,
    actor: user,
    type: "batch.created",
    summary: `${user.name} added ${project.hierarchyLabels.level2.toLowerCase()} “${batch.title}”.`,
    targetType: "batch",
    targetId: batch.id,
  });
  emitToProject(projectId, "batch", batch);
  return batch;
}

export async function updateBatch(user: User, projectId: string, batchId: string, input: StructuralInput): Promise<Batch> {
  const { project } = await requireProjectAccess(projectId, user, "structure.manage");
  const db = getStore();
  const batch = await db.collection<Batch>("batches").get(batchId);
  if (!batch || batch.projectId !== projectId) throw new AppError("Batch not found.", { status: 404 });
  const phaseId = input.phaseId ?? batch.phaseId;
  const phase = await db.collection<Phase>("phases").get(phaseId);
  if (!phase || phase.projectId !== projectId) throw new AppError("Phase not found.", { status: 404 });
  const siblings = await db.collection<Batch>("batches").find({ where: { projectId, phaseId } });
  const next = datePatch(input);
  const problem =
    validateWithinRange(
      { startDate: next.startDate, endDate: next.endDate },
      { startDate: phase.startDate, endDate: phase.endDate },
      project.hierarchyLabels.level2,
      project.hierarchyLabels.level1
    ) ??
    validateSiblingOverlap(
      { startDate: next.startDate, endDate: next.endDate, title: input.title, id: batchId },
      siblings.filter((b) => !b.parallel),
      overlapsAllowed(project.allowParallelBatches, input),
      project.hierarchyLabels.level2
    );
  if (problem) throw new AppError(problem, { status: 422 });

  const tasks = await db.collection<Task>("tasks").find({ where: { projectId, batchId } });
  const outside = tasks.find((t) => t.startDate < next.startDate || t.dueDate > next.endDate);
  if (outside) {
    throw new AppError(`Task “${outside.title}” falls outside the new ${project.hierarchyLabels.level2.toLowerCase()} times. Adjust it first.`, {
      status: 409,
    });
  }
  const updated = (await db.collection<Batch>("batches").update(batchId, {
    ...next,
    phaseId,
    updatedAt: nowIso(),
  }))!;
  if (phaseId !== batch.phaseId) {
    for (const task of tasks) await db.collection<Task>("tasks").update(task.id, { phaseId, updatedAt: nowIso() });
  }
  await logActivity({
    projectId,
    actor: user,
    type: "batch.updated",
    summary: `${user.name} updated ${project.hierarchyLabels.level2.toLowerCase()} “${updated.title}”.`,
    targetType: "batch",
    targetId: batchId,
  });
  emitToProject(projectId, "batch", updated);
  return updated;
}

export async function deleteBatch(user: User, projectId: string, batchId: string): Promise<void> {
  const { project } = await requireProjectAccess(projectId, user, "structure.manage");
  const db = getStore();
  const batch = await db.collection<Batch>("batches").get(batchId);
  if (!batch || batch.projectId !== projectId) throw new AppError("Batch not found.", { status: 404 });
  const tasks = await db.collection<Task>("tasks").find({ where: { projectId, batchId } });
  if (tasks.length) throw new AppError("Move or delete the tasks in this batch before deleting it.", { status: 409 });
  await db.collection<Batch>("batches").remove(batchId);
  await logAudit({ actor: user, action: "batch.delete", targetType: "batch", targetId: batchId });
  await logActivity({
    projectId,
    actor: user,
    type: "batch.deleted",
    summary: `${user.name} deleted ${project.hierarchyLabels.level2.toLowerCase()} “${batch.title}”.`,
    targetType: "batch",
    targetId: batchId,
  });
  emitToProject(projectId, "batch.deleted", { id: batchId });
}

export async function assertPhaseWindow(project: Project, phaseId: string, startDate: string, endDate: string) {
  const phase = await getStore().collection<Phase>("phases").get(phaseId);
  if (!phase || phase.projectId !== project.id) throw new AppError("Phase not found.", { status: 404 });
  const problem = validateWithinRange(
    { startDate, endDate },
    { startDate: phase.startDate, endDate: phase.endDate },
    "Dates",
    project.hierarchyLabels.level1
  );
  if (problem) throw new AppError(problem, { status: 422 });
  return { phase };
}

export function ensureRange(start: string, end: string): void {
  const problem = validateDateRange({ startDate: start, endDate: end });
  if (problem) throw new AppError(problem, { status: 422 });
}
