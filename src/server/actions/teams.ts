"use server";

import { revalidatePath } from "next/cache";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import { assistantSchema, teamAssignSchema, teamSchema } from "@/lib/validators";
import {
  assignTeamMember,
  createTeam,
  delegateAssistant,
  deleteTeam,
  removeTeamMember,
  revokeAssistant,
  updateTeam,
} from "@/server/services/teams";

function touch(projectId: string) {
  revalidatePath(`/app/projects/${projectId}`);
}

export async function createTeamAction(projectId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(teamSchema, input);
    const team = await createTeam(user, projectId, data);
    touch(projectId);
    return ok({ id: team.id }, "Team created.");
  });
}

export async function updateTeamAction(projectId: string, teamId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(teamSchema, input);
    await updateTeam(user, projectId, teamId, data);
    touch(projectId);
    return ok(undefined, "Team updated.");
  });
}

export async function deleteTeamAction(projectId: string, teamId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deleteTeam(user, projectId, teamId);
    touch(projectId);
    return ok(undefined, "Team deleted. Members were moved up one level.");
  });
}

export async function assignTeamMemberAction(projectId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(teamAssignSchema, input);
    await assignTeamMember(user, projectId, data);
    touch(projectId);
    return ok(undefined, "Team roster updated.");
  });
}

export async function removeTeamMemberAction(
  projectId: string,
  teamId: string,
  userId: string,
  input: { reasons: string[]; note: string }
): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await removeTeamMember(user, projectId, teamId, userId, input);
    touch(projectId);
    return ok(undefined, "Member removed from the team. The reason is on their record.");
  });
}

export async function delegateAssistantAction(projectId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(assistantSchema, input);
    await delegateAssistant(user, projectId, data);
    touch(projectId);
    return ok(undefined, "Assistant delegated. The grant expires automatically.");
  });
}

export async function revokeAssistantAction(projectId: string, memberId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await revokeAssistant(user, projectId, memberId);
    touch(projectId);
    return ok(undefined, "Assistant access revoked.");
  });
}