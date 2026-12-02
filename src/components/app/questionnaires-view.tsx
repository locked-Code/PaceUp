"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardList, Plus, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { QuestionnaireStatus } from "@/lib/types";
import type { ManageableTargets, QuestionnaireSummary } from "@/server/services/questionnaires";
import { formatDate } from "@/lib/utils";
import { createQuestionnaireAction } from "@/server/actions/questionnaires";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DatePicker } from "@/components/ui/calendar";
import { EmptyState } from "@/components/ui/empty-state";

const STATUS_VARIANT: Record<QuestionnaireStatus, "success" | "muted" | "warning"> = {
  open: "success",
  draft: "warning",
  closed: "muted",
};

const SCOPES = [
  { value: "platform", label: "Platform-wide" },
  { value: "organization", label: "Organization" },
  { value: "project", label: "Project" },
] as const;

interface DraftQuestion {
  key: string;
  prompt: string;
  type: "short_text" | "long_text" | "single_choice" | "rating";
  options: string;
  required: boolean;
}

function newQuestion(): DraftQuestion {
  return { key: crypto.randomUUID(), prompt: "", type: "short_text", options: "", required: false };
}

export function QuestionnairesView({
  summaries,
  targets,
  fixedScope,
}: {
  summaries: QuestionnaireSummary[];
  targets: ManageableTargets;
  fixedScope?: "platform";
}) {
  const router = useRouter();
  const [builderOpen, setBuilderOpen] = React.useState(false);

  const waiting = summaries.filter((entry) => entry.questionnaire.status === "open" && !entry.answered && !entry.canManage);
  const answered = summaries.filter((entry) => entry.answered);
  const managing = summaries.filter((entry) => entry.canManage);

  const canCreate =
    targets.canPlatform || targets.orgs.length > 0 || targets.projects.length > 0 || Boolean(fixedScope);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] text-muted-foreground">
          {waiting.length} waiting for you · {managing.length} you manage · {answered.length} answered
        </p>
        {canCreate && (
          <Button onClick={() => setBuilderOpen(true)}>
            <Plus /> New questionnaire
          </Button>
        )}
      </div>

      <section>
        <h2 className="mb-2 text-[13px] font-semibold">Waiting for your answers</h2>
        {waiting.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="size-5" />}
            title="Nothing to answer"
            description="Open questionnaires addressed to you appear here."
          />
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {waiting.map((entry) => (
              <Card key={entry.questionnaire.id}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="info">{entry.targetLabel}</Badge>
                    <Badge variant={STATUS_VARIANT[entry.questionnaire.status]}>{entry.questionnaire.status}</Badge>
                    {entry.questionnaire.anonymous && <Badge variant="muted">Anonymous</Badge>}
                  </div>
                  <p className="text-[14px] font-semibold">{entry.questionnaire.title}</p>
                  <p className="line-clamp-2 text-[12px] text-muted-foreground">{entry.questionnaire.description}</p>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{entry.questionnaire.questions.length} questions</span>
                    <span>
                      {entry.responseCount}/{entry.audienceCount} answered
                      {entry.questionnaire.closesAt ? ` · closes ${formatDate(entry.questionnaire.closesAt)}` : ""}
                    </span>
                  </div>
                  <Button asChild size="sm" className="w-full">
                    <Link href={`/app/questionnaires/${entry.questionnaire.id}`}>
                      <Send /> Answer now
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-[13px] font-semibold">Questionnaires you manage</h2>
        {managing.length === 0 ? (
          <EmptyState title="You have not created one yet" description="Create a questionnaire for your team or organization." />
        ) : (
          <div className="space-y-2">
            {managing.map((entry) => {
              const pct = entry.audienceCount > 0 ? Math.round((entry.responseCount / entry.audienceCount) * 100) : 0;
              return (
                <div key={entry.questionnaire.id} className="rounded-[6px] border border-border bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <Badge variant="muted">{entry.targetLabel}</Badge>
                      <Badge variant={STATUS_VARIANT[entry.questionnaire.status]}>{entry.questionnaire.status}</Badge>
                      <p className="truncate text-[13px] font-semibold">{entry.questionnaire.title}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        {entry.responseCount}/{entry.audienceCount} responses
                      </span>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/app/questionnaires/${entry.questionnaire.id}`}>Open</Link>
                      </Button>
                    </div>
                  </div>
                  <Progress value={pct} className="mt-2 h-1.5" />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {answered.length > 0 && (
        <section>
          <h2 className="mb-2 text-[13px] font-semibold">Answered</h2>
          <div className="space-y-1.5">
            {answered.map((entry) => (
              <div
                key={entry.questionnaire.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border/70 px-3 py-2 text-[12px]"
              >
                <span className="font-medium">{entry.questionnaire.title}</span>
                <span className="text-muted-foreground">{entry.targetLabel} · response saved</span>
                <Link href={`/app/questionnaires/${entry.questionnaire.id}`} className="text-primary hover:underline">
                  Review
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {builderOpen && (
        <QuestionnaireBuilder
          targets={targets}
          fixedScope={fixedScope}
          onClose={() => setBuilderOpen(false)}
          onCreated={() => {
            setBuilderOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function QuestionnaireBuilder({
  targets,
  fixedScope,
  onClose,
  onCreated,
}: {
  targets: ManageableTargets;
  fixedScope?: "platform";
  onClose: () => void;
  onCreated: () => void;
}) {
  const [scope, setScope] = React.useState<"platform" | "organization" | "project">(
    fixedScope ?? (targets.canPlatform ? "platform" : targets.orgs.length ? "organization" : "project")
  );
  const [orgId, setOrgId] = React.useState(targets.orgs[0]?.id ?? "");
  const [projectId, setProjectId] = React.useState(targets.projects[0]?.id ?? "");
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [closesAt, setClosesAt] = React.useState<string | null>(null);
  const [anonymous, setAnonymous] = React.useState(false);
  const [questions, setQuestions] = React.useState<DraftQuestion[]>([newQuestion()]);
  const [busy, setBusy] = React.useState(false);

  function updateQuestion(key: string, patch: Partial<DraftQuestion>) {
    setQuestions((prev) => prev.map((question) => (question.key === key ? { ...question, ...patch } : question)));
  }

  async function submit() {
    setBusy(true);
    const result = await createQuestionnaireAction({
      scope,
      orgId: scope === "organization" ? orgId : null,
      projectId: scope === "project" ? projectId : null,
      title,
      description,
      closesAt,
      anonymous,
      questions: questions.map((question) => ({
        prompt: question.prompt,
        type: question.type,
        required: question.required,
        options:
          question.type === "single_choice"
            ? question.options.split(",").map((option) => option.trim()).filter(Boolean)
            : [],
      })),
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Questionnaire published.");
    onCreated();
  }

  const scopeOptions = fixedScope
    ? SCOPES.filter((option) => option.value === fixedScope)
    : SCOPES.filter(
        (option) =>
          (option.value === "platform" && targets.canPlatform) ||
          (option.value === "organization" && targets.orgs.length > 0) ||
          (option.value === "project" && targets.projects.length > 0)
      );

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[88vh] max-w-[720px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New questionnaire</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {!fixedScope && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Audience" required>
                <Select value={scope} onValueChange={(value) => setScope(value as typeof scope)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {scopeOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {scope === "organization" && (
                <Field label="Organization" required>
                  <Select value={orgId} onValueChange={setOrgId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose" />
                    </SelectTrigger>
                    <SelectContent>
                      {targets.orgs.map((org) => (
                        <SelectItem key={org.id} value={org.id}>
                          {org.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              {scope === "project" && (
                <Field label="Project" required>
                  <Select value={projectId} onValueChange={setProjectId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose" />
                    </SelectTrigger>
                    <SelectContent>
                      {targets.projects.map((project) => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              <Field label="Closes on" hint="Optional">
                <DatePicker value={closesAt} onChange={setClosesAt} min={new Date().toISOString().slice(0, 10)} />
              </Field>
            </div>
          )}
          {fixedScope && (
            <Field label="Closes on" hint="Optional">
              <DatePicker value={closesAt} onChange={setClosesAt} min={new Date().toISOString().slice(0, 10)} />
            </Field>
          )}

          <Field label="Title" required>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} placeholder="Q4 team pulse" />
          </Field>
          <Field label="Description" hint="What is this for?">
            <Textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              maxLength={1000}
              placeholder="Two minutes, five questions, anonymous if you prefer."
            />
          </Field>

          <label className="flex items-center gap-2 text-[12px]">
            <input
              type="checkbox"
              checked={anonymous}
              onChange={(event) => setAnonymous(event.target.checked)}
              className="size-4 accent-[hsl(var(--primary))]"
            />
            Hide respondent names from the results view
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="label-caps">Questions</p>
              <Button type="button" size="sm" variant="outline" onClick={() => setQuestions((prev) => [...prev, newQuestion()])}>
                <Plus /> Add question
              </Button>
            </div>
            {questions.map((question, index) => (
              <div key={question.key} className="space-y-2 rounded-[4px] border border-border p-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-muted-foreground">Q{index + 1}</span>
                  <Input
                    value={question.prompt}
                    onChange={(event) => updateQuestion(question.key, { prompt: event.target.value })}
                    placeholder="What do you want to ask?"
                    maxLength={300}
                    className="flex-1"
                  />
                  {questions.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Remove question"
                      onClick={() => setQuestions((prev) => prev.filter((item) => item.key !== question.key))}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-[180px_1fr_auto]">
                  <Select
                    value={question.type}
                    onValueChange={(value) => updateQuestion(question.key, { type: value as DraftQuestion["type"] })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="short_text">Short text</SelectItem>
                      <SelectItem value="long_text">Long text</SelectItem>
                      <SelectItem value="single_choice">Single choice</SelectItem>
                      <SelectItem value="rating">Rating 1–5</SelectItem>
                    </SelectContent>
                  </Select>
                  {question.type === "single_choice" ? (
                    <Input
                      value={question.options}
                      onChange={(event) => updateQuestion(question.key, { options: event.target.value })}
                      placeholder="Options, comma separated"
                    />
                  ) : (
                    <span className="self-center text-[11px] text-muted-foreground">
                      {question.type === "rating" ? "Members pick 1 to 5 stars." : "Free text answer."}
                    </span>
                  )}
                  <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={question.required}
                      onChange={(event) => updateQuestion(question.key, { required: event.target.checked })}
                      className="size-3.5 accent-[hsl(var(--primary))]"
                    />
                    Required
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy} disabled={busy || !title.trim()}>
            Publish questionnaire
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
