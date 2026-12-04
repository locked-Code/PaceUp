import fs from "node:fs";

// Source: US Census TIGER county boundaries via the plotly/datasets mirror (public domain).
const STATE_FIPS = {
  "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO", "09": "CT", "10": "DE",
  "11": "DC", "12": "FL", "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN", "19": "IA",
  "20": "KS", "21": "KY", "22": "LA", "23": "ME", "24": "MD", "25": "MA", "26": "MI", "27": "MN",
  "28": "MS", "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH", "34": "NJ", "35": "NM",
  "36": "NY", "37": "NC", "38": "ND", "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI",
  "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA",
  "54": "WV", "55": "WI", "56": "WY", "60": "AS", "66": "GU", "69": "MP", "72": "PR", "78": "VI",
};

const [, , inputPath, outputPath] = process.argv;
if (!inputPath || !outputPath) {
  console.error("usage: node build-us-counties.mjs <input.geojson> <output.geojson>");
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(inputPath, "utf8"));

const round = (value) => Math.round(value * 10000) / 10000;
const roundCoords = (coords) =>
  typeof coords[0] === "number" ? [round(coords[0]), round(coords[1])] : coords.map(roundCoords);

const features = raw.features
  .filter((feature) => feature.geometry)
  .map((feature) => {
    const state = String(feature.properties.STATE ?? "");
    return {
      type: "Feature",
      properties: {
        fips: state + String(feature.properties.COUNTY ?? ""),
        name: feature.properties.NAME ?? "",
        state: STATE_FIPS[state] ?? "",
      },
      geometry: { ...feature.geometry, coordinates: roundCoords(feature.geometry.coordinates) },
    };
  });

const output = JSON.stringify({ type: "FeatureCollection", features });
fs.writeFileSync(outputPath, output);
console.log(`wrote ${features.length} counties, ${(output.length / 1024 / 1024).toFixed(2)} MB`);
