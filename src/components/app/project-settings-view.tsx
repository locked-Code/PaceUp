"use client";

import type { ProjectBundle } from "@/server/services/projects";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { ProjectForm } from "@/components/app/project-form";
import { formatDate } from "@/lib/utils";

export function ProjectSettingsView({ bundle, canEdit }: { bundle: ProjectBundle; canEdit: boolean }) {
  const { project } = bundle;

  if (!canEdit) {
    return (
      <div className="space-y-4">
        <Alert variant="info">
          Your project role has read-only access to settings. Ask the owner or a manager to make changes.
        </Alert>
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
    </div>
  );
}
