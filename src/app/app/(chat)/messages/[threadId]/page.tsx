import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { listDirectMessages, listDirectThreads } from "@/server/services/direct-messages";
import { DirectChat } from "@/components/app/direct-chat";
import { UserAvatar } from "@/components/ui/avatar";
import { timeAgo, cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Conversation" };

export default async function DirectThreadPage({ params }: { params: Promise<{ threadId: string }> }) {
  const { threadId } = await params;
  const user = await requireUser();

  let data: Awaited<ReturnType<typeof listDirectMessages>>;
  try {
    data = await listDirectMessages(threadId, user);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) notFound();
    throw error;
  }
  const threads = await listDirectThreads(user);

  return (
    <div className="grid h-full min-h-0 lg:grid-cols-[300px_1fr]">
      <aside className="hidden min-h-0 flex-col border-r border-border bg-card lg:flex">
        <div className="border-b border-border px-3 py-2.5">
          <Link href="/app/messages" className="text-[11px] font-medium text-muted-foreground hover:text-foreground">
            ← All conversations
          </Link>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {threads.map((thread) => (
            <Link
              key={thread.id}
              href={`/app/messages/${thread.id}`}
              className={cn(
                "flex items-center gap-2.5 rounded-[4px] px-2 py-2 hover:bg-muted/60",
                thread.id === threadId && "bg-muted"
              )}
            >
              <UserAvatar name={thread.other.name} src={thread.other.avatarUrl} size={28} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[12px] font-medium">{thread.other.name}</p>
                  <span className="shrink-0 text-[9px] text-muted-foreground">{timeAgo(thread.lastMessageAt)}</span>
                </div>
                <p className="truncate text-[10px] text-muted-foreground">{thread.lastPreview}</p>
              </div>
              {thread.unread > 0 && (
                <span className="rounded-full bg-primary px-1.5 text-[9px] font-semibold leading-4 text-primary-foreground">
                  {thread.unread}
                </span>
              )}
            </Link>
          ))}
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-col">
        <div className="border-b border-border px-3 py-1.5 lg:hidden">
          <Link href="/app/messages" className="text-[11px] font-medium text-muted-foreground hover:text-foreground">
            ← All conversations
          </Link>
        </div>
        <DirectChat
          threadId={threadId}
          other={data.other}
          messages={data.messages}
          currentUserId={user.id}
        />
      </div>
    </div>
  );
}
