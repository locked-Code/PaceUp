"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, UserMinus, UserPlus, UserRoundCheck } from "lucide-react";
import { toast } from "sonner";
import type { ProjectRole } from "@/lib/types";
import type { ProjectBundle } from "@/server/services/projects";
import { PROJECT_ROLE_META } from "@/lib/constants";
import { formatDate, timeAgo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  inviteMemberAction,
  resolveAppealAction,
  revokeInvitationAction,
  searchInviteeAction,
  updateMemberAction,
} from "@/server/actions/members";
import { RoleBadge } from "@/components/app/status-badges";

type MemberRow = ProjectBundle["members"][number];

export function MembersView({ bundle, currentUserId }: { bundle: ProjectBundle; currentUserId: string }) {
  const router = useRouter();
  const { project, members, invitations, capabilities } = bundle;
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<ProjectRole>("contributor");
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [lookup, setLookup] = React.useState<string | null>(null);
  const [action, setAction] = React.useState<{ member: MemberRow; kind: "suspend" | "remove" } | null>(null);
  const [reason, setReason] = React.useState("");

  const canInvite = capabilities.includes("members.invite");
  const canManage = capabilities.includes("members.manage");
  const canRoles = capabilities.includes("roles.manage");

  const active = members.filter((m) => m.status === "active");
  const suspended = members.filter((m) => m.status !== "active");
  const pending = invitations.filter((i) => i.status === "pending");
  const appeals = members.filter((m) => m.status !== "active" && m.appealStatus === "pending");

  async function checkEmail() {
    setLookup(null);
    if (!email.trim()) return;
    const result = await searchInviteeAction(project.id, email.trim());
    if (result.ok && result.data) setLookup(`Found: ${result.data.name}`);
    else setLookup(null);
  }

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    setBusy("invite");
    const result = await inviteMemberAction(project.id, { email, role, message: message || undefined });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Invitation sent.");
    setInviteOpen(false);
    setEmail("");
    setMessage("");
    setLookup(null);
    router.refresh();
  }

  async function changeRole(member: MemberRow, nextRole: ProjectRole) {
    setBusy(`role-${member.id}`);
    const result = await updateMemberAction(project.id, member.id, { action: "role", role: nextRole });
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success("Role updated.");
      router.refresh();
    }
  }

  async function confirmAction() {
    if (!action) return;
    if (!reason.trim()) {
      toast.error("A reason is required.");
      return;
    }
    setBusy(action.kind);
    const result = await updateMemberAction(project.id, action.member.id, { action: action.kind, reason: reason.trim() });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Member updated.");
    setAction(null);
    setReason("");
    router.refresh();
  }

  async function restore(member: MemberRow) {
    setBusy(`restore-${member.id}`);
    const result = await updateMemberAction(project.id, member.id, { action: "restore" });
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success("Member restored.");
      router.refresh();
    }
  }

  async function revoke(id: string) {
    setBusy(`revoke-${id}`);
    const result = await revokeInvitationAction(project.id, id);
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success("Invitation revoked.");
      router.refresh();
    }
  }

  async function appeal(member: MemberRow, accept: boolean) {
    setBusy(`appeal-${member.id}`);
    const result = await resolveAppealAction(project.id, member.id, accept);
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(result.message ?? "Appeal resolved.");
      router.refresh();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold">Team</h2>
          <p className="text-[12px] text-muted-foreground">
            {active.length} active · {pending.length} invited · {suspended.length} suspended or removed
          </p>
        </div>
        {canInvite && (
          <Button size="sm" onClick={() => setInviteOpen(true)}>
            <UserPlus /> Invite member
          </Button>
        )}
      </div>

      {appeals.length > 0 && canManage && (
        <Card className="border-amber-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-[13px]">
              <ShieldAlert className="size-4 text-amber-500" /> Pending appeals
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {appeals.map((member) => (
              <div key={member.id} className="rounded-[4px] border border-border p-3">
                <p className="text-[12px] font-medium">{member.user?.name ?? "Member"}</p>
                <p className="mt-1 text-[12px] text-muted-foreground">{member.appealMessage ?? "No message."}</p>
                <p className="text-[10px] text-muted-foreground">{timeAgo(member.appealAt)}</p>
                <div className="mt-2 flex gap-2">
                  <Button size="sm" onClick={() => appeal(member, true)} loading={busy === `appeal-${member.id}`}>
                    Accept & restore
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => appeal(member, false)} disabled={busy === `appeal-${member.id}`}>
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <ul className="divide-y divide-border">
          {active.map((member) => {
            const isSelf = member.userId === currentUserId;
            const canTouch = canManage && member.role !== "owner" && !isSelf;
            return (
              <li key={member.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <UserAvatar name={member.user?.name ?? "Member"} src={member.user?.avatarUrl} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium">
                    {member.user?.name ?? "Member"} {isSelf && <span className="text-[10px] text-muted-foreground">(you)</span>}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">{member.user?.email}</p>
                </div>
                <span className="text-[10px] text-muted-foreground">joined {formatDate(member.joinedAt, "MMM d, yyyy")}</span>
                {member.role === "owner" || !canRoles ? (
                  <RoleBadge role={member.role} />
                ) : (
                  <Select
                    value={member.role}
                    onValueChange={(value) => changeRole(member, value as ProjectRole)}
                    disabled={busy === `role-${member.id}`}
                  >
                    <SelectTrigger className="h-7 w-[150px] text-[11px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(["manager", "lead", "reviewer", "contributor", "viewer"] as ProjectRole[]).map((r) => (
                        <SelectItem key={r} value={r}>
                          {PROJECT_ROLE_META[r].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {canTouch && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => setAction({ member, kind: "suspend" })}>
                      Suspend
                    </Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setAction({ member, kind: "remove" })}>
                      Remove
                    </Button>
                  </div>
                )}
                {isSelf && member.role !== "owner" && <Badge variant="muted">Active</Badge>}
              </li>
            );
          })}
        </ul>
      </div>

      {pending.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-[13px]">Pending invitations</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {pending.map((invite) => (
                <li key={invite.id} className="flex flex-wrap items-center gap-2 py-2 text-[12px]">
                  <span className="min-w-0 flex-1 truncate">{invite.email}</span>
                  <RoleBadge role={invite.role} />
                  <span className="text-[10px] text-muted-foreground">expires {formatDate(invite.expiresAt, "MMM d")}</span>
                  {canInvite && (
                    <Button size="sm" variant="ghost" onClick={() => revoke(invite.id)} loading={busy === `revoke-${invite.id}`}>
                      Revoke
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[10px] text-muted-foreground">
              PaceUp only invites registered accounts. Invitations expire after 14 days.
            </p>
          </CardContent>
        </Card>
      )}

      {suspended.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-[13px]">Suspended & removed</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {suspended.map((member) => (
                <li key={member.id} className="flex flex-wrap items-center gap-2 py-2 text-[12px]">
                  <span className="font-medium">{member.user?.name ?? "Member"}</span>
                  <Badge variant={member.status === "suspended" ? "warning" : "destructive"}>{member.status}</Badge>
                  <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                    {member.reason ?? "No reason recorded"}
                    {member.appealStatus === "pending" ? " · appeal pending" : ""}
                  </span>
                  {canManage && (
                    <span className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => restore(member)} loading={busy === `restore-${member.id}`}>
                        <UserRoundCheck /> Restore
                      </Button>
                      {member.appealStatus === "pending" && (
                        <>
                          <Button size="sm" onClick={() => appeal(member, true)}>Accept appeal</Button>
                          <Button size="sm" variant="ghost" onClick={() => appeal(member, false)}>Reject</Button>
                        </>
                      )}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite to {project.title}</DialogTitle>
            <DialogDescription>
              Only registered PaceUp accounts can be invited. The person must accept before joining.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={invite} className="space-y-3">
            <Field label="Email" required hint={lookup ?? "We check that this account exists before sending."}>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={checkEmail}
                placeholder="teammate@example.com"
              />
            </Field>
            <Field label="Role" required>
              <Select value={role} onValueChange={(v) => setRole(v as ProjectRole)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["manager", "lead", "reviewer", "contributor", "viewer"] as ProjectRole[]).map((r) => (
                    <SelectItem key={r} value={r}>
                      {PROJECT_ROLE_META[r].label} — {PROJECT_ROLE_META[r].description}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Message (optional)">
              <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={2} maxLength={500} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInviteOpen(false)} disabled={busy === "invite"}>
                Cancel
              </Button>
              <Button type="submit" loading={busy === "invite"} disabled={!email.trim()}>
                Send invitation
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(action)} onOpenChange={(open) => !open && setAction(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {action?.kind === "suspend" ? "Suspend" : "Remove"} {action?.member.user?.name ?? "member"}?
            </DialogTitle>
            <DialogDescription>
              A reason is required and is sent to the member with your name. Suspended members can appeal; removed
              members must be re-invited. AI never makes this decision.
            </DialogDescription>
          </DialogHeader>
          <Field label="Reason" required>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={1000} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAction(null)} disabled={Boolean(busy)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmAction} loading={busy === action?.kind}>
              <UserMinus /> {action?.kind === "suspend" ? "Suspend member" : "Remove member"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
