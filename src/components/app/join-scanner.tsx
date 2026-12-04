"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import { Camera, CameraOff, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isDeviceAllowed } from "@/lib/device-access";

type DetectedBarcode = { rawValue: string };
type BarcodeDetectorLike = { detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]> };

function tokenFrom(raw: string): string | null {
  const value = raw.trim();
  const match = /\/join\/([0-9a-f]{32,64})/i.exec(value);
  if (match) return match[1];
  if (/^[0-9a-f]{32,64}$/i.test(value)) return value;
  return null;
}

export function JoinScanner({ label = "Scan QR to join", variant = "outline" }: { label?: string; variant?: "outline" | "default" }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [active, setActive] = React.useState(false);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const frameRef = React.useRef<number | null>(null);
  const stoppedRef = React.useRef(false);

  const stop = React.useCallback(() => {
    stoppedRef.current = true;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setActive(false);
  }, []);

  React.useEffect(() => {
    if (!open) {
      stop();
      return;
    }
    let cancelled = false;
    stoppedRef.current = false;

    async function start() {
      setError(null);
      if (!isDeviceAllowed("camera")) {
        setError("Camera is turned off in PaceUp. Turn it on in the device menu (top bar), or paste the join link instead.");
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("This browser does not expose a camera. Paste the join link instead.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setActive(true);
        scanLoop();
      } catch {
        setError("Camera permission was denied or no camera is available. Paste the join link instead.");
      }
    }

    async function scanLoop() {
      if (stoppedRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) {
        frameRef.current = requestAnimationFrame(scanLoop);
        return;
      }
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      let raw: string | null = null;

      const Detector = (window as unknown as { BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike })
        .BarcodeDetector;
      if (Detector) {
        try {
          const detector = new Detector({ formats: ["qr_code"] });
          const codes = await detector.detect(video);
          raw = codes[0]?.rawValue ?? null;
        } catch {
          /* fall through to jsQR */
        }
      }
      if (!raw && ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const found = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
        raw = found?.data ?? null;
      }

      if (raw) {
        const token = tokenFrom(raw);
        if (token) {
          stop();
          setOpen(false);
          router.push(`/join/${token}`);
          return;
        }
        setError("That code is not a PaceUp join code. Try the project QR again.");
      }
      frameRef.current = requestAnimationFrame(scanLoop);
    }

    void start();
    return () => {
      cancelled = true;
      stop();
    };
  }, [open, router, stop]);

  return (
    <>
      <Button type="button" variant={variant} onClick={() => setOpen(true)}>
        <ScanLine /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Camera className="size-4" /> Scan a project QR
            </DialogTitle>
            <DialogDescription>
              Point the camera at a PaceUp project QR. Scanning happens entirely on this device — no frames leave your
              browser.
            </DialogDescription>
          </DialogHeader>
          <div className="relative overflow-hidden rounded-lg border border-border bg-black">
            <video ref={videoRef} playsInline muted className="aspect-square w-full object-cover" />
            <canvas ref={canvasRef} className="hidden" />
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="size-48 rounded-xl border-2 border-white/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
            {!active && (
              <div className="absolute inset-0 grid place-items-center bg-black/60 p-6 text-center text-[12px] text-white">
                {error ?? "Starting camera…"}
              </div>
            )}
          </div>
          <div className="flex justify-between gap-2">
            <Button variant="outline" onClick={stop} disabled={!active}>
              <CameraOff /> Stop camera
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}