"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Copy, CornerUpLeft, Pencil, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { MessageView } from "@/server/services/messaging";
import { formatDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea, Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PresenceAvatar } from "@/components/app/presence-avatar";
import {
  deleteMessageAction,
  editMessageAction,
  markMessagesReadAction,
  postMessageAction,
  reactMessageAction,
} from "@/server/actions/messaging";
import { cn } from "@/lib/utils";

const REACTIONS = ["👍", "🎉", "❤️", "👀", "🔥", "🙌"];

export function ChatView({
  projectId,
  messages,
  currentUserId,
  canPost,
}: {
  projectId: string;
  messages: MessageView[];
  currentUserId: string;
  canPost: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [replyTo, setReplyTo] = React.useState<MessageView | null>(null);
  const [editing, setEditing] = React.useState<MessageView | null>(null);
  const [editDraft, setEditDraft] = React.useState("");
  const [sort, setSort] = React.useState<"oldest" | "newest">("oldest");
  const [filter, setFilter] = React.useState("");
  const endRef = React.useRef<HTMLDivElement>(null);

  const visible = React.useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const filtered = needle
      ? messages.filter(
          (message) =>
            message.body.toLowerCase().includes(needle) || message.authorName.toLowerCase().includes(needle)
        )
      : messages;
    return sort === "oldest" ? filtered : [...filtered].reverse();
  }, [messages, filter, sort]);

  React.useEffect(() => {
    void markMessagesReadAction(projectId);
    endRef.current?.scrollIntoView({ block: "end" });
  }, [projectId]);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  React.useEffect(() => {
    const timer = window.setInterval(() => router.refresh(), 15000);
    return () => window.clearInterval(timer);
  }, [router]);

  async function send() {
    if (!draft.trim()) return;
    setBusy(true);
    const result = await postMessageAction(projectId, { body: draft.trim(), replyToId: replyTo?.id });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setDraft("");
    setReplyTo(null);
    router.refresh();
  }

  async function react(messageId: string, emoji: string) {
    const result = await reactMessageAction(projectId, messageId, emoji);
    if (!result.ok) toast.error(result.error);
    else router.refresh();
  }

  async function saveEdit() {
    if (!editing) return;
    setBusy(true);
    const result = await editMessageAction(projectId, editing.id, editDraft.trim());
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setEditing(null);
    router.refresh();
  }

  async function remove(message: MessageView) {
    const result = await deleteMessageAction(projectId, message.id);
    if (!result.ok) toast.error(result.error);
    else router.refresh();
  }

  return (
    <div className="flex h-[calc(100dvh-270px)] min-h-[420px] flex-col rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <div>
          <p className="text-[13px] font-semibold">Project chat</p>
          <p className="text-[11px] text-muted-foreground">
            {messages.length} message{messages.length === 1 ? "" : "s"} · updates every 15 seconds · edits and deletions
            are tracked
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filter messages…"
            aria-label="Filter messages"
            className="hidden h-8 w-40 text-[12px] sm:block"
          />
          <div className="inline-flex rounded-[4px] border border-border bg-muted p-0.5">
            <button
              type="button"
              onClick={() => setSort("oldest")}
              aria-pressed={sort === "oldest"}
              aria-label="Oldest first"
              className={cn(
                "grid size-6 place-items-center rounded-[3px]",
                sort === "oldest" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              )}
            >
              <ArrowUpNarrowWide className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSort("newest")}
              aria-pressed={sort === "newest"}
              aria-label="Newest first"
              className={cn(
                "grid size-6 place-items-center rounded-[3px]",
                sort === "newest" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              )}
            >
              <ArrowDownWideNarrow className="size-3.5" />
            </button>
          </div>
          <Badge variant="muted">Team only</Badge>
        </div>
      </div>

      <div className="scroll-fade flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <p className="py-10 text-center text-[12px] text-muted-foreground">
            No messages yet. Say hello and share where work stands.
          </p>
        )}
        {visible.length === 0 && messages.length > 0 && (
          <p className="py-10 text-center text-[12px] text-muted-foreground">No message matches “{filter.trim()}”.</p>
        )}
        {visible.map((message, index) => {
          const mine = message.authorId === currentUserId;
          const seen = message.readBy.filter((id) => id !== message.authorId).length;
          const day = new Date(message.createdAt).toDateString();
          const previousDay = index > 0 ? new Date(visible[index - 1].createdAt).toDateString() : null;
          const showDay = day !== previousDay;
          return (
            <React.Fragment key={message.id}>
              {showDay && (
                <p className="sticky top-0 z-10 mx-auto w-fit rounded-full border border-border bg-card px-2.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                  {new Date(message.createdAt).toLocaleDateString("en-US", {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              )}
              <div id={`message-${message.id}`} className={cn("group flex gap-2.5", mine && "flex-row-reverse")}>
              <PresenceAvatar userId={message.authorId} name={message.authorName} src={message.authorAvatar} size={28} className="mt-0.5" />
              <div className={cn("max-w-[78%] space-y-1", mine && "items-end text-right")}>
                <p className="text-[10px] text-muted-foreground">
                  <span className="font-medium text-foreground">{message.authorName}</span> ·{" "}
                  {formatDateTime(message.createdAt)}
                  {message.editedAt ? " · edited" : ""}
                </p>
                {message.replyTo && (
                  <p className="rounded-[3px] border-l-2 border-primary/40 bg-muted/40 px-2 py-1 text-left text-[10px] text-muted-foreground">
                    Replying to {message.replyTo.authorName}: {message.replyTo.body}
                  </p>
                )}
                <div
                  className={cn(
                    "rounded-lg border px-3 py-2 text-left text-[13px] leading-6",
                    mine ? "border-primary/25 bg-primary/[0.07]" : "border-border bg-muted/30"
                  )}
                >
                  {editing?.id === message.id ? (
                    <div className="space-y-2">
                      <Textarea value={editDraft} onChange={(e) => setEditDraft(e.target.value)} rows={2} />
                      <div className="flex gap-2">
                        <Button size="sm" onClick={saveEdit} loading={busy}>
                          Save
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setEditing(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-line break-words">{message.body}</p>
                  )}
                </div>
                <div className={cn("flex flex-wrap items-center gap-1", mine && "justify-end")}>
                  {message.reactions.map((reaction) => {
                    const active = reaction.userIds.includes(currentUserId);
                    return (
                      <button
                        key={reaction.emoji}
                        type="button"
                        onClick={() => react(message.id, reaction.emoji)}
                        className={cn(
                          "rounded-full border px-1.5 py-0.5 text-[11px] leading-4",
                          active ? "border-primary/40 bg-primary/10" : "border-border bg-card hover:bg-muted"
                        )}
                        aria-label={`React with ${reaction.emoji}`}
                      >
                        {reaction.emoji} {reaction.userIds.length}
                      </button>
                    );
                  })}
                  {canPost && (
                    <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                      {REACTIONS.slice(0, 3).map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => react(message.id, emoji)}
                          className="rounded-[3px] px-1 text-[11px] hover:bg-muted"
                          aria-label={`Add ${emoji}`}
                        >
                          {emoji}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setReplyTo(message)}
                        className="rounded-[3px] p-1 text-muted-foreground hover:bg-muted"
                        aria-label="Reply"
                      >
                        <CornerUpLeft className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              `${message.authorName}: ${message.body}\n${window.location.origin}${window.location.pathname}#message-${message.id}`
                            );
                            toast.success("Message copied with its link.");
                          } catch {
                            toast.error("Clipboard is unavailable in this browser.");
                          }
                        }}
                        className="rounded-[3px] p-1 text-muted-foreground hover:bg-muted"
                        aria-label="Copy message and link"
                        title="Copy message and link"
                      >
                        <Copy className="size-3" />
                      </button>
                      {mine && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(message);
                              setEditDraft(message.body);
                            }}
                            className="rounded-[3px] p-1 text-muted-foreground hover:bg-muted"
                            aria-label="Edit message"
                          >
                            <Pencil className="size-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => remove(message)}
                            className="rounded-[3px] p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                            aria-label="Delete message"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  <span className="ml-1 text-[9px] text-muted-foreground">{seen > 0 ? `Seen by ${seen}` : ""}</span>
                </div>
              </div>
              </div>
            </React.Fragment>
          );
        })}
        <div ref={endRef} />
      </div>

      {canPost ? (
        <div className="border-t border-border p-3">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-[3px] border border-border bg-muted/40 px-2 py-1 text-[11px]">
              <span className="truncate">
                Replying to <span className="font-medium">{replyTo.authorName}</span>: {replyTo.body.slice(0, 80)}
              </span>
              <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
                <X className="size-3.5" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              placeholder="Write a message…  @name to mention, Shift+Enter for a new line"
              rows={2}
              className="min-h-[42px]"
              maxLength={5000}
            />
            <Button size="icon" onClick={send} loading={busy} disabled={!draft.trim()} aria-label="Send message">
              <Send />
            </Button>
          </div>
          <p className="mt-1 text-[10px] text-muted-foreground">
            Mentions and replies trigger notifications. Messages are visible to active project members only.
          </p>
        </div>
      ) : (
        <p className="border-t border-border p-3 text-[11px] text-muted-foreground">
          Your project role can read chat but not post messages.
        </p>
      )}
    </div>
  );
}
