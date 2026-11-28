export interface AiFeature {
  id: string;
  label: string;
  description: string;
  context: "project" | "task" | "freeform";
  group: "Planning" | "Delivery" | "Communication" | "Growth";
}

/**
 * Advisory-only assistants. Output is always shown to a person for review —
 * nothing is written to project data, reviews, or member records automatically.
 */
export const AI_FEATURES: AiFeature[] = [
  {
    id: "project_plan",
    label: "Project plan draft",
    description: "Turn a short brief into a structured plan with milestones and phases.",
    context: "project",
    group: "Planning",
  },
  {
    id: "phase_breakdown",
    label: "Phase & batch breakdown",
    description: "Suggest phase/batch structure for this project's goals.",
    context: "project",
    group: "Planning",
  },
  {
    id: "task_breakdown",
    label: "Task breakdown",
    description: "Break a batch of work into concrete, assignable tasks.",
    context: "project",
    group: "Planning",
  },
  {
    id: "acceptance_criteria",
    label: "Acceptance criteria",
    description: "Draft testable acceptance criteria for a task or feature.",
    context: "task",
    group: "Planning",
  },
  {
    id: "scope_statement",
    label: "Scope statement",
    description: "Write an in-scope / out-of-scope statement for alignment.",
    context: "project",
    group: "Planning",
  },
  {
    id: "risk_analysis",
    label: "Risk analysis",
    description: "Identify delivery, budget and dependency risks with mitigations.",
    context: "project",
    group: "Delivery",
  },
  {
    id: "timeline_review",
    label: "Timeline sanity check",
    description: "Review the current schedule for gaps and unrealistic dates.",
    context: "project",
    group: "Delivery",
  },
  {
    id: "blocker_advice",
    label: "Blocker suggestions",
    description: "Ideas to unblock current work, without blaming people.",
    context: "project",
    group: "Delivery",
  },
  {
    id: "quality_checklist",
    label: "Quality checklist",
    description: "Generate a QA checklist for the project's deliverables.",
    context: "project",
    group: "Delivery",
  },
  {
    id: "review_assist",
    label: "Review checklist (advisory)",
    description: "A reviewer checklist. The human decision stays with the reviewer.",
    context: "task",
    group: "Delivery",
  },
  {
    id: "weekly_summary",
    label: "Weekly status summary",
    description: "Summarize progress, blockers and next steps for the week.",
    context: "project",
    group: "Communication",
  },
  {
    id: "stakeholder_update",
    label: "Stakeholder update",
    description: "Write a concise update for people outside the team.",
    context: "project",
    group: "Communication",
  },
  {
    id: "meeting_notes",
    label: "Meeting notes cleanup",
    description: "Turn raw notes into decisions, owners and next actions.",
    context: "freeform",
    group: "Communication",
  },
  {
    id: "message_polish",
    label: "Message polish",
    description: "Rewrite a draft message to be clear, kind and professional.",
    context: "freeform",
    group: "Communication",
  },
  {
    id: "retrospective",
    label: "Retrospective prompts",
    description: "Generate reflection questions for a team retrospective.",
    context: "project",
    group: "Communication",
  },
  {
    id: "portfolio_bio",
    label: "Portfolio bio",
    description: "Draft a short professional bio from the details you provide.",
    context: "freeform",
    group: "Growth",
  },
  {
    id: "skill_suggestions",
    label: "Skill suggestions",
    description: "Suggest skills to highlight based on your project work.",
    context: "project",
    group: "Growth",
  },
];

export function getAiFeature(id: string): AiFeature | null {
  return AI_FEATURES.find((feature) => feature.id === id) ?? null;
}
