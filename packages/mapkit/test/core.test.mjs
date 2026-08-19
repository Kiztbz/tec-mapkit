/**
 * node test/core.test.mjs
 *
 * Marker normalization, geo primitives, and style/palette/attribution
 * generation. (Routing has its own suite: test/routing.test.mjs.)
 */
import { markersToFeatureCollection, categoryColor, categorySymbol } from '../src/markers.js';
import { pointInPolygon, featureAtPoint, boundsOf } from '../src/geo.js';
import { createMapStyle, OSM_ATTRIBUTION, DEFAULT_GLYPHS } from '../src/style.js';
import { PALETTES, DEFAULT_PALETTE } from '../src/palette.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('  FAIL', name, extra); }
};

console.log('markers:');
ok('empty input renders nothing', markersToFeatureCollection([]).features.length === 0);
ok('default arg renders nothing', markersToFeatureCollection().features.length === 0);

const fc = markersToFeatureCollection([
  { id: 'a', lng: 77.9, lat: 30.4, label: 'Gate', category: 'Transit', rating: 4.5 },
  { id: 'b', longitude: 77.95, latitude: 30.41, name: 'Mess', category: 'Food' },
  { id: 'bad', lng: 'nope', lat: 30.4 },
]);
ok('valid markers converted, invalid dropped', fc.features.length === 2, JSON.stringify(fc.features.length));
ok('alt lng/lat key names accepted', fc.features[1].geometry.coordinates[0] === 77.95);
ok('name falls back to label', fc.features[1].properties.label === 'Mess');
ok('unknown fields preserved in meta', JSON.parse(fc.features[0].properties.meta).rating === 4.5);
ok('category colour is deterministic', categoryColor('Food') === categoryColor('Food'));
ok('colour override honoured', categoryColor('Food', { Food: '#123456' }) === '#123456');
ok('symbol inferred from name', categorySymbol('Street Food') === 'R', categorySymbol('Street Food'));

console.log('geo:');
const square = [[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]];
ok('inside polygon', pointInPolygon([5, 5], square));
ok('outside polygon', !pointInPolygon([15, 5], square));
const zones = [{ geometry: { type: 'Polygon', coordinates: [square] }, properties: { name: 'Z1' } }];
ok('featureAtPoint finds zone', featureAtPoint([5, 5], zones)?.properties.name === 'Z1');
ok('featureAtPoint misses outside', featureAtPoint([50, 50], zones) === null);
const b = boundsOf(zones);
ok('boundsOf computes bbox', b[0][0] === 0 && b[1][1] === 10, JSON.stringify(b));

console.log('style:');
const bare = createMapStyle();
ok('style valid with no basemap', bare.version === 8 && bare.layers.length === 1);
const full = createMapStyle({ basemap: '/map.geojson' });
ok('basemap adds road/landuse layers', full.layers.length > 10, String(full.layers.length));
ok('basemap source registered', !!full.sources.basemap);
/* Asserted against DEFAULT_PALETTE rather than a palette by name, so
 * changing which one ships as the default is a one-line change here instead
 * of a scatter of unrelated-looking failures. */
ok('palette applied',
  full.layers[0].paint['background-color'] === PALETTES[DEFAULT_PALETTE].background);
const light = createMapStyle({ palette: 'daylight', basemap: '/m.geojson' });
ok('alternate palette applied', light.layers[0].paint['background-color'] === PALETTES.daylight.background);
ok('unknown palette falls back to the default',
  createMapStyle({ palette: 'nope' }).layers[0].paint['background-color']
    === PALETTES[DEFAULT_PALETTE].background);
ok('the default palette is a real, complete palette',
  !!PALETTES[DEFAULT_PALETTE]
  && Object.keys(PALETTES.daylight).every(k => /^#[0-9a-f]{6}$/i.test(PALETTES[DEFAULT_PALETTE][k] ?? '')),
  DEFAULT_PALETTE);
const custom = createMapStyle({ palette: { ...PALETTES.midnight, background: '#abcdef' } });
ok('inline palette object accepted', custom.layers[0].paint['background-color'] === '#abcdef');

console.log('attribution (ODbL compliance):');
ok('basemap gets OSM attribution by default', full.sources.basemap.attribution === OSM_ATTRIBUTION);
ok('no basemap -> no attribution field needed', !bare.sources.basemap);
const noAttrib = createMapStyle({ basemap: '/m.geojson', attribution: false });
ok('attribution:false omits the field entirely', !('attribution' in noAttrib.sources.basemap));
const customAttrib = createMapStyle({ basemap: '/m.geojson', attribution: 'Custom credit' });
ok('custom attribution string overrides the default', customAttrib.sources.basemap.attribution === 'Custom credit');
ok('OSM_ATTRIBUTION mentions ODbL', OSM_ATTRIBUTION.includes('ODbL'));
ok('OSM_ATTRIBUTION links to the copyright page', OSM_ATTRIBUTION.includes('openstreetmap.org/copyright'));

console.log('glyphs (clustering validity):');
/*
 * Regression test for a real bug: clustering defaults to true, which adds a
 * `text-field` layer for the cluster-count numbers. MapLibre rejects any
 * `text-field` layer at addLayer() time if the style has no `glyphs` URL —
 * and since that addLayer() call happens synchronously inside the map's
 * 'load' handler, before the handler marks the engine ready, a missing
 * glyphs URL doesn't just break the count labels — it silently stops
 * mount() from ever resolving, for every consumer using default clustering.
 */
ok('style always carries a glyphs URL by default', bare.glyphs === DEFAULT_GLYPHS);
ok('...even without a basemap (clustering does not depend on one)', typeof bare.glyphs === 'string');
const noGlyphs = createMapStyle({ glyphs: false });
ok('glyphs:false omits the field entirely', !('glyphs' in noGlyphs));
const customGlyphs = createMapStyle({ glyphs: 'https://fonts.example.com/{fontstack}/{range}.pbf' });
ok('custom glyphs URL overrides the default', customGlyphs.glyphs === 'https://fonts.example.com/{fontstack}/{range}.pbf');
ok('DEFAULT_GLYPHS is a valid MapLibre template (has {fontstack} and {range})',
  DEFAULT_GLYPHS.includes('{fontstack}') && DEFAULT_GLYPHS.includes('{range}'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
