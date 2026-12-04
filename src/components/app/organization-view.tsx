"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Building2, CreditCard, Crown, Globe2, KeyRound, QrCode, ShieldCheck, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import type { OrganizationDashboard, OrgQuote } from "@/server/services/organizations";
import type { OrganizationPricing } from "@/lib/types";
import type { CheckoutQuote } from "@/server/services/billing";
import { formatDate, formatDateTime } from "@/lib/utils";
import { useCurrency } from "@/lib/currency-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { RemovalDialog } from "@/components/app/removal-dialog";
import { LogoPicker } from "@/components/app/logo-picker";
import { WorldMap } from "@/components/app/world-map";
import type { GeographySummary } from "@/lib/geography";
import type { MentorshipOverview } from "@/server/services/mentorship";
import { MentorshipPanel } from "@/components/app/mentorship-panel";
import { InsightPanel } from "@/components/app/insight-panel";
import {
  createOrganizationAction,
  joinOrganizationAction,
  previewOrganizationJoinAction,
  quoteOrganizationAction,
  removeOrganizationMemberAction,
  rotateOrganizationJoinCodeAction,
  setOrganizationMemberRoleAction,
  updateOrganizationConfigAction,
  updateOrganizationProfileAction,
} from "@/server/actions/organizations";
import { quoteCheckoutAction, startOrganizationCheckoutAction } from "@/server/actions/billing";

type Config = { seats: number; projects: number; storageGb: number; aiPerMonth: number };

const defaultConfig: Config = { seats: 5, projects: 500, storageGb: 5, aiPerMonth: 500 };

export function OrganizationView({
  dashboard,
  pricing,
  initialCode,
  userId,
  geography,
  selfCountry,
  mentorship,
}: {
  dashboard: OrganizationDashboard | null;
  pricing: OrganizationPricing | null;
  initialCode: string;
  userId: string;
  geography?: GeographySummary | null;
  selfCountry?: string | null;
  mentorship?: MentorshipOverview | null;
}) {
  if (!pricing) {
    return (
      <Alert variant="warning">
        <ShieldCheck />
        <span>Organization pricing is not configured yet. Ask the platform administrator to enable it.</span>
      </Alert>
    );
  }
  if (!dashboard) return <CreateOrJoin pricing={pricing} initialCode={initialCode} />;
  return (
    <Dashboard
      dashboard={dashboard}
      initialCode={initialCode}
      userId={userId}
      geography={geography ?? null}
      selfCountry={selfCountry ?? null}
      mentorship={mentorship ?? { rows: [], canManage: false }}
    />
  );
}

function CreateOrJoin({ pricing, initialCode }: { pricing: OrganizationPricing; initialCode: string }) {
  const router = useRouter();
  const { format } = useCurrency();
  const [tab, setTab] = React.useState<"create" | "join">(initialCode ? "join" : "create");
  const [name, setName] = React.useState("");
  const [config, setConfig] = React.useState<Config>(defaultConfig);
  const [quote, setQuote] = React.useState<OrgQuote | null>(null);
  const [domain, setDomain] = React.useState("");
  const [matricules, setMatricules] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [code, setCode] = React.useState(initialCode);
  const [matricule, setMatricule] = React.useState("");
  const [preview, setPreview] = React.useState<string | null>(null);

  async function estimate(next: Config) {
    setConfig(next);
    setBusy("quote");
    const res = await quoteOrganizationAction(next);
    setBusy(null);
    if (res.ok && res.data) setQuote(res.data as OrgQuote);
  }

  React.useEffect(() => {
    void estimate(defaultConfig);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function create() {
    setBusy("create");
    const res = await createOrganizationAction({
      name,
      ...config,
      verifiedDomain: domain || null,
      matricules: matricules
        .split(/[\n,]/)
        .map((value) => value.trim())
        .filter(Boolean),
    });
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(res.message);
    router.refresh();
  }

  async function checkCode() {
    if (!/^[A-Z0-9]{8}$/.test(code)) {
      toast.error("Enter the 8-character code.");
      return;
    }
    setBusy("preview");
    const res = await previewOrganizationJoinAction(code);
    setBusy(null);
    if (!res.ok || !res.data) {
      setPreview(null);
      toast.error(res.ok ? "Code not found." : res.error);
      return;
    }
    setPreview(`${res.data.name} · ${res.data.memberCount} member${res.data.memberCount === 1 ? "" : "s"}`);
  }

  async function join() {
    setBusy("join");
    const res = await joinOrganizationAction(code, matricule || undefined);
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(res.message);
    if (res.message?.includes("Request sent")) {
      setPreview(null);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="label-caps">Organization</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Run your whole organization on PaceUp</h1>
        <p className="mt-1 max-w-2xl text-[13px] text-muted-foreground">
          Pay per seat with volume discounts, share storage and AI across the team, and join only with a rotating QR or
          8-character code. You can also join an organization you were invited to.
        </p>
      </div>

      <div className="flex w-fit rounded-[4px] border border-border bg-card p-0.5">
        {(["create", "join"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={cn(
              "h-8 rounded-[3px] px-3 text-[12px] font-medium capitalize",
              tab === value ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
            aria-pressed={tab === value}
          >
            {value === "create" ? "Create an organization" : "Join with a code"}
          </button>
        ))}
      </div>

      {tab === "create" ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[14px]"><Building2 className="size-4" /> Configure your plan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="org-name">Organization name</Label>
              <Input id="org-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Northwind Studio" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <NumberField label="Seats" value={config.seats} min={1} onChange={(value) => estimate({ ...config, seats: value })} />
              <NumberField label="Projects" value={config.projects} min={1} onChange={(value) => estimate({ ...config, projects: value })} />
              <NumberField label="Storage (GB)" value={config.storageGb} min={0} onChange={(value) => estimate({ ...config, storageGb: value })} />
              <NumberField label="AI requests / month" value={config.aiPerMonth} min={0} onChange={(value) => estimate({ ...config, aiPerMonth: value })} />
            </div>
            <div className="rounded-md border border-border bg-muted/30 p-3 text-[12px]">
              {quote ? (
                <div className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>Monthly base price</span>
                    <span>{format(quote.monthlyCents)}</span>
                  </div>
                  {quote.discountPct > 0 && (
                    <p className="text-emerald-600 dark:text-emerald-400">{quote.discountPct}% volume discount applied</p>
                  )}
                  <p className="text-[11px] text-muted-foreground">
                    Included: {pricing.includedSeats} seats, {pricing.includedProjects} projects,{" "}
                    {Math.round(pricing.includedStorageMb / 1024)} GB, {pricing.includedAi} AI. The processing fee is added at
                    checkout, and the minimum viable price for this configuration is {format(quote.floorCents)}.
                  </p>
                  {quote.belowFloor && <p className="text-destructive">This configuration is below the minimum viable price.</p>}
                </div>
              ) : (
                <p className="text-muted-foreground">{busy === "quote" ? "Calculating…" : "Set your limits to see the price."}</p>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="org-domain">Email domain (optional)</Label>
                <Input id="org-domain" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="company.com" />
                <p className="text-[11px] text-muted-foreground">Members with this domain can join with the code.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="org-matricules">Matricules (optional)</Label>
                <textarea
                  id="org-matricules"
                  value={matricules}
                  onChange={(event) => setMatricules(event.target.value)}
                  rows={3}
                  placeholder="One per line or comma-separated"
                  className="w-full rounded-[4px] border border-input bg-background px-3 py-2 text-[12px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>
            <Button onClick={create} loading={busy === "create"} disabled={name.trim().length < 2 || !quote || quote.belowFloor}>
              <Building2 /> Create and continue to payment
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[14px]"><KeyRound className="size-4" /> Join an organization</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <div className="space-y-1.5">
                <Label htmlFor="join-code">8-character code</Label>
                <Input
                  id="join-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
                  placeholder="ABCD2345"
                  className="font-mono tracking-[0.2em]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="join-matricule">Matricule (if required)</Label>
                <Input id="join-matricule" value={matricule} onChange={(event) => setMatricule(event.target.value)} placeholder="Optional" />
              </div>
              <div className="flex items-end">
                <Button variant="outline" onClick={checkCode} loading={busy === "preview"} disabled={code.length !== 8}>
                  Check
                </Button>
              </div>
            </div>
            {preview && <p className="text-[12px] text-muted-foreground">Found: {preview}</p>}
            <Button onClick={join} loading={busy === "join"} disabled={code.length !== 8 || !preview}>
              <Users /> Join organization
            </Button>
            <p className="text-[11px] text-muted-foreground">
              Codes expire after 7 days and stop working when the seats are used. Scanning the organization QR opens this
              page with the code filled in.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Dashboard({
  dashboard,
  initialCode,
  userId,
  geography,
  selfCountry,
  mentorship,
}: {
  dashboard: OrganizationDashboard;
  initialCode: string;
  userId: string;
  geography: GeographySummary | null;
  selfCountry: string | null;
  mentorship: MentorshipOverview;
}) {
  const router = useRouter();
  const { format } = useCurrency();
  const { org, isManager, members, subscription, seatsUsed, aiUsage, audit } = dashboard;
  const [busy, setBusy] = React.useState<string | null>(null);
  const [code, setCode] = React.useState<string | null>(null);
  const [qr, setQr] = React.useState<string | null>(null);
  const [labels, setLabels] = React.useState(org.labels ?? { member: "Member", supervisor: "Supervisor", teamLead: "Team lead", project: "Project" });
  const [domain, setDomain] = React.useState(org.verifiedDomain ?? "");
  const [logo, setLogo] = React.useState<string | null>(org.logoDataUrl ?? null);
  const [config, setConfig] = React.useState<Config>({
    seats: org.seatLimit ?? 5,
    projects: org.projectsIncluded ?? 500,
    storageGb: Math.round((org.storageMb ?? 5120) / 1024),
    aiPerMonth: org.aiPerMonth ?? 500,
  });
  const [quote, setQuote] = React.useState<OrgQuote | null>(dashboard.quote);
  const [removeTarget, setRemoveTarget] = React.useState<{ id: string; name: string } | null>(null);

  React.useEffect(() => {
    if (!code) {
      setQr(null);
      return;
    }
    void import("qrcode").then(async (module) => {
      const url = `${window.location.origin}/app/organization?code=${code}`;
      setQr(await module.toDataURL(url, { width: 260, margin: 1 }));
    });
  }, [code]);

  async function generateCode() {
    setBusy("code");
    const res = await rotateOrganizationJoinCodeAction(org.id);
    setBusy(null);
    if (!res.ok || !res.data) {
      toast.error(res.ok ? "Could not create a code." : res.error);
      return;
    }
    setCode(res.data.code);
    toast.success("Join code created.");
  }

  async function saveLabels() {
    setBusy("labels");
    const res = await updateOrganizationProfileAction(org.id, {
      name: org.name,
      verifiedDomain: domain || null,
      matricules: org.matricules ?? [],
      labels,
      logoDataUrl: logo,
    });
    setBusy(null);
    if (!res.ok) toast.error(res.error);
    else {
      toast.success(res.message);
      router.refresh();
    }
  }

  async function saveConfig() {
    setBusy("config");
    const res = await updateOrganizationConfigAction(org.id, config);
    setBusy(null);
    if (!res.ok) toast.error(res.error);
    else {
      toast.success(res.message);
      router.refresh();
    }
  }

  async function estimate() {
    setBusy("quote");
    const res = await quoteOrganizationAction(config);
    setBusy(null);
    if (res.ok && res.data) setQuote(res.data as OrgQuote);
  }

  async function setRole(memberId: string, role: "admin" | "supervisor" | "member") {
    setBusy(memberId);
    const res = await setOrganizationMemberRoleAction(org.id, memberId, role);
    setBusy(null);
    if (!res.ok) toast.error(res.error);
    else {
      toast.success(res.message);
      router.refresh();
    }
  }

  async function removeMember(memberId: string, reasons: string[], note: string) {
    setBusy(memberId);
    const res = await removeOrganizationMemberAction(org.id, memberId, { reasons, note });
    setBusy(null);
    if (!res.ok) toast.error(res.error);
    else {
      toast.success(res.message);
      setRemoveTarget(null);
      router.refresh();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="label-caps">Organization</p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold tracking-tight">
            {org.logoDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={org.logoDataUrl} alt="" className="size-9 rounded-md border border-border object-cover" />
            )}
            {org.name}
            <Badge variant={org.status === "active" ? "success" : org.status === "pending" ? "warning" : "destructive"}>
              {org.status ?? "pending"}
            </Badge>
          </h1>
          <p className="mt-1 text-[12px] text-muted-foreground">
            {seatsUsed} of {org.seatLimit} seats used · {org.projectsIncluded} projects ·{" "}
            {Math.round((org.storageMb ?? 0) / 1024)} GB shared · {org.aiPerMonth} AI / month
          </p>
        </div>
        {org.status === "pending" && isManager && (
          <Badge variant="warning" className="h-6">
            <Crown className="mr-1 size-3" /> Payment required to activate
          </Badge>
        )}
      </div>

      {org.status === "pending" && isManager && <OrgCheckout orgId={org.id} monthlyCents={org.priceMonthlyCents ?? 0} />}
      {org.status === "pending" && !isManager && (
        <Alert variant="warning">
          <ShieldCheck />
          <span>The organization owner still needs to complete the first payment. Premium organization features activate after that.</span>
        </Alert>
      )}

      {subscription && (
        <div className="grid gap-4 sm:grid-cols-3">
          <MiniStat label="Billing" value={format(subscription.interval === "annual" ? (org.priceMonthlyCents ?? 0) * 12 * 0.8 : org.priceMonthlyCents ?? 0)} hint={`per ${subscription.interval === "annual" ? "year" : "month"}`} />
          <MiniStat label="Next renewal" value={formatDate(subscription.currentPeriodEnd, "MMM d, yyyy")} hint={subscription.cancelAtPeriodEnd ? "Cancels at period end" : "Renews unless cancelled"} />
          <MiniStat label="Plan" value="Organization" hint="Pay-as-you-go seats and limits" />
        </div>
      )}

      {isManager && (
        <div className="grid gap-4 sm:grid-cols-2">
          <MiniStat
            label="AI this month"
            value={`${aiUsage.requests} ${aiUsage.requests === 1 ? "assist" : "assists"}`}
            hint={`${format(aiUsage.costCents)} estimated provider cost since the 1st`}
          />
          <MiniStat
            label="AI allowance"
            value={`${org.aiPerMonth ?? 0} / month`}
            hint="Shared by every member of this organization"
          />
        </div>
      )}

      {initialCode && (
        <Alert variant="info">
          <KeyRound />
          <span>A join code was detected in the link. Use “Join with a code” if you are not yet a member of this organization.</span>
        </Alert>
      )}

      {isManager && geography && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[14px]">
              <Globe2 className="size-4" /> Where your team is
            </CardTitle>
            <CardDescription>
              Country-level aggregates from member profiles, refreshed every minute. No addresses or individual
              locations are shown.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <WorldMap
              summary={geography}
              height={340}
              selfCountry={selfCountry}
              emptyHint="Your members appear once they pick a country in settings."
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-[14px]"><Users className="size-4" /> Members</CardTitle>
          {isManager && (
            <Button size="sm" variant="outline" onClick={generateCode} loading={busy === "code"}>
              <QrCode /> Create join code
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4 p-0">
          {code && (
            <div className="mx-4 mt-1 flex flex-wrap items-center gap-4 rounded-md border border-border bg-muted/30 p-3">
              {qr && <img src={qr} alt="Organization join QR code" width={130} height={130} className="rounded bg-white p-1" />}
              <div className="space-y-1">
                <p className="text-[12px] font-medium">Share this code</p>
                <p className="font-mono text-lg tracking-[0.25em]">{code}</p>
                <p className="max-w-md text-[11px] text-muted-foreground">
                  Expires in 7 days or when the seats fill. It works only for this organization and can be rotated at any time.
                  Anyone who scans the QR must sign in and confirm the join.
                </p>
                <Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(code)}>
                  Copy code
                </Button>
              </div>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Joined</TableHead>
                {isManager && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((member) => (
                <TableRow key={member.id}>
                  <TableCell>
                    <p className="text-[12px] font-medium">{member.name}{member.userId === userId ? " (you)" : ""}</p>
                    <p className="text-[10px] text-muted-foreground">{member.email}</p>
                  </TableCell>
                  <TableCell>
                    <Badge variant={member.role === "owner" ? "default" : member.role === "admin" ? "info" : member.role === "supervisor" ? "violet" : "muted"}>
                      {member.role}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-[11px] text-muted-foreground">{member.title || "—"}</TableCell>
                  <TableCell className="text-[11px] text-muted-foreground">{formatDate(member.joinedAt, "MMM d, yyyy")}</TableCell>
                  {isManager && (
                    <TableCell className="text-right">
                      {member.role !== "owner" && (
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setRole(member.id, "supervisor")} loading={busy === member.id}>
                            <ShieldCheck /> Supervisor
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setRole(member.id, "member")} loading={busy === member.id}>
                            <UserRound /> Member
                          </Button>
                          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRemoveTarget({ id: member.id, name: member.name })} loading={busy === member.id}>
                            Remove
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {isManager && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-[14px]">Plan configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <NumberField label="Seats" value={config.seats} min={seatsUsed} onValue={(value) => setConfig({ ...config, seats: value })} />
                <NumberField label="Projects" value={config.projects} min={1} onValue={(value) => setConfig({ ...config, projects: value })} />
                <NumberField label="Storage (GB)" value={config.storageGb} min={0} onValue={(value) => setConfig({ ...config, storageGb: value })} />
                <NumberField label="AI / month" value={config.aiPerMonth} min={0} onValue={(value) => setConfig({ ...config, aiPerMonth: value })} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" onClick={estimate} loading={busy === "quote"}>Calculate</Button>
                <Button size="sm" onClick={saveConfig} loading={busy === "config"}>Save configuration</Button>
                {quote && <span className="text-[12px]">{format(quote.monthlyCents)} / month</span>}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Changes apply from the next billing period. The processing fee is added at checkout. Volume discounts:
                {" "}{pricingDiscountLabel(10)} at 10+ seats, {pricingDiscountLabel(25)} at 25+.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-[14px]">Verification & labels</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {isManager && <LogoPicker value={logo} onChange={setLogo} label="Organization logo" />}
              <div className="space-y-1.5">
                <Label htmlFor="verified-domain">Email domain</Label>
                <Input id="verified-domain" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="company.com" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(["member", "supervisor", "teamLead", "project"] as const).map((key) => (
                  <div key={key} className="space-y-1">
                    <Label htmlFor={`label-${key}`} className="capitalize">{key}</Label>
                    <Input
                      id={`label-${key}`}
                      value={labels[key]}
                      onChange={(event) => setLabels({ ...labels, [key]: event.target.value })}
                      maxLength={40}
                    />
                  </div>
                ))}
              </div>
              <Button size="sm" onClick={saveLabels} loading={busy === "labels"}>Save</Button>
              <p className="text-[11px] text-muted-foreground">
                Members join by QR or 8-character code. If a domain is set, only that email domain or a registered matricule
                can join. Members cannot invite other members; only owners and admins can remove them.
              </p>
            </CardContent>
          </Card>
        </div>
      )}
      {isManager && <InsightPanel kind="organization" title="AI organization insights (advisory)" />}
      <MentorshipPanel
        rows={mentorship.rows}
        canManage={mentorship.canManage ?? isManager}
        members={members.map((member) => ({ userId: member.userId, name: member.name }))}
        currentUserId={userId}
      />
      {isManager && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Owner audit log</CardTitle>
            <CardDescription>
              Sensitive actions by members of {org.name}. Recent 30 entries, newest first. Only owners and admins see this.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {audit.length === 0 ? (
              <p className="text-[12px] text-muted-foreground">No audit entries yet.</p>
            ) : (
              <ul className="divide-y divide-border text-[12px]">
                {audit.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-baseline justify-between gap-2 py-1.5">
                    <span className="font-medium">{row.action}</span>
                    <span className="text-muted-foreground">
                      {row.actorEmail ?? "unknown"} · {formatDateTime(row.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
      <RemovalDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        title={`Remove ${removeTarget?.name ?? "member"} from ${org.name}?`}
        description="The seat is freed, access ends until re-invited, and the reason stays on the member's record and portfolio. Their work history is kept."
        actionLabel="Remove member"
        busy={Boolean(removeTarget && busy === removeTarget.id)}
        onConfirm={(reasons, note) => {
          if (removeTarget) void removeMember(removeTarget.id, reasons, note);
        }}
      />
    </div>
  );
}

function pricingDiscountLabel(seats: number) {
  return seats === 10 ? "10%" : seats === 25 ? "20%" : "volume discount";
}

function MiniStat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
        <p className="mt-1 text-lg font-semibold">{value}</p>
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

function NumberField({
  label,
  value,
  min,
  onChange,
  onValue,
}: {
  label: string;
  value: number;
  min: number;
  onChange?: (value: number) => void;
  onValue?: (value: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input
        type="number"
        min={min}
        value={value}
        onChange={(event) => {
          const next = Math.max(min, Number(event.target.value) || min);
          onValue?.(next);
          onChange?.(next);
        }}
      />
    </div>
  );
}

function OrgCheckout({ orgId, monthlyCents }: { orgId: string; monthlyCents: number }) {
  const router = useRouter();
  const { format } = useCurrency();
  const [method, setMethod] = React.useState("card");
  const [quote, setQuote] = React.useState<CheckoutQuote | null>(null);
  const [coupon, setCoupon] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(
    async (nextMethod: string, code?: string) => {
      const res = await quoteCheckoutAction({ kind: "organization", targetId: orgId, interval: "monthly", method: nextMethod, couponCode: code || null });
      if (!res.ok) {
        setError(res.error);
        setQuote(null);
        return;
      }
      setQuote(res.data ?? null);
      setError(null);
    },
    [orgId]
  );

  React.useEffect(() => {
    void load("card");
  }, [load]);

  async function pay() {
    setBusy(true);
    setError(null);
    const res = await startOrganizationCheckoutAction(orgId, "monthly", method, quote?.couponCode);
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.ok ? "The provider did not return a checkout link." : res.error);
      return;
    }
    router.refresh();
    if (res.data.checkoutUrl.startsWith("/")) router.push(res.data.checkoutUrl);
    else window.location.assign(res.data.checkoutUrl);
  }

  return (
    <Card className="border-primary/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-[14px]"><CreditCard className="size-4" /> Activate the organization plan</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["card", "Card"],
            ["mobile_money", "Mobile money"],
            ["bank_transfer", "Bank transfer"],
            ["ussd", "USSD"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setMethod(value);
                void load(value, quote?.couponCode ?? undefined);
              }}
              aria-pressed={method === value}
              className={cn(
                "rounded-md border px-2 py-2 text-[11px] font-medium",
                method === value ? "border-primary bg-primary/5" : "border-border hover:bg-muted"
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <Input value={coupon} onChange={(event) => setCoupon(event.target.value.toUpperCase())} placeholder="Discount code" className="h-9" />
          <Button variant="outline" onClick={() => void load(method, coupon)} disabled={!coupon.trim()}>Apply</Button>
        </div>
        {quote && (
          <div className="space-y-1 rounded-md border border-border bg-muted/30 p-3 text-[12px]">
            <div className="flex justify-between"><span>Monthly base</span><span>{format(quote.baseCents)}</span></div>
            {quote.planDiscountCents > 0 && <div className="flex justify-between text-emerald-600"><span>Discount</span><span>−{format(quote.planDiscountCents)}</span></div>}
            <div className="flex justify-between"><span>Processing fee ({quote.feePct}%)</span><span>{format(quote.feeCents)}</span></div>
            <div className="flex justify-between border-t border-border pt-1 font-semibold"><span>Pay now</span><span>{format(quote.totalCents)}</span></div>
            <p className="text-[10px] text-muted-foreground">Billed monthly. {format(quote.netCents)} applies to the plan; the fee is retained by the provider.</p>
          </div>
        )}
        {error && <p role="alert" className="text-[12px] text-destructive">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={pay} loading={busy} disabled={!quote}>
            <CreditCard /> Pay {quote ? format(quote.totalCents) : format(monthlyCents)}
          </Button>
          <Link href="/legal/billing" className="text-[11px] text-primary hover:underline">Billing policy</Link>
          <Link href="/legal/refunds" className="text-[11px] text-primary hover:underline">Refund policy</Link>
        </div>
      </CardContent>
    </Card>
  );
}