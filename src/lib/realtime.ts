import { EventEmitter } from "node:events";
import { nowIso } from "@/lib/utils";

export interface LiveEvent {
  channel: string;
  type: string;
  data?: unknown;
  ts: string;
}

const globalKey = "__paceupEventBus";

function bus(): EventEmitter {
  const g = globalThis as unknown as Record<string, EventEmitter | undefined>;
  if (!g[globalKey]) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(2000);
    g[globalKey] = emitter;
  }
  return g[globalKey]!;
}

export function channelsForUser(userId: string): string[] {
  return [`user:${userId}`];
}

export function projectChannel(projectId: string): string {
  return `project:${projectId}`;
}

export function userChannel(userId: string): string {
  return `user:${userId}`;
}

export function emitEvent(channel: string, type: string, data?: unknown): void {
  const event: LiveEvent = { channel, type, data, ts: nowIso() };
  bus().emit("event", event);
}

export function emitToProject(projectId: string, type: string, data?: unknown): void {
  emitEvent(projectChannel(projectId), type, data);
}

export function emitToUser(userId: string, type: string, data?: unknown): void {
  emitEvent(userChannel(userId), type, data);
}

export function subscribe(listener: (event: LiveEvent) => void): () => void {
  bus().on("event", listener);
  return () => bus().off("event", listener);
}
