import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { saveThreadFile } from "@/server/services/storage";
import type { DirectThread } from "@/lib/types";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "Sign in to send files." }, { status: 401 });

  const thread = await getStore().collection<DirectThread>("direct_threads").get(id);
  if (!thread || !thread.participantIds.includes(user.id)) {
    return NextResponse.json({ ok: false, error: "Conversation not found." }, { status: 404 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "Choose a file to upload." }, { status: 422 });
  }
  const title = String(form.get("title") ?? file.name).slice(0, 160).trim() || file.name.slice(0, 160);
  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    const resource = await saveThreadFile(buffer, id, user, {
      title,
      mimeType: file.type || "application/octet-stream",
      fileName: file.name.slice(0, 300),
    });
    return NextResponse.json({ ok: true, resourceId: resource.id, url: resource.url, title: resource.title });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
