# Splitting `tec-mapkit` out of TEC

Everything in this directory is a self-contained, publish-ready copy of the
library plus a landing site. This document is what you follow to actually move
it into its own GitHub repo, deploy the site to Vercel, and clean up TEC so it
consumes the library from public npm like any other project would.

Do the steps in order — Phase 2 (TEC cleanup) depends on the library repo
existing first.

---

## Phase 1 — Create the new repo (5 min)

1. On GitHub, create a new empty repository named **`tec-mapkit`**
   ([github.com/new](https://github.com/new)).
   - Owner: `Kiztbz`
   - Description: "Embeddable dark vector map for the web — MIT-licensed, own your data"
   - **Do not** initialize with a README, license, or .gitignore — this
     directory already has them and the initial commit will conflict otherwise.

2. Move this staging directory into place as the working copy:

   ```bash
   # Anywhere sensible — sibling to TEC works
   mv "C:/Users/pragy/AppData/Local/Temp/claude/D--Projects-Personal-TEC/b6a11cff-1ada-42a6-934e-df0e0be5728e/scratchpad/tec-mapkit-repo" \
      "D:/Projects/Personal/tec-mapkit"

   cd "D:/Projects/Personal/tec-mapkit"
   ```

3. Initialize and push:

   ```bash
   git init
   git branch -M main
   git add .
   git commit -m "Initial commit: extract from TEC monorepo, add landing site"
   git remote add origin https://github.com/Kiztbz/tec-mapkit.git
   git push -u origin main
   ```

That's it — the library is now its own repo. The npm package (`tec-mapkit@1.0.0`,
already published) doesn't change; only where the source lives.

---

## Phase 2 — Deploy the site to Vercel (5 min)

The `site/` subdirectory is a static site with no build step — just HTML, CSS,
one small JS file, and a synthetic demo basemap. `vercel.json` is already
configured to serve it correctly from the repo root.

1. [vercel.com/new](https://vercel.com/new) → **Import Git Repository** →
   pick `Kiztbz/tec-mapkit`.
2. On the "Configure Project" screen: **leave everything as-is**. The
   `vercel.json` at the repo root already tells Vercel:
   - No install command (nothing to build)
   - No build command
   - Output directory: `site`
3. Click **Deploy**.

Vercel gives you a URL like `tec-mapkit.vercel.app` immediately. Every push to
`main` redeploys automatically; every branch gets its own preview URL.

**Custom domain (optional, whenever you want it):** In the Vercel project's
**Domains** settings, add `tec-mapkit.dev` (or whichever you buy) and follow
the DNS instructions. No code changes needed.

---

## Phase 3 — Clean up TEC (10 min)

TEC still has `packages/mapkit/` from before the split. It also imports the
library through the workspace alias in `vite.config.js`. Now that the library
lives on public npm, TEC should install it like any external dependency —
that's what "separate library" actually means end-to-end.

Do this **after** confirming Phase 1 pushed successfully, so if anything goes
wrong you can just re-clone the new repo.

### 3a. Update TEC's root `package.json`

```jsonc
// D:/Projects/Personal/TEC/package.json

{
  "name": "react-javascript",
  // remove:
- "workspaces": [
-   "packages/*"
- ],
  "dependencies": {
    // add:
+   "tec-mapkit": "^1.0.0",
+   "maplibre-gl": "^4.7.1",
    "@chakra-ui/react": "...",
    // ...rest unchanged
  }
}
```

Note: `packages/mapkit-server/` still exists inside TEC. If you keep that in
TEC, it also needs to install `tec-mapkit` from npm rather than from the
workspace — but it declared `"tec-mapkit": "0.1.0"` in its own dependencies,
which will now resolve to the npm version cleanly once the workspace alias
is gone. Just re-run `npm install` after removing the workspaces field.

Alternatively, if you want to split `tec-mapkit-server` into its own repo
too — same process as this migration, in a follow-up.

### 3b. Remove the workspace alias in `vite.config.js`

```jsx
// D:/Projects/Personal/TEC/vite.config.js
// Delete this whole block — the npm-installed tec-mapkit resolves via
// node_modules like any other package.

- resolve: {
-   alias: [
-     { find: 'tec-mapkit/react',
-       replacement: fileURLToPath(new URL('./packages/mapkit/src/react/index.js', import.meta.url)) },
-     { find: 'tec-mapkit',
-       replacement: fileURLToPath(new URL('./packages/mapkit/src/index.js', import.meta.url)) },
-   ],
- },
```

### 3c. Delete `packages/mapkit/`

```bash
cd D:/Projects/Personal/TEC
rm -rf packages/mapkit
```

`src/components/Map.jsx` already imports from `'tec-mapkit/react'` — no code
change needed there.

### 3d. Reinstall and verify

```bash
cd D:/Projects/Personal/TEC
rm -rf node_modules package-lock.json
npm install
npm run build          # should succeed
npm run dev            # open the app, click /map, confirm the map loads
```

If `npm run build` succeeds and `/map` renders, Phase 3 is done.

---

## Later, when you push updates

The library and TEC are now decoupled. To ship a library change:

```bash
cd D:/Projects/Personal/tec-mapkit
# edit source
npm test               # 59 tests
npm version patch      # bumps 1.0.0 → 1.0.1, commits, tags
npm publish            # OTP prompt in the terminal
git push --follow-tags # push commit + tag to GitHub, triggers Vercel redeploy
```

Then in TEC (or Owlit, or anywhere else consuming it):

```bash
npm install tec-mapkit@latest
```

No coordination between repos required.

---

## What's in this directory

```
tec-mapkit/
├── src/                       library source (framework-agnostic core + React binding)
├── types/                     hand-written TypeScript declarations
├── test/                      59 tests (core + routing)
├── site/                      landing page — deployed to Vercel
│   ├── index.html             hero, live demo, features, quickstart
│   ├── styles.css             dark theme with magenta/aqua accents
│   ├── demo.js                loads tec-mapkit from esm.sh, click-to-route interaction
│   ├── demo-basemap.geojson   12KB synthetic city grid — not OSM, no attribution needed
│   ├── gen-basemap.mjs        regenerate the demo geometry if you want to tweak it
│   └── serve.mjs              local static server for previewing: `node serve.mjs`
├── build.mjs                  library build script (esbuild + type copy)
├── package.json               name: tec-mapkit, version: 1.0.0, MIT
├── LICENSE                    MIT, copyright Kiztbz
├── README.md                  install, API, remote server, attribution — for GitHub + npm
├── INSTALL.md                 standalone install doc for consumers
├── OWLIT_INTEGRATION_PROMPT.md  copy-paste prompt for Owlit's coding agent
├── vercel.json                site deploy config (no build, serve site/ directly)
└── .gitignore                 node_modules, dist, .npmrc
```

## Preview the site locally before pushing

```bash
cd tec-mapkit/site
node serve.mjs
# then open http://localhost:5178 in a browser
```

The site is static — Vercel serves it exactly as-is, no build step.
