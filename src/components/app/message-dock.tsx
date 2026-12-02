"use client";

import * as React from "react";
import { Loader2, MessageCircle, Send, X } from "lucide-react";
import { toast } from "sonner";
import type { MessageView } from "@/server/services/messaging";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { postMessageAction } from "@/server/actions/messaging";

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export function MessageDock({
  projectId,
  currentUserId,
  canPost,
}: {
  projectId: string;
  currentUserId: string;
  canPost: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<MessageView[]>([]);
  const [body, setBody] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const listRef = React.useRef<HTMLDivElement>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/messages`, { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { messages: MessageView[] };
      setMessages(data.messages.slice(-30));
    } catch {
      /* dock refresh is best-effort */
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  React.useEffect(() => {
    if (!open) return;
    void load();
    const timer = setInterval(() => void load(), 8000);
    return () => clearInterval(timer);
  }, [open, load]);

  React.useEffect(() => {
    if (!open) return;
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, open]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    const result = await postMessageAction(projectId, { body });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setBody("");
    await load();
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2 print:hidden">
      {open && (
        <div className="flex h-[min(70vh,480px)] w-[min(92vw,360px)] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold">
              <MessageCircle className="size-4 text-primary" /> Project chat
            </div>
            <div className="flex items-center gap-1">
              {loading && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
              <Button variant="ghost" size="icon" className="size-7" onClick={() => setOpen(false)} aria-label="Close chat dock">
                <X className="size-4" />
              </Button>
            </div>
          </div>
          <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto px-3 py-2">
            {messages.length === 0 && !loading && (
              <p className="pt-8 text-center text-[12px] text-muted-foreground">No messages yet. Say hello.</p>
            )}
            {messages.map((message) => {
              const mine = message.authorId === currentUserId;
              return (
                <div key={message.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-lg px-2.5 py-1.5 text-[12px] leading-5",
                      mine ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                    )}
                  >
                    {message.body}
                  </div>
                  <span className="mt-0.5 text-[10px] text-muted-foreground">
                    {mine ? "You" : message.authorName} · {timeAgo(message.createdAt)}
                  </span>
                </div>
              );
            })}
          </div>
          <form onSubmit={send} className="flex items-center gap-1.5 border-t border-border p-2">
            <Input
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder={canPost ? "Message the team…" : "Your role is read-only in chat"}
              disabled={!canPost || busy}
              maxLength={5000}
              className="h-8 text-[12px]"
            />
            <Button type="submit" size="icon" className="size-8 shrink-0" disabled={!canPost || busy || !body.trim()} aria-label="Send message">
              <Send className="size-3.5" />
            </Button>
          </form>
        </div>
      )}
      <Button
        onClick={() => setOpen((value) => !value)}
        size="sm"
        className="h-10 rounded-full px-3 shadow-lg"
        aria-expanded={open}
        aria-label="Open team chat dock"
      >
        <MessageCircle className="size-4" /> <span className="hidden sm:inline">Team chat</span>
      </Button>
    </div>
  );
}