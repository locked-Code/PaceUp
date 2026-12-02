"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, FileText, HardDriveUpload, Link2, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import type { Project, Resource } from "@/lib/types";
import { formatBytes, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/controls";
import { addExternalResourceAction, deleteResourceAction } from "@/server/actions/resources";
import { UPGRADE_CTA, ctaForCode, notifyError, notifySuccess } from "@/lib/notify-client";

function xhrUpload(
  url: string,
  form: FormData,
  onProgress: (percent: number) => void
): Promise<{ ok: boolean; error?: string; message?: string; code?: string; status?: number }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText) as { ok: boolean; error?: string; message?: string; code?: string };
        resolve({ ...payload, status: xhr.status });
      } catch {
        resolve({ ok: false, error: "The upload response could not be read.", status: xhr.status });
      }
    };
    xhr.onerror = () => resolve({ ok: false, error: "Network error during upload." });
    xhr.send(form);
  });
}

function kindLabel(resource: Resource) {
  if (resource.kind === "link") return "Link";
  const mime = resource.mimeType ?? "";
  if (mime.startsWith("image/")) return "Image";
  if (mime.startsWith("video/")) return "Video";
  if (mime.startsWith("audio/")) return "Audio";
  if (mime.includes("pdf")) return "PDF";
  if (mime.includes("spreadsheet") || mime.includes("csv") || mime.includes("excel")) return "Spreadsheet";
  if (mime.includes("presentation") || mime.includes("powerpoint")) return "Presentation";
  if (mime.includes("zip") || mime.includes("compressed")) return "Archive";
  if (mime.startsWith("text/")) return "Document";
  return "File";
}

export function ResourcesView({
  project,
  resources,
  canUpload,
}: {
  project: Project;
  resources: Resource[];
  canUpload: boolean;
}) {
  const router = useRouter();
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [file, setFile] = React.useState<File | null>(null);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [visibility, setVisibility] = React.useState("project");
  const [linkTitle, setLinkTitle] = React.useState("");
  const [linkUrl, setLinkUrl] = React.useState("");
  const [deleting, setDeleting] = React.useState<Resource | null>(null);
  const [progress, setProgress] = React.useState<number | null>(null);
  const [dragOver, setDragOver] = React.useState(false);
  const [downloading, setDownloading] = React.useState<{ id: string; percent: number } | null>(null);

  async function doUpload(event: React.FormEvent) {
    event.preventDefault();
    if (!file) {
      toast.error("Choose a file first.");
      return;
    }
    setBusy(true);
    setProgress(0);
    const fileTitle = title.trim() || file.name.slice(0, 160);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("title", fileTitle);
      form.append("description", description);
      form.append("visibility", visibility);
      const result = await xhrUpload(`/api/projects/${project.id}/files`, form, setProgress);
      if (!result.ok) {
        if (ctaForCode(result.code)) {
          notifyError("Upload blocked", { description: result.error ?? "Upload failed.", cta: UPGRADE_CTA });
        } else {
          toast.error(result.error ?? "Upload failed.");
        }
        return;
      }
      notifySuccess(result.message ?? "File uploaded.", { cta: { label: "Storage", href: "/app/storage" } });
      setUploadOpen(false);
      setFile(null);
      setTitle("");
      setDescription("");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function downloadResource(resource: Resource) {
    if (resource.kind === "link") {
      window.open(resource.url, "_blank", "noopener,noreferrer");
      return;
    }
    setDownloading({ id: resource.id, percent: 0 });
    try {
      const response = await fetch(resource.url, { cache: "no-store" });
      if (!response.ok || !response.body) throw new Error("download failed");
      const total = Number(response.headers.get("content-length") ?? 0);
      const reader = response.body.getReader();
      const chunks: BlobPart[] = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value as unknown as BlobPart);
        received += value.byteLength;
        setDownloading({
          id: resource.id,
          percent: total > 0 ? Math.min(99, Math.round((received / total) * 100)) : 50,
        });
      }
      const blob = new Blob(chunks, { type: resource.mimeType ?? "application/octet-stream" });
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = resource.fileName ?? resource.title;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(href);
      toast.success(`Downloaded “${resource.title}”.`);
    } catch {
      toast.error("The file could not be downloaded. Opening it instead.");
      window.open(resource.url, "_blank", "noopener,noreferrer");
    } finally {
      setDownloading(null);
    }
  }

  async function doAddLink(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await addExternalResourceAction(project.id, {
      title: linkTitle,
      url: linkUrl,
      visibility,
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Link added.");
    setLinkOpen(false);
    setLinkTitle("");
    setLinkUrl("");
    router.refresh();
  }

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    const result = await deleteResourceAction(project.id, deleting.id);
    setBusy(false);
    if (result.ok) {
      toast.success("Resource deleted.");
      setDeleting(null);
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold">Files & links</h2>
          <p className="text-[12px] text-muted-foreground">
            {resources.length} item{resources.length === 1 ? "" : "s"} shared in this project. Uploads are verified
            server-side and counted against the owner’s storage quota.
          </p>
        </div>
        {canUpload && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setLinkOpen(true)}>
              <Link2 /> Add link
            </Button>
            <Button size="sm" onClick={() => setUploadOpen(true)}>
              <UploadCloud /> Upload file
            </Button>
          </div>
        )}
      </div>

      {resources.length === 0 ? (
        <EmptyState
          icon={<HardDriveUpload className="size-5" />}
          title="No files yet"
          description="Upload images, documents, spreadsheets, videos or add reference links. Files are stored in Cloudflare R2; local development falls back to server storage."
        />
      ) : (
        <div className="rounded-lg border border-border bg-card">
          <ul className="divide-y divide-border">
            {resources.map((resource) => (
              <li key={resource.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-[4px] border border-border bg-muted/40">
                  {resource.kind === "link" ? <Link2 className="size-4" /> : <FileText className="size-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium">{resource.title}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {kindLabel(resource)} · {resource.kind === "link" ? "external" : formatBytes(resource.sizeBytes)} ·{" "}
                    {formatDate(resource.uploadedAt, "MMM d, yyyy")}
                    {resource.fileName ? ` · ${resource.fileName}` : ""}
                  </p>
                </div>
                <Badge variant="muted">{resource.visibility}</Badge>
                <Badge variant={resource.provider === "local" ? "warning" : resource.provider === "external" ? "secondary" : "info"}>
                  {resource.provider === "r2" ? "R2" : resource.provider}
                </Badge>
                {downloading?.id === resource.id && (
                  <div className="w-full">
                    <Progress value={downloading.percent} className="h-1" />
                    <p className="mt-1 text-right text-[10px] text-muted-foreground">{downloading.percent}%</p>
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={resource.kind === "link" ? "Open link" : "Download file"}
                    onClick={() => void downloadResource(resource)}
                    loading={Boolean(downloading && downloading.id === resource.id)}
                  >
                    <Download />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Delete resource"
                    onClick={() => setDeleting(resource)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload a file</DialogTitle>
            <DialogDescription>
              Files are stored with verified size and type. PaceUp blocks uploads at 100% storage and warns at 80% and 90%.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={doUpload} className="space-y-3">
            <Field label="File" required hint="Drag and drop, or click to choose. Progress is shown while uploading.">
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragOver(false);
                  const dropped = event.dataTransfer.files?.[0];
                  if (dropped) setFile(dropped);
                }}
                className={
                  "rounded-[6px] border border-dashed p-4 text-center transition-colors " +
                  (dragOver ? "border-primary bg-primary/5" : "border-border bg-muted/20")
                }
              >
                <UploadCloud className="mx-auto size-5 text-muted-foreground" />
                <p className="mt-1 text-[12px] font-medium">{file ? file.name : "Drop a file here"}</p>
                <p className="text-[11px] text-muted-foreground">
                  {file ? formatBytes(file.size) : "or click below to browse"}
                </p>
                <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border border-border px-2.5 py-1 text-[11px] font-medium hover:bg-muted">
                  Choose file
                  <input type="file" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                </label>
              </div>
              {progress !== null && (
                <div className="mt-2">
                  <Progress value={progress} className="h-1.5" />
                  <p className="mt-1 text-right text-[10px] text-muted-foreground">
                    {progress < 100 ? `Uploading ${progress}%` : "Processing on the server…"}
                  </p>
                </div>
              )}
            </Field>
            <Field label="Title">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={file?.name ?? "Optional — defaults to file name"} maxLength={160} />
            </Field>
            <Field label="Description">
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={1000} />
            </Field>
            <Field label="Visibility">
              <Select value={visibility} onValueChange={setVisibility}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="private">Private</SelectItem>
                  <SelectItem value="members">Members</SelectItem>
                  <SelectItem value="project">Project</SelectItem>
                  <SelectItem value="public">Public</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUploadOpen(false)} disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" loading={busy} disabled={!file || busy}>
                Upload {progress !== null && progress < 100 ? `(${progress}%)` : ""}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a reference link</DialogTitle>
            <DialogDescription>Links are external references. PaceUp stores the URL and description only.</DialogDescription>
          </DialogHeader>
          <form onSubmit={doAddLink} className="space-y-3">
            <Field label="Title" required>
              <Input value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} maxLength={160} />
            </Field>
            <Field label="URL" required hint="Must start with http:// or https://">
              <Input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://" />
            </Field>
            <Field label="Visibility">
              <Select value={visibility} onValueChange={setVisibility}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="private">Private</SelectItem>
                  <SelectItem value="members">Members</SelectItem>
                  <SelectItem value="project">Project</SelectItem>
                  <SelectItem value="public">Public</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLinkOpen(false)} disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" loading={busy} disabled={!linkTitle.trim() || !linkUrl.trim()}>
                Add link
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete “{deleting?.title}”?</DialogTitle>
            <DialogDescription>
              The file is removed from storage and frees {deleting ? formatBytes(deleting.sizeBytes) : "space"}. This
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={busy}>
              Keep
            </Button>
            <Button variant="destructive" onClick={remove} loading={busy}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
