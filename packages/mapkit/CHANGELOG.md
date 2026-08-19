# Changelog

## 3.0.0

**Breaking: a licence key is now required.** Every version up to and including
2.0.0 rendered the full map with no key. From 3.0.0 the map renders nothing and
downloads no data without one — there is no free tier and no degraded mode.

Upgrading from 2.x is a one-line change plus a key:

```jsx
- <MapCanvas directions />
+ <MapCanvas apiKey={process.env.MAPKIT_KEY} directions />
```

Run `npx tec-mapkit doctor` to check an install and a key before you wire
anything up.

### Added

- **Licence keys.** ECDSA P-256 signed tokens carrying customer, licensed
  domains and expiry, verified in the browser via WebCrypto with no call home.
  Keys cannot be forged, extended or re-domained without breaking their
  signature. `verifyLicense()` is exported so a build can fail early.
- **Trek trails.** Trail routes with difficulty and a length measured from the
  geometry at build time. `getTrails()`, `showTrail()`, `setTrailsVisible()`,
  and a `trail:click` event.
- **Geofenced side-quests.** Points with a radius that activate when the device
  enters them. `startQuests()`, `updatePosition()`, `getQuests()`,
  `resetQuests()`, and `quest:enter` / `quest:leave` events. Entering uses the
  radius; leaving needs 25% beyond it, so a GPS fix wandering at the boundary
  doesn't flap the state.
- **Info card.** Selecting a listing, trail or quest opens a card with its
  details. Listings carry a partner call-to-action driven by category —
  rentals book through Rentie, kitchens order through Owlit. `partnerAction()`
  and `DEFAULT_PARTNERS` are exported for overriding.
- **Directions panel.** Travel modes, use-my-location, drop-a-pin endpoints,
  swap, and a collapsible surface.
- **`vale` palette**, now the default: valley shadow, moss, mist and brass.
  `midnight`, `slate` and `daylight` remain.
- **`npx tec-mapkit doctor`** — checks the install, peer dependencies and a
  licence key, and explains anything wrong.
- **Visible setup diagnostics.** A container with no height, a missing
  `maplibre-gl`, or a bad key now render an explanation instead of a blank
  rectangle.

### Changed

- **The map is ~15x smaller.** The basemap was the entire Doon Valley; it is
  now clipped to ~11 x 11 km around campus and simplified. 5,088 KB → 331 KB
  (52 KB gzipped), 185,565 vertices → 9,414. Default zoom is 14 (was 11.5) and
  `maxBounds` is derived from the clip, so the camera cannot reach unmapped
  ground.
- Pin colours come from a curated palette rather than a hash across the whole
  hue wheel, which produced a rainbow that fought the basemap.
- `gen-overlays.mjs` rejects data outside the mapped area, and warns about
  entries marked `"demo": true`.

### Fixed

- **Simplification no longer breaks routing.** Douglas-Peucker was deleting the
  shared vertices where side streets meet main roads, silently severing
  intersections: the map drew every road, nothing errored, and routing just
  returned `null`. It shattered the network into 993 components (largest 659 of
  5,559 nodes). Simplification now holds shared vertices in place — 29
  components, largest covering ~75%.
- `<MapCanvas>`'s `style` prop (the wrapper's CSS) is no longer stripped by the
  data-option guard, which had been deleting consumers' positioning CSS.

## 2.0.0

Locked the API to the shipped map: `basemap`, `zones`, `markers`,
`roadNetwork` and `mapStyle` are no longer accepted. Added road-network
directions and the `tec-mapkit/authoring` internal entry point.

## 1.x

Initial releases: campus basemap, districts, business listings, clustering,
palettes and routing helpers.
