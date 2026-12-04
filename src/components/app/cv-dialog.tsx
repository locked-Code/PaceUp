"use client";

import * as React from "react";
import { Download, Printer } from "lucide-react";
import { toast } from "sonner";
import type { PortfolioData } from "@/server/services/portfolio";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";

type Template = "classic" | "modern" | "compact";

const TEMPLATES: { value: Template; label: string; hint: string }[] = [
  { value: "classic", label: "Classic serif", hint: "Traditional, formal, interview-friendly." },
  { value: "modern", label: "Modern sidebar", hint: "Colour accent panel with contact details." },
  { value: "compact", label: "Compact two-column", hint: "Fits more experience on one page." },
];

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function cvHtml(input: {
  name: string;
  email: string | null;
  template: Template;
  projects: PortfolioData["projects"];
  recommendations: PortfolioData["recommendations"];
  includeRecommendations: boolean;
  signature: string;
  watermark: boolean;
  dateLabel: string;
}): string {
  const projects = input.projects
    .map(
      (project) => `<article class="item">
        <div class="item-head"><h3>${escapeHtml(project.title)}</h3><span>${formatDate(project.startDate, "MMM yyyy")} – ${formatDate(project.endDate, "MMM yyyy")}</span></div>
        <p class="meta">${escapeHtml(project.role.replace(/_/g, " "))}${project.tags.length ? ` · ${project.tags.map(escapeHtml).join(", ")}` : ""}</p>
        ${project.description ? `<p>${escapeHtml(project.description)}</p>` : ""}
      </article>`
    )
    .join("");
  const recommendations = input.includeRecommendations
    ? input.recommendations
        .slice(0, 4)
        .map(
          (rec) =>
            `<blockquote>“${escapeHtml(rec.message ?? "")}” <cite>— ${escapeHtml(rec.fromName)}</cite></blockquote>`
        )
        .join("")
    : "";

  const styles: Record<Template, string> = {
    classic: `body{font-family:Georgia,'Times New Roman',serif;max-width:780px;margin:42px auto;padding:0 28px;color:#1a1a1a;line-height:1.55}h1{margin:0;font-size:30px}h2{font-size:13px;text-transform:uppercase;letter-spacing:.18em;border-bottom:1px solid #bbb;padding-bottom:4px;margin:26px 0 10px}h3{margin:0;font-size:15px}.meta,.item-head span{color:#666;font-size:12px}.item{margin-bottom:16px}p{margin:4px 0}blockquote{margin:8px 0;padding-left:12px;border-left:3px solid #ccc;color:#444;font-size:13px}cite{display:block;font-style:normal;color:#777;font-size:11px;margin-top:2px}`,
    modern: `body{font-family:'Segoe UI',Arial,sans-serif;max-width:820px;margin:36px auto;padding:0;color:#141821;line-height:1.5}.panel{background:#0f2a43;color:#fff;padding:26px 32px}.panel h1{margin:0;font-size:30px}.panel p{margin:4px 0;opacity:.85;font-size:13px}.body{padding:22px 32px}h2{font-size:13px;text-transform:uppercase;letter-spacing:.16em;color:#0f2a43;border-bottom:2px solid #0f2a43;padding-bottom:4px;margin:26px 0 10px}h3{margin:0;font-size:15px}.meta,.item-head span{color:#667;font-size:12px}.item{margin-bottom:16px;padding-left:10px;border-left:3px solid #dbe6f0}p{margin:4px 0}blockquote{margin:8px 0;padding-left:12px;border-left:3px solid #9ab;color:#445;font-size:13px}cite{display:block;font-style:normal;color:#778;font-size:11px}`,
    compact: `body{font-family:Arial,Helvetica,sans-serif;max-width:820px;margin:34px auto;padding:0 26px;color:#1c1f24;line-height:1.45;font-size:12.5px}h1{margin:0 0 2px;font-size:26px}h2{font-size:11px;text-transform:uppercase;letter-spacing:.16em;border-bottom:1px solid #999;padding-bottom:3px;margin:18px 0 8px}h3{margin:0;font-size:13.5px}.meta,.item-head span{color:#666;font-size:11px}.item{margin-bottom:11px}.item-head{display:flex;justify-content:space-between;gap:12px}p{margin:3px 0}blockquote{margin:6px 0;padding-left:10px;border-left:2px solid #bbb;color:#444;font-size:12px}cite{display:block;font-style:normal;color:#777;font-size:10.5px}`,
  };

  const header =
    input.template === "modern"
      ? `<div class="panel"><h1>${escapeHtml(input.name)}</h1>${input.email ? `<p>${escapeHtml(input.email)}</p>` : ""}<p>Portfolio · ${escapeHtml(input.dateLabel)}</p></div><div class="body">`
      : `<h1>${escapeHtml(input.name)}</h1>${input.email ? `<p class="meta">${escapeHtml(input.email)}</p>` : ""}<p class="meta">Portfolio · ${escapeHtml(input.dateLabel)}</p>`;
  const closeBody = input.template === "modern" ? `</div>` : "";
  const signature = `<h2>Signature</h2><p>${escapeHtml(input.signature)} · ${escapeHtml(input.dateLabel)}</p>`;
  const watermark = input.watermark ? `<p class="meta" style="margin-top:28px">Generated from ${escapeHtml(input.name)}’s PaceUp portfolio.</p>` : "";

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(input.name)} — CV</title><style>${styles[input.template]}</style></head><body>${header}<h2>Experience</h2>${projects || "<p>No projects listed yet.</p>"}${recommendations ? `<h2>Recommendations</h2>${recommendations}` : ""}${signature}${watermark}${closeBody}</body></html>`;
}

export function CvDialog({
  open,
  onOpenChange,
  name,
  email,
  data,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  email: string | null;
  data: PortfolioData;
}) {
  const [template, setTemplate] = React.useState<Template>("classic");
  const [includeRecommendations, setIncludeRecommendations] = React.useState(true);
  const [signature, setSignature] = React.useState(name);
  const [watermark, setWatermark] = React.useState(true);

  const dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date());
  const html = cvHtml({
    name,
    email,
    template,
    projects: data.projects,
    recommendations: data.recommendations,
    includeRecommendations,
    signature: signature.trim() || name,
    watermark,
    dateLabel,
  });

  function printPdf() {
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (!win) {
      URL.revokeObjectURL(url);
      toast.error("Allow pop-ups to open the print/PDF view.");
      return;
    }
    win.addEventListener("load", () => {
      win.focus();
      win.print();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });
  }

  function downloadWord() {
    const blob = new Blob([`\ufeff${html}`], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${name.replace(/\s+/g, "-").toLowerCase()}-cv.doc`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Download CV</DialogTitle>
          <DialogDescription>
            Build a one-page CV from the projects shown on this portfolio. Three layouts, Word and print/PDF. Contact details
            appear only when you include them.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-[12px]">
            <span className="font-medium">Template</span>
            <Select value={template} onValueChange={(value) => setTemplate(value as Template)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TEMPLATES.map((entry) => (
                  <SelectItem key={entry.value} value={entry.value}>
                    {entry.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="block text-[11px] text-muted-foreground">
              {TEMPLATES.find((entry) => entry.value === template)?.hint}
            </span>
          </label>
          <label className="space-y-1 text-[12px]">
            <span className="font-medium">Signature line</span>
            <Input value={signature} maxLength={80} onChange={(event) => setSignature(event.target.value)} />
            <span className="flex items-center gap-2 pt-1 text-[11px]">
              <input
                type="checkbox"
                checked={includeRecommendations}
                onChange={(event) => setIncludeRecommendations(event.target.checked)}
              />
              Include recommendations
            </span>
            <span className="flex items-center gap-2 text-[11px]">
              <input type="checkbox" checked={watermark} onChange={(event) => setWatermark(event.target.checked)} />
              Footer provenance line
            </span>
          </label>
        </div>
        <div className="max-h-64 overflow-y-auto rounded-[6px] border border-border bg-white p-4 text-black">
          <div className="text-[11px]" dangerouslySetInnerHTML={{ __html: html.replace(/^[\s\S]*<body>/, "").replace(/<\/body>[\s\S]*$/, "") }} />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={printPdf}>
            <Printer /> PDF / print
          </Button>
          <Button onClick={downloadWord}>
            <Download /> Word (.doc)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
