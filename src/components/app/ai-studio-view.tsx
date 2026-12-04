"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  ClipboardCopy,
  Mic,
  MicOff,
  RefreshCw,
  Sparkles,
  Square,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import type { AiFeature } from "@/lib/ai";
import { formatMoney, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/controls";
import { Badge } from "@/components/ui/badge";
import { AiMarkdown } from "@/components/app/ai-markdown";
import { UPGRADE_CTA, ctaForCode, notifyError } from "@/lib/notify-client";

const GROUPS = ["Planning", "Delivery", "Communication", "Growth"] as const;

const SUGGESTIONS = [
  "Keep it short and skimmable",
  "Focus on risks and blockers",
  "Write for an executive audience",
  "Use plain language, no jargon",
  "Add next steps with owners",
];

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  model?: string;
  costCents?: number;
  inputTokens?: number;
  outputTokens?: number;
  error?: string;
  code?: string;
  streaming?: boolean;
  stopped?: boolean;
}

type StreamEvent =
  | { type: "meta"; model: string }
  | { type: "delta"; text: string }
  | { type: "done"; model: string; inputTokens: number; outputTokens: number; costCents: number }
  | { type: "error"; error: string; code?: string }
  | { type: "stopped" };

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function AiStudioView({
  features,
  projects,
  used,
  limit,
  configured,
  aiEnabled,
}: {
  features: AiFeature[];
  projects: { id: string; title: string }[];
  used: number;
  limit: number;
  configured: boolean;
  aiEnabled: boolean;
}) {
  const [featureId, setFeatureId] = React.useState(features[0]?.id ?? "");
  const [projectId, setProjectId] = React.useState(projects[0]?.id ?? "");
  const [prompt, setPrompt] = React.useState("");
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [sessionUsed, setSessionUsed] = React.useState(0);
  const [listening, setListening] = React.useState(false);
  const [voiceLang, setVoiceLang] = React.useState<"en-US" | "fr-FR">("en-US");
  const [voiceSupported, setVoiceSupported] = React.useState(false);
  const router = useRouter();
  const abortRef = React.useRef<AbortController | null>(null);
  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);
  const baseDraftRef = React.useRef("");
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const lastRequest = React.useRef<{ text: string; featureId: string; projectId?: string } | null>(null);

  const feature = features.find((f) => f.id === featureId) ?? features[0];
  const needsProject = feature?.context !== "freeform";
  const usedNow = Math.min(limit, used + sessionUsed);
  const quotaPct = limit > 0 ? Math.min(100, Math.round((usedNow / limit) * 100)) : 0;
  const exhausted = usedNow >= limit;
  const blocked = !configured || !aiEnabled || exhausted;
  const canSend =
    !blocked &&
    !busy &&
    (!needsProject || Boolean(projectId)) &&
    (feature?.context !== "freeform" || prompt.trim().length >= 10);

  React.useEffect(() => {
    setSessionUsed(0);
  }, [used]);

  React.useEffect(() => {
    setVoiceSupported(Boolean(getSpeechRecognition()));
    return () => {
      recognitionRef.current?.stop();
      abortRef.current?.abort();
    };
  }, []);

  React.useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages]);

  function patchMessage(id: string, patch: Partial<ChatMessage>) {
    setMessages((prev) => prev.map((message) => (message.id === id ? { ...message, ...patch } : message)));
  }

  async function runStream(text: string, activeFeatureId: string, activeProjectId: string | undefined) {
    const history = messages
      .filter((message) => !message.streaming && !message.error && message.text.trim())
      .slice(-8)
      .map((message) => ({ role: message.role, text: message.text }));

    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", text };
    const assistantId = crypto.randomUUID();
    setMessages((prev) => [
      ...prev,
      userMessage,
      { id: assistantId, role: "assistant", text: "", streaming: true },
    ]);
    setBusy(true);
    lastRequest.current = { text, featureId: activeFeatureId, projectId: needsProject ? activeProjectId : undefined };

    const controller = new AbortController();
    abortRef.current = controller;
    let streamed = "";

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          featureId: activeFeatureId,
          projectId: needsProject ? activeProjectId : undefined,
          prompt: text,
          history,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
        const message = data?.error ?? "The assistant is unavailable right now.";
        patchMessage(assistantId, { streaming: false, error: message, code: data?.code });
        if (ctaForCode(data?.code)) notifyError("Draft not generated", { description: message, cta: UPGRADE_CTA });
        else toast.error(message);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;

      reading: while (!finished) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";
        for (const block of blocks) {
          for (const line of block.split("\n")) {
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload) continue;
            let event: StreamEvent;
            try {
              event = JSON.parse(payload) as StreamEvent;
            } catch {
              continue;
            }
            if (event.type === "meta") {
              patchMessage(assistantId, { model: event.model });
            } else if (event.type === "delta") {
              streamed += event.text;
              patchMessage(assistantId, { text: streamed });
            } else if (event.type === "done") {
              finished = true;
              if (streamed) setSessionUsed((count) => count + 1);
              patchMessage(assistantId, {
                streaming: false,
                text: streamed || "The assistant returned an empty answer. Try again with more detail.",
                model: event.model,
                inputTokens: event.inputTokens,
                outputTokens: event.outputTokens,
                costCents: event.costCents,
                ...(streamed ? {} : { error: "The assistant returned an empty answer. Try again with more detail." }),
              });
              break reading;
            } else if (event.type === "error") {
              finished = true;
              patchMessage(assistantId, { streaming: false, error: event.error, code: event.code });
              if (ctaForCode(event.code)) {
                notifyError("Draft not generated", { description: event.error, cta: UPGRADE_CTA });
              } else {
                toast.error(event.error);
              }
              break reading;
            } else if (event.type === "stopped") {
              finished = true;
              patchMessage(assistantId, { streaming: false, stopped: true });
              break reading;
            }
          }
        }
      }

      if (!finished) {
        patchMessage(assistantId, { streaming: false, stopped: true });
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        patchMessage(assistantId, { streaming: false, stopped: true });
      } else {
        const message = err instanceof Error ? err.message : "The connection dropped.";
        patchMessage(assistantId, { streaming: false, error: message });
        toast.error(message);
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
      router.refresh();
    }
  }

  function send() {
    const text = prompt.trim();
    if (!canSend || !feature) return;
    setPrompt("");
    void runStream(text, feature.id, projectId);
  }

  function regenerate() {
    if (busy || !lastRequest.current) return;
    void runStream(lastRequest.current.text, lastRequest.current.featureId, lastRequest.current.projectId);
  }

  function stop() {
    abortRef.current?.abort();
  }

  async function copy(text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied to clipboard.");
    } catch {
      toast.error("Clipboard is unavailable in this browser.");
    }
  }

  function toggleVoice() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = getSpeechRecognition();
    if (!Ctor) {
      toast.error("Voice input needs Chrome or Edge.");
      return;
    }
    const recognition = recognitionRef.current ?? new Ctor();
    recognitionRef.current = recognition;
    recognition.lang = voiceLang;
    recognition.continuous = true;
    recognition.interimResults = true;
    baseDraftRef.current = prompt.trim();
    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0].transcript;
        else interimText += result[0].transcript;
      }
      const merged = `${finalText}${interimText}`.trim();
      const base = baseDraftRef.current;
      setPrompt(`${base}${base && merged ? " " : ""}${merged}`);
    };
    recognition.onerror = (event) => {
      if (event.error && event.error !== "aborted" && event.error !== "no-speech") {
        toast.error(`Voice input stopped: ${event.error}`);
      }
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    try {
      recognition.start();
      setListening(true);
    } catch {
      toast.error("Voice input could not start. Try again.");
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <div className="space-y-4">
        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-muted-foreground">Monthly AI quota</span>
              <span className="tabular-nums">
                {usedNow} / {limit}
              </span>
            </div>
            <Progress value={quotaPct} className={exhausted ? "bg-red-500/20" : undefined} />
            <p className="text-[10px] text-muted-foreground">
              Counted per successful reply. Streaming replies are logged with real token usage.
            </p>
          </CardContent>
        </Card>

        <div className="space-y-1">
          <p className="label-caps mb-1.5">Assistants</p>
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {GROUPS.map((group) => {
              const groupFeatures = features.filter((f) => f.group === group);
              if (!groupFeatures.length) return null;
              return (
                <div key={group}>
                  <p className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/70">
                    {group}
                  </p>
                  <div className="space-y-1">
                    {groupFeatures.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFeatureId(item.id)}
                        className={cn(
                          "w-full rounded-[4px] border px-2.5 py-2 text-left text-[12px] transition-colors",
                          featureId === item.id
                            ? "border-primary/40 bg-primary/5 text-foreground"
                            : "border-transparent text-muted-foreground hover:border-border hover:bg-muted/40"
                        )}
                        aria-pressed={featureId === item.id}
                      >
                        <span className="block font-medium">{item.label}</span>
                        <span className="block text-[10px] leading-4">{item.description}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <Alert variant="info">
          <Sparkles />
          <span>
            AI output is a suggestion only. It never edits project data, changes task statuses, or affects a member’s
            standing. Do not paste confidential third-party data you lack rights to send.
          </span>
        </Alert>

        {!configured && (
          <Alert variant="warning">
            <TriangleAlert />
            <span>
              Gemini is not configured on this deployment. Set <code className="font-mono">GEMINI_API_KEY</code> on the
              server (never in browser code) to enable AI assists.
            </span>
          </Alert>
        )}
        {configured && !aiEnabled && (
          <Alert variant="warning">
            <TriangleAlert />
            <span>AI is currently disabled platform-wide by an administrator.</span>
          </Alert>
        )}
        {exhausted && (
          <Alert variant="warning">
            <TriangleAlert />
            <span>You have used your monthly AI quota. It resets at the start of next month, or upgrade for more.</span>
          </Alert>
        )}
        {needsProject && projects.length === 0 && (
          <Alert variant="warning">
            <TriangleAlert />
            <span>Join or create a project to use project-grounded assistants.</span>
          </Alert>
        )}

        <Card className="flex min-h-[560px] flex-col overflow-hidden">
          <CardHeader className="flex-row items-center justify-between gap-2 border-b border-border">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-full bg-primary/10 text-primary">
                <Sparkles className="size-4" />
              </span>
              <div>
                <CardTitle className="text-[13px]">PaceUp assistant</CardTitle>
                <p className="text-[10px] text-muted-foreground">
                  {feature?.label} · streamed from Gemini · conversations are not saved
                </p>
              </div>
            </div>
            <Badge variant="muted" className="font-mono text-[10px]">
              {busy ? "streaming" : "ready"}
            </Badge>
          </CardHeader>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
            {messages.length === 0 && (
              <div className="mx-auto max-w-md space-y-3 py-8 text-center">
                <span className="mx-auto grid size-11 place-items-center rounded-full bg-primary/10 text-primary">
                  <Sparkles className="size-5" />
                </span>
                <p className="text-[14px] font-medium">{feature?.label}</p>
                <p className="text-[12px] leading-5 text-muted-foreground">{feature?.description}</p>
                <p className="text-[11px] text-muted-foreground">
                  Replies appear live, token by token. You can stop, copy or regenerate any answer.
                </p>
              </div>
            )}

            {messages.map((message) =>
              message.role === "user" ? (
                <div key={message.id} className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-[13px] leading-5 text-primary-foreground">
                    {message.text}
                  </div>
                </div>
              ) : (
                <div key={message.id} className="flex gap-2">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    <Sparkles className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-border bg-card px-3.5 py-2.5">
                    {message.error ? (
                      <div className="space-y-2">
                        <Alert variant="destructive">
                          <TriangleAlert />
                          <span className="flex-1">{message.error}</span>
                        </Alert>
                        {ctaForCode(message.code) && (
                          <Button size="sm" asChild>
                            <Link href="/app/billing">View plans</Link>
                          </Button>
                        )}
                      </div>
                    ) : message.text ? (
                      <AiMarkdown text={message.text} />
                    ) : (
                      <div className="flex items-center gap-1.5 py-1 text-[12px] text-muted-foreground">
                        <span className="inline-flex gap-1">
                          <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.2s]" />
                          <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.1s]" />
                          <span className="size-1.5 animate-bounce rounded-full bg-primary" />
                        </span>
                        Thinking…
                      </div>
                    )}

                    {message.streaming && message.text && (
                      <span className="mt-1 inline-block h-3.5 w-1.5 animate-pulse rounded-sm bg-primary align-middle" />
                    )}

                    {!message.streaming && (message.text || message.stopped) && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2">
                        {message.stopped && <span className="text-[10px] text-muted-foreground">Stopped early.</span>}
                        {typeof message.costCents === "number" && (
                          <span className="text-[10px] text-muted-foreground">
                            {message.inputTokens ?? 0} in · {message.outputTokens ?? 0} out ·{" "}
                            {formatMoney(message.costCents, "USD")}
                          </span>
                        )}
                        <div className="ml-auto flex items-center gap-1">
                          {message.text && (
                            <Button size="sm" variant="ghost" onClick={() => void copy(message.text)}>
                              <ClipboardCopy className="size-3.5" /> Copy
                            </Button>
                          )}
                          {message.id === messages[messages.length - 1]?.id && lastRequest.current && (
                            <Button size="sm" variant="ghost" onClick={regenerate}>
                              <RefreshCw className="size-3.5" /> Regenerate
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
          </div>

          <div className="space-y-2 border-t border-border bg-muted/20 p-3">
            {needsProject && projects.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Project</span>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger className="h-7 max-w-[260px] text-[12px]">
                    <SelectValue placeholder="Choose a project" />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((project) => (
                      <SelectItem key={project.id} value={project.id}>
                        {project.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="text-[10px] text-muted-foreground">Only this project’s data is sent.</span>
              </div>
            )}

            <Field
              label={feature?.context === "freeform" ? "Your details" : "Message"}
              required={feature?.context === "freeform"}
              hint={feature?.context === "freeform" ? "At least a sentence." : "Extra instructions are optional."}
            >
              <div className="relative">
                <Textarea
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      if (canSend) send();
                    }
                  }}
                  rows={3}
                  maxLength={6000}
                  placeholder={
                    feature?.context === "freeform"
                      ? "Paste the notes, draft or details you want help with…"
                      : "Ask a follow-up or give extra instructions…"
                  }
                  className="pr-24"
                />
                <div className="absolute bottom-2 right-2 flex items-center gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className={cn("size-8", listening && "bg-destructive/10 text-destructive")}
                    onClick={toggleVoice}
                    disabled={!voiceSupported || busy}
                    aria-label={listening ? "Stop voice input" : "Start voice input"}
                    title={voiceSupported ? "Voice input" : "Voice input needs Chrome or Edge"}
                  >
                    {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
                  </Button>
                  {busy ? (
                    <Button type="button" size="icon" variant="outline" className="size-8" onClick={stop} aria-label="Stop generating">
                      <Square className="size-3.5" />
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="icon"
                      className="size-8"
                      onClick={send}
                      disabled={!canSend}
                      aria-label="Send message"
                    >
                      <ArrowUp className="size-4" />
                    </Button>
                  )}
                </div>
              </div>
            </Field>

            <div className="flex flex-wrap items-center gap-1.5" aria-label="Prompt suggestions">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() =>
                    setPrompt((prev) => (prev.includes(suggestion) ? prev : `${prev ? `${prev.trim()} ` : ""}${suggestion}.`))
                  }
                  className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
                >
                  {suggestion}
                </button>
              ))}
              <span className="ml-auto flex items-center gap-2 text-[10px] text-muted-foreground">
                <span>{prompt.length}/6000</span>
                <Select value={voiceLang} onValueChange={(value) => setVoiceLang(value as "en-US" | "fr-FR")}>
                  <SelectTrigger className="h-6 w-[92px] text-[10px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en-US">Voice: EN</SelectItem>
                    <SelectItem value="fr-FR">Voice: FR</SelectItem>
                  </SelectContent>
                </Select>
              </span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
