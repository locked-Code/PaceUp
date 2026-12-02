"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { ok, type ActionResult } from "@/lib/errors";
import { parseWithFields, runAction } from "@/server/action-utils";
import {
  answerQuestionnaire,
  createQuestionnaire,
  setQuestionnaireStatus,
} from "@/server/services/questionnaires";

const questionSchema = z.object({
  prompt: z.string().trim().min(4, "Add a question prompt.").max(300),
  type: z.enum(["short_text", "long_text", "single_choice", "rating"]),
  options: z.array(z.string().trim().min(1).max(120)).max(10).default([]),
  required: z.boolean().default(false),
});

const createSchema = z.object({
  scope: z.enum(["platform", "organization", "project"]),
  orgId: z.string().nullish(),
  projectId: z.string().nullish(),
  title: z.string().trim().min(4, "Give the questionnaire a title.").max(160),
  description: z.string().trim().max(1000).default(""),
  questions: z.array(questionSchema).min(1, "Add at least one question.").max(20),
  closesAt: z.string().trim().max(40).nullish(),
  anonymous: z.boolean().default(false),
});

export async function createQuestionnaireAction(
  input: unknown
): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(createSchema, input);
    const questionnaire = await createQuestionnaire(user, {
      scope: data.scope,
      orgId: data.orgId ?? null,
      projectId: data.projectId ?? null,
      title: data.title,
      description: data.description,
      questions: data.questions,
      closesAt: data.closesAt ?? null,
      anonymous: data.anonymous,
    });
    revalidatePath("/app/questionnaires");
    revalidatePath("/app/admin/questionnaires");
    return ok({ id: questionnaire.id }, "Questionnaire published.");
  });
}

export async function setQuestionnaireStatusAction(
  questionnaireId: string,
  status: "draft" | "open" | "closed"
): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await setQuestionnaireStatus(user, questionnaireId, status);
    revalidatePath("/app/questionnaires");
    revalidatePath(`/app/questionnaires/${questionnaireId}`);
    revalidatePath("/app/admin/questionnaires");
    return ok(undefined, `Questionnaire is now ${status}.`);
  });
}

const answerSchema = z.object({
  questionnaireId: z.string().min(1),
  answers: z
    .array(z.object({ questionId: z.string().min(1), value: z.string().max(2000) }))
    .max(25),
});

export async function answerQuestionnaireAction(
  input: unknown
): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(answerSchema, input);
    await answerQuestionnaire(user, data.questionnaireId, data.answers);
    revalidatePath("/app/questionnaires");
    revalidatePath(`/app/questionnaires/${data.questionnaireId}`);
    return ok(undefined, "Answers saved.");
  });
}
