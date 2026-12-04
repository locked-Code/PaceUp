"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardCopy, FileText, Link2, Plus, Quote, ShieldCheck, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import type { PortfolioData } from "@/server/services/portfolio";
import { formatDate, timeAgo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { RoleBadge } from "@/components/app/status-badges";
import { TeamRecommendDialog } from "@/components/app/team-recommend-dialog";
import { CvDialog } from "@/components/app/cv-dialog";
import {
  createPortfolioShareAction,
  respondPortfolioAccessRequestAction,
  revokePortfolioShareAction,
} from "@/server/actions/portfolio";

export function PortfolioView({
  data,
  appUrl,
  ownerName,
  ownerEmail,
}: {
  data: PortfolioData;
  appUrl: string;
  ownerName: string;
  ownerEmail: string | null;
}) {
  const [cvOpen, setCvOpen] = React.useState(false);
  const router = useRouter();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [label, setLabel] = React.useState("");
  const [requiresAuth, setRequiresAuth] = React.useState(false);
  const [includeContact, setIncludeContact] = React.useState(true);
  const [expires, setExpires] = React.useState("0");
  const [hidden, setHidden] = React.useState<string[]>([]);
  const [scopeValue, setScopeValue] = React.useState("user");
  const [includeDepartures, setIncludeDepartures] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [createdUrl, setCreatedUrl] = React.useState<string | null>(null);
  const [revokeId, setRevokeId] = React.useState<string | null>(null);

  async function create() {
    setBusy("create");
    const option = data.scopeOptions.find((entry) =>
      entry.scope === "user" ? scopeValue === "user" : `${entry.scope}:${entry.scopeId}` === scopeValue
    );
    const result = await createPortfolioShareAction({
      label: label || "Portfolio link",
      scope: option?.scope ?? "user",
      scopeId: option?.scopeId ?? null,
      requiresAuth,
      includeContact,
      includeDepartures,
      expiresInDays: Number(expires) || null,
      hiddenProjectIds: hidden,
    });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const token = result.data?.token;
    if (token) {
      setCreatedUrl(`${appUrl}/p/${token}`);
      setCreateOpen(false);
      setLabel("");
      setHidden([]);
      setScopeValue("user");
      setIncludeDepartures(false);
      router.refresh();
    }
  }

  async function copy() {
    if (!createdUrl) return;
    try {
      await navigator.clipboard.writeText(createdUrl);
      toast.success("Link copied.");
    } catch {
      toast.error("Clipboard unavailable — select and copy manually.");
    }
  }

  async function revoke() {
    if (!revokeId) return;
    setBusy("revoke");
    const result = await revokePortfolioShareAction(revokeId);
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success("Share link revoked.");
      setRevokeId(null);
      router.refresh();
    }
  }

  async function respond(id: string, approve: boolean) {
    setBusy(`req-${id}`);
    const result = await respondPortfolioAccessRequestAction(id, approve);
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(result.message);
      router.refresh();
    }
  }

  const pending = data.requests.filter((r) => r.status === "pending");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold">Portfolio</h2>
          <p className="text-[12px] text-muted-foreground">
            {data.projects.length} project{data.projects.length === 1 ? "" : "s"} · {data.shares.length} share link
            {data.shares.length === 1 ? "" : "s"} · {data.recommendations.length} recommendation
            {data.recommendations.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setCvOpen(true)}>
            <FileText /> CV
          </Button>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus /> New share link
          </Button>
        </div>
      </div>

      <CvDialog open={cvOpen} onOpenChange={setCvOpen} name={ownerName} email={ownerEmail} data={data} />

      {pending.length > 0 && (
        <Card className="border-amber-500/30">
          <CardHeader>
            <CardTitle className="text-[13px]">Access requests</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {pending.map((request) => (
              <div key={request.id} className="rounded-[4px] border border-border p-3">
                <p className="text-[12px] font-medium">
                  {request.requesterName} <span className="text-muted-foreground">({request.requesterEmail})</span>
                </p>
                <p className="text-[10px] text-muted-foreground">
                  via {request.shareLabel} · {timeAgo(request.createdAt)}
                </p>
                <p className="mt-1 text-[12px]">{request.message}</p>
                <div className="mt-2 flex gap-2">
                  <Button size="sm" onClick={() => respond(request.id, true)} loading={busy === `req-${request.id}`}>
                    <ThumbsUp /> Approve
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => respond(request.id, false)} disabled={busy === `req-${request.id}`}>
                    <ThumbsDown /> Decline
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[13px]">
              <Link2 className="size-4" /> Share links
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.shares.length === 0 ? (
              <p className="text-[12px] text-muted-foreground">No share links yet. Create one to share your portfolio.</p>
            ) : (
              <ul className="space-y-2">
                {data.shares.map((share) => (
                  <li key={share.id} className="rounded-[4px] border border-border px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-[12px] font-medium">{share.label}</span>
                      <Badge variant="outline">{share.scopeLabel}</Badge>
                      {share.revokedAt ? (
                        <Badge variant="muted">Revoked</Badge>
                      ) : share.expiresAt && new Date(share.expiresAt).getTime() < Date.now() ? (
                        <Badge variant="destructive">Expired</Badge>
                      ) : (
                        <Badge variant="success">Active</Badge>
                      )}
                      {share.requiresAuth && <Badge variant="outline">Sign-in required</Badge>}
                      {share.includeContact && <Badge variant="outline">Contact shown</Badge>}
                    </div>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      …{share.tokenPreview} · {share.views} view{share.views === 1 ? "" : "s"} · created{" "}
                      {formatDate(share.createdAt, "MMM d, yyyy")}
                      {share.expiresAt ? ` · expires ${formatDate(share.expiresAt, "MMM d, yyyy")}` : ""}
                      {share.hiddenCount ? ` · ${share.hiddenCount} hidden project(s)` : ""}
                    </p>
                    {!share.revokedAt && (
                      <div className="mt-1.5 flex gap-2">
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRevokeId(share.id)}>
                          Revoke
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[10px] text-muted-foreground">
              Links are stored hashed — the full URL is displayed only right after creation.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[13px]">
              <Quote className="size-4" /> Recommendations
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.recommendations.length === 0 ? (
              <p className="text-[12px] text-muted-foreground">
                Teammates can recommend your work from your profile page.
              </p>
            ) : (
              <ul className="space-y-2">
                {data.recommendations.map((rec) => (
                  <li key={rec.id} className="rounded-[4px] border border-border px-3 py-2">
                    <p className="text-[12px]">“{rec.message}”</p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      — {rec.fromName} · {timeAgo(rec.createdAt)}
                    </p>
                    {rec.tags.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {rec.tags.map((tag) => (
                          <Badge key={tag} variant="muted">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {data.departures.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-[13px]">Access history</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {data.departures.map((event) => (
                <li key={event.id} className="rounded-[4px] border border-border px-3 py-2">
                  <p className="text-[12px] font-medium">
                    {event.action === "suspend" ? "Suspended" : "Removed"} from {event.scopeName}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {event.scope} · {formatDate(event.createdAt, "MMM d, yyyy")} · {event.reasons.join(", ")}
                  </p>
                  <p className="mt-1 text-[11px]">{event.note}</p>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[10px] text-muted-foreground">
              These events are kept on your account. Share links include them only if you enable it.
            </p>
          </CardContent>
        </Card>
      )}

      {data.teams.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-[13px]">Your teams</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {data.teams.map((team) => (
                <li key={team.id} className="flex flex-wrap items-center gap-2 rounded-[4px] border border-border px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-medium">{team.name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {team.projectTitle} · {team.memberCount} member{team.memberCount === 1 ? "" : "s"} · {team.role}
                    </p>
                  </div>
                  <TeamRecommendDialog teamId={team.id} teamName={team.name} projects={data.projects.map((p) => ({ id: p.id, title: p.title }))} />
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[10px] text-muted-foreground">
              Team portfolios are a paid feature — pick a team when creating a share link to publish one.
            </p>
          </CardContent>
        </Card>
      )}

      <div>
        <h3 className="mb-2 text-[13px] font-semibold">Projects in your portfolio</h3>
        {data.projects.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="size-5" />}
            title="No portfolio projects yet"
            description="Active and completed projects you belong to appear here automatically."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.projects.map((project) => (
              <Link
                key={project.id}
                href={`/app/projects/${project.id}`}
                className="rounded-lg border border-border bg-card p-4 transition-colors hover:bg-muted/30"
              >
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-[2px]" style={{ backgroundColor: project.accentColor }} aria-hidden />
                  <p className="min-w-0 flex-1 truncate text-[13px] font-medium">{project.title}</p>
                  <RoleBadge role={project.role} />
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">{project.description}</p>
                <p className="mt-2 text-[10px] text-muted-foreground">
                  {project.status.replace("_", " ")} · {formatDate(project.startDate, "MMM yyyy")} – {formatDate(project.endDate, "MMM yyyy")}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a share link</DialogTitle>
            <DialogDescription>
              Anyone with the link can view your portfolio (respecting the options below). Revoke it any time.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Publish as">
              <Select value={scopeValue} onValueChange={setScopeValue}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {data.scopeOptions.map((option) => {
                    const value = option.scope === "user" ? "user" : `${option.scope}:${option.scopeId}`;
                    return (
                      <SelectItem key={value} value={value} disabled={option.locked}>
                        {option.label}
                        {option.locked ? " — upgrade required" : ""}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Label">
              <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Client review — Acme" maxLength={80} />
            </Field>
            <Field label="Expiry">
              <Select value={expires} onValueChange={setExpires}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Never expires</SelectItem>
                  <SelectItem value="7">7 days</SelectItem>
                  <SelectItem value="30">30 days</SelectItem>
                  <SelectItem value="90">90 days</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <div className="space-y-2">
              <label className="flex items-start gap-2 text-[12px]">
                <input type="checkbox" checked={requiresAuth} onChange={(e) => setRequiresAuth(e.target.checked)} className="mt-0.5 accent-[var(--primary)]" />
                <span>
                  Require a PaceUp sign-in
                  <span className="block text-[10px] text-muted-foreground">
                    Visitors must be signed in; they can request access from the page.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-[12px]">
                <input type="checkbox" checked={includeContact} onChange={(e) => setIncludeContact(e.target.checked)} className="mt-0.5 accent-[var(--primary)]" />
                <span>
                  Include contact details
                  <span className="block text-[10px] text-muted-foreground">Shows your email and website to viewers.</span>
                </span>
              </label>
              {scopeValue === "user" && (
                <label className="flex items-start gap-2 text-[12px]">
                  <input type="checkbox" checked={includeDepartures} onChange={(e) => setIncludeDepartures(e.target.checked)} className="mt-0.5 accent-[var(--primary)]" />
                  <span>
                    Show access history and reasons
                    <span className="block text-[10px] text-muted-foreground">
                      Includes suspensions and removals with the recorded reason. Off by default.
                    </span>
                  </span>
                </label>
              )}
            </div>
            {scopeValue === "user" && data.projects.length > 0 && (
              <Field label="Hide projects (optional)">
                <div className="grid max-h-40 gap-1 overflow-y-auto rounded-[4px] border border-border p-2">
                  {data.projects.map((project) => (
                    <label key={project.id} className="flex items-center gap-2 text-[12px]">
                      <input
                        type="checkbox"
                        checked={hidden.includes(project.id)}
                        onChange={(e) =>
                          setHidden((prev) =>
                            e.target.checked ? [...prev, project.id] : prev.filter((id) => id !== project.id)
                          )
                        }
                        className="accent-[var(--primary)]"
                      />
                      {project.title}
                    </label>
                  ))}
                </div>
              </Field>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={busy === "create"}>
              Cancel
            </Button>
            <Button onClick={create} loading={busy === "create"}>
              Create link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(createdUrl)} onOpenChange={(open) => !open && setCreatedUrl(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Share link ready</DialogTitle>
            <DialogDescription>This is the only time the full link is shown. Copy it now.</DialogDescription>
          </DialogHeader>
          <div className="rounded-[4px] border border-border bg-muted/30 p-2.5 font-mono text-[11px] break-all">
            {createdUrl}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreatedUrl(null)}>
              Done
            </Button>
            <Button onClick={copy}>
              <ClipboardCopy /> Copy link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(revokeId)} onOpenChange={(open) => !open && setRevokeId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Revoke this share link?</DialogTitle>
            <DialogDescription>Anyone using the link will lose access immediately.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevokeId(null)} disabled={busy === "revoke"}>
              Keep link
            </Button>
            <Button variant="destructive" onClick={revoke} loading={busy === "revoke"}>
              Revoke
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
