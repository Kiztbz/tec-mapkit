# Installing tec-mapkit

A dark-themed, embeddable vector map — MapLibre under the hood, a React binding on top,
clustered markers, zone overlays, and a real distance/time calculator built in. This
document is everything you need to add it to your own project.

**Status:** the package name and API are final; it's being published to the public npm
registry as `tec-mapkit`. If `npm install tec-mapkit` below 404s, it means it hasn't been
published yet — check back, or ask whoever sent you this doc.

---

## 1. Requirements

- Node.js 18+ and npm
- A React 17+ project (or plain JS — a framework-agnostic core ships too, see §6)

## 2. Install

```bash
npm install tec-mapkit maplibre-gl
```

Public, unscoped package — no registry config, no auth token, no `.npmrc` needed. That's
the whole setup: `maplibre-gl` is a peer dependency and the engine imports it itself if
you don't hand it over.

Import MapLibre's stylesheet once at your app's entry point:

```js
import 'maplibre-gl/dist/maplibre-gl.css';
```

If you skip it the engine injects a minimal fallback so controls and attribution still
sit in the map's corners rather than stacking underneath it — but import the real one.

> If you load MapLibre from a CDN `<script>` tag *and* bundle your app, install
> `maplibre-gl` as a dev dependency anyway. The engine's fallback `import('maplibre-gl')`
> is never evaluated once `window.maplibregl` exists, but a bundler still has to resolve
> the specifier at build time.

## 3. Render a map

```jsx
import { MapCanvas } from 'tec-mapkit/react';

export default function MyMap() {
  return (
    <div style={{ width: '100%', height: 480 }}>
      <MapCanvas />
    </div>
  );
}
```

That's a working map: the bundled TEC campus basemap, in the dark palette, with its
named zones you can hover and click, and its business listings as clickable pins.
No data, no keys, no backend.

**The parent element needs a real height.** MapLibre renders into an absolutely
positioned canvas and collapses to 0px inside an auto-height container — this is the
single most common way a first integration silently fails to appear. The engine logs a
warning naming the container's size when it happens.

## 4. Getting map data

The bundled basemap covers one specific place — the TEC campus. For anywhere else you
need your own geometry, from one of two places: your own file, or a running
`tec-mapkit-server`.

Either way, passing `basemap` or `mapStyle` means the bundled campus data is never
fetched — it lives in its own lazy chunk.

### Option A — bring your own basemap (no server required)

Point `basemap` at any OSM-tagged GeoJSON extract (e.g. from
[Overpass Turbo](https://overpass-turbo.eu/) or [Geofabrik](https://download.geofabrik.de/)):

```jsx
<MapCanvas
  center={[-0.1276, 51.5072]}
  zoom={12}
  basemap="/map.geojson"
/>
```

The style's layer filters read standard OSM tags (`landuse`, `natural`, `highway`,
`waterway`), so any extract shaped like that works without restyling.

### Option B — point at a hosted tec-mapkit-server

If you were given a publishable key and a server URL:

```jsx
import { MapCanvas } from 'tec-mapkit/react';
import { mapkitRemote } from 'tec-mapkit';

const remote = mapkitRemote({
  key: 'mk_pk_…',                        // publishable key — safe in browser code
  baseUrl: 'https://maps.example.com',   // the server's URL
  dataset: 'campus',                     // dataset id you were given
});

<MapCanvas mapStyle={remote.mapStyle} />
```

The style URL carries the key as a query parameter (MapLibre fetches style URLs itself
and can't attach headers) — **only ever use a publishable (`mk_pk_`) key here.** A
secret (`mk_sk_`) key belongs on a server, never in code that ships to a browser.

If your key is restricted to specific origins, requests from any other domain get a 403
— that restriction is set server-side by whoever issued the key, not something you can
change from your app.

## 5. Adding markers

On your own basemap, nothing renders until you pass `markers`. (On the bundled campus
basemap specifically — §3, no `basemap` prop — omitting `markers` shows its business
listings instead; pass `markers={[]}` there if you want it empty.)

```jsx
const stops = [
  { id: 'a', lng: -0.1276, lat: 51.5072, label: 'Trafalgar Square', category: 'Landmark' },
  { id: 'b', lng: -0.1419, lat: 51.5014, label: 'Buckingham Palace', category: 'Landmark' },
];

<MapCanvas
  basemap="/map.geojson"
  markers={stops}
  activeMarkerId={selectedId}
  onMarkerClick={(m) => setSelectedId(m.id)}
/>
```

`id` / `lng` / `lat` (or `longitude`/`latitude`) / `label` / `category` are recognized;
anything else you put on a marker comes back as `m.meta` on click, unchanged. `category`
drives pin colour and glyph, and markers cluster automatically below zoom 14 — pass
`clustering={false}` to disable that.

## 6. Distance and time

Two tiers — pick based on whether you have road geometry available.

**Straight-line, zero setup:**

```js
import { estimateTravel, formatDistance, formatDuration } from 'tec-mapkit';

const { distanceMeters, durationSeconds } = estimateTravel(from, to, { mode: 'driving' });
formatDistance(distanceMeters);   // "2.1 km"
formatDuration(durationSeconds);  // "5 min"
```

`mode` is `'walking' | 'cycling' | 'driving' | 'transit'` — a flat assumed speed. This is
a straight line, not a route.

**Real path-finding along the road network:**

`roadNetwork` needs an already-parsed GeoJSON object, not a URL — fetch it yourself
(same pattern as the `zones` prop):

```jsx
const [roads, setRoads] = useState(null);
useEffect(() => {
  fetch('/map.geojson').then(r => r.json()).then(setRoads);
}, []);

<MapCanvas basemap="/map.geojson" roadNetwork={roads} onReady={setEngine} />
```

```js
const result = engine.route(from, to);
// { distanceMeters, durationSeconds, path, snappedFrom, snappedTo }
```

This builds a graph from `highway`-tagged roads and runs Dijkstra weighted by estimated
travel time per road class — it will correctly prefer a longer path on a fast road over
a shorter one down a footway, when that's actually quicker. Get `engine` from
`<MapCanvas onReady={setEngine}>`. `engine.route()` **throws** if `roadNetwork` wasn't
set, rather than silently falling back to a straight line — call `estimateTravel()`
yourself if you want that fallback behavior.

Building the graph has a real cost on a large extract (roughly half a second on a
23,000-feature file) — it's built once on first use and cached, not rebuilt per query.

## 7. Attribution (read this if you're using OSM data)

A small "© OpenStreetMap contributors" credit appears on the map by default, including on
the bundled campus basemap — it's a real OSM extract. This isn't cosmetic — OpenStreetMap's
ODbL license requires attribution when its data is redistributed, and serving it through
your app counts. Leave it as-is unless your basemap genuinely isn't OSM-derived, in which
case `attribution={false}` turns it off explicitly.

## 8. Troubleshooting

| Symptom | Cause |
|---|---|
| Map area is blank / 0px tall | Parent container has no height — see §3. Check the console; the engine names the size it measured. |
| Controls and attribution stack below the map | MapLibre's stylesheet isn't loaded and something is suppressing the fallback — import `maplibre-gl/dist/maplibre-gl.css` (§2) |
| Build error: can't resolve `maplibre-gl` | It's a peer dependency your bundler still has to resolve — `npm install maplibre-gl` (§2) |
| Coloured zones you didn't ask for | That's the bundled campus districts. `districts={false}`, or pass your own `zones`. |
| Pins you didn't ask for | That's the bundled campus businesses. `businesses={false}`, or pass your own `markers`. |
| Console: `missing required property "version"` | CSS object was passed to `mapStyle` instead of `style`. `style` = wrapper CSS, `mapStyle` = the MapLibre style. |
| 403 on the style/basemap request | Your domain isn't on the key's allowed-origins list (hosted-server path only) — ask whoever issued the key to add it |
| `route()` throws | `roadNetwork` wasn't set on `<MapCanvas>` / `setRoadNetwork()` wasn't called |
| Markers don't appear | `markers` is empty by default — confirm you're actually passing an array |

## 9. Reference

- Full API (imperative core, all `MapEngine` methods, theming, events): see `README.md`
  in the package, or `node_modules/tec-mapkit/README.md` after install.
- TypeScript types ship in the package — no `@types/` package needed.
- License: MIT. Map data you point it at carries its own license (OpenStreetMap
  extracts are ODbL — see §7).
