import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { emitToProject } from "@/lib/realtime";
import { notify } from "@/lib/notify";
import { nowIso } from "@/lib/utils";
import type {
  ChatAttachment,
  ChatAttachmentKind,
  DirectMessage,
  DirectThread,
  Message,
  ProjectMember,
  Resource,
  User,
} from "@/lib/types";
import { requireProjectAccess } from "@/server/access";
import { getEntitlements, requireFeature } from "@/server/entitlements";

export interface MessageView extends Message {
  authorName: string;
  authorAvatar: string | null;
  replyTo?: { authorName: string; body: string } | null;
  seenCount: number;
}

export interface MessageUnreadSummary {
  total: number;
  byProject: Record<string, number>;
  directTotal: number;
}

async function projectAudience(projectId: string): Promise<{
  memberships: ProjectMember[];
  userById: Map<string, User>;
}> {
  const db = getStore();
  const [memberships, users] = await Promise.all([
    db.collection<ProjectMember>("project_members").find({ where: { projectId, status: "active" } }),
    db.collection<User>("users").find(),
  ]);
  return { memberships, userById: new Map(users.map((u) => [u.id, u])) };
}

async function memberNames(projectId: string): Promise<Map<string, User>> {
  const { memberships, userById } = await projectAudience(projectId);
  const out = new Map<string, User>();
  for (const member of memberships) {
    const user = userById.get(member.userId);
    if (user) out.set(user.id, user);
  }
  return out;
}

export async function listMessages(projectId: string, user: User): Promise<MessageView[]> {
  await requireProjectAccess(projectId, user, "project.view");
  const db = getStore();
  const messages = await db
    .collection<Message>("messages")
    .find({ where: { projectId }, orderBy: { field: "createdAt", direction: "asc" }, limit: 150 });
  const { memberships, userById } = await projectAudience(projectId);
  const byId = new Map(messages.map((m) => [m.id, m]));
  return messages
    .filter((m) => !m.deletedAt)
    .map((m) => {
      const reply = m.replyToId ? byId.get(m.replyToId) : null;
      const seenCount = memberships.filter(
        (member) =>
          member.userId !== m.authorId &&
          member.lastReadAt &&
          member.lastReadAt >= m.createdAt
      ).length;
      return {
        ...m,
        authorName: userById.get(m.authorId)?.name ?? "Member",
        authorAvatar: userById.get(m.authorId)?.avatarUrl ?? null,
        replyTo: reply
          ? { authorName: userById.get(reply.authorId)?.name ?? "Member", body: reply.body.slice(0, 140) }
          : null,
        seenCount,
      };
    });
}

export function attachmentKind(mimeType?: string | null, fileName?: string | null): ChatAttachmentKind {
  const mime = (mimeType ?? "").toLowerCase();
  const name = (fileName ?? "").toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/") || name.endsWith(".webm") || name.endsWith(".m4a") || name.endsWith(".mp3")) return "audio";
  return "document";
}

export async function attachmentsFromResources(resources: Resource[]): Promise<ChatAttachment[]> {
  return resources.map((resource) => ({
    resourceId: resource.id,
    kind: attachmentKind(resource.mimeType, resource.fileName),
    title: resource.title,
    fileName: resource.fileName ?? null,
    mimeType: resource.mimeType ?? null,
    sizeBytes: resource.sizeBytes,
    url: resource.url,
  }));
}

export async function loadAttachments(resourceIds: string[], projectId: string | null): Promise<ChatAttachment[]> {
  const ids = [...new Set(resourceIds)].slice(0, 6);
  if (ids.length === 0) return [];
  const resources = await getStore().collection<Resource>("resources").find();
  const allowed = resources.filter(
    (resource) => ids.includes(resource.id) && (projectId ? resource.projectId === projectId : resource.projectId == null)
  );
  return attachmentsFromResources(allowed);
}

export async function postMessage(
  projectId: string,
  user: User,
  input: { body: string; replyToId?: string; attachmentIds?: string[] }
): Promise<Message> {
  const { project } = await requireProjectAccess(projectId, user, "chat.post");
  const owner = await getStore().collection<User>("users").get(project.ownerId);
  if (!owner) throw new AppError("Project owner account not found.", { status: 409 });
  requireFeature(await getEntitlements(owner), "messaging");
  const body = input.body.trim();
  const attachments = await loadAttachments(input.attachmentIds ?? [], projectId);
  if (!body && attachments.length === 0) throw new AppError("Write a message or attach a file first.", { status: 422 });
  if (body.length > 5000) throw new AppError("Messages are limited to 5000 characters.", { status: 422 });

  const db = getStore();
  let reply: Message | null = null;
  if (input.replyToId) {
    reply = await db.collection<Message>("messages").get(input.replyToId);
    if (!reply || reply.projectId !== projectId) throw new AppError("The replied message was not found.", { status: 404 });
  }

  const now = nowIso();
  const message: Message = {
    id: crypto.randomUUID(),
    projectId,
    authorId: user.id,
    body,
    attachments,
    replyToId: reply?.id ?? null,
    reactions: [],
    editedAt: null,
    readBy: [user.id],
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Message>("messages").insert(message);

  const users = await memberNames(projectId);
  const mentioned = new Set<string>();
  for (const token of body.matchAll(/@([A-Za-z][A-Za-z'’-]{1,30})/g)) {
    const needle = token[1].toLowerCase();
    for (const member of users.values()) {
      const first = member.name.split(/\s+/)[0].toLowerCase();
      if (member.id !== user.id && (first === needle || member.name.toLowerCase().startsWith(needle))) {
        mentioned.add(member.id);
      }
    }
  }
  if (reply && reply.authorId !== user.id && !mentioned.has(reply.authorId)) {
    mentioned.add(reply.authorId);
  }
  for (const userId of mentioned) {
    await notify({
      userId,
      type: "message",
      title: reply?.authorId === userId ? "Reply to your message" : "You were mentioned",
      body: `${user.name} in ${project.title}: ${body.slice(0, 120)}`,
      projectId,
      actorId: user.id,
      href: `/app/projects/${projectId}/chat`,
      dedupeKey: `message:${message.id}:${userId}`,
    });
  }

  emitToProject(projectId, "message", {
    ...message,
    authorName: user.name,
    authorAvatar: user.avatarUrl ?? null,
  });
  return message;
}

export async function toggleReaction(
  projectId: string,
  user: User,
  messageId: string,
  emoji: string
): Promise<Message> {
  await requireProjectAccess(projectId, user, "project.view");
  const allowed = ["👍", "🎉", "❤️", "👀", "🔥", "🙌"];
  if (!allowed.includes(emoji)) throw new AppError("That reaction is not supported.", { status: 422 });
  const db = getStore();
  const message = await db.collection<Message>("messages").get(messageId);
  if (!message || message.projectId !== projectId) throw new AppError("Message not found.", { status: 404 });
  if (message.deletedAt) throw new AppError("This message was deleted.", { status: 409 });

  const reactions = [...message.reactions];
  const index = reactions.findIndex((r) => r.emoji === emoji);
  if (index === -1) {
    reactions.push({ emoji, userIds: [user.id] });
  } else {
    const current = reactions[index];
    const has = current.userIds.includes(user.id);
    const userIds = has ? current.userIds.filter((id) => id !== user.id) : [...current.userIds, user.id];
    if (userIds.length) reactions[index] = { ...current, userIds };
    else reactions.splice(index, 1);
  }
  const updated = (await db.collection<Message>("messages").update(messageId, { reactions, updatedAt: nowIso() }))!;
  emitToProject(projectId, "message.updated", updated);
  return updated;
}

export async function editMessage(
  projectId: string,
  user: User,
  messageId: string,
  body: string
): Promise<Message> {
  await requireProjectAccess(projectId, user, "chat.post");
  const text = body.trim();
  if (!text) throw new AppError("Message cannot be empty.", { status: 422 });
  const db = getStore();
  const message = await db.collection<Message>("messages").get(messageId);
  if (!message || message.projectId !== projectId) throw new AppError("Message not found.", { status: 404 });
  if (message.authorId !== user.id) throw new AppError("You can only edit your own messages.", { status: 403 });
  if (message.deletedAt) throw new AppError("This message was deleted.", { status: 409 });
  const updated = (await db.collection<Message>("messages").update(messageId, {
    body: text.slice(0, 5000),
    editedAt: nowIso(),
    updatedAt: nowIso(),
  }))!;
  emitToProject(projectId, "message.updated", updated);
  return updated;
}

export async function deleteMessage(projectId: string, user: User, messageId: string): Promise<Message> {
  const { membership } = await requireProjectAccess(projectId, user, "chat.post");
  const db = getStore();
  const message = await db.collection<Message>("messages").get(messageId);
  if (!message || message.projectId !== projectId) throw new AppError("Message not found.", { status: 404 });
  const leadership = ["owner", "manager", "lead"].includes(membership.role);
  if (message.authorId !== user.id && !leadership) {
    throw new AppError("You can only delete your own messages.", { status: 403 });
  }
  const updated = (await db.collection<Message>("messages").update(messageId, {
    deletedAt: nowIso(),
    body: "",
    updatedAt: nowIso(),
  }))!;
  emitToProject(projectId, "message.deleted", { id: messageId });
  return updated;
}

export async function markMessagesRead(projectId: string, user: User): Promise<void> {
  const { membership } = await requireProjectAccess(projectId, user, "project.view");
  const now = nowIso();
  await getStore()
    .collection<ProjectMember>("project_members")
    .update(membership.id, { lastReadAt: now, updatedAt: now });
}

async function unreadForMembership(membership: ProjectMember, userId: string): Promise<number> {
  const since = membership.lastReadAt ?? membership.joinedAt;
  if (!since) return 0;
  const messages = getStore().collection<Message>("messages");
  const [total, own] = await Promise.all([
    messages.count({ where: { projectId: membership.projectId, createdAt: { op: ">", value: since } } }),
    messages.count({
      where: { projectId: membership.projectId, authorId: userId, createdAt: { op: ">", value: since } },
    }),
  ]);
  return Math.max(0, total - own);
}

export async function getProjectUnreadCount(
  projectId: string,
  user: User,
  membership?: ProjectMember | null
): Promise<number> {
  let active = membership ?? null;
  if (!active) {
    const rows = await getStore()
      .collection<ProjectMember>("project_members")
      .find({ where: { projectId, userId: user.id, status: "active" }, limit: 1 });
    active = rows[0] ?? null;
  }
  if (!active) return 0;
  return unreadForMembership(active, user.id);
}

export async function getUnreadMessageSummary(user: User): Promise<MessageUnreadSummary> {
  const memberships = await getStore()
    .collection<ProjectMember>("project_members")
    .find({ where: { userId: user.id, status: "active" }, limit: 100 });
  const entries = await Promise.all(
    memberships.map(async (membership) => [membership.projectId, await unreadForMembership(membership, user.id)] as const)
  );
  const byProject: Record<string, number> = {};
  let total = 0;
  for (const [projectId, count] of entries) {
    byProject[projectId] = count;
    total += count;
  }
  const directTotal = await directUnreadCount(user.id);
  return { total: total + directTotal, byProject, directTotal };
}

/** Direct conversations count toward the Messages badge, not the per-project one. */
async function directUnreadCount(userId: string): Promise<number> {
  const store = getStore();
  const [threads, messages] = await Promise.all([
    store
      .collection<DirectThread>("direct_threads")
      .find({ where: { participantIds: { op: "array_contains", value: userId } }, limit: 100 }),
    store.collection<DirectMessage>("direct_messages").find(),
  ]);
  let unread = 0;
  for (const thread of threads) {
    const since = thread.lastReadAtBy?.[userId] ?? thread.createdAt;
    for (const message of messages) {
      if (message.threadId !== thread.id || message.deletedAt) continue;
      if (message.authorId !== userId && message.createdAt > since) unread += 1;
    }
  }
  return unread;
}
