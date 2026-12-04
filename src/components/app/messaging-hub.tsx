"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Hash, MessageSquarePlus, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { startDirectThreadAction } from "@/server/actions/direct-messages";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { timeAgo, cn } from "@/lib/utils";

export interface ProjectConversation {
  id: string;
  title: string;
  accentColor: string;
  lastPreview: string;
  lastAuthorName: string;
  lastAt: string | null;
  unread: number;
  messageCount: number;
}

export interface DirectConversation {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  lastPreview: string;
  lastAt: string;
  unread: number;
}

export function MessagingHub({
  projects,
  threads,
}: {
  projects: ProjectConversation[];
  threads: DirectConversation[];
}) {
  const router = useRouter();
  const [filter, setFilter] = React.useState("");
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const needle = filter.trim().toLowerCase();
  const visibleProjects = needle
    ? projects.filter((item) => item.title.toLowerCase().includes(needle))
    : projects;
  const visibleThreads = needle
    ? threads.filter(
        (item) => item.name.toLowerCase().includes(needle) || item.email.toLowerCase().includes(needle)
      )
    : threads;

  async function startChat(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await startDirectThreadAction({ email });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setInviteOpen(false);
    setEmail("");
    if (result.data?.threadId) router.push(`/app/messages/${result.data.threadId}`);
  }

  return (
    <div className="grid h-full min-h-0 lg:grid-cols-[340px_1fr]">
      <aside className="flex min-h-0 flex-col border-r border-border bg-card">
        <div className="space-y-2 border-b border-border p-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder="Search people or projects…"
                aria-label="Search conversations"
                className="h-8 pl-7 text-[12px]"
              />
            </div>
            <Button
              type="button"
              size="icon"
              variant="outline"
              onClick={() => setInviteOpen((open) => !open)}
              aria-label="Start a new conversation"
              title="New conversation"
            >
              <MessageSquarePlus />
            </Button>
          </div>
          {inviteOpen && (
            <form onSubmit={startChat} className="space-y-2 rounded-[4px] border border-border bg-muted/30 p-2">
              <p className="text-[11px] font-medium">Chat with anyone on PaceUp</p>
              <Input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                required
                placeholder="their-email@example.com"
                aria-label="Person's email"
                className="h-8 text-[12px]"
              />
              <Button type="submit" size="sm" loading={busy} className="w-full">
                <Send /> Start chat
              </Button>
              <p className="text-[10px] text-muted-foreground">
                They must already have an active PaceUp account. They will get a notification.
              </p>
            </form>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <section className="p-2">
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Direct messages
            </p>
            {visibleThreads.length === 0 ? (
              <p className="px-2 py-3 text-[11px] text-muted-foreground">
                {threads.length === 0
                  ? "No direct conversations yet. Start one with an email above."
                  : "No direct conversation matches your search."}
              </p>
            ) : (
              <ul className="space-y-0.5">
                {visibleThreads.map((thread) => (
                  <li key={thread.id}>
                    <Link
                      href={`/app/messages/${thread.id}`}
                      className={cn(
                        "flex items-center gap-2.5 rounded-[4px] px-2 py-2 hover:bg-muted/60",
                        thread.unread > 0 && "bg-primary/[0.04]"
                      )}
                    >
                      <UserAvatar name={thread.name} src={thread.avatarUrl} size={30} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[12.5px] font-medium">{thread.name}</p>
                          <span className="shrink-0 text-[9px] text-muted-foreground">{timeAgo(thread.lastAt)}</span>
                        </div>
                        <p className="truncate text-[11px] text-muted-foreground">{thread.lastPreview}</p>
                      </div>
                      {thread.unread > 0 && <Badge variant="default">{thread.unread}</Badge>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="border-t border-border p-2">
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Project chats
            </p>
            {visibleProjects.length === 0 ? (
              <p className="px-2 py-3 text-[11px] text-muted-foreground">No project chat matches your search.</p>
            ) : (
              <ul className="space-y-0.5">
                {visibleProjects.map((project) => (
                  <li key={project.id}>
                    <Link
                      href={`/app/projects/${project.id}/chat`}
                      className={cn(
                        "flex items-center gap-2.5 rounded-[4px] px-2 py-2 hover:bg-muted/60",
                        project.unread > 0 && "bg-primary/[0.04]"
                      )}
                    >
                      <span
                        className="flex size-[30px] shrink-0 items-center justify-center rounded-[4px] text-[11px] font-semibold text-white"
                        style={{ backgroundColor: project.accentColor }}
                        aria-hidden
                      >
                        {project.title.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[12.5px] font-medium">{project.title}</p>
                          {project.lastAt && (
                            <span className="shrink-0 text-[9px] text-muted-foreground">{timeAgo(project.lastAt)}</span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {project.lastAt ? (
                            <>
                              <span className="text-foreground/70">{project.lastAuthorName}:</span> {project.lastPreview}
                            </>
                          ) : (
                            "No messages yet"
                          )}
                        </p>
                      </div>
                      {project.unread > 0 ? (
                        <Badge variant="default">{project.unread}</Badge>
                      ) : (
                        <Hash className="size-3 text-muted-foreground/50" />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </aside>

      <section className="hidden min-h-0 flex-col items-center justify-center gap-3 p-8 text-center lg:flex">
        <div className="grid size-12 place-items-center rounded-full bg-muted">
          <MessageSquarePlus className="size-5 text-muted-foreground" />
        </div>
        <p className="text-[14px] font-semibold">Pick a conversation</p>
        <p className="max-w-sm text-[12px] text-muted-foreground">
          Direct messages are private between you and the other person. Project chats are visible to active project
          members and open in a full-screen workspace.
        </p>
      </section>
    </div>
  );
}
