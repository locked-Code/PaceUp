import fs from "node:fs";

const [, , inputPath, outputPath] = process.argv;
if (!inputPath || !outputPath) {
  console.error("usage: node build-countries-geo.mjs <input.geojson> <output.geojson>");
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(inputPath, "utf8"));

const round = (value) => Math.round(value * 1000) / 1000;
const roundCoords = (coords) =>
  typeof coords[0] === "number" ? [round(coords[0]), round(coords[1])] : coords.map(roundCoords);

const features = raw.features
  .filter((feature) => feature.geometry)
  .map((feature) => ({
    type: "Feature",
    properties: {
      code: /^[A-Z]{2}$/.test(feature.properties.ISO_A2_EH ?? "") ? feature.properties.ISO_A2_EH : "",
      name: feature.properties.NAME_EN ?? feature.properties.NAME ?? "",
    },
    geometry: { ...feature.geometry, coordinates: roundCoords(feature.geometry.coordinates) },
  }));

const output = JSON.stringify({ type: "FeatureCollection", features });
fs.writeFileSync(outputPath, output);
console.log(`wrote ${features.length} features, ${(output.length / 1024).toFixed(0)} KB`);
