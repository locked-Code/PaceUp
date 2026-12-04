import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { notify } from "@/lib/notify";
import { nowIso } from "@/lib/utils";
import type { ChatAttachment, DirectMessage, DirectThread, Resource, User } from "@/lib/types";
import { logAppEvent } from "./app-log";
import { attachmentsFromResources } from "./messaging";

export interface DirectPerson {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

export interface DirectThreadView {
  id: string;
  other: DirectPerson;
  lastMessageAt: string;
  lastPreview: string;
  unread: number;
}

export interface DirectMessageView {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string | null;
  body: string;
  attachments: NonNullable<DirectMessage["attachments"]>;
  createdAt: string;
}

function person(user: User): DirectPerson {
  return { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl ?? null };
}

function sortedPair(a: string, b: string): string[] {
  return [a, b].sort();
}

async function usersById(ids: string[]): Promise<Map<string, User>> {
  const wanted = new Set(ids);
  const users = await getStore().collection<User>("users").find();
  return new Map(users.filter((u) => wanted.has(u.id)).map((u) => [u.id, u]));
}

async function requireThread(threadId: string, user: User): Promise<DirectThread> {
  const thread = await getStore().collection<DirectThread>("direct_threads").get(threadId);
  if (!thread || !thread.participantIds.includes(user.id)) {
    throw new AppError("Conversation not found.", { status: 404 });
  }
  return thread;
}

export async function listDirectThreads(user: User): Promise<DirectThreadView[]> {
  const threads = await getStore()
    .collection<DirectThread>("direct_threads")
    .find({ where: { participantIds: { op: "array_contains", value: user.id } }, limit: 100 });
  const others = await usersById(threads.flatMap((t) => t.participantIds.filter((id) => id !== user.id)));
  const messages = await getStore().collection<DirectMessage>("direct_messages").find();
  const views: DirectThreadView[] = [];
  for (const thread of threads) {
    const otherId = thread.participantIds.find((id) => id !== user.id);
    const other = otherId ? others.get(otherId) : null;
    if (!other) continue;
    const mine = messages.filter((m) => m.threadId === thread.id && !m.deletedAt);
    const since = thread.lastReadAtBy?.[user.id] ?? thread.createdAt;
    const unread = mine.filter((m) => m.createdAt > since && m.authorId !== user.id).length;
    const last = mine.length ? [...mine].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] : null;
    views.push({
      id: thread.id,
      other: person(other),
      lastMessageAt: last?.createdAt ?? thread.createdAt,
      lastPreview: last ? last.body.slice(0, 120) || "Attachment" : "Say hello",
      unread,
    });
  }
  return views.sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
}

export async function startDirectThread(user: User, input: { userId?: string; email?: string }): Promise<DirectThread> {
  const store = getStore();
  let other: User | null = null;
  if (input.userId) {
    other = await store.collection<User>("users").get(input.userId);
  } else if (input.email) {
    const email = input.email.trim().toLowerCase();
    const rows = await store.collection<User>("users").find({ where: { emailNormalized: email }, limit: 1 });
    other = rows[0] ?? null;
  }
  if (!other || other.deletedAt || other.status !== "active") {
    throw new AppError("No active PaceUp account matches that email. Ask them to join first.", { status: 404 });
  }
  if (other.id === user.id) throw new AppError("You cannot start a conversation with yourself.", { status: 422 });

  const pair = sortedPair(user.id, other.id);
  const existing = await store
    .collection<DirectThread>("direct_threads")
    .find({ where: { participantIds: { op: "array_contains", value: user.id } }, limit: 100 });
  const found = existing.find(
    (thread) => thread.participantIds.length === 2 && sortedPair(thread.participantIds[0], thread.participantIds[1]).join() === pair.join()
  );
  if (found) return found;

  const now = nowIso();
  const thread: DirectThread = {
    id: crypto.randomUUID(),
    participantIds: pair,
    createdBy: user.id,
    lastMessageAt: null,
    lastPreview: null,
    lastAuthorId: null,
    lastReadAtBy: { [user.id]: now },
    createdAt: now,
    updatedAt: now,
  };
  await store.collection<DirectThread>("direct_threads").insert(thread);
  await notify({
    userId: other.id,
    type: "message",
    title: `${user.name} started a conversation`,
    body: "Open Messages to reply.",
    href: `/app/messages/${thread.id}`,
    actorId: user.id,
    dedupeKey: `direct:${thread.id}:${other.id}`,
  });
  await logAppEvent({
    userId: user.id,
    userEmail: user.email,
    category: "chat",
    action: "direct_thread.start",
    status: "success",
    summary: `Started a direct conversation with ${other.name}.`,
    meta: { threadId: thread.id, otherId: other.id },
  });
  return thread;
}

export async function listDirectMessages(threadId: string, user: User): Promise<{ thread: DirectThread; other: DirectPerson; messages: DirectMessageView[] }> {
  const thread = await requireThread(threadId, user);
  const otherId = thread.participantIds.find((id) => id !== user.id)!;
  const people = await usersById([user.id, otherId]);
  const rows = await getStore()
    .collection<DirectMessage>("direct_messages")
    .find({ where: { threadId }, orderBy: { field: "createdAt", direction: "asc" }, limit: 300 });
  return {
    thread,
    other: person(people.get(otherId)!),
    messages: rows
      .filter((row) => !row.deletedAt)
      .map((row) => ({
        id: row.id,
        authorId: row.authorId,
        authorName: people.get(row.authorId)?.name ?? "Member",
        authorAvatar: people.get(row.authorId)?.avatarUrl ?? null,
        body: row.body,
        attachments: row.attachments ?? [],
        createdAt: row.createdAt,
      })),
  };
}

export async function loadThreadAttachments(threadId: string, ids: string[]): Promise<ChatAttachment[]> {
  const wanted = [...new Set(ids)].slice(0, 6);
  if (!wanted.length) return [];
  const resources = await getStore().collection<Resource>("resources").find({ where: { threadId } });
  return attachmentsFromResources(resources.filter((resource) => wanted.includes(resource.id)));
}

export async function postDirectMessage(
  threadId: string,
  user: User,
  input: { body: string; attachmentIds?: string[] }
): Promise<DirectMessage> {
  const thread = await requireThread(threadId, user);
  const body = input.body.trim();
  if (body.length > 5000) throw new AppError("Messages are limited to 5000 characters.", { status: 422 });
  const attachments = await loadThreadAttachments(threadId, input.attachmentIds ?? []);
  if (!body && attachments.length === 0) throw new AppError("Write a message or attach a file first.", { status: 422 });
  const now = nowIso();
  const message: DirectMessage = {
    id: crypto.randomUUID(),
    threadId,
    authorId: user.id,
    body,
    attachments,
    readBy: [user.id],
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  const store = getStore();
  await store.collection<DirectMessage>("direct_messages").insert(message);
  await store.collection<DirectThread>("direct_threads").update(threadId, {
    lastMessageAt: now,
    lastPreview: body.slice(0, 140) || "Attachment",
    lastAuthorId: user.id,
    lastReadAtBy: { ...(thread.lastReadAtBy ?? {}), [user.id]: now },
    updatedAt: now,
  });
  const otherId = thread.participantIds.find((id) => id !== user.id);
  if (otherId) {
    await notify({
      userId: otherId,
      type: "message",
      title: `New message from ${user.name}`,
      body: body.slice(0, 120) || "Sent an attachment",
      href: `/app/messages/${threadId}`,
      actorId: user.id,
      dedupeKey: `direct:${message.id}:${otherId}`,
    });
  }
  return message;
}

export async function markDirectRead(threadId: string, user: User): Promise<void> {
  const thread = await requireThread(threadId, user);
  await getStore().collection<DirectThread>("direct_threads").update(threadId, {
    lastReadAtBy: { ...(thread.lastReadAtBy ?? {}), [user.id]: nowIso() },
    updatedAt: nowIso(),
  });
}
