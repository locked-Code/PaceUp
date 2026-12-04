import { getStore } from "@/lib/db";
import type { Collection } from "@/lib/db/types";
import type { GeoContext } from "@/lib/geo/context";

export const TELEMETRY_RETENTION_DAYS = 90;

interface TelemetryConnection {
  effectiveType: string | null;
  downlinkMbps: number | null;
  rttMs: number | null;
  saveData: boolean;
}

export interface TelemetryClient {
  timeZone: string | null;
  utcOffsetMinutes: number | null;
  locale: string | null;
  languages: string[];
  viewportWidth: number;
  viewportHeight: number;
  screenWidth: number;
  screenHeight: number;
  devicePixelRatio: number;
  colorScheme: "light" | "dark" | null;
  connection: TelemetryConnection | null;
  platform: string | null;
}

export interface TelemetryEvent {
  id: string;
  createdAt: string;
  /** Signed-in member, when the beacon comes from an authenticated session. */
  userId: string | null;
  ip: string | null;
  path: string | null;
  referrer: string | null;
  userAgent: string | null;
  browser: string | null;
  os: string | null;
  device: string;
  /** IP-derived context from the user_geo_context cookie; never GPS. */
  geo: GeoContext | null;
  client: TelemetryClient | null;
}

export type TelemetryInput = Omit<TelemetryEvent, "id" | "createdAt">;

function str(value: unknown, max = 200): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/[\u0000-\u001f]/g, "").trim().slice(0, max);
  return trimmed || null;
}

function num(value: unknown, max = 100_000): number | null {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= max ? value : null;
}

/** Strict whitelist of the client facts we are willing to store. */
export function sanitizeTelemetryClient(raw: unknown): TelemetryClient | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  const connection = body.connection as Record<string, unknown> | null | undefined;
  return {
    timeZone: str(body.timeZone, 60),
    utcOffsetMinutes: num(body.utcOffsetMinutes, 900),
    locale: str(body.locale, 20),
    languages: Array.isArray(body.languages)
      ? body.languages.filter((item): item is string => typeof item === "string").slice(0, 8).map((item) => item.slice(0, 20))
      : [],
    viewportWidth: num(body.viewportWidth) ?? 0,
    viewportHeight: num(body.viewportHeight) ?? 0,
    screenWidth: num(body.screenWidth) ?? 0,
    screenHeight: num(body.screenHeight) ?? 0,
    devicePixelRatio: num(body.devicePixelRatio, 10) ?? 1,
    colorScheme: body.colorScheme === "dark" || body.colorScheme === "light" ? body.colorScheme : null,
    connection: connection
      ? {
          effectiveType: str(connection.effectiveType, 12),
          downlinkMbps: num(connection.downlinkMbps, 10_000),
          rttMs: num(connection.rttMs, 60_000),
          saveData: connection.saveData === true,
        }
      : null,
    platform: str(body.platform, 40),
  };
}

function telemetry(): Collection<TelemetryEvent> {
  return getStore().collection<TelemetryEvent>("telemetry");
}

const pruneState = { lastAt: 0 };

/** Best-effort retention: at most once every six hours, delete up to 200 expired rows. */
async function pruneTelemetry(): Promise<void> {
  const now = Date.now();
  if (now - pruneState.lastAt < 6 * 60 * 60 * 1000) return;
  pruneState.lastAt = now;
  try {
    const cutoff = new Date(now - TELEMETRY_RETENTION_DAYS * 86_400_000).toISOString();
    const expired = await telemetry().find({
      where: { createdAt: { op: "<", value: cutoff } },
      orderBy: { field: "createdAt", direction: "asc" },
      limit: 200,
    });
    await Promise.all(expired.map((row) => telemetry().remove(row.id)));
  } catch {
    /* Pruning must never fail a request. */
  }
}

export async function recordTelemetry(input: TelemetryInput): Promise<void> {
  const event: TelemetryEvent = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  await telemetry().insert(event);
  void pruneTelemetry();
}

export async function telemetryCount(): Promise<number> {
  return telemetry().count();
}
