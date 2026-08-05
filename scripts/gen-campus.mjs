/**
 * Generate the bundled campus basemap — `src/campus/basemap.js` and
 * `src/campus/districts.js`.
 *
 * Source: the real OSM extract and zone polygons this package's own product,
 * TEC, already runs in production (`../TEC/public/{map,zones}.geojson`,
 * sibling to this repo since mapkit was extracted out of that monorepo). This
 * is not generic sample data — it's the one map this package exists to serve,
 * so it ships as what a bare `<MapCanvas />` renders.
 *
 * The raw extract is Overpass Turbo output, pretty-printed with all ~170 OSM
 * property columns retained: 24 MB for 23k features. Only six of those
 * properties are ever read (by `style.js`'s layer filters and `routing.js`'s
 * graph builder — see KEEP_PROPS below), and two thirds of the features carry
 * none of them (mostly `building=*` polygons, which `createMapStyle()` has no
 * layer for — see its docstring). Stripped to that and minified, coordinates
 * rounded to 5 decimals (~1.1 m — under a pixel at any zoom this style is
 * legible at, and already coarser than typical consumer GPS accuracy), it
 * lands around 900 KB gzipped instead of 24 MB.
 *
 *   node scripts/gen-campus.mjs [mapPath] [zonesPath]
 *   # defaults to ../TEC/public/{map,zones}.geojson
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const mapPath = resolve(root, process.argv[2] ?? '../TEC/public/map.geojson');
const zonesPath = resolve(root, process.argv[3] ?? '../TEC/public/zones.geojson');

/** Decimal places kept. 5 ≈ 1.1 m. */
const PRECISION = 5;

/** Properties `style.js` filters on or `routing.js` reads. Everything else —
 *  addresses, phone numbers, wikidata ids, `building` — is discarded. */
const KEEP_PROPS = ['landuse', 'natural', 'leisure', 'waterway', 'highway', 'oneway'];
const RELEVANT_TAGS = ['landuse', 'natural', 'leisure', 'waterway', 'highway'];

const round = (n) => Number(n.toFixed(PRECISION));

/** Round a coordinate list and collapse the duplicate points rounding creates. */
function dedupe(coords) {
  const out = [];
  for (const [lng, lat] of coords) {
    const p = [round(lng), round(lat)];
    const prev = out[out.length - 1];
    if (prev && prev[0] === p[0] && prev[1] === p[1]) continue;
    out.push(p);
  }
  return out;
}

function simplifyGeometry(geometry) {
  switch (geometry.type) {
    case 'LineString': {
      const c = dedupe(geometry.coordinates);
      return c.length >= 2 ? { type: 'LineString', coordinates: c } : null;
    }
    case 'MultiLineString': {
      const lines = geometry.coordinates.map(dedupe).filter(c => c.length >= 2);
      return lines.length ? { type: 'MultiLineString', coordinates: lines } : null;
    }
    case 'Polygon': {
      const rings = geometry.coordinates.map(dedupe).filter(r => r.length >= 4);
      return rings.length ? { type: 'Polygon', coordinates: rings } : null;
    }
    case 'MultiPolygon': {
      const polys = geometry.coordinates
        .map(rings => rings.map(dedupe).filter(r => r.length >= 4))
        .filter(p => p.length);
      return polys.length ? { type: 'MultiPolygon', coordinates: polys } : null;
    }
    default:
      // Points aren't rendered by any basemap layer — see style.js.
      return null;
  }
}

let rawMap, rawZones;
try {
  [rawMap, rawZones] = await Promise.all([readFile(mapPath, 'utf8'), readFile(zonesPath, 'utf8')]);
} catch (cause) {
  console.error(
    `Source not found.\n  map:   ${mapPath}\n  zones: ${zonesPath}\n` +
    'Pass explicit paths: node scripts/gen-campus.mjs <map.geojson> <zones.geojson>',
  );
  console.error(cause.message);
  process.exit(1);
}

const map = JSON.parse(rawMap);

const features = [];
for (const f of map.features) {
  const props = f.properties ?? {};
  if (!RELEVANT_TAGS.some(k => k in props)) continue;

  const geometry = simplifyGeometry(f.geometry);
  if (!geometry) continue;

  const properties = {};
  for (const k of KEEP_PROPS) if (k in props) properties[k] = props[k];

  features.push({ type: 'Feature', properties, geometry });
}

const basemapJson = JSON.stringify({ type: 'FeatureCollection', features });

const basemapOut = `/**
 * GENERATED FILE — do not edit. Run \`node scripts/gen-campus.mjs\` instead.
 *
 * TEC's own campus OSM extract, reduced to the properties style.js/routing.js
 * read and ${PRECISION}-decimal coordinates. Source: OpenStreetMap via Overpass
 * Turbo, ODbL — see OSM_ATTRIBUTION in style.js.
 */
export const CAMPUS_BASEMAP = /* @__PURE__ */ JSON.parse(
  ${JSON.stringify(basemapJson)},
);
`;

/*
 * The source file has a stray CP1252 em-dash byte (0x97) where an editor
 * saved it without UTF-8 encoding, instead of a real em dash (U+2014). It's
 * invalid UTF-8 as-is — JSON.parse on the raw bytes throws — so it's patched
 * byte-for-byte before parsing rather than left for every consumer to hit.
 */
const zonesBuf = await readFile(zonesPath);
const CP1252_EM_DASH = 0x97;
const EM_DASH_UTF8 = Buffer.from('—', 'utf8');
const patched = Buffer.concat(
  [...zonesBuf].map(b => (b === CP1252_EM_DASH ? EM_DASH_UTF8 : Buffer.from([b]))),
);
const zones = JSON.parse(patched.toString('utf8'));

const districtsOut = `/**
 * GENERATED FILE — do not edit. Run \`node scripts/gen-campus.mjs\` instead.
 *
 * TEC's own named campus zones. Small enough (four polygons) to inline
 * directly rather than JSON.parse a string like the basemap.
 */
export const CAMPUS_DISTRICTS = ${JSON.stringify(zones, null, 2)};
`;

await mkdir(resolve(root, 'src/campus'), { recursive: true });
await writeFile(resolve(root, 'src/campus/basemap.js'), basemapOut);
await writeFile(resolve(root, 'src/campus/districts.js'), districtsOut);

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(
  `campus basemap: ${features.length} of ${map.features.length} features kept, ` +
  `${kb(basemapJson.length)} of GeoJSON (source ${kb(rawMap.length)})`,
);
console.log(`campus districts: ${zones.features.length} zones, ${kb(districtsOut.length)}`);
