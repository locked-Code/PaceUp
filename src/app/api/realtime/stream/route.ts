import { getCurrentUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { subscribe, type LiveEvent } from "@/lib/realtime";
import type { ProjectMember } from "@/lib/types";

export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 25_000;

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const memberships = await getStore()
    .collection<ProjectMember>("project_members")
    .find({ where: { userId: user.id, status: "active" } });
  const channels = new Set<string>([`user:${user.id}`, ...memberships.map((m) => `project:${m.projectId}`)]);

  const encoder = new TextEncoder();
  let cleanup: (() => void) | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const push = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup?.();
        }
      };

      push(`retry: 5000\n\n`);
      const unsubscribe = subscribe((event: LiveEvent) => {
        if (!channels.has(event.channel)) return;
        push(`data: ${JSON.stringify(event)}\n\n`);
      });
      const heartbeat = setInterval(() => push(`: ping\n\n`), HEARTBEAT_MS);

      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };

      request.signal.addEventListener("abort", () => cleanup?.());
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
