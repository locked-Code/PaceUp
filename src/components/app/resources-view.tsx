"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Download,
  FileText,
  HardDriveUpload,
  Image as ImageIcon,
  Link2,
  Music,
  Trash2,
  UploadCloud,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import type { Project, Resource } from "@/lib/types";
import { formatBytes, formatDate, cn } from "@/lib/utils";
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

interface ScopeEntry {
  id: string;
  title: string;
}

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
  if (mime.includes("word") || mime.includes("document")) return "Document";
  if (mime.includes("spreadsheet") || mime.includes("csv") || mime.includes("excel")) return "Spreadsheet";
  if (mime.includes("presentation") || mime.includes("powerpoint")) return "Presentation";
  if (mime.includes("zip") || mime.includes("compressed")) return "Archive";
  if (mime.startsWith("text/")) return "Text";
  return "File";
}

function kindIcon(resource: Resource) {
  if (resource.kind === "link") return <Link2 className="size-4" />;
  const mime = resource.mimeType ?? "";
  if (mime.startsWith("image/")) return <ImageIcon className="size-4" />;
  if (mime.startsWith("video/")) return <Video className="size-4" />;
  if (mime.startsWith("audio/")) return <Music className="size-4" />;
  return <FileText className="size-4" />;
}

function previewUrl(resource: Resource) {
  return `${resource.url}${resource.url.includes("?") ? "&" : "?"}inline=1`;
}

function ResourceCard({
  resource,
  downloading,
  onDownload,
  onDelete,
  canUpload,
}: {
  resource: Resource;
  downloading: { id: string; percent: number } | null;
  onDownload: (resource: Resource) => void;
  onDelete: (resource: Resource) => void;
  canUpload: boolean;
}) {
  const mime = resource.mimeType ?? "";
  const isImage = resource.kind === "file" && mime.startsWith("image/");
  const isVideo = resource.kind === "file" && mime.startsWith("video/");
  const isAudio = resource.kind === "file" && mime.startsWith("audio/");
  return (
    <div className="group flex flex-col overflow-hidden rounded-lg border border-border bg-card">
      <div className="relative flex h-36 items-center justify-center bg-muted/30">
        {isImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl(resource)} alt={resource.title} className="h-full w-full object-cover" loading="lazy" />
        ) : isVideo ? (
          <video src={previewUrl(resource)} controls preload="metadata" className="h-full w-full bg-black object-contain" />
        ) : isAudio ? (
          <div className="w-full px-3">
            <Music className="mx-auto mb-2 size-5 text-muted-foreground" />
            <audio src={previewUrl(resource)} controls preload="metadata" className="h-8 w-full" />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 text-muted-foreground">
            <span className="grid size-10 place-items-center rounded-full border border-border bg-card">
              {kindIcon(resource)}
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wide">{kindLabel(resource)}</span>
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1 border-t border-border p-3">
        <p className="truncate text-[12.5px] font-medium" title={resource.title}>
          {resource.title}
        </p>
        <p className="truncate text-[10.5px] text-muted-foreground">
          {kindLabel(resource)} · {resource.kind === "link" ? "external" : formatBytes(resource.sizeBytes)} ·{" "}
          {formatDate(resource.uploadedAt, "MMM d, yyyy")}
        </p>
        <div className="mt-auto flex items-center justify-between pt-2">
          <Badge variant="muted">{resource.visibility}</Badge>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={resource.kind === "link" ? "Open link" : "Download file"}
              onClick={() => onDownload(resource)}
              loading={Boolean(downloading && downloading.id === resource.id)}
            >
              <Download />
            </Button>
            {canUpload && (
              <Button variant="ghost" size="icon-sm" aria-label="Delete resource" onClick={() => onDelete(resource)}>
                <Trash2 />
              </Button>
            )}
          </div>
        </div>
        {downloading?.id === resource.id && (
          <Progress value={downloading.percent} className="mt-1 h-1" />
        )}
      </div>
    </div>
  );
}

export function ResourcesView({
  project,
  resources,
  canUpload,
  phases = [],
  batches = [],
}: {
  project: Project;
  resources: Resource[];
  canUpload: boolean;
  phases?: ScopeEntry[];
  batches?: (ScopeEntry & { phaseId?: string | null })[];
}) {
  const router = useRouter();
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [file, setFile] = React.useState<File | null>(null);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [visibility, setVisibility] = React.useState("project");
  const [uploadScope, setUploadScope] = React.useState("project");
  const [uploadPhaseId, setUploadPhaseId] = React.useState("");
  const [uploadBatchId, setUploadBatchId] = React.useState("");
  const [scopeView, setScopeView] = React.useState("all");
  const [linkTitle, setLinkTitle] = React.useState("");
  const [linkUrl, setLinkUrl] = React.useState("");
  const [deleting, setDeleting] = React.useState<Resource | null>(null);
  const [progress, setProgress] = React.useState<number | null>(null);
  const [dragOver, setDragOver] = React.useState(false);
  const [downloading, setDownloading] = React.useState<{ id: string; percent: number } | null>(null);

  const batchOptions = uploadPhaseId
    ? batches.filter((batch) => batch.phaseId === uploadPhaseId)
    : batches;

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
      if (uploadScope === "phase" && uploadPhaseId) form.append("phaseId", uploadPhaseId);
      if (uploadScope === "batch" && uploadBatchId) form.append("batchId", uploadBatchId);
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

  const sections = React.useMemo(() => {
    const phaseById = new Map(phases.map((phase) => [phase.id, phase]));
    const batchById = new Map(batches.map((batch) => [batch.id, batch]));
    const result: { key: string; title: string; subtitle: string; items: Resource[] }[] = [];
    const push = (key: string, subtitle: string, items: Resource[]) => {
      if (items.length) result.push({ key, title: subtitle, subtitle: `${items.length} item${items.length === 1 ? "" : "s"}`, items });
    };
    if (scopeView === "all") {
      push("project", "Project files", resources.filter((item) => !item.phaseId && !item.batchId));
      for (const phase of phases) {
        push(
          `phase:${phase.id}`,
          `Phase · ${phase.title}`,
          resources.filter((item) => item.phaseId === phase.id && !item.batchId)
        );
      }
      for (const batch of batches) {
        push(
          `batch:${batch.id}`,
          `${batch.phaseId && phaseById.get(batch.phaseId) ? `${phaseById.get(batch.phaseId)!.title} · ` : ""}Batch · ${batch.title}`,
          resources.filter((item) => item.batchId === batch.id)
        );
      }
    } else if (scopeView === "project") {
      push("project", "Project files", resources.filter((item) => !item.phaseId && !item.batchId));
    } else if (scopeView.startsWith("phase:")) {
      const phaseId = scopeView.slice(6);
      push(`phase:${phaseId}`, `Phase · ${phaseById.get(phaseId)?.title ?? "Phase"}`, resources.filter((item) => item.phaseId === phaseId && !item.batchId));
    } else if (scopeView.startsWith("batch:")) {
      const batchId = scopeView.slice(6);
      push(`batch:${batchId}`, `Batch · ${batchById.get(batchId)?.title ?? "Batch"}`, resources.filter((item) => item.batchId === batchId));
    }
    return result;
  }, [resources, phases, batches, scopeView]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold">Files & media</h2>
          <p className="text-[12px] text-muted-foreground">
            {resources.length} item{resources.length === 1 ? "" : "s"} across the project, its phases and batches.
            Uploads are verified server-side and counted against the owner’s storage quota.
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

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium text-muted-foreground">Show</span>
        <Select value={scopeView} onValueChange={setScopeView}>
          <SelectTrigger className="h-8 w-64 text-[12px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Everything</SelectItem>
            <SelectItem value="project">Project files only</SelectItem>
            {phases.map((phase) => (
              <SelectItem key={phase.id} value={`phase:${phase.id}`}>
                Phase · {phase.title}
              </SelectItem>
            ))}
            {batches.map((batch) => (
              <SelectItem key={batch.id} value={`batch:${batch.id}`}>
                Batch · {batch.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {resources.length === 0 ? (
        <EmptyState
          icon={<HardDriveUpload className="size-5" />}
          title="No files yet"
          description="Upload images, videos, voice notes, PDFs and Word documents to the project, a phase or a batch. Files are stored in Cloudflare R2; local development falls back to server storage."
        />
      ) : sections.length === 0 ? (
        <p className="rounded-lg border border-border bg-card p-6 text-center text-[12px] text-muted-foreground">
          Nothing has been uploaded to this scope yet.
        </p>
      ) : (
        sections.map((section) => (
          <section key={section.key} className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{section.title}</h3>
              <span className="text-[10px] text-muted-foreground">{section.subtitle}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {section.items.map((resource) => (
                <ResourceCard
                  key={resource.id}
                  resource={resource}
                  downloading={downloading}
                  onDownload={(item) => void downloadResource(item)}
                  onDelete={setDeleting}
                  canUpload={canUpload}
                />
              ))}
            </div>
          </section>
        ))
      )}

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload a file</DialogTitle>
            <DialogDescription>
              Attach the file to the whole project, a phase or a batch. PaceUp blocks uploads at 100% storage and warns
              at 80% and 90%.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={doUpload} className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Attach to">
                <Select
                  value={uploadScope}
                  onValueChange={(value) => {
                    setUploadScope(value);
                    if (value === "project") {
                      setUploadPhaseId("");
                      setUploadBatchId("");
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="project">Whole project</SelectItem>
                    <SelectItem value="phase">A phase</SelectItem>
                    <SelectItem value="batch">A batch</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {uploadScope === "phase" && (
                <Field label="Phase">
                  <Select value={uploadPhaseId} onValueChange={setUploadPhaseId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a phase" />
                    </SelectTrigger>
                    <SelectContent>
                      {phases.map((phase) => (
                        <SelectItem key={phase.id} value={phase.id}>
                          {phase.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              {uploadScope === "batch" && (
                <Field label="Batch">
                  <Select value={uploadBatchId} onValueChange={setUploadBatchId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a batch" />
                    </SelectTrigger>
                    <SelectContent>
                      {batchOptions.map((batch) => (
                        <SelectItem key={batch.id} value={batch.id}>
                          {batch.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            </div>
            <Field label="File" required hint="Drag and drop, or click to choose. Images, video, audio, PDF and Word files are supported.">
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
                className={cn(
                  "rounded-[6px] border border-dashed p-4 text-center transition-colors",
                  dragOver ? "border-primary bg-primary/5" : "border-border bg-muted/20"
                )}
              >
                <UploadCloud className="mx-auto size-5 text-muted-foreground" />
                <p className="mt-1 text-[12px] font-medium">{file ? file.name : "Drop a file here"}</p>
                <p className="text-[11px] text-muted-foreground">
                  {file ? formatBytes(file.size) : "or click below to browse"}
                </p>
                <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border border-border px-2.5 py-1 text-[11px] font-medium hover:bg-muted">
                  Choose file
                  <input
                    type="file"
                    className="sr-only"
                    accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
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
              <Button
                type="submit"
                loading={busy}
                disabled={!file || busy || (uploadScope === "phase" && !uploadPhaseId) || (uploadScope === "batch" && !uploadBatchId)}
              >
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
