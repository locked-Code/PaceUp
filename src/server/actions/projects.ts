"use server";

import { revalidatePath } from "next/cache";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import {
  projectInputSchema,
  projectUpdateSchema,
  structuralUnitSchema,
  taskInputSchema,
  submissionSchema,
  reviewSchema,
  taskStatusSchema,
} from "@/lib/validators";
import {
  activateProject,
  createProject,
  deleteProject,
  setProjectStatus,
  updateProject,
} from "@/server/services/projects";
import {
  createBatch,
  createPhase,
  deleteBatch,
  deletePhase,
  updateBatch,
  updatePhase,
} from "@/server/services/hierarchy";
import {
  addTaskComment,
  createTask,
  deleteTask,
  reviewTask,
  setTaskStatus,
  submitTask,
  toggleChecklistItem,
  updateTask,
  listTaskComments,
  type TaskConflict,
} from "@/server/services/tasks";

function touch(projectId: string) {
  revalidatePath("/app");
  revalidatePath("/app/projects");
  revalidatePath(`/app/projects/${projectId}`);
}

export async function createProjectAction(input: unknown): Promise<ActionResult<{ projectId: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(projectInputSchema, input);
    const project = await createProject(user, data);
    touch(project.id);
    return ok({ projectId: project.id }, "Project created as a draft.");
  });
}

export async function updateProjectAction(projectId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(projectUpdateSchema, input);
    await updateProject(user, projectId, data);
    touch(projectId);
    return ok(undefined, "Project updated.");
  });
}

export async function activateProjectAction(projectId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await activateProject(user, projectId);
    touch(projectId);
    return ok(undefined, "Project activated. Dates are confirmed.");
  });
}

export async function setProjectStatusAction(
  projectId: string,
  status: "completed" | "cancelled" | "archived" | "planned" | "on_hold"
): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await setProjectStatus(user, projectId, status);
    touch(projectId);
    return ok(undefined, "Project status updated.");
  });
}

export async function deleteProjectAction(projectId: string, confirmTitle: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deleteProject(user, projectId, confirmTitle);
    revalidatePath("/app");
    revalidatePath("/app/projects");
    return ok(undefined, "Project deleted.");
  });
}

export async function createPhaseAction(projectId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(structuralUnitSchema, input);
    const phase = await createPhase(user, projectId, data);
    touch(projectId);
    return ok({ id: phase.id }, "Phase added.");
  });
}

export async function updatePhaseAction(projectId: string, phaseId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(structuralUnitSchema, input);
    await updatePhase(user, projectId, phaseId, data);
    touch(projectId);
    return ok(undefined, "Phase updated.");
  });
}

export async function deletePhaseAction(projectId: string, phaseId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deletePhase(user, projectId, phaseId);
    touch(projectId);
    return ok(undefined, "Phase deleted.");
  });
}

export async function createBatchAction(projectId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(structuralUnitSchema, input);
    const batch = await createBatch(user, projectId, data);
    touch(projectId);
    return ok({ id: batch.id }, "Batch added.");
  });
}

export async function updateBatchAction(projectId: string, batchId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(structuralUnitSchema, input);
    await updateBatch(user, projectId, batchId, data);
    touch(projectId);
    return ok(undefined, "Batch updated.");
  });
}

export async function deleteBatchAction(projectId: string, batchId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deleteBatch(user, projectId, batchId);
    touch(projectId);
    return ok(undefined, "Batch deleted.");
  });
}

export async function createTaskAction(
  projectId: string,
  input: unknown
): Promise<ActionResult<{ taskId: string; conflicts: TaskConflict[] }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(taskInputSchema, input);
    const { task, conflicts } = await createTask(user, projectId, data);
    touch(projectId);
    return ok(
      { taskId: task.id, conflicts },
      conflicts.length
        ? "Task created — note the scheduling conflicts with teammates."
        : "Task created and assignees notified."
    );
  });
}

export async function updateTaskAction(
  projectId: string,
  taskId: string,
  input: unknown
): Promise<ActionResult<{ conflicts: TaskConflict[] }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(taskInputSchema, input);
    const { conflicts } = await updateTask(user, projectId, taskId, data);
    touch(projectId);
    return ok({ conflicts }, "Task updated.");
  });
}

export async function setTaskStatusAction(projectId: string, taskId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(taskStatusSchema, input);
    if (["submitted", "approved", "changes_requested"].includes(data.status)) {
      return { ok: false, error: "Use submit or review to move a task into submission or approval." };
    }
    await setTaskStatus(user, projectId, taskId, data.status as "backlog" | "ready" | "in_progress" | "blocked" | "cancelled", data.reason);
    touch(projectId);
    return ok(undefined, "Task status updated.");
  });
}

export async function toggleChecklistAction(
  projectId: string,
  taskId: string,
  itemId: string,
  done: boolean
): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await toggleChecklistItem(user, projectId, taskId, itemId, done);
    touch(projectId);
    return ok(undefined, "Checklist updated.");
  });
}

export async function submitTaskAction(projectId: string, taskId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(submissionSchema, input);
    await submitTask(user, projectId, taskId, data);
    touch(projectId);
    return ok(undefined, "Submitted for review.");
  });
}

export async function reviewTaskAction(projectId: string, taskId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(reviewSchema, input);
    await reviewTask(user, projectId, taskId, data);
    touch(projectId);
    return ok(undefined, data.decision === "approved" ? "Task approved and marked complete." : "Review recorded.");
  });
}

export async function addTaskCommentAction(projectId: string, taskId: string, body: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await addTaskComment(user, projectId, taskId, body);
    touch(projectId);
    return ok(undefined, "Comment posted.");
  });
}

export async function deleteTaskAction(projectId: string, taskId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deleteTask(user, projectId, taskId);
    touch(projectId);
    return ok(undefined, "Task deleted.");
  });
}

export async function listTaskCommentsAction(
  projectId: string,
  taskId: string
): Promise<ActionResult<Awaited<ReturnType<typeof listTaskComments>>>> {
  return runAction(async () => {
    await requireUser();
    const comments = await listTaskComments(projectId, taskId);
    return ok(comments);
  });
}
