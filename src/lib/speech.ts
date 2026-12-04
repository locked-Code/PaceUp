export interface SpeechResultAlternative {
  transcript: string;
}

export interface SpeechResult {
  isFinal: boolean;
  0: SpeechResultAlternative;
}

export interface SpeechResultEvent {
  results: ArrayLike<SpeechResult>;
}

export interface SpeechErrorEvent {
  error?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function dictationLanguage(): string {
  const lang = typeof navigator !== "undefined" ? navigator.language : "en";
  return lang.toLowerCase().startsWith("fr") ? "fr-FR" : "en-US";
}

export function joinTranscript(event: SpeechResultEvent): string {
  let text = "";
  for (let i = 0; i < event.results.length; i += 1) text += ` ${event.results[i][0]?.transcript ?? ""}`;
  return text.trim();
}