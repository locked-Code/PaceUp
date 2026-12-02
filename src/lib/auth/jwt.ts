import { SignJWT, jwtVerify } from "jose";
import { PASSCODE_TICKET_COOKIE, PASSCODE_TICKET_MINUTES, SESSION_COOKIE, SESSION_DAYS } from "@/lib/constants";

export interface SessionPayload {
  sub: string;
  email: string;
  role: "user" | "admin";
  ver: number;
}

function secret(): Uint8Array {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) {
    throw new Error("AUTH_SECRET must be set to a random string of at least 32 characters.");
  }
  return new TextEncoder().encode(value);
}

export const SESSION_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setIssuer("paceup")
    .setAudience("paceup-app")
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
}

export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), {
      issuer: "paceup",
      audience: "paceup-app",
    });
    if (!payload.sub || typeof payload.email !== "string") return null;
    return {
      sub: payload.sub,
      email: payload.email,
      role: payload.role === "admin" ? "admin" : "user",
      ver: typeof payload.ver === "number" ? payload.ver : 0,
    };
  } catch {
    return null;
  }
}

export interface PasscodeTicketPayload {
  sub: string;
  scope: string;
  projectId?: string;
}

export async function signPasscodeTicket(payload: PasscodeTicketPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setIssuer("paceup")
    .setAudience("paceup-passcode")
    .setExpirationTime(`${PASSCODE_TICKET_MINUTES}m`)
    .sign(secret());
}

export async function verifyPasscodeTicket(token: string | undefined | null): Promise<PasscodeTicketPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), {
      issuer: "paceup",
      audience: "paceup-passcode",
    });
    if (!payload.sub || typeof payload.scope !== "string") return null;
    return {
      sub: payload.sub,
      scope: payload.scope,
      projectId: typeof payload.projectId === "string" ? payload.projectId : undefined,
    };
  } catch {
    return null;
  }
}

export function passcodeTicketCookieOptions() {
  return {
    name: PASSCODE_TICKET_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PASSCODE_TICKET_MINUTES * 60,
  };
}

export function sessionCookieOptions() {
  return {
    name: SESSION_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  };
}
