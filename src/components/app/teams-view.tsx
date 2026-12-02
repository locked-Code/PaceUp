"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Crown, GripVertical, Network, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { TeamView } from "@/server/services/teams";
import type { ProjectBundle } from "@/server/services/projects";
import { TEAM_DEFAULT_COLORS } from "@/lib/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, Field } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  assignTeamMemberAction,
  createTeamAction,
  delegateAssistantAction,
  deleteTeamAction,
  removeTeamMemberAction,
  revokeAssistantAction,
  updateTeamAction,
} from "@/server/actions/teams";
import { RemovalDialog } from "@/components/app/removal-dialog";

const ASSISTANT_CAPABILITIES = [
  ["structure.manage", "Edit plan structure"],
  ["task.create", "Create tasks"],
  ["task.edit", "Edit tasks"],
  ["task.assign", "Assign tasks"],
  ["task.review", "Review submissions"],
  ["members.view", "View members"],
  ["members.invite", "Invite members"],
  ["chat.post", "Post in chat"],
  ["resource.upload", "Upload files"],
  ["poll.manage", "Manage polls"],
  ["project.report", "View reports"],
] as const;

interface TeamFormState {
  name: string;
  description: string;
  parentTeamId: string;
  leadId: string;
  minMembers: string;
  maxMembers: string;
  color: string;
  tags: string;
}

const EMPTY_FORM: TeamFormState = {
  name: "",
  description: "",
  parentTeamId: "none",
  leadId: "none",
  minMembers: "1",
  maxMembers: "12",
  color: TEAM_DEFAULT_COLORS[0],
  tags: "",
};

export function TeamsView({
  projectId,
  bundle,
  teams,
  canManage,
  canDelegate,
  subteamsAllowed,
  assistantsAllowed,
  teamsLimit,
  planName,
}: {
  projectId: string;
  bundle: ProjectBundle;
  teams: TeamView[];
  canManage: boolean;
  canDelegate: boolean;
  subteamsAllowed: boolean;
  assistantsAllowed: boolean;
  teamsLimit: number;
  planName: string;
}) {
  const router = useRouter();
  const activeMembers = bundle.members.filter((m) => m.status === "active" && m.user);
  const [busy, setBusy] = React.useState(false);
  const [dialog, setDialog] = React.useState<"create" | "edit" | null>(null);
  const [editing, setEditing] = React.useState<TeamView | null>(null);
  const [form, setForm] = React.useState<TeamFormState>(EMPTY_FORM);
  const [dragged, setDragged] = React.useState<string | null>(null);
  const [draggingOver, setDraggingOver] = React.useState<string | null>(null);
  const [reparenting, setReparenting] = React.useState<{ team: TeamView; parentId: string } | null>(null);
  const [removeTarget, setRemoveTarget] = React.useState<{ team: TeamView; userId: string; name: string } | null>(null);

  const [assistantMember, setAssistantMember] = React.useState<string>("");
  const [assistantCaps, setAssistantCaps] = React.useState<string[]>(["task.edit", "chat.post"]);
  const [assistantDays, setAssistantDays] = React.useState("7");

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY_FORM, color: TEAM_DEFAULT_COLORS[teams.length % TEAM_DEFAULT_COLORS.length] });
    setDialog("create");
  }

  function openEdit(team: TeamView) {
    setEditing(team);
    setForm({
      name: team.name,
      description: team.description ?? "",
      parentTeamId: team.parentTeamId ?? "none",
      leadId: team.leadId ?? "none",
      minMembers: String(team.minMembers),
      maxMembers: String(team.maxMembers),
      color: team.color,
      tags: team.tags.join(", "),
    });
    setDialog("edit");
  }

  function payload(state: TeamFormState) {
    return {
      name: state.name,
      description: state.description.trim() || undefined,
      parentTeamId: state.parentTeamId === "none" ? null : state.parentTeamId,
      leadId: state.leadId === "none" ? null : state.leadId,
      minMembers: Number(state.minMembers) || 1,
      maxMembers: Number(state.maxMembers) || 12,
      color: state.color,
      tags: state.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    };
  }

  async function save() {
    if (!form.name.trim()) {
      toast.error("Name the team first.");
      return;
    }
    setBusy(true);
    const result =
      dialog === "create"
        ? await createTeamAction(projectId, payload(form))
        : await updateTeamAction(projectId, editing!.id, payload(form));
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Saved.");
    setDialog(null);
    router.refresh();
  }

  async function removeTeam(team: TeamView) {
    if (!window.confirm(`Delete “${team.name}”? Members stay in the project and move up one level.`)) return;
    const result = await deleteTeamAction(projectId, team.id);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(result.message ?? "Team deleted.");
      router.refresh();
    }
  }

  async function addMember(team: TeamView, userId: string) {
    const result = await assignTeamMemberAction(projectId, { teamId: team.id, userId, isLead: false });
    if (!result.ok) toast.error(result.error);
    else {
      toast.success("Added to team.");
      router.refresh();
    }
  }

  async function removeMember(team: TeamView, userId: string, reasons: string[], note: string) {
    const result = await removeTeamMemberAction(projectId, team.id, userId, { reasons, note });
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(result.message ?? "Removed from team.");
      setRemoveTarget(null);
      router.refresh();
    }
  }

  async function confirmReparent() {
    if (!reparenting) return;
    const { team, parentId } = reparenting;
    setBusy(true);
    const result = await updateTeamAction(projectId, team.id, {
      name: team.name,
      description: team.description,
      parentTeamId: parentId,
      leadId: team.leadId,
      minMembers: team.minMembers,
      maxMembers: team.maxMembers,
      color: team.color,
      tags: team.tags,
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Org chart updated.");
    setReparenting(null);
    router.refresh();
  }

  async function delegate() {
    if (!assistantMember) {
      toast.error("Choose a member.");
      return;
    }
    setBusy(true);
    const expiresAt = new Date(Date.now() + (Number(assistantDays) || 7) * 86_400_000).toISOString();
    const result = await delegateAssistantAction(projectId, {
      memberId: assistantMember,
      capabilities: assistantCaps,
      expiresAt,
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Assistant delegated.");
    setAssistantMember("");
    router.refresh();
  }

  async function revoke(memberId: string) {
    const result = await revokeAssistantAction(projectId, memberId);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success("Assistant access revoked.");
      router.refresh();
    }
  }

  const childrenOf = (parentId: string | null) =>
    teams.filter((team) => (team.parentTeamId ?? null) === parentId);

  function renderTeam(team: TeamView, depth: number) {
    const kids = childrenOf(team.id);
    const available = activeMembers.filter((m) => !team.members.some((tm) => tm.userId === m.userId));
    return (
      <li key={team.id} className={depth ? "ml-4 border-l border-dashed border-border pl-4 sm:ml-6 sm:pl-6" : ""}>
        <div
          draggable={canManage && team.name !== "General"}
          onDragStart={(event) => {
            if (team.name === "General" && !team.parentTeamId) return;
            setDragged(team.id);
            event.dataTransfer.effectAllowed = "move";
          }}
          onDragEnd={() => {
            setDragged(null);
            setDraggingOver(null);
          }}
          onDragOver={(event) => {
            if (!canManage || !dragged || dragged === team.id) return;
            event.preventDefault();
            setDraggingOver(team.id);
          }}
          onDragLeave={() => setDraggingOver((current) => (current === team.id ? null : current))}
          onDrop={(event) => {
            event.preventDefault();
            setDraggingOver(null);
            if (!dragged || dragged === team.id) return;
            const moved = teams.find((t) => t.id === dragged);
            setDragged(null);
            if (!moved) return;
            setReparenting({ team: moved, parentId: team.id });
          }}
          className={`rounded-lg border bg-background p-3 transition-colors ${
            draggingOver === team.id ? "border-primary ring-2 ring-primary/25" : "border-border"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2.5">
              {canManage && team.name !== "General" && (
                <GripVertical className="mt-0.5 size-4 shrink-0 cursor-grab text-muted-foreground" aria-hidden />
              )}
              <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: team.color }} aria-hidden />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[13px] font-semibold">{team.name}</p>
                  <Badge variant="outline">
                    {team.members.length}/{team.maxMembers}
                  </Badge>
                  {team.leadName && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Crown className="size-3 text-amber-500" /> {team.leadName}
                    </span>
                  )}
                  {team.depth > 0 && <span className="text-[10px] text-muted-foreground">level {team.depth + 1}</span>}
                </div>
                {team.description && <p className="mt-0.5 text-[12px] text-muted-foreground">{team.description}</p>}
                {team.tags.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {team.tags.map((tag) => (
                      <span key={tag} className="rounded-[3px] bg-muted px-1.5 py-0.5 text-[10px]">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {canManage && (
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(team)}>
                  Edit
                </Button>
                {team.name !== "General" && (
                  <Button variant="ghost" size="sm" onClick={() => removeTeam(team)} aria-label={`Delete ${team.name}`}>
                    <Trash2 />
                  </Button>
                )}
              </div>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {team.members.map((member) => (
              <span
                key={member.userId}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 py-0.5 pl-0.5 pr-1.5 text-[11px]"
              >
                <span className="grid size-5 place-items-center overflow-hidden rounded-full bg-background text-[9px] font-semibold">
                  {member.avatarUrl ? (
                    <img src={member.avatarUrl} alt="" width={20} height={20} className="size-full object-cover" />
                  ) : (
                    member.name.slice(0, 1).toUpperCase()
                  )}
                </span>
                {member.name}
                {member.isLead && <Crown className="size-2.5 text-amber-500" />}
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setRemoveTarget({ team, userId: member.userId, name: member.name })}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={`Remove ${member.name} from ${team.name}`}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
            {team.members.length < team.minMembers && (
              <Badge variant="warning">Needs {team.minMembers - team.members.length} more</Badge>
            )}
            {canManage && available.length > 0 && (
              <select
                className="h-7 rounded-[4px] border border-border bg-background px-1.5 text-[11px] text-muted-foreground"
                defaultValue=""
                onChange={(event) => {
                  if (event.target.value) void addMember(team, event.target.value);
                  event.target.value = "";
                }}
                aria-label={`Add a member to ${team.name}`}
              >
                <option value="">+ Add member</option>
                {available.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.user!.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        {kids.length > 0 && <ul className="mt-2 space-y-2">{kids.map((kid) => renderTeam(kid, depth + 1))}</ul>}
      </li>
    );
  }

  const roots = childrenOf(null);
  const assistants = activeMembers.filter(
    (m) => m.assistantForId && m.assistantExpiresAt && new Date(m.assistantExpiresAt).getTime() > Date.now()
  );
  const delegableMembers = activeMembers.filter((m) => m.role !== "owner");

  return (
    <div className="space-y-4">
      {!subteamsAllowed && (
        <Alert variant="info">
          The {planName} plan includes one team per project. Upgrade to Pro or above to create nested teams and an org
          chart.
        </Alert>
      )}

      <Card>
        <CardHeader className="flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Network className="size-4" /> Org chart
            </CardTitle>
            <CardDescription>
              {teams.length} of {teamsLimit} team{teamsLimit === 1 ? "" : "s"} · three levels maximum.{" "}
              {canManage ? "Drag a team onto another to re-parent it." : "Ask a project editor to change the structure."}
            </CardDescription>
          </div>
          {canManage && (
            <Button size="sm" onClick={openCreate}>
              <Plus /> New team
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">{roots.map((team) => renderTeam(team, 0))}</ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4" /> Time-bound assistants
          </CardTitle>
          <CardDescription>
            Delegate specific capabilities for a limited number of days. Grants expire automatically and every
            delegation is audited. Assistants never receive the owner role or delete rights.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!assistantsAllowed ? (
            <Alert variant="info">Assistant delegation is part of the Pro plan and above.</Alert>
          ) : !canDelegate ? (
            <p className="text-[13px] text-muted-foreground">Only the owner or a manager can delegate assistant access.</p>
          ) : (
            <>
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_160px_120px]">
                <Field label="Member">
                  <Select value={assistantMember} onValueChange={setAssistantMember}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a member" />
                    </SelectTrigger>
                    <SelectContent>
                      {delegableMembers.map((member) => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.user!.name} · {member.role}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Duration (days)">
                  <Input
                    type="number"
                    min={1}
                    max={90}
                    value={assistantDays}
                    onChange={(e) => setAssistantDays(e.target.value)}
                  />
                </Field>
                <div className="flex items-end">
                  <Button onClick={delegate} loading={busy} className="w-full">
                    Delegate
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {ASSISTANT_CAPABILITIES.map(([value, label]) => {
                  const checked = assistantCaps.includes(value);
                  return (
                    <label
                      key={value}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[11.5px] ${
                        checked ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        onChange={(event) =>
                          setAssistantCaps((prev) =>
                            event.target.checked ? [...prev, value] : prev.filter((cap) => cap !== value)
                          )
                        }
                      />
                      {label}
                    </label>
                  );
                })}
              </div>
            </>
          )}

          {assistants.length > 0 && (
            <ul className="divide-y divide-border/70">
              {assistants.map((member) => (
                <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium">{member.user!.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {(member.assistantCapabilities ?? []).length} capabilities · expires{" "}
                      {new Date(member.assistantExpiresAt!).toLocaleDateString("en-US")}
                    </p>
                  </div>
                  {canDelegate && (
                    <Button variant="outline" size="sm" onClick={() => revoke(member.id)}>
                      Revoke
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialog !== null} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{dialog === "create" ? "New team" : `Edit ${editing?.name}`}</DialogTitle>
            <DialogDescription>
              Teams can nest up to three levels. Minimum and maximum headcount are shown as roster guidance.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" className="sm:col-span-2">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} />
            </Field>
            <Field label="Parent team">
              <Select value={form.parentTeamId} onValueChange={(v) => setForm({ ...form, parentTeamId: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Top level</SelectItem>
                  {teams
                    .filter((team) => team.id !== editing?.id && team.depth < 2)
                    .map((team) => (
                      <SelectItem key={team.id} value={team.id}>
                        {team.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Lead">
              <Select value={form.leadId} onValueChange={(v) => setForm({ ...form, leadId: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No lead yet</SelectItem>
                  {activeMembers.map((member) => (
                    <SelectItem key={member.userId} value={member.userId}>
                      {member.user!.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Minimum headcount">
              <Input
                type="number"
                min={1}
                value={form.minMembers}
                onChange={(e) => setForm({ ...form, minMembers: e.target.value })}
              />
            </Field>
            <Field label="Maximum headcount">
              <Input
                type="number"
                min={1}
                value={form.maxMembers}
                onChange={(e) => setForm({ ...form, maxMembers: e.target.value })}
              />
            </Field>
            <Field label="Description" className="sm:col-span-2">
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                maxLength={500}
              />
            </Field>
            <Field label="Tags" hint="Comma separated" className="sm:col-span-2">
              <Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
            </Field>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Color</Label>
              <div className="flex flex-wrap gap-1.5">
                {TEAM_DEFAULT_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setForm({ ...form, color })}
                    className={`size-6 rounded-[4px] border-2 ${form.color === color ? "border-foreground" : "border-transparent"}`}
                    style={{ backgroundColor: color }}
                    aria-label={`Use ${color}`}
                  />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={save} loading={busy}>
              {dialog === "create" ? "Create team" : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(reparenting)} onOpenChange={(open) => !open && setReparenting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move “{reparenting?.team.name}”?</DialogTitle>
            <DialogDescription>
              This changes who reports under whom. Only project editors can do this, the change is recorded in the
              activity log, and capabilities are not altered — it is a reporting line, not a permission grant.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-border bg-muted/40 p-3 text-[12px]">
            New parent: <strong>{teams.find((team) => team.id === reparenting?.parentId)?.name}</strong>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReparenting(null)} disabled={busy}>
              Keep current structure
            </Button>
            <Button onClick={confirmReparent} loading={busy}>
              Move team
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RemovalDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        title={`Remove ${removeTarget?.name ?? "member"} from ${removeTarget?.team.name ?? "team"}?`}
        description="They leave this team but stay on the project. The reason is recorded and appears on their portfolio."
        actionLabel="Remove from team"
        onConfirm={(reasons, note) => {
          if (removeTarget) void removeMember(removeTarget.team, removeTarget.userId, reasons, note);
        }}
      />
    </div>
  );
}