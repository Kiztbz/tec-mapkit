# tec-mapkit

Embeddable dark-themed vector map engine.

A framework-agnostic core (`MapEngine`) with an optional React binding. It renders a
styled basemap, overlays zone polygons, and — when you ask for them — clustered marker
pins with generated icons. It has no opinion about where your data comes from:
everything arrives through method calls or props.

It ships with the TEC campus basemap built in, so there is a working map before you
have any data of your own.

```
packages/mapkit/
├── src/
│   ├── index.js          core entry — no React
│   ├── engine.js         MapEngine: lifecycle, layers, events, camera, geolocation
│   ├── style.js          createMapStyle() — MapLibre style spec from a palette
│   ├── palette.js        midnight / slate / daylight token bags
│   ├── markers.js        pin icon generation + marker normalisation
│   ├── geo.js            point-in-polygon, region lookup, bbox
│   ├── campus.js         bundled TEC campus basemap + zones (lazy)
│   └── react/            MapCanvas component + useMapEngine hook
└── package.json
```

## Install

Public, unscoped npm package — no registry config, no auth token, no `.npmrc`:

```bash
npm install tec-mapkit maplibre-gl
```

That's the whole setup. MapLibre is a peer dependency and the engine finds it on its
own: the `maplibregl` option first, then `window.maplibregl` (how a CDN `<script>` tag
exposes it), then the package itself.

MapLibre ships its own CSS. Import it once in your app —

```js
import 'maplibre-gl/dist/maplibre-gl.css';
```

— and if you don't, the engine injects a minimal fallback so the attribution and
controls still land in the corners of the map instead of stacking underneath it.
Forgetting that import is the classic "the map works but looks broken", so it's a floor
rather than something to rely on.

## Quick start

```jsx
import { MapCanvas } from 'tec-mapkit/react';

<div style={{ height: '100vh' }}>
  <MapCanvas />
</div>
```

That renders the real TEC campus — roads, terrain, water, and its four named zones,
in the dark palette. No data, no keys, no tile server.

> The map fills its parent, so **the parent needs a height**. A parent with no height is
> the other classic blank map; the engine logs a warning naming the container size when
> it sees one.

Once you have your own geometry, pass it and the bundled campus stops loading entirely:

```jsx
<MapCanvas
  center={[some, where]}
  zoom={14.5}
  basemap="/map.geojson"
  palette="midnight"
/>
```

## What ships in the box

| | |
|---|---|
| **Basemap** | TEC's own campus OSM extract — roads, landuse, water — stripped to what the style actually renders and 5-decimal coordinates, ~5 MB (≈900 KB over the wire) |
| **Zones** | The four named campus regions (32 Bigha, Maggie Point, District 3, Aravali) wired to the zone layer: hover, `zone:click`, and `region:change` all work out of the box |
| **Camera** | Centred on campus, zoom 11.5, clamped roughly to the extract's own coverage |
| **Cost when unused** | None. It's a separate lazy chunk behind a dynamic `import()`, so passing your own `basemap` means it is never fetched |

Import it directly when you'd rather be explicit than rely on the fallback — the same
data also works as a road network for `engine.route()`, since it carries `oneway`:

```jsx
import { campusBasemap, campusDistricts } from 'tec-mapkit/campus';

<MapCanvas basemap={campusBasemap} zones={campusDistricts} roadNetwork={campusBasemap} />
```

Opting out:

```jsx
<MapCanvas districts={false} />        // campus basemap, no zone overlay
<MapCanvas basemap={false} />          // blank canvas, layer your own sources on
```

## Three ways to get map data

**Bundled** — the campus basemap above. Zero setup, this one specific place.

**Self-hosted** — you ship the basemap GeoJSON yourself and pass `basemap="/map.geojson"`.
Fine for one app; it means every project carries its own copy of the data.

**Hosted** — point at a [`tec-mapkit-server`](../mapkit-server) instance and the basemap,
zones and style all come from one URL:

```jsx
import { MapCanvas } from 'tec-mapkit/react';
import { mapkitRemote } from 'tec-mapkit';

const remote = mapkitRemote({
  key: 'mk_pk_…',                       // publishable key, domain-restricted
  baseUrl: 'https://maps.yourdomain.com',
  dataset: 'campus',
});

<MapCanvas mapStyle={remote.mapStyle} markers={[]} />
```

The style URL carries the key as a query parameter because MapLibre fetches it directly
and cannot attach headers. Only ever use a publishable (`mk_pk_`) key in client code.

## Adding markers

**`markers` defaults to `[]`** — pins are opt-in, nothing is drawn until you supply them.

```jsx
const stops = [
  { id: 'gate', lng: 77.960, lat: 30.401, label: 'Main Gate', category: 'Transit' },
  { id: 'mess', lng: 77.964, lat: 30.404, label: 'Mess Hall', category: 'Food', rating: 4.4 },
];

<MapCanvas
  center={[77.962, 30.402]}
  basemap="/map.geojson"
  markers={stops}
  activeMarkerId={selected}
  onMarkerClick={m => setSelected(m.id)}
/>
```

Each marker accepts:

| field | type | notes |
|---|---|---|
| `id` | string | returned on click; used by `activeMarkerId` |
| `lng` / `lat` | number | also accepts `longitude` / `latitude` |
| `label` | string | falls back to `name` |
| `category` | string | drives icon colour + glyph, and clustering colour |
| `color` | string | optional explicit override |
| `weight` | number | higher values win icon-collision sorting |

Any other field you pass is preserved and handed back as `meta` on the click event —
so you can round-trip a whole record without the engine knowing its shape.

Icons are drawn to a canvas at runtime and registered per category, so there is no
sprite sheet to build or host.

## Imperative core (no React)

```js
import { MapEngine, createMapStyle } from 'tec-mapkit';
import maplibregl from 'maplibre-gl';

const engine = new MapEngine({
  container: document.getElementById('map'),
  maplibregl,
  center: [77.962, 30.402],
  zoom: 14,
  basemap: '/map.geojson',
});

await engine.mount();

engine.on('marker:click', m => console.log(m.id, m.meta));
engine.on('region:change', r => console.log('now in', r?.name));

engine.setZones(zonesGeoJson);
engine.setMarkers(stops);
```

### Methods

| method | purpose |
|---|---|
| `mount()` | build the map; resolves when the style is loaded |
| `destroy()` | remove listeners, geolocation watch and the map |
| `setMarkers(list)` | replace rendered pins; `[]` clears |
| `clearMarkers()` | shorthand for `setMarkers([])` |
| `setActiveMarker(id)` | highlight ring on one pin, `null` to clear |
| `setZones(geojson)` | zone polygons (FeatureCollection or feature array) |
| `setZonesVisible(bool)` | toggle without discarding data |
| `flyTo` / `easeTo` / `fitBounds` | camera control |
| `zoomIn` / `zoomOut` / `recenter` | common camera shortcuts |
| `getView()` | `{ lng, lat, zoom }` |
| `getRegion()` | name of the zone under the map centre |
| `startLocate()` / `stopLocate()` | device position + pulsing dot |

### Events

`ready` · `move` · `marker:click` · `cluster:click` · `zone:click` · `zone:enter` ·
`region:change` · `locate` · `error`

`on()` returns an unsubscribe function.

## Theming

Three palettes ship: `midnight` (default), `slate`, `daylight`. Pass a name, or your own
token bag with the same keys:

```js
import { createMapStyle, PALETTES } from 'tec-mapkit';

const style = createMapStyle({
  palette: { ...PALETTES.midnight, motorway: '#ff2e88' },
  basemap: '/map.geojson',
});
```

Zone colours come from each feature's own `color` / `accent` properties, so a product
can theme regions per-feature without touching the palette.

## Distance and time

Two tiers, pick based on whether you have road geometry:

**Straight-line — always available, no setup:**

```js
import { estimateTravel, formatDistance, formatDuration } from 'tec-mapkit';

const { distanceMeters, durationSeconds } = estimateTravel(from, to, { mode: 'driving' });
formatDistance(distanceMeters);  // "2.1 km"
formatDuration(durationSeconds); // "5 min"
```

`mode` is `'walking' | 'cycling' | 'driving' | 'transit'`, each a flat assumed speed. This
is a straight line, not a route — use it for a quick "how far roughly" figure, not
directions.

**Along the road network — real path-finding:**

```jsx
<MapCanvas roadNetwork="/map.geojson" ... />
```

```js
const result = engine.route(from, to); // { distanceMeters, durationSeconds, path, snappedFrom, snappedTo }
```

This builds a graph from `highway`-tagged LineStrings in the GeoJSON and runs Dijkstra
over it, weighted by an estimated travel time per road class (`ROAD_SPEEDS_KMH` — a
motorway and a footway are not interchangeable, and the router will pick a longer path
on a faster road over a shorter one on a slow path, when that's actually quicker). Each
endpoint is snapped to its nearest network node; `route()` returns `null` if either point
is implausibly far from any road (`maxSnapMeters`, default 500m) or the two points aren't
connected.

`engine.route()` **throws** if no road network was set — it does not silently fall back to
a straight line, since that would quietly change what the number means. Call
`estimateTravel()` yourself if you want a fallback.

**Cost of building the graph.** On the 23MB / 23k-feature campus extract: ~450ms to parse
and build (once), then ~2ms per route query after that. Build once and reuse — passing raw
GeoJSON to `findRoute()` on every call rebuilds the graph every time:

```js
import { buildRoadGraph, findRoute } from 'tec-mapkit';

const graph = buildRoadGraph(roadGeoJson); // do this once
findRoute(graph, from, to);                // reuse it for every query
```

`<MapCanvas roadNetwork>` / `engine.setRoadNetwork()` already do this caching for you — the
graph is built lazily on the first `route()` call, not on every render.

## Basemap data

`basemap` takes a URL or inline GeoJSON. Layer filters read standard OSM tags
(`landuse`, `natural`, `leisure`, `waterway`, `highway`), so any OSM extract works
without restyling.

| `basemap` | what renders |
|---|---|
| omitted | the bundled TEC campus basemap, loaded as a lazy chunk |
| a URL or GeoJSON | your data, and the bundled campus basemap is never fetched |
| `false` | background only — layer your own sources onto it |

## Attribution

The bundled campus basemap is a real OpenStreetMap extract, so it gets the same "Map
data © OpenStreetMap contributors" credit any `basemap` does by default (via MapLibre's
own `AttributionControl`). This isn't cosmetic — OpenStreetMap data is licensed under
[ODbL](https://opendatacommons.org/licenses/odbl/), which requires attribution when the
data is redistributed, and serving it through an API is redistribution. It's on by
default rather than opt-in because a missing credit is a compliance gap, not a style
preference.

```js
// Add your own credit alongside the OSM one:
<MapCanvas basemap="/map.geojson" attribution="© Your Company" />

// Only if your basemap genuinely isn't OSM-derived:
<MapCanvas basemap="/custom.geojson" attribution={false} />
```

## License

MIT for this library — see [LICENSE](./LICENSE). The map *data* you point it at
(including the bundled campus basemap) is under whatever license it carries —
OpenStreetMap extracts are ODbL, see above. Serving
that data through a paid API is a separate decision from this library's own license, and
worth checking against ODbL's terms before charging for access to an OSM-derived extract.

If you're running [`tec-mapkit-server`](../mapkit-server) as your monetized product,
note that it deliberately is **not** MIT — it stays closed, since that's the thing
being sold. Only the client is open.

## Notes

- Construction options on `<MapCanvas>` (center, zoom, palette, basemap) are read once
  on mount. Data props (`markers`, `zones`, `activeMarkerId`) are live.
- The container's CSS is `style`; a full MapLibre style spec is `mapStyle`. They are
  deliberately separate names — passing CSS where a style spec is expected produces a
  map that silently never finishes loading.
- Clustering is on by default (`clusterRadius: 60`, `clusterMaxZoom: 14`). Set
  `clustering={false}` for always-visible individual pins.
- `center`/`zoom`/`minZoom`/`maxZoom`/`maxBounds` default to whatever suits the basemap
  in play: the campus framing on the bundled fallback, `[0, 0]` / `12` / no clamp
  otherwise.
- Passing `zones` — including `zones={[]}` — means you own the zone layer, and the
  bundled campus zones are skipped.
- The engine never fetches product data and imports no HTTP client, database SDK, or
  application state. The one thing it will load on its own is the bundled campus basemap,
  from inside the package, when you have given it nothing else to draw.
