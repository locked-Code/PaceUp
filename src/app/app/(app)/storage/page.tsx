import type { Metadata } from "next";
import Link from "next/link";
import { Download, FolderKanban, HardDrive } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import type { Project } from "@/lib/types";
import {
  STORAGE_CATEGORIES,
  getStorageEntries,
  getStorageSummary,
  storageCategory,
} from "@/server/services/storage";
import { formatBytes, formatDate } from "@/lib/utils";
import { PageHeader, Stat, EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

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
  const [summary, entries, projects] = await Promise.all([
    getStorageSummary(user),
    getStorageEntries(user.id),
    getStore().collection<Project>("projects").find({ where: { ownerId: user.id } }),
  ]);
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const files = [...entries].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  const usedCategories = STORAGE_CATEGORIES.filter((category) => summary.byCategory[category] > 0);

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

      {files.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="size-5" />}
          title="No files yet"
          description="Upload files from any project you own. This page aggregates them in one place."
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/app/projects">Go to projects</Link>
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>File</TableHead>
                <TableHead className="hidden sm:table-cell">Project</TableHead>
                <TableHead className="hidden md:table-cell">Category</TableHead>
                <TableHead>Size</TableHead>
                <TableHead className="hidden md:table-cell">Uploaded</TableHead>
                <TableHead className="text-right">Open</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {files.map((file) => {
                const project = file.projectId ? projectById.get(file.projectId) : undefined;
                return (
                  <TableRow key={file.id}>
                    <TableCell>
                      <span className="block max-w-[220px] truncate text-[13px] font-medium">{file.title}</span>
                      <span className="block max-w-[220px] truncate text-[10px] text-muted-foreground">
                        {file.fileName ?? file.url}
                      </span>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {project ? (
                        <Link href={`/app/projects/${project.id}?tab=resources`} className="text-[12px] text-primary hover:underline">
                          {project.title}
                        </Link>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <Badge variant="muted">{CATEGORY_LABEL[storageCategory(file.mimeType, file.fileName)]}</Badge>
                    </TableCell>
                    <TableCell className="text-[12px] tabular-nums">{formatBytes(file.sizeBytes)}</TableCell>
                    <TableCell className="hidden text-[11px] text-muted-foreground md:table-cell">
                      {formatDate(file.uploadedAt, "MMM d, yyyy")}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" asChild>
                        <a href={`/api/resources/${file.id}/download`} target="_blank" rel="noreferrer noopener">
                          <Download /> Download
                        </a>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <p className="text-[11px] text-muted-foreground">
        Deletion happens inside each project’s Files tab so project permissions apply. Only owners, leads and managers
        can delete other members’ uploads.
      </p>
    </div>
  );
}
