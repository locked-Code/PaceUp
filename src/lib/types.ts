export type ID = string;
export type ISO = string;

export interface BaseDoc {
  id: ID;
  createdAt: ISO;
  updatedAt: ISO;
}

/* ------------------------------- Users ---------------------------------- */

export type UserRole = "user" | "admin";
export type AccountStatus = "active" | "suspended" | "deleted";
export type ThemeMode = "light" | "dark" | "system";
export type ProfileVisibility = "public" | "members" | "private";

export interface UserPreferences {
  theme: ThemeMode;
  accent: string;
  density: "comfortable" | "compact";
  fontScale: number;
  reducedMotion: boolean;
}

export interface User extends BaseDoc {
  email: string;
  emailNormalized: string;
  passwordHash?: string | null;
  name: string;
  avatarUrl?: string | null;
  avatarPublicId?: string | null;
  phone?: string | null;
  phoneVerified: boolean;
  emailVerified: boolean;
  country?: string | null;
  timezone: string;
  profession?: string | null;
  skills: string[];
  experience?: string | null;
  bio?: string | null;
  website?: string | null;
  socials?: { linkedin?: string; github?: string; x?: string };
  role: UserRole;
  status: AccountStatus;
  profileVisibility: ProfileVisibility;
  prefs: UserPreferences;
  onboardingComplete: boolean;
  tutorialState: Record<string, boolean>;
  lastLoginAt?: ISO | null;
  tokenVersion: number;
  storagePackageId?: string | null;
  extraStorageMb: number;
  firebaseUid?: string | null;
  deletedAt?: ISO | null;
}

/* ------------------------------ Projects -------------------------------- */

export type ProjectStatus =
  | "draft"
  | "planned"
  | "active"
  | "on_hold"
  | "completed"
  | "cancelled"
  | "archived";

export type ProjectPriority = "low" | "medium" | "high" | "critical";
export type ProjectVisibility = "private" | "members" | "public";

export interface Project extends BaseDoc {
  ownerId: ID;
  title: string;
  description: string;
  overviewHtml?: string;
  objectives: string[];
  scope?: string;
  deliverables: string[];
  successCriteria: string[];
  startDate: ISO;
  endDate: ISO;
  category: string;
  priority: ProjectPriority;
  visibility: ProjectVisibility;
  tags: string[];
  stakeholders: string[];
  risks: string[];
  budgetCents?: number | null;
  currency: string;
  coverUrl?: string | null;
  timezone: string;
  accentColor: string;
  status: ProjectStatus;
  hierarchyLabels: { level1: string; level2: string };
  allowParallelPhases: boolean;
  allowParallelBatches: boolean;
  activatedAt?: ISO | null;
  completedAt?: ISO | null;
  memberCount: number;
  archivedAt?: ISO | null;
}

export type ProjectRole =
  | "owner"
  | "manager"
  | "lead"
  | "reviewer"
  | "contributor"
  | "viewer";

export type MembershipStatus = "active" | "suspended" | "removed";

export interface ProjectMember extends BaseDoc {
  projectId: ID;
  userId: ID;
  role: ProjectRole;
  status: MembershipStatus;
  invitedBy?: ID | null;
  joinedAt: ISO;
  reason?: string | null;
  suspendedAt?: ISO | null;
  removedAt?: ISO | null;
  appealStatus?: "none" | "pending" | "accepted" | "rejected";
  appealMessage?: string | null;
  appealAt?: ISO | null;
}

export type InvitationStatus = "pending" | "accepted" | "declined" | "revoked" | "expired";

export interface Invitation extends BaseDoc {
  projectId: ID;
  email: string;
  invitedUserId: ID;
  invitedBy: ID;
  role: ProjectRole;
  status: InvitationStatus;
  message?: string | null;
  expiresAt: ISO;
  respondedAt?: ISO | null;
}

/* ------------------------- Phase / Batch / Task -------------------------- */

export type WorkStatus = "not_started" | "in_progress" | "completed" | "on_hold" | "cancelled";

export interface Phase extends BaseDoc {
  projectId: ID;
  title: string;
  description?: string;
  startDate: ISO;
  endDate: ISO;
  status: WorkStatus;
  priority: ProjectPriority;
  dependencies: ID[];
  resources: string[];
  links: string[];
  responsibleId?: ID | null;
  order: number;
}

export interface Batch extends BaseDoc {
  projectId: ID;
  phaseId: ID;
  title: string;
  description?: string;
  startDate: ISO;
  endDate: ISO;
  status: WorkStatus;
  priority: ProjectPriority;
  dependencies: ID[];
  resources: string[];
  links: string[];
  responsibleId?: ID | null;
  order: number;
}

export type TaskStatus =
  | "backlog"
  | "ready"
  | "in_progress"
  | "blocked"
  | "submitted"
  | "changes_requested"
  | "approved"
  | "cancelled";

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskReview {
  reviewerId: ID;
  reviewerName: string;
  decision: "approved" | "changes_requested" | "rejected";
  comments: string;
  reviewedAt: ISO;
}

export interface TaskSubmission {
  submittedBy: ID;
  submittedByName: string;
  note: string;
  evidenceResourceIds: ID[];
  submittedAt: ISO;
}

export interface Task extends BaseDoc {
  projectId: ID;
  phaseId: ID;
  batchId: ID;
  title: string;
  description: string;
  acceptanceCriteria: string[];
  priority: ProjectPriority;
  status: TaskStatus;
  startDate: ISO;
  dueDate: ISO;
  estimateHours?: number | null;
  dependencies: ID[];
  assigneeIds: ID[];
  checklist: ChecklistItem[];
  attachmentIds: ID[];
  createdBy: ID;
  blockedReason?: string | null;
  submission?: TaskSubmission | null;
  review?: TaskReview | null;
  reviewHistory: TaskReview[];
  completedAt?: ISO | null;
  progress: number;
}

export interface Comment extends BaseDoc {
  projectId: ID;
  taskId?: ID | null;
  parentId?: ID | null;
  authorId: ID;
  body: string;
  mentions: ID[];
}

export interface MessageReaction {
  emoji: string;
  userIds: ID[];
}

export interface Message extends BaseDoc {
  projectId: ID;
  authorId: ID;
  body: string;
  replyToId?: ID | null;
  reactions: MessageReaction[];
  editedAt?: ISO | null;
  readBy: ID[];
  deletedAt?: ISO | null;
}

/* ------------------------ Notifications / Activity ---------------------- */

export type NotificationType =
  | "invitation"
  | "invitation_response"
  | "task_assigned"
  | "task_submitted"
  | "task_reviewed"
  | "member_changed"
  | "message"
  | "billing"
  | "storage"
  | "ai"
  | "portfolio_access"
  | "system"
  | "mention"
  | "poll";

export interface Notification extends BaseDoc {
  userId: ID;
  type: NotificationType;
  title: string;
  body?: string;
  projectId?: ID | null;
  phaseId?: ID | null;
  batchId?: ID | null;
  taskId?: ID | null;
  actorId?: ID | null;
  href?: string | null;
  dedupeKey?: string | null;
  readAt?: ISO | null;
  dismissedAt?: ISO | null;
}

export interface ActivityEvent extends BaseDoc {
  projectId?: ID | null;
  actorId?: ID | null;
  actorName?: string;
  type: string;
  targetType?: string | null;
  targetId?: ID | null;
  summary: string;
  meta?: Record<string, unknown>;
}

/* ------------------------------ Resources -------------------------------- */

export type ResourceKind = "file" | "link";
export type ResourceVisibility = "private" | "members" | "project" | "public";

export interface Resource extends BaseDoc {
  ownerId: ID;
  projectId?: ID | null;
  phaseId?: ID | null;
  batchId?: ID | null;
  taskId?: ID | null;
  uploaderId: ID;
  kind: ResourceKind;
  title: string;
  description?: string | null;
  caption?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  sizeBytes: number;
  url: string;
  publicId?: string | null;
  provider: "local" | "cloudinary" | "external";
  visibility: ResourceVisibility;
  uploadedAt: ISO;
}

/* ------------------------------- Billing --------------------------------- */

export type PlanSlug = "free" | "premium";
export type BillingInterval = "monthly" | "annual";

export interface PlanEntitlements {
  ai: boolean;
  gantt: boolean;
  advancedDependencies: boolean;
  polls: boolean;
  advancedAnalytics: boolean;
  exports: boolean;
  customBranding: boolean;
  prioritySupport: boolean;
  portfolio: boolean;
}

export interface PlanLimits {
  projects: number;
  membersPerProject: number;
  tasksPerProject: number;
  aiRequestsPerMonth: number;
  storageMb: number;
}

export interface Plan extends BaseDoc {
  slug: string;
  name: string;
  description: string;
  priceMonthlyCents: number;
  priceAnnualCents: number;
  currency: string;
  trialDays: number;
  entitlements: PlanEntitlements;
  limits: PlanLimits;
  features: string[];
  active: boolean;
  order: number;
  isPremium: boolean;
}

export interface CostAssumptions {
  cloudinaryStoragePerGbCents: number;
  cloudinaryBandwidthPerGbCents: number;
  cloudinaryTransformPer1kCents: number;
  cloudinaryVideoPerMinCents: number;
  firestoreStoragePerGbCents: number;
  firestoreReadPer100kCents: number;
  firestoreWritePer100kCents: number;
  firestoreIndexPerGbCents: number;
  hostingMonthlyCents: number;
  backupsMonthlyCents: number;
  paymentFeePct: number;
  fxPct: number;
  taxPct: number;
  overheadPct: number;
  reservePct: number;
  geminiInputPer1MCents: number;
  geminiOutputPer1MCents: number;
}

export interface StoragePackageCosts {
  deliveryGbPerMonth: number;
  transformationsPerMonth: number;
  firestoreReadsPerMonth: number;
  firestoreWritesPerMonth: number;
  databaseStorageGb: number;
  maxFileSizeMb: number;
  videoMinutesPerMonth: number;
  allocatedPlatformCostCents: number;
}

export interface StoragePackage extends BaseDoc {
  slug: string;
  name: string;
  description: string;
  capacityMb: number;
  monthlyPriceCents: number;
  annualPriceCents: number;
  additionalCapacityMb: number;
  additionalPriceCents: number;
  targetMarginPct: number;
  estimatedCostCents: number;
  costs: StoragePackageCosts;
  features: string[];
  active: boolean;
  order: number;
}

export type SubscriptionStatus = "active" | "trialing" | "past_due" | "canceled" | "expired";

export interface Subscription extends BaseDoc {
  userId: ID;
  planId: ID;
  planSlug: string;
  interval: BillingInterval;
  status: SubscriptionStatus;
  currentPeriodStart: ISO;
  currentPeriodEnd: ISO;
  cancelAtPeriodEnd: boolean;
  canceledAt?: ISO | null;
  trialEndsAt?: ISO | null;
  provider?: string | null;
  lastPaymentId?: ID | null;
}

export type InvoiceStatus = "open" | "paid" | "void" | "refunded";

export interface InvoiceItem {
  description: string;
  quantity: number;
  amountCents: number;
}

export interface Invoice extends BaseDoc {
  number: string;
  userId: ID;
  items: InvoiceItem[];
  subtotalCents: number;
  totalCents: number;
  currency: string;
  status: InvoiceStatus;
  kind: "subscription" | "storage" | "capacity" | "ai";
  issuedAt: ISO;
  dueDate: ISO;
  paidAt?: ISO | null;
  notes?: string | null;
}

export type PaymentStatus = "pending" | "succeeded" | "failed" | "refunded";
export type PaymentProviderName = "demo" | "flutterwave" | "paddle" | "fastspring";

export interface Payment extends BaseDoc {
  userId: ID;
  invoiceId: ID;
  provider: PaymentProviderName;
  providerRef?: string | null;
  kind: "subscription" | "storage" | "capacity" | "ai";
  targetId: string;
  interval?: BillingInterval | null;
  amountCents: number;
  currency: string;
  status: PaymentStatus;
  checkoutUrl?: string | null;
  failureReason?: string | null;
  verifiedAt?: ISO | null;
  metadata?: Record<string, unknown>;
}

export interface WebhookEvent extends BaseDoc {
  provider: string;
  eventId: string;
  status: "processed" | "ignored" | "failed";
  payload: Record<string, unknown>;
  error?: string | null;
}

export interface StorageAccount extends BaseDoc {
  userId: ID;
  packageId?: string | null;
  extraMb: number;
  usedBytes: number;
  lastReconciledAt?: ISO | null;
}

/* ------------------------------ Social ---------------------------------- */

export interface PollOption {
  id: string;
  label: string;
}

export interface Poll extends BaseDoc {
  projectId: ID;
  createdBy: ID;
  title: string;
  description?: string;
  type: "single" | "multiple";
  options: PollOption[];
  closesAt?: ISO | null;
  eligibleRole?: ProjectRole | "all";
  anonymous: boolean;
  status: "open" | "closed";
}

export interface Vote extends BaseDoc {
  pollId: ID;
  projectId: ID;
  userId: ID;
  optionIds: string[];
}

export interface Recommendation extends BaseDoc {
  projectId: ID;
  fromUserId: ID;
  toUserId: ID;
  message: string;
  tags: string[];
}

/* ----------------------------- Portfolio -------------------------------- */

export interface PortfolioShare extends BaseDoc {
  userId: ID;
  tokenHash: string;
  tokenPreview: string;
  label: string;
  requiresAuth: boolean;
  passcodeHash?: string | null;
  expiresAt?: ISO | null;
  revokedAt?: ISO | null;
  views: number;
  includeContact: boolean;
  hiddenProjectIds: ID[];
}

export interface PortfolioAccessRequest extends BaseDoc {
  shareId: ID;
  ownerId: ID;
  requesterId?: ID | null;
  requesterName: string;
  requesterEmail: string;
  message: string;
  status: "pending" | "approved" | "denied";
  respondedAt?: ISO | null;
}

export interface SupportTicket extends BaseDoc {
  userId?: ID | null;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: "open" | "in_progress" | "resolved" | "closed";
  priority: "low" | "normal" | "high";
  replies: { authorId: ID; authorName: string; body: string; at: ISO }[];
}

/* ------------------------------ Platform -------------------------------- */

export interface AuditLog extends BaseDoc {
  actorId?: ID | null;
  actorEmail?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: ID | null;
  meta?: Record<string, unknown>;
  ip?: string | null;
}

export interface AiUsage extends BaseDoc {
  userId: ID;
  feature: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costCents: number;
  ok: boolean;
}

export interface PlatformSettings extends BaseDoc {
  key: string;
  supportEmail: string;
  targetMarginPct: number;
  costAssumptions: CostAssumptions;
  gracePeriodDays: number;
  retentionDays: number;
  maxFileSizeMb: number;
  maxAssigneesPerTask: number;
  aiEnabled: boolean;
  maintenanceMode: boolean;
  announcement?: string | null;
  updatedBy?: ID | null;
}

export type EmailKind = "verification" | "password_reset" | "invitation" | "otp" | "system" | "receipt";

export interface OutboxMessage extends BaseDoc {
  channel: "email" | "sms";
  to: string;
  subject?: string;
  body: string;
  kind: EmailKind;
  meta?: Record<string, unknown>;
}

export interface VerificationToken extends BaseDoc {
  userId: ID;
  type: "email_verification" | "password_reset";
  tokenHash: string;
  expiresAt: ISO;
  usedAt?: ISO | null;
}

export interface PhoneOtp extends BaseDoc {
  userId: ID;
  phone: string;
  codeHash: string;
  expiresAt: ISO;
  attempts: number;
  usedAt?: ISO | null;
}
