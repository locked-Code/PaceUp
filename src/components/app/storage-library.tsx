"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Folder, FolderPlus, Pencil, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatBytes, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import {
  createStorageFolderAction,
  deleteStorageFolderAction,
  moveStorageFileAction,
  renameStorageFolderAction,
} from "@/server/actions/storage";

export interface StorageFileRow {
  id: string;
  title: string;
  fileName: string | null;
  categoryLabel: string;
  sizeBytes: number;
  uploadedAt: string;
  projectId: string | null;
  folderId: string | null;
}

export interface StorageFolderRow {
  id: string;
  name: string;
}

const UNFILED = "unfiled";

export function StorageLibrary({
  files,
  folders,
  projects,
}: {
  files: StorageFileRow[];
  folders: StorageFolderRow[];
  projects: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [active, setActive] = React.useState<string>("all");
  const [query, setQuery] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [renaming, setRenaming] = React.useState<StorageFolderRow | null>(null);
  const [renameValue, setRenameValue] = React.useState("");
  const [deleting, setDeleting] = React.useState<StorageFolderRow | null>(null);

  const projectById = React.useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const folderById = React.useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const counts = React.useMemo(() => {
    const map = new Map<string, number>();
    map.set("all", files.length);
    map.set(UNFILED, files.filter((file) => !file.folderId).length);
    for (const folder of folders) map.set(folder.id, 0);
    for (const file of files) if (file.folderId) map.set(file.folderId, (map.get(file.folderId) ?? 0) + 1);
    return map;
  }, [files, folders]);

  const visible = files.filter((file) => {
    if (active === UNFILED && file.folderId) return false;
    if (active !== "all" && active !== UNFILED && file.folderId !== active) return false;
    if (query) {
      const haystack = `${file.title} ${file.fileName ?? ""}`.toLowerCase();
      if (!haystack.includes(query.toLowerCase())) return false;
    }
    return true;
  });

  async function createFolder() {
    setBusy("create");
    const result = await createStorageFolderAction(name);
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success("Folder created.");
    setName("");
    setCreateOpen(false);
    router.refresh();
  }

  async function renameFolder() {
    if (!renaming) return;
    setBusy(`rename:${renaming.id}`);
    const result = await renameStorageFolderAction(renaming.id, renameValue);
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success("Folder renamed.");
    setRenaming(null);
    router.refresh();
  }

  async function deleteFolder() {
    if (!deleting) return;
    setBusy(`delete:${deleting.id}`);
    const result = await deleteStorageFolderAction(deleting.id);
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success("Folder deleted. Its files moved to Unfiled.");
    if (active === deleting.id) setActive("all");
    setDeleting(null);
    router.refresh();
  }

  async function move(file: StorageFileRow, folderId: string) {
    setBusy(`move:${file.id}`);
    const result = await moveStorageFileAction(file.id, folderId === UNFILED ? null : folderId);
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success(folderId === UNFILED ? "Moved to Unfiled." : `Moved to ${folderById.get(folderId)?.name ?? "folder"}.`);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          <FolderChip label="All files" count={counts.get("all") ?? 0} active={active === "all"} onClick={() => setActive("all")} />
          <FolderChip label="Unfiled" count={counts.get(UNFILED) ?? 0} active={active === UNFILED} onClick={() => setActive(UNFILED)} />
          {folders.map((folder) => (
            <FolderChip
              key={folder.id}
              label={folder.name}
              count={counts.get(folder.id) ?? 0}
              active={active === folder.id}
              onClick={() => setActive(folder.id)}
              onRename={() => {
                setRenaming(folder);
                setRenameValue(folder.name);
              }}
              onDelete={() => setDeleting(folder)}
            />
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search files"
              className="h-8 w-40 pl-7 text-[12px]"
            />
          </div>
          <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)}>
            <FolderPlus /> New folder
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">File</th>
              <th className="hidden px-3 py-2 font-medium sm:table-cell">Project</th>
              <th className="hidden px-3 py-2 font-medium md:table-cell">Category</th>
              <th className="hidden px-3 py-2 font-medium lg:table-cell">Size</th>
              <th className="hidden px-3 py-2 font-medium lg:table-cell">Uploaded</th>
              <th className="px-3 py-2 font-medium">Folder</th>
              <th className="px-3 py-2 text-right font-medium">Open</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((file) => {
              const project = file.projectId ? projectById.get(file.projectId) : undefined;
              return (
                <tr key={file.id} className="border-t border-border">
                  <td className="max-w-[220px] px-3 py-2">
                    <span className="block truncate font-medium">{file.title}</span>
                    <span className="block truncate text-[10px] text-muted-foreground">{file.fileName ?? "file"}</span>
                  </td>
                  <td className="hidden px-3 py-2 sm:table-cell">
                    {project ? (
                      <Link href={`/app/projects/${project.id}?tab=resources`} className="text-[12px] text-primary hover:underline">
                        {project.title}
                      </Link>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="hidden px-3 py-2 md:table-cell">
                    <Badge variant="muted">{file.categoryLabel}</Badge>
                  </td>
                  <td className="hidden px-3 py-2 text-[12px] tabular-nums lg:table-cell">{formatBytes(file.sizeBytes)}</td>
                  <td className="hidden px-3 py-2 text-[11px] text-muted-foreground lg:table-cell">
                    {formatDate(file.uploadedAt, "MMM d, yyyy")}
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={file.folderId ?? UNFILED}
                      disabled={busy === `move:${file.id}`}
                      onChange={(event) => move(file, event.target.value)}
                      className="h-7 max-w-[130px] rounded-[4px] border border-border bg-background px-1.5 text-[11px]"
                    >
                      <option value={UNFILED}>Unfiled</option>
                      {folders.map((folder) => (
                        <option key={folder.id} value={folder.id}>
                          {folder.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Button size="sm" variant="ghost" asChild>
                      <a href={`/api/resources/${file.id}/download`} target="_blank" rel="noreferrer noopener">
                        <Download />
                      </a>
                    </Button>
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-[12px] text-muted-foreground">
                  {query ? "No files match this search." : active === "all" ? "No files yet." : "This folder is empty."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>New folder</DialogTitle>
            <DialogDescription>Folders are private to you and only organise your own files.</DialogDescription>
          </DialogHeader>
          <Field label="Folder name">
            <Input
              value={name}
              maxLength={60}
              autoFocus
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && createFolder()}
              placeholder="Client contracts"
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createFolder} loading={busy === "create"} disabled={!name.trim()}>
              Create folder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(renaming)} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename folder</DialogTitle>
            <DialogDescription>Files inside stay where they are.</DialogDescription>
          </DialogHeader>
          <Field label="Folder name">
            <Input value={renameValue} maxLength={60} onChange={(event) => setRenameValue(event.target.value)} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenaming(null)}>
              Cancel
            </Button>
            <Button
              onClick={renameFolder}
              loading={busy === `rename:${renaming?.id}`}
              disabled={!renameValue.trim()}
            >
              Save name
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete “{deleting?.name}”?</DialogTitle>
            <DialogDescription>
              The folder is removed; files inside are moved to Unfiled. Nothing is deleted from disk.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Keep folder
            </Button>
            <Button variant="destructive" onClick={deleteFolder} loading={busy === `delete:${deleting?.id}`}>
              <Trash2 /> Delete folder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FolderChip({
  label,
  count,
  active,
  onClick,
  onRename,
  onDelete,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
  onRename?: () => void;
  onDelete?: () => void;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] ${
        active ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"
      }`}
    >
      <button type="button" onClick={onClick} className="inline-flex items-center gap-1">
        <Folder className="size-3" /> {label}
        <span className="tabular-nums opacity-70">{count}</span>
      </button>
      {onRename && (
        <button type="button" onClick={onRename} title="Rename folder" className="opacity-60 hover:opacity-100">
          <Pencil className="size-3" />
        </button>
      )}
      {onDelete && (
        <button type="button" onClick={onDelete} title="Delete folder" className="opacity-60 hover:text-red-500 hover:opacity-100">
          <Trash2 className="size-3" />
        </button>
      )}
    </span>
  );
}
