"use client";

import * as React from "react";
import { FileText, Mic, Square } from "lucide-react";
import { toast } from "sonner";
import type { ChatAttachment } from "@/lib/types";
import { formatBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isDeviceAllowed } from "@/lib/device-access";

export function AttachmentGrid({ attachments, mine }: { attachments: ChatAttachment[]; mine?: boolean }) {
  if (!attachments.length) return null;
  return (
    <div className={cn("mt-1.5 grid gap-1.5", attachments.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
      {attachments.map((attachment) =>
        attachment.kind === "image" ? (
          <a
            key={attachment.resourceId}
            href={attachment.url}
            target="_blank"
            rel="noreferrer"
            className="block overflow-hidden rounded-[4px] border border-border bg-background"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={attachment.url}
              alt={attachment.title}
              className="max-h-64 w-full object-cover"
              loading="lazy"
            />
          </a>
        ) : attachment.kind === "video" ? (
          <video key={attachment.resourceId} controls preload="metadata" className="w-full rounded-[4px] border border-border">
            <source src={attachment.url} type={attachment.mimeType ?? undefined} />
          </video>
        ) : attachment.kind === "audio" ? (
          <div key={attachment.resourceId} className={cn("rounded-[4px] border border-border bg-background p-2", mine && "ml-auto")}>
            <audio controls preload="metadata" className="h-8 w-full min-w-48">
              <source src={attachment.url} type={attachment.mimeType ?? undefined} />
            </audio>
            <p className="mt-1 truncate text-[10px] text-muted-foreground">{attachment.title}</p>
          </div>
        ) : (
          <a
            key={attachment.resourceId}
            href={attachment.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 rounded-[4px] border border-border bg-background px-2.5 py-2 text-left hover:bg-muted/50"
          >
            <FileText className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-medium">{attachment.title}</span>
              <span className="block text-[10px] text-muted-foreground">{formatBytes(attachment.sizeBytes)}</span>
            </span>
          </a>
        )
      )}
    </div>
  );
}

export function PendingAttachments({
  items,
  onRemove,
}: {
  items: { resourceId: string; title: string }[];
  onRemove: (id: string) => void;
}) {
  if (!items.length) return null;
  return (
    <div className="mb-2 flex flex-wrap gap-1.5">
      {items.map((item) => (
        <button
          key={item.resourceId}
          type="button"
          onClick={() => onRemove(item.resourceId)}
          className="rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[10px] hover:border-destructive/40"
          title="Remove attachment"
        >
          {item.title} ×
        </button>
      ))}
    </div>
  );
}

export async function uploadChatFile(
  uploadUrl: string,
  file: File
): Promise<{ resourceId: string; title: string } | null> {
  const form = new FormData();
  form.append("file", file);
  form.append("title", file.name);
  try {
    const response = await fetch(uploadUrl, { method: "POST", body: form });
    const payload = (await response.json()) as { ok: boolean; resourceId?: string; title?: string; error?: string };
    if (!payload.ok || !payload.resourceId) {
      toast.error(payload.error ?? "Upload failed.");
      return null;
    }
    return { resourceId: payload.resourceId, title: payload.title ?? file.name };
  } catch {
    toast.error("Upload failed. Check your connection.");
    return null;
  }
}

export function VoiceNoteButton({
  uploadUrl,
  onUploaded,
  disabled,
}: {
  uploadUrl: string;
  onUploaded: (item: { resourceId: string; title: string }) => void;
  disabled?: boolean;
}) {
  const [recording, setRecording] = React.useState(false);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const chunksRef = React.useRef<BlobPart[]>([]);

  async function start() {
    if (!isDeviceAllowed("microphone")) {
      toast.error("Microphone is turned off in PaceUp.", {
        description: "Open the device menu in the top bar to allow it.",
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const file = new File([blob], `voice-note-${Date.now()}.webm`, { type: blob.type });
        const uploaded = await uploadChatFile(uploadUrl, file);
        if (uploaded) onUploaded(uploaded);
        setRecording(false);
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
    } catch {
      toast.error("Microphone access was denied. Allow it in your browser to send a voice note.");
    }
  }

  function stop() {
    recorderRef.current?.stop();
    recorderRef.current = null;
  }

  return (
    <Button
      type="button"
      variant={recording ? "destructive" : "outline"}
      size="icon"
      onClick={recording ? stop : start}
      disabled={disabled}
      aria-label={recording ? "Stop and send voice note" : "Record a voice note"}
      title={recording ? "Stop and send" : "Record a voice note"}
    >
      {recording ? <Square className="size-4" /> : <Mic />}
    </Button>
  );
}
