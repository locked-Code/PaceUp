import { revalidatePath } from "next/cache";
import { z } from "zod";
import path from "node:path";
import { AppError, ok, type ActionResult } from "@/lib/errors";
import { getStore } from "@/lib/db";
import { requireProjectAccess } from "@/server/access";
import { emitToProject } from "@/lib/realtime";
import { nowIso } from "@/lib/utils";
import type { Resource, User } from "@/lib/types";
import { logActivity } from "@/server/services/projects";
import { logAppEvent } from "@/server/services/app-log";
import {
  assertUploadAllowed,
  createResourceRecord,
  getStorageSummary,
  mediaProvider,
  saveLocalFile,
  type StorageSummary,
} from "@/server/services/storage";
import { saveR2File } from "@/server/services/r2";

const visibilitySchema = z.enum(["private", "members", "project", "public"]);

/** Files can belong to the whole project, one phase or one batch. */
async function resolveScope(
  projectId: string,
  formData: FormData
): Promise<{ phaseId: string | null; batchId: string | null }> {
  const db = getStore();
  const rawPhase = String(formData.get("phaseId") ?? "").trim();
  const rawBatch = String(formData.get("batchId") ?? "").trim();
  let phaseId: string | null = null;
  let batchId: string | null = null;
  if (rawBatch) {
    const batch = await db.collection<{ projectId: string; phaseId?: string | null }>("batches").get(rawBatch);
    if (!batch || batch.projectId !== projectId) throw new AppError("That batch does not belong to this project.", { status: 422 });
    batchId = rawBatch;
    phaseId = batch.phaseId ?? rawPhase ?? null;
  }
  if (rawPhase) {
    const phase = await db.collection<{ projectId: string }>("phases").get(rawPhase);
    if (!phase || phase.projectId !== projectId) throw new AppError("That phase does not belong to this project.", { status: 422 });
    phaseId = rawPhase;
  }
  return { phaseId, batchId };
}

async function projectOwner(projectId: string): Promise<User> {
  const project = await getStore().collection("projects").get(projectId);
  if (!project) throw new Error("Project not found.");
  const owner = await getStore().collection<User>("users").get((project as { ownerId: string }).ownerId);
  if (!owner) throw new Error("Project owner account not found.");
  return owner;
}

function touch(projectId: string) {
  revalidatePath(`/app/projects/${projectId}`);
  revalidatePath("/app/storage");
}

/** Shared by the server action and the streaming upload route. */
export async function uploadProjectFile(
  user: User,
  formData: FormData
): Promise<ActionResult<{ resourceId: string; summary: StorageSummary }>> {
  const projectId = String(formData.get("projectId") ?? "");
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Choose a file to upload." };
  const { project } = await requireProjectAccess(projectId, user, "resource.upload");
  const title = String(formData.get("title") ?? file.name).slice(0, 160).trim() || file.name.slice(0, 160);
  const description = String(formData.get("description") ?? "").slice(0, 1000) || undefined;
  const visibility = visibilitySchema.catch("project").parse(String(formData.get("visibility") ?? "project"));
  const scope = await resolveScope(projectId, formData);

  const owner = await projectOwner(projectId);
  const buffer = Buffer.from(await file.arrayBuffer());
  const mimeType = file.type || "application/octet-stream";
  const fileName = file.name.slice(0, 300);

  const provider = mediaProvider();
  if (provider !== "local") {
    await assertUploadAllowed(owner, buffer.byteLength, mimeType, fileName);
    const ext = path.extname(fileName).slice(0, 12).replace(/[^.a-zA-Z0-9]/g, "");
    const objectPath = `paceup/${owner.id}/${projectId}/${crypto.randomUUID()}${ext}`;
    await saveR2File(buffer, objectPath, mimeType);
    const resource = await createResourceRecord({
      owner,
      project,
      uploader: user,
      title,
      description,
      kind: "file",
      url: `/api/resources/${objectPath}/download`,
      publicId: objectPath,
      provider,
      fileName,
      mimeType,
      sizeBytes: buffer.byteLength,
      visibility,
      phaseId: scope.phaseId,
      batchId: scope.batchId,
    });
    await getStore().collection<Resource>("resources").update(resource.id, {
      url: `/api/resources/${resource.id}/download`,
      updatedAt: nowIso(),
    });
    await logActivity({
      projectId,
      actor: user,
      type: "resource.uploaded",
      summary: `${user.name} uploaded “${title}” (${(buffer.byteLength / 1024 / 1024).toFixed(2)} MB).`,
      targetType: "resource",
      targetId: resource.id,
    });
    await logAppEvent({
      userId: user.id,
      userEmail: user.email,
      category: "upload",
      action: "file.upload",
      status: "success",
      summary: `Uploaded “${title}” (${(buffer.byteLength / 1024 / 1024).toFixed(2)} MB) to project ${project.title}.`,
      path: `/app/projects/${projectId}`,
      meta: { projectId, resourceId: resource.id, sizeBytes: buffer.byteLength, provider },
    });
    touch(projectId);
    emitToProject(projectId, "resource", resource);
    const updatedSummary = await getStorageSummary(owner);
    return ok(
      { resourceId: resource.id, summary: updatedSummary },
      "File uploaded to Cloudflare R2."
    );
  }

  const resource = await saveLocalFile(buffer, project, user, {
    title,
    description,
    mimeType,
    fileName,
    visibility,
    phaseId: scope.phaseId,
    batchId: scope.batchId,
  });
  await logActivity({
    projectId,
    actor: user,
    type: "resource.uploaded",
    summary: `${user.name} uploaded “${title}” (${(buffer.byteLength / 1024 / 1024).toFixed(2)} MB).`,
    targetType: "resource",
    targetId: resource.id,
  });
  await logAppEvent({
    userId: user.id,
    userEmail: user.email,
    category: "upload",
    action: "file.upload",
    status: "success",
    summary: `Uploaded “${title}” (${(buffer.byteLength / 1024 / 1024).toFixed(2)} MB) to project ${project.title}.`,
    path: `/app/projects/${projectId}`,
    meta: { projectId, resourceId: resource.id, sizeBytes: buffer.byteLength, provider: "local" },
  });
  touch(projectId);
  emitToProject(projectId, "resource", resource);
  const updatedSummary = await getStorageSummary(owner);
  return ok({ resourceId: resource.id, summary: updatedSummary }, "File stored on this server (local driver).");
}
