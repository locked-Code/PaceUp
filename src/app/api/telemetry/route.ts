import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { GEO_COOKIE, parseGeoContext } from "@/lib/geo/context";
import { clientIpFrom } from "@/lib/geo/ip";
import { parseUserAgent } from "@/lib/geo/ua";
import { checkRateLimit } from "@/lib/rate-limit";
import { recordTelemetry, sanitizeTelemetryClient } from "@/server/services/telemetry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 8 * 1024;

function noContent() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

/**
 * Anonymous, once-per-session beacon. The browser sends what it can see; the
 * server adds IP, parsed UA and the geo cookie, drops bots, and stores the
 * result in the `telemetry` collection (90-day retention, pruned opportunistically).
 */
export async function POST(request: NextRequest) {
  const ip = clientIpFrom(request.headers);
  const limit = checkRateLimit(`telemetry:${ip ?? "local"}`, 30, 60_000);
  if (!limit.ok) return new Response(null, { status: 429 });

  const agent = parseUserAgent(request.headers.get("user-agent"));
  if (agent.isBot) return noContent();

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_BODY_BYTES) return new Response(null, { status: 413 });

  let body: Record<string, unknown> = {};
  try {
    const text = await request.text();
    if (text.length <= MAX_BODY_BYTES) {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === "object") body = parsed as Record<string, unknown>;
    }
  } catch {
    /* Malformed body: store whatever the server can see. */
  }

  const user = await getCurrentUser().catch(() => null);
  const path = typeof body.path === "string" ? body.path.slice(0, 300) : null;
  const referrer = typeof body.referrer === "string" ? body.referrer.slice(0, 300) : null;

  try {
    await recordTelemetry({
      userId: user?.id ?? null,
      ip,
      path,
      referrer,
      userAgent: request.headers.get("user-agent"),
      browser: agent.browser,
      os: agent.os,
      device: agent.device,
      geo: parseGeoContext(request.cookies.get(GEO_COOKIE)?.value),
      client: sanitizeTelemetryClient(body.client),
    });
  } catch (error) {
    // Telemetry is best-effort; never surface storage failures to the visitor.
    console.error("[telemetry] failed to record event", error instanceof Error ? error.message : error);
  }

  return noContent();
}

export function GET() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}
