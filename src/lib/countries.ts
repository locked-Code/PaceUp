const CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ " +
  "CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR " +
  "GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP " +
  "KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU " +
  "MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB " +
  "SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY " +
  "UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW";

export const COUNTRY_CODES = CODES.split(" ");

const CONTINENT_GROUPS: Record<string, string> = {
  Africa:
    "AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW",
  Europe:
    "AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA",
  Asia:
    "AE AF AM AZ BD BH BN BT CN GE HK ID IL IN IO IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE",
  "North America":
    "AG AI AW BB BL BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MF MQ MS MX NI PA PM PR SV SX TC TT US VC VG VI",
  "South America": "AR BO BR CL CO EC FK GF GY PE PY SR UY VE",
  Oceania: "AS AU CC CK CX FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV UM VU WF WS",
  Antarctica: "AQ BV GS HM TF",
};

const continentByCode = new Map<string, string>();
for (const [continent, codes] of Object.entries(CONTINENT_GROUPS)) {
  for (const code of codes.split(" ")) continentByCode.set(code, continent);
}

let displayNames: Intl.DisplayNames | null = null;

export function countryName(code: string | null | undefined): string {
  if (!code) return "Unknown";
  try {
    displayNames ??= new Intl.DisplayNames(["en"], { type: "region" });
    return displayNames.of(code.toUpperCase()) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

export function continentOf(code: string | null | undefined): string {
  if (!code) return "Unknown";
  return continentByCode.get(code.toUpperCase()) ?? "Other";
}

/** Approximate country centroids used for aggregated admin map markers. */
export const COUNTRY_CENTROIDS: Record<string, [number, number]> = {
  AO: [-11.2, 17.8], AR: [-34.6, -58.4], AT: [47.5, 14.5], AU: [-25.3, 133.8], AZ: [40.1, 47.6],
  BD: [23.7, 90.4], BE: [50.5, 4.5], BF: [12.4, -1.6], BG: [42.7, 25.5], BH: [26.1, 50.6],
  BJ: [9.3, 2.3], BO: [-16.3, -63.6], BR: [-14.2, -51.9], BW: [-22.3, 24.7], BY: [53.7, 27.9],
  CA: [56.1, -106.3], CD: [-4.0, 21.8], CF: [6.6, 20.9], CG: [-0.2, 15.8], CH: [46.8, 8.2],
  CI: [7.5, -5.5], CL: [-35.7, -71.5], CM: [7.4, 12.4], CN: [35.9, 104.2], CO: [4.6, -74.3],
  CR: [9.7, -83.8], CU: [21.5, -77.8], CV: [16.0, -24.0], CZ: [49.8, 15.5], DE: [51.2, 10.5],
  DK: [56.3, 9.5], DO: [18.7, -70.2], DZ: [28.0, 1.7], EC: [-1.8, -78.2], EE: [58.6, 25.0],
  EG: [26.8, 30.8], ER: [15.2, 39.8], ES: [40.5, -3.7], ET: [9.1, 40.5], FI: [61.9, 25.7],
  FR: [46.2, 2.2], GA: [-0.8, 11.6], GB: [55.4, -3.4], GH: [7.9, -1.0], GM: [13.4, -15.3],
  GN: [9.9, -9.7], GQ: [1.7, 10.3], GR: [39.1, 21.8], GT: [15.8, -90.2], GW: [11.8, -15.2],
  HN: [15.2, -86.2], HR: [45.1, 15.2], HT: [18.9, -72.3], HU: [47.2, 19.5], ID: [-0.8, 113.9],
  IE: [53.4, -8.2], IL: [31.0, 34.9], IN: [20.6, 79.0], IQ: [33.2, 43.7], IR: [32.4, 53.7],
  IS: [65.0, -18.6], IT: [41.9, 12.6], JM: [18.1, -77.3], JO: [30.6, 36.2], JP: [36.2, 138.3],
  KE: [-0.0, 37.9], KH: [12.6, 105.0], KG: [41.2, 74.8], KR: [35.9, 127.8], KW: [29.3, 47.5],
  KZ: [48.0, 66.9], LA: [19.9, 102.5], LB: [33.9, 35.9], LK: [7.9, 80.8], LR: [6.4, -9.4],
  LS: [-29.6, 28.2], LT: [55.2, 23.9], LU: [49.8, 6.1], LV: [56.9, 24.6], LY: [26.3, 17.2],
  MA: [31.8, -7.1], MD: [47.4, 28.4], ME: [42.7, 19.4], MG: [-18.8, 46.9], MK: [41.6, 21.7],
  ML: [17.6, -4.0], MM: [21.9, 95.96], MN: [46.9, 103.8], MR: [21.0, -10.9], MT: [35.9, 14.4],
  MU: [-20.3, 57.6], MW: [-13.3, 34.3], MX: [23.6, -102.6], MY: [4.2, 101.98], MZ: [-18.7, 35.5],
  NA: [-22.96, 18.5], NE: [17.6, 8.1], NG: [9.1, 8.7], NI: [12.9, -85.2], NL: [52.1, 5.3],
  NO: [60.5, 8.5], NP: [28.4, 84.1], NZ: [-40.9, 174.9], OM: [21.5, 55.9], PA: [8.5, -80.8],
  PE: [-9.2, -75.0], PG: [-6.3, 143.9], PH: [12.9, 121.8], PK: [30.4, 69.3], PL: [51.9, 19.1],
  PT: [39.4, -8.2], PY: [-23.4, -58.4], QA: [25.4, 51.2], RO: [45.9, 24.97], RS: [44.0, 21.0],
  RU: [61.5, 60.0], RW: [-1.9, 29.9], SA: [23.9, 45.1], SD: [12.9, 30.2], SE: [60.1, 18.6],
  SG: [1.35, 103.8], SI: [46.2, 15.0], SK: [48.7, 19.7], SL: [8.5, -11.8], SN: [14.5, -14.5],
  SO: [5.2, 46.2], SR: [4.0, -56.0], SS: [6.9, 31.3], SV: [13.8, -88.9], SY: [34.8, 39.0],
  SZ: [-26.5, 31.5], TD: [15.5, 18.7], TG: [8.6, 0.8], TH: [15.9, 100.99], TJ: [38.9, 71.3],
  TL: [-8.9, 125.7], TM: [38.97, 59.6], TN: [33.9, 9.5], TR: [39.0, 35.2], TT: [10.7, -61.2],
  TW: [23.7, 121.0], TZ: [-6.4, 34.9], UA: [48.4, 31.2], UG: [1.4, 32.3], US: [39.8, -98.6],
  UY: [-32.5, -55.8], UZ: [41.4, 64.6], VE: [6.4, -66.6], VN: [14.1, 108.3], YE: [15.6, 48.5],
  ZA: [-30.6, 22.9], ZM: [-13.1, 27.8], ZW: [-19.0, 29.2],
};
