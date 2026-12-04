import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { notify, notifyMany } from "@/lib/notify";
import { nowIso } from "@/lib/utils";
import type {
  Exam,
  ExamAnswer,
  ExamAttempt,
  ExamIntegritySignals,
  ExamQuestion,
  ExamQuestionKind,
  Organization,
  OrganizationMember,
  User,
} from "@/lib/types";
import { logAudit } from "@/server/access";
import { runAiAssist } from "@/server/services/ai";

const GRACE_MS = 2 * 60 * 1000;

async function institutionFor(user: User): Promise<Organization> {
  if (!user.orgId) throw new AppError("Exams are available inside an institution workspace.", { status: 404 });
  const org = await getStore().collection<Organization>("organizations").get(user.orgId);
  if (!org || org.plan !== "institution" || org.status !== "active") {
    throw new AppError("Exams are available inside an active institution workspace.", { status: 404 });
  }
  return org;
}

async function membershipFor(user: User, orgId: string): Promise<OrganizationMember> {
  const rows = await getStore()
    .collection<OrganizationMember>("org_members")
    .find({ where: { orgId, userId: user.id }, limit: 1 });
  const membership = rows[0];
  if (!membership || membership.status !== "active") {
    throw new AppError("You are not an active member of this institution.", { status: 403 });
  }
  return membership;
}

function canLecturer(membership: OrganizationMember): boolean {
  return (
    membership.role === "owner" ||
    membership.role === "admin" ||
    membership.role === "supervisor" ||
    membership.kind === "lecturer"
  );
}

export interface ExamListRow {
  exam: Exam;
  approvedQuestions: number;
  totalQuestions: number;
  attemptCount: number;
  pendingReview: number;
  myAttempt: ExamAttempt | null;
}

export async function listExams(user: User): Promise<{
  rows: ExamListRow[];
  canManage: boolean;
  isStudent: boolean;
  cohorts: { id: string; name: string }[];
}> {
  const org = await institutionFor(user);
  const membership = await membershipFor(user, org.id);
  const manage = canLecturer(membership);
  const db = getStore();
  const [exams, questions, attempts, cohorts] = await Promise.all([
    db.collection<Exam>("exams").find({ where: { orgId: org.id }, orderBy: { field: "createdAt", direction: "desc" } }),
    db.collection<ExamQuestion>("exam_questions").find({ where: { orgId: org.id } }),
    db.collection<ExamAttempt>("exam_attempts").find({ where: { orgId: org.id } }),
    db.collection<{ id: string; name: string }>("institution_cohorts").find({ where: { orgId: org.id } }),
  ]);
  const visible = manage
    ? exams
    : exams.filter(
        (exam) =>
          exam.status !== "draft" &&
          (!exam.cohortId || exam.cohortId === membership.cohortId)
      );
  const myAttempts = attempts.filter((attempt) => attempt.studentId === user.id);
  return {
    canManage: manage,
    isStudent: membership.kind === "student",
    cohorts: cohorts.map((cohort) => ({ id: cohort.id, name: cohort.name })),
    rows: visible.map((exam) => {
      const examQuestions = questions.filter((question) => question.examId === exam.id);
      const examAttempts = attempts.filter((attempt) => attempt.examId === exam.id);
      return {
        exam,
        approvedQuestions: examQuestions.filter((question) => question.approved).length,
        totalQuestions: examQuestions.length,
        attemptCount: examAttempts.length,
        pendingReview: examAttempts.filter((attempt) => attempt.submittedAt && attempt.reviewStatus === "pending").length,
        myAttempt: myAttempts.find((attempt) => attempt.examId === exam.id) ?? null,
      };
    }),
  };
}

export interface ExamDetail {
  exam: Exam;
  questions: ExamQuestion[];
  canManage: boolean;
  isStudent: boolean;
  myAttempt: ExamAttempt | null;
  attempts: ExamAttempt[];
  studentNames: Record<string, string>;
  cohortName: string | null;
  totalPoints: number;
}

export async function getExamDetail(user: User, examId: string): Promise<ExamDetail> {
  const org = await institutionFor(user);
  const membership = await membershipFor(user, org.id);
  const db = getStore();
  const exam = await db.collection<Exam>("exams").get(examId);
  if (!exam || exam.orgId !== org.id) throw new AppError("Exam not found.", { status: 404 });
  const manage = canLecturer(membership);
  if (!manage && exam.status === "draft") throw new AppError("Exam not found.", { status: 404 });
  if (!manage && exam.cohortId && exam.cohortId !== membership.cohortId) {
    throw new AppError("This exam is for another cohort.", { status: 403 });
  }
  const questions = (
    await db.collection<ExamQuestion>("exam_questions").find({ where: { examId } })
  ).sort((a, b) => a.order - b.order);
  const attempts = manage
    ? await db.collection<ExamAttempt>("exam_attempts").find({ where: { examId } })
    : (await db.collection<ExamAttempt>("exam_attempts").find({ where: { examId, studentId: user.id } }));
  const studentIds = Array.from(new Set(attempts.map((attempt) => attempt.studentId)));
  const students = await Promise.all(studentIds.map((id) => db.collection<User>("users").get(id)));
  const cohort = exam.cohortId
    ? await db.collection<{ id: string; name: string; orgId: string }>("institution_cohorts").get(exam.cohortId)
    : null;
  return {
    exam,
    questions: manage ? questions : questions.filter((question) => question.approved),
    canManage: manage,
    isStudent: membership.kind === "student",
    myAttempt: attempts.find((attempt) => attempt.studentId === user.id) ?? null,
    attempts,
    studentNames: Object.fromEntries(
      students.filter((student): student is User => Boolean(student)).map((student) => [student.id, student.name])
    ),
    cohortName: cohort && cohort.orgId === org.id ? cohort.name : null,
    totalPoints: questions.filter((question) => question.approved).reduce((sum, question) => sum + question.points, 0),
  };
}

export async function createExam(
  user: User,
  input: { title: string; cohortId: string | null; durationMinutes: number; instructions: string }
): Promise<Exam> {
  const org = await institutionFor(user);
  const membership = await membershipFor(user, org.id);
  if (!canLecturer(membership)) throw new AppError("Only lecturers and managers can create exams.", { status: 403 });
  if (input.cohortId) {
    const cohort = await getStore()
      .collection<{ id: string; orgId: string }>("institution_cohorts")
      .get(input.cohortId);
    if (!cohort || cohort.orgId !== org.id) throw new AppError("Choose a valid cohort.", { status: 422 });
  }
  const now = nowIso();
  const exam: Exam = {
    id: crypto.randomUUID(),
    orgId: org.id,
    cohortId: input.cohortId,
    title: input.title.trim().slice(0, 160),
    instructions: input.instructions.trim().slice(0, 4000),
    durationMinutes: Math.min(240, Math.max(5, input.durationMinutes)),
    status: "draft",
    publishedAt: null,
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  };
  if (exam.title.length < 3) throw new AppError("Give the exam a title.", { status: 422 });
  await getStore().collection<Exam>("exams").insert(exam);
  await logAudit({ actor: user, action: "exam.created", targetType: "exam", targetId: exam.id, meta: { orgId: org.id } });
  return exam;
}

export async function addExamQuestion(
  user: User,
  examId: string,
  input: {
    kind: ExamQuestionKind;
    prompt: string;
    options: string[];
    correctIndex: number | null;
    points: number;
  }
): Promise<ExamQuestion> {
  const org = await institutionFor(user);
  const membership = await membershipFor(user, org.id);
  const exam = await getStore().collection<Exam>("exams").get(examId);
  if (!exam || exam.orgId !== org.id) throw new AppError("Exam not found.", { status: 404 });
  if (!canLecturer(membership)) throw new AppError("Only lecturers and managers can edit exams.", { status: 403 });
  if (exam.status === "closed") throw new AppError("This exam is closed.", { status: 409 });
  const prompt = input.prompt.trim().slice(0, 2000);
  if (prompt.length < 5) throw new AppError("Write the question.", { status: 422 });
  const options = input.kind === "mcq" ? input.options.map((option) => option.trim()).filter(Boolean).slice(0, 6) : [];
  if (input.kind === "mcq" && options.length < 2) throw new AppError("An MCQ needs at least two options.", { status: 422 });
  if (input.kind === "mcq" && (input.correctIndex == null || input.correctIndex < 0 || input.correctIndex >= options.length)) {
    throw new AppError("Choose which option is correct.", { status: 422 });
  }
  const existing = await getStore().collection<ExamQuestion>("exam_questions").find({ where: { examId } });
  const now = nowIso();
  const question: ExamQuestion = {
    id: crypto.randomUUID(),
    examId,
    orgId: org.id,
    kind: input.kind,
    prompt,
    options,
    correctIndex: input.kind === "mcq" ? input.correctIndex : null,
    points: Math.min(20, Math.max(1, Math.round(input.points))),
    order: existing.reduce((max, row) => Math.max(max, row.order), 0) + 1,
    approved: false,
    aiGenerated: false,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<ExamQuestion>("exam_questions").insert(question);
  return question;
}

export async function setQuestionApproved(
  user: User,
  questionId: string,
  input: { approved?: boolean; prompt?: string; options?: string[]; correctIndex?: number | null; points?: number }
): Promise<ExamQuestion> {
  const org = await institutionFor(user);
  const membership = await membershipFor(user, org.id);
  if (!canLecturer(membership)) throw new AppError("Only lecturers and managers can review questions.", { status: 403 });
  const db = getStore();
  const question = await db.collection<ExamQuestion>("exam_questions").get(questionId);
  if (!question || question.orgId !== org.id) throw new AppError("Question not found.", { status: 404 });
  const exam = await db.collection<Exam>("exams").get(question.examId);
  if (exam?.status === "closed") throw new AppError("This exam is closed.", { status: 409 });
  const patch: Record<string, unknown> = { updatedAt: nowIso() };
  if (input.prompt != null) patch.prompt = input.prompt.trim().slice(0, 2000);
  if (input.options != null && question.kind === "mcq") {
    patch.options = input.options.map((option) => option.trim()).filter(Boolean).slice(0, 6);
  }
  if (input.correctIndex !== undefined && question.kind === "mcq") patch.correctIndex = input.correctIndex;
  if (input.points != null) patch.points = Math.min(20, Math.max(1, Math.round(input.points)));
  if (input.approved != null) patch.approved = input.approved;
  if ((input.prompt != null || input.options != null) && input.approved == null) patch.approved = false;
  const updated = await db.collection<ExamQuestion>("exam_questions").update(questionId, patch);
  return updated ?? question;
}

export async function deleteExamQuestion(user: User, questionId: string): Promise<void> {
  const org = await institutionFor(user);
  const membership = await membershipFor(user, org.id);
  if (!canLecturer(membership)) throw new AppError("Only lecturers and managers can edit exams.", { status: 403 });
  const db = getStore();
  const question = await db.collection<ExamQuestion>("exam_questions").get(questionId);
  if (!question || question.orgId !== org.id) throw new AppError("Question not found.", { status: 404 });
  const attempts = await db.collection<ExamAttempt>("exam_attempts").find({ where: { examId: question.examId }, limit: 1 });
  if (attempts.length) throw new AppError("Students have started this exam, so questions are locked.", { status: 409 });
  await db.collection<ExamQuestion>("exam_questions").remove(questionId);
}

function extractJson(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) throw new AppError("The AI response was not valid JSON. Try again.", { status: 502 });
  return JSON.parse(trimmed.slice(start, end + 1));
}

export async function generateExamQuestions(
  user: User,
  examId: string,
  input: { brief: string; count: number; kind: "mixed" | "mcq" | "structured" }
): Promise<{ created: number; questions: ExamQuestion[] }> {
  const org = await institutionFor(user);
  const membership = await membershipFor(user, org.id);
  if (!canLecturer(membership)) throw new AppError("Only lecturers and managers can generate questions.", { status: 403 });
  const db = getStore();
  const exam = await db.collection<Exam>("exams").get(examId);
  if (!exam || exam.orgId !== org.id) throw new AppError("Exam not found.", { status: 404 });
  if (exam.status === "closed") throw new AppError("This exam is closed.", { status: 409 });
  const brief = input.brief.trim().slice(0, 2000);
  if (brief.length < 10) throw new AppError("Describe the topic and level for the AI draft.", { status: 422 });
  const count = Math.min(10, Math.max(1, Math.round(input.count)));
  const prompt = [
    `Exam title: ${exam.title}`,
    `Number of questions: ${count}`,
    input.kind === "mixed" ? "Mix multiple-choice and structured questions." : `Only ${input.kind === "mcq" ? "multiple-choice" : "structured"} questions.`,
    `Lecturer brief: ${brief}`,
  ].join("\n");
  const ai = await runAiAssist(user, "exam_questions", { prompt });
  const parsed = extractJson(ai.text) as {
    questions?: Array<{
      kind?: string;
      prompt?: string;
      options?: string[];
      correctIndex?: number | null;
      points?: number;
    }>;
  };
  if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
    throw new AppError("The AI did not return any questions. Try a clearer brief.", { status: 502 });
  }
  const existing = await db.collection<ExamQuestion>("exam_questions").find({ where: { examId } });
  let order = existing.reduce((max, row) => Math.max(max, row.order), 0);
  const now = nowIso();
  const created: ExamQuestion[] = [];
  for (const draft of parsed.questions.slice(0, count)) {
    const kind: ExamQuestionKind = draft.kind === "structured" ? "structured" : "mcq";
    const options = kind === "mcq" ? (draft.options ?? []).map((option) => String(option).trim()).filter(Boolean).slice(0, 6) : [];
    if (kind === "mcq" && options.length < 2) continue;
    if (!draft.prompt || String(draft.prompt).trim().length < 5) continue;
    const correctIndex =
      kind === "mcq" && typeof draft.correctIndex === "number" && draft.correctIndex >= 0 && draft.correctIndex < options.length
        ? draft.correctIndex
        : kind === "mcq"
          ? 0
          : null;
    const question: ExamQuestion = {
      id: crypto.randomUUID(),
      examId,
      orgId: org.id,
      kind,
      prompt: String(draft.prompt).trim().slice(0, 2000),
      options,
      correctIndex,
      points: Math.min(20, Math.max(1, Math.round(Number(draft.points) || 1))),
      order: ++order,
      approved: false,
      aiGenerated: true,
      createdAt: now,
      updatedAt: now,
    };
    await db.collection<ExamQuestion>("exam_questions").insert(question);
    created.push(question);
  }
  if (created.length === 0) throw new AppError("The AI draft had no usable questions. Try again.", { status: 502 });
  return { created: created.length, questions: created };
}

export async function publishExam(user: User, examId: string): Promise<Exam> {
  const org = await institutionFor(user);
  const membership = await membershipFor(user, org.id);
  if (!canLecturer(membership)) throw new AppError("Only lecturers and managers can publish exams.", { status: 403 });
  const db = getStore();
  const exam = await db.collection<Exam>("exams").get(examId);
  if (!exam || exam.orgId !== org.id) throw new AppError("Exam not found.", { status: 404 });
  if (exam.status === "closed") throw new AppError("This exam is closed.", { status: 409 });
  const approved = (await db.collection<ExamQuestion>("exam_questions").find({ where: { examId, approved: true } }));
  if (approved.length === 0) throw new AppError("Approve at least one question before publishing.", { status: 422 });
  const now = nowIso();
  const updated = await db.collection<Exam>("exams").update(examId, { status: "published", publishedAt: exam.publishedAt ?? now, updatedAt: now });
  await logAudit({ actor: user, action: "exam.published", targetType: "exam", targetId: examId, meta: { orgId: org.id, questions: approved.length } });
  const memberRows = await db.collection<OrganizationMember>("org_members").find({ where: { orgId: org.id, status: "active" } });
  const targets = memberRows
    .filter((row) => row.kind === "student" && (!exam.cohortId || row.cohortId === exam.cohortId))
    .map((row) => row.userId)
    .slice(0, 100);
  if (targets.length) {
    await notifyMany(targets, {
      type: "institution",
      title: `Exam published: ${exam.title}`,
      body: `${exam.durationMinutes} minutes · ${approved.length} questions. Open Exams to begin.`,
      href: `/app/exams/${examId}`,
      actorId: user.id,
    });
  }
  return updated ?? exam;
}

export async function startExamAttempt(user: User, examId: string): Promise<ExamAttempt> {
  const org = await institutionFor(user);
  const membership = await membershipFor(user, org.id);
  if (membership.kind !== "student") throw new AppError("Only students can take exams.", { status: 403 });
  const db = getStore();
  const exam = await db.collection<Exam>("exams").get(examId);
  if (!exam || exam.orgId !== org.id || exam.status !== "published") {
    throw new AppError("This exam is not open.", { status: 409 });
  }
  if (exam.cohortId && exam.cohortId !== membership.cohortId) {
    throw new AppError("This exam is for another cohort.", { status: 403 });
  }
  const existing = await db.collection<ExamAttempt>("exam_attempts").find({ where: { examId, studentId: user.id }, limit: 1 });
  if (existing[0]) {
    if (existing[0].submittedAt) throw new AppError("You already submitted this exam.", { status: 409 });
    return existing[0];
  }
  const questions = await db.collection<ExamQuestion>("exam_questions").find({ where: { examId, approved: true } });
  if (questions.length === 0) throw new AppError("This exam has no approved questions yet.", { status: 409 });
  const now = nowIso();
  const deadline = new Date(Date.now() + exam.durationMinutes * 60_000).toISOString();
  const attempt: ExamAttempt = {
    id: crypto.randomUUID(),
    examId,
    orgId: org.id,
    studentId: user.id,
    startedAt: now,
    deadlineAt: deadline,
    submittedAt: null,
    answers: [],
    autoScore: 0,
    autoMax: 0,
    totalPoints: questions.reduce((sum, question) => sum + question.points, 0),
    integrity: { tabSwitches: 0, blurEvents: 0, pasteEvents: 0, lastHeartbeatAt: null },
    flagged: false,
    lateSubmitted: false,
    reviewStatus: "pending",
    finalScore: null,
    reviewNote: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<ExamAttempt>("exam_attempts").insert(attempt);
  return attempt;
}

function sanitizeSignals(input?: Partial<ExamIntegritySignals>): ExamIntegritySignals {
  const clamp = (value: unknown) => Math.min(1000, Math.max(0, Math.round(Number(value) || 0)));
  return {
    tabSwitches: clamp(input?.tabSwitches),
    blurEvents: clamp(input?.blurEvents),
    pasteEvents: clamp(input?.pasteEvents),
    lastHeartbeatAt: nowIso(),
  };
}

export async function saveExamIntegrity(
  user: User,
  attemptId: string,
  signals: Partial<ExamIntegritySignals>
): Promise<void> {
  const attempt = await getStore().collection<ExamAttempt>("exam_attempts").get(attemptId);
  if (!attempt || attempt.studentId !== user.id || attempt.submittedAt) return;
  await getStore().collection<ExamAttempt>("exam_attempts").update(attemptId, { integrity: sanitizeSignals(signals) });
}

export async function submitExamAttempt(
  user: User,
  attemptId: string,
  input: { answers: ExamAnswer[]; integrity: Partial<ExamIntegritySignals> }
): Promise<ExamAttempt> {
  const db = getStore();
  const attempt = await db.collection<ExamAttempt>("exam_attempts").get(attemptId);
  if (!attempt || attempt.studentId !== user.id) throw new AppError("Attempt not found.", { status: 404 });
  if (attempt.submittedAt) throw new AppError("This attempt was already submitted.", { status: 409 });
  const exam = await db.collection<Exam>("exams").get(attempt.examId);
  if (!exam) throw new AppError("Exam not found.", { status: 404 });
  const questions = (await db.collection<ExamQuestion>("exam_questions").find({ where: { examId: attempt.examId, approved: true } }));
  const byId = new Map(questions.map((question) => [question.id, question]));
  const answers: ExamAnswer[] = input.answers
    .filter((answer) => byId.has(answer.questionId))
    .slice(0, 200)
    .map((answer) => ({
      questionId: answer.questionId,
      choiceIndex: Number.isInteger(answer.choiceIndex) ? answer.choiceIndex : null,
      text: typeof answer.text === "string" ? answer.text.slice(0, 6000) : null,
    }));
  let autoScore = 0;
  let autoMax = 0;
  for (const question of questions) {
    if (question.kind !== "mcq") continue;
    autoMax += question.points;
    const answer = answers.find((row) => row.questionId === question.id);
    if (answer && answer.choiceIndex != null && answer.choiceIndex === question.correctIndex) autoScore += question.points;
  }
  const integrity = sanitizeSignals(input.integrity);
  const flagged = integrity.tabSwitches >= 5 || integrity.pasteEvents >= 3 || integrity.blurEvents >= 8;
  const lateSubmitted = Date.now() > new Date(attempt.deadlineAt).getTime() + GRACE_MS;
  const now = nowIso();
  const updated = await db.collection<ExamAttempt>("exam_attempts").update(attemptId, {
    answers,
    submittedAt: now,
    autoScore,
    autoMax,
    totalPoints: questions.reduce((sum, question) => sum + question.points, 0),
    integrity,
    flagged,
    lateSubmitted,
    reviewStatus: "pending",
    updatedAt: now,
  });
  const creatorId = exam.createdBy;
  await notify({
    userId: creatorId,
    type: "institution",
    title: flagged ? "Exam submitted with integrity signals" : "Exam submitted",
    body: `${user.name} submitted “${exam.title}”. Integrity signals are for human review only and did not affect the score.`,
    href: `/app/exams/${exam.id}`,
    actorId: user.id,
  });
  await logAudit({
    actor: user,
    action: "exam.submitted",
    targetType: "exam_attempt",
    targetId: attemptId,
    meta: { examId: exam.id, autoScore, autoMax, flagged, lateSubmitted },
  });
  return updated ?? attempt;
}

export async function reviewExamAttempt(
  user: User,
  attemptId: string,
  input: { finalScore: number; note: string | null }
): Promise<ExamAttempt> {
  const org = await institutionFor(user);
  const membership = await membershipFor(user, org.id);
  if (!canLecturer(membership)) throw new AppError("Only lecturers and managers can review attempts.", { status: 403 });
  const db = getStore();
  const attempt = await db.collection<ExamAttempt>("exam_attempts").get(attemptId);
  if (!attempt || attempt.orgId !== org.id) throw new AppError("Attempt not found.", { status: 404 });
  if (!attempt.submittedAt) throw new AppError("This attempt has not been submitted yet.", { status: 409 });
  const finalScore = Math.min(attempt.totalPoints, Math.max(0, Math.round(input.finalScore)));
  const now = nowIso();
  const updated = await db.collection<ExamAttempt>("exam_attempts").update(attemptId, {
    finalScore,
    reviewNote: input.note?.trim().slice(0, 2000) || null,
    reviewStatus: "reviewed",
    reviewedBy: user.id,
    reviewedAt: now,
    updatedAt: now,
  });
  const exam = await db.collection<Exam>("exams").get(attempt.examId);
  await notify({
    userId: attempt.studentId,
    type: "institution",
    title: `Result released: ${exam?.title ?? "Exam"}`,
    body: `Your lecturer reviewed your attempt. Score: ${finalScore}/${attempt.totalPoints}.`,
    href: `/app/exams/attempts/${attemptId}`,
    actorId: user.id,
  });
  await logAudit({
    actor: user,
    action: "exam.reviewed",
    targetType: "exam_attempt",
    targetId: attemptId,
    meta: { finalScore, totalPoints: attempt.totalPoints },
  });
  return updated ?? attempt;
}

export interface AttemptSlip {
  attempt: ExamAttempt;
  exam: Exam;
  questions: Array<ExamQuestion & { answer: ExamAnswer | null }>;
  canReview: boolean;
  studentName: string;
}

export async function getAttemptSlip(user: User, attemptId: string): Promise<AttemptSlip> {
  const org = await institutionFor(user);
  const membership = await membershipFor(user, org.id);
  const db = getStore();
  const attempt = await db.collection<ExamAttempt>("exam_attempts").get(attemptId);
  if (!attempt || attempt.orgId !== org.id) throw new AppError("Attempt not found.", { status: 404 });
  const manage = canLecturer(membership);
  if (!manage && attempt.studentId !== user.id) throw new AppError("Attempt not found.", { status: 404 });
  const [exam, questions, student] = await Promise.all([
    db.collection<Exam>("exams").get(attempt.examId),
    db.collection<ExamQuestion>("exam_questions").find({ where: { examId: attempt.examId, approved: true } }),
    db.collection<User>("users").get(attempt.studentId),
  ]);
  if (!exam) throw new AppError("Exam not found.", { status: 404 });
  const reviewed = attempt.reviewStatus === "reviewed";
  return {
    attempt,
    exam,
    canReview: manage,
    studentName: student?.name ?? "Student",
    questions: questions
      .sort((a, b) => a.order - b.order)
      .map((question) => ({
        ...question,
        correctIndex: reviewed ? question.correctIndex : null,
        answer: attempt.answers.find((answer) => answer.questionId === question.id) ?? null,
      })),
  };
}
