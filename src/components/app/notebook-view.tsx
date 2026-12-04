"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import Image from "@tiptap/extension-image";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Code,
  Download,
  Heading1,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Plus,
  Printer,
  Quote,
  Sparkles,
  Strikethrough,
  Table2,
  Trash2,
  Underline as UnderlineIcon,
} from "lucide-react";
import { toast } from "sonner";
import type { Notebook, NotebookScope } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DictationButton } from "@/components/app/dictation-button";
import { runAiAction } from "@/server/actions/ai";
import { deleteNotebookAction, saveNotebookAction } from "@/server/actions/notebooks";

interface ScopeOption {
  value: string;
  label: string;
}

export function NotebookView({
  projectId,
  projectTitle,
  notebooks,
  phases,
  batches,
  tasks,
  canEdit,
  locked = false,
}: {
  projectId: string;
  projectTitle: string;
  notebooks: Notebook[];
  phases: { id: string; title: string }[];
  batches: { id: string; title: string }[];
  tasks: { id: string; title: string }[];
  canEdit: boolean;
  locked?: boolean;
}) {
  const router = useRouter();
  const [activeId, setActiveId] = React.useState<string | null>(notebooks[0]?.id ?? null);
  const active = notebooks.find((note) => note.id === activeId) ?? null;
  const [title, setTitle] = React.useState(active?.title ?? "");
  const [scopeKey, setScopeKey] = React.useState(
    active ? `${active.scopeType}:${active.scopeId}` : `project:${projectId}`
  );
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [aiOpen, setAiOpen] = React.useState(false);
  const [aiPrompt, setAiPrompt] = React.useState("");
  const [aiMode, setAiMode] = React.useState<"notebook_draft" | "notebook_improve">("notebook_draft");
  const [aiBusy, setAiBusy] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const dictationRef = React.useRef<{ pos: number; length: number } | null>(null);

  const scopeOptions: ScopeOption[] = React.useMemo(
    () => [
      { value: `project:${projectId}`, label: "Whole project" },
      ...phases.map((phase) => ({ value: `phase:${phase.id}`, label: `Phase · ${phase.title}` })),
      ...batches.map((batch) => ({ value: `batch:${batch.id}`, label: `Batch · ${batch.title}` })),
      ...tasks.map((task) => ({ value: `task:${task.id}`, label: `Task · ${task.title}` })),
    ],
    [projectId, phases, batches, tasks]
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Underline,
      Link.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer nofollow" } }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder: "Start writing. Use the toolbar for headings, lists, links, images and tables." }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Image.configure({ inline: false, allowBase64: false }),
    ],
    content: active?.contentHtml ?? "",
    editable: canEdit,
    editorProps: {
      attributes: {
        class:
          "notebook-prose min-h-[420px] max-w-none px-5 py-4 text-[14px] leading-relaxed focus:outline-none [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:mt-5 [&_h1]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_a]:text-primary [&_a]:underline [&_img]:my-3 [&_img]:max-w-full [&_img]:rounded-[4px] [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-border [&_td]:p-2 [&_th]:border [&_th]:border-border [&_th]:p-2 [&_th]:text-left [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_pre]:rounded [&_pre]:bg-muted [&_pre]:p-3",
      },
    },
    onUpdate: () => setDirty(true),
  });

  React.useEffect(() => {
    if (!editor) return;
    // A freshly saved note is not in the server prop yet; keep the editor as-is
    // until router.refresh() delivers it.
    if (activeId && !active) return;
    editor.commands.setContent(active?.contentHtml ?? "", false);
    setDirty(false);
  }, [activeId, editor, active, active?.contentHtml]);

  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function selectNote(note: Notebook | null) {
    if (dirty && !window.confirm("You have unsaved changes. Discard them?")) return;
    setActiveId(note?.id ?? null);
    setTitle(note?.title ?? "");
    setScopeKey(note ? `${note.scopeType}:${note.scopeId}` : `project:${projectId}`);
    setAiOpen(false);
  }

  async function save() {
    if (!editor) return;
    if (!title.trim()) {
      toast.error("Give the note a title before saving.");
      return;
    }
    if (!canEdit) return;
    const [scopeType, scopeId] = scopeKey.split(":") as [NotebookScope, string];
    setSaving(true);
    const result = await saveNotebookAction(projectId, {
      id: activeId ?? undefined,
      title: title.trim(),
      scopeType,
      scopeId,
      contentHtml: editor.getHTML(),
    });
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setDirty(false);
    setActiveId(result.data?.id ?? activeId ?? null);
    toast.success(result.message);
    router.refresh();
  }

  async function removeNote() {
    if (!activeId) return;
    if (!window.confirm("Delete this note permanently? This cannot be undone.")) return;
    const result = await deleteNotebookAction(projectId, activeId);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setDirty(false);
    setActiveId(null);
    setTitle("");
    setScopeKey(`project:${projectId}`);
    toast.success(result.message);
    router.refresh();
  }

  async function insertImage(file: File) {
    if (!editor) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("title", file.name);
      form.append("visibility", "project");
      const response = await fetch(`/api/projects/${projectId}/files`, { method: "POST", body: form });
      const payload = (await response.json()) as { ok: boolean; resourceId?: string; error?: string };
      if (!payload.ok || !payload.resourceId) {
        toast.error(payload.error ?? "Upload failed.");
        return;
      }
      editor
        .chain()
        .focus()
        .setImage({ src: `/api/resources/${payload.resourceId}/download?inline=1`, alt: file.name })
        .run();
      setDirty(true);
    } catch {
      toast.error("Upload failed. Check your connection.");
    } finally {
      setUploading(false);
    }
  }

  function setLink() {
    if (!editor) return;
    const previous = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL (https://, mailto: or a /path)", previous ?? "https://");
    if (url === null) return;
    const value = url.trim();
    if (!value) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    if (!/^(https?:\/\/|mailto:|\/)/i.test(value)) {
      toast.error("Use a full https://, mailto: or /path link.");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: value }).run();
  }

  function insertDictated(text: string) {
    if (!editor) return;
    const current = dictationRef.current;
    if (!current) return;
    const value = text ? ` ${text}` : "";
    editor
      .chain()
      .focus()
      .deleteRange({ from: current.pos, to: current.pos + current.length })
      .insertContentAt(current.pos, value)
      .run();
    current.length = value.length;
  }

  async function generateAi() {
    if (!editor) return;
    if (aiMode === "notebook_draft" && aiPrompt.trim().length < 10) {
      toast.error("Describe what the note should cover (at least a sentence).");
      return;
    }
    const prompt =
      aiMode === "notebook_draft"
        ? `${projectTitle}: ${aiPrompt.trim()}`
        : `Tidy these notes:\n${editor.getText().slice(0, 6000) || aiPrompt}`;
    setAiBusy(true);
    const result = await runAiAction(aiMode, { prompt });
    setAiBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    editor.chain().focus().insertContent(aiTextToHtml(result.data?.text ?? "")).run();
    setDirty(true);
    setAiOpen(false);
    toast.success("Draft inserted — review it before saving.");
  }

  function exportWord() {
    if (!editor) return;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title || "Note")}</title></head><body><h1>${escapeHtml(title || "Note")}</h1>${editor.getHTML()}</body></html>`;
    const blob = new Blob([html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${slugify(title || "note")}.doc`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function exportPdf() {
    if (!editor) return;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title || "Note")}</title><style>body{font-family:Georgia,serif;max-width:760px;margin:48px auto;padding:0 24px;line-height:1.6;color:#111}img{max-width:100%}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:12px;color:#555}</style></head><body><h1>${escapeHtml(title || "Note")}</h1>${editor.getHTML()}</body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (!win) {
      URL.revokeObjectURL(url);
      toast.error("Allow pop-ups for PaceUp to open the print view.");
      return;
    }
    win.addEventListener("load", () => {
      win.focus();
      win.print();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      {locked && (
        <div className="rounded-[6px] border border-primary/30 bg-primary/[0.05] p-3 text-[12px] lg:col-span-2">
          <p className="font-semibold">The Notebook editor is an add-on</p>
          <p className="text-muted-foreground">
            $9/month adds rich-text notes, images, tables, dictation, AI drafting and Word/PDF export. Organization owners can
            add it once for every member. <a className="underline" href="/app/billing#addons">Open Billing → Add-ons</a>.
          </p>
        </div>
      )}
      <aside className="space-y-2 rounded-[6px] border border-border bg-card/60 p-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Notes</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => selectNote(null)}
            disabled={!canEdit}
            className="h-7 px-2"
          >
            <Plus className="size-3.5" /> New
          </Button>
        </div>
        <div className="max-h-[560px] space-y-1 overflow-y-auto">
          {notebooks.length === 0 && (
            <p className="px-2 py-3 text-[12px] text-muted-foreground">No notes yet. Create one for the project, a phase, batch or task.</p>
          )}
          {notebooks.map((note) => (
            <button
              key={note.id}
              type="button"
              onClick={() => selectNote(note)}
              className={cn(
                "w-full rounded-[4px] px-2 py-1.5 text-left transition-colors",
                activeId === note.id ? "bg-primary/10 text-primary" : "hover:bg-muted"
              )}
            >
              <span className="block truncate text-[13px] font-medium">{note.title}</span>
              <span className="block truncate text-[10px] text-muted-foreground">
                {scopeLabel(note.scopeType)} · {note.updatedByName} · {formatDateTime(note.updatedAt)}
              </span>
            </button>
          ))}
        </div>
      </aside>

      <section className="min-w-0 rounded-[6px] border border-border bg-card/60">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-2">
          <Input
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setDirty(true);
            }}
            placeholder="Note title"
            maxLength={160}
            disabled={!canEdit}
            className="h-8 min-w-[160px] flex-1"
            aria-label="Note title"
          />
          <select
            value={scopeKey}
            onChange={(event) => {
              setScopeKey(event.target.value);
              setDirty(true);
            }}
            disabled={!canEdit}
            aria-label="What this note belongs to"
            className="h-8 rounded-[4px] border border-input bg-card px-2 text-[12px] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
          >
            {scopeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <span className={cn("text-[11px]", dirty ? "text-amber-600 dark:text-amber-300" : "text-muted-foreground")}>
            {dirty ? "Unsaved changes" : active ? `Saved ${formatDateTime(active.updatedAt)}` : "New note"}
          </span>
          <div className="ml-auto flex items-center gap-1">
            <Button type="button" size="sm" variant="outline" onClick={exportWord} disabled={!editor}>
              <Download className="size-3.5" /> Word
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={exportPdf} disabled={!editor}>
              <Printer className="size-3.5" /> PDF
            </Button>
            {activeId && canEdit && (
              <Button type="button" size="sm" variant="ghost" onClick={() => void removeNote()} aria-label="Delete note">
                <Trash2 className="size-3.5 text-destructive" />
              </Button>
            )}
            <Button type="button" size="sm" onClick={() => void save()} loading={saving} disabled={!canEdit || !editor}>
              <Check className="size-3.5" /> Save
            </Button>
          </div>
        </div>

        {canEdit && editor && (
          <div className="flex flex-wrap items-center gap-0.5 border-b border-border px-2 py-1.5">
            <ToolbarButton label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
              <Bold className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
              <Italic className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Underline" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
              <UnderlineIcon className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Strikethrough" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}>
              <Strikethrough className="size-3.5" />
            </ToolbarButton>
            <span className="mx-1 h-4 w-px bg-border" />
            <ToolbarButton label="Heading 1" active={editor.isActive("heading", { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
              <Heading1 className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Heading 2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
              <Heading2 className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Bullet list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
              <List className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
              <ListOrdered className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Quote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
              <Quote className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Code block" active={editor.isActive("codeBlock")} onClick={() => editor.chain().focus().toggleCodeBlock().run()}>
              <Code className="size-3.5" />
            </ToolbarButton>
            <span className="mx-1 h-4 w-px bg-border" />
            <ToolbarButton label="Align left" active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()}>
              <AlignLeft className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Align center" active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()}>
              <AlignCenter className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Align right" active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()}>
              <AlignRight className="size-3.5" />
            </ToolbarButton>
            <span className="mx-1 h-4 w-px bg-border" />
            <ToolbarButton label="Link" active={editor.isActive("link")} onClick={setLink}>
              <Link2 className="size-3.5" />
            </ToolbarButton>
            <ToolbarButton
              label="Image"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
            </ToolbarButton>
            <ToolbarButton
              label="Table"
              onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
            >
              <Table2 className="size-3.5" />
            </ToolbarButton>
            <span className="mx-1 h-4 w-px bg-border" />
            <DictationButton
              className="size-7"
              onStart={() => {
                const pos = editor.state.selection.from;
                dictationRef.current = { pos, length: 0 };
              }}
              onText={insertDictated}
              onEnd={() => {
                dictationRef.current = null;
              }}
              title="Dictate into the note"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2"
              onClick={() => setAiOpen((open) => !open)}
            >
              <Sparkles className="size-3.5" /> AI
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void insertImage(file);
              }}
            />
          </div>
        )}

        {aiOpen && canEdit && (
          <div className="space-y-2 border-b border-border bg-muted/30 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={aiMode}
                onChange={(event) => setAiMode(event.target.value as "notebook_draft" | "notebook_improve")}
                aria-label="AI mode"
                className="h-8 rounded-[4px] border border-input bg-card px-2 text-[12px]"
              >
                <option value="notebook_draft">Draft notes from a brief</option>
                <option value="notebook_improve">Tidy what I have written</option>
              </select>
              <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={aiMode === "notebook_improve"}
                  onChange={(event) => setAiMode(event.target.checked ? "notebook_improve" : "notebook_draft")}
                  className="size-3"
                />
                Use current note
              </label>
              <Button type="button" size="sm" className="ml-auto" onClick={() => void generateAi()} loading={aiBusy}>
                <Sparkles className="size-3.5" /> Generate & insert
              </Button>
            </div>
            <Input
              value={aiPrompt}
              onChange={(event) => setAiPrompt(event.target.value)}
              placeholder={aiMode === "notebook_draft" ? "What should this note cover? (at least a sentence)" : "Optional extra instruction"}
              maxLength={600}
              className="h-8"
            />
            <p className="text-[10px] text-muted-foreground">
              AI drafts are advisory. Nothing is saved until you press Save, and every draft is editable.
            </p>
          </div>
        )}

        <EditorContent editor={editor} />
        {!canEdit && <p className="border-t border-border p-3 text-[11px] text-muted-foreground">Your project role can read notes but not edit them.</p>}
      </section>
    </div>
  );
}

function ToolbarButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        "grid size-7 place-items-center rounded-[3px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50",
        active && "bg-primary/10 text-primary"
      )}
    >
      {children}
    </button>
  );
}

function scopeLabel(scope: NotebookScope): string {
  if (scope === "phase") return "Phase";
  if (scope === "batch") return "Batch";
  if (scope === "task") return "Task";
  return "Project";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "note";
}

function aiTextToHtml(text: string): string {
  const lines = text.replace(/\r/g, "").split("\n");
  const html: string[] = [];
  let listOpen = false;
  const closeList = () => {
    if (listOpen) {
      html.push("</ul>");
      listOpen = false;
    }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (/^[-*•]\s+/.test(line)) {
      if (!listOpen) {
        html.push("<ul>");
        listOpen = true;
      }
      html.push(`<li>${escapeHtml(line.replace(/^[-*•]\s+/, ""))}</li>`);
      continue;
    }
    closeList();
    if (line.endsWith(":")) html.push(`<h3>${escapeHtml(line.slice(0, -1))}</h3>`);
    else html.push(`<p>${escapeHtml(line)}</p>`);
  }
  closeList();
  return html.join("");
}
