import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { getMembership, getProject } from "@/server/access";
import { readLocalFile } from "@/server/services/storage";
import { r2DownloadUrl } from "@/server/services/r2";
import { logAppEvent } from "@/server/services/app-log";
import type { Resource } from "@/lib/types";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const inline = new URL(request.url).searchParams.get("inline") === "1";
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to download files." }, { status: 401 });
  }

  const resource = await getStore().collection<Resource>("resources").get(id);
  if (!resource) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  if (resource.projectId) {
    const project = await getProject(resource.projectId);
    const membership = await getMembership(resource.projectId, user.id);
    if (!project || !membership || membership.status !== "active") {
      return NextResponse.json({ error: "You do not have access to this file." }, { status: 403 });
    }
  } else if (resource.threadId) {
    const thread = await getStore().collection<{ participantIds: string[] }>("direct_threads").get(resource.threadId);
    if (!thread || !thread.participantIds.includes(user.id)) {
      return NextResponse.json({ error: "You do not have access to this file." }, { status: 403 });
    }
  } else if (resource.ownerId !== user.id) {
    return NextResponse.json({ error: "You do not have access to this file." }, { status: 403 });
  }

  await logAppEvent({
    userId: user.id,
    userEmail: user.email,
    category: "download",
    action: "file.download",
    status: "started",
    summary: `Downloaded “${resource.title ?? resource.fileName ?? "file"}”.`,
    path: resource.projectId ? `/app/projects/${resource.projectId}` : "/app/storage",
    meta: { resourceId: resource.id, projectId: resource.projectId ?? null, provider: resource.provider },
  });

  if (resource.provider === "local") {
    if (!resource.publicId) return NextResponse.json({ error: "File content is missing." }, { status: 410 });
    try {
      const buffer = await readLocalFile(resource.publicId);
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": resource.mimeType ?? "application/octet-stream",
          "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${(resource.fileName ?? "file").replace(/[^\w.\- ]/g, "_")}"`,
          "Cache-Control": "private, max-age=0, no-store",
        },
      });
    } catch {
      return NextResponse.json({ error: "File content is missing or was removed." }, { status: 410 });
    }
  }

  if (resource.provider === "r2" && resource.publicId) {
    try {
      const url = await r2DownloadUrl(resource.publicId);
      return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
    } catch {
      return NextResponse.json({ error: "File content is missing or was removed." }, { status: 410 });
    }
  }

  // Records created before Firebase Storage was retired.
  if ((resource.provider as string) === "firebase" && resource.publicId) {
    return NextResponse.json(
      { error: "This file was stored on the retired Firebase Storage backend and is no longer available." },
      { status: 410 }
    );
  }

  return NextResponse.redirect(resource.url);
}
