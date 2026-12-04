"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  BadgeCheck,
  Building2,
  Download,
  Globe2,
  GraduationCap,
  KeyRound,
  Layers,
  MailPlus,
  Printer,
  QrCode,
  Settings2,
  Shuffle,
  Sparkles,
  Users,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import type { InstitutionDashboard } from "@/server/services/institutions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Stat } from "@/components/ui/empty-state";
import { LogoPicker } from "@/components/app/logo-picker";
import { WorldMap } from "@/components/app/world-map";
import type { GeographySummary } from "@/lib/geography";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/utils";
import { InsightPanel } from "@/components/app/insight-panel";
import { useCurrency } from "@/lib/currency-context";
import {
  acceptInstitutionInviteAction,
  approveMemberAction,
  assignCohortAction,
  awardBadgeAction,
  createCohortAction,
  createInstitutionAction,
  declineMemberAction,
  deleteCohortAction,
  inviteInstitutionMembersAction,
  randomGroupAction,
  revokeInviteAction,
  setMemberGroupAction,
  setMemberKindAction,
  updateInstitutionSettingsAction,
} from "@/server/actions/institutions";
import { rotateOrganizationJoinCodeAction } from "@/server/actions/organizations";
import { runAiAction } from "@/server/actions/ai";

function monthlyCents(students: number) {
  const blocks = Math.ceil(Math.max(0, students - 500) / 500);
  return 39_900 + blocks * 9_900;
}

export function InstitutionView({
  dashboard,
  geography,
  selfCountry,
}: {
  dashboard: InstitutionDashboard | null;
  geography?: GeographySummary | null;
  selfCountry?: string | null;
}) {
  if (!dashboard) return <CreateInstitution />;
  return <Console dashboard={dashboard} geography={geography ?? null} selfCountry={selfCountry ?? null} />;
}

function CreateInstitution() {
  const router = useRouter();
  const { format } = useCurrency();
  const [name, setName] = React.useState("");
  const [students, setStudents] = React.useState(500);
  const [domain, setDomain] = React.useState("");
  const [matricules, setMatricules] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function create() {
    setBusy(true);
    const res = await createInstitutionAction({
      name,
      studentLimit: students,
      verifiedDomain: domain || null,
      matricules: matricules
        .split(/[\n,]/)
        .map((value) => value.trim())
        .filter(Boolean),
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(res.message);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="space-y-1.5">
        <div className="label-caps">Institution plan</div>
        <h1 className="page-title">Create an institution workspace</h1>
        <p className="page-subtitle">
          Cohorts, bulk email invitations, join approvals, random group assignment and supervision live here. The
          institution plan is separate from personal and organization plans.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="size-4" /> Institution details
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="inst-name">Institution name</Label>
            <Input id="inst-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. University of Buea" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="inst-students">Student seats</Label>
              <Input
                id="inst-students"
                type="number"
                min={1}
                max={50000}
                value={students}
                onChange={(event) => setStudents(Math.max(1, Number(event.target.value) || 1))}
              />
              <p className="text-[11px] text-muted-foreground">
                {format(monthlyCents(students))}/mo · 50 lecturers, 50 GB and 5,000 AI requests included
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inst-domain">Email domain (optional)</Label>
              <Input id="inst-domain" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="university.edu" />
              <p className="text-[11px] text-muted-foreground">When set, joiners need this domain or a registered matricule.</p>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inst-matricules">Matricules (optional, one per line)</Label>
            <textarea
              id="inst-matricules"
              className="min-h-20 w-full rounded-[4px] border border-input bg-background px-2 py-1.5 text-[13px]"
              value={matricules}
              onChange={(event) => setMatricules(event.target.value)}
              placeholder={"UBa2024001\nUBa2024002"}
            />
          </div>
          <Button onClick={create} loading={busy} disabled={name.trim().length < 2}>
            Create institution
          </Button>
          <p className="text-[11px] text-muted-foreground">
            Billing is not charged here. The plan stays pending until it is activated from Billing.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

type Tab = "members" | "geography" | "cohorts" | "invites" | "projects" | "settings";

function Console({
  dashboard,
  geography,
  selfCountry,
}: {
  dashboard: InstitutionDashboard;
  geography: GeographySummary | null;
  selfCountry: string | null;
}) {
  const router = useRouter();
  const { format } = useCurrency();
  const { org } = dashboard;
  const [tab, setTab] = React.useState<Tab>("members");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [code, setCode] = React.useState<string | null>(null);
  const [codeExpiry, setCodeExpiry] = React.useState<string | null>(null);
  const [inviteLetter, setInviteLetter] = React.useState("");
  const [letterBusy, setLetterBusy] = React.useState(false);
  const [cardBusy, setCardBusy] = React.useState<"png" | "pdf" | null>(null);

  async function run(key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    setBusy(key);
    const res = await fn();
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error ?? "Something went wrong.");
      return false;
    }
    toast.success(res.message ?? "Saved.");
    router.refresh();
    return true;
  }

  async function rotateCode() {
    setBusy("code");
    const res = await rotateOrganizationJoinCodeAction(org.id);
    setBusy(null);
    if (!res.ok || !res.data) {
      toast.error(res.ok ? "Could not create a code." : res.error);
      return;
    }
    setCode(res.data.code);
    setCodeExpiry(res.data.expiresAt);
    toast.success("Join code created. Copy it now — it is not shown again.");
  }

  function cardSrc() {
    if (!code) return "";
    const expires = codeExpiry ? `&expires=${encodeURIComponent(codeExpiry)}` : "";
    return `/api/institutions/${org.id}/invite-card?code=${code}${expires}`;
  }

  async function downloadCard(kind: "png" | "pdf") {
    if (!code) return;
    setCardBusy(kind);
    try {
      const response = await fetch(cardSrc());
      if (!response.ok) throw new Error("The card could not be generated.");
      const svgText = await response.text();
      const url = URL.createObjectURL(new Blob([svgText], { type: "image/svg+xml" }));
      const image = new Image();
      image.decoding = "async";
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("The card image could not be rendered."));
        image.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = 1440;
      canvas.height = 2000;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Your browser could not rasterize the card.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      if (kind === "png") {
        canvas.toBlob((blob) => {
          if (!blob) {
            toast.error("The PNG could not be created.");
            return;
          }
          const href = URL.createObjectURL(blob);
          const anchor = document.createElement("a");
          anchor.href = href;
          anchor.download = `${org.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-invite.png`;
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          URL.revokeObjectURL(href);
          toast.success("Invite card downloaded.");
        }, "image/png");
      } else {
        const dataUrl = canvas.toDataURL("image/png");
        const win = window.open("", "_blank");
        if (!win) {
          toast.error("Allow pop-ups to save the PDF.");
          return;
        }
        win.document.write(
          `<!doctype html><html><head><title>${org.name} invite</title><style>@page{size:A4;margin:12mm}body{margin:0;display:flex;align-items:flex-start;justify-content:center}img{width:100%;height:auto;max-width:190mm}</style></head><body><img src="${dataUrl}" alt="Invite card"/><script>window.onload=function(){window.print();}<\/script></body></html>`
        );
        win.document.close();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The card could not be created.");
    } finally {
      setCardBusy(null);
    }
  }

  async function writeInvite() {
    if (!code) return;
    setLetterBusy(true);
    const expiresLabel = codeExpiry ? new Date(codeExpiry).toLocaleDateString() : "in seven days";
    const result = await runAiAction("invite_letter", {
      prompt: [
        `Institution: ${org.name}`,
        `Join code: ${code}`,
        `Expires: ${expiresLabel}`,
        `Link: ${window.location.origin}/app/organization?code=${code}`,
        "Audience: students and lecturers invited to join the institution's workspace on PaceUp.",
        "Mention that a lecturer or administrator may need to approve the request.",
      ].join("\n"),
    });
    setLetterBusy(false);
    if (!result.ok || !result.data) {
      toast.error(result.ok ? "The assistant returned no text." : result.error);
      return;
    }
    setInviteLetter(result.data.text);
    toast.success("Invitation drafted — review and edit it before sending.");
  }

  const students = dashboard.members.filter((row) => row.kind === "student");
  const pending = dashboard.members.filter((row) => row.status === "invited");
  const groupsByCohort = new Map<string, typeof dashboard.groups>();
  for (const group of dashboard.groups) {
    const list = groupsByCohort.get(group.cohortId) ?? [];
    list.push(group);
    groupsByCohort.set(group.cohortId, list);
  }

  const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "members", label: `Members${pending.length ? ` (${pending.length})` : ""}`, icon: <Users className="size-3.5" /> },
    ...(dashboard.isManager && geography
      ? [{ id: "geography" as const, label: "Geography", icon: <Globe2 className="size-3.5" /> }]
      : []),
    { id: "cohorts", label: "Cohorts & groups", icon: <Layers className="size-3.5" /> },
    { id: "invites", label: "Invitations", icon: <MailPlus className="size-3.5" /> },
    { id: "projects", label: "Projects", icon: <GraduationCap className="size-3.5" /> },
    { id: "settings", label: "Settings", icon: <Settings2 className="size-3.5" /> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="label-caps">{org.plan === "institution" ? "Institution" : "Workspace"}</div>
          <h1 className="page-title flex items-center gap-2">
            {org.logoDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={org.logoDataUrl} alt="" className="size-8 rounded-md border border-border object-cover" />
            )}
            {org.name}
          </h1>
          <p className="page-subtitle">
            Students, lecturers, cohorts and supervision. Join policy:{" "}
            <strong>{org.joinPolicy === "auto" ? "automatic" : "lecturer approval"}</strong>.
          </p>
        </div>
        <Badge variant={org.status === "active" ? "success" : "warning"}>Plan {org.status}</Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Students" value={`${dashboard.students}/${dashboard.studentLimit}`} hint="Active students" />
        <Stat label="Lecturers" value={`${dashboard.lecturers}/${dashboard.lecturerLimit}`} hint="Active lecturers" />
        <Stat label="Pending" value={pending.length} hint="Join requests and invites" tone={pending.length ? "warning" : "default"} />
        <Stat label="Plan price" value={`${format(dashboard.monthlyCents)}/mo`} hint="Before tax · annual = 10 months" />
      </div>

      {(dashboard.isManager || dashboard.isLecturer) && (
        <InsightPanel kind="institution" title="AI institution insights (advisory)" />
      )}

      <div className="flex flex-wrap gap-1 border-b border-border pb-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[12px] ${
              tab === item.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            {item.icon} {item.label}
          </button>
        ))}
      </div>

      {tab === "members" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="size-4" /> Join code & QR
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-[12px] text-muted-foreground">
                Students open Organization and enter the code, or scan the QR. Codes expire after 7 days and seat
                limits apply.{" "}
                {dashboard.code ? `Current code ends ${formatDate(dashboard.code.expiresAt)} (${dashboard.code.code}).` : "No active code."}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={rotateCode} loading={busy === "code"}>
                  <QrCode /> Create new code
                </Button>
                {code && (
                  <>
                    <code className="rounded-[4px] border border-border bg-muted px-2 py-1 text-[13px] font-semibold tracking-widest">
                      {code}
                    </code>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void navigator.clipboard.writeText(code);
                        toast.success("Code copied.");
                      }}
                    >
                      Copy
                    </Button>
                  </>
                )}
              </div>
              {code && (
                <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
                  <img
                    src={cardSrc()}
                    alt={`Invite card for ${org.name}`}
                    width={180}
                    height={250}
                    className="w-full rounded-md border border-border bg-white"
                  />
                  <div className="space-y-2">
                    <p className="text-[11px] text-muted-foreground">
                      Shareable card: the QR opens PaceUp with this code, the institution logo or initials sit in the
                      centre and the code is printed under it. The code stops working after {codeExpiry ? formatDate(codeExpiry) : "seven days"}.
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => downloadCard("png")} loading={cardBusy === "png"} disabled={cardBusy === "pdf"}>
                        <Download /> PNG
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadCard("pdf")} loading={cardBusy === "pdf"} disabled={cardBusy === "png"}>
                        <Printer /> Print / PDF
                      </Button>
                      <Button size="sm" variant={inviteLetter ? "outline" : "default"} onClick={writeInvite} loading={letterBusy} disabled={letterBusy}>
                        <Sparkles /> Write invitation
                      </Button>
                    </div>
                    {inviteLetter && (
                      <div className="space-y-2">
                        <textarea
                          className="min-h-32 w-full rounded-[4px] border border-input bg-background px-2 py-1.5 text-[12px]"
                          value={inviteLetter}
                          onChange={(event) => setInviteLetter(event.target.value)}
                        />
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              void navigator.clipboard.writeText(inviteLetter);
                              toast.success("Invitation copied.");
                            }}
                          >
                            Copy invitation
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setInviteLetter("")}>
                            Clear
                          </Button>
                        </div>
                        <p className="text-[10px] text-muted-foreground">
                          AI draft only — check every date, link and detail before you send it.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
              {code && codeExpiry && <p className="text-[11px] text-muted-foreground">New code expires {formatDate(codeExpiry)}.</p>}
            </CardContent>
          </Card>

          {pending.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BadgeCheck className="size-4" /> Waiting for approval
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {pending.map((row) => (
                  <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium">{row.name}</p>
                      <p className="text-[11px] text-muted-foreground">{row.email}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="success"
                        disabled={busy === `approve-${row.id}`}
                        onClick={() => run(`approve-${row.id}`, () => approveMemberAction(org.id, row.id))}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy === `decline-${row.id}`}
                        onClick={() => run(`decline-${row.id}`, () => declineMemberAction(org.id, row.id))}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>People ({dashboard.members.filter((row) => row.status === "active").length})</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Cohort</TableHead>
                    <TableHead>Group</TableHead>
                    <TableHead>Badges</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dashboard.members
                    .filter((row) => row.status === "active")
                    .map((row) => {
                      const cohortGroups = row.cohortId ? groupsByCohort.get(row.cohortId) ?? [] : [];
                      return (
                        <TableRow key={row.id}>
                          <TableCell>
                            <p className="text-[12px] font-medium">{row.name}</p>
                            <p className="text-[11px] text-muted-foreground">{row.email}</p>
                          </TableCell>
                          <TableCell>
                            {dashboard.isManager && row.userId !== org.ownerId ? (
                              <select
                                className="h-8 rounded-[4px] border border-input bg-background px-1.5 text-[12px]"
                                value={row.kind}
                                onChange={(event) =>
                                  run(`kind-${row.id}`, () =>
                                    setMemberKindAction(org.id, row.id, {
                                      kind: event.target.value,
                                      cohortId: event.target.value === "student" ? row.cohortId ?? null : null,
                                    })
                                  )
                                }
                              >
                                <option value="student">Student</option>
                                <option value="lecturer">Lecturer</option>
                                <option value="staff">Staff</option>
                              </select>
                            ) : (
                              <Badge variant={row.kind === "lecturer" ? "violet" : row.kind === "staff" ? "info" : "muted"}>
                                {row.kind}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-[12px]">{row.cohortName ?? "—"}</TableCell>
                          <TableCell>
                            {row.kind === "student" && row.cohortId && dashboard.isLecturer ? (
                              <select
                                className="h-8 max-w-40 rounded-[4px] border border-input bg-background px-1.5 text-[12px]"
                                value={row.groupId ?? ""}
                                onChange={(event) =>
                                  run(`group-${row.id}`, () =>
                                    setMemberGroupAction(org.id, row.id, event.target.value || null)
                                  )
                                }
                              >
                                <option value="">Ungrouped</option>
                                {cohortGroups.map((group) => (
                                  <option key={group.id} value={group.id}>
                                    {group.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-[12px]">{row.groupName ?? "—"}</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {(row.badges ?? []).slice(-3).map((badge) => (
                                <Badge key={`${badge.label}-${badge.awardedAt}`} variant="success">
                                  {badge.label}
                                </Badge>
                              ))}
                              {!row.badges?.length && <span className="text-[11px] text-muted-foreground">—</span>}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            {dashboard.isLecturer && row.userId !== org.ownerId && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy === `badge-${row.id}`}
                                onClick={() => {
                                  const label = window.prompt(`Badge name for ${row.name}`);
                                  if (!label) return;
                                  const note = window.prompt("Optional note (visible to the student)") ?? undefined;
                                  void run(`badge-${row.id}`, () => awardBadgeAction(org.id, row.id, { label, note }));
                                }}
                              >
                                <Award /> Badge
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                </TableBody>
              </Table>
              {students.length === 0 && (
                <p className="p-4 text-[12px] text-muted-foreground">No active students yet. Send invitations from the Invitations tab.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "geography" && geography && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe2 className="size-4" /> Where your students and lecturers are
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-[12px] text-muted-foreground">
              Country-level aggregates from member profiles, refreshed every minute. No addresses or individual
              locations are shown.
            </p>
            <WorldMap
              summary={geography}
              height={380}
              selfCountry={selfCountry}
              emptyHint="Members appear once they pick a country in settings or onboarding."
            />
          </CardContent>
        </Card>
      )}

      {tab === "cohorts" && <CohortsTab dashboard={dashboard} run={run} busy={busy} />}
      {tab === "invites" && <InvitesTab dashboard={dashboard} run={run} busy={busy} />}
      {tab === "projects" && <ProjectsTab dashboard={dashboard} run={run} busy={busy} />}
      {tab === "settings" && <SettingsTab dashboard={dashboard} run={run} busy={busy} />}
    </div>
  );
}

type Run = (key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => Promise<boolean>;

function CohortsTab({ dashboard, run, busy }: { dashboard: InstitutionDashboard; run: Run; busy: string | null }) {
  const { org } = dashboard;
  const [name, setName] = React.useState("");
  const [term, setTerm] = React.useState("");
  const [size, setSize] = React.useState<Record<string, number>>({});
  const [assign, setAssign] = React.useState<Record<string, { projectId: string }>>({});

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Layers className="size-4" /> New cohort
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1 space-y-1">
            <Label htmlFor="cohort-name">Cohort name</Label>
            <Input id="cohort-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. CSC 401 — Group projects" />
          </div>
          <div className="w-36 space-y-1">
            <Label htmlFor="cohort-term">Term</Label>
            <Input id="cohort-term" value={term} onChange={(event) => setTerm(event.target.value)} placeholder="2026/1" />
          </div>
          <Button
            disabled={name.trim().length < 2 || busy === "cohort"}
            onClick={() => run("cohort", () => createCohortAction(org.id, { name, term: term || undefined }))}
          >
            Create cohort
          </Button>
        </CardContent>
      </Card>

      {dashboard.cohorts.length === 0 && (
        <p className="text-[12px] text-muted-foreground">No cohorts yet. Create one, invite students, then group them randomly.</p>
      )}

      {dashboard.cohorts.map((cohort) => {
        const cohortStudents = dashboard.members.filter((row) => row.cohortId === cohort.id && row.status === "active" && row.kind === "student");
        const groups = dashboard.groups.filter((group) => group.cohortId === cohort.id);
        const ungrouped = cohortStudents.filter((row) => !row.groupId);
        const projectId = assign[cohort.id]?.projectId ?? "";
        return (
          <Card key={cohort.id}>
            <CardHeader className="flex-row items-start justify-between space-y-0">
              <div>
                <CardTitle>{cohort.name}</CardTitle>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {cohort.term ? `${cohort.term} · ` : ""}
                  {cohortStudents.length} students · {groups.length} groups · {ungrouped.length} ungrouped
                </p>
              </div>
              {dashboard.isManager && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy === `del-${cohort.id}`}
                  onClick={() => {
                    if (window.confirm(`Delete ${cohort.name}? Students keep their accounts and become ungrouped.`)) {
                      void run(`del-${cohort.id}`, () => deleteCohortAction(org.id, cohort.id));
                    }
                  }}
                >
                  Delete
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-end gap-2 rounded-[4px] border border-border bg-muted/30 p-2.5">
                <div className="w-28 space-y-1">
                  <Label>Group size</Label>
                  <Input
                    type="number"
                    min={2}
                    max={50}
                    value={size[cohort.id] ?? 4}
                    onChange={(event) => setSize((current) => ({ ...current, [cohort.id]: Number(event.target.value) || 2 }))}
                  />
                </div>
                <Button
                  size="sm"
                  disabled={busy === `fill-${cohort.id}` || cohortStudents.length === 0}
                  onClick={() =>
                    run(`fill-${cohort.id}`, () => randomGroupAction(org.id, cohort.id, { size: size[cohort.id] ?? 4, mode: "fill" }))
                  }
                >
                  <Shuffle /> Group ungrouped randomly
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy === `all-${cohort.id}` || cohortStudents.length === 0}
                  onClick={() => {
                    if (!window.confirm("Regroup every student? Existing groups in this cohort are replaced with a fresh random split.")) return;
                    void run(`all-${cohort.id}`, () => randomGroupAction(org.id, cohort.id, { size: size[cohort.id] ?? 4, mode: "all" }));
                  }}
                >
                  Regroup everyone
                </Button>
                <span className="text-[11px] text-muted-foreground">
                  Groups are shuffled with a secure RNG — never alphabetical. Leftovers stay ungrouped for manual placement.
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {groups.map((group) => {
                  const members = cohortStudents.filter((row) => row.groupId === group.id);
                  return (
                    <div key={group.id} className="rounded-[4px] border border-border p-2.5">
                      <p className="text-[12px] font-semibold">{group.name}</p>
                      <p className="text-[11px] text-muted-foreground">{members.length} students</p>
                      <ul className="mt-1 space-y-0.5">
                        {members.map((member) => (
                          <li key={member.id} className="text-[11px]">
                            {member.name}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
                {ungrouped.length > 0 && (
                  <div className="rounded-[4px] border border-dashed border-border p-2.5">
                    <p className="text-[12px] font-semibold">Ungrouped</p>
                    <ul className="mt-1 max-h-32 space-y-0.5 overflow-auto">
                      {ungrouped.map((member) => (
                        <li key={member.id} className="text-[11px]">
                          {member.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {dashboard.isLecturer && dashboard.projects.length > 0 && (
                <div className="flex flex-wrap items-end gap-2 rounded-[4px] border border-border p-2.5">
                  <div className="min-w-48 flex-1 space-y-1">
                    <Label>Assign every student in this cohort to a project</Label>
                    <select
                      className="h-9 w-full rounded-[4px] border border-input bg-background px-2 text-[13px]"
                      value={projectId}
                      onChange={(event) =>
                        setAssign((current) => ({ ...current, [cohort.id]: { projectId: event.target.value } }))
                      }
                    >
                      <option value="">Choose a project you manage</option>
                      {dashboard.projects.map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    size="sm"
                    disabled={!projectId || busy === `assign-${cohort.id}`}
                    onClick={() =>
                      run(`assign-${cohort.id}`, () => assignCohortAction(org.id, { projectId, cohortId: cohort.id }))
                    }
                  >
                    <Users /> Assign cohort
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function InvitesTab({ dashboard, run, busy }: { dashboard: InstitutionDashboard; run: Run; busy: string | null }) {
  const { org } = dashboard;
  const [emails, setEmails] = React.useState("");
  const [kind, setKind] = React.useState<"student" | "lecturer">("student");
  const [cohortId, setCohortId] = React.useState("");

  async function send() {
    const list = emails
      .split(/[\n,;]/)
      .map((value) => value.trim())
      .filter(Boolean);
    if (!list.length) {
      toast.error("Add at least one email address.");
      return;
    }
    const done = await run("invite", () =>
      inviteInstitutionMembersAction(org.id, { emails: list, kind, cohortId: cohortId || null })
    );
    if (done) setEmails("");
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MailPlus className="size-4" /> Bulk email invitations
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="invite-kind">Invite as</Label>
              <select
                id="invite-kind"
                className="h-9 w-full rounded-[4px] border border-input bg-background px-2 text-[13px]"
                value={kind}
                onChange={(event) => setKind(event.target.value as "student" | "lecturer")}
              >
                <option value="student">Student</option>
                <option value="lecturer">Lecturer</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-cohort">Add to cohort (optional)</Label>
              <select
                id="invite-cohort"
                className="h-9 w-full rounded-[4px] border border-input bg-background px-2 text-[13px]"
                value={cohortId}
                onChange={(event) => setCohortId(event.target.value)}
              >
                <option value="">No cohort</option>
                {dashboard.cohorts.map((cohort) => (
                  <option key={cohort.id} value={cohort.id}>
                    {cohort.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="invite-emails">Email addresses (one per line or comma separated)</Label>
            <textarea
              id="invite-emails"
              className="min-h-28 w-full rounded-[4px] border border-input bg-background px-2 py-1.5 text-[13px]"
              value={emails}
              onChange={(event) => setEmails(event.target.value)}
              placeholder={"student1@example.com\nstudent2@example.com"}
            />
            <p className="text-[11px] text-muted-foreground">
              Each invitation is single-use, expires in 14 days and only works for the invited email address. Seats are
              counted against the {kind} limit.
            </p>
          </div>
          <Button onClick={send} loading={busy === "invite"} disabled={!emails.trim()}>
            Send invitations
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pending invitations ({dashboard.invites.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {dashboard.invites.length === 0 && <p className="text-[12px] text-muted-foreground">No pending invitations.</p>}
          {dashboard.invites.map((invite) => (
            <div key={invite.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border px-3 py-2">
              <div>
                <p className="text-[12px] font-medium">{invite.email}</p>
                <p className="text-[11px] text-muted-foreground">
                  {invite.kind} · expires {formatDate(invite.expiresAt)}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={busy === `revoke-${invite.id}`}
                onClick={() => run(`revoke-${invite.id}`, () => revokeInviteAction(org.id, invite.id))}
              >
                <UserX /> Revoke
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function ProjectsTab({ dashboard, run, busy }: { dashboard: InstitutionDashboard; run: Run; busy: string | null }) {
  const { org } = dashboard;
  const [projectId, setProjectId] = React.useState("");
  const [cohortId, setCohortId] = React.useState("");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <GraduationCap className="size-4" /> Assign a cohort to a project
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-[12px] text-muted-foreground">
          Students are added once as contributors and get notified. You need manager or lead rights on the project.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Project</Label>
            <select
              className="h-9 w-full rounded-[4px] border border-input bg-background px-2 text-[13px]"
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
            >
              <option value="">Choose a project</option>
              {dashboard.projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.title}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Cohort</Label>
            <select
              className="h-9 w-full rounded-[4px] border border-input bg-background px-2 text-[13px]"
              value={cohortId}
              onChange={(event) => setCohortId(event.target.value)}
            >
              <option value="">Choose a cohort</option>
              {dashboard.cohorts.map((cohort) => (
                <option key={cohort.id} value={cohort.id}>
                  {cohort.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Button
          disabled={!projectId || !cohortId || busy === "assign"}
          onClick={() => run("assign", () => assignCohortAction(org.id, { projectId, cohortId }))}
        >
          Assign students
        </Button>
        {dashboard.projects.length === 0 && (
          <p className="text-[11px] text-muted-foreground">
            You have no projects yet. Create one under Projects, then come back to assign the cohort.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function SettingsTab({ dashboard, run, busy }: { dashboard: InstitutionDashboard; run: Run; busy: string | null }) {
  const { format } = useCurrency();
  const { org } = dashboard;
  const [name, setName] = React.useState(org.name);
  const [domain, setDomain] = React.useState(org.verifiedDomain ?? "");
  const [matricules, setMatricules] = React.useState((org.matricules ?? []).join("\n"));
  const [policy, setPolicy] = React.useState(org.joinPolicy ?? "approval");
  const [studentLimit, setStudentLimit] = React.useState(org.studentLimit ?? 500);
  const [logo, setLogo] = React.useState<string | null>(org.logoDataUrl ?? null);

  if (!dashboard.isManager) {
    return (
      <Card>
        <CardContent className="p-4 text-[12px] text-muted-foreground">
          Only the institution owner or an admin can change these settings.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Settings2 className="size-4" /> Institution settings
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <LogoPicker value={logo} onChange={setLogo} label="Institution logo" />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="set-name">Name</Label>
            <Input id="set-name" value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="set-domain">Verified email domain</Label>
            <Input id="set-domain" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="university.edu" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="set-policy">Join policy</Label>
            <select
              id="set-policy"
              className="h-9 w-full rounded-[4px] border border-input bg-background px-2 text-[13px]"
              value={policy}
              onChange={(event) => setPolicy(event.target.value as "auto" | "approval")}
            >
              <option value="approval">Lecturer approval</option>
              <option value="auto">Automatic (code joins immediately)</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="set-limit">Student limit</Label>
            <Input
              id="set-limit"
              type="number"
              min={1}
              max={50000}
              value={studentLimit}
              onChange={(event) => setStudentLimit(Math.max(1, Number(event.target.value) || 1))}
            />
            <p className="text-[11px] text-muted-foreground">New price: {format(monthlyCents(studentLimit))}/mo</p>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="set-matricules">Matricules (one per line)</Label>
          <textarea
            id="set-matricules"
            className="min-h-24 w-full rounded-[4px] border border-input bg-background px-2 py-1.5 text-[13px]"
            value={matricules}
            onChange={(event) => setMatricules(event.target.value)}
          />
        </div>
        <Button
          loading={busy === "settings"}
          onClick={() =>
            run("settings", () =>
              updateInstitutionSettingsAction(org.id, {
                name,
                verifiedDomain: domain || null,
                joinPolicy: policy,
                studentLimit,
                matricules: matricules
                  .split(/[\n,]/)
                  .map((value) => value.trim())
                  .filter(Boolean),
                logoDataUrl: logo,
              })
            )
          }
        >
          Save settings
        </Button>
      </CardContent>
    </Card>
  );
}

export function AcceptInviteButton({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      loading={busy}
      onClick={async () => {
        setBusy(true);
        const res = await acceptInstitutionInviteAction(token);
        setBusy(false);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(res.message);
        router.push("/app/institution");
        router.refresh();
      }}
    >
      Accept invitation
    </Button>
  );
}
