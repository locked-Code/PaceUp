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
export type ThemeMode = "light" | "dark" | "midnight" | "black" | "graphite" | "system";
export type ProfileVisibility = "public" | "members" | "private";
export type PasscodeScope = "app" | "billing" | "billingActions" | "tasks" | "projects";

/**
 * Opt-in device location captured once on request. Used to derive the time
 * zone and to aggregate members into regions on the map — never rendered as
 * an individual pin for other people.
 */
export interface MemberLocation {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timeZone: string | null;
  region: string | null;
  city: string | null;
  source: "device";
  capturedAt: ISO;
}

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
  passcodeHash?: string | null;
  passcodeSetAt?: ISO | null;
  passcodeScopes?: PasscodeScope[] | null;
  signupDeviceId?: string | null;
  orgId?: ID | null;
  orgRole?: "owner" | "admin" | "supervisor" | "member" | null;
  referralCode?: string | null;
  referredBy?: ID | null;
  referralDaysEarned?: number;
  referralDaysAvailable?: number;
  tester?: boolean;
  testerInviteId?: ID | null;
  policyAcceptances?: Record<string, ISO>;
  country?: string | null;
  timezone: string;
  /** Present only after the member opted into device location. */
  location?: MemberLocation | null;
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

export type OrganizationPlan = "personal" | "team" | "enterprise" | "organization" | "institution";
export type InstitutionJoinPolicy = "auto" | "approval";
export type InstitutionMemberKind = "staff" | "lecturer" | "student";

export interface Organization extends BaseDoc {
  name: string;
  slug: string;
  ownerId: ID;
  plan: OrganizationPlan;
  memberIds: ID[];
  logoDataUrl?: string | null;
  status?: "pending" | "active" | "suspended";
  billingEmail?: string | null;
  seatLimit?: number;
  usedSeats?: number;
  storageMb?: number;
  aiPerMonth?: number;
  projectsIncluded?: number;
  priceMonthlyCents?: number;
  joinCode?: string | null;
  joinCodeExpiresAt?: ISO | null;
  verifiedDomain?: string | null;
  matricules?: string[];
  labels?: { member: string; supervisor: string; teamLead: string; project: string };
  supervisorIds?: ID[];
  subscriptionId?: ID | null;
  nextInvoiceAt?: ISO | null;
  featureOverrides?: Partial<PlanEntitlements>;
  /** Institution console: academic term limits and how new joins are handled. */
  studentLimit?: number;
  lecturerLimit?: number;
  joinPolicy?: InstitutionJoinPolicy;
}

export interface OrganizationMember extends BaseDoc {
  orgId: ID;
  userId: ID;
  role: "owner" | "admin" | "supervisor" | "member";
  title?: string | null;
  status: "active" | "invited" | "removed";
  removalReasons?: string[];
  invitedBy?: ID | null;
  joinedAt: ISO;
  /** Institution-only academic attributes; organizations leave these empty. */
  kind?: InstitutionMemberKind;
  cohortId?: ID | null;
  groupId?: ID | null;
  matricule?: string | null;
  badges?: { label: string; note?: string | null; awardedBy: ID; awardedAt: ISO }[];
  approvedBy?: ID | null;
  approvedAt?: ISO | null;
}

export interface InstitutionCohort extends BaseDoc {
  orgId: ID;
  name: string;
  term?: string | null;
  description?: string | null;
  order: number;
  createdBy: ID;
}

export interface InstitutionGroup extends BaseDoc {
  orgId: ID;
  cohortId: ID;
  name: string;
  order: number;
  createdBy: ID;
}

export interface InstitutionInvite extends BaseDoc {
  orgId: ID;
  email: string;
  name?: string | null;
  kind: "student" | "lecturer";
  cohortId?: ID | null;
  tokenHash: string;
  tokenPreview: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  invitedBy: ID;
  expiresAt: ISO;
  acceptedBy?: ID | null;
  acceptedAt?: ISO | null;
}

export interface SupervisionLink extends BaseDoc {
  orgId?: ID | null;
  supervisorId: ID;
  superviseeId: ID;
  scope: "institution" | "standalone";
  cohortId?: ID | null;
  projectIds: ID[];
  status: "active" | "ended";
  note?: string | null;
  createdBy: ID;
}

export interface SupervisionSession extends BaseDoc {
  linkId: ID;
  orgId?: ID | null;
  supervisorId: ID;
  superviseeId: ID;
  title: string;
  agenda: string;
  notes?: string | null;
  scheduledAt: ISO;
  durationMinutes: number;
  status: "scheduled" | "completed" | "acknowledged";
  completedAt?: ISO | null;
  acknowledgedAt?: ISO | null;
  createdBy: ID;
}

export interface JoinCode extends BaseDoc {
  scope: "project" | "organization" | "admin";
  targetId: ID;
  codeHash: string;
  codePreview: string;
  createdBy: ID;
  expiresAt: ISO;
  usedAt?: ISO | null;
  usedBy?: ID | null;
  maxUses: number;
  uses: number;
  active: boolean;
}

export interface Team extends BaseDoc {
  projectId: ID;
  parentTeamId?: ID | null;
  name: string;
  description?: string;
  leadId?: ID | null;
  minMembers: number;
  maxMembers: number;
  color: string;
  tags: string[];
  order: number;
  createdBy: ID;
}

export interface TeamMember extends BaseDoc {
  projectId: ID;
  teamId: ID;
  userId: ID;
  isLead: boolean;
}

export interface DiscussionPost extends BaseDoc {
  projectId: ID;
  authorId: ID;
  parentId?: ID | null;
  kind: "comment" | "decision" | "objection";
  title?: string | null;
  body: string;
  reasonType?: "scope" | "budget" | "timeline" | "quality" | "risk" | "other" | null;
  status: "open" | "resolved" | "dismissed";
  resolvedBy?: ID | null;
  resolvedAt?: ISO | null;
  resolution?: string | null;
}

export type CanvasShape =
  | "box"
  | "circle"
  | "diamond"
  | "note"
  | "actor"
  | "usecase"
  | "class"
  | "component"
  | "database"
  | "text";

export type CanvasEdgeKind = "association" | "inheritance" | "dependency" | "aggregation";

export interface CanvasNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  shape: CanvasShape;
  color: string;
  /** Extra lines for UML class nodes (attributes / methods). */
  detail?: string;
  align?: "left" | "center";
  /** 0 = context, 1 = design, 2 = detail. */
  layer?: number;
}

export interface CanvasEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
  kind?: CanvasEdgeKind;
  /** Draw a smooth curve instead of a straight line. */
  curved?: boolean;
}

export interface ProjectCanvas extends BaseDoc {
  projectId: ID;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  version: number;
  updatedBy: ID;
}

export type NotebookScope = "project" | "phase" | "batch" | "task";

export interface Notebook extends BaseDoc {
  projectId: ID;
  scopeType: NotebookScope;
  scopeId: ID;
  title: string;
  contentHtml: string;
  updatedBy: ID;
  updatedByName: string;
}

export interface CanvasVersion extends BaseDoc {
  projectId: ID;
  version: number;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  savedBy: ID;
  savedByName: string;
}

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
export type Methodology = "waterfall" | "spiral" | "agile" | "kanban" | "hybrid";

export interface Project extends BaseDoc {
  ownerId: ID;
  orgId?: ID | null;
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
  logoDataUrl?: string | null;
  timezone: string;
  accentColor: string;
  methodology?: Methodology;
  joinToken?: string | null;
  joinEnabled?: boolean;
  joinRole?: ProjectRole;
  status: ProjectStatus;
  hierarchyLabels: { level1: string; level2: string };
  allowParallelPhases: boolean;
  allowParallelBatches: boolean;
  activatedAt?: ISO | null;
  completedAt?: ISO | null;
  memberCount: number;
  archivedAt?: ISO | null;
  passcodeHash?: string | null;
  passcodeSetAt?: ISO | null;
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
  jobTitle?: string | null;
  teamId?: ID | null;
  assistantForId?: ID | null;
  assistantCapabilities?: string[];
  assistantExpiresAt?: ISO | null;
  status: MembershipStatus;
  invitedBy?: ID | null;
  joinedAt: ISO;
  lastReadAt?: ISO | null;
  reason?: string | null;
  removalReasons?: string[];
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
  /** Explicit opt-in to overlap sibling phases in the organogram. */
  parallel?: boolean;
  expiryNotifiedAt?: ISO | null;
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
  /** Explicit opt-in to overlap sibling batches inside the phase. */
  parallel?: boolean;
  expiryNotifiedAt?: ISO | null;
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
  order?: number;
  /** Task may run alongside other work assigned to the same people without a clash warning. */
  parallel?: boolean;
  /** Set the first time the overdue sweep reports this task; prevents repeat alerts. */
  expiryNotifiedAt?: ISO | null;
  /** Pending ask from an assignee; the creator or leader approves by moving the deadline. */
  extensionRequest?: {
    requestedBy: ID;
    requestedByName: string;
    dueDate: ISO;
    reason: string;
    at: ISO;
  } | null;
  extensions?: { extendedBy: ID; from: ISO; to: ISO; reason: string; at: ISO }[];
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

export type ChatAttachmentKind = "image" | "video" | "audio" | "document";

export interface ChatAttachment {
  resourceId: ID;
  kind: ChatAttachmentKind;
  title: string;
  fileName?: string | null;
  mimeType?: string | null;
  sizeBytes: number;
  url: string;
}

export interface Message extends BaseDoc {
  projectId: ID;
  authorId: ID;
  body: string;
  attachments?: ChatAttachment[];
  replyToId?: ID | null;
  reactions: MessageReaction[];
  editedAt?: ISO | null;
  readBy: ID[];
  deletedAt?: ISO | null;
}

/* --------------------------- Direct messages ---------------------------- */

export interface DirectThread extends BaseDoc {
  participantIds: ID[];
  createdBy: ID;
  lastMessageAt?: ISO | null;
  lastPreview?: string | null;
  lastAuthorId?: ID | null;
  lastReadAtBy?: Record<ID, ISO>;
}

export interface DirectMessage extends BaseDoc {
  threadId: ID;
  authorId: ID;
  body: string;
  attachments?: ChatAttachment[];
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
  | "poll"
  | "team"
  | "discussion"
  | "deadline"
  | "institution"
  | "supervision";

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

/** Private, per-device to-do. Never shared with projects or teammates. */
export interface PersonalTodo extends BaseDoc {
  userId: ID;
  title: string;
  links: string[];
  startDate: ISO;
  dueDate?: ISO | null;
  done: boolean;
  completedAt?: ISO | null;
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
  threadId?: ID | null;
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
  provider: "local" | "r2" | "external";
  visibility: ResourceVisibility;
  uploadedAt: ISO;
  folderId?: ID | null;
}

export interface ResourceFolder extends BaseDoc {
  ownerId: ID;
  name: string;
}

export type MentorshipStatus = "active" | "paused" | "completed";

export interface Mentorship extends BaseDoc {
  orgId: ID;
  mentorId: ID;
  menteeId: ID;
  focus: string;
  goals: string[];
  status: MentorshipStatus;
  createdBy: ID;
}

export type LedgerKind = "investment" | "expense" | "revenue";

export interface LedgerEntry extends BaseDoc {
  projectId: ID;
  kind: LedgerKind;
  amountCents: number;
  note: string;
  occurredAt: ISO;
  createdBy: ID;
  createdByName: string;
}

export interface ProjectRating extends BaseDoc {
  projectId: ID;
  userId: ID;
  score: number;
  comment: string | null;
}

export type ExamStatus = "draft" | "published" | "closed";
export type ExamQuestionKind = "mcq" | "structured";

export interface Exam extends BaseDoc {
  orgId: ID;
  cohortId: ID | null;
  title: string;
  instructions: string;
  durationMinutes: number;
  status: ExamStatus;
  publishedAt: ISO | null;
  createdBy: ID;
}

export interface ExamQuestion extends BaseDoc {
  examId: ID;
  orgId: ID;
  kind: ExamQuestionKind;
  prompt: string;
  options: string[];
  correctIndex: number | null;
  points: number;
  order: number;
  approved: boolean;
  aiGenerated: boolean;
}

export interface ExamAnswer {
  questionId: ID;
  choiceIndex: number | null;
  text: string | null;
}

export interface ExamIntegritySignals {
  tabSwitches: number;
  blurEvents: number;
  pasteEvents: number;
  lastHeartbeatAt: ISO | null;
}

export interface ExamAttempt extends BaseDoc {
  examId: ID;
  orgId: ID;
  studentId: ID;
  startedAt: ISO;
  deadlineAt: ISO;
  submittedAt: ISO | null;
  answers: ExamAnswer[];
  autoScore: number;
  autoMax: number;
  totalPoints: number;
  integrity: ExamIntegritySignals;
  flagged: boolean;
  lateSubmitted: boolean;
  reviewStatus: "pending" | "reviewed";
  finalScore: number | null;
  reviewNote: string | null;
  reviewedBy: ID | null;
  reviewedAt: ISO | null;
}

export interface MentorshipCheckIn extends BaseDoc {
  mentorshipId: ID;
  orgId: ID;
  authorId: ID;
  note: string;
  rating: number | null;
}

/* ------------------------------- Billing --------------------------------- */

export type PlanSlug = "free" | "pro" | "premium" | "max" | "crown" | "institution" | "supervision";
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
  teamPortfolio: boolean;
  subteams: boolean;
  assistants: boolean;
  orgChart: boolean;
  canvas: boolean;
  methodologies: boolean;
  qrJoin: boolean;
  adsFree: boolean;
  messaging: boolean;
  institution: boolean;
  supervision: boolean;
  bulkInvites: boolean;
  cohorts: boolean;
  autoGroup: boolean;
  badgeLocks: boolean;
  financeDashboard: boolean;
  /** Notebook editor add-on ($9/month, includes AI drafting and dictation). */
  notebook: boolean;
}

export interface PlanLimits {
  projects: number;
  membersPerProject: number;
  tasksPerProject: number;
  aiRequestsPerMonth: number;
  storageMb: number;
  teamsPerProject: number;
  students?: number;
  lecturers?: number;
  supervisees?: number;
}

export interface OrganizationPricing {
  baseMonthlyCents: number;
  includedSeats: number;
  includedProjects: number;
  includedStorageMb: number;
  includedAi: number;
  perSeatCents: number;
  per500ProjectsCents: number;
  perGbCents: number;
  per1000AiCents: number;
  volumeDiscount10SeatsPct: number;
  volumeDiscount25SeatsPct: number;
  minimumGrossMarginPct: number;
}

export interface InstitutionPricing {
  studentBlockSize: number;
  perStudentBlockCents: number;
  minimumGrossMarginPct: number;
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
  kind?: "trial" | "standard" | "organization" | "institution" | "supervision";
  seedVersion?: number;
  organizationPricing?: OrganizationPricing | null;
  institutionPricing?: InstitutionPricing | null;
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

/** A separately purchasable feature (for example the $9 Notebook add-on). */
export interface AddonDefinition extends BaseDoc {
  slug: string;
  name: string;
  description: string;
  monthlyCents: number;
  annualCents: number;
  currency: string;
  /** Which plan entitlement this add-on switches on. */
  entitlement: keyof PlanEntitlements;
  /** "organization" add-ons are bought once by the owner and cover every member. */
  audience: "user" | "organization" | "both";
  features: string[];
  active: boolean;
  order: number;
}

export interface AddonSubscription extends BaseDoc {
  ownerType: "user" | "organization";
  ownerId: ID;
  addonSlug: string;
  interval: BillingInterval;
  status: SubscriptionStatus;
  currentPeriodStart: ISO;
  currentPeriodEnd: ISO;
  purchasedBy: ID;
  lastPaymentId?: ID | null;
}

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
  orgId?: ID | null;
  seats?: number;
  creditDays?: number;
  graceEndsAt?: ISO | null;
  endedAt?: ISO | null;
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
  kind: "subscription" | "storage" | "capacity" | "ai" | "addon";
  issuedAt: ISO;
  dueDate: ISO;
  paidAt?: ISO | null;
  notes?: string | null;
}

export type PaymentStatus = "pending" | "succeeded" | "failed" | "refunded";
export type PaymentProviderName = "demo" | "flutterwave";
export type PaymentMethod = "card" | "mobile_money" | "bank_transfer" | "ussd";

export interface Payment extends BaseDoc {
  userId: ID;
  invoiceId: ID;
  provider: PaymentProviderName;
  providerRef?: string | null;
  kind: "subscription" | "storage" | "capacity" | "ai" | "organization" | "addon";
  targetId: string;
  interval?: BillingInterval | null;
  amountCents: number;
  currency: string;
  status: PaymentStatus;
  checkoutUrl?: string | null;
  failureReason?: string | null;
  verifiedAt?: ISO | null;
  metadata?: Record<string, unknown>;
  method?: PaymentMethod | null;
  baseCents?: number;
  feeCents?: number;
  netCents?: number;
  refundedCents?: number;
  refundedAt?: ISO | null;
  refundReason?: string | null;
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
  projectId: ID | null;
  orgId?: ID | null;
  fromUserId: ID;
  toUserId?: ID | null;
  teamId?: ID | null;
  message: string;
  tags: string[];
}

/* ----------------------------- Portfolio -------------------------------- */

export type PortfolioScope = "user" | "team" | "organization";

export interface PortfolioShare extends BaseDoc {
  userId: ID;
  scope?: PortfolioScope;
  scopeId?: ID | null;
  tokenHash: string;
  tokenPreview: string;
  label: string;
  requiresAuth: boolean;
  passcodeHash?: string | null;
  expiresAt?: ISO | null;
  revokedAt?: ISO | null;
  views: number;
  includeContact: boolean;
  includeDepartures?: boolean;
  hiddenProjectIds: ID[];
}

export interface MembershipEvent extends BaseDoc {
  scope: "project" | "team" | "organization";
  action: "suspend" | "remove";
  actorId: ID;
  subjectUserId: ID;
  projectId?: ID | null;
  teamId?: ID | null;
  orgId?: ID | null;
  scopeName: string;
  role?: string | null;
  reasons: string[];
  note: string;
}

export interface TesterInvite extends BaseDoc {
  codeHash: string;
  codePreview: string;
  createdBy: ID;
  emailHint?: string | null;
  usedBy?: ID | null;
  usedAt?: ISO | null;
  revokedAt?: ISO | null;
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

/* ------------------------- Feedback & surveys --------------------------- */

export type FeedbackKind = "feedback" | "feature_request";

export type FeedbackStatus =
  | "received"
  | "in_consideration"
  | "thinking"
  | "in_progress"
  | "done"
  | "canceled";

export interface FeedbackAnswer {
  question: string;
  answer: string;
}

export interface FeedbackEntry extends BaseDoc {
  userId?: ID | null;
  name: string;
  email: string;
  kind: FeedbackKind;
  /** 1–5 stars, or null when the member skipped the rating. */
  rating: number | null;
  answers: FeedbackAnswer[];
  message: string;
  status: FeedbackStatus;
  adminNote?: string | null;
  acknowledgedAt?: ISO | null;
  acknowledgedBy?: ID | null;
  resolvedAt?: ISO | null;
}

/* ---------------------------- Questionnaires ---------------------------- */

export type QuestionnaireScope = "platform" | "organization" | "project";
export type QuestionnaireStatus = "draft" | "open" | "closed";
export type QuestionnaireQuestionType = "short_text" | "long_text" | "single_choice" | "rating";

export interface QuestionnaireQuestion {
  id: string;
  prompt: string;
  type: QuestionnaireQuestionType;
  options: string[];
  required: boolean;
}

export interface Questionnaire extends BaseDoc {
  scope: QuestionnaireScope;
  orgId?: ID | null;
  projectId?: ID | null;
  createdBy: ID;
  title: string;
  description: string;
  questions: QuestionnaireQuestion[];
  status: QuestionnaireStatus;
  closesAt?: ISO | null;
  anonymous: boolean;
}

export interface QuestionnaireAnswer {
  questionId: ID;
  prompt: string;
  type: QuestionnaireQuestionType;
  value: string;
}

export interface QuestionnaireResponse extends BaseDoc {
  questionnaireId: ID;
  scope: QuestionnaireScope;
  orgId?: ID | null;
  projectId?: ID | null;
  userId: ID;
  answers: QuestionnaireAnswer[];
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

export type AppLogCategory =
  | "click"
  | "navigation"
  | "chat"
  | "upload"
  | "download"
  | "payment"
  | "security"
  | "offline"
  | "sync"
  | "system";

export type AppLogStatus = "info" | "started" | "queued" | "success" | "failed";

export interface AppLog extends BaseDoc {
  userId: ID;
  userEmail: string | null;
  category: AppLogCategory;
  action: string;
  status: AppLogStatus;
  summary: string;
  path: string | null;
  meta: Record<string, unknown>;
}

export interface FxRateCache extends BaseDoc {
  base: "USD";
  rates: Record<string, number>;
  provider: string;
  providerUpdatedAt: string | null;
  fetchedAt: ISO;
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
  sponsorEnabled?: boolean;
  sponsorLabel?: string;
  sponsorTitle?: string;
  sponsorBody?: string;
  sponsorHref?: string;
  sponsorImageUrl?: string | null;
  trackingAllowlist?: string[];
  updatedBy?: ID | null;
  trialDays?: number;
  trialMaxProjects?: number;
  refundWindowDays?: number;
  revenueReservePct?: number;
  cardFeePct?: number;
  mobileMoneyFeePct?: number;
  fxBufferPct?: number;
  minGrossMarginPct?: number;
  assistantLimit?: number;
  freePlanMessaging?: boolean;
  testerLimit?: number;
}

export type EmailKind = "verification" | "password_reset" | "invitation" | "otp" | "system" | "receipt";

export type OutboxStatus = "queued" | "sending" | "sent" | "failed";

export interface OutboxMessage extends BaseDoc {
  channel: "email" | "sms";
  to: string;
  subject?: string;
  body: string;
  kind: EmailKind;
  status?: OutboxStatus;
  attempts?: number;
  lastAttemptAt?: ISO | null;
  error?: string | null;
  provider?: string | null;
  sentAt?: ISO | null;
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

/* --------------------------- Growth and trust ---------------------------- */

export interface TrialRecord extends BaseDoc {
  userId: ID;
  deviceId: string;
  emailNormalized: string;
  startedAt: ISO;
  endsAt: ISO;
  projectCreations: number;
  revokedAt?: ISO | null;
  convertedAt?: ISO | null;
}

export interface DeviceRecord extends BaseDoc {
  deviceId: string;
  userId: ID;
  emailNormalized: string;
  firstSeenAt: ISO;
  lastSeenAt: ISO;
  userAgent?: string | null;
  ipHash?: string | null;
  paying: boolean;
  blockedAt?: ISO | null;
}

export interface Referral extends BaseDoc {
  referrerId: ID;
  referredUserId: ID;
  code: string;
  status: "pending" | "qualified" | "vested" | "revoked";
  daysEarned: number;
  qualifiedAt?: ISO | null;
  vestsAt?: ISO | null;
  appliedAt?: ISO | null;
}

export interface Coupon extends BaseDoc {
  code: string;
  description?: string | null;
  percentOff: number;
  amountOffCents?: number | null;
  planSlugs: string[];
  maxRedemptions: number;
  redemptions: number;
  expiresAt?: ISO | null;
  active: boolean;
  createdBy: ID;
}

export interface CouponRedemption extends BaseDoc {
  couponId: ID;
  userId: ID;
  paymentId?: ID | null;
  discountCents: number;
}

/* --------------------------------- CMS ----------------------------------- */

export type SiteContentStatus = "draft" | "published";

export interface SiteContent extends BaseDoc {
  page: string;
  section: string;
  label: string;
  value: string;
  valueType: "text" | "html" | "number";
  status: SiteContentStatus;
  draftValue?: string | null;
  zone: "content" | "business";
  updatedBy?: ID | null;
  publishedAt?: ISO | null;
}

export interface AdminGrant extends BaseDoc {
  userId: ID;
  email: string;
  invitedBy: ID;
  /** Per-page grants. When absent, the legacy flags below are used. */
  pages?: { page: string; mode: "view" | "manage" }[];
  contentPages: string[];
  canMonitor: boolean;
  canReplySupport: boolean;
  readOnly: boolean;
  status: "invited" | "active" | "revoked";
  codeHash?: string | null;
  codePreview?: string | null;
  codeExpiresAt?: ISO | null;
  acceptedAt?: ISO | null;
}

/* ------------------------------- Money flow ------------------------------ */

export interface Refund extends BaseDoc {
  paymentId: ID;
  userId: ID;
  amountCents: number;
  currency: string;
  reason: string;
  status: "requested" | "approved" | "processing" | "completed" | "failed";
  providerRef?: string | null;
  failureReason?: string | null;
  requestedBy: ID;
  processedBy?: ID | null;
  completedAt?: ISO | null;
}

export interface CostLedgerEntry extends BaseDoc {
  category: "payment_fee" | "refund" | "ai" | "storage" | "infrastructure" | "support" | "reserve";
  amountCents: number;
  currency: string;
  reference?: string | null;
  note?: string | null;
  occurredAt: ISO;
}

export interface SupportReply {
  authorId: ID;
  authorName: string;
  body: string;
  at: ISO;
}
