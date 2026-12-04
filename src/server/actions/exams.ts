"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { parse, runAction } from "@/server/action-utils";
import {
  addExamQuestion,
  createExam,
  deleteExamQuestion,
  generateExamQuestions,
  publishExam,
  reviewExamAttempt,
  saveExamIntegrity,
  setQuestionApproved,
  startExamAttempt,
  submitExamAttempt,
} from "@/server/services/exams";

const createSchema = z.object({
  title: z.string().trim().min(3).max(160),
  cohortId: z.string().min(1).nullable().default(null),
  durationMinutes: z.number().int().min(5).max(240).default(60),
  instructions: z.string().max(4000).default(""),
});

const questionSchema = z
  .object({
    kind: z.enum(["mcq", "structured"]),
    prompt: z.string().trim().min(5).max(2000),
    options: z.array(z.string().max(300)).max(6).default([]),
    correctIndex: z.number().int().min(0).max(5).nullable().default(null),
    points: z.number().int().min(1).max(20).default(1),
  })
  .refine((value) => value.kind !== "mcq" || (value.options.length >= 2 && value.correctIndex != null), {
    message: "An MCQ needs at least two options and a correct answer.",
  });

const reviewQuestionSchema = z.object({
  approved: z.boolean().optional(),
  prompt: z.string().trim().min(5).max(2000).optional(),
  options: z.array(z.string().max(300)).max(6).optional(),
  correctIndex: z.number().int().min(0).max(5).nullable().optional(),
  points: z.number().int().min(1).max(20).optional(),
});

const generateSchema = z.object({
  brief: z.string().trim().min(10).max(2000),
  count: z.number().int().min(1).max(10).default(5),
  kind: z.enum(["mixed", "mcq", "structured"]).default("mixed"),
});

const answerSchema = z.object({
  questionId: z.string().min(1),
  choiceIndex: z.number().int().min(0).max(5).nullable().default(null),
  text: z.string().max(6000).nullable().default(null),
});

const integritySchema = z
  .object({
    tabSwitches: z.number().int().min(0).max(1000).default(0),
    blurEvents: z.number().int().min(0).max(1000).default(0),
    pasteEvents: z.number().int().min(0).max(1000).default(0),
    lastHeartbeatAt: z.string().nullable().default(null),
  })
  .default({ tabSwitches: 0, blurEvents: 0, pasteEvents: 0, lastHeartbeatAt: null });

const submitSchema = z.object({
  answers: z.array(answerSchema).max(200).default([]),
  integrity: integritySchema,
});

const reviewSchema = z.object({
  finalScore: z.number().int().min(0).max(10000),
  note: z.string().max(2000).nullable().default(null),
});

function revalidateExam(examId?: string) {
  revalidatePath("/app/exams");
  if (examId) revalidatePath(`/app/exams/${examId}`);
}

export async function createExamAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(createSchema, input);
    const exam = await createExam(user, data);
    revalidateExam(exam.id);
    return ok({ id: exam.id }, "Exam draft created. Draft the questions, then publish.");
  });
}

export async function addExamQuestionAction(examId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(questionSchema, input);
    const question = await addExamQuestion(user, examId, data);
    revalidateExam(examId);
    return ok({ id: question.id }, "Question added as a draft. Approve it before publishing.");
  });
}

export async function updateExamQuestionAction(
  questionId: string,
  examId: string,
  input: unknown
): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(reviewQuestionSchema, input);
    await setQuestionApproved(user, questionId, data);
    revalidateExam(examId);
    return ok(undefined, "Question updated.");
  });
}

export async function deleteExamQuestionAction(questionId: string, examId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deleteExamQuestion(user, questionId);
    revalidateExam(examId);
    return ok(undefined, "Question removed.");
  });
}

export async function generateExamQuestionsAction(
  examId: string,
  input: unknown
): Promise<ActionResult<{ created: number }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(generateSchema, input);
    const result = await generateExamQuestions(user, examId, data);
    revalidateExam(examId);
    return ok(
      { created: result.created },
      `${result.created} AI draft question${result.created === 1 ? "" : "s"} added. Review and approve each one — nothing is graded or published automatically.`
    );
  });
}

export async function publishExamAction(examId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await publishExam(user, examId);
    revalidateExam(examId);
    return ok(undefined, "Exam published to the eligible students.");
  });
}

export async function startExamAttemptAction(examId: string): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const attempt = await startExamAttempt(user, examId);
    revalidateExam(examId);
    return ok({ id: attempt.id });
  });
}

export async function saveExamIntegrityAction(
  attemptId: string,
  signals: unknown
): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parse(integritySchema, signals);
    await saveExamIntegrity(user, attemptId, parsed);
    return ok(undefined);
  });
}

export async function submitExamAttemptAction(
  attemptId: string,
  input: unknown
): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(submitSchema, input);
    const attempt = await submitExamAttempt(user, attemptId, data);
    revalidatePath("/app/exams");
    revalidatePath(`/app/exams/${attempt.examId}`);
    revalidatePath(`/app/exams/attempts/${attemptId}`);
    return ok(undefined, "Attempt submitted. Your lecturer will review structured answers.");
  });
}

export async function reviewExamAttemptAction(
  attemptId: string,
  input: unknown
): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(reviewSchema, input);
    const attempt = await reviewExamAttempt(user, attemptId, data);
    revalidatePath(`/app/exams/${attempt.examId}`);
    revalidatePath(`/app/exams/attempts/${attemptId}`);
    return ok(undefined, "Result released to the student.");
  });
}
