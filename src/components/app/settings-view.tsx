"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Download,
  KeyRound,
  MonitorSmartphone,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import type { ProfileVisibility, UserPreferences } from "@/lib/types";
import { ACCENT_PRESETS } from "@/lib/accents";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, Field } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/controls";
import { UserAvatar } from "@/components/ui/avatar";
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
  changePasswordAction,
  deleteAccountAction,
  resendVerificationAction,
  resetTutorialsAction,
  revokeAllSessionsAction,
  updateAppearanceAction,
  updateProfileAction,
} from "@/server/actions/auth";

export interface SettingsUser {
  name: string;
  email: string;
  emailVerified: boolean;
  phone: string | null;
  phoneVerified: boolean;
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
  const [busy, setBusy] = React.useState<string | null>(null);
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
  const [current, setCurrent] = React.useState("");
  const [next, setNext] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [revokeOpen, setRevokeOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deletePassword, setDeletePassword] = React.useState("");
  const [deleteConfirm, setDeleteConfirm] = React.useState("");

  function setProfileField<K extends keyof typeof profile>(key: K, value: (typeof profile)[K]) {
    setProfile((prev) => ({ ...prev, [key]: value }));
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
    if (result.data?.requiresPhoneVerification) {
      toast.info("Your phone number changed. Check the verification step to confirm it.", { duration: 6000 });
    }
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
    toast.success("Product tour reset — it will reappear on your dashboard.");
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
                <Field label="Phone" error={errors.phone} hint={user.phoneVerified ? "Verified" : "Not verified"}>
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
                <CardDescription>Paste a hosted image URL. Signed uploads live under Files & storage.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-3">
                  <UserAvatar name={profile.name || user.email} src={profile.avatarUrl || null} size={56} />
                  <div className="min-w-0 text-[12px] text-muted-foreground">
                    <p className="truncate font-medium text-foreground">{profile.name || "Your name"}</p>
                    <p className="truncate">{user.email}</p>
                  </div>
                </div>
                <Field label="Avatar URL" error={errors.avatarUrl}>
                  <Input
                    value={profile.avatarUrl}
                    onChange={(e) => setProfileField("avatarUrl", e.target.value)}
                    placeholder="https://"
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
                  {user.phoneVerified ? (
                    <Badge variant="success" className="gap-1">
                      <BadgeCheck className="size-3" /> Verified
                    </Badge>
                  ) : (
                    <Button size="sm" variant="outline" asChild>
                      <Link href="/verify-phone">Verify phone</Link>
                    </Button>
                  )}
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
                {(["light", "dark", "system"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, theme: mode }))}
                    className={cn(
                      "flex h-16 flex-col items-center justify-center gap-1 rounded-[4px] border text-[12px] font-medium capitalize transition-colors",
                      prefs.theme === mode
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border bg-card text-muted-foreground hover:border-primary/40"
                    )}
                  >
                    <MonitorSmartphone className="size-4" />
                    {mode}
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
                      onClick={() => setPrefs((p) => ({ ...p, accent: accent.id }))}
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
              <p>Reset the tour to see the guided checklist on your dashboard again.</p>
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
