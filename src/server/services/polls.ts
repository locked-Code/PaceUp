import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import { getEntitlements, requireFeature } from "@/server/entitlements";
import { requireProjectAccess } from "@/server/access";
import { emitToProject } from "@/lib/realtime";
import type { Poll, ProjectMember, ProjectRole, User, Vote } from "@/lib/types";

export interface PollView extends Poll {
  createdByName: string;
  totalVotes: number;
  participantCount: number;
  counts: Record<string, number>;
  myVote: string[];
  voters: { userId: string; name: string; optionIds: string[] }[] | null;
}

export async function listPolls(projectId: string, user: User): Promise<PollView[]> {
  await requireProjectAccess(projectId, user, "project.view");
  const db = getStore();
  const [polls, votes, members, users] = await Promise.all([
    db.collection<Poll>("polls").find({ where: { projectId }, orderBy: { field: "createdAt", direction: "desc" } }),
    db.collection<Vote>("votes").find({ where: { projectId } }),
    db.collection<ProjectMember>("project_members").find({ where: { projectId, status: "active" } }),
    db.collection<User>("users").find(),
  ]);
  const memberIds = new Set(members.map((m) => m.userId));
  const userById = new Map(users.map((u) => [u.id, u]));

  return polls.map((poll) => {
    const pollVotes = votes.filter((v) => v.pollId === poll.id && memberIds.has(v.userId));
    const counts: Record<string, number> = Object.fromEntries(poll.options.map((option) => [option.id, 0]));
    for (const vote of pollVotes) {
      for (const optionId of vote.optionIds) {
        if (counts[optionId] !== undefined) counts[optionId] += 1;
      }
    }
    const myVote = pollVotes.find((v) => v.userId === user.id)?.optionIds ?? [];
    return {
      ...poll,
      createdByName: userById.get(poll.createdBy)?.name ?? "Member",
      totalVotes: pollVotes.length,
      participantCount: pollVotes.length,
      counts,
      myVote,
      voters: poll.anonymous
        ? null
        : pollVotes.map((vote) => ({
            userId: vote.userId,
            name: userById.get(vote.userId)?.name ?? "Member",
            optionIds: vote.optionIds,
          })),
    };
  });
}

export async function createPoll(
  user: User,
  projectId: string,
  input: {
    title: string;
    description?: string;
    type: "single" | "multiple";
    options: string[];
    closesAt?: string | null;
    eligibleRole: ProjectRole | "all";
    anonymous: boolean;
  }
): Promise<Poll> {
  await requireProjectAccess(projectId, user, "poll.manage");
  const ctx = await getEntitlements(user);
  requireFeature(ctx, "polls");

  const options = Array.from(new Set(input.options.map((option) => option.trim()).filter(Boolean)));
  if (options.length < 2) throw new AppError("Add at least two distinct options.", { status: 422 });
  if (options.length > 12) throw new AppError("Polls support up to 12 options.", { status: 422 });
  const title = input.title.trim();
  if (!title) throw new AppError("Give the poll a question.", { status: 422 });

  const now = nowIso();
  const poll: Poll = {
    id: crypto.randomUUID(),
    projectId,
    createdBy: user.id,
    title: title.slice(0, 200),
    description: input.description?.trim().slice(0, 1000) || undefined,
    type: input.type,
    options: options.map((label) => ({ id: crypto.randomUUID(), label: label.slice(0, 120) })),
    closesAt: input.closesAt ? new Date(`${input.closesAt}T23:59:59.999Z`).toISOString() : null,
    eligibleRole: input.eligibleRole,
    anonymous: input.anonymous,
    status: "open",
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<Poll>("polls").insert(poll);
  emitToProject(projectId, "poll", { id: poll.id });
  return poll;
}

export async function votePoll(user: User, projectId: string, pollId: string, optionIds: string[]): Promise<void> {
  const { membership } = await requireProjectAccess(projectId, user, "poll.vote");
  const db = getStore();
  const poll = await db.collection<Poll>("polls").get(pollId);
  if (!poll || poll.projectId !== projectId) throw new AppError("Poll not found.", { status: 404 });
  if (poll.status !== "open") throw new AppError("This poll is closed.", { status: 409 });
  if (poll.closesAt && new Date(poll.closesAt).getTime() < Date.now()) {
    await db.collection<Poll>("polls").update(poll.id, { status: "closed", updatedAt: nowIso() });
    throw new AppError("This poll has closed.", { status: 409 });
  }
  if (poll.eligibleRole !== "all" && poll.eligibleRole !== membership.role) {
    throw new AppError("Your project role is not eligible to vote in this poll.", { status: 403 });
  }
  const valid = new Set(poll.options.map((option) => option.id));
  let selection = Array.from(new Set(optionIds)).filter((id) => valid.has(id));
  if (selection.length === 0) throw new AppError("Select at least one option.", { status: 422 });
  if (poll.type === "single") selection = selection.slice(0, 1);

  const votes = await db.collection<Vote>("votes").find({ where: { pollId, userId: user.id }, limit: 1 });
  if (votes[0]) {
    await db.collection<Vote>("votes").update(votes[0].id, { optionIds: selection, updatedAt: nowIso() });
  } else {
    await db.collection<Vote>("votes").insert({
      id: crypto.randomUUID(),
      pollId,
      projectId,
      userId: user.id,
      optionIds: selection,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
  }
  emitToProject(projectId, "poll.vote", { pollId });
}

export async function closePoll(user: User, projectId: string, pollId: string): Promise<void> {
  await requireProjectAccess(projectId, user, "poll.manage");
  const db = getStore();
  const poll = await db.collection<Poll>("polls").get(pollId);
  if (!poll || poll.projectId !== projectId) throw new AppError("Poll not found.", { status: 404 });
  await db.collection<Poll>("polls").update(pollId, { status: "closed", updatedAt: nowIso() });
  emitToProject(projectId, "poll.closed", { pollId });
}
