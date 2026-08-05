/**
 * node test/campus.test.mjs
 *
 * The bundled TEC campus basemap, its zones, and the zero-config resolution
 * that ties them together.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { campusBasemap, campusDistricts, CAMPUS_VIEW } from '../src/campus.js';
import { createMapStyle, OSM_ATTRIBUTION } from '../src/style.js';
import { featureAtPoint } from '../src/geo.js';
import { buildRoadGraph, findRoute } from '../src/routing.js';
import { MapEngine } from '../src/engine.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('  FAIL', name, extra); }
};

console.log('campus basemap:');
ok('is a FeatureCollection', campusBasemap.type === 'FeatureCollection');
ok('carries real feature volume', campusBasemap.features.length > 5000, String(campusBasemap.features.length));

const RENDERABLE_TAGS = ['landuse', 'natural', 'leisure', 'waterway', 'highway'];
const untagged = campusBasemap.features.filter(f => !RENDERABLE_TAGS.some(k => k in f.properties));
ok('every feature carries a tag style.js actually renders', untagged.length === 0, String(untagged.length));

const ALLOWED_PROPS = new Set(['landuse', 'natural', 'leisure', 'waterway', 'highway', 'oneway']);
const strayProps = campusBasemap.features.filter(
  f => Object.keys(f.properties).some(k => !ALLOWED_PROPS.has(k)),
);
ok('unused OSM columns were stripped (address, phone, wikidata, ...)', strayProps.length === 0, String(strayProps.length));

const withPoints = campusBasemap.features.some(f => f.geometry.type === 'Point');
ok('Points dropped — style.js has no layer that renders them', !withPoints);

let coords = 0, offGlobe = 0, openRings = 0;
const eachRing = (geometry) => {
  if (geometry.type === 'LineString' || geometry.type === 'MultiLineString') {
    const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;
    for (const line of lines) for (const [lng, lat] of line) {
      coords++;
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) offGlobe++;
    }
    return;
  }
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  for (const rings of polys) for (const ring of rings) {
    if (ring.length < 4) openRings++;
    const [fx, fy] = ring[0];
    const [lx, ly] = ring[ring.length - 1];
    if (fx !== lx || fy !== ly) openRings++;
    for (const [lng, lat] of ring) {
      coords++;
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) offGlobe++;
    }
  }
};
campusBasemap.features.forEach(f => eachRing(f.geometry));
ok('all coordinates are finite', offGlobe === 0, `${offGlobe} of ${coords}`);
ok('every polygon ring is closed', openRings === 0, String(openRings));

/* Roughly the Doon Valley bbox this extract covers — catches an accidental
 * unit error (degrees vs. some other scale) surviving the round trip. */
let w = 180, s = 90, e = -180, n = -90;
for (const f of campusBasemap.features) {
  const visit = ([lng, lat]) => { if (lng < w) w = lng; if (lng > e) e = lng; if (lat < s) s = lat; if (lat > n) n = lat; };
  const walk = (c) => (typeof c[0] === 'number' ? visit(c) : c.forEach(walk));
  walk(f.geometry.coordinates);
}
ok('geometry stays inside the campus extract bbox',
  w > 77 && e < 79 && s > 29 && n < 31, JSON.stringify([w, s, e, n]));

const generated = await readFile(fileURLToPath(new URL('../src/campus/basemap.js', import.meta.url)));
ok('smaller than the source extract by at least 4x', generated.length < 6_000_000, `${(generated.length / 1024 / 1024).toFixed(1)} MB`);

console.log('campus districts:');
ok('the four named zones', campusDistricts.features.length === 4, String(campusDistricts.features.length));
const names = campusDistricts.features.map(f => f.properties.name).sort();
ok('names match the production dataset',
  JSON.stringify(names) === JSON.stringify(['32 Bigha', 'Aravali', 'District 3', 'Maggie Point']),
  JSON.stringify(names));
ok('every zone is coloured', campusDistricts.features.every(f => /^#[0-9A-Fa-f]{6}$/.test(f.properties.color)));
ok('every zone has an accent for the outline', campusDistricts.features.every(f => /^#[0-9A-Fa-f]{6}$/.test(f.properties.accent)));
ok('the em-dash encoding bug was fixed, not just hidden',
  campusDistricts.features.every(f => f.properties.description.includes('—')),
  JSON.stringify(campusDistricts.features.map(f => f.properties.description)));

const regionAt = (p) => featureAtPoint(p, campusDistricts.features)?.properties.name ?? null;
const centre = regionAt(CAMPUS_VIEW.center);
ok('the campus centre falls inside one of its own zones', centre !== null, String(centre));

console.log('campus basemap doubles as a road network:');
const graph = buildRoadGraph(campusBasemap);
ok('graph has nodes', graph.nodes.size > 100, String(graph.nodes.size));
const from = CAMPUS_VIEW.center;
const to = [from[0] + 0.01, from[1] + 0.01];
const route = findRoute(graph, from, to);
ok('a route between two nearby campus points resolves', route !== null && route.distanceMeters > 0,
  route ? `${route.distanceMeters.toFixed(0)}m` : 'null');

console.log('style layers:');
const style = createMapStyle({ basemap: campusBasemap });
ok('style is valid with real campus geometry', style.version === 8 && style.layers.length > 10);
ok('OSM attribution applies — this is a real OSM extract', style.sources.basemap.attribution === OSM_ATTRIBUTION);

console.log('zero-config resolution:');
const container = {};

const auto = new MapEngine({ container });
await auto._resolveBasemap();
ok('no basemap -> bundled campus basemap', auto.options.basemap === campusBasemap);
ok('flagged as using the bundled campus', auto.usingBundledCampus === true);
ok('campus-scale default zoom', auto.options.zoom === CAMPUS_VIEW.zoom, String(auto.options.zoom));
ok('campus-scale default centre', auto.options.center === CAMPUS_VIEW.center);
ok('min/max zoom clamp applied', auto.options.minZoom === CAMPUS_VIEW.minZoom && auto.options.maxZoom === CAMPUS_VIEW.maxZoom);
ok('maxBounds clamp applied', auto.options.maxBounds === CAMPUS_VIEW.maxBounds);
ok('campus zones applied', auto._zoneFeatures.length === 4);

const blank = new MapEngine({ container, basemap: false });
await blank._resolveBasemap();
ok('basemap:false stays blank', blank.options.basemap === false && blank.usingBundledCampus === false);
ok('blank map keeps the street-scale defaults', blank.options.zoom === 12 && blank.options.center[0] === 0);
ok('blank map gets no bounds clamp', blank.options.maxBounds === undefined);

const explicit = new MapEngine({ container, basemap: '/city.geojson' });
await explicit._resolveBasemap();
ok('explicit basemap is left alone', explicit.options.basemap === '/city.geojson');
ok('explicit basemap gets no districts', explicit._zoneFeatures.length === 0);
ok('explicit basemap keeps zoom 12, no bounds clamp', explicit.options.zoom === 12 && explicit.options.maxBounds === undefined);

const opted = new MapEngine({ container, districts: false });
await opted._resolveBasemap();
ok('districts:false keeps the campus map but drops the zones',
  opted.usingBundledCampus === true && opted._zoneFeatures.length === 0);

const owned = new MapEngine({ container, zones: [] });
await owned._resolveBasemap();
ok('an explicit empty zones list suppresses the bundled ones', owned._zoneFeatures.length === 0);

const zoned = new MapEngine({ container, zones: campusDistricts.features.slice(0, 1) });
await zoned._resolveBasemap();
ok('caller zones survive the fallback', zoned._zoneFeatures.length === 1);

/* No basemap given, so the campus fallback still triggers — but only the
 * camera fields left unset get filled in from CAMPUS_VIEW. */
const framed = new MapEngine({ container, zoom: 5, center: [10, 10] });
await framed._resolveBasemap();
ok('explicit zoom/center are never overridden', framed.options.zoom === 5 && framed.options.center[0] === 10);
ok('...but unset camera fields still pick up the campus clamp',
  framed.options.maxBounds === CAMPUS_VIEW.maxBounds);

console.log('maplibre resolution:');
let mountErr = null;
try {
  // maplibre-gl is an optional peer dep and is not installed in this repo, so
  // this exercises the real "not found" path rather than a stub of it.
  await new MapEngine({ container }).mount();
} catch (err) {
  mountErr = err;
}
ok('missing maplibre-gl throws', mountErr instanceof Error);
ok('...and the message says how to fix it',
  /npm install maplibre-gl/.test(mountErr?.message ?? ''), mountErr?.message);

const stub = { Map: class { on() {} } };
const passed = new MapEngine({ container, maplibregl: stub });
ok('an explicitly passed module is used as-is', await passed._resolveMapLibre() === stub);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
