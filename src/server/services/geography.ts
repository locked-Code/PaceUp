import { getStore } from "@/lib/db";
import { isTestAccount } from "@/lib/analytics-scope";
import { COUNTRY_CENTROIDS } from "@/lib/country-centroids";
import { continentFor, type Continent } from "@/lib/geo";
import type { GeographyContinent, GeographyCountry, GeographyRegion, GeographySummary } from "@/lib/geography";
import { PRESENCE_WINDOW_MS } from "@/lib/presence";
import type { OrganizationMember, User } from "@/lib/types";

/**
 * Country and region aggregates for the live world map. Countries come from
 * the code a member chose in settings/onboarding; regions come only from
 * members who explicitly shared a device fix. Region positions are averages —
 * no individual member, IP address or live GPS point is ever rendered.
 */
export type { GeographyContinent, GeographyCountry, GeographyRegion, GeographySummary };

const displayNames = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    return null;
  }
})();

function countryLabel(code: string): string {
  try {
    return displayNames?.of(code) ?? code;
  } catch {
    return code;
  }
}

function normalizeCountry(country: string | null | undefined): string | null {
  if (!country) return null;
  const code = country.trim().toUpperCase();
  return code.length === 2 && COUNTRY_CENTROIDS[code] ? code : null;
}

async function onlineUserIds(): Promise<Set<string>> {
  const cutoff = new Date(Date.now() - PRESENCE_WINDOW_MS).toISOString();
  const rows = await getStore()
    .collection<{ id: string; userId: string; lastSeenAt: string }>("presence")
    .find({ where: { lastSeenAt: { op: ">=", value: cutoff } }, limit: 2000 });
  return new Set(rows.map((row) => row.userId));
}

function summarize(users: User[], online: Set<string>): GeographySummary {
  const byCountry = new Map<string, { members: number; online: number }>();
  const byRegion = new Map<
    string,
    { country: string; region: string; members: number; online: number; latSum: number; lngSum: number }
  >();
  let locatedMembers = 0;
  let onlineMembers = 0;

  for (const user of users) {
    if (user.status === "deleted") continue;
    const code = normalizeCountry(user.country);
    if (!code) continue;
    const isOnline = online.has(user.id);
    const row = byCountry.get(code) ?? { members: 0, online: 0 };
    row.members += 1;
    if (isOnline) row.online += 1;
    byCountry.set(code, row);
    locatedMembers += 1;
    if (isOnline) onlineMembers += 1;

    const fix = user.location;
    if (
      fix &&
      Number.isFinite(fix.latitude) &&
      Number.isFinite(fix.longitude) &&
      Math.abs(fix.latitude) <= 90 &&
      Math.abs(fix.longitude) <= 180
    ) {
      const label = (fix.region ?? fix.city ?? "Unknown region").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80) || "Unknown region";
      const key = `${code}|${label.toLowerCase()}`;
      const entry = byRegion.get(key) ?? { country: code, region: label, members: 0, online: 0, latSum: 0, lngSum: 0 };
      entry.members += 1;
      if (isOnline) entry.online += 1;
      entry.latSum += fix.latitude;
      entry.lngSum += fix.longitude;
      byRegion.set(key, entry);
    }
  }

  const countries: GeographyCountry[] = Array.from(byCountry, ([code, row]) => {
    const [lat, lng] = COUNTRY_CENTROIDS[code];
    return {
      code,
      name: countryLabel(code),
      lat,
      lng,
      continent: continentFor(code),
      members: row.members,
      online: row.online,
    };
  }).sort((a, b) => b.members - a.members || b.online - a.online || a.name.localeCompare(b.name));

  const continentRows = new Map<Continent, { members: number; online: number }>();
  for (const row of countries) {
    const entry = continentRows.get(row.continent) ?? { members: 0, online: 0 };
    entry.members += row.members;
    entry.online += row.online;
    continentRows.set(row.continent, entry);
  }
  const continents: GeographyContinent[] = Array.from(continentRows, ([continent, row]) => ({
    continent,
    members: row.members,
    online: row.online,
  })).sort((a, b) => b.members - a.members);

  // Small clusters would otherwise reveal a single member's exact position
  // through the average; coarsen the anchor when fewer than three people.
  const regions: GeographyRegion[] = Array.from(byRegion.values())
    .map((row) => {
      const step = row.members >= 3 ? 0.01 : 0.1;
      return {
        country: row.country,
        region: row.region,
        lat: Math.round(row.latSum / row.members / step) * step,
        lng: Math.round(row.lngSum / row.members / step) * step,
        members: row.members,
        online: row.online,
      };
    })
    .sort((a, b) => b.members - a.members || a.region.localeCompare(b.region));

  return {
    countries,
    continents,
    regions,
    totalMembers: users.filter((user) => user.status !== "deleted").length,
    locatedMembers,
    onlineMembers,
    excludedTestAccounts: users.filter(isTestAccount).length,
  };
}

export async function getAdminGeography(): Promise<GeographySummary> {
  const users = await getStore().collection<User>("users").find({ limit: 5000 });
  const online = await onlineUserIds();
  const summary = summarize(users.filter((user) => !isTestAccount(user)), online);
  return { ...summary, excludedTestAccounts: users.filter(isTestAccount).length };
}

async function getOrgMembersGeography(orgId: string): Promise<GeographySummary> {
  const db = getStore();
  const [members, users, online] = await Promise.all([
    db.collection<OrganizationMember>("org_members").find({ where: { orgId } }),
    db.collection<User>("users").find({ limit: 5000 }),
    onlineUserIds(),
  ]);
  const activeIds = new Set(members.filter((member) => member.status === "active").map((member) => member.userId));
  const scoped = users.filter((user) => activeIds.has(user.id) && !isTestAccount(user));
  const summary = summarize(scoped, online);
  return {
    ...summary,
    excludedTestAccounts: users.filter((user) => activeIds.has(user.id) && isTestAccount(user)).length,
  };
}

export async function getOrganizationGeography(orgId: string): Promise<GeographySummary> {
  return getOrgMembersGeography(orgId);
}

export async function getInstitutionGeography(orgId: string): Promise<GeographySummary> {
  return getOrgMembersGeography(orgId);
}
