import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import type { Message, Project, ProjectMember, User } from "@/lib/types";
import { getUnreadMessageSummary } from "@/server/services/messaging";
import { listDirectThreads } from "@/server/services/direct-messages";
import { MessagingHub, type ProjectConversation } from "@/components/app/messaging-hub";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage() {
  const user = await requireUser();
  const db = getStore();
  const [memberships, allProjects, summary, threads] = await Promise.all([
    db.collection<ProjectMember>("project_members").find({ where: { userId: user.id, status: "active" } }),
    db.collection<Project>("projects").find(),
    getUnreadMessageSummary(user),
    listDirectThreads(user),
  ]);
  const projects = allProjects.filter((project) => memberships.some((m) => m.projectId === project.id));
  const messagesByProject = await Promise.all(
    projects.map((project) => db.collection<Message>("messages").find({ where: { projectId: project.id }, limit: 200 }))
  );
  const users = await db.collection<User>("users").find();
  const userById = new Map(users.map((row) => [row.id, row]));

  const projectConversations: ProjectConversation[] = projects
    .map((project, index) => {
      const messages = messagesByProject[index].filter((message) => !message.deletedAt);
      const last = messages.length
        ? [...messages].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
        : null;
      return {
        id: project.id,
        title: project.title,
        accentColor: project.accentColor,
        lastPreview: last ? last.body.slice(0, 100) || "Sent an attachment" : "",
        lastAuthorName: last ? userById.get(last.authorId)?.name ?? "Member" : "",
        lastAt: last?.createdAt ?? null,
        unread: summary.byProject[project.id] ?? 0,
        messageCount: messages.length,
      };
    })
    .sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? ""));

  return (
    <MessagingHub
      projects={projectConversations}
      threads={threads.map((thread) => ({
        id: thread.id,
        name: thread.other.name,
        email: thread.other.email,
        avatarUrl: thread.other.avatarUrl,
        lastPreview: thread.lastPreview,
        lastAt: thread.lastMessageAt,
        unread: thread.unread,
      }))}
    />
  );
}
