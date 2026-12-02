import { NextResponse } from "next/server";
import { mediaProvider } from "@/server/services/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      backend: process.env.PACEUP_BACKEND === "firestore" ? "firestore" : "local",
      media: mediaProvider(),
      time: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
