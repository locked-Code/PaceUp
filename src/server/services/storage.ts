import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import type { Project, Resource, StoragePackage, User } from "@/lib/types";
import { getEntitlements } from "@/server/entitlements";
import { logAudit, requireProjectAccess } from "@/server/access";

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

export function cloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
  );
}

function localMediaDir(): string {
  const dir = path.join(process.cwd(), process.env.DATA_DIR ?? ".data", "media");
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
  provider: "cloudinary" | "local";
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
    provider: cloudinaryConfigured() ? "cloudinary" : "local",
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
      "Media storage is not configured. Add Cloudinary credentials before uploading files in production.",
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

/* ------------------------------ Cloudinary ------------------------------- */

export function signCloudinaryParams(params: Record<string, string | number>): string {
  const secret = process.env.CLOUDINARY_API_SECRET;
  if (!secret) throw new AppError("Cloudinary is not configured.", { status: 503 });
  const sorted = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(`${sorted}${secret}`).digest("hex");
}

export function cloudinaryUploadParams(ownerId: string, projectId: string): {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
  uploadUrl: string;
} {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  if (!cloudName || !apiKey) throw new AppError("Cloudinary is not configured.", { status: 503 });
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `paceup/${ownerId}/${projectId}`;
  const signature = signCloudinaryParams({ folder, timestamp });
  return {
    cloudName,
    apiKey,
    timestamp,
    folder,
    signature,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
  };
}

interface CloudinaryApiResource {
  public_id: string;
  secure_url: string;
  bytes: number;
  resource_type: string;
  format?: string;
  original_filename?: string;
  created_at?: string;
}

export async function fetchCloudinaryResource(publicId: string, resourceType: string): Promise<CloudinaryApiResource> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !secret) throw new AppError("Cloudinary is not configured.", { status: 503 });
  const auth = Buffer.from(`${apiKey}:${secret}`).toString("base64");
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/resources/${encodeURIComponent(resourceType)}/upload/${encodeURIComponent(publicId)}`,
    { headers: { Authorization: `Basic ${auth}` }, cache: "no-store" }
  );
  if (!res.ok) {
    throw new AppError("The uploaded file could not be verified with Cloudinary.", { status: 502 });
  }
  return (await res.json()) as CloudinaryApiResource;
}

export async function destroyCloudinaryResource(publicId: string, resourceType: string): Promise<void> {
  if (!cloudinaryConfigured()) return;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME!;
  const apiKey = process.env.CLOUDINARY_API_KEY!;
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams({ public_id: publicId, timestamp });
  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: apiKey,
    signature,
  });
  await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/destroy`, {
    method: "POST",
    body,
  }).catch(() => undefined);
}

/* --------------------------------- Local --------------------------------- */

export async function saveLocalFile(
  buffer: Buffer,
  project: Project,
  uploader: User,
  meta: { title: string; description?: string; mimeType: string; fileName: string; visibility: Resource["visibility"] }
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
}): Promise<Resource> {
  const now = nowIso();
  const resource: Resource = {
    id: crypto.randomUUID(),
    ownerId: input.owner.id,
    projectId: input.project.id,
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

function cloudinaryResourceType(mimeType: string | null | undefined): "image" | "video" | "raw" {
  const mime = mimeType ?? "";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("image/") || mime.includes("pdf")) return "image";
  return "raw";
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
  if (resource.provider === "cloudinary" && resource.publicId) {
    await destroyCloudinaryResource(resource.publicId, cloudinaryResourceType(resource.mimeType));
  }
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
