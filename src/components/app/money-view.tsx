"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowDownRight, ArrowUpRight, Banknote, Receipt, ShieldCheck, Wallet } from "lucide-react";
import type { MoneyDashboard } from "@/server/services/admin";
import { formatMoney, timeAgo } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"];

function Metric({
  label,
  value,
  hint,
  icon,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  tone?: "positive" | "negative";
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
          <span className={tone === "positive" ? "text-emerald-600" : tone === "negative" ? "text-red-500" : "text-muted-foreground"}>
            {icon}
          </span>
        </div>
        <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

export function MoneyView({ data }: { data: MoneyDashboard }) {
  const currency = data.currency;
  const money = (cents: number) => formatMoney(cents, currency);
  const series = data.months.map((point) => ({
    ...point,
    gross: point.grossCents / 100,
    net: point.netCents / 100,
    profit: point.profitCents / 100,
  }));
  const methodPie = data.byMethod.map((row) => ({ name: row.method.replace("_", " "), value: row.grossCents / 100 }));
  const planPie = data.planMix.map((row) => ({ name: row.name, value: row.mrrCents / 100 }));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Gross collected" value={money(data.grossCents)} hint="Verified payments, all time" icon={<Banknote className="size-4" />} />
        <Metric
          label="Provider fees"
          value={money(data.feesCents)}
          hint="Card 6% / mobile money 3% — kept by the provider"
          icon={<ArrowDownRight className="size-4" />}
          tone="negative"
        />
        <Metric label="Refunds" value={money(data.refundedCents)} hint="Completed refunds of net amounts" icon={<Receipt className="size-4" />} tone="negative" />
        <Metric label="Net revenue" value={money(data.netRevenueCents)} hint="Gross minus refunds" icon={<Wallet className="size-4" />} />
        <Metric label="Operating costs" value={money(data.costsCents)} hint="AI, storage, infrastructure, support" icon={<ArrowDownRight className="size-4" />} tone="negative" />
        <Metric
          label="Profit"
          value={money(data.profitCents)}
          hint="Net revenue − fees − costs"
          icon={data.profitCents >= 0 ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}
          tone={data.profitCents >= 0 ? "positive" : "negative"}
        />
        <Metric label="Reserve held" value={money(data.reserveCents)} hint="1% set aside for refunds" icon={<ShieldCheck className="size-4" />} />
        <Metric label="MRR / ARR" value={`${money(data.mrrCents)} / ${money(data.arrCents)}`} hint="From active subscriptions" icon={<ArrowUpRight className="size-4" />} tone="positive" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Gross margin"
          value={data.grossMarginPct != null ? `${data.grossMarginPct}%` : "—"}
          hint="Profit ÷ net revenue, all time"
          icon={<Wallet className="size-4" />}
          tone={data.grossMarginPct != null && data.grossMarginPct < 0 ? "negative" : "positive"}
        />
        <Metric
          label="Active subscribers"
          value={String(data.activeSubscribers)}
          hint={`${data.churnedLast30d} canceled in the last 30 days`}
          icon={<Banknote className="size-4" />}
        />
        <Metric
          label="Churn · 30 days"
          value={data.churnRatePct != null ? `${data.churnRatePct}%` : "—"}
          hint="Canceled ÷ (active + canceled)"
          icon={<ArrowDownRight className="size-4" />}
          tone={data.churnRatePct != null && data.churnRatePct >= 5 ? "negative" : undefined}
        />
        <Metric
          label="Runway at current burn"
          value={data.runwayMonths != null ? `${data.runwayMonths} mo` : "No burn"}
          hint={`${money(data.monthlyBurnCents)}/mo burn · ${money(data.reserveCents)} reserve`}
          icon={<ShieldCheck className="size-4" />}
          tone={data.runwayMonths != null && data.runwayMonths < 3 ? "negative" : undefined}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Advisory signals</CardTitle>
          <CardDescription>
            Computed from recorded payments, refunds, subscriptions and the cost ledger. Advisory only — nothing here
            changes prices, plans or billing automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.advisories.map((advisory) => (
            <div
              key={advisory.title}
              className={
                advisory.tone === "danger"
                  ? "rounded-[4px] border border-destructive/30 bg-destructive/5 p-3"
                  : advisory.tone === "warning"
                    ? "rounded-[4px] border border-amber-500/30 bg-amber-500/5 p-3"
                    : "rounded-[4px] border border-border bg-muted/30 p-3"
              }
            >
              <p className="text-[12.5px] font-semibold">{advisory.title}</p>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">{advisory.detail}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Forecast · next 3 months</CardTitle>
            <CardDescription>
              Straight-line projection from the trailing 3-month average net revenue and costs. A planning aid, not a
              promise.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead>Projected net</TableHead>
                  <TableHead>Projected costs</TableHead>
                  <TableHead>Projected profit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.forecast.map((point) => (
                  <TableRow key={point.month}>
                    <TableCell className="text-[12px] font-medium">{point.month}</TableCell>
                    <TableCell className="text-[12px]">{money(point.projectedNetCents)}</TableCell>
                    <TableCell className="text-[12px] text-muted-foreground">{money(point.projectedCostsCents)}</TableCell>
                    <TableCell className={`text-[12px] font-medium ${point.projectedProfitCents < 0 ? "text-red-500" : ""}`}>
                      {money(point.projectedProfitCents)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
              Trailing average: {money(data.avgMonthlyNetCents)} net · {money(data.avgMonthlyCostsCents)} costs per month.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cost mix</CardTitle>
            <CardDescription>Where operating spend goes, from the cost ledger only.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.costMix.length === 0 && <p className="text-[12px] text-muted-foreground">No costs recorded yet.</p>}
            {data.costMix.map((row) => (
              <div key={row.category} className="space-y-1">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium capitalize">{row.category}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {money(row.amountCents)} · {row.sharePct}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, row.sharePct)}%` }} />
                </div>
              </div>
            ))}
            {data.feeSharePct != null && (
              <p className="pt-1 text-[11px] text-muted-foreground">
                Provider fees are {data.feeSharePct}% of gross collected.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Money flow · last 6 months</CardTitle>
          <CardDescription>Gross, net and profit. Fees and refunds reduce the amount that stays with PaceUp.</CardDescription>
        </CardHeader>
        <CardContent className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis fontSize={11} tickLine={false} axisLine={false} width={56} />
              <Tooltip formatter={(value) => formatMoney(Math.round(Number(value ?? 0) * 100), currency)} />
              <Legend />
              <Bar dataKey="gross" name="Gross" fill="#3b82f6" radius={[3, 3, 0, 0]} />
              <Bar dataKey="net" name="Net" fill="#10b981" radius={[3, 3, 0, 0]} />
              <Bar dataKey="profit" name="Profit" fill="#f59e0b" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Payment method mix</CardTitle>
            <CardDescription>Gross by method. Fees differ by method, so mix affects profit.</CardDescription>
          </CardHeader>
          <CardContent className="h-[260px]">
            {methodPie.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={methodPie} dataKey="value" nameKey="name" outerRadius={90} innerRadius={50} paddingAngle={3}>
                    {methodPie.map((entry, index) => (
                      <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatMoney(Math.round(Number(value ?? 0) * 100), currency)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="grid h-full place-items-center text-[12px] text-muted-foreground">No verified payments yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Plan mix</CardTitle>
            <CardDescription>Share of MRR by plan, from active subscriptions.</CardDescription>
          </CardHeader>
          <CardContent className="h-[260px]">
            {planPie.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={planPie} dataKey="value" nameKey="name" outerRadius={90} innerRadius={50} paddingAngle={3}>
                    {planPie.map((entry, index) => (
                      <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatMoney(Math.round(Number(value ?? 0) * 100), currency)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="grid h-full place-items-center text-[12px] text-muted-foreground">No active subscriptions yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent payments</CardTitle>
            <CardDescription>Every verified payment records its method, fee and net amount.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Gross</TableHead>
                  <TableHead>Fee</TableHead>
                  <TableHead>Net</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentPayments.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-[12px] text-muted-foreground">
                      No payments recorded yet.
                    </TableCell>
                  </TableRow>
                )}
                {data.recentPayments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell className="text-[12px] text-muted-foreground">{timeAgo(payment.createdAt)}</TableCell>
                    <TableCell className="text-[12px]">{(payment.method ?? "—").replace("_", " ")}</TableCell>
                    <TableCell className="text-[12px]">{money(payment.amountCents)}</TableCell>
                    <TableCell className="text-[12px] text-muted-foreground">{money(payment.feeCents ?? 0)}</TableCell>
                    <TableCell className="text-[12px] font-medium">{money(payment.netCents ?? payment.amountCents)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Refund queue</CardTitle>
            <CardDescription>Refunds return the net amount; provider fees are never returned to PaceUp.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.recentRefunds.length === 0 && (
              <p className="text-[12px] text-muted-foreground">No refunds requested.</p>
            )}
            {data.recentRefunds.map((refund) => (
              <div key={refund.id} className="rounded-[4px] border border-border p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12px] font-medium">{money(refund.amountCents)}</p>
                  <Badge variant={refund.status === "completed" ? "success" : refund.status === "failed" ? "destructive" : "warning"}>
                    {refund.status}
                  </Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                  {refund.userEmail ?? "Deleted member"} · {refund.reason}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}