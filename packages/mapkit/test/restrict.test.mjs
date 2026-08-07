/**
 * node test/restrict.test.mjs
 *
 * The boundary that makes this a shipped map rather than a map toolkit:
 * public entry points must not accept someone else's data, the authoring
 * entry point must still accept it, and neither may take the other's
 * behaviour by accident.
 */
import { readFile } from 'node:fs/promises';
import { publicOptions, publicProps, resetRestrictionWarnings } from '../src/restrict.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('  FAIL', name, extra); }
};

/* Warnings are the point of the design — a silently ignored prop reads as a
 * broken prop — but they'd drown the suite, so capture rather than print. */
const realWarn = console.warn;
let warnings = [];
console.warn = (...args) => warnings.push(args.join(' '));
const captured = (fn) => { warnings = []; resetRestrictionWarnings(); const r = fn(); return { result: r, warnings }; };

console.log('engine options:');
{
  const { result, warnings: w } = captured(() => publicOptions({
    container: {}, basemap: '/mine.geojson', style: { version: 8 },
    zones: [], markers: [], roadNetwork: {}, palette: 'slate', zoom: 15,
  }));
  ok('basemap is dropped', result.basemap === undefined);
  ok('style (the MapLibre spec) is dropped', result.style === undefined);
  ok('zones are dropped', result.zones === undefined);
  ok('markers are dropped', result.markers === undefined);
  ok('roadNetwork is dropped', result.roadNetwork === undefined);
  ok('palette survives — theming is not data', result.palette === 'slate');
  ok('camera options survive', result.zoom === 15);
  ok('container survives', result.container !== undefined);
  ok('each dropped option warns once', w.length === 5, String(w.length));
  ok('the warning names the option', w.some(m => m.includes('basemap')), w[0]);
}

console.log('react props:');
{
  const css = { position: 'absolute', inset: 0 };
  const { result } = captured(() => publicProps({
    style: css, mapStyle: { version: 8 }, basemap: '/mine.geojson',
    zones: [], markers: [], roadNetwork: {}, directions: true,
  }));
  /*
   * The one that actually bit: `style` means the wrapper's CSS on the React
   * component and a full MapLibre style spec on the engine. Sharing one list
   * between them deleted every consumer's positioning CSS — the live demo
   * lost `position:absolute; inset:0` and the map detached from its frame,
   * with only a puzzling "`style` is not supported" warning to show for it.
   */
  ok('style stays — it is the wrapper CSS on a component, not a map spec', result.style === css);
  ok('mapStyle (the MapLibre spec) is dropped', result.mapStyle === undefined);
  ok('basemap is dropped', result.basemap === undefined);
  ok('zones are dropped', result.zones === undefined);
  ok('markers are dropped', result.markers === undefined);
  ok('roadNetwork is dropped', result.roadNetwork === undefined);
  ok('directions survives', result.directions === true);
}

console.log('non-destructive:');
{
  const original = { basemap: '/mine.geojson', zoom: 12 };
  captured(() => publicOptions(original));
  ok("the caller's own object is not mutated", original.basemap === '/mine.geojson');
}
{
  const { result } = captured(() => publicOptions({}));
  ok('an empty options object is fine', Object.keys(result).length === 0);
  ok('...and warns about nothing', warnings.length === 0);
}
{
  // undefined is what every unpassed prop looks like — warning on those would
  // fire on essentially every render.
  const { warnings: w } = captured(() => publicProps({ basemap: undefined, markers: undefined }));
  ok('explicitly-undefined props do not warn', w.length === 0, String(w.length));
}

console.log('entry points:');
{
  const publicIndex = await import('../src/index.js');
  ok('public entry exports MapEngine', typeof publicIndex.MapEngine === 'function');
  ok('public entry does not export createMapStyle', publicIndex.createMapStyle === undefined);
  ok('public entry does not export buildRoadGraph', publicIndex.buildRoadGraph === undefined);
  ok('public entry does not export markersToFeatureCollection', publicIndex.markersToFeatureCollection === undefined);
  ok('public entry does not export the remote-data loaders', publicIndex.mapkitRemote === undefined);
  ok('public entry keeps theming', typeof publicIndex.PALETTES === 'object');
  ok('public entry keeps formatting helpers', typeof publicIndex.formatDistance === 'function');
  ok('public entry keeps straight-line estimates', typeof publicIndex.estimateTravel === 'function');

  /*
   * The authoring entry re-exports a .jsx component, which bare Node can't
   * load — so this reads its export list rather than importing it. The build
   * is what proves those specifiers actually resolve; what matters here is
   * that the data-capable surface stayed on the internal entry point and did
   * not drift back into the public one above.
   */
  const authoringSrc = await readFile(new URL('../src/authoring.js', import.meta.url), 'utf8');
  for (const name of ['MapEngine', 'MapCanvas', 'createMapStyle', 'buildRoadGraph', 'findRoute', 'markersToFeatureCollection']) {
    ok(`authoring entry exposes ${name}`, new RegExp(`\\b${name}\\b`).test(authoringSrc));
  }
  ok('authoring entry is marked unsupported', /not a supported public api/i.test(authoringSrc));
}

console.log('the public MapEngine actually enforces it:');
{
  const { MapEngine } = await import('../src/index.js');
  const { campusBasemap } = await import('../src/campus.js');
  warnings = []; resetRestrictionWarnings();

  const engine = new MapEngine({ container: {}, basemap: '/somewhere-else.geojson', palette: 'daylight' });
  await engine._resolveBasemap();
  ok('a supplied basemap does not reach the engine', engine.options.basemap === campusBasemap);
  ok('...so the shipped map renders regardless', engine.usingBundledCampus === true);
  ok('...and the palette still applies', engine.options.palette === 'daylight');
  ok('...and it said so rather than failing silently', warnings.some(m => m.includes('basemap')));
}

console.warn = realWarn;
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
