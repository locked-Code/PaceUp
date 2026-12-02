import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { getAiFeature } from "@/lib/ai";
import { estimateAiCostCents, DEFAULT_COST_ASSUMPTIONS } from "@/lib/pricing";
import type { AiUsage, Batch, Phase, PlatformSettings, Task, User } from "@/lib/types";
import { getEntitlements, assertAiQuota } from "@/server/entitlements";
import { requireProjectAccess } from "@/server/access";
import { checkRateLimit } from "@/lib/rate-limit";

const SYSTEM_PROMPT = [
  "You are PaceUp's project assistant.",
  "You produce advisory drafts for a human to review and edit — never claim that your output was applied.",
  "Never recommend or imply disciplining, firing, suspending, demoting or penalizing a person, and never judge a person's performance or personality.",
  "Never invent facts, numbers, names or deadlines that are not in the provided context; say what is missing instead.",
  "Use short markdown sections and bullet lists. Be concrete and practical.",
].join(" ");

const INSTRUCTIONS: Record<string, string> = {
  project_plan:
    "Draft a project plan with objective, key milestones, suggested phases, dependencies and major risks. Keep it under 450 words.",
  phase_breakdown:
    "Propose a phase and batch structure (2–6 phases, 1–4 batches each) with a one-line goal per batch. Explain the ordering briefly.",
  task_breakdown:
    "Break the described work into concrete tasks with title, expected outcome, and rough estimate in hours. Group by batch where useful.",
  acceptance_criteria:
    "Write 4–8 testable acceptance criteria for the described task, in 'Given/When/Then' or checklist form.",
  scope_statement:
    "Write an in-scope / out-of-scope / assumptions statement based on the project context. Flag anything ambiguous.",
  risk_analysis:
    "List the top risks (delivery, scope, budget, dependency, communication) in a table with likelihood, impact and mitigation. Do not attribute risks to individuals.",
  timeline_review:
    "Review the schedule data: call out unrealistic date ranges, tasks without slack, and dependency ordering issues. Suggest concrete adjustments.",
  blocker_advice:
    "Given the blocked work, propose ways to unblock it (information needed, smaller first steps, decision owners). Never blame people.",
  quality_checklist:
    "Create a QA/quality checklist for the deliverables, grouped by area, with pass criteria.",
  review_assist:
    "Create a reviewer checklist for the submitted work: what to verify against acceptance criteria. Remind that the final decision belongs to the human reviewer.",
  weekly_summary:
    "Write a weekly status summary: completed, in progress, blocked, next week's focus, and decisions needed. Use only the data provided.",
  stakeholder_update:
    "Write a 150-word stakeholder update covering progress, risks and the next milestone. Avoid jargon.",
  meeting_notes:
    "Turn the raw notes into: decisions, action items with owners (only owners named in the notes), and open questions.",
  message_polish:
    "Rewrite the draft message to be clear, respectful and concise. Keep the meaning; remove blame language. Return only the rewritten message plus one optional shorter variant.",
  retrospective:
    "Generate 8–10 retrospective prompts tailored to this project's stage, covering what worked, what didn't, and experiments to try.",
  portfolio_bio:
    "Write a 60–90 word professional bio from the supplied details and skills. Do not invent employers, degrees or metrics.",
  skill_suggestions:
    "From the project context and the person's listed skills, suggest skills worth highlighting and 2–3 concrete portfolio bullet points. Do not fabricate results.",
};

export function geminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export interface AiResult {
  feature: string;
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costCents: number;
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { message?: string };
}

async function buildProjectContext(projectId: string, user: User): Promise<string> {
  const { project } = await requireProjectAccess(projectId, user, "project.view");
  const db = getStore();
  const [phases, batches, tasks] = await Promise.all([
    db.collection<Phase>("phases").find({ where: { projectId } }),
    db.collection<Batch>("batches").find({ where: { projectId } }),
    db.collection<Task>("tasks").find({ where: { projectId } }),
  ]);
  const phaseTitle = new Map(phases.map((p) => [p.id, p.title]));
  const batchTitle = new Map(batches.map((b) => [b.id, b.title]));
  const statusCounts = tasks.reduce<Record<string, number>>((acc, task) => {
    acc[task.status] = (acc[task.status] ?? 0) + 1;
    return acc;
  }, {});

  const taskLines = tasks
    .slice(0, 60)
    .map(
      (task) =>
        `- ${task.title} | ${phaseTitle.get(task.phaseId) ?? "phase"} / ${task.batchId ? batchTitle.get(task.batchId) ?? "batch" : "no batch"} | ${task.status} | ${task.startDate.slice(0, 10)} → ${task.dueDate.slice(0, 10)}`
    )
    .join("\n");

  return [
    `Project: ${project.title}`,
    `Status: ${project.status} | Priority: ${project.priority} | Category: ${project.category}`,
    `Window: ${project.startDate.slice(0, 10)} → ${project.endDate.slice(0, 10)} | Timezone: ${project.timezone}`,
    `Description: ${project.description}`,
    project.scope ? `Scope: ${project.scope}` : "",
    project.objectives.length ? `Objectives:\n${project.objectives.map((o) => `- ${o}`).join("\n")}` : "",
    project.deliverables.length ? `Deliverables:\n${project.deliverables.map((d) => `- ${d}`).join("\n")}` : "",
    project.successCriteria.length ? `Success criteria:\n${project.successCriteria.map((c) => `- ${c}`).join("\n")}` : "",
    project.risks.length ? `Known risks:\n${project.risks.map((r) => `- ${r}`).join("\n")}` : "",
    project.tags.length ? `Tags: ${project.tags.join(", ")}` : "",
    `Phases (${phases.length}): ${phases.map((p) => `${p.title} [${p.status}]`).join(", ") || "none"}`,
    `Batches (${batches.length}): ${batches.map((b) => b.title).join(", ") || "none"}`,
    `Task status counts: ${Object.entries(statusCounts).map(([k, v]) => `${k}=${v}`).join(", ") || "none"}`,
    `Tasks (sample):\n${taskLines || "none"}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function runAiAssist(
  user: User,
  featureId: string,
  input: { projectId?: string; prompt?: string }
): Promise<AiResult> {
  const feature = getAiFeature(featureId);
  if (!feature) throw new AppError("Unknown AI feature.", { status: 404 });

  const settings = await getStore().collection<PlatformSettings>("platform_settings").get("platform");
  if (settings && !settings.aiEnabled) throw new AppError("AI is disabled platform-wide right now.", { status: 503 });
  if (!geminiConfigured()) {
    throw new AppError(
      "AI is not configured on this deployment. Add GEMINI_API_KEY on the server to enable AI assists.",
      { status: 503, code: "ai_unconfigured" }
    );
  }

  const ctx = await getEntitlements(user);
  assertAiQuota(ctx);
  if (!checkRateLimit(`ai:${user.id}`, 10, 60_000).ok) {
    throw new AppError("Slow down a little — AI requests are limited to 10 per minute.", { status: 429 });
  }

  const prompt = (input.prompt ?? "").trim();
  if (feature.context === "freeform" && prompt.length < 10) {
    throw new AppError("Provide at least a sentence of context for this assistant.", { status: 422 });
  }

  let contextBlock = "";
  if (feature.context === "project" || feature.context === "task") {
    if (!input.projectId) throw new AppError("Choose a project for this assistant.", { status: 422 });
    contextBlock = await buildProjectContext(input.projectId, user);
  }

  const instruction = INSTRUCTIONS[feature.id] ?? "Assist with the user's request using the provided context only.";
  const userText = [
    contextBlock ? `CONTEXT\n${contextBlock}` : "",
    prompt ? `USER INPUT\n${prompt.slice(0, 6000)}` : "",
    `TASK\n${instruction}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const models = (process.env.GEMINI_MODEL ?? "gemini-3.8-flash,gemini-flash-lite-latest")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const apiKey = process.env.GEMINI_API_KEY;
  const requestBody = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts: [{ text: userText }] }],
    generationConfig: { temperature: 0.5, maxOutputTokens: 1600 },
  };

  // Fall back to the next model when the preferred one is overloaded or retired.
  let res: Response | null = null;
  let body: GeminiResponse | null = null;
  let model = models[0];
  search: for (const candidate of models) {
    model = candidate;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidate)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey! },
          body: JSON.stringify(requestBody),
          cache: "no-store",
        }
      );
      body = (await res.json().catch(() => null)) as GeminiResponse | null;
      if (res.ok && body) break search;
      if (attempt === 0 && res.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      break;
    }
  }
  const db = getStore();
  const now = new Date().toISOString();

  if (!res || !res.ok || !body) {
    await db.collection<AiUsage>("ai_usage").insert({
      id: crypto.randomUUID(),
      userId: user.id,
      feature: feature.id,
      model,
      inputTokens: 0,
      outputTokens: 0,
      costCents: 0,
      ok: false,
      createdAt: now,
      updatedAt: now,
    });
    throw new AppError(body?.error?.message ?? "The AI service is unavailable right now.", { status: 502 });
  }

  const text = (body.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("")
    .trim();
  const inputTokens = body.usageMetadata?.promptTokenCount ?? 0;
  const outputTokens = body.usageMetadata?.candidatesTokenCount ?? 0;
  const assumptions = settings?.costAssumptions ?? DEFAULT_COST_ASSUMPTIONS;
  const costCents = estimateAiCostCents(inputTokens, outputTokens, assumptions);

  await db.collection<AiUsage>("ai_usage").insert({
    id: crypto.randomUUID(),
    userId: user.id,
    feature: feature.id,
    model,
    inputTokens,
    outputTokens,
    costCents,
    ok: Boolean(text),
    createdAt: now,
    updatedAt: now,
  });

  if (!text) throw new AppError("The AI returned an empty response. Try again with more context.", { status: 502 });
  return { feature: feature.id, text, model, inputTokens, outputTokens, costCents };
}
