import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getCanvas } from "@/server/services/canvas";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  try {
    const canvas = await getCanvas(id, user);
    return NextResponse.json(canvas, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500;
    return NextResponse.json({ error: (error as Error).message }, { status });
  }
}