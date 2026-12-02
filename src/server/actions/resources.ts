"use server";

import { revalidatePath } from "next/cache";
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
import { deleteResourceRecord, type StorageSummary } from "@/server/services/storage";
import { uploadProjectFile } from "@/server/services/resource-upload";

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

export async function uploadProjectFileAction(
  formData: FormData
): Promise<ActionResult<{ resourceId: string; summary: StorageSummary }>> {
  return runAction(async () => {
    const user = await requireUser();
    return uploadProjectFile(user, formData);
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