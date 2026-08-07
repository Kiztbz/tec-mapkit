/**
 * Build tec-mapkit for publishing.
 *
 * Uses the esbuild that already ships with Vite, so the package needs no
 * build-time dependencies of its own. Emits ESM + CJS for both entry points
 * and copies the hand-written type declarations.
 *
 *   node build.mjs
 */
import { build } from 'esbuild';
import { rm, mkdir, cp } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const out = resolve(root, 'dist');

const external = ['react', 'react-dom', 'maplibre-gl'];

const entries = [
  { in: 'src/index.js', name: 'index' },
  { in: 'src/react/index.js', name: 'react' },
  { in: 'src/campus.js', name: 'campus' },
  // Internal, for packages/admin only — see src/authoring.js.
  { in: 'src/authoring.js', name: 'authoring' },
];

/**
 * Keep `import('./campus.js')` out of the bundles that merely *fall back* to it.
 *
 * The campus geometry is ~5 MB — an unreasonable thing to inline into every
 * build of a library most consumers point at their own basemap. `campus` is
 * emitted as its own entry instead, and the dynamic import in engine.js is
 * rewritten to reference that sibling file so bundlers hand it to a lazy
 * chunk. The suffix differs per format, hence the plugin rather than a plain
 * `external` entry.
 *
 * Scoped to dynamic imports so the `campus` entry itself, which resolves the
 * same path statically, still bundles its data normally.
 */
const externalCampusChunk = (ext) => ({
  name: 'external-campus-chunk',
  setup(b) {
    b.onResolve({ filter: /(^|\/)campus\.js$/ }, (args) =>
      (args.kind === 'dynamic-import' ? { path: `./campus.${ext}`, external: true } : null));
  },
});

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const entry of entries) {
  for (const format of ['esm', 'cjs']) {
    const ext = format === 'esm' ? 'js' : 'cjs';
    await build({
      entryPoints: [resolve(root, entry.in)],
      outfile: resolve(out, `${entry.name}.${ext}`),
      bundle: true,
      format,
      platform: 'browser',
      target: ['es2020', 'chrome90', 'firefox90', 'safari15'],
      jsx: 'automatic',
      loader: { '.js': 'jsx', '.jsx': 'jsx' },
      external,
      plugins: [externalCampusChunk(ext)],
      sourcemap: true,
      legalComments: 'none',
    });
  }
}

await cp(resolve(root, 'types'), out, { recursive: true });

console.log('built -> dist/{index,react,campus,authoring}.{js,cjs} + .d.ts');
