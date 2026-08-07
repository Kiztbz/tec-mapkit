/**
 * Generate the bundled districts and businesses — `src/campus/districts.js`
 * and `src/campus/businesses.js`.
 *
 * Unlike the basemap (gen-basemap.mjs, derived from an OSM extract), this
 * data has no upstream source to extract from — it's curated by hand, via
 * packages/admin, which reads and writes the two files this script consumes:
 *
 *   data/districts.json    GeoJSON FeatureCollection of named zone polygons
 *   data/businesses.json   array of Marker-shaped business listings
 *
 * The admin app writes those files straight to disk as you edit (see its
 * README) — nothing here talks to it directly. This script is the separate,
 * explicit step that turns edited source data into the bundle the library
 * actually ships, same as gen-basemap.mjs. Run it after an editing session,
 * review the diff, commit both the data/ change and the regenerated bundle.
 *
 *   node scripts/gen-overlays.mjs
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const districtsPath = resolve(root, 'data/districts.json');
const businessesPath = resolve(root, 'data/businesses.json');

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
/** Decimal places kept for hand-placed business coordinates — ~11 cm, far
 *  finer than a click on a map needs, but tidies up floating-point noise. */
const PRECISION = 6;
const round = (n) => Number(n.toFixed(PRECISION));

function readJson(path, label) {
  return readFile(path, 'utf8')
    .then(JSON.parse)
    .catch((cause) => {
      throw new Error(`Couldn't read ${label} at ${path}: ${cause.message}`);
    });
}

const districts = await readJson(districtsPath, 'districts');
const businesses = await readJson(businessesPath, 'businesses');

/* Fail loudly on malformed data rather than baking a broken map — this is
 * the one validation pass between hand-editing JSON (or a UI bug in the
 * admin app) and what every install of the package renders. */
const errors = [];

if (districts?.type !== 'FeatureCollection' || !Array.isArray(districts.features)) {
  errors.push('data/districts.json must be a GeoJSON FeatureCollection.');
} else {
  districts.features.forEach((f, i) => {
    const p = f.properties ?? {};
    if (!p.id) errors.push(`district[${i}]: missing "id"`);
    if (!p.name) errors.push(`district[${i}] (${p.id ?? i}): missing "name"`);
    if (!HEX_COLOR.test(p.color ?? '')) errors.push(`district[${i}] (${p.id ?? i}): "color" must be a #rrggbb hex string`);
    if (!HEX_COLOR.test(p.accent ?? '')) errors.push(`district[${i}] (${p.id ?? i}): "accent" must be a #rrggbb hex string`);
    if (!['Polygon', 'MultiPolygon'].includes(f.geometry?.type)) {
      errors.push(`district[${i}] (${p.id ?? i}): geometry must be a Polygon or MultiPolygon`);
    }
  });
}

if (!Array.isArray(businesses)) {
  errors.push('data/businesses.json must be an array.');
} else {
  businesses.forEach((b, i) => {
    if (!b.id) errors.push(`business[${i}]: missing "id"`);
    if (!b.name) errors.push(`business[${i}] (${b.id ?? i}): missing "name"`);
    if (!Number.isFinite(b.lng) || !Number.isFinite(b.lat)) {
      errors.push(`business[${i}] (${b.id ?? i}): "lng"/"lat" must be finite numbers`);
    }
  });
}

if (errors.length) {
  console.error(`${errors.length} problem(s) in data/*.json:\n` + errors.map(e => `  - ${e}`).join('\n'));
  process.exit(1);
}

const roundedBusinesses = businesses.map(b => ({ ...b, lng: round(b.lng), lat: round(b.lat) }));

const districtsOut = `/**
 * GENERATED FILE — do not edit. Run \`node scripts/gen-overlays.mjs\` instead.
 * Source of truth: data/districts.json — edit there, or via packages/admin.
 */
export const CAMPUS_DISTRICTS = ${JSON.stringify(districts, null, 2)};
`;

const businessesOut = `/**
 * GENERATED FILE — do not edit. Run \`node scripts/gen-overlays.mjs\` instead.
 * Source of truth: data/businesses.json — edit there, or via packages/admin.
 *
 * Marker-shaped (id/name/lng/lat/category, plus free-form extras like
 * address/phone/website/rating) — ready to pass straight to \`markers\` /
 * \`setMarkers()\`, same as any caller-supplied marker list.
 */
export const CAMPUS_BUSINESSES = ${JSON.stringify(roundedBusinesses, null, 2)};
`;

await mkdir(resolve(root, 'src/campus'), { recursive: true });
await writeFile(resolve(root, 'src/campus/districts.js'), districtsOut);
await writeFile(resolve(root, 'src/campus/businesses.js'), businessesOut);

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(`campus districts: ${districts.features.length} zones, ${kb(districtsOut.length)}`);
console.log(`campus businesses: ${businesses.length} listings, ${kb(businessesOut.length)}`);
