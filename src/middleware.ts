import { NextResponse, type NextRequest } from "next/server";
import { GEO_COOKIE, GEO_COOKIE_MAX_AGE_SECONDS, serializeGeoContext } from "@/lib/geo/context";
import { clientIpFrom, resolveGeoContext } from "@/lib/geo/ip";
import { parseUserAgent } from "@/lib/geo/ua";

const HAS_FILE_EXTENSION = /\.[a-zA-Z0-9]{1,8}$/;

export async function middleware(request: NextRequest) {
  const response = NextResponse.next();

  if (request.method !== "GET" && request.method !== "HEAD") return response;
  if (request.cookies.has(GEO_COOKIE)) return response;

  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/") || pathname.startsWith("/_next/") || HAS_FILE_EXTENSION.test(pathname)) {
    return response;
  }

  if (parseUserAgent(request.headers.get("user-agent")).isBot) return response;

  const context = await resolveGeoContext(request.headers, clientIpFrom(request.headers));
  response.cookies.set({
    name: GEO_COOKIE,
    value: serializeGeoContext(context),
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GEO_COOKIE_MAX_AGE_SECONDS,
  });
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
