import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { hasAdminPage } from "@/server/admin-access";
import { nowIso } from "@/lib/utils";
import type {
  Organization,
  OrganizationMember,
  Project,
  ProjectMember,
  Questionnaire,
  QuestionnaireAnswer,
  QuestionnaireQuestion,
  QuestionnaireResponse,
  QuestionnaireScope,
  User,
} from "@/lib/types";

export interface QuestionnaireQuestionInput {
  prompt: string;
  type: QuestionnaireQuestion["type"];
  options: string[];
  required: boolean;
}

export interface QuestionnaireInput {
  scope: QuestionnaireScope;
  orgId?: string | null;
  projectId?: string | null;
  title: string;
  description: string;
  questions: QuestionnaireQuestionInput[];
  closesAt?: string | null;
  anonymous: boolean;
}

export interface QuestionnaireSummary {
  questionnaire: Questionnaire;
  targetLabel: string;
  audienceCount: number;
  responseCount: number;
  answered: boolean;
  canManage: boolean;
}

const MANAGE_ROLES = new Set(["owner", "manager", "lead"]);

export interface ManageableTargets {
  canPlatform: boolean;
  orgs: { id: string; name: string }[];
  projects: { id: string; title: string; orgId?: string | null }[];
}

export async function manageableTargets(user: User): Promise<ManageableTargets> {
  const db = getStore();
  const [orgs, orgMemberships, memberships, projects] = await Promise.all([
    db.collection<Organization>("organizations").find(),
    db.collection<OrganizationMember>("org_members").find({ where: { userId: user.id, status: "active" } }),
    db.collection<ProjectMember>("project_members").find({ where: { userId: user.id, status: "active" } }),
    db.collection<Project>("projects").find(),
  ]);
  const orgAdminIds = new Set(
    orgMemberships.filter((row) => row.role === "owner" || row.role === "admin").map((row) => row.orgId)
  );
  const orgOptions = orgs
    .filter((org) => org.ownerId === user.id || orgAdminIds.has(org.id))
    .map((org) => ({ id: org.id, name: org.name }));
  const projectIds = new Set(
    memberships.filter((row) => MANAGE_ROLES.has(row.role)).map((row) => row.projectId)
  );
  const projectOptions = projects
    .filter((project) => projectIds.has(project.id))
    .map((project) => ({ id: project.id, title: project.title, orgId: project.orgId ?? null }));
  return {
    canPlatform: user.role === "admin" || (await hasAdminPage(user, "questionnaires", "manage")),
    orgs: orgOptions,
    projects: projectOptions,
  };
}


export async function canManageQuestionnaires(
  user: User,
  scope: QuestionnaireScope,
  orgId?: string | null,
  projectId?: string | null
): Promise<boolean> {
  if (user.role === "admin") return true;
  if (scope === "platform") return hasAdminPage(user, "questionnaires", "manage");
  const db = getStore();
  if (scope === "organization") {
    if (!orgId) return false;
    const org = await db.collection<Organization>("organizations").get(orgId);
    if (!org) return false;
    if (org.ownerId === user.id) return true;
    const rows = await db
      .collection<OrganizationMember>("org_members")
      .find({ where: { orgId, userId: user.id, status: "active" }, limit: 1 });
    return rows[0]?.role === "owner" || rows[0]?.role === "admin";
  }
  if (!projectId) return false;
  const rows = await db
    .collection<ProjectMember>("project_members")
    .find({ where: { projectId, userId: user.id, status: "active" }, limit: 1 });
  return Boolean(rows[0] && MANAGE_ROLES.has(rows[0].role));
}

async function audienceIds(questionnaire: Questionnaire): Promise<Set<string>> {
  const db = getStore();
  const ids = new Set<string>();
  if (questionnaire.scope === "platform") {
    const users = await db.collection<User>("users").find();
    for (const user of users) if (user.status !== "deleted") ids.add(user.id);
    return ids;
  }
  if (questionnaire.scope === "organization" && questionnaire.orgId) {
    const org = await db.collection<Organization>("organizations").get(questionnaire.orgId);
    if (org) {
      ids.add(org.ownerId);
      for (const id of org.memberIds) ids.add(id);
    }
    const rows = await db.collection<OrganizationMember>("org_members").find({ where: { orgId: questionnaire.orgId } });
    for (const row of rows) if (row.status === "active") ids.add(row.userId);
    return ids;
  }
  if (questionnaire.projectId) {
    const rows = await db
      .collection<ProjectMember>("project_members")
      .find({ where: { projectId: questionnaire.projectId, status: "active" } });
    for (const row of rows) ids.add(row.userId);
  }
  return ids;
}

async function targetLabel(questionnaire: Questionnaire): Promise<string> {
  if (questionnaire.scope === "platform") return "All PaceUp members";
  const db = getStore();
  if (questionnaire.scope === "organization" && questionnaire.orgId) {
    const org = await db.collection<Organization>("organizations").get(questionnaire.orgId);
    return org ? org.name : "Organization";
  }
  if (questionnaire.projectId) {
    const project = await db.collection<Project>("projects").get(questionnaire.projectId);
    return project ? project.title : "Project";
  }
  return "Audience";
}

function normalizeQuestions(input: QuestionnaireQuestionInput[]): QuestionnaireQuestion[] {
  return input.map((question) => ({
    id: crypto.randomUUID(),
    prompt: question.prompt.trim(),
    type: question.type,
    options: question.type === "single_choice" ? question.options.map((option) => option.trim()).filter(Boolean) : [],
    required: question.required,
  }));
}

export async function createQuestionnaire(user: User, input: QuestionnaireInput): Promise<Questionnaire> {
  const allowed = await canManageQuestionnaires(user, input.scope, input.orgId, input.projectId);
  if (!allowed) {
    throw new AppError(
      input.scope === "platform"
        ? "Only the super admin or a platform questionnaire assistant can publish platform-wide questionnaires."
        : "Only an owner, manager or lead of this space can create a questionnaire.",
      { status: 403 }
    );
  }
  if (input.scope === "organization" && !input.orgId) throw new AppError("Choose an organization.", { status: 422 });
  if (input.scope === "project" && !input.projectId) throw new AppError("Choose a project.", { status: 422 });

  const questions = normalizeQuestions(input.questions);
  if (questions.length === 0) throw new AppError("Add at least one question.", { status: 422 });
  if (questions.length > 20) throw new AppError("Questionnaires are limited to 20 questions.", { status: 422 });
  for (const question of questions) {
    if (question.prompt.length < 4) throw new AppError("Every question needs a prompt.", { status: 422 });
    if (question.type === "single_choice" && question.options.length < 2) {
      throw new AppError("Single-choice questions need at least two options.", { status: 422 });
    }
  }

  const now = nowIso();
  const questionnaire: Questionnaire = {
    id: crypto.randomUUID(),
    scope: input.scope,
    orgId: input.scope === "organization" ? input.orgId : null,
    projectId: input.scope === "project" ? input.projectId : null,
    createdBy: user.id,
    title: input.title.trim(),
    description: input.description.trim(),
    questions,
    status: "open",
    closesAt: input.closesAt || null,
    anonymous: input.anonymous,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<Questionnaire>("questionnaires").insert(questionnaire);
  return questionnaire;
}

export async function setQuestionnaireStatus(
  user: User,
  questionnaireId: string,
  status: Questionnaire["status"]
): Promise<Questionnaire> {
  const db = getStore();
  const questionnaire = await db.collection<Questionnaire>("questionnaires").get(questionnaireId);
  if (!questionnaire) throw new AppError("Questionnaire not found.", { status: 404 });
  const allowed =
    questionnaire.createdBy === user.id ||
    (await canManageQuestionnaires(user, questionnaire.scope, questionnaire.orgId, questionnaire.projectId));
  if (!allowed) throw new AppError("Only its creator or an admin can change this questionnaire.", { status: 403 });
  const updated = (await db.collection<Questionnaire>("questionnaires").update(questionnaireId, {
    status,
    updatedAt: nowIso(),
  }))!;
  return updated;
}

export async function listQuestionnaires(user: User): Promise<QuestionnaireSummary[]> {
  const db = getStore();
  const [all, responses] = await Promise.all([
    db.collection<Questionnaire>("questionnaires").find({ orderBy: { field: "createdAt", direction: "desc" }, limit: 200 }),
    db.collection<QuestionnaireResponse>("questionnaire_responses").find({ where: { userId: user.id } }),
  ]);
  const answered = new Set(responses.map((response) => response.questionnaireId));
  const allResponses = await db.collection<QuestionnaireResponse>("questionnaire_responses").find();
  const counts = new Map<string, number>();
  for (const response of allResponses) {
    counts.set(response.questionnaireId, (counts.get(response.questionnaireId) ?? 0) + 1);
  }

  const summaries: QuestionnaireSummary[] = [];
  const platformOversight = user.role === "admin" || (await hasAdminPage(user, "questionnaires", "view"));
  for (const questionnaire of all) {
    const manages = await canManageQuestionnaires(user, questionnaire.scope, questionnaire.orgId, questionnaire.projectId);
    const visible =
      platformOversight ||
      questionnaire.createdBy === user.id ||
      manages ||
      (questionnaire.status === "open" && (await audienceIds(questionnaire)).has(user.id));
    if (!visible) continue;
    const audience = await audienceIds(questionnaire);
    summaries.push({
      questionnaire,
      targetLabel: await targetLabel(questionnaire),
      audienceCount: audience.size,
      responseCount: counts.get(questionnaire.id) ?? 0,
      answered: answered.has(questionnaire.id),
      canManage: manages || questionnaire.createdBy === user.id,
    });
  }
  return summaries;
}

export interface QuestionnaireDetail {
  questionnaire: Questionnaire;
  targetLabel: string;
  canManage: boolean;
  inAudience: boolean;
  myAnswers: QuestionnaireAnswer[] | null;
  responses: { id: string; userId: string; createdAt: string; answers: QuestionnaireAnswer[] }[];
}

export async function getQuestionnaireDetail(user: User, id: string): Promise<QuestionnaireDetail> {
  const db = getStore();
  const questionnaire = await db.collection<Questionnaire>("questionnaires").get(id);
  if (!questionnaire) throw new AppError("Questionnaire not found.", { status: 404 });
  const manages = await canManageQuestionnaires(user, questionnaire.scope, questionnaire.orgId, questionnaire.projectId);
  const canManage = manages || questionnaire.createdBy === user.id || user.role === "admin";
  const oversight =
    user.role === "admin" ||
    (questionnaire.scope === "platform" && (await hasAdminPage(user, "questionnaires", "view")));
  const audience = await audienceIds(questionnaire);
  const inAudience = audience.has(user.id);
  if (!canManage && !oversight && !(questionnaire.status === "open" && inAudience)) {
    throw new AppError("This questionnaire is not open to you.", { status: 403 });
  }

  const all = await db
    .collection<QuestionnaireResponse>("questionnaire_responses")
    .find({ where: { questionnaireId: id }, orderBy: { field: "createdAt", direction: "asc" } });
  const mine = all.find((response) => response.userId === user.id) ?? null;
  const responses = canManage || oversight
    ? all.map((response) => ({
        id: response.id,
        userId: questionnaire.anonymous ? "anonymous" : response.userId,
        createdAt: response.createdAt,
        answers: response.answers,
      }))
    : [];

  return {
    questionnaire,
    targetLabel: await targetLabel(questionnaire),
    canManage,
    inAudience,
    myAnswers: mine?.answers ?? null,
    responses,
  };
}

export async function answerQuestionnaire(
  user: User,
  id: string,
  input: { questionId: string; value: string }[]
): Promise<QuestionnaireResponse> {
  const db = getStore();
  const questionnaire = await db.collection<Questionnaire>("questionnaires").get(id);
  if (!questionnaire) throw new AppError("Questionnaire not found.", { status: 404 });
  if (questionnaire.status !== "open") throw new AppError("This questionnaire is closed.", { status: 409 });
  if (questionnaire.closesAt && new Date(questionnaire.closesAt).getTime() < Date.now()) {
    throw new AppError("This questionnaire has passed its closing date.", { status: 409 });
  }
  if (!(await audienceIds(questionnaire)).has(user.id)) {
    throw new AppError("You are not part of this questionnaire's audience.", { status: 403 });
  }

  const byId = new Map(input.map((answer) => [answer.questionId, answer.value.trim()]));
  const answers: QuestionnaireAnswer[] = [];
  for (const question of questionnaire.questions) {
    const value = byId.get(question.id) ?? "";
    if (question.required && !value) throw new AppError(`Answer required: “${question.prompt}”`, { status: 422 });
    if (!value) continue;
    if (answerLength(value) > 2000) throw new AppError("One answer is too long (2,000 characters max).", { status: 422 });
    if (question.type === "single_choice" && !question.options.includes(value)) {
      throw new AppError("Choose one of the listed options.", { status: 422 });
    }
    if (question.type === "rating" && !["1", "2", "3", "4", "5"].includes(value)) {
      throw new AppError("Ratings must be between 1 and 5.", { status: 422 });
    }
    answers.push({ questionId: question.id, prompt: question.prompt, type: question.type, value });
  }

  const now = nowIso();
  const existing = (
    await db
      .collection<QuestionnaireResponse>("questionnaire_responses")
      .find({ where: { questionnaireId: id, userId: user.id }, limit: 1 })
  )[0];

  if (existing) {
    return (await db.collection<QuestionnaireResponse>("questionnaire_responses").update(existing.id, {
      answers,
      updatedAt: now,
    }))!;
  }
  const response: QuestionnaireResponse = {
    id: crypto.randomUUID(),
    questionnaireId: id,
    scope: questionnaire.scope,
    orgId: questionnaire.orgId ?? null,
    projectId: questionnaire.projectId ?? null,
    userId: user.id,
    answers,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<QuestionnaireResponse>("questionnaire_responses").insert(response);
  return response;
}

function answerLength(value: string): number {
  return value.length;
}
