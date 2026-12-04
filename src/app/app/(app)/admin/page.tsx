import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  CreditCard,
  FolderKanban,
  HardDrive,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { getAdminOverview } from "@/server/services/admin";
import { requireMonitor } from "@/server/admin-access";
import { formatBytes, formatMoney, timeAgo } from "@/lib/utils";
import { PageHeader, Stat, EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AdminAiBriefing } from "@/components/app/admin-ai-briefing";

export const metadata: Metadata = { title: "Dashboard" };

const STATUS_VARIANT = {
  active: "success",
  suspended: "warning",
  deleted: "muted",
} as const;

export default async function AdminOverviewPage() {
  await requireMonitor();
  const data = await getAdminOverview();
  const maxCountryUsers = Math.max(1, ...data.countries.map((row) => row.users));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dashboard"
        description="Aggregated counts only. Country rows are aggregates of member and project counts — no personal locations or addresses are stored or shown."
        actions={
          <Button asChild variant="outline">
            <Link href="/app/admin/users">Manage users</Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Members"
          value={data.counts.users}
          hint={`${data.counts.activeUsers} active · ${data.counts.suspendedUsers} suspended`}
          icon={<Users className="size-4" />}
        />
        <Stat
          label="Projects"
          value={data.counts.projects}
          hint={`${data.counts.activeProjects} active · ${data.counts.memberships} memberships`}
          icon={<FolderKanban className="size-4" />}
        />
        <Stat
          label="Monthly recurring revenue"
          value={formatMoney(data.revenue.mrrCents, data.revenue.currency)}
          hint={`${data.counts.activeSubscriptions} active subscriptions`}
          icon={<CreditCard className="size-4" />}
        />
        <Stat
          label="Lifetime paid invoices"
          value={formatMoney(data.revenue.paidInvoicesCents, data.revenue.currency)}
          hint="Verified paid invoices only"
          icon={<ShieldCheck className="size-4" />}
        />
        <Stat
          label="Tasks"
          value={data.counts.tasks}
          hint="Across all projects and statuses"
          icon={<Activity className="size-4" />}
        />
        <Stat
          label="Storage used"
          value={formatBytes(data.storage.totalBytes)}
          hint="Sum of uploaded resource sizes"
          icon={<HardDrive className="size-4" />}
        />
        <Stat
          label="AI assists this month"
          value={data.ai.requestsThisMonth}
          hint={`Estimated cost ${formatMoney(data.ai.costCentsThisMonth, "USD")}`}
          icon={<Sparkles className="size-4" />}
        />
        <Stat
          label="Recent audit events"
          value={data.recentAudit.length}
          hint="Newest window shown below · full log under Audit log"
          icon={<ShieldCheck className="size-4" />}
        />
      </div>

      <AdminAiBriefing
        metrics={{
          users: data.counts.users,
          activeUsers: data.counts.activeUsers,
          projects: data.counts.projects,
          activeProjects: data.counts.activeProjects,
          mrrCents: data.revenue.mrrCents,
          aiCostCents: data.ai.costCentsThisMonth,
          storageBytes: data.storage.totalBytes,
        }}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader>
            <CardTitle>Members by continent and country</CardTitle>
            <CardDescription>
              Country- and continent-level counts only. Test, QA and presence-probe accounts are excluded
              {data.excludedTestAccounts > 0 ? ` (${data.excludedTestAccounts} hidden)` : ""}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.continents.length > 0 && (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Continents
                </p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {data.continents.map((row) => (
                    <div key={row.continent} className="flex items-center justify-between rounded-[4px] border border-border px-2 py-1 text-[12px]">
                      <span className="font-medium">{row.continent}</span>
                      <span className="text-muted-foreground">
                        {row.users} member{row.users === 1 ? "" : "s"} · {row.projects} project{row.projects === 1 ? "" : "s"}
                        {row.organizations ? ` · ${row.organizations} org${row.organizations === 1 ? "" : "s"}` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {data.countries.length === 0 ? (
              <EmptyState title="No country data yet" description="Members add their country in settings or onboarding." />
            ) : (
              <div className="space-y-2.5">
                {data.countries.map((row) => (
                  <div key={row.country} className="space-y-1">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-medium">
                        {row.country} <span className="font-normal text-muted-foreground">· {row.continent}</span>
                      </span>
                      <span className="text-muted-foreground">
                        {row.users} member{row.users === 1 ? "" : "s"} · {row.projects} project{row.projects === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(4, (row.users / maxCountryUsers) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Storage monitoring</CardTitle>
            <CardDescription>Provider mix and the heaviest accounts.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-[13px]">
            <div className="grid grid-cols-3 gap-2">
              {data.storage.byProvider.length === 0 && <p className="col-span-3 text-muted-foreground">No uploads yet.</p>}
              {data.storage.byProvider.map((row) => (
                <div key={row.provider} className="rounded-[4px] border border-border p-2">
                  <p className="capitalize text-muted-foreground">{row.provider}</p>
                  <p className="font-semibold">{formatBytes(row.bytes)}</p>
                  <p className="text-[11px] text-muted-foreground">{row.files} files</p>
                </div>
              ))}
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Top storage owners
              </p>
              {data.storage.topOwners.length === 0 ? (
                <p className="text-muted-foreground">No uploads yet.</p>
              ) : (
                <ul className="space-y-1">
                  {data.storage.topOwners.map((owner) => (
                    <li key={owner.userId} className="flex items-center justify-between gap-2">
                      <span className="truncate">{owner.name}</span>
                      <span className="shrink-0 text-muted-foreground">{formatBytes(owner.bytes)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Usage by category
              </p>
              <div className="flex flex-wrap gap-1.5">
                {data.storage.byCategory.map((row) => (
                  <Badge key={row.category} variant="muted">
                    {row.category} · {formatBytes(row.bytes)}
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent sign-ups</CardTitle>
              <CardDescription>Newest accounts first.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/app/admin/users">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Joined</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentUsers.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{user.name}</p>
                        <p className="truncate text-[12px] text-muted-foreground">{user.email}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_VARIANT[user.status]}>{user.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right text-[12px] text-muted-foreground">{timeAgo(user.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Latest audit events</CardTitle>
              <CardDescription>Immutable trail of privileged actions.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/app/admin/audit">Open log</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 text-[13px]">
            {data.recentAudit.length === 0 && <p className="text-muted-foreground">No audit events yet.</p>}
            {data.recentAudit.map((event) => (
              <div key={event.id} className="flex items-start justify-between gap-3 border-b border-border/60 pb-2 last:border-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate font-medium">{event.action}</p>
                  <p className="truncate text-[12px] text-muted-foreground">
                    {event.actorEmail ?? "system"}
                    {event.targetType ? ` → ${event.targetType}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(event.createdAt)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
