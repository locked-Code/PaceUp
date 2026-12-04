import { getCurrentUser } from "@/lib/auth/session";
import { AppError, errorMessage } from "@/lib/errors";
import { estimateAiCostCents } from "@/lib/pricing";
import { logAiUsage, prepareAiAssist, type AiHistoryTurn } from "@/server/services/ai";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface GeminiChunk {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { message?: string };
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Your session expired. Sign in again.", code: "unauthorized" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid request.", code: "bad_request" }, { status: 400 });
  }

  const featureId = typeof payload.featureId === "string" ? payload.featureId : "";
  const projectId = typeof payload.projectId === "string" && payload.projectId ? payload.projectId : undefined;
  const prompt = typeof payload.prompt === "string" ? payload.prompt.slice(0, 6000) : "";
  const history: AiHistoryTurn[] = Array.isArray(payload.history)
    ? payload.history
        .slice(-8)
        .map((raw) => {
          const turn = (raw ?? {}) as Record<string, unknown>;
          const role: AiHistoryTurn["role"] = turn.role === "assistant" ? "assistant" : "user";
          const text = typeof turn.text === "string" ? turn.text.slice(0, 3000) : "";
          return { role, text };
        })
        .filter((turn) => turn.text.trim().length > 0)
    : [];

  let prepared: Awaited<ReturnType<typeof prepareAiAssist>>;
  try {
    prepared = await prepareAiAssist(user, featureId, { projectId, prompt, history });
  } catch (err) {
    const status = err instanceof AppError ? err.status : 400;
    const code = err instanceof AppError ? err.code : undefined;
    return Response.json({ error: errorMessage(err), code }, { status });
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };

      let text = "";
      let inputTokens = 0;
      let outputTokens = 0;
      let model = prepared.models[0] ?? "gemini";
      let logged = false;
      const logOnce = async (ok: boolean) => {
        if (logged) return;
        logged = true;
        try {
          await logAiUsage({
            userId: user.id,
            feature: prepared.feature.id,
            model,
            inputTokens,
            outputTokens,
            costCents: estimateAiCostCents(inputTokens, outputTokens, prepared.assumptions),
            ok,
          });
        } catch {
          // Usage logging must never break the response.
        }
      };

      try {
        let completed = false;
        for (const candidate of prepared.models) {
          model = candidate;
          let res: Response;
          try {
            res = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidate)}:streamGenerateContent?alt=sse`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-goog-api-key": prepared.apiKey },
                body: JSON.stringify(prepared.requestBody),
                cache: "no-store",
                signal: request.signal,
              }
            );
          } catch (err) {
            if (request.signal.aborted) throw err;
            continue;
          }

          if (!res.ok || !res.body) {
            await res.json().catch(() => null);
            continue;
          }

          send({ type: "meta", model: candidate });
          const reader = res.body.getReader();
          let buffer = "";
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            for (const raw of lines) {
              const line = raw.trim();
              if (!line.startsWith("data:")) continue;
              const data = line.slice(5).trim();
              if (!data || data === "[DONE]") continue;
              let chunk: GeminiChunk;
              try {
                chunk = JSON.parse(data) as GeminiChunk;
              } catch {
                continue;
              }
              if (chunk.error?.message) {
                throw new AppError(chunk.error.message, { status: 502, code: "ai_unavailable" });
              }
              const delta = (chunk.candidates?.[0]?.content?.parts ?? [])
                .map((part) => part.text ?? "")
                .join("");
              if (delta) {
                text += delta;
                send({ type: "delta", text: delta });
              }
              if (chunk.usageMetadata) {
                inputTokens = chunk.usageMetadata.promptTokenCount ?? inputTokens;
                outputTokens = chunk.usageMetadata.candidatesTokenCount ?? outputTokens;
              }
            }
          }
          completed = true;
          break;
        }

        if (!completed) {
          await logOnce(false);
          send({
            type: "error",
            error: "The AI service is unavailable right now. Try again in a moment.",
            code: "ai_unavailable",
          });
          return;
        }

        await logOnce(Boolean(text));
        send({
          type: "done",
          model,
          inputTokens,
          outputTokens,
          costCents: estimateAiCostCents(inputTokens, outputTokens, prepared.assumptions),
        });
      } catch (err) {
        const aborted = request.signal.aborted;
        await logOnce(Boolean(text));
        send(
          aborted
            ? { type: "stopped" }
            : { type: "error", error: errorMessage(err), code: err instanceof AppError ? err.code : undefined }
        );
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
