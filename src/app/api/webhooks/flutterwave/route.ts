import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { handleFlutterwaveWebhook } from "@/server/services/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const raw = await request.text();
  try {
    const result = await handleFlutterwaveWebhook(raw, request.headers.get("verif-hash"));
    return NextResponse.json({ status: result.status, message: result.message });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ status: "failed", message: error.message }, { status: error.status });
    }
    return NextResponse.json({ status: "failed", message: "Webhook processing failed." }, { status: 500 });
  }
}
