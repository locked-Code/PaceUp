export type Continent =
  | "Africa"
  | "Europe"
  | "Asia"
  | "North America"
  | "South America"
  | "Oceania"
  | "Antarctica"
  | "Unknown";

const GROUPS: Record<Exclude<Continent, "Unknown">, string> = {
  Africa:
    "DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW",
  Europe:
    "AL AD AT BY BE BA BG HR CY CZ DK EE FI FR DE GR HU IS IE IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA",
  Asia:
    "AF AM AZ BH BD BT BN KH CN GE HK IN ID IR IQ IL JP JO KZ KW KG LA LB MO MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TM AE UZ VN YE",
  "North America": "AG BS BB BZ CA CR CU DM DO SV GD GT HT HN JM MX NI PA KN LC VC TT US PR",
  "South America": "AR BO BR CL CO EC GY PY PE SR UY VE",
  Oceania: "AU FJ KI MH FM NR NZ PW PG WS SB TO TV VU",
  Antarctica: "AQ",
};

const CODE_TO_CONTINENT = new Map<string, Continent>();
for (const [continent, codes] of Object.entries(GROUPS) as [Continent, string][]) {
  for (const code of codes.split(" ")) CODE_TO_CONTINENT.set(code, continent);
}

export const CONTINENTS: Continent[] = [
  "Africa",
  "Europe",
  "Asia",
  "North America",
  "South America",
  "Oceania",
  "Antarctica",
];

export function continentFor(countryCode: string | null | undefined): Continent {
  if (!countryCode) return "Unknown";
  return CODE_TO_CONTINENT.get(countryCode.trim().toUpperCase()) ?? "Unknown";
}
