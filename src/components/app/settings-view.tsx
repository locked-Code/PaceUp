"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Download,
  KeyRound,
  LocateFixed,
  MonitorSmartphone,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import type { PasscodeScope, ProfileVisibility, UserPreferences } from "@/lib/types";
import { ACCENT_PRESETS } from "@/lib/accents";
import { THEME_MODES } from "@/lib/constants";
import { captureDeviceFix, type DeviceFix } from "@/lib/map/device-location";
import { useTheme } from "@/components/theme/theme-provider";
import { cn, timeAgo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, Field } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input, Textarea } from "@/components/ui/input";
import { OtpInput } from "@/components/ui/otp-input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/controls";
import {
  clearOfflinePages,
  getOfflineSettings,
  lastSyncAt,
  saveOfflineSettings,
  syncPagesFromCloud,
  type OfflineSettings,
} from "@/lib/offline";
import {
  pendingChangeCount,
  QUEUE_EVENT,
  uploadQueuedChanges,
} from "@/lib/offline-queue";
import { UserAvatar } from "@/components/ui/avatar";
import { logEvent } from "@/lib/action-log";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  changePasscodeAction,
  changePasswordAction,
  deleteAccountAction,
  resendVerificationAction,
  resetTutorialsAction,
  revokeAllSessionsAction,
  setPasscodeAction,
  updateAppearanceAction,
  updatePasscodeScopesAction,
  updateProfileAction,
} from "@/server/actions/auth";

export interface SettingsUser {
  name: string;
  email: string;
  emailVerified: boolean;
  phone: string | null;
  phoneVerified: boolean;
  passcodeSet: boolean;
  passcodeScopes: PasscodeScope[];
  country: string | null;
  timezone: string;
  profession: string | null;
  skills: string[];
  experience: string | null;
  bio: string | null;
  website: string | null;
  avatarUrl: string | null;
  socials: { linkedin?: string; github?: string; x?: string };
  profileVisibility: ProfileVisibility;
  prefs: UserPreferences;
  lastLoginAt: string | null;
}

const PASSCODE_SCOPE_OPTIONS: { value: PasscodeScope; label: string; hint: string }[] = [
  {
    value: "app",
    label: "Opening PaceUp",
    hint: "Ask before the clock screen whenever the app reloads or a new tab starts.",
  },
  { value: "billing", label: "Accessing billing", hint: "Ask before opening billing and plan pages." },
  {
    value: "billingActions",
    label: "Making billing changes",
    hint: "Ask before payments, plan changes, cancellations and refunds.",
  },
  { value: "tasks", label: "Accessing tasks", hint: "Ask before opening your task list." },
  { value: "projects", label: "Opening projects", hint: "Ask before opening any project workspace." },
];

const VISIBILITY_COPY: Record<ProfileVisibility, string> = {
  public: "Anyone with the link can see your profile and public portfolio.",
  members: "Only signed-in members who share a project with you can see your profile.",
  private: "Only you and platform administrators can see your profile.",
};

function ChipEditor({
  values,
  onChange,
  placeholder,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = React.useState("");
  function add() {
    const value = draft.trim();
    if (!value) return;
    if (!values.includes(value)) onChange([...values, value]);
    setDraft("");
  }
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
        />
        <Button type="button" variant="outline" onClick={add}>
          Add
        </Button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((value) => (
            <Badge key={value} variant="muted" className="gap-1">
              {value}
              <button
                type="button"
                onClick={() => onChange(values.filter((v) => v !== value))}
                className="text-muted-foreground hover:text-foreground"
                aria-label={`Remove ${value}`}
              >
                ×
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

export function SettingsView({ user }: { user: SettingsUser }) {
  const router = useRouter();
  const theme = useTheme();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = React.useState(false);
  const avatarInputRef = React.useRef<HTMLInputElement>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  function applyFieldErrors(fieldErrors?: Record<string, string[]>) {
    setErrors(
      Object.fromEntries(Object.entries(fieldErrors ?? {}).map(([field, messages]) => [field, messages[0] ?? ""]))
    );
  }

  const [profile, setProfile] = React.useState({
    name: user.name,
    phone: user.phone ?? "",
    country: user.country ?? "",
    timezone: user.timezone || "UTC",
    profession: user.profession ?? "",
    skills: user.skills ?? [],
    experience: user.experience ?? "",
    bio: user.bio ?? "",
    website: user.website ?? "",
    avatarUrl: user.avatarUrl ?? "",
    linkedin: user.socials.linkedin ?? "",
    github: user.socials.github ?? "",
    x: user.socials.x ?? "",
    profileVisibility: user.profileVisibility,
  });

  const [prefs, setPrefs] = React.useState<UserPreferences>(user.prefs);
  const [locationFix, setLocationFix] = React.useState<DeviceFix | null>(null);
  const [locating, setLocating] = React.useState(false);
  const [current, setCurrent] = React.useState("");
  const [next, setNext] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [currentPasscode, setCurrentPasscode] = React.useState("");
  const [newPasscode, setNewPasscode] = React.useState("");
  const [confirmPasscode, setConfirmPasscode] = React.useState("");
  const [passcodeScopes, setPasscodeScopes] = React.useState<PasscodeScope[]>(
    user.passcodeScopes?.length ? user.passcodeScopes : ["app"]
  );
  const [offlineSettings, setOfflineSettings] = React.useState<OfflineSettings>({
    autoDownload: false,
    autoUpload: true,
  });
  const [pendingCount, setPendingCount] = React.useState(0);
  const [online, setOnline] = React.useState(true);
  const [lastDownloadAt, setLastDownloadAt] = React.useState(0);

  React.useEffect(() => {
    setOfflineSettings(getOfflineSettings());
    setPendingCount(pendingChangeCount());
    setOnline(navigator.onLine);
    setLastDownloadAt(lastSyncAt());
    const onQueue = () => setPendingCount(pendingChangeCount());
    const onConnection = () => setOnline(navigator.onLine);
    window.addEventListener(QUEUE_EVENT, onQueue);
    window.addEventListener("online", onConnection);
    window.addEventListener("offline", onConnection);
    return () => {
      window.removeEventListener(QUEUE_EVENT, onQueue);
      window.removeEventListener("online", onConnection);
      window.removeEventListener("offline", onConnection);
    };
  }, []);

  function updateOfflineSetting(key: keyof OfflineSettings, value: boolean) {
    const next = { ...offlineSettings, [key]: value };
    setOfflineSettings(next);
    saveOfflineSettings(next);
  }

  async function syncOffline() {
    setBusy("offline-sync");
    try {
      const result = await syncPagesFromCloud();
      setLastDownloadAt(lastSyncAt());
      logEvent(
        "sync",
        "pages.sync_requested",
        result.ok > 0
          ? `Manual sync downloaded ${result.ok} page${result.ok === 1 ? "" : "s"}${result.failed ? `; ${result.failed} failed` : ""}.`
          : "Manual sync downloaded nothing; the device may be offline.",
        result.ok > 0 ? "success" : "failed"
      );
      if (result.ok === 0) toast.error("Nothing could be downloaded. Check your connection and try again.");
      else
        toast.success(
          `Downloaded ${result.ok} page${result.ok === 1 ? "" : "s"} for offline use${result.failed ? `; ${result.failed} failed` : ""}.`
        );
    } finally {
      setBusy(null);
    }
  }

  async function clearOffline() {
    setBusy("offline-clear");
    await clearOfflinePages();
    logEvent("sync", "pages.cleared", "Removed the downloaded offline pages from this device.", "success");
    setLastDownloadAt(0);
    setBusy(null);
    toast.success("Downloaded pages were removed from this device.");
  }

  async function uploadNow() {
    setBusy("offline-upload");
    const result = await uploadQueuedChanges();
    setBusy(null);
    setPendingCount(pendingChangeCount());
    logEvent(
      "sync",
      "changes.manual_upload",
      `${result.uploaded} queued change${result.uploaded === 1 ? "" : "s"} uploaded; ${result.failed} failed.`,
      result.failed > 0 ? "failed" : "success"
    );
    if (result.failed > 0) toast.error(`${result.failed} change${result.failed === 1 ? "" : "s"} still could not upload.`);
    if (result.uploaded > 0) {
      toast.success(`${result.uploaded} queued change${result.uploaded === 1 ? "" : "s"} uploaded.`);
      router.refresh();
    }
  }
  const [revokeOpen, setRevokeOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [wipeOpen, setWipeOpen] = React.useState(false);
  const [deletePassword, setDeletePassword] = React.useState("");
  const [deleteConfirm, setDeleteConfirm] = React.useState("");

  async function wipeDeviceData() {
    setBusy("wipe");
    try {
      for (const store of [window.localStorage, window.sessionStorage]) {
        for (let index = store.length - 1; index >= 0; index -= 1) {
          const key = store.key(index);
          if (key?.startsWith("paceup")) store.removeItem(key);
        }
      }
      if ("caches" in window) {
        const names = await caches.keys();
        await Promise.all(names.filter((name) => name.startsWith("paceup")).map((name) => caches.delete(name)));
      }
      try {
        const factory = indexedDB as IDBFactory & { databases?: () => Promise<IDBDatabaseInfo[]> };
        if (factory.databases) {
          const dbs = await factory.databases();
          await Promise.all(
            dbs
              .filter((db) => db.name?.startsWith("paceup"))
              .map(
                (db) =>
                  new Promise<void>((resolve) => {
                    const request = indexedDB.deleteDatabase(db.name!);
                    request.onsuccess = request.onerror = request.onblocked = () => resolve();
                  })
              )
          );
        }
      } catch {
        /* IndexedDB may be unavailable in private mode */
      }
      logEvent("sync", "storage.device_cleared", "Cleared this device's local app data.", "success");
      toast.success("Local app data cleared. Reloading…");
      window.setTimeout(() => window.location.reload(), 700);
    } finally {
      setBusy(null);
      setWipeOpen(false);
    }
  }

  function setProfileField<K extends keyof typeof profile>(key: K, value: (typeof profile)[K]) {
    setProfile((prev) => ({ ...prev, [key]: value }));
  }

  async function resizeAvatar(file: File): Promise<Blob> {
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) throw new Error("Choose a PNG, JPEG or WebP image.");
    if (file.size > 8 * 1024 * 1024) throw new Error("That image is larger than 8 MB.");
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser could not process the image.");
    const side = Math.min(bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
    bitmap.close();
    return new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not prepare the photo."))), "image/png")
    );
  }

  async function uploadAvatar(file: File) {
    setAvatarBusy(true);
    try {
      const blob = await resizeAvatar(file);
      const form = new FormData();
      form.append("file", new File([blob], "avatar.png", { type: "image/png" }));
      const response = await fetch("/api/profile/avatar", { method: "POST", body: form });
      const payload = (await response.json()) as { ok: boolean; url?: string; error?: string };
      if (!payload.ok || !payload.url) {
        toast.error(payload.error ?? "Photo upload failed.");
        return;
      }
      setProfileField("avatarUrl", payload.url);
      toast.success("Profile photo updated.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Photo upload failed.");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function removeAvatar() {
    if (!window.confirm("Remove your profile photo?")) return;
    setAvatarBusy(true);
    const response = await fetch("/api/profile/avatar", { method: "DELETE" });
    setAvatarBusy(false);
    if (!response.ok) {
      toast.error("Could not remove the photo.");
      return;
    }
    setProfileField("avatarUrl", "");
    toast.success("Profile photo removed.");
    router.refresh();
  }

  async function useDeviceLocation() {
    setLocating(true);
    const fix = await captureDeviceFix();
    setLocating(false);
    if (!fix) {
      toast.error("Location not shared", {
        description: "Allow location access in your browser, or type the country code manually.",
      });
      return;
    }
    setLocationFix(fix);
    setProfile((prev) => ({
      ...prev,
      country: fix.country ?? prev.country,
      timezone: fix.timeZone ?? prev.timezone,
    }));
    toast.success("Location captured", { description: "Save the profile to store your region on the map." });
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    setBusy("profile");
    setErrors({});
    const result = await updateProfileAction({
      name: profile.name,
      phone: profile.phone.trim() || undefined,
      country: profile.country.trim() || "",
      timezone: profile.timezone.trim(),
      location: locationFix
        ? {
            latitude: locationFix.latitude,
            longitude: locationFix.longitude,
            accuracy: locationFix.accuracy,
            timeZone: locationFix.timeZone,
            region: locationFix.region,
            city: locationFix.city,
          }
        : undefined,
      profession: profile.profession.trim() || undefined,
      skills: profile.skills,
      experience: profile.experience.trim() || undefined,
      bio: profile.bio.trim() || undefined,
      website: profile.website.trim() || undefined,
      avatarUrl: profile.avatarUrl.trim() || undefined,
      socials: {
        linkedin: profile.linkedin.trim() || undefined,
        github: profile.github.trim() || undefined,
        x: profile.x.trim() || undefined,
      },
      profileVisibility: profile.profileVisibility,
    });
    setBusy(null);
    if (!result.ok) {
      applyFieldErrors(result.fieldErrors);
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Profile saved.");
    setLocationFix(null);
    router.refresh();
  }

  async function saveAppearance() {
    setBusy("appearance");
    const result = await updateAppearanceAction({
      theme: prefs.theme,
      accent: prefs.accent,
      density: prefs.density,
      fontScale: prefs.fontScale,
      reducedMotion: prefs.reducedMotion,
    });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Appearance saved.");
    router.refresh();
  }

  async function savePassword(event: React.FormEvent) {
    event.preventDefault();
    setBusy("password");
    setErrors({});
    const result = await changePasswordAction({ current, password: next, confirm });
    setBusy(null);
    if (!result.ok) {
      applyFieldErrors(result.fieldErrors);
      toast.error(result.error);
      return;
    }
    setCurrent("");
    setNext("");
    setConfirm("");
    toast.success(result.message ?? "Password changed.");
  }

  async function savePasscode(event: React.FormEvent) {
    event.preventDefault();
    setBusy("passcode");
    setErrors({});
    const result = user.passcodeSet
      ? await changePasscodeAction({
          current: currentPasscode,
          passcode: newPasscode,
          confirm: confirmPasscode,
          scopes: passcodeScopes,
        })
      : await setPasscodeAction({ passcode: newPasscode, confirm: confirmPasscode, scopes: passcodeScopes });
    setBusy(null);
    if (!result.ok) {
      applyFieldErrors(result.fieldErrors);
      toast.error(result.error);
      return;
    }
    setCurrentPasscode("");
    setNewPasscode("");
    setConfirmPasscode("");
    toast.success(result.message ?? "Passcode updated.");
    router.refresh();
  }

  async function savePasscodeScopes() {
    setBusy("scopes");
    const result = await updatePasscodeScopesAction({ scopes: passcodeScopes });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Passcode protection updated.");
    router.refresh();
  }

  function togglePasscodeScope(scope: PasscodeScope) {
    setPasscodeScopes((current) =>
      current.includes(scope) ? current.filter((value) => value !== scope) : [...current, scope]
    );
  }

  async function resendVerification() {
    setBusy("verify");
    const result = await resendVerificationAction();
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Verification email sent.");
  }

  async function revokeSessions() {
    setBusy("revoke");
    const result = await revokeAllSessionsAction();
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setRevokeOpen(false);
    toast.success(result.message ?? "Other sessions signed out.");
    router.refresh();
  }

  async function replayTour() {
    setBusy("tour");
    const result = await resetTutorialsAction();
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Product tour reset — it will reappear in your console.");
    router.refresh();
  }

  async function deleteAccount() {
    setBusy("delete");
    const result = await deleteAccountAction({ password: deletePassword, confirm: deleteConfirm });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Account deleted.");
    router.push("/");
    router.refresh();
  }

  return (
    <Tabs defaultValue="profile" className="space-y-4">
      <TabsList className="no-scrollbar max-w-full overflow-x-auto">
        <TabsTrigger value="profile">
          <UserRound className="size-3.5" /> Profile
        </TabsTrigger>
        <TabsTrigger value="appearance">
          <Sparkles className="size-3.5" /> Appearance
        </TabsTrigger>
        <TabsTrigger value="security">
          <KeyRound className="size-3.5" /> Security
        </TabsTrigger>
        <TabsTrigger value="offline">
          <Download className="size-3.5" /> Offline
        </TabsTrigger>
        <TabsTrigger value="account">
          <ShieldAlert className="size-3.5" /> Data & account
        </TabsTrigger>
      </TabsList>

      <TabsContent value="profile">
        <form onSubmit={saveProfile} className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Identity</CardTitle>
                <CardDescription>This is what teammates see across projects, chat, and your portfolio.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name" required error={errors.name}>
                  <Input value={profile.name} onChange={(e) => setProfileField("name", e.target.value)} />
                </Field>
                <Field label="Profession" error={errors.profession}>
                  <Input
                    value={profile.profession}
                    onChange={(e) => setProfileField("profession", e.target.value)}
                    placeholder="Product designer"
                  />
                </Field>
                <Field label="Email" hint={user.emailVerified ? "Verified" : "Not verified yet"}>
                  <Input value={user.email} readOnly disabled />
                </Field>
                <Field label="Phone" error={errors.phone} hint="Optional — no SMS verification is used">
                  <Input
                    value={profile.phone}
                    onChange={(e) => setProfileField("phone", e.target.value)}
                    placeholder="+1 555 0100"
                  />
                </Field>
                <Field label="Country" hint="ISO country code, e.g. KE, US, DE" error={errors.country}>
                  <Input
                    value={profile.country}
                    onChange={(e) => setProfileField("country", e.target.value.toUpperCase().slice(0, 2))}
                    placeholder="KE"
                  />
                </Field>
                <Field label="Timezone" error={errors.timezone}>
                  <Input
                    value={profile.timezone}
                    onChange={(e) => setProfileField("timezone", e.target.value)}
                    placeholder="UTC"
                  />
                </Field>
                <div className="rounded-[6px] border border-border bg-muted/30 p-3 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="max-w-[420px]">
                      <p className="text-[12px] font-medium">Map region (optional)</p>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Use your device location once to set country, time zone and your region on the member map.
                        Only regional aggregates are shown — never an exact pin for other members.
                      </p>
                      {locationFix && (
                        <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                          {[locationFix.city, locationFix.region].filter(Boolean).join(", ") || "Position captured"}
                          {locationFix.accuracy ? ` · ±${Math.round(locationFix.accuracy)} m` : ""} — save to apply
                        </p>
                      )}
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={useDeviceLocation} loading={locating}>
                      {!locating && <LocateFixed />} Use my current location
                    </Button>
                  </div>
                </div>
                <Field label="Website" error={errors.website}>
                  <Input
                    value={profile.website}
                    onChange={(e) => setProfileField("website", e.target.value)}
                    placeholder="https://"
                  />
                </Field>
                <Field label="Profile visibility" hint={VISIBILITY_COPY[profile.profileVisibility]}>
                  <Select
                    value={profile.profileVisibility}
                    onValueChange={(value) => setProfileField("profileVisibility", value as ProfileVisibility)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="public">Public</SelectItem>
                      <SelectItem value="members">Members only</SelectItem>
                      <SelectItem value="private">Private</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Skills" className="sm:col-span-2">
                  <ChipEditor
                    values={profile.skills}
                    onChange={(skills) => setProfileField("skills", skills)}
                    placeholder="Add a skill and press Enter"
                  />
                </Field>
                <Field label="Experience" className="sm:col-span-2" error={errors.experience}>
                  <Textarea
                    value={profile.experience}
                    onChange={(e) => setProfileField("experience", e.target.value)}
                    placeholder="Roles, companies, and highlights"
                  />
                </Field>
                <Field label="Bio" className="sm:col-span-2" error={errors.bio}>
                  <Textarea
                    value={profile.bio}
                    onChange={(e) => setProfileField("bio", e.target.value)}
                    placeholder="A short introduction for your portfolio"
                  />
                </Field>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Links</CardTitle>
                <CardDescription>Optional social profiles shown on your public portfolio.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-3">
                <Field label="LinkedIn" error={errors["socials.linkedin"]}>
                  <Input value={profile.linkedin} onChange={(e) => setProfileField("linkedin", e.target.value)} />
                </Field>
                <Field label="GitHub" error={errors["socials.github"]}>
                  <Input value={profile.github} onChange={(e) => setProfileField("github", e.target.value)} />
                </Field>
                <Field label="X / Twitter" error={errors["socials.x"]}>
                  <Input value={profile.x} onChange={(e) => setProfileField("x", e.target.value)} />
                </Field>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Profile photo</CardTitle>
                <CardDescription>Upload a photo — it is cropped and resized to 256px in your browser.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-3">
                  <UserAvatar name={profile.name || user.email} src={profile.avatarUrl || null} size={56} />
                  <div className="min-w-0 text-[12px] text-muted-foreground">
                    <p className="truncate font-medium text-foreground">{profile.name || "Your name"}</p>
                    <p className="truncate">{user.email}</p>
                  </div>
                  <div className="ml-auto flex items-center gap-1.5">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (file) void uploadAvatar(file);
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => avatarInputRef.current?.click()}
                      loading={avatarBusy}
                    >
                      Upload photo
                    </Button>
                    {profile.avatarUrl && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void removeAvatar()}
                        disabled={avatarBusy}
                        aria-label="Remove profile photo"
                      >
                        <Trash2 className="size-3.5 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
                <Field label="Or use an image URL" error={errors.avatarUrl}>
                  <Input
                    value={profile.avatarUrl.startsWith("/api/profile/avatar/") ? "" : profile.avatarUrl}
                    onChange={(e) => setProfileField("avatarUrl", e.target.value)}
                    placeholder={profile.avatarUrl.startsWith("/api/profile/avatar/") ? "Uploaded photo in use" : "https://"}
                  />
                </Field>
                <Button type="submit" disabled={busy === "profile"} className="w-full">
                  {busy === "profile" ? "Saving…" : "Save profile"}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Verification</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Email</span>
                  {user.emailVerified ? (
                    <Badge variant="success" className="gap-1">
                      <BadgeCheck className="size-3" /> Verified
                    </Badge>
                  ) : (
                    <Button size="sm" variant="outline" onClick={resendVerification} disabled={busy === "verify"}>
                      {busy === "verify" ? "Sending…" : "Resend email"}
                    </Button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Phone</span>
                  <span className="text-[12px] text-muted-foreground">
                    {profile.phone.trim() ? "Optional profile field" : "Not added"}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </form>
      </TabsContent>

      <TabsContent value="appearance">
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <Card>
            <CardHeader>
              <CardTitle>Theme</CardTitle>
              <CardDescription>Applies to this account everywhere you sign in.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-3 gap-2">
                {THEME_MODES.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      setPrefs((p) => ({ ...p, theme: mode.id }));
                      theme.setMode(mode.id);
                    }}
                    className={cn(
                      "flex h-16 flex-col items-center justify-center gap-1 rounded-[4px] border text-[11px] font-medium transition-colors",
                      prefs.theme === mode.id
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border bg-card text-muted-foreground hover:border-primary/40"
                    )}
                  >
                    <MonitorSmartphone className="size-4" />
                    {mode.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <Label>Accent color</Label>
                <div className="grid grid-cols-10 gap-1.5">
                  {ACCENT_PRESETS.map((accent) => (
                    <button
                      key={accent.id}
                      type="button"
                      title={accent.name}
                      aria-label={accent.name}
                      aria-pressed={prefs.accent === accent.id}
                      onClick={() => {
                        setPrefs((p) => ({ ...p, accent: accent.id }));
                        theme.setAccent(accent.id);
                      }}
                      className={cn(
                        "aspect-square rounded-[4px] border-2 transition-transform hover:scale-105",
                        prefs.accent === accent.id ? "border-foreground" : "border-transparent"
                      )}
                      style={{ backgroundColor: accent.hex }}
                    />
                  ))}
                </div>
                <p className="text-[12px] text-muted-foreground">
                  20 accents, including the official PaceUp blue from the logo.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Density" hint="Compact tightens list rows and cards.">
                  <Select
                    value={prefs.density}
                    onValueChange={(value) => setPrefs((p) => ({ ...p, density: value as UserPreferences["density"] }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="comfortable">Comfortable</SelectItem>
                      <SelectItem value="compact">Compact</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label={`Font scale — ${prefs.fontScale}%`}>
                  <input
                    type="range"
                    min={85}
                    max={115}
                    step={5}
                    value={prefs.fontScale}
                    onChange={(e) => setPrefs((p) => ({ ...p, fontScale: Number(e.target.value) }))}
                    className="h-9 w-full accent-[hsl(var(--primary))]"
                  />
                </Field>
              </div>

              <div className="flex items-center justify-between rounded-[4px] border border-border px-3 py-2.5">
                <div>
                  <p className="text-[13px] font-medium">Reduce motion</p>
                  <p className="text-[12px] text-muted-foreground">Minimize animations and transitions.</p>
                </div>
                <Switch
                  checked={prefs.reducedMotion}
                  onCheckedChange={(checked) => setPrefs((p) => ({ ...p, reducedMotion: checked }))}
                  aria-label="Reduce motion"
                />
              </div>

              <div className="flex justify-end">
                <Button onClick={saveAppearance} disabled={busy === "appearance"}>
                  {busy === "appearance" ? "Saving…" : "Save appearance"}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Product tour</CardTitle>
              <CardDescription>Role-guided walkthrough of projects, tasks, and approvals.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-[13px] text-muted-foreground">
              <p>Reset the tour to see the guided checklist in your console again.</p>
              <Button variant="outline" onClick={replayTour} disabled={busy === "tour"} className="w-full">
                {busy === "tour" ? "Resetting…" : "Replay product tour"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </TabsContent>

      <TabsContent value="security">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Change password</CardTitle>
              <CardDescription>Changing your password signs out all other sessions.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={savePassword} className="space-y-4">
                <Field label="Current password" error={errors.current}>
                  <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
                </Field>
                <Field label="New password" error={errors.password} hint="At least 10 characters">
                  <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
                </Field>
                <Field label="Confirm new password" error={errors.confirm}>
                  <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
                </Field>
                <Button type="submit" disabled={busy === "password"}>
                  {busy === "password" ? "Updating…" : "Update password"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>5-digit app passcode</CardTitle>
              <CardDescription>
                {user.passcodeSet
                  ? "Required before the clock screen whenever the app reloads. Enter your current passcode to replace it."
                  : "Optionally add a 5-digit passcode. It is asked for before the clock screen whenever the app reloads."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={savePasscode} className="space-y-4">
                {user.passcodeSet && (
                  <Field label="Current passcode" error={errors.current}>
                    <OtpInput
                      length={5}
                      value={currentPasscode}
                      onChange={setCurrentPasscode}
                      disabled={busy === "passcode"}
                      label="Current passcode"
                    />
                  </Field>
                )}
                <Field label={user.passcodeSet ? "New passcode" : "Passcode"} error={errors.passcode}>
                  <OtpInput
                    length={5}
                    value={newPasscode}
                    onChange={setNewPasscode}
                    disabled={busy === "passcode"}
                    label="New passcode"
                  />
                </Field>
                <Field label="Confirm passcode" error={errors.confirm}>
                  <OtpInput
                    length={5}
                    value={confirmPasscode}
                    onChange={setConfirmPasscode}
                    disabled={busy === "passcode"}
                    label="Confirm passcode"
                  />
                </Field>

                <div className="rounded-lg border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                      What it protects
                    </p>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setPasscodeScopes(PASSCODE_SCOPE_OPTIONS.map((option) => option.value))}
                      >
                        Select all
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setPasscodeScopes([])}>
                        Unselect all
                      </Button>
                    </div>
                  </div>
                  <div className="mt-2 space-y-1">
                    {PASSCODE_SCOPE_OPTIONS.map((option) => {
                      const checked = passcodeScopes.includes(option.value);
                      return (
                        <label
                          key={option.value}
                          className="flex cursor-pointer items-start gap-2.5 rounded-md px-1.5 py-1.5 hover:bg-muted/60"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePasscodeScope(option.value)}
                            className="mt-0.5 size-4 shrink-0 accent-[hsl(var(--primary))]"
                          />
                          <span className="min-w-0">
                            <span className="block text-[13px] font-medium">{option.label}</span>
                            <span className="block text-[11px] leading-4 text-muted-foreground">{option.hint}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {passcodeScopes.length === 0 && (
                    <p className="mt-2 text-[11px] text-destructive">Select at least one feature to protect.</p>
                  )}
                  {user.passcodeSet && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="mt-2"
                      onClick={() => void savePasscodeScopes()}
                      disabled={busy === "scopes" || passcodeScopes.length === 0}
                    >
                      {busy === "scopes" ? "Saving…" : "Save protection"}
                    </Button>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={
                    busy === "passcode" ||
                    passcodeScopes.length === 0 ||
                    newPasscode.length !== 5 ||
                    confirmPasscode.length !== 5 ||
                    (user.passcodeSet && currentPasscode.length !== 5)
                  }
                >
                  {busy === "passcode" ? "Saving…" : user.passcodeSet ? "Change passcode" : "Set passcode"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sessions</CardTitle>
              <CardDescription>Revoke every other device signed in to this account.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-[13px]">
              <div className="flex items-center justify-between rounded-[4px] border border-border px-3 py-2.5">
                <div>
                  <p className="font-medium">Last sign-in</p>
                  <p className="text-muted-foreground">{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : "Not recorded"}</p>
                </div>
                <Badge variant="info">This device</Badge>
              </div>
              <Button variant="outline" onClick={() => setRevokeOpen(true)}>
                Sign out other sessions
              </Button>
            </CardContent>
          </Card>
        </div>
      </TabsContent>

      <TabsContent value="offline">
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <Card>
            <CardHeader>
              <CardTitle>Offline access</CardTitle>
              <CardDescription>
                Download the pages you use so they open without a connection. Task status changes, checklists and
                comments made offline are queued on this device and upload when you reconnect.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-[4px] border border-border px-3 py-2.5">
                <div>
                  <p className="text-[13px] font-medium">Connection</p>
                  <p className="text-[12px] text-muted-foreground">
                    {online ? "Online — the cloud is reachable." : "Offline — working from this device only."}
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em]",
                    online
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  )}
                >
                  {online ? "Online" : "Offline"}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void syncOffline()} disabled={busy !== null || !online}>
                  <Download />
                  {busy === "offline-sync" ? "Downloading…" : "Sync from cloud"}
                </Button>
                <Button variant="outline" onClick={() => void clearOffline()} disabled={busy !== null}>
                  {busy === "offline-clear" ? "Clearing…" : "Clear downloaded pages"}
                </Button>
              </div>
              <p className="text-[11px] leading-4 text-muted-foreground">
                {lastDownloadAt
                  ? `Last download ${timeAgo(new Date(lastDownloadAt).toISOString())}.`
                  : "No pages downloaded yet."}{" "}
                Downloads are stored unencrypted for this device profile. Clear them on shared devices.
              </p>

              <div className="flex items-center justify-between rounded-[4px] border border-border px-3 py-2.5">
                <div>
                  <p className="text-[13px] font-medium">Auto-download</p>
                  <p className="text-[12px] text-muted-foreground">
                    Refresh the offline copy about every 12 hours while online.
                  </p>
                </div>
                <Switch
                  checked={offlineSettings.autoDownload}
                  onCheckedChange={(checked) => updateOfflineSetting("autoDownload", checked)}
                  aria-label="Auto-download pages"
                />
              </div>

              <div className="flex items-center justify-between rounded-[4px] border border-border px-3 py-2.5">
                <div>
                  <p className="text-[13px] font-medium">Auto-upload changes</p>
                  <p className="text-[12px] text-muted-foreground">
                    Send queued task changes as soon as the connection returns.
                  </p>
                </div>
                <Switch
                  checked={offlineSettings.autoUpload}
                  onCheckedChange={(checked) => updateOfflineSetting("autoUpload", checked)}
                  aria-label="Auto-upload changes"
                />
              </div>

              <div className="rounded-[4px] border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-medium">Queued changes</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void uploadNow()}
                    disabled={busy !== null || pendingCount === 0 || !online}
                  >
                    {busy === "offline-upload" ? "Uploading…" : "Upload now"}
                  </Button>
                </div>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  {pendingCount
                    ? `${pendingCount} change${pendingCount === 1 ? "" : "s"} saved on this device.`
                    : "Nothing waiting to upload."}
                </p>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-[14px]">Available offline</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-[12px] text-muted-foreground">
                <p>· Pages you opened or downloaded, including projects and task lists.</p>
                <p>· Moving task statuses, ticking checklists and writing task comments (queued).</p>
                <p>· The boot clock, appearance settings and your passcode gate.</p>
                <p>· Reading notifications, plans and project details already on this device.</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-[14px]">Needs a connection</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-[12px] text-muted-foreground">
                <p>· Signing in, registering, verification and password reset.</p>
                <p>· Payments, plan changes, refunds and billing actions.</p>
                <p>· Live chat, presence, real-time collaboration and new messages.</p>
                <p>· File uploads and downloads, AI replies, invitations and admin screens.</p>
                <p>· Pages that were never opened or downloaded, and anything changed on another device.</p>
              </CardContent>
            </Card>
            <Card className="border-destructive/30">
              <CardHeader>
                <CardTitle className="text-[14px]">Clear this device</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-[12px] text-muted-foreground">
                <p>
                  Removes offline pages, queued changes, and appearance or sidebar preferences stored in this browser.
                  Your account, projects and server data are not touched.
                </p>
                <Button variant="outline" onClick={() => setWipeOpen(true)}>
                  <Trash2 /> Clear local data
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </TabsContent>

      <TabsContent value="account">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Export your data</CardTitle>
              <CardDescription>
                Download a JSON archive of your profile, projects, tasks, messages, notifications, and billing records.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button variant="outline" asChild>
                <a href="/api/account/export" download>
                  <Download /> Download my data
                </a>
              </Button>
              <p className="text-[12px] text-muted-foreground">Exports are rate limited to 3 per hour and logged in the audit trail.</p>
            </CardContent>
          </Card>

          <Card className="border-destructive/40">
            <CardHeader>
              <CardTitle className="text-destructive">Delete account</CardTitle>
              <CardDescription>
                Your profile is anonymized, sessions revoked, shares disabled, and subscriptions canceled. Approved work
                history stays attributed to &quot;Deleted member&quot; to preserve project records.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
                <Trash2 /> Delete my account
              </Button>
            </CardContent>
          </Card>
        </div>
      </TabsContent>

      <Dialog open={wipeOpen} onOpenChange={setWipeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear this device&apos;s local data?</DialogTitle>
            <DialogDescription>
              Offline pages, queued changes and browser preferences for this app will be removed, then the page
              reloads. Your account and all server data stay intact.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWipeOpen(false)} disabled={busy === "wipe"}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={wipeDeviceData} loading={busy === "wipe"}>
              Clear local data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={revokeOpen} onOpenChange={setRevokeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sign out other sessions?</DialogTitle>
            <DialogDescription>Every device except this one will need to sign in again.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevokeOpen(false)}>
              Cancel
            </Button>
            <Button onClick={revokeSessions} disabled={busy === "revoke"}>
              {busy === "revoke" ? "Revoking…" : "Sign out others"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account</DialogTitle>
            <DialogDescription>This cannot be undone. Type DELETE and confirm your password.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Alert variant="warning">Open payment attempts are canceled. Existing invoices remain for accounting.</Alert>
            <Field label="Password" hint="Leave blank if your account has no password (OAuth only).">
              <Input type="password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} />
            </Field>
            <Field label="Type DELETE to confirm">
              <Input value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} placeholder="DELETE" />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={deleteAccount} disabled={busy === "delete" || deleteConfirm !== "DELETE"}>
              {busy === "delete" ? "Deleting…" : "Delete account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Tabs>
  );
}
