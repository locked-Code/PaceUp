import { promises as fs } from "node:fs";
import path from "node:path";
import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import type { Project, Resource, ResourceFolder, StoragePackage, User } from "@/lib/types";
import { getEntitlements } from "@/server/entitlements";
import { logAudit, requireProjectAccess } from "@/server/access";
import { deleteR2File, r2Configured, saveR2File } from "@/server/services/r2";

export const STORAGE_CATEGORIES = [
  "images",
  "video",
  "audio",
  "documents",
  "spreadsheets",
  "presentations",
  "archives",
  "code",
  "design",
  "other",
] as const;

export type StorageCategory = (typeof STORAGE_CATEGORIES)[number];

const MIME_CATEGORY: [RegExp, StorageCategory][] = [
  [/^image\/svg|^image\/vnd\.adobe/, "design"],
  [/^image\//, "images"],
  [/^video\//, "video"],
  [/^audio\//, "audio"],
  [/pdf|^text\/plain|^text\/markdown|^application\/msword|wordprocessingml/, "documents"],
  [/spreadsheet|csv|excel/, "spreadsheets"],
  [/presentation|powerpoint|\.pptx?$/, "presentations"],
  [/zip|rar|7z|tar|gzip/, "archives"],
  [/javascript|json|xml|^text\/x-|sql|^text\/html|^text\/css/, "code"],
  [/photoshop|illustrator|figma|sketch|xd/, "design"],
];

export function storageCategory(mimeType: string | null | undefined, fileName?: string | null): StorageCategory {
  const mime = (mimeType ?? "").toLowerCase();
  const name = (fileName ?? "").toLowerCase();
  if (name.endsWith(".fig") || name.endsWith(".sketch") || name.endsWith(".psd") || name.endsWith(".ai")) return "design";
  if (name.endsWith(".pptx") || name.endsWith(".ppt")) return "presentations";
  if (name.endsWith(".xlsx") || name.endsWith(".xls") || name.endsWith(".csv")) return "spreadsheets";
  if (name.endsWith(".docx") || name.endsWith(".doc") || name.endsWith(".pdf") || name.endsWith(".txt") || name.endsWith(".md")) {
    return "documents";
  }
  for (const [pattern, category] of MIME_CATEGORY) {
    if (pattern.test(mime) || pattern.test(name)) return category;
  }
  return "other";
}

export type MediaProvider = "r2" | "local";

/**
 * An explicit MEDIA_PROVIDER wins when set. A forced provider whose credentials
 * are missing degrades to "local", which production rejects — a misconfigured
 * deploy fails closed instead of silently accepting uploads. Otherwise: R2
 * when configured, local disk otherwise. Firebase Storage is not used.
 */
export function mediaProvider(): MediaProvider {
  const forced = process.env.MEDIA_PROVIDER?.trim().toLowerCase();
  if (forced === "local") return "local";
  if (forced === "r2") return r2Configured() ? "r2" : "local";
  if (r2Configured()) return "r2";
  return "local";
}

function localMediaDir(): string {
  const dir = path.resolve(process.cwd(), process.env.DATA_DIR ?? ".data", "media");
  return dir;
}

export interface StorageSummary {
  ownerId: string;
  usedBytes: number;
  capacityBytes: number;
  percent: number;
  warning: "ok" | "80" | "90" | "100";
  planIncludedMb: number;
  packageName: string | null;
  extraMb: number;
  maxFileSizeMb: number;
  resourceCount: number;
  byCategory: Record<StorageCategory, number>;
  provider: MediaProvider;
}

export async function getStorageEntries(ownerId: string): Promise<Resource[]> {
  return getStore().collection<Resource>("resources").find({ where: { ownerId, kind: "file" } });
}

export async function getStorageSummary(owner: User): Promise<StorageSummary> {
  const ctx = await getEntitlements(owner);
  let pkg: StoragePackage | null = null;
  if (owner.storagePackageId) {
    pkg = await getStore().collection<StoragePackage>("storage_packages").get(owner.storagePackageId);
  }
  const planMb = ctx.plan.limits.storageMb;
  const packageMb = pkg?.capacityMb ?? 0;
  const capacityMb = Math.max(planMb, packageMb) + (owner.extraStorageMb ?? 0);
  const resources = await getStorageEntries(owner.id);
  const usedBytes = resources.reduce((sum, r) => sum + (r.sizeBytes || 0), 0);
  const byCategory = Object.fromEntries(STORAGE_CATEGORIES.map((c) => [c, 0])) as Record<StorageCategory, number>;
  for (const resource of resources) {
    byCategory[storageCategory(resource.mimeType, resource.fileName)] += resource.sizeBytes || 0;
  }
  const capacityBytes = capacityMb * 1024 * 1024;
  const percent = capacityBytes > 0 ? Math.min(100, Math.round((usedBytes / capacityBytes) * 1000) / 10) : 100;
  const warning = percent >= 100 ? "100" : percent >= 90 ? "90" : percent >= 80 ? "80" : "ok";
  return {
    ownerId: owner.id,
    usedBytes,
    capacityBytes,
    percent,
    warning,
    planIncludedMb: planMb,
    packageName: pkg?.name ?? null,
    extraMb: owner.extraStorageMb ?? 0,
    maxFileSizeMb: pkg?.costs.maxFileSizeMb ?? 25,
    resourceCount: resources.length,
    byCategory,
    provider: mediaProvider(),
  };
}

export async function assertUploadAllowed(
  owner: User,
  incomingBytes: number,
  mimeType: string,
  fileName: string
): Promise<{ summary: StorageSummary; category: StorageCategory }> {
  const summary = await getStorageSummary(owner);
  if (summary.provider === "local" && process.env.NODE_ENV === "production" && !process.env.ALLOW_LOCAL_MEDIA) {
    throw new AppError(
      "Media storage is not configured. Add Cloudflare R2 credentials before uploading files in production.",
      { status: 503, code: "storage_unavailable" }
    );
  }
  const limitBytes = summary.maxFileSizeMb * 1024 * 1024;
  if (incomingBytes > limitBytes) {
    throw new AppError(`Files are limited to ${summary.maxFileSizeMb} MB on your storage package.`, {
      status: 413,
      code: "file_too_large",
    });
  }
  if (summary.capacityBytes <= 0) {
    throw new AppError("Your plan does not include storage. Upgrade to a paid plan to upload files.", {
      status: 403,
      code: "storage_unavailable_on_plan",
    });
  }
  if (summary.usedBytes + incomingBytes > summary.capacityBytes) {
    throw new AppError(
      `This upload would exceed the storage allowance (${summary.percent}% used). Delete files or upgrade storage first.`,
      { status: 507, code: "storage_full" }
    );
  }
  const allowed =
    /^(image|video|audio|text)\//.test(mimeType) ||
    /pdf|zip|json|xml|csv|msword|officedocument|vnd\.ms-|vnd\.openxmlformats|photoshop|illustrator|figma|sketch/.test(mimeType);
  if (!allowed) {
    throw new AppError("This file type is not supported for uploads.", { status: 415, code: "unsupported_type" });
  }
  return { summary, category: storageCategory(mimeType, fileName) };
}

/* --------------------------------- Local --------------------------------- */

export async function saveLocalFile(
  buffer: Buffer,
  project: Project,
  uploader: User,
  meta: {
    title: string;
    description?: string;
    mimeType: string;
    fileName: string;
    visibility: Resource["visibility"];
    phaseId?: string | null;
    batchId?: string | null;
  }
): Promise<Resource> {
  const owner = await getStore().collection<User>("users").get(project.ownerId);
  if (!owner) throw new AppError("Project owner account not found.", { status: 409 });
  await assertUploadAllowed(owner, buffer.byteLength, meta.mimeType, meta.fileName);

  const dir = localMediaDir();
  await fs.mkdir(dir, { recursive: true });
  const id = crypto.randomUUID();
  const ext = path.extname(meta.fileName).slice(0, 10).replace(/[^.a-zA-Z0-9]/g, "");
  const storedName = `${id}${ext}`;
  await fs.writeFile(path.join(dir, storedName), buffer);

  const now = nowIso();
  const resource: Resource = {
    id,
    ownerId: owner.id,
    projectId: project.id,
    phaseId: meta.phaseId ?? null,
    batchId: meta.batchId ?? null,
    uploaderId: uploader.id,
    kind: "file",
    title: meta.title,
    description: meta.description ?? null,
    fileName: meta.fileName,
    mimeType: meta.mimeType,
    sizeBytes: buffer.byteLength,
    url: `/api/resources/${id}/download`,
    publicId: storedName,
    provider: "local",
    visibility: meta.visibility,
    uploadedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<Resource>("resources").insert(resource);
  return resource;
}

export async function readLocalFile(publicId: string): Promise<Buffer> {
  return fs.readFile(path.join(localMediaDir(), path.basename(publicId)));
}

export async function deleteLocalFile(publicId: string): Promise<void> {
  await fs.unlink(path.join(localMediaDir(), path.basename(publicId))).catch(() => undefined);
}

/**
 * Attachments for direct conversations. They count against the uploader's
 * quota, carry the thread id for access checks, and never belong to a project.
 */
export async function saveThreadFile(
  buffer: Buffer,
  threadId: string,
  user: User,
  meta: { title: string; mimeType: string; fileName: string }
): Promise<Resource> {
  await assertUploadAllowed(user, buffer.byteLength, meta.mimeType, meta.fileName);
  const provider = mediaProvider();
  const id = crypto.randomUUID();
  const ext = path.extname(meta.fileName).slice(0, 12).replace(/[^.a-zA-Z0-9]/g, "");
  let publicId: string;
  let url: string;

  if (provider === "r2") {
    const objectPath = `paceup/direct/${user.id}/${threadId}/${id}${ext}`;
    await saveR2File(buffer, objectPath, meta.mimeType);
    publicId = objectPath;
    url = `/api/resources/${id}/download`;
  } else {
    const dir = localMediaDir();
    await fs.mkdir(dir, { recursive: true });
    publicId = `${id}${ext}`;
    await fs.writeFile(path.join(dir, publicId), buffer);
    url = `/api/resources/${id}/download`;
  }

  const now = nowIso();
  const resource: Resource = {
    id,
    ownerId: user.id,
    projectId: null,
    phaseId: null,
    batchId: null,
    threadId,
    uploaderId: user.id,
    kind: "file",
    title: meta.title,
    description: null,
    fileName: meta.fileName,
    mimeType: meta.mimeType,
    sizeBytes: buffer.byteLength,
    url,
    publicId,
    provider,
    visibility: "private",
    uploadedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<Resource>("resources").insert(resource);
  return resource;
}

/* ------------------------------- Resources ------------------------------- */

export async function createResourceRecord(input: {
  owner: User;
  project: Project;
  uploader: User;
  title: string;
  description?: string;
  kind: Resource["kind"];
  url: string;
  publicId?: string;
  provider: Resource["provider"];
  fileName?: string;
  mimeType?: string;
  sizeBytes: number;
  visibility: Resource["visibility"];
  phaseId?: string | null;
  batchId?: string | null;
  threadId?: string | null;
}): Promise<Resource> {
  const now = nowIso();
  const resource: Resource = {
    id: crypto.randomUUID(),
    ownerId: input.owner.id,
    projectId: input.project.id,
    phaseId: input.phaseId ?? null,
    batchId: input.batchId ?? null,
    threadId: input.threadId ?? null,
    uploaderId: input.uploader.id,
    kind: input.kind,
    title: input.title,
    description: input.description ?? null,
    fileName: input.fileName ?? null,
    mimeType: input.mimeType ?? null,
    sizeBytes: input.sizeBytes,
    url: input.url,
    publicId: input.publicId ?? null,
    provider: input.provider,
    visibility: input.visibility,
    uploadedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<Resource>("resources").insert(resource);
  return resource;
}

export async function listProjectResources(projectId: string): Promise<Resource[]> {
  return getStore()
    .collection<Resource>("resources")
    .find({ where: { projectId }, orderBy: { field: "uploadedAt", direction: "desc" }, limit: 300 });
}

export async function deleteResourceRecord(user: User, projectId: string, resourceId: string): Promise<void> {
  const { membership } = await requireProjectAccess(projectId, user, "project.view");
  const db = getStore();
  const resource = await db.collection<Resource>("resources").get(resourceId);
  if (!resource || resource.projectId !== projectId) throw new AppError("Resource not found.", { status: 404 });
  const leadership = ["owner", "manager", "lead"].includes(membership.role);
  if (resource.uploaderId !== user.id && !leadership) {
    throw new AppError("Only the uploader, a lead, manager or the owner can delete this file.", { status: 403 });
  }
  if (resource.provider === "r2" && resource.publicId) await deleteR2File(resource.publicId);
  if (resource.provider === "local" && resource.publicId) await deleteLocalFile(resource.publicId);
  await db.collection<Resource>("resources").remove(resourceId);
  await logAudit({
    actor: user,
    action: "resource.delete",
    targetType: "resource",
    targetId: resourceId,
    meta: { projectId, bytes: resource.sizeBytes },
  });
}

/* -------------------------------- Folders -------------------------------- */

export async function getResourceFolders(ownerId: string): Promise<ResourceFolder[]> {
  const folders = await getStore().collection<ResourceFolder>("resource_folders").find({ where: { ownerId } });
  return folders.sort((a, b) => a.name.localeCompare(b.name));
}

function cleanFolderName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!trimmed) throw new AppError("Give the folder a name.", { status: 400 });
  return trimmed;
}

export async function createResourceFolder(user: User, name: string): Promise<ResourceFolder> {
  const db = getStore();
  const existing = await getResourceFolders(user.id);
  if (existing.length >= 50) throw new AppError("You can keep up to 50 storage folders.", { status: 409 });
  const clean = cleanFolderName(name);
  if (existing.some((folder) => folder.name.toLowerCase() === clean.toLowerCase())) {
    throw new AppError("A folder with that name already exists.", { status: 409 });
  }
  const now = nowIso();
  const folder: ResourceFolder = { id: crypto.randomUUID(), ownerId: user.id, name: clean, createdAt: now, updatedAt: now };
  await db.collection<ResourceFolder>("resource_folders").insert(folder);
  return folder;
}

async function requireFolder(user: User, folderId: string): Promise<ResourceFolder> {
  const folder = await getStore().collection<ResourceFolder>("resource_folders").get(folderId);
  if (!folder || folder.ownerId !== user.id) throw new AppError("Folder not found.", { status: 404 });
  return folder;
}

export async function renameResourceFolder(user: User, folderId: string, name: string): Promise<ResourceFolder> {
  const folder = await requireFolder(user, folderId);
  const clean = cleanFolderName(name);
  const others = (await getResourceFolders(user.id)).filter((row) => row.id !== folderId);
  if (others.some((row) => row.name.toLowerCase() === clean.toLowerCase())) {
    throw new AppError("A folder with that name already exists.", { status: 409 });
  }
  const updated = await getStore()
    .collection<ResourceFolder>("resource_folders")
    .update(folderId, { name: clean, updatedAt: nowIso() });
  return updated ?? folder;
}

export async function deleteResourceFolder(user: User, folderId: string): Promise<void> {
  await requireFolder(user, folderId);
  const db = getStore();
  const files = await db.collection<Resource>("resources").find({ where: { ownerId: user.id, folderId } });
  await Promise.all(files.map((file) => db.collection<Resource>("resources").update(file.id, { folderId: null })));
  await db.collection<ResourceFolder>("resource_folders").remove(folderId);
}

export async function moveResourceToFolder(user: User, resourceId: string, folderId: string | null): Promise<Resource> {
  const db = getStore();
  const resource = await db.collection<Resource>("resources").get(resourceId);
  if (!resource || resource.ownerId !== user.id || resource.kind !== "file") {
    throw new AppError("File not found in your storage.", { status: 404 });
  }
  if (folderId) await requireFolder(user, folderId);
  const updated = await db.collection<Resource>("resources").update(resourceId, { folderId: folderId ?? null });
  return updated ?? resource;
}
