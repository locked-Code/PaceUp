import { NextResponse } from "next/server";
import { getFxSnapshot } from "@/server/services/fx";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const force = new URL(request.url).searchParams.get("refresh") === "1";
  const snapshot = await getFxSnapshot({ force });
  return NextResponse.json(snapshot, {
    headers: { "Cache-Control": "no-store" },
  });
}
