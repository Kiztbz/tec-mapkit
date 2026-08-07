# tec-mapkit — monorepo

Three things live here: the published library, the site that advertises it,
and a local-only tool for authoring the campus data it ships with.

```
tec-mapkit/
├── packages/
│   ├── mapkit/     the npm package — published as `tec-mapkit`
│   └── admin/      local-only: draws districts, places businesses
└── site/           the public site, a React app that installs that package
```

The library/site split is the point. `site/` depends on `tec-mapkit` as an
ordinary dependency and imports from `tec-mapkit/react` — it has no access to
`packages/mapkit/src`. So the site is also the integration test: if it
renders, a real consumer's install works the same way.

`packages/admin` is different in kind: it's not shipped anywhere, to anyone.
It's how the districts and businesses baked into the campus basemap get
authored — a map you click on, that writes what you draw straight to
`packages/mapkit/data/*.json`. See [packages/admin/README.md](packages/admin/README.md)
for the full workflow and why it can't accidentally become a live service.

**Looking for the library's documentation?** It's in
[packages/mapkit/README.md](packages/mapkit/README.md) — API, theming,
routing, marker options. [packages/mapkit/INSTALL.md](packages/mapkit/INSTALL.md)
is the step-by-step guide for adding it to your own project.

## Working in this repo

npm workspaces, so install once at the root:

```bash
npm install
```

| command | what it does |
|---|---|
| `npm run build` | build the library into `packages/mapkit/dist` |
| `npm test` | the library's test suites (core, routing, campus) |
| `npm run dev` | run the site locally |
| `npm run build:site` | build the site into `site/dist` |
| `npm run admin` | run the districts/businesses authoring tool locally |

`dist/` is gitignored in both workspaces, and the site imports the library's
**built** output — so **`npm run build` before `npm run dev`** on a fresh
clone, and again after editing `packages/mapkit/src`. There's no watch mode
wiring the two together; see [site/README.md](site/README.md) for why, and for
the two Vite settings this arrangement needs.

## Publishing

Only `packages/mapkit` is publishable — the root and `site/` are both
`private`. From `packages/mapkit/`:

```bash
npm publish
```

`prepublishOnly` runs the tests and a fresh build first. The tarball ships
`dist/`, `README.md` and `LICENSE` only.

## Deploying the site

`vercel.json` at the root builds the library, then the site, and serves
`site/dist`. A Vercel project pointed at the repo root needs no further
configuration.

## Other documents

- [MIGRATION.md](MIGRATION.md) — the one-time procedure for splitting this
  library out of the TEC monorepo. Historical; the split has happened.
- [OWLIT_INTEGRATION_PROMPT.md](OWLIT_INTEGRATION_PROMPT.md) — a ready-made
  prompt for adding tec-mapkit to the Owlit codebase.

MIT — see [LICENSE](LICENSE).
