"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface LiveFrame {
  type?: string;
  data?: {
    id?: string;
    title?: string;
    body?: string;
    authorId?: string;
    authorName?: string;
    projectId?: string;
  };
}

/**
 * Subscribes to the server-sent event stream scoped to the signed-in member's
 * channels, refreshes server-rendered data, and shows global pop-ups for new
 * notifications and team messages. Events never carry privileged data.
 */
export function LiveRefresh({ currentUserId }: { currentUserId: string }) {
  const router = useRouter();

  React.useEffect(() => {
    let source: EventSource | null = null;
    let stopped = false;
    let reconnect: ReturnType<typeof setTimeout> | undefined;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;

    function scheduleRefresh() {
      if (refreshTimer) return;
      refreshTimer = setTimeout(() => {
        refreshTimer = undefined;
        router.refresh();
      }, 1200);
    }

    function connect() {
      source = new EventSource("/api/realtime/stream");
      source.onmessage = (message) => {
        try {
          const frame = JSON.parse(message.data) as LiveFrame;
          if (!frame.type) return;
          scheduleRefresh();
          if (frame.type === "notification" && frame.data?.title) {
            toast(frame.data.title, {
              id: frame.data.id ? `notification-${frame.data.id}` : undefined,
              description: "New activity in your workspace",
              action: { label: "View", onClick: () => router.push("/app/notifications") },
            });
          } else if (frame.type === "message" && frame.data?.authorId && frame.data.authorId !== currentUserId) {
            toast(`${frame.data.authorName ?? "A teammate"} sent a message`, {
              id: frame.data.id ? `message-${frame.data.id}` : undefined,
              description: frame.data.body?.slice(0, 120),
              action: {
                label: "Open chat",
                onClick: () => router.push(`/app/projects/${frame.data?.projectId}?tab=chat`),
              },
            });
          }
        } catch {
          /* ignore malformed frames */
        }
      };
      source.onerror = () => {
        source?.close();
        source = null;
        if (!stopped) reconnect = setTimeout(connect, 5000);
      };
    }

    connect();
    return () => {
      stopped = true;
      source?.close();
      if (reconnect) clearTimeout(reconnect);
      if (refreshTimer) clearTimeout(refreshTimer);
    };
  }, [router, currentUserId]);

  return null;
}