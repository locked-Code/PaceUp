import type { Metadata } from "next";
import Link from "next/link";
import { HardDrive } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import type { Project } from "@/lib/types";
import {
  STORAGE_CATEGORIES,
  getResourceFolders,
  getStorageEntries,
  getStorageSummary,
  storageCategory,
} from "@/server/services/storage";
import { formatBytes } from "@/lib/utils";
import { PageHeader, Stat } from "@/components/ui/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { StorageLibrary, type StorageFileRow } from "@/components/app/storage-library";

export const metadata: Metadata = { title: "Storage" };

const CATEGORY_LABEL: Record<string, string> = {
  images: "Images",
  video: "Video",
  audio: "Audio",
  documents: "Documents",
  spreadsheets: "Spreadsheets",
  presentations: "Presentations",
  archives: "Archives",
  code: "Code",
  design: "Design files",
  other: "Other",
};

export default async function StoragePage() {
  const user = await requireUser();
  const [summary, entries, projects, folders] = await Promise.all([
    getStorageSummary(user),
    getStorageEntries(user.id),
    getStore().collection<Project>("projects").find({ where: { ownerId: user.id } }),
    getResourceFolders(user.id),
  ]);
  const files = [...entries].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  const usedCategories = STORAGE_CATEGORIES.filter((category) => summary.byCategory[category] > 0);
  const rows: StorageFileRow[] = files.map((file) => ({
    id: file.id,
    title: file.title,
    fileName: file.fileName ?? null,
    categoryLabel: CATEGORY_LABEL[storageCategory(file.mimeType, file.fileName)],
    sizeBytes: file.sizeBytes,
    uploadedAt: file.uploadedAt,
    projectId: file.projectId ?? null,
    folderId: file.folderId ?? null,
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Storage"
        description={`Files you own across your projects. ${
          summary.provider === "r2"
            ? "Stored in Cloudflare R2 and served through short-lived signed links."
            : "Stored on this server (local driver)."
        }`}
        actions={
          <Button asChild size="sm">
            <Link href="/app/billing">Upgrade storage</Link>
          </Button>
        }
      />

      {summary.warning !== "ok" && (
        <Alert variant={summary.warning === "100" ? "destructive" : "warning"}>
          <HardDrive />
          <span>
            {summary.warning === "100"
              ? "Storage is full. New uploads are blocked until you delete files or upgrade."
              : `You have used ${summary.percent}% of your storage. ${summary.warning === "90" ? "Uploads will be blocked at 100%." : "Consider upgrading soon."}`}
          </span>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Used" value={formatBytes(summary.usedBytes)} hint={`${summary.percent}% of allowance`} />
        <Stat label="Capacity" value={formatBytes(summary.capacityBytes)} hint={summary.packageName ?? `${summary.planIncludedMb} MB included`} />
        <Stat label="Files" value={summary.resourceCount} hint="All projects you own" />
        <Stat label="Max file size" value={`${summary.maxFileSizeMb} MB`} hint="Per upload" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-[13px]">Usage by category</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Progress value={summary.percent} className={summary.percent >= 90 ? "bg-red-500/20" : undefined} />
          {usedCategories.length === 0 ? (
            <p className="text-[12px] text-muted-foreground">No files uploaded yet.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {usedCategories.map((category) => {
                const bytes = summary.byCategory[category];
                const pct = summary.usedBytes > 0 ? Math.round((bytes / summary.usedBytes) * 100) : 0;
                return (
                  <div key={category} className="flex items-center gap-2 text-[12px]">
                    <span className="w-24 shrink-0 text-muted-foreground">{CATEGORY_LABEL[category]}</span>
                    <Progress value={pct} className="h-1.5 flex-1" />
                    <span className="w-16 shrink-0 text-right tabular-nums text-[11px]">{formatBytes(bytes)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <StorageLibrary
        files={rows}
        folders={folders.map((folder) => ({ id: folder.id, name: folder.name }))}
        projects={projects.map((project) => ({ id: project.id, title: project.title }))}
      />

      <p className="text-[11px] text-muted-foreground">
        Deletion happens inside each project’s Files tab so project permissions apply. Only owners, leads and managers
        can delete other members’ uploads.
      </p>
    </div>
  );
}
