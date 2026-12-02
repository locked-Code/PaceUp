"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search, ShieldCheck, UserX } from "lucide-react";
import { toast } from "sonner";
import type { AdminUserRow } from "@/server/services/admin";
import { formatDate, timeAgo } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { UserAvatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { restoreUserAction, setUserRoleAction, suspendUserAction } from "@/server/actions/admin";

const STATUS_VARIANT = { active: "success", suspended: "warning", deleted: "muted" } as const;

export function AdminUsersView({
  rows,
  currentUserId,
  canManageRoles = false,
}: {
  rows: AdminUserRow[];
  currentUserId: string;
  canManageRoles?: boolean;
}) {
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [role, setRole] = React.useState("all");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [suspendTarget, setSuspendTarget] = React.useState<AdminUserRow | null>(null);
  const [reason, setReason] = React.useState("");

  const filtered = rows.filter((row) => {
    if (status !== "all" && row.status !== status) return false;
    if (role !== "all" && row.role !== role) return false;
    const needle = q.trim().toLowerCase();
    if (needle && !row.name.toLowerCase().includes(needle) && !row.email.toLowerCase().includes(needle)) return false;
    return true;
  });

  async function suspend() {
    if (!suspendTarget) return;
    setBusy(suspendTarget.id);
    const result = await suspendUserAction({ userId: suspendTarget.id, reason });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message);
    setSuspendTarget(null);
    setReason("");
    router.refresh();
  }

  async function restore(row: AdminUserRow) {
    setBusy(row.id);
    const result = await restoreUserAction(row.id);
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(result.message);
      router.refresh();
    }
  }

  async function changeRole(row: AdminUserRow, next: string) {
    setBusy(row.id);
    const result = await setUserRoleAction({ userId: row.id, role: next as "user" | "admin" });
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(result.message);
      router.refresh();
    }
  }

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or email" className="pl-8" />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="sm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
              <SelectItem value="deleted">Deleted</SelectItem>
            </SelectContent>
          </Select>
          <Select value={role} onValueChange={setRole}>
            <SelectTrigger className="sm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              <SelectItem value="user">Members</SelectItem>
              <SelectItem value="admin">Super admins</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="No members match" description="Try a different search or clear the filters." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Country</TableHead>
                  <TableHead>Projects</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Platform role</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => {
                  const isSelf = row.id === currentUserId;
                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <UserAvatar name={row.name} size={28} />
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {row.name} {isSelf && <span className="text-[11px] text-muted-foreground">(you)</span>}
                            </p>
                            <p className="truncate text-[12px] text-muted-foreground">
                              {row.email} {row.emailVerified ? "· verified" : "· unverified"}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-[12px] text-muted-foreground">{row.country ?? "—"}</TableCell>
                      <TableCell className="text-[12px]">{row.projectCount}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[row.status]}>{row.status}</Badge>
                      </TableCell>
                      <TableCell>
                        {row.role === "admin" && isSelf ? (
                          <Badge variant="violet" className="gap-1">
                            <ShieldCheck className="size-3" /> Super admin
                          </Badge>
                        ) : !canManageRoles ? (
                          <Badge variant={row.role === "admin" ? "violet" : "muted"}>{row.role === "admin" ? "Super admin" : "Member"}</Badge>
                        ) : (
                          <Select value={row.role} onValueChange={(value) => changeRole(row, value)} disabled={isSelf || busy === row.id}>
                            <SelectTrigger className="h-7 w-32 text-[12px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="user">Member</SelectItem>
                              <SelectItem value="admin">Super admin</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      </TableCell>
                      <TableCell className="text-[12px] text-muted-foreground" title={formatDate(row.createdAt)}>
                        {timeAgo(row.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.status === "suspended" ? (
                          <Button size="sm" variant="outline" onClick={() => restore(row)} disabled={busy === row.id}>
                            Restore
                          </Button>
                        ) : row.status === "active" && !isSelf && row.role !== "admin" ? (
                          <Button size="sm" variant="ghost" onClick={() => setSuspendTarget(row)}>
                            <UserX className="size-3.5" /> Suspend
                          </Button>
                        ) : (
                          <span className="text-[12px] text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        <p className="text-[12px] text-muted-foreground">
          Suspension immediately revokes sessions and is a human decision with a written reason stored in the audit log.
          AI never suspends, disciplines, or penalizes members.
        </p>
      </CardContent>

      <Dialog open={Boolean(suspendTarget)} onOpenChange={(open) => !open && setSuspendTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Suspend {suspendTarget?.name}?</DialogTitle>
            <DialogDescription>
              They will be signed out everywhere and cannot sign in until restored. The reason is shared with them and
              logged in the audit trail.
            </DialogDescription>
          </DialogHeader>
          <Field label="Reason" required>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain the policy violation or safety concern." />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSuspendTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={suspend} disabled={busy === suspendTarget?.id || reason.trim().length < 5}>
              {busy === suspendTarget?.id ? "Suspending…" : "Suspend account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
