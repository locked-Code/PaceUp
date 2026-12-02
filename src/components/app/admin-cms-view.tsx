"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, RotateCcw, Save, Send } from "lucide-react";
import { toast } from "sonner";
import type { SiteContent } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import {
  publishSiteContentAction,
  revertSiteContentAction,
  saveSiteContentDraftAction,
} from "@/server/actions/admin-console";

const PAGE_LABELS: Record<string, string> = {
  landing: "Landing page",
  about: "About page",
  pricing: "Pricing page",
  faq: "FAQ",
  footer: "Footer",
};

export function AdminCmsView({
  entries,
  editablePages,
  superAdmin,
}: {
  entries: SiteContent[];
  editablePages: string[];
  superAdmin: boolean;
}) {
  const router = useRouter();
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState<string | null>(null);
  const pages = Array.from(new Set(entries.map((entry) => entry.page)));

  async function save(entry: SiteContent) {
    setBusy(`save:${entry.id}`);
    const result = await saveSiteContentDraftAction(entry.id, drafts[entry.id] ?? entry.draftValue ?? entry.value);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Draft saved.");
    router.refresh();
  }

  async function publish(entry: SiteContent) {
    setBusy(`publish:${entry.id}`);
    const result = await publishSiteContentAction(entry.id);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Published.");
    router.refresh();
  }

  async function revert(entry: SiteContent) {
    setBusy(`revert:${entry.id}`);
    const result = await revertSiteContentAction(entry.id);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Draft discarded.");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>How this works</CardTitle>
          <CardDescription>
            Zone A content is public copy an assistant can edit on the pages you assign. Nothing changes on the live site
            until it is published. Zone B business controls (fees, plans, trial rules) live under Business controls and
            stay with the super admin.
          </CardDescription>
        </CardHeader>
      </Card>

      {pages.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-[13px] text-muted-foreground">
            Content entries appear after the bootstrap seed runs.
          </CardContent>
        </Card>
      )}

      {pages.map((page) => {
        const rows = entries.filter((entry) => entry.page === page);
        const pageEditable = superAdmin || editablePages.includes("*") || editablePages.includes(page);
        return (
          <Card key={page}>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>{PAGE_LABELS[page] ?? page}</CardTitle>
                <CardDescription>{rows.length} editable fields</CardDescription>
              </div>
              {page === "landing" && <Badge variant="info">Public homepage</Badge>}
            </CardHeader>
            <CardContent className="space-y-4">
              {rows.map((entry) => {
                const value = drafts[entry.id] ?? entry.draftValue ?? entry.value;
                const dirty = entry.draftValue !== null && entry.draftValue !== undefined;
                const entryEditable = pageEditable && (entry.zone !== "business" || superAdmin);
                return (
                  <div key={entry.id} className="space-y-2 rounded-[6px] border border-border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-medium">{entry.label}</p>
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                          {entry.section} · {entry.zone === "business" ? "Business (super admin)" : "Public content"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {dirty ? <Badge variant="warning">Unpublished draft</Badge> : <Badge variant="success">Live</Badge>}
                      </div>
                    </div>
                    <Textarea
                      value={value}
                      rows={entry.valueType === "html" ? 6 : 3}
                      disabled={!entryEditable}
                      onChange={(event) => setDrafts((current) => ({ ...current, [entry.id]: event.target.value }))}
                    />
                    {entryEditable && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => save(entry)}
                          loading={busy === `save:${entry.id}`}
                          disabled={value === (entry.draftValue ?? entry.value)}
                        >
                          <Save /> Save draft
                        </Button>
                        <Button size="sm" onClick={() => publish(entry)} loading={busy === `publish:${entry.id}`}>
                          <Send /> Publish
                        </Button>
                        {dirty && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => revert(entry)}
                            loading={busy === `revert:${entry.id}`}
                          >
                            <RotateCcw /> Discard draft
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {!pageEditable && (
                <p className="text-[12px] text-muted-foreground">
                  You can view this page&apos;s copy but not edit it. Ask the super admin to add it to your permissions.
                </p>
              )}
            </CardContent>
          </Card>
        );
      })}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Check className="size-4" /> Publishing checklist
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5 text-[12px] text-muted-foreground">
          <p>• Drafts are private until published; the live site keeps the previous copy.</p>
          <p>• Business numbers (fees, trial length, reserve) are never editable from this page.</p>
          <p>• Every save, publish and discard is written to the audit log with your account.</p>
        </CardContent>
      </Card>
    </div>
  );
}