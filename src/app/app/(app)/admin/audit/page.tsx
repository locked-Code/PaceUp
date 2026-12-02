import type { Metadata } from "next";
import { Search } from "lucide-react";
import { requireAdminPage } from "@/server/admin-access";
import { listAuditLogs } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Admin · Audit log" };

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireAdminPage("audit");
  const { q } = await searchParams;
  const rows = await listAuditLogs({ q });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit log"
        description="Privileged and security-relevant actions recorded by the server. Logs are append-only from the app's perspective and include actor, target, metadata, and IP."
      />
      <Card>
        <CardContent className="space-y-4 pt-6">
          <form action="/app/admin/audit" className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input name="q" defaultValue={q ?? ""} placeholder="Filter by action, actor email, or target id" className="pl-8" />
            </div>
            <Button type="submit" variant="outline">
              Filter
            </Button>
          </form>
          {rows.length === 0 ? (
            <EmptyState title="No audit events" description="Actions like sign-ins, role changes, and deletions appear here." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="whitespace-nowrap text-[12px] text-muted-foreground">
                        {new Date(row.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell className="font-medium">{row.action}</TableCell>
                      <TableCell className="text-[12px]">{row.actorEmail ?? row.actorId ?? "system"}</TableCell>
                      <TableCell className="text-[12px] text-muted-foreground">
                        {row.targetType ? `${row.targetType}` : "—"}
                        {row.targetId ? ` · ${row.targetId.slice(0, 8)}…` : ""}
                      </TableCell>
                      <TableCell className="max-w-[320px] truncate text-[12px] text-muted-foreground">
                        {row.meta && Object.keys(row.meta).length > 0 ? JSON.stringify(row.meta) : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
