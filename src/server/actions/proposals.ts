"use server";

import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction } from "@/server/action-utils";
import { applyProjectProposal, generateProjectProposal, type ProjectProposal } from "@/server/services/proposals";

export async function generateProjectProposalAction(projectId: string): Promise<ActionResult<ProjectProposal>> {
  return runAction(async () => {
    const user = await requireUser();
    const proposal = await generateProjectProposal(projectId, user);
    return ok(proposal, "Proposal ready for review. Nothing has been created yet.");
  });
}

export async function applyProjectProposalAction(
  projectId: string,
  input: { phaseId: string; batchId: string; tasks: ProjectProposal["tasks"] }
): Promise<ActionResult<{ created: number }>> {
  return runAction(async () => {
    const user = await requireUser();
    const result = await applyProjectProposal(projectId, user, input);
    return ok(result, `${result.created} task${result.created === 1 ? "" : "s"} created from the proposal.`);
  });
}
