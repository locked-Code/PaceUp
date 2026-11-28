"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import { resourceLinkSchema } from "@/lib/validators";
import { getStore } from "@/lib/db";
import { requireProjectAccess } from "@/server/access";
import { emitToProject } from "@/lib/realtime";
import { nowIso } from "@/lib/utils";
import type { Resource, User } from "@/lib/types";
import { logActivity } from "@/server/services/projects";
import {
  assertUploadAllowed,
  cloudinaryConfigured,
  cloudinaryUploadParams,
  createResourceRecord,
  fetchCloudinaryResource,
  getStorageSummary,
  saveLocalFile,
  deleteResourceRecord,
  type StorageSummary,
} from "@/server/services/storage";

const visibilitySchema = z.enum(["private", "members", "project", "public"]);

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

interface UploadTicket {
  mode: "cloudinary" | "local";
  summary: StorageSummary;
  cloudinary?: { cloudName: string; apiKey: string; timestamp: number; folder: string; signature: string; uploadUrl: string };
}

export async function getUploadTicketAction(projectId: string): Promise<ActionResult<UploadTicket>> {
  return runAction(async (): Promise<ActionResult<UploadTicket>> => {
    const user = await requireUser();
    await requireProjectAccess(projectId, user, "resource.upload");
    const owner = await projectOwner(projectId);
    const summary = await getStorageSummary(owner);
    if (summary.percent >= 100) {
      return { ok: false, error: "Storage is full. Delete files or upgrade the storage package before uploading." };
    }
    if (!cloudinaryConfigured()) {
      return ok({ mode: "local", summary });
    }
    return ok({ mode: "cloudinary", summary, cloudinary: cloudinaryUploadParams(owner.id, projectId) });
  });
}

export async function confirmCloudinaryUploadAction(
  projectId: string,
  input: {
    publicId: string;
    resourceType: string;
    secureUrl: string;
    originalFilename: string;
    mimeType: string;
    title: string;
    description?: string;
    visibility: string;
  }
): Promise<ActionResult<{ resourceId: string; summary: StorageSummary }>> {
  return runAction(async () => {
    const user = await requireUser();
    const { project } = await requireProjectAccess(projectId, user, "resource.upload");
    const parsed = parseWithFields(
      z.object({
        publicId: z.string().min(1).max(500),
        resourceType: z.enum(["image", "video", "raw"]),
        secureUrl: z.string().url(),
        originalFilename: z.string().min(1).max(300),
        mimeType: z.string().min(1).max(200),
        title: z.string().trim().min(1).max(160),
        description: z.string().trim().max(1000).optional(),
        visibility: visibilitySchema,
      }),
      input
    );
    if (!parsed.secureUrl.startsWith("https://res.cloudinary.com/")) {
      return { ok: false, error: "The upload URL is not a Cloudinary delivery URL." };
    }
    const verified = await fetchCloudinaryResource(parsed.publicId, parsed.resourceType);
    if (verified.secure_url !== parsed.secureUrl) {
      return { ok: false, error: "The uploaded file could not be verified. Please retry the upload." };
    }
    const owner = await projectOwner(projectId);
    await assertUploadAllowed(owner, verified.bytes, parsed.mimeType, parsed.originalFilename);

    const resource = await createResourceRecord({
      owner,
      project,
      uploader: user,
      title: parsed.title,
      description: parsed.description,
      kind: "file",
      url: verified.secure_url,
      publicId: verified.public_id,
      provider: "cloudinary",
      fileName: parsed.originalFilename,
      mimeType: parsed.mimeType,
      sizeBytes: verified.bytes,
      visibility: parsed.visibility,
    });
    await logActivity({
      projectId,
      actor: user,
      type: "resource.uploaded",
      summary: `${user.name} uploaded “${resource.title}” (${(verified.bytes / 1024 / 1024).toFixed(2)} MB).`,
      targetType: "resource",
      targetId: resource.id,
    });
    touch(projectId);
    emitToProject(projectId, "resource", resource);
    const updatedSummary = await getStorageSummary(owner);
    return ok({ resourceId: resource.id, summary: updatedSummary }, "File uploaded and verified.");
  });
}

export async function uploadLocalFileAction(formData: FormData): Promise<ActionResult<{ resourceId: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const projectId = String(formData.get("projectId") ?? "");
    const file = formData.get("file");
    if (!(file instanceof File)) return { ok: false, error: "Choose a file to upload." };
    const { project } = await requireProjectAccess(projectId, user, "resource.upload");
    const title = String(formData.get("title") ?? file.name).slice(0, 160);
    const description = String(formData.get("description") ?? "").slice(0, 1000) || undefined;
    const visibility = visibilitySchema.catch("project").parse(String(formData.get("visibility") ?? "project"));
    if (!title.trim()) return { ok: false, error: "Give the file a title." };

    const buffer = Buffer.from(await file.arrayBuffer());
    const resource = await saveLocalFile(buffer, project, user, {
      title: title.trim(),
      description,
      mimeType: file.type || "application/octet-stream",
      fileName: file.name.slice(0, 300),
      visibility,
    });
    await logActivity({
      projectId,
      actor: user,
      type: "resource.uploaded",
      summary: `${user.name} uploaded “${resource.title}” (${(buffer.byteLength / 1024 / 1024).toFixed(2)} MB).`,
      targetType: "resource",
      targetId: resource.id,
    });
    touch(projectId);
    emitToProject(projectId, "resource", resource);
    return ok({ resourceId: resource.id }, "File uploaded and verified.");
  });
}

export async function addExternalResourceAction(projectId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await requireProjectAccess(projectId, user, "resource.upload");
    const data = parseWithFields(resourceLinkSchema, input);
    if (!/^https?:\/\//i.test(data.url)) return { ok: false, error: "Links must start with http:// or https://." };
    const owner = await projectOwner(projectId);

    const now = nowIso();
    const resource: Resource = {
      id: crypto.randomUUID(),
      ownerId: owner.id,
      projectId,
      phaseId: data.phaseId ?? null,
      batchId: data.batchId ?? null,
      taskId: data.taskId ?? null,
      uploaderId: user.id,
      kind: "link",
      title: data.title,
      description: data.description ?? null,
      caption: data.caption ?? null,
      fileName: null,
      mimeType: null,
      sizeBytes: 0,
      url: data.url,
      publicId: null,
      provider: "external",
      visibility: data.visibility,
      uploadedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    await getStore().collection<Resource>("resources").insert(resource);
    await logActivity({
      projectId,
      actor: user,
      type: "resource.linked",
      summary: `${user.name} added link “${resource.title}”.`,
      targetType: "resource",
      targetId: resource.id,
    });
    touch(projectId);
    emitToProject(projectId, "resource", resource);
    return ok(undefined, "Link added.");
  });
}

export async function deleteResourceAction(projectId: string, resourceId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deleteResourceRecord(user, projectId, resourceId);
    touch(projectId);
    return ok(undefined, "Resource deleted.");
  });
}
