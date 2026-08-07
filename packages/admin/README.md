# tec-mapkit admin

A local-only tool for drawing districts and placing businesses on the campus
map. **Not shipped as a service** — there's no deployment target, no auth, no
production build. What it produces is data: editing here writes straight to
`packages/mapkit/data/{districts,businesses}.json`, which
`gen-overlays.mjs` turns into the bundle the library actually ships. See that
script's docstring in `packages/mapkit/scripts/` for the full pipeline.

```bash
npm run build --workspace tec-mapkit   # from the repo root — see below
npm run admin                          # from the repo root
```

## Why this can't become a live service by accident

- `configureServer` in `vite.config.js` — the middleware that writes to disk —
  is a dev-server-only Vite hook. `vite build` never executes it; there's no
  code path that reaches it outside `vite dev`.
- `package.json`'s `build` script deliberately fails instead of producing
  output, so it can't be wired into a deploy pipeline even by mistake.
- Nothing here is referenced by `vercel.json` or any other deploy config.

No auth, because none of that is needed for a tool one person runs on their
own machine against their own filesystem.

## Workflow

1. `npm run admin` from the repo root.
2. **Districts** tab → **+ New district** → click the map to place points
   (3 minimum) → **Finish** → fill in name/color/accent/description → Save.
   Editing an existing district lets you change its metadata, not reshape its
   polygon — redrawing a district means deleting it and drawing it again.
3. **Businesses** tab → **+ New business** → click the map once to place the
   pin → fill in the form → Save. Click an existing pin on the map, or *Edit*
   in the list, to update one — including nudging its lng/lat by hand.
4. Every Save/Delete writes the whole updated file immediately — there's no
   separate "publish" step here, just the file on disk.
5. When you're done editing, regenerate the shipped bundle and review the
   diff before committing:
   ```bash
   node scripts/gen-overlays.mjs   # from packages/mapkit
   ```
   This is a deliberate, separate step — same as `gen-basemap.mjs` for the
   OSM-derived roads/landuse layer — so a bundle never ships without a human
   looking at what changed.

## What this doesn't do (yet)

- **No polygon reshaping.** Editing a district changes its name and colors,
  not its boundary. Getting a shape wrong means delete-and-redraw, not
  drag-a-vertex.
- **No undo.** Delete asks for confirmation and nothing else; the safety net
  is that `data/*.json` is a tracked file, so `git diff` / `git checkout`
  recovers anything committed.
- **No concurrent editing.** Whole-file replace on every save — two people
  editing at once will clobber each other. Built for one person at a time.

## Setup quirks specific to this workspace

Same two Vite settings as `site/vite.config.js`, for the same reason
(`tec-mapkit` resolves through a workspace symlink here too):
`resolve.preserveSymlinks` and `optimizeDeps.exclude: ['tec-mapkit']`. See
that file's comments for the full explanation.
