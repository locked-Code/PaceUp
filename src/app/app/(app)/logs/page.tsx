import type { Metadata } from "next";
import Link from "next/link";
import { ScrollText } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { listAllLogs, listUserLogs } from "@/server/services/app-log";
import type { AppLog, AppLogCategory } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Activity log" };
export const dynamic = "force-dynamic";

const CATEGORIES: { id: AppLogCategory | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "payment", label: "Payments" },
  { id: "chat", label: "Chat" },
  { id: "upload", label: "Uploads" },
  { id: "download", label: "Downloads" },
  { id: "click", label: "Clicks" },
  { id: "navigation", label: "Pages" },
  { id: "security", label: "Security" },
  { id: "offline", label: "Offline" },
  { id: "sync", label: "Sync" },
  { id: "system", label: "System" },
];

const STATUS_TONE: Record<AppLog["status"], string> = {
  success: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300",
  failed: "bg-red-500/10 text-red-700 border-red-500/20 dark:text-red-300",
  started: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-300",
  queued: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300",
  info: "bg-muted text-muted-foreground border-border",
};

function href(params: { category?: string; before?: string | null; scope?: string }) {
  const search = new URLSearchParams();
  if (params.category && params.category !== "all") search.set("category", params.category);
  if (params.before) search.set("before", params.before);
  if (params.scope === "all") search.set("scope", "all");
  const query = search.toString();
  return query ? `/app/logs?${query}` : "/app/logs";
}

export default async function ActivityLogPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; before?: string; scope?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const category = (CATEGORIES.find((item) => item.id === params.category)?.id ?? "all") as AppLogCategory | "all";
  const viewAll = user.role === "admin" && params.scope === "all";
  const rows = viewAll
    ? await listAllLogs({ category, before: params.before ?? null, limit: 100 })
    : await listUserLogs(user.id, { category, before: params.before ?? null, limit: 100 });
  const oldest = rows[rows.length - 1]?.createdAt;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Activity log"
        description="Every action recorded on this account: payments, uploads and downloads, page views, button clicks, passcode events, offline changes and sync. Newest first, kept per account."
      />

      <div className="flex flex-wrap items-center gap-1.5">
        {CATEGORIES.map((item) => {
          const active = category === item.id;
          return (
            <Link
              key={item.id}
              href={href({ category: item.id, scope: viewAll ? "all" : undefined })}
              className={cn(
                "rounded-full border px-3 py-1 text-[12px] font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </Link>
          );
        })}
        {user.role === "admin" && (
          <Link
            href={viewAll ? href({ category }) : href({ category, scope: "all" })}
            className="ml-auto rounded-full border border-border px-3 py-1 text-[12px] font-medium text-muted-foreground hover:text-foreground"
          >
            {viewAll ? "Only my activity" : "View every user"}
          </Link>
        )}
      </div>

      <Card>
        <CardContent className="pt-6">
          {rows.length === 0 ? (
            <EmptyState
              title="No activity yet"
              description="Actions appear here as you use PaceUp — starting a checkout, uploading a file, opening a page or tapping a button."
              icon={<ScrollText className="size-5" />}
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    {viewAll && <TableHead>User</TableHead>}
                    <TableHead>Category</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead>Path</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="whitespace-nowrap text-[12px] text-muted-foreground">
                        {new Date(row.createdAt).toLocaleString()}
                      </TableCell>
                      {viewAll && (
                        <TableCell className="whitespace-nowrap text-[12px]">{row.userEmail ?? row.userId.slice(0, 8)}</TableCell>
                      )}
                      <TableCell className="whitespace-nowrap text-[12px] capitalize">{row.category}</TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-[11px]">{row.action}</TableCell>
                      <TableCell>
                        <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide", STATUS_TONE[row.status])}>
                          {row.status}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[380px] text-[12px]">{row.summary}</TableCell>
                      <TableCell className="max-w-[220px] truncate font-mono text-[11px] text-muted-foreground">{row.path ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          <div className="mt-4 flex items-center justify-between text-[12px]">
            <span className="text-muted-foreground">{rows.length} event{rows.length === 1 ? "" : "s"} shown</span>
            <div className="flex gap-3">
              {params.before && <Link href={href({ category, scope: viewAll ? "all" : undefined })} className="text-primary hover:underline">Latest</Link>}
              {rows.length === 100 && oldest && (
                <Link href={href({ category, before: oldest, scope: viewAll ? "all" : undefined })} className="text-primary hover:underline">Older</Link>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
