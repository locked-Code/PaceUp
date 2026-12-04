"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Paperclip, Send } from "lucide-react";
import { toast } from "sonner";
import type { ChatAttachment } from "@/lib/types";
import type { DirectMessageView } from "@/server/services/direct-messages";
import { AttachmentGrid, PendingAttachments, VoiceNoteButton, uploadChatFile } from "@/components/app/chat-attachments";
import { DictationButton } from "@/components/app/dictation-button";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { markDirectReadAction, postDirectMessageAction } from "@/server/actions/direct-messages";
import { cn, formatDateTime } from "@/lib/utils";

export function DirectChat({
  threadId,
  other,
  messages,
  currentUserId,
}: {
  threadId: string;
  other: { id: string; name: string; email: string; avatarUrl: string | null };
  messages: DirectMessageView[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [draft, setDraft] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [pending, setPending] = React.useState<{ resourceId: string; title: string }[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const dictationBaseRef = React.useRef("");
  const endRef = React.useRef<HTMLDivElement>(null);
  const uploadUrl = `/api/direct/${threadId}/files`;

  React.useEffect(() => {
    void markDirectReadAction(threadId).then(() => router.refresh());
    endRef.current?.scrollIntoView({ block: "end" });
  }, [threadId, messages.length, router]);

  React.useEffect(() => {
    const timer = window.setInterval(() => router.refresh(), 15000);
    return () => window.clearInterval(timer);
  }, [router]);

  async function send() {
    if (!draft.trim() && pending.length === 0) return;
    setBusy(true);
    const result = await postDirectMessageAction(threadId, {
      body: draft.trim(),
      attachmentIds: pending.map((item) => item.resourceId),
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setDraft("");
    setPending([]);
    router.refresh();
  }

  async function attach(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    for (const file of Array.from(files).slice(0, 6 - pending.length)) {
      const uploaded = await uploadChatFile(uploadUrl, file);
      if (uploaded) setPending((current) => [...current, uploaded].slice(0, 6));
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <header className="flex items-center gap-2.5 border-b border-border px-4 py-2.5">
        <UserAvatar name={other.name} src={other.avatarUrl} size={30} />
        <div>
          <p className="text-[13px] font-semibold">{other.name}</p>
          <p className="text-[11px] text-muted-foreground">{other.email} · private conversation</p>
        </div>
      </header>

      <div className="scroll-fade flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <p className="py-10 text-center text-[12px] text-muted-foreground">
            No messages yet. Say hello to {other.name}.
          </p>
        )}
        {messages.map((message) => {
          const mine = message.authorId === currentUserId;
          return (
            <div key={message.id} className={cn("group flex gap-2.5", mine && "flex-row-reverse")}>
              <UserAvatar
                name={message.authorName}
                src={message.authorAvatar}
                size={28}
                className="mt-0.5"
              />
              <div className={cn("max-w-[78%] space-y-1", mine && "items-end text-right")}>
                <p className="text-[10px] text-muted-foreground">
                  <span className="font-medium text-foreground">{message.authorName}</span> ·{" "}
                  {formatDateTime(message.createdAt)}
                </p>
                <div
                  className={cn(
                    "rounded-lg border px-3 py-2 text-left text-[13px] leading-6",
                    mine ? "border-primary/25 bg-primary/[0.07]" : "border-border bg-muted/30"
                  )}
                >
                  {message.body && <p className="whitespace-pre-line break-words">{message.body}</p>}
                  {message.attachments.length > 0 && (
                    <div className="mt-2">
                      <AttachmentGrid attachments={message.attachments as ChatAttachment[]} mine={mine} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <div className="border-t border-border p-3">
        {pending.length > 0 && (
          <div className="mb-2">
            <PendingAttachments
              items={pending}
              onRemove={(id) => setPending((current) => current.filter((item) => item.resourceId !== id))}
            />
          </div>
        )}
        <div className="flex items-end gap-2">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="image/*,video/*,audio/*,application/pdf,.doc,.docx"
            className="sr-only"
            onChange={(event) => void attach(event.target.files)}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading || pending.length >= 6}
            className="grid size-9 shrink-0 place-items-center rounded-[4px] border border-border text-muted-foreground hover:bg-muted disabled:opacity-50"
            aria-label="Attach files"
            title="Attach files"
          >
            <Paperclip className="size-4" />
          </button>
          <VoiceNoteButton
            uploadUrl={uploadUrl}
            onUploaded={(item) => setPending((current) => [...current, item].slice(0, 6))}
          />
          <DictationButton
            onStart={() => {
              dictationBaseRef.current = draft;
            }}
            onText={(text) => {
              const base = dictationBaseRef.current;
              setDraft(`${base}${base && text ? " " : ""}${text}`.slice(0, 5000));
            }}
          />
          <Textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            placeholder="Write a message… Shift+Enter for a new line"
            rows={2}
            className="min-h-[42px]"
            maxLength={5000}
          />
          <Button
            size="icon"
            onClick={send}
            loading={busy}
            disabled={!draft.trim() && pending.length === 0}
            aria-label="Send message"
          >
            <Send />
          </Button>
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground">
          {uploading ? "Uploading…" : "Images, videos, voice notes and documents up to 6 per message."}
        </p>
      </div>
    </div>
  );
}
