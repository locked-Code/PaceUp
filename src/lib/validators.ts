import { z } from "zod";
import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email is required")
  .email("Enter a valid email address")
  .max(254);

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Password is too long")
  .regex(/[a-z]/, "Include a lowercase letter")
  .regex(/[A-Z]/, "Include an uppercase letter")
  .regex(/[0-9]/, "Include a number");

export function isValidPhoneNumber(value: string, country?: string): boolean {
  const cleaned = value.trim();
  if (!cleaned) return false;
  try {
    const parsed = cleaned.startsWith("+")
      ? parsePhoneNumberFromString(cleaned)
      : parsePhoneNumberFromString(cleaned, (country || "US").toUpperCase() as CountryCode);
    return Boolean(parsed?.isValid());
  } catch {
    return false;
  }
}

export const phoneSchema = z
  .string()
  .trim()
  .min(7, "Enter a valid phone number")
  .max(24, "Enter a valid phone number")
  .regex(/^\+?[0-9 ()\-]+$/, "Use digits, spaces or + only")
  .refine((v) => (v.startsWith("+") ? isValidPhoneNumber(v) : true), "Enter a valid international phone number, e.g. +254 700 123 456");

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date");

const startClock = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a valid start time")
  .default("00:00");

const endClock = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a valid end time")
  .default("23:59");

function stampAt(date: string, time: string): number {
  return new Date(`${date}T${time}:00.000Z`).getTime();
}

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => !v || /^https?:\/\//i.test(v), "Must start with http:// or https://");

const avatarUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine(
    (v) => !v || /^(https?:\/\/|\/api\/profile\/avatar\/)/i.test(v),
    "Upload a photo or use a full https:// image URL"
  );

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name").max(80),
    email: emailSchema,
    password: passwordSchema,
    phone: z
      .string()
      .trim()
      .max(24)
      .optional()
      .transform((v) => (v ? v : undefined))
      .refine((v) => !v || isValidPhoneNumber(v), "Enter a valid international phone number"),
    country: z.string().trim().length(2).optional().or(z.literal("")),
    timezone: z.string().trim().min(2).max(64),
    profession: z.string().trim().max(80).optional(),
    acceptTerms: z.union([z.literal(true), z.literal("true"), z.literal("on")]),
    acceptPolicies: z.union([z.literal(true), z.literal("true")]).optional(),
    policies: z.array(z.enum(["terms", "privacy", "security", "billing", "refunds"])).optional(),
    testerCode: z.string().trim().max(24).optional(),
  })
  .refine((v) => v.acceptTerms, { message: "You must accept the terms", path: ["acceptTerms"] })
  .refine((v) => v.acceptPolicies === true || (v.policies?.length ?? 0) >= 5, {
    message: "Accept every policy before creating your account",
    path: ["acceptPolicies"],
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password"),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({ token: z.string().min(20), password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export const changePasswordSchema = z
  .object({ current: z.string().min(1), password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export const memberLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100_000).nullable().optional(),
  timeZone: z.string().trim().max(64).nullable().optional(),
  region: z.string().trim().max(80).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .trim()
    .max(24)
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine((v) => !v || isValidPhoneNumber(v), "Enter a valid international phone number"),
  country: z.string().trim().length(2).optional().or(z.literal("")),
  timezone: z.string().trim().min(2).max(64),
  /** Only sent when the member explicitly shared a device fix. */
  location: memberLocationSchema.optional(),
  profession: z.string().trim().max(80).optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  experience: z.string().trim().max(2000).optional(),
  bio: z.string().trim().max(2000).optional(),
  website: optionalUrl,
  avatarUrl,
  socials: z
    .object({
      linkedin: optionalUrl,
      github: optionalUrl,
      x: optionalUrl,
    })
    .partial()
    .optional(),
  profileVisibility: z.enum(["public", "members", "private"]),
}).refine((v) => !v.phone || isValidPhoneNumber(v.phone, v.country), {
  message: "Enter a valid phone number for the selected country",
  path: ["phone"],
});

export const appearanceSchema = z.object({
  theme: z.enum(["light", "dark", "midnight", "black", "graphite", "system"]),
  accent: z.string().trim().min(1).max(30),
  density: z.enum(["comfortable", "compact"]),
  fontScale: z.number().min(85).max(115),
  reducedMotion: z.boolean(),
});

export const notificationPrefsSchema = z.object({
  emailDigest: z.boolean().default(true),
  taskEmails: z.boolean().default(true),
});

const hierarchyLabels = z.object({
  level1: z.string().trim().min(2, "Name the first level").max(24),
  level2: z.string().trim().min(2, "Name the second level").max(24),
});

export const projectInputSchema = z
  .object({
    title: z.string().trim().min(3, "Title is too short").max(120),
    description: z.string().trim().min(10, "Describe the project in at least 10 characters").max(4000),
    overviewHtml: z.string().max(100_000).optional(),
    objectives: z.array(z.string().trim().min(1).max(300)).max(30).default([]),
    scope: z.string().trim().max(4000).optional(),
    deliverables: z.array(z.string().trim().min(1).max(300)).max(50).default([]),
    successCriteria: z.array(z.string().trim().min(1).max(300)).max(50).default([]),
    startDate: dateOnly,
    endDate: dateOnly,
    startTime: startClock,
    endTime: endClock,
    category: z.string().trim().min(1).max(40),
    priority: z.enum(["low", "medium", "high", "critical"]),
    visibility: z.enum(["private", "members", "public"]).default("private"),
    tags: z.array(z.string().trim().min(1).max(30)).max(20).default([]),
    stakeholders: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
    risks: z.array(z.string().trim().min(1).max(300)).max(30).default([]),
    budgetCents: z.number().int().min(0).max(100_000_000_000).optional().nullable(),
    currency: z.string().trim().length(3).default("USD"),
    coverUrl: optionalUrl,
    logoDataUrl: z
      .string()
      .max(400_000, "Logo is too large — use a smaller image")
      .refine((v) => !v || /^data:image\/(png|jpeg|webp);base64,/i.test(v), "Upload a PNG, JPEG or WebP image")
      .optional()
      .nullable(),
    methodology: z.enum(["waterfall", "spiral", "agile", "kanban", "hybrid"]).default("hybrid"),
    timezone: z.string().trim().min(2).max(64),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0033FF"),
    hierarchyLabels: hierarchyLabels,
    allowParallelPhases: z.boolean().default(false),
    allowParallelBatches: z.boolean().default(false),
  })
  .refine((v) => stampAt(v.startDate, v.startTime) <= stampAt(v.endDate, v.endTime), {
    message: "The end must be after the start",
    path: ["endTime"],
  });

export const projectUpdateSchema = projectInputSchema;

export const structuralUnitSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).optional(),
    startDate: dateOnly,
    endDate: dateOnly,
    startTime: startClock,
    endTime: endClock,
    status: z.enum(["not_started", "in_progress", "completed", "on_hold", "cancelled"]).default("not_started"),
    priority: z.enum(["low", "medium", "high", "critical"]),
    dependencies: z.array(z.string()).max(50).default([]),
    resources: z.array(z.string().trim().max(200)).max(30).default([]),
    links: z.array(z.string().trim().max(500)).max(30).default([]),
    responsibleId: z.string().optional().nullable(),
    phaseId: z.string().optional(),
    parallel: z.boolean().default(false),
  })
  .refine((v) => stampAt(v.startDate, v.startTime) <= stampAt(v.endDate, v.endTime), {
    message: "The end must be after the start",
    path: ["endTime"],
  });

export const checklistItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().trim().min(1).max(300),
  done: z.boolean(),
});

export const taskInputSchema = z
  .object({
    phaseId: z.string().min(1, "Choose a phase"),
    batchId: z.string().min(1, "Choose a batch"),
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().max(10_000).default(""),
    acceptanceCriteria: z.array(z.string().trim().min(1).max(300)).max(50).default([]),
    priority: z.enum(["low", "medium", "high", "critical"]),
    startDate: dateOnly,
    dueDate: dateOnly,
    startTime: startClock,
    dueTime: endClock,
    estimateHours: z.number().min(0).max(10_000).optional().nullable(),
    dependencies: z.array(z.string()).max(50).default([]),
    assigneeIds: z
      .array(z.string().min(1))
      .min(1, "Assign at least one member")
      .max(20, "A task can have at most 20 assignees"),
    checklist: z.array(checklistItemSchema).max(50).default([]),
    attachmentIds: z.array(z.string()).max(30).default([]),
    parallel: z.boolean().default(false),
  })
  .refine((v) => stampAt(v.startDate, v.startTime) <= stampAt(v.dueDate, v.dueTime), {
    message: "The due must be after the start",
    path: ["dueTime"],
  })
  .refine((v) => new Set(v.assigneeIds).size === v.assigneeIds.length, {
    message: "Assignees must be unique",
    path: ["assigneeIds"],
  });

export const taskStatusSchema = z.object({
  status: z.enum([
    "backlog",
    "ready",
    "in_progress",
    "blocked",
    "submitted",
    "changes_requested",
    "approved",
    "cancelled",
  ]),
  reason: z.string().trim().max(1000).optional(),
});

export const methodologySwitchSchema = z.object({
  methodology: z.enum(["waterfall", "spiral", "agile", "kanban", "hybrid"]),
  applyWorkflow: z.boolean().default(true),
});

export const extensionSchema = z.object({
  dueDate: dateOnly,
  dueTime: endClock,
  reason: z.string().trim().min(5, "Explain why the deadline moves").max(500),
});

export const personalTodoSchema = z
  .object({
    title: z.string().trim().min(1, "Give the to-do a title").max(160),
    links: z
      .array(z.string().trim().url("Links must be full URLs, e.g. https://…").max(500))
      .max(8)
      .default([]),
    startDate: dateOnly,
    startTime: startClock,
    dueDate: dateOnly.optional().nullable(),
    dueTime: endClock.optional(),
  })
  .refine((v) => !v.dueDate || v.startDate <= v.dueDate, {
    message: "The end cannot be before the start",
    path: ["dueDate"],
  })
  .refine(
    (v) => !v.dueDate || stampAt(v.startDate, v.startTime) <= stampAt(v.dueDate, v.dueTime ?? "23:59"),
    { message: "The end must be after the start", path: ["dueTime"] }
  );

export const submissionSchema = z.object({
  note: z.string().trim().min(3, "Describe what you completed").max(4000),
  evidenceResourceIds: z.array(z.string()).max(20).default([]),
});

export const reviewSchema = z.object({
  decision: z.enum(["approved", "changes_requested", "rejected"]),
  comments: z.string().trim().min(3, "Add review comments").max(4000),
});

export const inviteSchema = z.object({
  email: emailSchema,
  role: z.enum(["manager", "lead", "reviewer", "contributor", "viewer"]),
  message: z.string().trim().max(500).optional(),
});

export const memberUpdateSchema = z.object({
  role: z.enum(["manager", "lead", "reviewer", "contributor", "viewer"]).optional(),
  action: z.enum(["role", "suspend", "remove", "restore"]),
  reason: z.string().trim().max(1000).optional(),
  reasons: z.array(z.string().trim().max(40)).max(12).optional(),
  note: z.string().trim().max(1000).optional(),
});

const canvasNodeSchema = z.object({
  id: z.string().min(1).max(64),
  x: z.number().min(-5000).max(5000),
  y: z.number().min(-5000).max(5000),
  width: z.number().min(40).max(1200),
  height: z.number().min(30).max(800),
  label: z.string().max(200),
  shape: z.enum(["box", "circle", "diamond", "note", "actor", "usecase", "class", "component", "database", "text"]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  detail: z.string().max(600).optional(),
  align: z.enum(["left", "center"]).optional(),
  layer: z.number().int().min(0).max(2).optional(),
});

const canvasEdgeSchema = z.object({
  id: z.string().min(1).max(64),
  from: z.string().min(1).max(64),
  to: z.string().min(1).max(64),
  label: z.string().max(120).optional(),
  dashed: z.boolean().optional(),
  kind: z.enum(["association", "inheritance", "dependency", "aggregation"]).optional(),
  curved: z.boolean().optional(),
});

export const canvasSaveSchema = z.object({
  version: z.number().int().min(0),
  nodes: z.array(canvasNodeSchema).max(200),
  edges: z.array(canvasEdgeSchema).max(400),
});

export const joinSettingsSchema = z.object({
  joinEnabled: z.boolean(),
  joinRole: z.enum(["viewer", "contributor", "reviewer"]),
});

export const teamSchema = z
  .object({
    name: z.string().trim().min(2, "Name the team").max(60),
    description: z.string().trim().max(500).optional(),
    parentTeamId: z.string().optional().nullable(),
    leadId: z.string().optional().nullable(),
    minMembers: z.number().int().min(1).max(200).default(1),
    maxMembers: z.number().int().min(1).max(500).default(12),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0033FF"),
    tags: z.array(z.string().trim().min(1).max(30)).max(12).default([]),
  })
  .refine((v) => v.minMembers <= v.maxMembers, {
    message: "Minimum headcount cannot exceed the maximum",
    path: ["minMembers"],
  });

export const teamAssignSchema = z.object({
  teamId: z.string().min(1),
  userId: z.string().min(1),
  isLead: z.boolean().default(false),
});

export const assistantSchema = z
  .object({
    memberId: z.string().min(1),
    capabilities: z
      .array(
        z.enum([
          "structure.manage",
          "task.create",
          "task.edit",
          "task.assign",
          "task.review",
          "members.view",
          "members.invite",
          "chat.post",
          "resource.upload",
          "poll.manage",
          "project.report",
        ])
      )
      .min(1, "Choose at least one capability")
      .max(12),
    expiresAt: z.string().min(8, "Choose an expiry date"),
  })
  .refine((v) => new Date(v.expiresAt).getTime() > Date.now(), {
    message: "Expiry must be in the future",
    path: ["expiresAt"],
  });

export const discussionSchema = z
  .object({
    kind: z.enum(["comment", "decision", "objection"]),
    title: z.string().trim().max(160).optional(),
    body: z.string().trim().min(3, "Write your point").max(5000),
    parentId: z.string().optional(),
    reasonType: z.enum(["scope", "budget", "timeline", "quality", "risk", "other"]).optional(),
  })
  .refine((v) => v.kind !== "objection" || Boolean(v.reasonType), {
    message: "Objections must state their reason",
    path: ["reasonType"],
  });

export const discussionResolveSchema = z.object({
  status: z.enum(["resolved", "dismissed"]),
  resolution: z.string().trim().min(3, "Explain the outcome").max(2000),
});

export const commentSchema = z.object({
  taskId: z.string().optional(),
  parentId: z.string().optional(),
  body: z.string().trim().min(1, "Write a comment").max(5000),
});

export const messageSchema = z.object({
  body: z.string().trim().max(5000),
  replyToId: z.string().optional(),
  attachmentIds: z.array(z.string().min(1).max(64)).max(6).optional(),
});

export const pollInputSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().max(2000).optional(),
    type: z.enum(["single", "multiple"]),
    options: z.array(z.string().trim().min(1).max(120)).min(2).max(20),
    closesAt: z.string().optional(),
    eligibleRole: z.enum(["all", "owner", "manager", "lead", "reviewer", "contributor", "viewer"]).default("all"),
    anonymous: z.boolean().default(false),
  })
  .refine((v) => new Set(v.options.map((o) => o.toLowerCase())).size === v.options.length, {
    message: "Poll options must be unique",
    path: ["options"],
  });

export const voteSchema = z.object({
  optionIds: z.array(z.string().min(1)).min(1, "Select at least one option").max(20),
});

export const resourceLinkSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional(),
  caption: z.string().trim().max(300).optional(),
  url: z.string().trim().url("Enter a valid URL").max(1000),
  visibility: z.enum(["private", "members", "project", "public"]).default("project"),
  phaseId: z.string().optional(),
  batchId: z.string().optional(),
  taskId: z.string().optional(),
});

export const portfolioShareSchema = z.object({
  label: z.string().trim().min(2).max(80),
  requiresAuth: z.boolean().default(false),
  passcode: z.string().trim().min(4).max(64).optional(),
  expiresInDays: z.number().int().min(1).max(365).optional(),
  includeContact: z.boolean().default(false),
});

export const accessRequestSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  message: z.string().trim().min(5).max(1000),
});

export const supportTicketSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(5000),
});

export const storagePackageInputSchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().min(2).max(40).regex(/^[a-z0-9-]+$/),
  description: z.string().trim().max(500).default(""),
  capacityMb: z.number().int().min(15).max(10_000_000),
  additionalCapacityMb: z.number().int().min(0).max(10_000_000).default(0),
  additionalPriceCents: z.number().int().min(0).max(10_000_000).default(0),
  targetMarginPct: z.number().min(0).max(90),
  monthlyPriceCents: z.number().int().min(0).max(100_000_000),
  annualPriceCents: z.number().int().min(0).max(1_000_000_000),
  active: z.boolean().default(true),
  costs: z.object({
    deliveryGbPerMonth: z.number().min(0).max(1_000_000),
    transformationsPerMonth: z.number().min(0).max(1_000_000_000),
    firestoreReadsPerMonth: z.number().min(0).max(1_000_000_000),
    firestoreWritesPerMonth: z.number().min(0).max(1_000_000_000),
    databaseStorageGb: z.number().min(0).max(1_000_000),
    maxFileSizeMb: z.number().min(1).max(1024),
    videoMinutesPerMonth: z.number().min(0).max(1_000_000),
    allocatedPlatformCostCents: z.number().min(0).max(10_000_000),
  }),
});

export const aiRequestSchema = z.object({
  feature: z.enum([
    "project_description",
    "project_objectives",
    "deliverables",
    "project_scope",
    "phase_generation",
    "batch_generation",
    "task_generation",
    "task_description",
    "acceptance_criteria",
    "schedule_suggestion",
    "project_review",
    "progress_analysis",
    "overdue_analysis",
    "blocker_identification",
    "risk_analysis",
    "retrospective",
    "cv_draft",
  ]),
  projectId: z.string().optional(),
  context: z.string().trim().max(4000).optional(),
  prompt: z.string().trim().max(8000).default(""),
});

export const onboardingSchema = z.object({
  name: z.string().trim().min(2).max(80),
  profession: z.string().trim().max(80).optional(),
  country: z.string().trim().length(2).optional().or(z.literal("")),
  timezone: z.string().trim().min(2).max(64),
  skills: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  bio: z.string().trim().max(1000).optional(),
  location: memberLocationSchema.optional(),
});

export const PASSCODE_SCOPES = ["app", "billing", "billingActions", "tasks", "projects"] as const;
export const passcodeScopeSchema = z.enum(PASSCODE_SCOPES);

export const passcodeSchema = z.object({
  passcode: z.string().regex(/^\d{5}$/, "Enter exactly 5 digits"),
  confirm: z.string().regex(/^\d{5}$/, "Confirm your 5-digit passcode"),
  scopes: z.array(passcodeScopeSchema).max(PASSCODE_SCOPES.length).optional(),
}).refine((v) => v.passcode === v.confirm, { message: "Passcodes do not match", path: ["confirm"] });

export const passcodeVerifySchema = z.object({
  passcode: z.string().regex(/^\d{5}$/, "Enter your 5-digit passcode"),
  scope: passcodeScopeSchema.optional(),
});

export const passcodeScopesSchema = z.object({
  scopes: z.array(passcodeScopeSchema).max(PASSCODE_SCOPES.length),
});

export const changeEmailSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password"),
});

export const joinCodeSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}$/, "Enter the 8-character code"),
});

export const organizationSchema = z.object({
  name: z.string().trim().min(2, "Name your organization").max(80),
  billingEmail: emailSchema.optional().or(z.literal("")),
  domain: z.string().trim().max(120).optional().or(z.literal("")),
  seats: z.number().int().min(1).max(500).default(5),
  projects: z.number().int().min(0).max(10_000).default(500),
  storageMb: z.number().int().min(0).max(1_000_000).default(5120),
  aiPerMonth: z.number().int().min(0).max(1_000_000).default(500),
});

export const orgMemberSchema = z.object({
  email: emailSchema,
  role: z.enum(["admin", "supervisor", "member"]).default("member"),
  title: z.string().trim().max(80).optional(),
});

export const orgUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  labels: z
    .object({
      member: z.string().trim().min(2).max(24),
      supervisor: z.string().trim().min(2).max(24),
      teamLead: z.string().trim().min(2).max(24),
      project: z.string().trim().min(2).max(24),
    })
    .optional(),
  billingEmail: emailSchema.optional().or(z.literal("")),
  verifiedDomain: z.string().trim().max(120).optional().or(z.literal("")),
});

export const couponSchema = z.object({
  code: z.string().trim().toUpperCase().min(3).max(32).regex(/^[A-Z0-9_-]+$/),
  description: z.string().trim().max(200).optional(),
  percentOff: z.number().min(0).max(100).default(0),
  amountOffCents: z.number().int().min(0).max(1_000_000).optional().nullable(),
  planSlugs: z.array(z.string()).min(1).default(["pro", "premium", "max", "crown", "institution", "supervision"]),
  maxRedemptions: z.number().int().min(1).max(1_000_000).default(100),
  expiresAt: z.string().optional().or(z.literal("")),
  active: z.boolean().default(true),
});

export const adminGrantSchema = z.object({
  email: emailSchema,
  pages: z
    .array(z.object({ page: z.string().min(1).max(40), mode: z.enum(["view", "manage"]) }))
    .max(20)
    .default([]),
  readOnly: z.boolean().default(false),
});

export const siteContentUpdateSchema = z.object({
  id: z.string().min(1),
  value: z.string().max(20_000),
  publish: z.boolean().default(false),
});

export const businessSettingsSchema = z.object({
  supportEmail: emailSchema,
  targetMarginPct: z.number().min(0).max(90),
  gracePeriodDays: z.number().int().min(0).max(90),
  retentionDays: z.number().int().min(7).max(3650),
  trialDays: z.number().int().min(1).max(90),
  trialMaxProjects: z.number().int().min(1).max(50),
  refundWindowDays: z.number().int().min(0).max(60),
  revenueReservePct: z.number().min(0).max(20),
  cardFeePct: z.number().min(0).max(20),
  mobileMoneyFeePct: z.number().min(0).max(20),
  assistantLimit: z.number().int().min(0).max(10),
  aiEnabled: z.boolean(),
  maintenanceMode: z.boolean(),
  announcement: z.string().trim().max(500).optional().or(z.literal("")),
});

export const checkoutSchema = z.object({
  kind: z.enum(["subscription", "storage", "organization"]),
  targetId: z.string().min(1),
  interval: z.enum(["monthly", "annual"]),
  method: z.enum(["card", "mobile_money", "bank_transfer", "ussd"]).default("card"),
  couponCode: z.string().trim().max(32).optional().or(z.literal("")),
});

export const notebookSaveSchema = z.object({
  id: z.string().trim().max(64).optional(),
  title: z.string().trim().min(1, "Give the note a title").max(160),
  scopeType: z.enum(["project", "phase", "batch", "task"]).default("project"),
  scopeId: z.string().trim().max(64).optional(),
  contentHtml: z.string().max(200_000),
});

export const refundRequestSchema = z.object({
  paymentId: z.string().min(1),
  reason: z.string().trim().min(10, "Tell us why you are requesting a refund").max(500),
});

export type PasscodeInput = z.infer<typeof passcodeSchema>;
export type OrganizationInput = z.infer<typeof organizationSchema>;

export type ProjectInput = z.infer<typeof projectInputSchema>;
export type TaskInput = z.infer<typeof taskInputSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type PollInput = z.infer<typeof pollInputSchema>;
