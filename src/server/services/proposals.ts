import { z } from "zod";
import { AppError } from "@/lib/errors";
import { getStore } from "@/lib/db";
import type { Batch, User } from "@/lib/types";
import { notify } from "@/lib/notify";
import { requireProjectAccess, requireProjectMember, logAudit } from "@/server/access";
import { runAiAssist } from "@/server/services/ai";
import { createTask } from "@/server/services/tasks";

const proposalTaskSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(4000).default(""),
  priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  estimateHours: z.number().min(0).max(10_000).default(4),
  acceptanceCriteria: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
});

export interface ProposalTask {
  title: string;
  description: string;
  priority: "low" | "medium" | "high" | "critical";
  estimateHours: number;
  acceptanceCriteria: string[];
}

export interface ProjectProposal {
  summary: string;
  tasks: ProposalTask[];
}

function extractJson(text: string): unknown {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) throw new AppError("The AI did not return a usable proposal. Try again.", { status: 502 });
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new AppError("The AI proposal could not be read. Try again.", { status: 502 });
  }
}

/** Advisory only: nothing is saved until a person confirms with applyProjectProposal. */
export async function generateProjectProposal(projectId: string, user: User): Promise<ProjectProposal> {
  await requireProjectMember(projectId, user);
  const result = await runAiAssist(user, "project_proposal", { projectId });
  const parsed = extractJson(result.text) as { summary?: unknown; tasks?: unknown };
  const tasks = z.array(proposalTaskSchema).max(12).safeParse(parsed.tasks ?? []);
  if (!tasks.success || tasks.data.length === 0) {
    throw new AppError("The AI did not return any usable tasks. Try again with more project detail.", { status: 502 });
  }
  return {
    summary: typeof parsed.summary === "string" ? parsed.summary.slice(0, 1200) : "",
    tasks: tasks.data,
  };
}

function dateOnly(iso: string): string {
  return iso.slice(0, 10);
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export async function applyProjectProposal(
  projectId: string,
  user: User,
  input: { phaseId: string; batchId: string; tasks: ProposalTask[] }
): Promise<{ created: number }> {
  const { project } = await requireProjectAccess(projectId, user, "task.create");
  const tasks = z.array(proposalTaskSchema).min(1).max(12).parse(input.tasks);
  const batch = await getStore().collection<Batch>("batches").get(input.batchId);
  if (!batch || batch.projectId !== projectId || batch.phaseId !== input.phaseId) {
    throw new AppError("Choose a batch that belongs to this project and phase.", { status: 422 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const batchStart = dateOnly(batch.startDate);
  const batchEnd = dateOnly(batch.endDate);
  const startDate = today > batchStart ? today : batchStart;
  if (startDate > batchEnd) {
    throw new AppError("That batch has already ended. Choose a batch with remaining time.", { status: 422 });
  }

  let created = 0;
  for (const proposal of tasks) {
    const spanDays = Math.max(1, Math.min(30, Math.ceil(proposal.estimateHours / 6)));
    const desiredDue = addDays(startDate, spanDays);
    const dueDate = desiredDue > batchEnd ? batchEnd : desiredDue;
    await createTask(user, projectId, {
      phaseId: input.phaseId,
      batchId: input.batchId,
      title: proposal.title,
      description: proposal.description || "Proposed by the project AI assistant. Review and edit as needed.",
      acceptanceCriteria: proposal.acceptanceCriteria,
      priority: proposal.priority,
      startDate,
      dueDate,
      startTime: "09:00",
      dueTime: "17:00",
      estimateHours: proposal.estimateHours,
      dependencies: [],
      assigneeIds: [user.id],
      checklist: [],
      attachmentIds: [],
      parallel: false,
    });
    created += 1;
  }

  if (project.ownerId !== user.id) {
    await notify({
      userId: project.ownerId,
      type: "ai",
      title: "AI proposals applied",
      body: `${user.name} confirmed ${created} AI-proposed task${created === 1 ? "" : "s"} in “${project.title}”.`,
      projectId,
      phaseId: input.phaseId,
      batchId: input.batchId,
      actorId: user.id,
      href: `/app/projects/${projectId}?tab=tasks&phase=${input.phaseId}&batch=${input.batchId}`,
      dedupeKey: `proposal-applied:${projectId}:${crypto.randomUUID()}`,
    });
  }

  await logAudit({
    actor: user,
    action: "ai.proposal.applied",
    targetType: "project",
    targetId: projectId,
    meta: { phaseId: input.phaseId, batchId: input.batchId, tasks: created },
  });
  return { created };
}
