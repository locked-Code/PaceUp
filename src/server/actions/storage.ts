"use server";

import { revalidatePath } from "next/cache";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction } from "@/server/action-utils";
import {
  createResourceFolder,
  deleteResourceFolder,
  moveResourceToFolder,
  renameResourceFolder,
} from "@/server/services/storage";

export async function createStorageFolderAction(name: string): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const folder = await createResourceFolder(user, String(name ?? ""));
    revalidatePath("/app/storage");
    return ok({ id: folder.id });
  });
}

export async function renameStorageFolderAction(folderId: string, name: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await renameResourceFolder(user, folderId, String(name ?? ""));
    revalidatePath("/app/storage");
    return ok();
  });
}

export async function deleteStorageFolderAction(folderId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deleteResourceFolder(user, folderId);
    revalidatePath("/app/storage");
    return ok();
  });
}

export async function moveStorageFileAction(resourceId: string, folderId: string | null): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await moveResourceToFolder(user, resourceId, folderId || null);
    revalidatePath("/app/storage");
    return ok();
  });
}
