"use client";

import * as React from "react";
import { Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isDeviceAllowed } from "@/lib/device-access";
import { dictationLanguage, getSpeechRecognition, type SpeechRecognitionLike } from "@/lib/speech";

export function DictationButton({
  onText,
  onStart,
  onEnd,
  disabled,
  className,
  title = "Dictate with your voice",
}: {
  onText: (text: string) => void;
  onStart?: () => void;
  onEnd?: () => void;
  disabled?: boolean;
  className?: string;
  title?: string;
}) {
  const [listening, setListening] = React.useState(false);
  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);

  React.useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
    };
  }, []);

  function toggle() {
    if (listening) {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      return;
    }
    if (!isDeviceAllowed("microphone")) {
      toast.error("Microphone is turned off in PaceUp.", {
        description: "Open the device menu in the top bar to allow it.",
      });
      return;
    }
    const Ctor = getSpeechRecognition();
    if (!Ctor) {
      toast.error("Live dictation needs Chrome or Edge.", {
        description: "Other browsers can still use voice notes instead.",
      });
      return;
    }
    const recognition = new Ctor();
    recognition.lang = dictationLanguage();
    recognition.continuous = true;
    recognition.interimResults = true;
    let finalText = "";
    recognition.onresult = (event) => {
      let interim = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0]?.transcript ?? "";
        else interim += result[0]?.transcript ?? "";
      }
      onText(`${finalText}${interim}`.trim());
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        toast.error("The browser blocked the microphone.", {
          description: "Allow it in site settings — the lock icon in the address bar.",
        });
      } else if (event.error && event.error !== "no-speech" && event.error !== "aborted") {
        toast.error(`Dictation stopped (${event.error}).`);
      }
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      onEnd?.();
    };
    try {
      recognition.start();
      recognitionRef.current = recognition;
      setListening(true);
      onStart?.();
    } catch {
      toast.error("Dictation could not start. Close other tabs that use the microphone.");
    }
  }

  return (
    <Button
      type="button"
      variant={listening ? "destructive" : "outline"}
      size="icon"
      onClick={toggle}
      disabled={disabled}
      aria-label={listening ? "Stop dictation" : "Start dictation"}
      aria-pressed={listening}
      title={listening ? "Stop dictation" : title}
      className={cn(listening && "animate-pulse", className)}
    >
      {listening ? <Square className="size-4" /> : <Mic />}
    </Button>
  );
}