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