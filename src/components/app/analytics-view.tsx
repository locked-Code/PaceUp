"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, BarChart3, Clock3, Gauge, Lock, Target } from "lucide-react";
import type { ProjectAnalytics } from "@/server/services/analytics";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/controls";

const STATUS_LABELS: Record<string, string> = {
  backlog: "Backlog",
  ready: "Ready",
  in_progress: "In progress",
  blocked: "Blocked",
  submitted: "Submitted",
  changes_requested: "Changes",
  approved: "Approved",
  cancelled: "Cancelled",
};

function Kpi({ label, value, hint, icon, tone }: { label: string; value: string; hint: string; icon: ReactNode; tone?: "danger" | "warning" }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
          <span className={tone === "danger" ? "text-red-500" : tone === "warning" ? "text-amber-500" : "text-muted-foreground"}>
            {icon}
          </span>
        </div>
        <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

export function AnalyticsView({
  data,
  allowed,
  planName,
}: {
  data: ProjectAnalytics;
  allowed: boolean;
  planName: string;
}) {
  if (!allowed) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="size-4" /> Advanced analytics
          </CardTitle>
          <CardDescription>
            Progress versus plan, overdue trends, cycle time, workload and team rollups are included from Premium.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["Progress vs plan", "See whether completion is ahead of the project clock."],
              ["Cycle time", "Average time from task creation to approval."],
              ["Workload & teams", "Open, overdue and approved work per person and team."],
            ].map(([title, body]) => (
              <div key={title} className="rounded-lg border border-dashed border-border p-3">
                <p className="text-[13px] font-medium">{title}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
          <Button asChild>
            <Link href="/app/billing">Upgrade from {planName}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { totals, statusMix, weeklyCompletions, workload, teamLoad } = data;
  const statusData = statusMix.filter((row) => row.count > 0).map((row) => ({ ...row, label: STATUS_LABELS[row.status] ?? row.status }));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Completion"
          value={`${totals.completionPct}%`}
          hint={`${totals.approved}/${totals.tasks} approved · ${totals.elapsedPct}% of the window elapsed`}
          icon={<Target className="size-4" />}
          tone={totals.onTrack ? undefined : "warning"}
        />
        <Kpi
          label="Open work"
          value={String(totals.open)}
          hint="Not approved or cancelled"
          icon={<Gauge className="size-4" />}
        />
        <Kpi
          label="Overdue"
          value={String(totals.overdue)}
          hint="Flagged only — never a disciplinary signal"
          icon={<AlertTriangle className="size-4" />}
          tone={totals.overdue > 0 ? "danger" : undefined}
        />
        <Kpi
          label="Avg cycle time"
          value={totals.avgCycleDays === null ? "—" : `${totals.avgCycleDays}d`}
          hint="Creation to approval"
          icon={<Clock3 className="size-4" />}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="size-4" /> Progress vs plan
            </CardTitle>
            <CardDescription>
              {totals.onTrack
                ? "Completion is at or ahead of the elapsed project window."
                : "Completion is behind the elapsed window. Consider scope or deadline adjustments."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
                <span>Approved work</span>
                <span>{totals.completionPct}%</span>
              </div>
              <Progress value={totals.completionPct} />
            </div>
            <div>
              <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
                <span>Project clock</span>
                <span>{totals.elapsedPct}%</span>
              </div>
              <Progress value={totals.elapsedPct} indicatorClassName="bg-sky-500" />
            </div>
            <p className="text-[11px] text-muted-foreground">
              On-track tolerance is 10 percentage points. Deadline changes are always human decisions.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Work by status</CardTitle>
            <CardDescription>Where tasks currently sit.</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusData} margin={{ top: 8, right: 8, bottom: 8, left: -18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-25} textAnchor="end" height={54} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", fontSize: 12, borderRadius: 6 }}
                />
                <Bar dataKey="count" name="Tasks" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Eight-week flow</CardTitle>
            <CardDescription>Tasks approved versus created per week.</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weeklyCompletions} margin={{ top: 8, right: 8, bottom: 8, left: -18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", fontSize: 12, borderRadius: 6 }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="created" name="Created" stroke="hsl(var(--muted-foreground))" dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="approved" name="Approved" stroke="hsl(var(--primary))" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Workload by person</CardTitle>
            <CardDescription>Open and overdue tasks for the ten busiest assignees.</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workload} layout="vertical" margin={{ top: 8, right: 12, bottom: 8, left: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="name" width={70} tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", fontSize: 12, borderRadius: 6 }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="open" name="Open" stackId="a" fill="hsl(var(--primary))" radius={[0, 0, 0, 0]} />
                <Bar dataKey="overdue" name="Overdue" stackId="a" fill="#ef4444" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Team rollup</CardTitle>
          <CardDescription>Tasks touching each team&#39;s roster.</CardDescription>
        </CardHeader>
        <CardContent>
          {teamLoad.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">Create teams to see rollups.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {teamLoad.map((team) => (
                <li key={team.name} className="flex flex-wrap items-center gap-3 py-2 text-[12px]">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: team.color }} aria-hidden />
                  <span className="min-w-0 flex-1 font-medium">{team.name}</span>
                  <span className="text-muted-foreground">{team.members} members</span>
                  <span>{team.open} open</span>
                  <span className={team.overdue ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}>
                    {team.overdue} overdue
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400">{team.approved} approved</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}