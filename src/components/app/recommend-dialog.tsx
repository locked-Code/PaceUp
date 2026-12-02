"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Quote } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createRecommendationAction } from "@/server/actions/portfolio";

export function RecommendDialog({
  toUserId,
  toName,
  projects,
  orgId = null,
}: {
  toUserId: string;
  toName: string;
  projects: { id: string; title: string }[];
  orgId?: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [projectId, setProjectId] = React.useState(projects[0]?.id ?? "");
  const [message, setMessage] = React.useState("");
  const [tags, setTags] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    setBusy(true);
    const result = await createRecommendationAction({
      projectId: orgId ? null : projectId,
      orgId: orgId ?? null,
      toUserId,
      message: message.trim(),
      tags: tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean)
        .slice(0, 6),
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Recommendation posted.");
    setOpen(false);
    setMessage("");
    setTags("");
    router.refresh();
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Quote /> Recommend
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Recommend {toName}</DialogTitle>
            <DialogDescription>
              Recommendations appear on their portfolio and profile. You can recommend from a shared project or from
              your organization.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {!orgId && (
              <Field label="Project" required>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((project) => (
                      <SelectItem key={project.id} value={project.id}>
                        {project.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field label="Recommendation" required hint="Minimum 20 characters. Be specific about their contribution.">
              <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={1000} />
            </Field>
            <Field label="Skill tags (optional)" hint="Comma separated, up to six.">
              <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="research, facilitation, QA" />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={submit} loading={busy} disabled={(!orgId && !projectId) || message.trim().length < 20}>
              Post recommendation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
