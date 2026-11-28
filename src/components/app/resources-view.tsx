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
import {
  addExternalResourceAction,
  confirmCloudinaryUploadAction,
  deleteResourceAction,
  getUploadTicketAction,
  uploadLocalFileAction,
} from "@/server/actions/resources";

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

  async function doUpload(event: React.FormEvent) {
    event.preventDefault();
    if (!file) {
      toast.error("Choose a file first.");
      return;
    }
    setBusy(true);
    const ticket = await getUploadTicketAction(project.id);
    if (!ticket.ok || !ticket.data) {
      setBusy(false);
      toast.error(ticket.ok ? "Upload is unavailable." : ticket.error);
      return;
    }
    const data = ticket.data;
    const fileTitle = title.trim() || file.name.slice(0, 160);

    try {
      if (data.mode === "cloudinary" && data.cloudinary) {
        const cloud = data.cloudinary;
        const form = new FormData();
        form.append("file", file);
        form.append("api_key", cloud.apiKey);
        form.append("timestamp", String(cloud.timestamp));
        form.append("folder", cloud.folder);
        form.append("signature", cloud.signature);
        const response = await fetch(cloud.uploadUrl, { method: "POST", body: form });
        const json = (await response.json()) as {
          public_id?: string;
          secure_url?: string;
          resource_type?: string;
          original_filename?: string;
          error?: { message?: string };
        };
        if (!response.ok || !json.public_id || !json.secure_url || !json.resource_type) {
          throw new Error(json.error?.message ?? "Cloudinary rejected the upload.");
        }
        const confirmed = await confirmCloudinaryUploadAction(project.id, {
          publicId: json.public_id,
          resourceType: json.resource_type,
          secureUrl: json.secure_url,
          originalFilename: json.original_filename ?? file.name,
          mimeType: file.type || "application/octet-stream",
          title: fileTitle,
          description: description.trim() || undefined,
          visibility,
        });
        if (!confirmed.ok) throw new Error(confirmed.error);
        if (confirmed.data?.summary.warning === "90") toast.warning("Storage is above 90% — uploads will block at 100%.");
        toast.success(confirmed.message ?? "File uploaded and verified.");
      } else {
        const form = new FormData();
        form.append("projectId", project.id);
        form.append("file", file);
        form.append("title", fileTitle);
        form.append("description", description);
        form.append("visibility", visibility);
        const result = await uploadLocalFileAction(form);
        if (!result.ok) throw new Error(result.error);
        toast.success(result.message ?? "File uploaded.");
      }
      setUploadOpen(false);
      setFile(null);
      setTitle("");
      setDescription("");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setBusy(false);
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
          description="Upload images, documents, spreadsheets, videos or add reference links. Local development storage is used when Cloudinary is not configured."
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
                <Badge variant={resource.provider === "cloudinary" ? "info" : resource.provider === "local" ? "warning" : "secondary"}>
                  {resource.provider}
                </Badge>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon-sm" asChild aria-label="Open resource">
                    <a href={resource.url} target="_blank" rel="noreferrer">
                      <Download />
                    </a>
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
            <Field label="File" required>
              <Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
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
              <Button type="submit" loading={busy} disabled={!file}>
                Upload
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
