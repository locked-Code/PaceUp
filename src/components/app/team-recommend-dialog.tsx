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
import { recommendTeamAction } from "@/server/actions/portfolio";

export function TeamRecommendDialog({
  teamId,
  teamName,
  projects,
}: {
  teamId: string;
  teamName: string;
  projects: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [projectId, setProjectId] = React.useState(projects[0]?.id ?? "");
  const [message, setMessage] = React.useState("");
  const [tags, setTags] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    setBusy(true);
    const result = await recommendTeamAction({
      projectId,
      teamId,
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
    toast.success("Team recommendation posted.");
    setOpen(false);
    setMessage("");
    setTags("");
    router.refresh();
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Quote /> Recommend team
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Recommend {teamName}</DialogTitle>
            <DialogDescription>
              Project owners and leads can recommend a team they work with. Recommendations appear on the team portfolio.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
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
            <Field label="Recommendation" required hint="Minimum 20 characters. Say how the team worked and what they delivered.">
              <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={1000} />
            </Field>
            <Field label="Skill tags (optional)" hint="Comma separated, up to six.">
              <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="delivery, research, QA" />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={submit} loading={busy} disabled={!projectId || message.trim().length < 20}>
              Post recommendation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}