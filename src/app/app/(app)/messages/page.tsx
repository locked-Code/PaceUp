import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquare, MessagesSquare } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import type { Message, Project, ProjectMember, User } from "@/lib/types";
import { timeAgo } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Messages" };

interface Conversation {
  project: Project;
  last: Message | null;
  authorName: string;
  unread: number;
  messageCount: number;
}

export default async function MessagesPage() {
  const user = await requireUser();
  const db = getStore();
  const memberships = await db
    .collection<ProjectMember>("project_members")
    .find({ where: { userId: user.id, status: "active" } });
  const allProjects = await db.collection<Project>("projects").find();
  const projects = allProjects.filter((p) => memberships.some((m) => m.projectId === p.id));

  const messagesByProject = await Promise.all(
    projects.map((p) => db.collection<Message>("messages").find({ where: { projectId: p.id }, limit: 200 }))
  );
  const users = await db.collection<User>("users").find();
  const userById = new Map(users.map((u) => [u.id, u]));

  const conversations: Conversation[] = projects
    .map((project, index) => {
      const messages = messagesByProject[index].filter((m) => !m.deletedAt);
      const last = messages.length
        ? [...messages].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
        : null;
      return {
        project,
        last,
        authorName: last ? userById.get(last.authorId)?.name ?? "Member" : "",
        unread: messages.filter((m) => m.authorId !== user.id && !m.readBy.includes(user.id)).length,
        messageCount: messages.length,
      };
    })
    .sort((a, b) => (b.last?.createdAt ?? "").localeCompare(a.last?.createdAt ?? ""));

  const totalUnread = conversations.reduce((sum, c) => sum + c.unread, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Messages"
        description={
          totalUnread > 0
            ? `${totalUnread} unread message${totalUnread === 1 ? "" : "s"} across your project chats.`
            : "Chat with your project teams. Live updates refresh while a project chat is open."
        }
      />

      {conversations.length === 0 ? (
        <EmptyState
          icon={<MessagesSquare className="size-5" />}
          title="No project chats yet"
          description="Chats are tied to projects. Join or create a project to start talking with your team."
          action={
            <Button asChild size="sm">
              <Link href="/app/projects">Browse projects</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {conversations.map(({ project, last, authorName, unread, messageCount }) => (
            <li key={project.id}>
              <Link
                href={`/app/projects/${project.id}?tab=chat`}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40",
                  unread > 0 && "bg-primary/[0.03]"
                )}
              >
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-[4px] text-[13px] font-semibold text-white"
                  style={{ backgroundColor: project.accentColor }}
                  aria-hidden
                >
                  {project.title.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[13px] font-semibold">{project.title}</p>
                    <span className="text-[10px] text-muted-foreground">{messageCount} messages</span>
                  </div>
                  <p className="truncate text-[12px] text-muted-foreground">
                    {last ? (
                      <>
                        <span className="font-medium text-foreground/80">{authorName}:</span> {last.body.slice(0, 120)}
                      </>
                    ) : (
                      "No messages yet — say hello to your team."
                    )}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {last && <span className="text-[10px] text-muted-foreground">{timeAgo(last.createdAt)}</span>}
                  {unread > 0 && (
                    <Badge variant="default">
                      <MessageSquare className="size-2.5" /> {unread} new
                    </Badge>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[11px] text-muted-foreground">
        Heads up: live delivery currently refreshes the open chat every few seconds. A server-sent-events endpoint is
        planned; messages are always persisted server-side first.
      </p>
    </div>
  );
}
