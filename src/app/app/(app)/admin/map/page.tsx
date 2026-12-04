import type { Metadata } from "next";
import { Radio, Users } from "lucide-react";
import { requireAdminPage } from "@/server/admin-access";
import { getAdminGeography } from "@/server/services/geography";
import { loadMapMarkers } from "@/server/services/map-markers";
import { PageHeader, Stat } from "@/components/ui/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { WorldMap } from "@/components/app/world-map";

export const metadata: Metadata = { title: "World map" };

export default async function AdminMapPage() {
  const { user } = await requireAdminPage("map");
  const [geography, markers] = await Promise.all([getAdminGeography(), loadMapMarkers()]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Live world map"
        description="Where members are based. Countries come from the profile a member chose; region dots appear only for members who explicitly enabled location and are placed at the average of their positions — no individual member is pinpointed. Separately, anonymous delivery telemetry (city-level, IP-derived, kept 90 days) powers context for signed-in sessions."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Members"
          value={geography.totalMembers}
          hint={`${geography.locatedMembers} with a country set`}
          icon={<Users className="size-4" />}
        />
        <Stat
          label="Online now"
          value={geography.onlineMembers}
          hint="Active in the last 2 minutes"
          icon={<Radio className="size-4" />}
        />
        <Stat label="Countries" value={geography.countries.length} hint="Distinct countries represented" />
        <Stat
          label="Continents"
          value={geography.continents.length}
          hint={geography.excludedTestAccounts ? `${geography.excludedTestAccounts} test accounts hidden` : "All real accounts counted"}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Member geography</CardTitle>
          <CardDescription>
            The map refreshes every minute. Presence comes from the in-app heartbeat, so someone “online” has an open
            PaceUp session right now.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <WorldMap
            summary={geography}
            markers={markers}
            height={440}
            selfCountry={user.country}
            emptyHint="Members appear once they select a country in settings. Region dots require members to enable location; positions are averages, not individual device points."
          />
        </CardContent>
      </Card>
    </div>
  );
}
