import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { emitToProject } from "@/lib/realtime";
import { notify } from "@/lib/notify";
import { nowIso } from "@/lib/utils";
import type { Message, ProjectMember, User } from "@/lib/types";
import { requireProjectAccess } from "@/server/access";
import { getEntitlements, requireFeature } from "@/server/entitlements";

export interface MessageView extends Message {
  authorName: string;
  authorAvatar: string | null;
  replyTo?: { authorName: string; body: string } | null;
}

async function memberNames(projectId: string): Promise<Map<string, User>> {
  const members = await getStore()
    .collection<ProjectMember>("project_members")
    .find({ where: { projectId, status: "active" } });
  const users = await getStore().collection<User>("users").find();
  const byId = new Map(users.map((u) => [u.id, u]));
  const out = new Map<string, User>();
  for (const member of members) {
    const user = byId.get(member.userId);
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
  const users = await memberNames(projectId);
  const byId = new Map(messages.map((m) => [m.id, m]));
  return messages
    .filter((m) => !m.deletedAt)
    .map((m) => {
      const reply = m.replyToId ? byId.get(m.replyToId) : null;
      return {
        ...m,
        authorName: users.get(m.authorId)?.name ?? "Member",
        authorAvatar: users.get(m.authorId)?.avatarUrl ?? null,
        replyTo: reply
          ? { authorName: users.get(reply.authorId)?.name ?? "Member", body: reply.body.slice(0, 140) }
          : null,
      };
    });
}

export async function postMessage(
  projectId: string,
  user: User,
  input: { body: string; replyToId?: string }
): Promise<Message> {
  const { project } = await requireProjectAccess(projectId, user, "chat.post");
  const owner = await getStore().collection<User>("users").get(project.ownerId);
  if (!owner) throw new AppError("Project owner account not found.", { status: 409 });
  requireFeature(await getEntitlements(owner), "messaging");
  const body = input.body.trim();
  if (!body) throw new AppError("Write a message first.", { status: 422 });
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
      href: `/app/projects/${projectId}?tab=chat`,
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
  await requireProjectAccess(projectId, user, "project.view");
  const db = getStore();
  const messages = await db.collection<Message>("messages").find({ where: { projectId }, limit: 300 });
  for (const message of messages) {
    if (!message.readBy.includes(user.id)) {
      await db.collection<Message>("messages").update(message.id, {
        readBy: [...message.readBy, user.id],
        updatedAt: nowIso(),
      });
    }
  }
}
