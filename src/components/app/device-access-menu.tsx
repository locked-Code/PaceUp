"use client";

import * as React from "react";
import { Camera, MapPin, Mic, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import {
  DEVICE_LABELS,
  getDevicePrefs,
  setDevicePref,
  subscribeDevicePrefs,
  type DeviceKind,
  type DevicePrefs,
} from "@/lib/device-access";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/controls";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type PermissionInfo = PermissionState | "unsupported";

const ICONS: Record<DeviceKind, React.ComponentType<{ className?: string }>> = {
  microphone: Mic,
  camera: Camera,
  location: MapPin,
};

const KINDS: DeviceKind[] = ["microphone", "camera", "location"];

function permissionName(kind: DeviceKind): string {
  return kind === "location" ? "geolocation" : kind;
}

export function DeviceAccessMenu() {
  const [prefs, setPrefs] = React.useState<DevicePrefs>({ microphone: true, camera: true, location: true });
  const [permissions, setPermissions] = React.useState<Record<DeviceKind, PermissionInfo>>({
    microphone: "prompt",
    camera: "prompt",
    location: "prompt",
  });
  const [requesting, setRequesting] = React.useState<DeviceKind | null>(null);

  const refresh = React.useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) {
      setPermissions({ microphone: "unsupported", camera: "unsupported", location: "unsupported" });
      return;
    }
    const next: Record<DeviceKind, PermissionInfo> = {
      microphone: "prompt",
      camera: "prompt",
      location: "prompt",
    };
    for (const kind of KINDS) {
      try {
        const status = await navigator.permissions.query({ name: permissionName(kind) } as PermissionDescriptor);
        next[kind] = status.state;
      } catch {
        next[kind] = "unsupported";
      }
    }
    setPermissions(next);
  }, []);

  React.useEffect(() => {
    setPrefs(getDevicePrefs());
    void refresh();
    return subscribeDevicePrefs(setPrefs);
  }, [refresh]);

  async function requestAccess(kind: DeviceKind) {
    setRequesting(kind);
    try {
      if (kind === "microphone" && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      } else if (kind === "camera" && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach((track) => track.stop());
      } else if (kind === "location" && navigator.geolocation) {
        await new Promise<void>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(() => resolve(), reject, { timeout: 12000 })
        );
      } else {
        toast.error(`${DEVICE_LABELS[kind]} is not available in this browser.`);
        return;
      }
      toast.success(`${DEVICE_LABELS[kind]} allowed.`);
    } catch {
      toast.error(`The browser refused access to the ${DEVICE_LABELS[kind].toLowerCase()}.`, {
        description: "Allow it in site settings — the lock icon in the address bar.",
      });
    } finally {
      setRequesting(null);
      void refresh();
    }
  }

  function toggle(kind: DeviceKind, enabled: boolean) {
    setDevicePref(kind, enabled);
    if (enabled && permissions[kind] !== "granted") void requestAccess(kind);
  }

  const restricted = KINDS.some((kind) => !prefs[kind] || permissions[kind] === "denied");

  function statusText(kind: DeviceKind): string {
    if (!prefs[kind]) return "Off in PaceUp";
    if (permissions[kind] === "granted") return "Allowed";
    if (permissions[kind] === "denied") return "Blocked by browser";
    if (permissions[kind] === "unsupported") return "Browser controls this";
    return "Ask when needed";
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Device access" title="Device access">
          <SlidersHorizontal />
          {restricted && <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <DropdownMenuLabel className="px-3 py-2">Device access</DropdownMenuLabel>
        <DropdownMenuSeparator className="mx-0 my-0" />
        <div className="divide-y divide-border">
          {KINDS.map((kind) => {
            const Icon = ICONS[kind];
            const granted = permissions[kind] === "granted";
            return (
              <div key={kind} className="flex items-start gap-2.5 px-3 py-2.5">
                <Icon className="mt-1 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-foreground">{DEVICE_LABELS[kind]}</p>
                  <p
                    className={cn(
                      "text-[11px]",
                      permissions[kind] === "denied" ? "text-destructive" : "text-muted-foreground"
                    )}
                  >
                    {statusText(kind)}
                  </p>
                  {!granted && permissions[kind] !== "unsupported" && prefs[kind] && (
                    <button
                      type="button"
                      onClick={() => void requestAccess(kind)}
                      disabled={requesting === kind}
                      className="mt-1 text-[11px] font-semibold text-primary hover:underline disabled:opacity-60"
                    >
                      {requesting === kind ? "Waiting for the browser…" : "Allow in browser"}
                    </button>
                  )}
                </div>
                <Switch
                  checked={prefs[kind]}
                  onCheckedChange={(checked) => toggle(kind, checked)}
                  aria-label={`${DEVICE_LABELS[kind]} in PaceUp`}
                />
              </div>
            );
          })}
        </div>
        <DropdownMenuSeparator className="mx-0 my-0" />
        <p className="px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
          Turning a device off here stops PaceUp from asking for it. Only your browser can fully block or revoke a
          permission; use the lock icon in the address bar for that.
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}