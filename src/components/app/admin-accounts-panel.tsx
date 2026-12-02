"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldPlus } from "lucide-react";
import { toast } from "sonner";
import type { AdminAccountRow } from "@/server/services/admin-accounts";
import { timeAgo } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { UserAvatar } from "@/components/ui/avatar";
import { createAdminAccountAction, resetAdminPasswordAction } from "@/server/actions/admin-accounts";

export function AdminAccountsPanel({
  accounts,
  currentUserId,
}: {
  accounts: AdminAccountRow[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [resetTarget, setResetTarget] = React.useState<AdminAccountRow | null>(null);
  const [resetPassword, setResetPassword] = React.useState("");
  const [resetConfirm, setResetConfirm] = React.useState("");
  const [resetting, setResetting] = React.useState(false);

  async function create() {
    setCreating(true);
    const result = await createAdminAccountAction({ name, email, password });
    setCreating(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message, { description: `${result.data?.email ?? email} signs in from the normal login page.` });
    setName("");
    setEmail("");
    setPassword("");
    router.refresh();
  }

  async function reset() {
    if (!resetTarget) return;
    if (resetPassword !== resetConfirm) {
      toast.error("Passwords do not match.");
      return;
    }
    setResetting(true);
    const result = await resetAdminPasswordAction({ userId: resetTarget.id, password: resetPassword });
    setResetting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message);
    setResetTarget(null);
    setResetPassword("");
    setResetConfirm("");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldPlus className="size-4" /> Admin portal accounts
        </CardTitle>
        <CardDescription>
          Sign-in accounts with access to this console. Passwords are hashed with bcrypt before storage and are never
          shown again anywhere. Minimum 8 characters with an uppercase letter, a lowercase letter and a number.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Full name">
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Boniface Fonju" autoComplete="off" />
          </Field>
          <Field label="Email">
            <Input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              autoComplete="off"
            />
          </Field>
          <Field label="Password">
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
              autoComplete="new-password"
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={create} disabled={creating || !name.trim() || !email.trim() || !password}>
            {creating ? "Creating…" : "Create admin account"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Prefer promoting an existing member? Use the role control in the table below — both paths are audited.
          </p>
        </div>

        <div className="divide-y divide-border rounded-lg border">
          {accounts.map((account) => (
            <div key={account.id} className="flex flex-wrap items-center gap-3 p-3">
              <UserAvatar name={account.name} size={32} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {account.name}
                  {account.id === currentUserId && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}
                </p>
                <p className="truncate text-xs text-muted-foreground">{account.email}</p>
              </div>
              <Badge variant={account.status === "active" ? "success" : "warning"}>{account.status}</Badge>
              <span className="hidden text-xs text-muted-foreground sm:block">
                {account.lastLoginAt ? `Last sign-in ${timeAgo(account.lastLoginAt)}` : "Never signed in"}
              </span>
              <Button variant="outline" size="sm" onClick={() => setResetTarget(account)}>
                <KeyRound className="size-3.5" /> Set password
              </Button>
            </div>
          ))}
        </div>
      </CardContent>

      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setResetTarget(null);
            setResetPassword("");
            setResetConfirm("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set a new password</DialogTitle>
            <DialogDescription>
              {resetTarget?.email} will be signed out on every device and must use the new password next time. The
              password itself is not stored in readable form and cannot be retrieved later.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="New password">
              <Input
                type="password"
                value={resetPassword}
                onChange={(event) => setResetPassword(event.target.value)}
                autoComplete="new-password"
              />
            </Field>
            <Field label="Confirm password" error={resetConfirm && resetConfirm !== resetPassword ? "Passwords do not match." : undefined}>
              <Input
                type="password"
                value={resetConfirm}
                onChange={(event) => setResetConfirm(event.target.value)}
                autoComplete="new-password"
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={reset}
              disabled={resetting || !resetPassword || resetPassword !== resetConfirm}
            >
              {resetting ? "Saving…" : "Update password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
