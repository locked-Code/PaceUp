import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import type { User } from "@/lib/types";

const schema = z.object({
  theme: z.enum(["light", "dark", "midnight", "black", "graphite", "system"]),
  accent: z.string().trim().min(1).max(30),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: true });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 422 });
  await getStore()
    .collection<User>("users")
    .update(user.id, {
      prefs: { ...user.prefs, theme: parsed.data.theme, accent: parsed.data.accent },
      updatedAt: new Date().toISOString(),
    });
  return NextResponse.json({ ok: true });
}