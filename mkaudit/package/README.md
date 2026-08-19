# tec-mapkit

The TEC campus map, as an npm package.

Install it and you have the map: the basemap, its districts, its business listings,
and directions between them. There is no data to supply, no API key, no tile server,
and no configuration step — `<MapCanvas />` with zero props is the whole integration.

```bash
npm install tec-mapkit maplibre-gl
```

```jsx
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapCanvas } from 'tec-mapkit/react';

<div style={{ height: '100vh' }}>
  <MapCanvas directions />
</div>
```

## What it is (and isn't)

This package renders **one map**. The data is the product: the campus geometry, the
districts and listings curated through [`packages/admin`](../admin), and the road
network directions run over. The API is about how that map looks and behaves —
camera, palette, clustering, directions, which layers are visible.

It deliberately does **not** accept your own basemap, zones, markers, road network or
style spec. Passing one logs a warning and is ignored. If you need a map that renders
arbitrary GeoJSON, this is the wrong package — that's a different product with
different licensing and support questions attached.

```jsx
<MapCanvas basemap="/mine.geojson" />   // warns, renders the campus map anyway
```

## Contents

| | |
|---|---|
| **Basemap** | The campus OSM extract — roads, landuse, water — clipped to ~11 × 11 km around campus and simplified. ~320 KB of GeoJSON |
| **Districts** | Named campus areas with hover, `zone:click` and `region:change`. Authored via `packages/admin` |
| **Businesses** | Clickable listings with category icons. Authored via `packages/admin` |
| **Directions** | Dijkstra over the shipped road network, weighted by travel time per road class, drawn on the map |
| **Themes** | `midnight` (default), `slate`, `daylight`, or your own token bag |

The map fills its parent, so **the parent needs a height** — the most common cause of a
blank map. The engine logs a warning naming the container size when it sees one.

## Directions

`directions` renders the built-in panel: pick two of the map's own places, or drop a
pin anywhere, and the route is drawn with distance and duration.

```jsx
<MapCanvas directions onRouteChange={r => setEta(r?.durationSeconds)} />
```

Imperatively:

```js
const engine = new MapEngine({ container });
await engine.mount();

engine.getLocations();  // [{ id, name, kind: 'business' | 'district', lng, lat }, …]
engine.showRoute([77.9689, 30.4078], [77.9700, 30.4150]);
// -> { distanceMeters, durationSeconds, path, snappedFrom, snappedTo }
engine.clearRoute();
```

`showRoute()` returns `null` when the two points aren't connected — clearing any
previously drawn route, so the map never shows a stale path beside a failed lookup.
`route()` is the same computation without drawing anything, and `estimateTravel()`
gives a straight-line figure for a rough "how far" that doesn't need the network.

Routing uses the shipped basemap, which carries `highway` and `oneway`, so it needs no
setup. Endpoints snap to the nearest road; a point implausibly far from any road
(`maxSnapMeters`, default 500 m) yields `null` rather than a misleading path.

## Options

Everything below is on both `<MapCanvas>` and `new MapEngine({...})`.

| | |
|---|---|
| `palette` | `'midnight'` · `'slate'` · `'daylight'` · your own tokens |
| `center` / `zoom` | Default the campus centre at zoom 14 |
| `minZoom` / `maxZoom` | Default 12.5 / 18 — below 12.5 the viewport is wider than the data |
| `maxBounds` | Defaults to the box the geometry was clipped to |
| `districts` / `businesses` | Show or hide either bundled layer |
| `clustering` | Off by default while listings show — clustering hides individual pins below `clusterMaxZoom` |
| `directions` / `routeColor` | The directions panel and the colour of its line |
| `interactive` / `dragRotate` / `flyIn` | Camera behaviour |
| `categoryColors` / `categorySymbols` | Per-category pin colour and glyph |

### Events

`ready` · `move` · `marker:click` · `cluster:click` · `zone:click` · `zone:enter` ·
`region:change` · `route:change` · `locate` · `error`

Available as `on*` props and via `engine.on()`, which returns an unsubscribe function.

### Methods

| method | purpose |
|---|---|
| `mount()` / `destroy()` | Lifecycle; `mount()` resolves once the style is loaded |
| `getLocations()` | Every routable place on the map |
| `showRoute()` / `clearRoute()` / `getRoute()` | Directions |
| `route()` / `estimateTravel()` | Distance and time without drawing |
| `setActiveMarker(id)` | Highlight one listing |
| `setZonesVisible(bool)` | Toggle the district overlay |
| `flyTo` / `easeTo` / `fitBounds` / `zoomIn` / `zoomOut` / `recenter` | Camera |
| `getView()` / `getRegion()` | Current camera, and the district under it |
| `startLocate()` / `stopLocate()` | Device position with a pulsing dot |

## Without React

```js
import { MapEngine } from 'tec-mapkit';
import maplibregl from 'maplibre-gl';

const engine = new MapEngine({ container: document.getElementById('map'), maplibregl });
await engine.mount();
engine.on('marker:click', m => console.log(m.id, m.meta));
```

MapLibre is a peer dependency and the engine finds it on its own: the `maplibregl`
option first, then `window.maplibregl` (how a CDN `<script>` tag exposes it), then the
package itself. Import `maplibre-gl/dist/maplibre-gl.css` once in your app; if you
don't, the engine injects a minimal fallback so the controls still land in the corners
instead of stacking underneath the map.

Server rendering is safe — MapLibre is only pulled in by a dynamic `import()` inside a
browser-only effect. Mark the component `'use client'` in the Next.js App Router.

## Reading the data

`tec-mapkit/campus` exposes what ships, for listing places or testing a point against
the covered area. You can read it; you can't feed it back in, and you don't need to —
the map loads it itself.

```js
import { campusBasemap, campusDistricts, campusBusinesses, CAMPUS_BOUNDS, CAMPUS_VIEW }
  from 'tec-mapkit/campus';
```

It's a separate lazy chunk behind a dynamic `import()`, so it isn't fetched until a map
actually mounts.

## Editing the shipped data

`data/districts.json` and `data/businesses.json` are the source of truth, edited through
a local-only admin app — draw a district by clicking points, place a business by
clicking where it sits. It writes straight to disk and is never built or deployed.

```bash
npm run admin                  # author districts and businesses
node scripts/gen-overlays.mjs  # bake data/*.json into the shipped bundle
```

The basemap itself is regenerated from an OSM extract:

```bash
node scripts/gen-basemap.mjs [path/to/map.geojson]
```

Both steps are deliberately manual — nothing rebuilds the bundle automatically, so an
editing session only ships when you say it does.

> `CLIP_RADIUS` in `gen-basemap.mjs` is the coverage/size dial, and `CAMPUS_VIEW`'s
> `maxBounds` is derived from it, so the camera can never reach a region with no data.
> Widening it grows the bundle roughly with its square. Note that simplification there
> preserves shared vertices on purpose: plain Douglas-Peucker deletes the vertex where
> a side street meets a main road, which leaves the map looking perfect while routing
> silently returns `null` — see the comment in that file before changing it.

## Attribution

The basemap is a real OpenStreetMap extract, so it carries the standard "Map data ©
OpenStreetMap contributors" credit by default via MapLibre's `AttributionControl`. This
isn't cosmetic: OSM data is licensed under
[ODbL](https://opendatacommons.org/licenses/odbl/), which requires attribution when the
data is redistributed. It's on by default because a missing credit is a compliance gap,
not a style preference.

```jsx
<MapCanvas attribution="© Your Company · Map data © OpenStreetMap contributors" />
```

## License

MIT for this library — see [LICENSE](./LICENSE). The map *data* is under whatever
license it carries; the bundled basemap is OSM-derived and therefore ODbL. That's worth
checking against ODbL's terms before charging for access to it.
