import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { emitToProject } from "@/lib/realtime";
import { notify } from "@/lib/notify";
import { nowIso } from "@/lib/utils";
import type { DiscussionPost, User } from "@/lib/types";
import { logAudit, requireProjectAccess } from "@/server/access";
import { logActivity } from "./projects";

export interface DiscussionView extends DiscussionPost {
  authorName: string;
  authorAvatar: string | null;
  resolvedByName: string | null;
  replies: DiscussionView[];
}

async function viewFor(posts: DiscussionPost[], projectId: string): Promise<DiscussionView[]> {
  const users = await getStore().collection<User>("users").find();
  const byId = new Map(users.map((u) => [u.id, u]));
  const mapped = posts.map((post) => ({
    ...post,
    authorName: byId.get(post.authorId)?.name ?? "Member",
    authorAvatar: byId.get(post.authorId)?.avatarUrl ?? null,
    resolvedByName: post.resolvedBy ? (byId.get(post.resolvedBy)?.name ?? "Member") : null,
    replies: [] as DiscussionView[],
  }));
  const byPostId = new Map(mapped.map((p) => [p.id, p]));
  const roots: DiscussionView[] = [];
  for (const post of mapped) {
    if (post.parentId && byPostId.has(post.parentId)) byPostId.get(post.parentId)!.replies.push(post);
    else roots.push(post);
  }
  const open = roots.filter((p) => p.status === "open");
  const closed = roots.filter((p) => p.status !== "open");
  void projectId;
  return [...open, ...closed];
}

export async function listDiscussions(projectId: string, user: User): Promise<DiscussionView[]> {
  await requireProjectAccess(projectId, user, "project.view");
  const posts = await getStore()
    .collection<DiscussionPost>("discussions")
    .find({ where: { projectId }, limit: 300 });
  posts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return viewFor(posts, projectId);
}

export async function createDiscussion(
  user: User,
  projectId: string,
  input: { kind: "comment" | "decision" | "objection"; title?: string; body: string; parentId?: string; reasonType?: string }
): Promise<DiscussionPost> {
  const { project } = await requireProjectAccess(projectId, user, "chat.post");
  const db = getStore();
  if (input.parentId) {
    const parent = await db.collection<DiscussionPost>("discussions").get(input.parentId);
    if (!parent || parent.projectId !== projectId) throw new AppError("Parent discussion not found.", { status: 404 });
    if (parent.parentId) throw new AppError("Threads are limited to two levels. Reply inside the thread instead.", { status: 422 });
  }
  const now = nowIso();
  const post: DiscussionPost = {
    id: crypto.randomUUID(),
    projectId,
    authorId: user.id,
    parentId: input.parentId ?? null,
    kind: input.kind,
    title: input.kind === "decision" ? (input.title?.trim() || input.body.slice(0, 80)) : null,
    body: input.body.trim(),
    reasonType: input.kind === "objection" ? ((input.reasonType as DiscussionPost["reasonType"]) ?? "other") : null,
    status: "open",
    resolvedBy: null,
    resolvedAt: null,
    resolution: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<DiscussionPost>("discussions").insert(post);

  if (input.parentId) {
    const parent = (await db.collection<DiscussionPost>("discussions").get(input.parentId))!;
    if (parent.authorId !== user.id) {
      await notify({
        userId: parent.authorId,
        type: "discussion",
        title: input.kind === "objection" ? "A reasoned objection was raised" : "New reply in your thread",
        body: `${user.name} in ${project.title}: ${post.body.slice(0, 140)}`,
        projectId,
        actorId: user.id,
        href: `/app/projects/${projectId}?tab=discussion`,
        dedupeKey: `discussion-reply:${post.id}`,
      });
    }
  } else if (input.kind === "decision") {
    const members = await db
      .collection<{ userId: string; status: string }>("project_members")
      .find({ where: { projectId, status: "active" } });
    for (const member of members) {
      if (member.userId === user.id) continue;
      await notify({
        userId: member.userId,
        type: "discussion",
        title: "A decision needs your opinion",
        body: `${user.name} proposed: ${post.title}`,
        projectId,
        actorId: user.id,
        href: `/app/projects/${projectId}?tab=discussion`,
        dedupeKey: `decision:${post.id}:${member.userId}`,
      });
    }
  }

  await logActivity({
    projectId,
    actor: user,
    type: input.kind === "objection" ? "discussion.objection" : "discussion.created",
    summary:
      input.kind === "objection"
        ? `${user.name} raised a reasoned objection (${post.reasonType}).`
        : `${user.name} started a ${input.kind === "decision" ? "decision" : "thread"}: “${post.title ?? post.body.slice(0, 60)}”.`,
    targetType: "discussion",
    targetId: post.id,
  });
  emitToProject(projectId, "discussion", post);
  return post;
}

export async function resolveDiscussion(
  user: User,
  projectId: string,
  postId: string,
  input: { status: "resolved" | "dismissed"; resolution: string }
): Promise<DiscussionPost> {
  const { membership } = await requireProjectAccess(projectId, user, "project.view");
  const db = getStore();
  const post = await db.collection<DiscussionPost>("discussions").get(postId);
  if (!post || post.projectId !== projectId) throw new AppError("Discussion not found.", { status: 404 });
  if (post.status !== "open") throw new AppError("This discussion is already closed.", { status: 409 });
  const canResolve =
    post.authorId === user.id || ["owner", "manager", "lead"].includes(membership.role) || post.kind === "decision";
  if (!canResolve) throw new AppError("Only the author, a lead or the decision owner can close this.", { status: 403 });

  const updated = (await db.collection<DiscussionPost>("discussions").update(postId, {
    status: input.status,
    resolution: input.resolution.trim(),
    resolvedBy: user.id,
    resolvedAt: nowIso(),
    updatedAt: nowIso(),
  }))!;
  if (post.authorId !== user.id) {
    await notify({
      userId: post.authorId,
      type: "discussion",
      title: `Your ${post.kind} was ${input.status}`,
      body: `${user.name}: ${input.resolution.slice(0, 160)}`,
      projectId,
      actorId: user.id,
      href: `/app/projects/${projectId}?tab=discussion`,
      dedupeKey: `discussion-resolved:${postId}:${user.id}`,
    });
  }
  await logAudit({
    actor: user,
    action: `discussion.${input.status}`,
    targetType: "discussion",
    targetId: postId,
    meta: { projectId, resolution: input.resolution },
  });
  await logActivity({
    projectId,
    actor: user,
    type: "discussion.resolved",
    summary: `${user.name} marked a ${post.kind} ${input.status}: ${input.resolution.slice(0, 120)}`,
    targetType: "discussion",
    targetId: postId,
  });
  emitToProject(projectId, "discussion", updated);
  return updated;
}

export async function deleteDiscussion(user: User, projectId: string, postId: string): Promise<void> {
  const { membership } = await requireProjectAccess(projectId, user, "project.view");
  const db = getStore();
  const post = await db.collection<DiscussionPost>("discussions").get(postId);
  if (!post || post.projectId !== projectId) throw new AppError("Discussion not found.", { status: 404 });
  const leadership = ["owner", "manager"].includes(membership.role);
  if (post.authorId !== user.id && !leadership) throw new AppError("You can only delete your own posts.", { status: 403 });
  const replies = await db.collection<DiscussionPost>("discussions").find({ where: { parentId: postId } });
  for (const reply of replies) await db.collection<DiscussionPost>("discussions").remove(reply.id);
  await db.collection<DiscussionPost>("discussions").remove(postId);
  emitToProject(projectId, "discussion", { id: postId, deleted: true });
}