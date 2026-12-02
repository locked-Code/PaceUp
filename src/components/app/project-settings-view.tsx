"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ProjectBundle } from "@/server/services/projects";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { OtpInput } from "@/components/ui/otp-input";
import { ProjectForm } from "@/components/app/project-form";
import { JoinSettingsCard } from "@/components/app/join-settings-card";
import { MethodologyCard } from "@/components/app/methodology-card";
import { removeProjectPasscodeAction, setProjectPasscodeAction } from "@/server/actions/passcodes";
import { formatDate } from "@/lib/utils";

function ProjectPasscodeCard({ projectId, hasPasscode }: { projectId: string; hasPasscode: boolean }) {
  const router = useRouter();
  const [passcode, setPasscode] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState<"save" | "remove" | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy("save");
    const result = await setProjectPasscodeAction({ projectId, passcode, confirm });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setPasscode("");
    setConfirm("");
    toast.success(result.message ?? "Project passcode set.");
    router.refresh();
  }

  async function remove() {
    setBusy("remove");
    const result = await removeProjectPasscodeAction({ projectId });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Project passcode removed.");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Project passcode</CardTitle>
        <CardDescription>
          {hasPasscode
            ? "This workspace asks for a 5-digit passcode before it opens. Owners and managers can replace or remove it."
            : "Optionally lock this workspace with its own 5-digit passcode. It is separate from your app passcode."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={save} className="space-y-3">
          <div>
            <p className="mb-1.5 text-[12px] font-medium">{hasPasscode ? "New passcode" : "Passcode"}</p>
            <OtpInput
              length={5}
              value={passcode}
              onChange={setPasscode}
              disabled={busy !== null}
              label="Project passcode"
            />
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-medium">Confirm passcode</p>
            <OtpInput
              length={5}
              value={confirm}
              onChange={setConfirm}
              disabled={busy !== null}
              label="Confirm project passcode"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy !== null || passcode.length !== 5 || confirm.length !== 5}>
              {busy === "save" ? "Saving…" : hasPasscode ? "Replace passcode" : "Set project passcode"}
            </Button>
            {hasPasscode && (
              <Button type="button" variant="outline" onClick={() => void remove()} disabled={busy !== null}>
                {busy === "remove" ? "Removing…" : "Remove passcode"}
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function ProjectSettingsView({ bundle, canEdit }: { bundle: ProjectBundle; canEdit: boolean }) {
  const { project } = bundle;

  if (!canEdit) {
    return (
      <div className="space-y-4">
        <Alert variant="info">
          Only the project owner can change project settings. You have view-only access here; your own security
          settings live in your account.
        </Alert>
        <Card>
          <CardHeader>
            <CardTitle>Security</CardTitle>
            <CardDescription>
              The project passcode and join code are managed by the owner. You can manage your personal app passcode
              and devices from your account security settings.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <a href="/app/settings">Open my security settings</a>
            </Button>
          </CardContent>
        </Card>
        <JoinSettingsCard project={project} canEdit={false} />
        <Card>
          <CardHeader>
            <CardTitle>Project configuration</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-[13px] sm:grid-cols-2">
            <div>
              <p className="text-muted-foreground">Structure</p>
              <p className="font-medium">
                {project.hierarchyLabels.level1} → {project.hierarchyLabels.level2} → Task
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Methodology</p>
              <p className="font-medium capitalize">{project.methodology ?? "hybrid"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Timezone</p>
              <p className="font-medium">{project.timezone}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Parallel phases</p>
              <p className="font-medium">{project.allowParallelPhases ? "Allowed" : "Not allowed"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Parallel batches</p>
              <p className="font-medium">{project.allowParallelBatches ? "Allowed" : "Not allowed"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Activated</p>
              <p className="font-medium">{project.activatedAt ? formatDate(project.activatedAt) : "Not yet"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Duration</p>
              <p className="font-medium">
                {formatDate(project.startDate)} → {formatDate(project.endDate)}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Alert variant="warning">
        Changing the project window is refused while out-of-range tasks exist. Approved tasks are locked history, and
        activation status changes are recorded in the activity log and audit trail.
      </Alert>
      <ProjectForm mode="edit" project={project} defaultTimezone={project.timezone} />
      <ProjectPasscodeCard projectId={project.id} hasPasscode={bundle.hasPasscode} />
      <MethodologyCard project={project} canEdit />
      <JoinSettingsCard project={project} canEdit />
    </div>
  );
}
