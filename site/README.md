# tec-mapkit site

The package's public site — and a reference implementation, since it consumes
`tec-mapkit` the way any other project would: a declared dependency, imports
from `tec-mapkit/react`, no reach into `packages/mapkit/src`.

Run everything from the repo root:

```bash
npm install       # installs both workspaces
npm run build     # build the library — the site imports its dist/ output
npm run dev       # start this site
```

## How it's wired

The repo root is a private npm workspace root listing `packages/mapkit` and
`site`. This package declares an ordinary dependency:

```json
"dependencies": { "tec-mapkit": "^1.1.0" }
```

npm resolves that to the local workspace and symlinks it into the root
`node_modules`, so imports go through the package's real `exports` map and its
built `dist/` output — the same resolution a published install gets.

**The library's `dist/` has to exist and be current.** It's gitignored, so a
fresh clone has none until you build. If you've just edited
`packages/mapkit/src`, rebuild before the change reaches the browser:

```bash
npm run build     # from the repo root
```

There's no watch mode linking the two — deliberately. A consumer's bundler
never watches `node_modules/tec-mapkit/dist` for changes, so wiring that up
here would solve a problem specific to this repo rather than to using the
package.

## Vite config specific to this setup

`vite.config.js` carries two settings a normal consumer would never need, both
consequences of the library being a live workspace rather than an installed
copy:

- **`resolve.preserveSymlinks: true`** — otherwise Vite resolves the workspace
  symlink to `packages/mapkit`, decides that's project source, and tries to
  apply React Fast Refresh to `dist/react.js`. The `useMapEngine` hook export
  is "incompatible" with Fast Refresh, so Vite invalidates the module on every
  HMR tick, remounting the whole tree — including the map — in a loop that
  never lets it finish mounting.
- **`optimizeDeps.exclude: ['tec-mapkit']`** — otherwise Vite pre-bundles the
  package into `.vite/deps` at server startup and keeps serving that frozen
  copy, so library rebuilds never reach the browser.

If the map is ever stuck on "mounting…" after a library change, this is almost
always why: `npm run build` from the root, then a hard reload.

## What the live demo shows

`src/components/LiveDemo.jsx` renders `<MapCanvas markers={...} clustering={false} />`
with no `basemap` — the bundled campus basemap and its four zones load exactly
as they would in any project that installed the package and rendered
`<MapCanvas />` with nothing configured. Note what it does *not* import:
`maplibre-gl`. The engine imports the peer dependency itself, so the page
exercises the same zero-setup path the install instructions promise.

`clustering` is off only because five demonstration pins spread across a
valley would collapse into a single cluster circle at the campus's default
zoom of 11.5 — clustering keeps individual pins hidden below zoom 14 — leaving
a first-time visitor nothing to click. It says nothing about whether
clustering works; the library's own suite covers that.

## Deploying

`npm run build:site` from the root outputs a static `site/dist/`. The repo's
`vercel.json` builds the library first and then this site, and serves
`site/dist` — so a Vercel project pointed at the repo root needs no extra
configuration.
