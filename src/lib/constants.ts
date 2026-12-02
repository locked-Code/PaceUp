import type {
  ProjectPriority,
  ProjectRole,
  ProjectStatus,
  TaskStatus,
  ProjectVisibility,
  UserRole,
} from "@/lib/types";

export const APP_NAME = "PaceUp";
export const APP_TAGLINE = "Plan Smart. Move Forward.";
export const BRAND_BLUE = "#0033FF";
export const BRAND_BLUE_HSL = "228 100% 50%";
export const SUPPORT_EMAIL = "support@paceup.app";
export const SESSION_COOKIE = "paceup_session";
export const SESSION_DAYS = 7;
export const PASSCODE_TICKET_COOKIE = "paceup_pct";
export const PASSCODE_TICKET_MINUTES = 15;

export const PROJECT_STATUSES: ProjectStatus[] = [
  "draft",
  "planned",
  "active",
  "on_hold",
  "completed",
  "cancelled",
  "archived",
];

export const PROJECT_STATUS_META: Record<ProjectStatus, { label: string; tone: string }> = {
  draft: { label: "Draft", tone: "bg-slate-500/10 text-slate-600 border-slate-500/20 dark:text-slate-300" },
  planned: { label: "Planned", tone: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-300" },
  active: { label: "Active", tone: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300" },
  on_hold: { label: "On hold", tone: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300" },
  completed: { label: "Completed", tone: "bg-brand/10 text-brand border-brand/20" },
  cancelled: { label: "Cancelled", tone: "bg-red-500/10 text-red-700 border-red-500/20 dark:text-red-300" },
  archived: { label: "Archived", tone: "bg-muted text-muted-foreground border-border" },
};

export const PRIORITIES: ProjectPriority[] = ["low", "medium", "high", "critical"];

export const PRIORITY_META: Record<ProjectPriority, { label: string; tone: string; dot: string }> = {
  low: { label: "Low", tone: "text-slate-500", dot: "bg-slate-400" },
  medium: { label: "Medium", tone: "text-sky-600 dark:text-sky-400", dot: "bg-sky-500" },
  high: { label: "High", tone: "text-amber-600 dark:text-amber-400", dot: "bg-amber-500" },
  critical: { label: "Critical", tone: "text-red-600 dark:text-red-400", dot: "bg-red-500" },
};

export const TASK_STATUSES: TaskStatus[] = [
  "backlog",
  "ready",
  "in_progress",
  "blocked",
  "submitted",
  "changes_requested",
  "approved",
  "cancelled",
];

export const TASK_STATUS_META: Record<TaskStatus, { label: string; tone: string; dot: string }> = {
  backlog: { label: "Backlog", tone: "bg-slate-500/10 text-slate-600 border-slate-500/20 dark:text-slate-300", dot: "bg-slate-400" },
  ready: { label: "Ready", tone: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-300", dot: "bg-sky-500" },
  in_progress: { label: "In progress", tone: "bg-brand/10 text-brand border-brand/20", dot: "bg-brand" },
  blocked: { label: "Blocked", tone: "bg-red-500/10 text-red-700 border-red-500/20 dark:text-red-300", dot: "bg-red-500" },
  submitted: { label: "Submitted", tone: "bg-violet-500/10 text-violet-700 border-violet-500/20 dark:text-violet-300", dot: "bg-violet-500" },
  changes_requested: { label: "Changes requested", tone: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300", dot: "bg-amber-500" },
  approved: { label: "Approved", tone: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300", dot: "bg-emerald-500" },
  cancelled: { label: "Cancelled", tone: "bg-muted text-muted-foreground border-border", dot: "bg-muted-foreground" },
};

export const OPEN_TASK_STATUSES: TaskStatus[] = [
  "backlog",
  "ready",
  "in_progress",
  "blocked",
  "submitted",
  "changes_requested",
];

export const WORK_STATUSES = ["not_started", "in_progress", "completed", "on_hold", "cancelled"] as const;

export const PROJECT_ROLES: ProjectRole[] = ["owner", "manager", "lead", "reviewer", "contributor", "viewer"];

export const PROJECT_ROLE_META: Record<ProjectRole, { label: string; description: string }> = {
  owner: { label: "Owner", description: "Full control, billing and deletion" },
  manager: { label: "Project manager", description: "Runs the project and team" },
  lead: { label: "Team lead", description: "Plans work and assigns tasks" },
  reviewer: { label: "Reviewer", description: "Reviews and approves submissions" },
  contributor: { label: "Contributor", description: "Works on assigned tasks" },
  viewer: { label: "Viewer", description: "Read-only access" },
};

export const METHODOLOGIES = [
  {
    id: "waterfall",
    name: "Waterfall",
    tagline: "Sequential phases with approval gates",
    description: "Finish each phase before the next begins. Dates and sign-off gates drive the plan.",
    effects:
      "Keeps Phase → Batch naming. Parallel phases and batches are off, so the plan is expected to move in order and every deadline rolls up from the tasks.",
    mode: "sequential",
  },
  {
    id: "spiral",
    name: "Spiral",
    tagline: "Iterative loops with risk reviews",
    description: "Repeat discovery, build and risk review in cycles, raising ambition each loop.",
    effects:
      "Renames the levels to Cycle → Spiral. Parallel phases and batches are off: each cycle is planned and reviewed before the next begins.",
    mode: "iterative",
  },
  {
    id: "agile",
    name: "Agile / Scrum",
    tagline: "Short sprints, review and adapt",
    description: "Plan in sprints, review at the end of each cycle, and reprioritise the backlog.",
    effects:
      "Renames the levels to Sprint → Story. Sprints may run in parallel; stories inside a sprint stay sequential.",
    mode: "iterative",
  },
  {
    id: "kanban",
    name: "Kanban",
    tagline: "Continuous flow with work-in-progress limits",
    description: "Pull work through visible columns. Dates stay visible but flow matters more.",
    effects:
      "Renames the levels to Stage → Swimlane and allows both to run in parallel, matching a continuous-flow board.",
    mode: "flow",
  },
  {
    id: "hybrid",
    name: "Hybrid",
    tagline: "Phase gates plus iterative delivery",
    description: "Use phases for governance and sprints for delivery work inside each phase.",
    effects:
      "Keeps your current level names and parallel rules unchanged. Choose this when the project already has its own structure.",
    mode: "hybrid",
  },
] as const;

export type MethodologyId = (typeof METHODOLOGIES)[number]["id"];

export const THEME_MODES = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "midnight", label: "Midnight blue" },
  { id: "black", label: "Black" },
  { id: "graphite", label: "Graphite" },
  { id: "system", label: "System" },
] as const;

export const TEAM_DEFAULT_COLORS = ["#0033FF", "#7C3AED", "#DB2777", "#059669", "#D97706", "#0891B2"];

export const USER_ROLE_LABEL: Record<UserRole, string> = { user: "Member", admin: "Super admin" };

export const PROJECT_VISIBILITIES: ProjectVisibility[] = ["private", "members", "public"];

export const PROJECT_CATEGORIES = [
  "Software",
  "Product",
  "Marketing",
  "Operations",
  "Design",
  "Research",
  "Construction",
  "Education",
  "Finance",
  "Consulting",
  "Nonprofit",
  "Event",
  "Other",
];

export const HIERARCHY_PRESETS: { label: string; level1: string; level2: string }[] = [
  { label: "Phase → Batch → Task", level1: "Phase", level2: "Batch" },
  { label: "Term → Module → Task", level1: "Term", level2: "Module" },
  { label: "Stage → Work package → Task", level1: "Stage", level2: "Work package" },
  { label: "Milestone group → Sprint → Task", level1: "Milestone group", level2: "Sprint" },
  { label: "Quarter → Team → Task", level1: "Quarter", level2: "Team" },
];

export const STORAGE_WARNING_THRESHOLDS = [80, 90, 100];

export const NOTIFICATION_PAGE_SIZE = 20;
export const MESSAGES_PAGE_SIZE = 40;
export const TASKS_PAGE_SIZE = 25;

export const ADMIN_CONTENT_PAGES = ["landing", "about", "pricing", "faq", "footer"] as const;
export type AdminContentPage = (typeof ADMIN_CONTENT_PAGES)[number];
