"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Copy, ShieldPlus, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import type { AdminGrant } from "@/lib/types";
import { GRANTABLE_ADMIN_PAGES, resolvePageAccess, type AdminPageAccess, type AdminPageKey, type AdminPageMode } from "@/lib/admin-pages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Switch } from "@/components/ui/controls";
import { Field } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { inviteAssistantAction, revokeAssistantAction } from "@/server/actions/admin-console";

export function AssistantsView({ grants, limit }: { grants: AdminGrant[]; limit: number }) {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [pageAccess, setPageAccess] = React.useState<AdminPageAccess>({});
  const [readOnly, setReadOnly] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [invite, setInvite] = React.useState<{ email: string; code: string; qr: string | null } | null>(null);

  const active = grants.filter((grant) => grant.status === "active").length;
  const capped = limit > 0;
  const atLimit = capped && active >= limit;
  const granted = Object.keys(pageAccess).length;

  function togglePage(page: AdminPageKey, enabled: boolean) {
    setPageAccess((current) => {
      const next = { ...current };
      if (enabled) next[page] = next[page] ?? "view";
      else delete next[page];
      return next;
    });
  }

  function setMode(page: AdminPageKey, manage: boolean) {
    setPageAccess((current) => {
      if (!current[page]) return current;
      return { ...current, [page]: manage ? "manage" : "view" };
    });
  }

  async function submitInvite(event: React.FormEvent) {
    event.preventDefault();
    setBusy("invite");
    const pages = (Object.entries(pageAccess) as [AdminPageKey, AdminPageMode][]).map(([page, mode]) => ({ page, mode }));
    const result = await inviteAssistantAction({ email, pages, readOnly });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Assistant invited.");
    if (result.data?.code) {
      let qr: string | null = null;
      try {
        const QRCode = await import("qrcode");
        qr = await QRCode.toDataURL(`${window.location.origin}/app/assistant?code=${result.data.code}`, {
          margin: 1,
          width: 200,
        });
      } catch {
        qr = null;
      }
      setInvite({ email, code: result.data.code, qr });
    }
    setEmail("");
    setPageAccess({});
    setReadOnly(false);
    router.refresh();
  }

  async function revoke(grant: AdminGrant) {
    if (!window.confirm(`Revoke admin access for ${grant.email}?`)) return;
    setBusy(`revoke:${grant.id}`);
    const result = await revokeAssistantAction(grant.id);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Access revoked.");
    router.refresh();
  }

  async function copyCode() {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite.code);
      toast.success("Code copied.");
    } catch {
      toast.error("Could not copy — select the code manually.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="size-4" /> Invite an assistant
            </CardTitle>
            <CardDescription>
              Tick each admin page the assistant may open, then choose whether they can only view it or also manage it.
              Pages you leave unticked stay hidden. The Assistants page itself is always super-admin-only.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitInvite} className="space-y-4">
              <Field label="Account email">
                <Input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="assistant@example.com"
                  required
                />
              </Field>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12px] font-medium">Page access</p>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">{granted} page{granted === 1 ? "" : "s"} ticked</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setPageAccess(Object.fromEntries(GRANTABLE_ADMIN_PAGES.map((page) => [page.key, "view"])) as AdminPageAccess)}
                    >
                      All view-only
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setPageAccess({})}>
                      Clear
                    </Button>
                  </div>
                </div>
                <div className="divide-y divide-border rounded-[4px] border border-border">
                  <div className="hidden gap-3 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground sm:flex">
                    <span className="flex-1">Page</span>
                    <span className="w-16 text-center">Access</span>
                    <span className="w-16 text-center">Edit</span>
                  </div>
                  {GRANTABLE_ADMIN_PAGES.map((page) => {
                    const mode = pageAccess[page.key];
                    return (
                      <div key={page.key} className="flex flex-wrap items-center gap-3 px-3 py-2 sm:flex-nowrap">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                          <Checkbox checked={Boolean(mode)} onCheckedChange={(checked) => togglePage(page.key, checked === true)} />
                          <span className="min-w-0">
                            <span className="block text-[12px] font-medium">{page.label}</span>
                            <span className="block truncate text-[11px] text-muted-foreground">{page.blurb}</span>
                          </span>
                        </label>
                        <span className="w-16 text-center text-[11px] text-muted-foreground">
                          {mode === "manage" ? "Manage" : mode ? "View" : "Hidden"}
                        </span>
                        <span className="w-16 text-center">
                          <Switch
                            checked={mode === "manage"}
                            disabled={!mode}
                            onCheckedChange={(checked) => setMode(page.key, checked === true)}
                            aria-label={`${page.label}: allow editing`}
                          />
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-[4px] border border-border px-3 py-2 text-[12px]">
                <span>
                  Read-only assistant
                  <span className="block text-[11px] text-muted-foreground">
                    Keeps every page at view, even when a row is switched to edit.
                  </span>
                </span>
                <Switch checked={readOnly} onCheckedChange={setReadOnly} />
              </div>

              <Button type="submit" loading={busy === "invite"} disabled={atLimit || granted === 0 || !email.trim()}>
                <ShieldPlus /> {atLimit ? "Assistant limit reached" : "Create invitation"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Seats</CardTitle>
            <CardDescription>
              {capped ? `${active} of ${limit} assistant seats in use.` : `${active} active assistant${active === 1 ? "" : "s"} · no cap set.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-[12px] text-muted-foreground">
            <p>
              If the email already belongs to a PaceUp account, access activates immediately and the person is notified.
            </p>
            <p>
              Otherwise you get an 8-character code and a QR link. The person signs up with that email, opens{" "}
              <strong>/app/assistant</strong> and redeems it. Codes expire after 14 days.
            </p>
            {invite && (
              <div className="rounded-[4px] border border-primary/40 bg-primary/5 p-3">
                <p className="text-[11px] text-muted-foreground">Invitation for {invite.email}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="font-mono text-[22px] tracking-[0.3em]">{invite.code}</p>
                  <Button type="button" size="sm" variant="ghost" onClick={copyCode}>
                    <Copy /> Copy
                  </Button>
                </div>
                {invite.qr && (
                  <div className="mt-2 flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={invite.qr} alt="QR code for the assistant invitation" width={120} height={120} className="rounded-[4px] bg-white p-1" />
                    <p className="text-[11px] text-muted-foreground">Scan to open the redemption page with the code filled in.</p>
                  </div>
                )}
                <p className="mt-1 text-[11px] text-muted-foreground">Shown once. Share it privately.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Assistant grants</CardTitle>
          <CardDescription>Revoke access at any time. Revocation is immediate on their next request.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {grants.length === 0 && <p className="text-[12px] text-muted-foreground">No assistants invited yet.</p>}
          {grants.map((grant) => {
            const pages = resolvePageAccess(grant);
            const entries = Object.entries(pages) as [AdminPageKey, AdminPageMode][];
            return (
              <div key={grant.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-border px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium">{grant.email}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {grant.status === "invited" && grant.codeExpiresAt
                      ? `Invited · code expires ${new Date(grant.codeExpiresAt).toLocaleDateString()}`
                      : grant.status}
                    {grant.readOnly ? " · read-only" : ""}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {entries.map(([page, mode]) => {
                      const label = GRANTABLE_ADMIN_PAGES.find((row) => row.key === page)?.label ?? page;
                      return (
                        <Badge key={page} variant={mode === "manage" ? "info" : "muted"}>
                          {label} · {mode}
                        </Badge>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={grant.status === "active" ? "success" : grant.status === "invited" ? "warning" : "muted"}>
                    {grant.status}
                  </Badge>
                  {grant.status !== "revoked" && (
                    <Button size="sm" variant="ghost" onClick={() => revoke(grant)} loading={busy === `revoke:${grant.id}`}>
                      <Trash2 /> Revoke
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
