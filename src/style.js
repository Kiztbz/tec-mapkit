import { PALETTES, DEFAULT_PALETTE } from './palette.js';

/**
 * Default attribution for a `basemap`. The library's layer filters read OSM
 * tagging conventions (`landuse`, `natural`, `highway`, `waterway`) by design,
 * so a `basemap` extract is presumed to be OpenStreetMap-derived — OSM's own
 * ODbL license requires attribution when the data is redistributed, which a
 * hosted map API inherently does. This ships on by default rather than as an
 * opt-in, since a missing credit is a compliance gap, not a preference.
 *
 * If your `basemap` genuinely isn't OSM data, pass `attribution: false` to
 * `createMapStyle()` (or the `attribution` option on `MapEngine`/`MapCanvas`)
 * to suppress this — an explicit, deliberate override rather than a default
 * that's easy to silently ship without.
 */
export const OSM_ATTRIBUTION =
  'Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors, ODbL';

/**
 * Glyph (font) PBF source for `text-field` layers — currently only the
 * cluster-count numbers (see engine.js `_installLayers()`).
 *
 * A MapLibre style with *any* `text-field` layer is invalid without a
 * `glyphs` URL template — there's no client-side font rasterization
 * fallback, glyphs always come from pre-rendered SDF PBFs. Without one,
 * `map.addLayer()` rejects the cluster-count layer at validation time, which
 * — because layer installation runs synchronously inside the map's `load`
 * handler, before the handler flips the engine to ready — silently stops
 * `mount()` from ever resolving. Clustering defaults to `true`, so this
 * needs a real default, not just an escape hatch.
 *
 * Points at MapLibre's own free, no-auth demo font server rather than one
 * we'd have to run. Pass `glyphs: false` to omit text-field layers' glyphs
 * entirely (only sensible if you also disable clustering), or a URL to
 * self-host glyph PBFs instead.
 */
export const DEFAULT_GLYPHS = 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf';

/**
 * Build a MapLibre style spec from a palette and a basemap source.
 *
 * The basemap is whatever GeoJSON of OSM-shaped features you have — the layer
 * filters read the standard `landuse` / `natural` / `highway` / `waterway`
 * tags. Point a product at its own extract and the styling carries over.
 *
 * @param {object}  [opts]
 * @param {string|object} [opts.palette='midnight'] Palette name or token bag.
 * @param {string|object} [opts.basemap] URL or inline GeoJSON for base geometry.
 * @param {object}  [opts.sources] Extra MapLibre sources to merge in.
 * @param {Array}   [opts.layers]  Extra layers appended above the basemap.
 * @param {string|false} [opts.attribution] Attribution text shown for the basemap
 *   source. Defaults to the OSM credit; pass `false` to omit it (only if your
 *   basemap isn't OSM-derived), or a string to use different wording.
 * @param {string|false} [opts.glyphs] Glyph PBF URL template for `text-field`
 *   layers (the cluster-count numbers). Defaults to a free public font
 *   server; pass `false` only if you've also turned clustering off.
 * @returns {object} MapLibre style specification.
 */
export function createMapStyle(opts = {}) {
  const {
    palette = DEFAULT_PALETTE,
    basemap,
    sources = {},
    layers = [],
    attribution = OSM_ATTRIBUTION,
    glyphs = DEFAULT_GLYPHS,
  } = opts;

  const p = typeof palette === 'string' ? (PALETTES[palette] || PALETTES[DEFAULT_PALETTE]) : palette;

  const baseSources = { ...sources };
  const baseLayers = [
    { id: 'background', type: 'background', paint: { 'background-color': p.background } },
  ];

  if (basemap) {
    baseSources.basemap = {
      type: 'geojson',
      data: basemap,
      ...(attribution !== false ? { attribution } : {}),
    };

    baseLayers.push(
      {
        id: 'landuse-residential', type: 'fill', source: 'basemap',
        filter: ['==', ['get', 'landuse'], 'residential'],
        paint: { 'fill-color': p.residential },
      },
      {
        id: 'landuse-commercial', type: 'fill', source: 'basemap',
        filter: ['==', ['get', 'landuse'], 'commercial'],
        paint: { 'fill-color': p.commercial },
      },
      {
        id: 'landuse-industrial', type: 'fill', source: 'basemap',
        filter: ['in', ['get', 'landuse'], ['literal', ['industrial', 'railway', 'construction']]],
        paint: { 'fill-color': p.industrial },
      },
      {
        id: 'landuse-park', type: 'fill', source: 'basemap',
        filter: ['any',
          ['in', ['get', 'landuse'], ['literal', ['park', 'forest', 'grass', 'meadow', 'farmland', 'orchard']]],
          ['in', ['get', 'leisure'], ['literal', ['park', 'garden', 'pitch', 'golf_course']]],
          ['==', ['get', 'natural'], 'wood'],
        ],
        paint: { 'fill-color': p.park },
      },
      {
        id: 'water-fill', type: 'fill', source: 'basemap',
        filter: ['all',
          ['==', ['geometry-type'], 'Polygon'],
          ['any',
            ['==', ['get', 'natural'], 'water'],
            ['==', ['get', 'landuse'], 'reservoir'],
            ['in', ['get', 'waterway'], ['literal', ['riverbank', 'dock']]],
          ],
        ],
        paint: { 'fill-color': p.water, 'fill-opacity': 1 },
      },
      {
        id: 'water-line', type: 'line', source: 'basemap',
        filter: ['all',
          ['==', ['geometry-type'], 'LineString'],
          ['in', ['get', 'waterway'], ['literal', ['river', 'stream', 'canal', 'drain']]],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.waterway,
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2, 16, 8],
        },
      },

      /* Casings first so road fills sit inside a dark outline. */
      {
        id: 'roads-motorway-casing', type: 'line', source: 'basemap',
        filter: ['in', ['get', 'highway'], ['literal', ['motorway', 'trunk']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.roadCasing, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 9, 16, 26] },
      },
      {
        id: 'roads-primary-casing', type: 'line', source: 'basemap',
        filter: ['in', ['get', 'highway'], ['literal', ['primary', 'secondary']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.roadCasing, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 6, 16, 18] },
      },
      {
        id: 'roads-tertiary-casing', type: 'line', source: 'basemap',
        filter: ['in', ['get', 'highway'], ['literal', ['tertiary', 'residential', 'unclassified', 'living_street']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.roadCasing, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3.5, 16, 12] },
      },
      {
        id: 'roads-motorway', type: 'line', source: 'basemap',
        filter: ['in', ['get', 'highway'], ['literal', ['motorway', 'trunk']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.motorway, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 5, 16, 18] },
      },
      {
        id: 'roads-primary', type: 'line', source: 'basemap',
        filter: ['in', ['get', 'highway'], ['literal', ['primary', 'secondary']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.primary, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2.5, 16, 12] },
      },
      {
        id: 'roads-tertiary', type: 'line', source: 'basemap',
        filter: ['in', ['get', 'highway'], ['literal', ['tertiary', 'residential', 'unclassified', 'living_street']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.tertiary, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.2, 16, 7] },
      },
      {
        id: 'roads-small', type: 'line', source: 'basemap',
        filter: ['in', ['get', 'highway'], ['literal', ['service', 'footway', 'path', 'track', 'steps', 'pedestrian']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.service, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.6, 16, 3] },
      },
    );
  }

  return {
    version: 8,
    sources: baseSources,
    layers: [...baseLayers, ...layers],
    ...(glyphs !== false ? { glyphs } : {}),
  };
}
