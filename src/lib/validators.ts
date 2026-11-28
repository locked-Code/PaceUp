import { z } from "zod";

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

export const phoneSchema = z
  .string()
  .trim()
  .min(7, "Enter a valid phone number")
  .max(24, "Enter a valid phone number")
  .regex(/^\+?[0-9 ()\-]+$/, "Use digits, spaces or + only");

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date");

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => !v || /^https?:\/\//i.test(v), "Must start with http:// or https://");

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name").max(80),
    email: emailSchema,
    password: passwordSchema,
    phone: phoneSchema,
    country: z.string().trim().length(2).optional().or(z.literal("")),
    timezone: z.string().trim().min(2).max(64),
    profession: z.string().trim().max(80).optional(),
    acceptTerms: z.union([z.literal(true), z.literal("true"), z.literal("on")]),
  })
  .refine((v) => v.acceptTerms, { message: "You must accept the terms", path: ["acceptTerms"] });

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

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: phoneSchema.optional(),
  country: z.string().trim().length(2).optional().or(z.literal("")),
  timezone: z.string().trim().min(2).max(64),
  profession: z.string().trim().max(80).optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  experience: z.string().trim().max(2000).optional(),
  bio: z.string().trim().max(2000).optional(),
  website: optionalUrl,
  avatarUrl: optionalUrl,
  socials: z
    .object({
      linkedin: optionalUrl,
      github: optionalUrl,
      x: optionalUrl,
    })
    .partial()
    .optional(),
  profileVisibility: z.enum(["public", "members", "private"]),
});

export const appearanceSchema = z.object({
  theme: z.enum(["light", "dark", "system"]),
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
    category: z.string().trim().min(1).max(40),
    priority: z.enum(["low", "medium", "high", "critical"]),
    visibility: z.enum(["private", "members", "public"]).default("private"),
    tags: z.array(z.string().trim().min(1).max(30)).max(20).default([]),
    stakeholders: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
    risks: z.array(z.string().trim().min(1).max(300)).max(30).default([]),
    budgetCents: z.number().int().min(0).max(100_000_000_000).optional().nullable(),
    currency: z.string().trim().length(3).default("USD"),
    coverUrl: optionalUrl,
    timezone: z.string().trim().min(2).max(64),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0033FF"),
    hierarchyLabels: hierarchyLabels,
    allowParallelPhases: z.boolean().default(false),
    allowParallelBatches: z.boolean().default(false),
  })
  .refine((v) => v.startDate <= v.endDate, {
    message: "End date must be on or after the start date",
    path: ["endDate"],
  });

export const projectUpdateSchema = projectInputSchema;

export const structuralUnitSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).optional(),
    startDate: dateOnly,
    endDate: dateOnly,
    status: z.enum(["not_started", "in_progress", "completed", "on_hold", "cancelled"]).default("not_started"),
    priority: z.enum(["low", "medium", "high", "critical"]),
    dependencies: z.array(z.string()).max(50).default([]),
    resources: z.array(z.string().trim().max(200)).max(30).default([]),
    links: z.array(z.string().trim().max(500)).max(30).default([]),
    responsibleId: z.string().optional().nullable(),
    phaseId: z.string().optional(),
  })
  .refine((v) => v.startDate <= v.endDate, {
    message: "End date must be on or after the start date",
    path: ["endDate"],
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
    estimateHours: z.number().min(0).max(10_000).optional().nullable(),
    dependencies: z.array(z.string()).max(50).default([]),
    assigneeIds: z
      .array(z.string().min(1))
      .min(1, "Assign at least one member")
      .max(20, "A task can have at most 20 assignees"),
    checklist: z.array(checklistItemSchema).max(50).default([]),
    attachmentIds: z.array(z.string()).max(30).default([]),
  })
  .refine((v) => v.startDate <= v.dueDate, {
    message: "Due date must be on or after the start date",
    path: ["dueDate"],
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
});

export const commentSchema = z.object({
  taskId: z.string().optional(),
  parentId: z.string().optional(),
  body: z.string().trim().min(1, "Write a comment").max(5000),
});

export const messageSchema = z.object({
  body: z.string().trim().min(1, "Write a message").max(5000),
  replyToId: z.string().optional(),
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
});

export type ProjectInput = z.infer<typeof projectInputSchema>;
export type TaskInput = z.infer<typeof taskInputSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type PollInput = z.infer<typeof pollInputSchema>;
