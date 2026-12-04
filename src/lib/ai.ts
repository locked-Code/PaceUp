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
    id: "exam_questions",
    label: "Exam questions",
    description: "Draft MCQ and structured questions for lecturer review — never published automatically.",
    context: "freeform",
    group: "Growth",
  },
  {
    id: "admin_briefing",
    label: "Platform briefing",
    description: "Read-only aggregate briefing for the platform administrator.",
    context: "freeform",
    group: "Growth",
  },
  {
    id: "org_insights",
    label: "Organization insights",
    description: "Read-only advisory analysis of seats, activity and AI usage across the organization.",
    context: "freeform",
    group: "Growth",
  },
  {
    id: "institution_insights",
    label: "Institution insights",
    description: "Read-only advisory analysis of cohorts, supervision and engagement across the institution.",
    context: "freeform",
    group: "Growth",
  },
  {
    id: "supervision_insights",
    label: "Supervision insights",
    description: "Read-only advisory summary of supervised milestones, feedback and meeting cadence.",
    context: "freeform",
    group: "Growth",
  },
  {
    id: "project_proposal",
    label: "Project proposal",
    description: "Review the whole project and propose concrete tasks your team can apply in one click.",
    context: "project",
    group: "Planning",
  },
  {
    id: "canvas_diagram",
    label: "Canvas diagram",
    description: "Generate a diagram (flow, UML, use case, ER) from the project tree.",
    context: "project",
    group: "Planning",
  },
  {
    id: "project_overview",
    label: "Project overview",
    description: "Write a clear project overview from a short brief.",
    context: "freeform",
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
    id: "invite_letter",
    label: "Invitation letter",
    description: "Write a short invitation for an institution or organization join code.",
    context: "freeform",
    group: "Communication",
  },
  {
    id: "notebook_draft",
    label: "Notebook draft",
    description: "Turn a brief into organised notebook notes with headings and next steps.",
    context: "freeform",
    group: "Delivery",
  },
  {
    id: "notebook_improve",
    label: "Tidy notebook notes",
    description: "Reorganise and tighten the notes you paste, without adding new facts.",
    context: "freeform",
    group: "Delivery",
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
