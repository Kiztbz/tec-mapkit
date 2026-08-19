/**
 * Generate the bundled overlays — `src/campus/{districts,businesses,trails,quests}.js`.
 *
 * Unlike the basemap (gen-basemap.mjs, derived from an OSM extract), this
 * data has no upstream source to extract from — it's curated by hand, via
 * packages/admin, which reads and writes the files this script consumes:
 *
 *   data/districts.json    GeoJSON FeatureCollection of named zone polygons
 *   data/businesses.json   array of Marker-shaped business listings
 *   data/trails.json       array of trek routes (a name, a difficulty, a line)
 *   data/quests.json       array of geofenced side-quests (a point and a radius)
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

import { pathLength } from '../src/geo.js';
import { CAMPUS_BOUNDS } from '../src/campus/basemap.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const districtsPath = resolve(root, 'data/districts.json');
const businessesPath = resolve(root, 'data/businesses.json');
const trailsPath = resolve(root, 'data/trails.json');
const questsPath = resolve(root, 'data/quests.json');

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const DIFFICULTIES = ['easy', 'moderate', 'hard'];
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
// Trails and quests arrived later than districts/businesses, so a data
// directory predating them is a normal state rather than an error.
const trails = await readJson(trailsPath, 'trails').catch(() => []);
const quests = await readJson(questsPath, 'quests').catch(() => []);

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

if (!Array.isArray(trails)) {
  errors.push('data/trails.json must be an array.');
} else {
  trails.forEach((t, i) => {
    const at = `trail[${i}] (${t.id ?? i})`;
    if (!t.id) errors.push(`trail[${i}]: missing "id"`);
    if (!t.name) errors.push(`${at}: missing "name"`);
    if (!DIFFICULTIES.includes(t.difficulty)) {
      errors.push(`${at}: "difficulty" must be one of ${DIFFICULTIES.join(' / ')}`);
    }
    if (!HEX_COLOR.test(t.color ?? '')) errors.push(`${at}: "color" must be a #rrggbb hex string`);
    if (!Array.isArray(t.coordinates) || t.coordinates.length < 2) {
      errors.push(`${at}: "coordinates" must be a line of at least 2 points`);
    } else if (!t.coordinates.every(c => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]))) {
      errors.push(`${at}: every coordinate must be a finite [lng, lat] pair`);
    }
  });
}

if (!Array.isArray(quests)) {
  errors.push('data/quests.json must be an array.');
} else {
  quests.forEach((q, i) => {
    const at = `quest[${i}] (${q.id ?? i})`;
    if (!q.id) errors.push(`quest[${i}]: missing "id"`);
    if (!q.name) errors.push(`${at}: missing "name"`);
    if (!q.prompt) errors.push(`${at}: missing "prompt" — a quest with nothing to say does nothing`);
    if (!Number.isFinite(q.lng) || !Number.isFinite(q.lat)) {
      errors.push(`${at}: "lng"/"lat" must be finite numbers`);
    }
    /* The radius is the whole feature. Too small and GPS drift means it never
     * fires; too large and it fires from the next building over. Consumer GPS
     * is good to roughly 10-30 m in the open, so anything under 20 m is a
     * geofence that mostly doesn't work. */
    if (!Number.isFinite(q.radius) || q.radius < 20 || q.radius > 1000) {
      errors.push(`${at}: "radius" must be 20-1000 metres (GPS drift makes anything tighter unreliable)`);
    }
  });
}

/*
 * Everything authored here has to sit inside the area gen-basemap.mjs clipped
 * the geometry to — CAMPUS_VIEW.maxBounds is that same box, so the camera
 * physically cannot reach anything outside it. Without this check a listing
 * or quest placed beyond the edge validates cleanly, bakes into the bundle,
 * and is simply unreachable forever, with nothing anywhere saying why.
 */
const [[BW, BS], [BE, BN]] = CAMPUS_BOUNDS;
const outsideMap = (lng, lat) => lng < BW || lng > BE || lat < BS || lat > BN;
const boundsNote = `outside the mapped area (${BW}..${BE}, ${BS}..${BN}) — the camera cannot reach it`;

businesses.forEach((b, i) => {
  if (Number.isFinite(b.lng) && Number.isFinite(b.lat) && outsideMap(b.lng, b.lat)) {
    errors.push(`business[${i}] (${b.id ?? i}): ${boundsNote}`);
  }
});
quests.forEach((q, i) => {
  if (Number.isFinite(q.lng) && Number.isFinite(q.lat) && outsideMap(q.lng, q.lat)) {
    errors.push(`quest[${i}] (${q.id ?? i}): ${boundsNote}`);
  }
});
trails.forEach((t, i) => {
  const stray = (t.coordinates ?? []).filter(c => Array.isArray(c) && outsideMap(c[0], c[1]));
  if (stray.length) {
    errors.push(`trail[${i}] (${t.id ?? i}): ${stray.length} point(s) ${boundsNote}`);
  }
});
if (districts?.features) {
  districts.features.forEach((f, i) => {
    const rings = f.geometry?.type === 'Polygon' ? f.geometry.coordinates
      : f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates.flat() : [];
    if (rings.flat().some(c => Array.isArray(c) && outsideMap(c[0], c[1]))) {
      errors.push(`district[${i}] (${f.properties?.id ?? i}): has points ${boundsNote}`);
    }
  });
}

/*
 * Placeholder detection. Every one of these shipped to npm at least once:
 * a phone of "123456789" and a website of "bhook.food" typed while testing
 * the admin form, then baked into the bundle and published. Nothing about
 * either is malformed, so only a check that knows what placeholder data
 * *looks* like can stop it.
 */
const FAKE_PHONE = /^(?:\+?\d[\s-]?)?(?:0?123456789|1234567890|0{6,}|(\d)\1{5,})$/;
businesses.forEach((b, i) => {
  const at = `business[${i}] (${b.id ?? i})`;
  const phone = String(b.phone ?? '').replace(/[\s()-]/g, '');
  if (phone && FAKE_PHONE.test(phone)) {
    errors.push(`${at}: "phone" looks like placeholder data ("${b.phone}") — remove it or use the real number`);
  }
  if (b.website && !/^https?:\/\//i.test(b.website)) {
    errors.push(`${at}: "website" must be a full URL including https:// (got "${b.website}")`);
  }
});

const duplicateIds = (list, label) => {
  const seen = new Set();
  for (const item of list ?? []) {
    if (seen.has(item.id)) errors.push(`${label}: duplicate id "${item.id}"`);
    seen.add(item.id);
  }
};
duplicateIds(trails, 'trails');
duplicateIds(quests, 'quests');
duplicateIds(businesses, 'businesses');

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

/* Trail length is measured from the geometry rather than hand-entered: a
 * hand-typed distance is a second source of truth that drifts the moment
 * anyone redraws the line, and it would drift silently. */
const trailFeatures = trails.map(t => ({
  type: 'Feature',
  properties: {
    id: t.id,
    name: t.name,
    difficulty: t.difficulty,
    color: t.color,
    description: t.description ?? '',
    distanceMeters: Math.round(pathLength(t.coordinates)),
  },
  geometry: { type: 'LineString', coordinates: t.coordinates.map(([lng, lat]) => [round(lng), round(lat)]) },
}));

const trailsOut = `/**
 * GENERATED FILE — do not edit. Run \`node scripts/gen-overlays.mjs\` instead.
 * Source of truth: data/trails.json.
 *
 * Trek routes as a FeatureCollection of LineStrings. \`distanceMeters\` is
 * measured from the geometry at build time, so it can never disagree with the
 * line it describes.
 */
export const CAMPUS_TRAILS = ${JSON.stringify({ type: 'FeatureCollection', features: trailFeatures }, null, 2)};
`;

const questsOut = `/**
 * GENERATED FILE — do not edit. Run \`node scripts/gen-overlays.mjs\` instead.
 * Source of truth: data/quests.json.
 *
 * Geofenced side-quests: a point, a radius in metres, and something to say
 * when someone stands inside it. See \`startQuests()\` in engine.js.
 */
export const CAMPUS_QUESTS = ${JSON.stringify(
  quests.map(q => ({ ...q, lng: round(q.lng), lat: round(q.lat) })), null, 2)};
`;

await mkdir(resolve(root, 'src/campus'), { recursive: true });
await writeFile(resolve(root, 'src/campus/districts.js'), districtsOut);
await writeFile(resolve(root, 'src/campus/businesses.js'), businessesOut);
await writeFile(resolve(root, 'src/campus/trails.js'), trailsOut);
await writeFile(resolve(root, 'src/campus/quests.js'), questsOut);

/*
 * `demo: true` marks content invented to exercise a feature rather than
 * surveyed. It bakes normally — the demo site needs it — but it must never
 * leave without someone having seen this, because a fictional business on a
 * paid map is the kind of thing a customer finds before you do.
 */
const demoEntries = [
  ...businesses.filter(b => b.demo).map(b => `business "${b.name}"`),
  ...trails.filter(t => t.demo).map(t => `trail "${t.name}"`),
  ...quests.filter(q => q.demo).map(q => `quest "${q.name}"`),
];

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const km = (m) => `${(m / 1000).toFixed(1)} km`;
console.log(`campus districts: ${districts.features.length} zones, ${kb(districtsOut.length)}`);
console.log(`campus businesses: ${businesses.length} listings, ${kb(businessesOut.length)}`);
console.log(`campus trails: ${trailFeatures.length} routes, ` +
  `${km(trailFeatures.reduce((s, f) => s + f.properties.distanceMeters, 0))} total, ${kb(trailsOut.length)}`);
console.log(`campus quests: ${quests.length} geofences, ${kb(questsOut.length)}`);

if (demoEntries.length) {
  console.log(
    `\n  ! ${demoEntries.length} entr${demoEntries.length === 1 ? 'y is' : 'ies are'} marked "demo": true —\n` +
    demoEntries.map(e => `      ${e}`).join('\n') +
    '\n    These are invented, not surveyed. Remove them before a release, or\n' +
    '    drop the "demo" flag once they describe something real.\n',
  );
}
