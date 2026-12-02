"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Copy, QrCode, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import type { Project } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/alert";
import { Switch } from "@/components/ui/controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { rotateJoinTokenAction, rotateProjectJoinCodeAction, updateJoinSettingsAction } from "@/server/actions/join";

export function JoinSettingsCard({ project, canEdit }: { project: Project; canEdit: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [enabled, setEnabled] = React.useState(project.joinEnabled !== false);
  const [role, setRole] = React.useState<"viewer" | "contributor" | "reviewer">(
    project.joinRole === "contributor" || project.joinRole === "reviewer" ? project.joinRole : "viewer"
  );
  const [token, setToken] = React.useState(project.joinToken ?? "");
  const [version, setVersion] = React.useState(0);
  const [joinCode, setJoinCode] = React.useState<{ code: string; expiresAt: string } | null>(null);

  React.useEffect(() => setToken(project.joinToken ?? ""), [project.joinToken]);

  const link = token ? `${typeof window === "undefined" ? "" : window.location.origin}/join/${token}` : "";

  async function generateCode() {
    setBusy("code");
    const result = await rotateProjectJoinCodeAction(project.id);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setJoinCode({ code: result.data!.code, expiresAt: result.data!.expiresAt });
    toast.success(result.message ?? "Join code created.");
  }

  async function copyCode() {
    if (!joinCode) return;
    try {
      await navigator.clipboard.writeText(joinCode.code);
      toast.success("Join code copied.");
    } catch {
      toast.error("Copy failed — type the code manually.");
    }
  }

  async function save(nextEnabled = enabled, nextRole = role) {
    setBusy("save");
    const result = await updateJoinSettingsAction(project.id, { joinEnabled: nextEnabled, joinRole: nextRole });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Join settings saved.");
    router.refresh();
  }

  async function rotate() {
    if (!window.confirm("Rotate the join code? Every previously shared QR code and link stops working.")) return;
    setBusy("rotate");
    const result = await rotateJoinTokenAction(project.id);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "QR code rotated.");
    setVersion((v) => v + 1);
    router.refresh();
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Join link copied.");
    } catch {
      toast.error("Copy failed — select the link manually.");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <QrCode className="size-4" /> QR & code join
        </CardTitle>
        <CardDescription>
          Every project has a QR code with its logo at the center. Scanning opens a project overview with a Join
          Project button. Rotate the code to revoke every previously shared copy. With no camera, people can type the
          8-character join code instead.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="w-fit rounded-lg border border-border bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={version}
              src={`/api/projects/${project.id}/qr?v=${version}`}
              alt={`QR code to join ${project.title}`}
              width={168}
              height={168}
              className="size-[168px]"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <Field label="Join link">
              <div className="flex gap-2">
                <input
                  readOnly
                  value={link || "Generating…"}
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-9 min-w-0 flex-1 rounded-[4px] border border-border bg-muted/40 px-2 text-[12px]"
                />
                <Button type="button" variant="outline" size="icon" onClick={copy} aria-label="Copy join link">
                  <Copy />
                </Button>
              </div>
            </Field>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-[4px] border border-border px-3 py-2 text-[12px]">
                <span>Joining {enabled ? "open" : "paused"}</span>
                <Switch
                  checked={enabled}
                  disabled={!canEdit}
                  onCheckedChange={(checked) => {
                    setEnabled(checked);
                    void save(checked, role);
                  }}
                />
              </div>
              <Field label="Role on join">
                <Select
                  value={role}
                  disabled={!canEdit}
                  onValueChange={(value) => {
                    const next = value as "viewer" | "contributor" | "reviewer";
                    setRole(next);
                    void save(enabled, next);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="viewer">Viewer — read only</SelectItem>
                    <SelectItem value="contributor">Contributor — assigned tasks</SelectItem>
                    <SelectItem value="reviewer">Reviewer — review submissions</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
            {canEdit && (
              <Button variant="outline" size="sm" onClick={rotate} loading={busy === "rotate"}>
                <RefreshCw /> Rotate join code
              </Button>
            )}
            <p className="text-[11px] text-muted-foreground">
              Join codes only work while the project is active. Removed members need a fresh invitation, not a QR.
            </p>
          </div>
        </div>

        <div className="rounded-[6px] border border-border bg-muted/20 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-medium">8-character join code</p>
              <p className="text-[11px] text-muted-foreground">
                For people who cannot scan. Codes expire after 7 days; generating a new one revokes the previous code.
              </p>
            </div>
            <div className="flex gap-2">
              {canEdit && (
                <Button variant="outline" size="sm" onClick={generateCode} loading={busy === "code"}>
                  <RefreshCw /> {joinCode ? "New code" : "Generate code"}
                </Button>
              )}
              {joinCode && (
                <Button variant="outline" size="sm" onClick={copyCode}>
                  <Copy /> Copy
                </Button>
              )}
            </div>
          </div>
          {joinCode && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span className="rounded-[4px] border border-border bg-card px-3 py-1.5 font-mono text-[20px] tracking-[0.3em]">
                {joinCode.code}
              </span>
              <span className="text-[11px] text-muted-foreground">
                Expires {new Date(joinCode.expiresAt).toLocaleString()}. It is shown once — generate a new one if lost.
              </span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}