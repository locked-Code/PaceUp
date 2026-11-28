import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getStore } from "@/lib/db";
import { ensureDefaults } from "@/lib/bootstrap";
import { SESSION_COOKIE } from "@/lib/constants";
import type { User } from "@/lib/types";
import { sessionCookieOptions, signSession, verifySession, type SessionPayload } from "./jwt";

export async function setSessionCookie(user: User): Promise<void> {
  const token = await signSession({
    sub: user.id,
    email: user.email,
    role: user.role,
    ver: user.tokenVersion,
  });
  const store = await cookies();
  store.set({ ...sessionCookieOptions(), value: token });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set({ ...sessionCookieOptions(), value: "", maxAge: 0 });
}

export async function readSessionPayload(): Promise<SessionPayload | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

export const getCurrentUser = cache(async (): Promise<User | null> => {
  await ensureDefaults();
  const payload = await readSessionPayload();
  if (!payload) return null;
  const user = await getStore().collection<User>("users").get(payload.sub);
  if (!user || user.deletedAt || user.status !== "active") return null;
  if (user.tokenVersion !== payload.ver) return null;
  return user;
});

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/app");
  return user;
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return h.get("x-real-ip") ?? "unknown";
}

export async function userAgent(): Promise<string> {
  const h = await headers();
  return h.get("user-agent") ?? "";
}
