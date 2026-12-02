import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/empty-state";
import { SettingsView } from "@/components/app/settings-view";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Manage your profile, appearance, security, and account data. Changes are validated on the server and recorded in the audit trail where relevant."
      />
      <SettingsView
        user={{
          name: user.name,
          email: user.email,
          emailVerified: user.emailVerified,
          phone: user.phone ?? null,
          phoneVerified: user.phoneVerified,
          passcodeSet: Boolean(user.passcodeHash),
          passcodeScopes: user.passcodeScopes?.length ? user.passcodeScopes : ["app"],
          country: user.country ?? null,
          timezone: user.timezone,
          profession: user.profession ?? null,
          skills: user.skills ?? [],
          experience: user.experience ?? null,
          bio: user.bio ?? null,
          website: user.website ?? null,
          avatarUrl: user.avatarUrl ?? null,
          socials: user.socials ?? {},
          profileVisibility: user.profileVisibility,
          prefs: user.prefs,
          lastLoginAt: user.lastLoginAt ?? null,
        }}
      />
    </div>
  );
}
