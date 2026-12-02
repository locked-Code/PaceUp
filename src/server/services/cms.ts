import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import type { SiteContent, User } from "@/lib/types";
import { logAudit } from "@/server/access";
import { requireContentEdit } from "@/server/admin-access";

export async function listSiteContent(): Promise<SiteContent[]> {
  const rows = await getStore().collection<SiteContent>("site_content").find();
  return rows.sort((a, b) => a.page.localeCompare(b.page) || a.section.localeCompare(b.section) || a.label.localeCompare(b.label));
}

async function loadEntry(id: string): Promise<SiteContent> {
  const entry = await getStore().collection<SiteContent>("site_content").get(id);
  if (!entry) throw new AppError("Content entry not found.", { status: 404 });
  return entry;
}

export async function saveSiteContentDraft(actor: User, id: string, value: string): Promise<SiteContent> {
  const entry = await loadEntry(id);
  const { access } = await requireContentEdit(entry.page);
  if (entry.zone === "business" && !access.superAdmin) {
    throw new AppError("Business controls are restricted to the super admin.", { status: 403 });
  }
  if (value.length > 8000) throw new AppError("Content is limited to 8,000 characters.", { status: 422 });
  const updated = (await getStore().collection<SiteContent>("site_content").update(id, {
    draftValue: value,
    updatedBy: actor.id,
    updatedAt: nowIso(),
  }))!;
  await logAudit({ actor, action: "admin.content.draft", targetType: "site_content", targetId: id, meta: { page: entry.page } });
  return updated;
}

export async function publishSiteContent(actor: User, id: string): Promise<SiteContent> {
  const entry = await loadEntry(id);
  const { access } = await requireContentEdit(entry.page);
  if (entry.zone === "business" && !access.superAdmin) {
    throw new AppError("Business controls are restricted to the super admin.", { status: 403 });
  }
  const value = entry.draftValue ?? entry.value;
  const now = nowIso();
  const updated = (await getStore().collection<SiteContent>("site_content").update(id, {
    value,
    draftValue: null,
    status: "published",
    updatedBy: actor.id,
    publishedAt: now,
    updatedAt: now,
  }))!;
  await logAudit({ actor, action: "admin.content.publish", targetType: "site_content", targetId: id, meta: { page: entry.page } });
  return updated;
}

export async function revertSiteContent(actor: User, id: string): Promise<SiteContent> {
  const entry = await loadEntry(id);
  const { access } = await requireContentEdit(entry.page);
  if (entry.zone === "business" && !access.superAdmin) {
    throw new AppError("Business controls are restricted to the super admin.", { status: 403 });
  }
  const updated = (await getStore().collection<SiteContent>("site_content").update(id, {
    draftValue: null,
    updatedBy: actor.id,
    updatedAt: nowIso(),
  }))!;
  await logAudit({ actor, action: "admin.content.revert", targetType: "site_content", targetId: id });
  return updated;
}

export async function getSitePageText(page: string): Promise<Record<string, string>> {
  const rows = await getStore()
    .collection<SiteContent>("site_content")
    .find({ where: { page, status: "published" } });
  const out: Record<string, string> = {};
  for (const row of rows) {
    out[`${row.section}.${row.label}`] = row.value;
    out[row.label] = row.value;
  }
  return out;
}