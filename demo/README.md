# tec-mapkit demo

The package's public site — and a reference implementation, since it consumes
`tec-mapkit` the same way any other project would: a normal `npm install`,
imports from `tec-mapkit/react`, no special access to the library's source.

```bash
npm --prefix .. run build   # build the library first — see below
npm install                 # from inside this folder
npm run dev
```

## How it's wired

```json
"dependencies": { "tec-mapkit": "file:.." }
```

That's a real npm dependency declaration pointing at the parent directory
instead of a registry version — everything downstream of it (`import { MapCanvas }
from 'tec-mapkit/react'`, the `exports` map, the built `dist/` output) behaves
exactly like a published install. `npm install` resolves `file:..` to a
symlink, so this demo is always running against whatever is currently in
`../dist` — **which means `../dist` has to exist and be current.** If you've
just edited the library's `src/`, rebuild it first:

```bash
npm --prefix .. run build
```

There's no watch mode wiring the two together — this is a deliberate choice,
not a missing feature. A real consumer's bundler never needs to watch
`node_modules/tec-mapkit/dist` for changes, so making that work here would be
solving a problem specific to developing inside this monorepo, not to using
the package.

## Vite config specific to this setup

`vite.config.js` has two settings a normal consumer's Vite config would never
need:

- **`resolve.preserveSymlinks: true`** — without it, Vite resolves the
  `file:..` symlink to its real path (outside `node_modules` from Vite's
  point of view) and starts treating `dist/react.js` as project source,
  trying to apply the React Fast Refresh transform to it. That transform
  finds the `useMapEngine` hook export "incompatible" with Fast Refresh and
  invalidates the module on every HMR tick — which remounts the whole tree,
  including the map, in a loop that never lets it finish mounting.
- **`optimizeDeps.exclude: ['tec-mapkit']`** — without it, Vite pre-bundles
  the package into `.vite/deps` once at server startup and keeps serving that
  frozen copy. A real npm install never has its `node_modules` rebuilt out
  from under it mid-session, so this staleness only ever shows up here, where
  `../dist` genuinely does change while the dev server is running.

If the map ever appears stuck on "mounting…" after you've changed the
library's source, this is almost always why: `npm --prefix .. run build`,
then a hard reload (not just HMR).

## What the live demo actually shows

`src/components/LiveDemo.jsx` renders `<MapCanvas markers={...} clustering={false} />`
with no `basemap` — the bundled TEC campus basemap and its four zones load the
same way they would in any project that installed the package and rendered
`<MapCanvas />` with nothing configured. `clustering` is turned off only
because five demonstration pins spread across a whole valley would otherwise
collapse into a single cluster circle at the campus's default zoom (11.5) —
clustering's minimum zoom for individual pins is 14 — which would leave a
first-time visitor with nothing to click. It has nothing to do with whether
clustering itself works; that's exercised by the library's own test suite.

`maplibregl` is passed to `<MapCanvas>` explicitly, rather than left to the
library's own auto-import. That's also specific to this demo living *inside*
the library's own repo: the library's `import('maplibre-gl')` resolves
relative to its real path, one level *up* from this demo's `node_modules` —
the inverse of a real install, where the library and `maplibre-gl` sit as
siblings under the same `node_modules`. See the comment above the import in
`LiveDemo.jsx`.

## Deploying

`npm run build` outputs a static `dist/` — deployable anywhere that serves
static files (Vercel, Netlify, GitHub Pages). The repo's current
`vercel.json` still points at `../site` (the earlier vanilla-JS landing
page); switching production over to this app means pointing that config here
instead, which is a separate, deliberate step.
