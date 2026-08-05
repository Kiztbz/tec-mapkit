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
];

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const entry of entries) {
  for (const format of ['esm', 'cjs']) {
    await build({
      entryPoints: [resolve(root, entry.in)],
      outfile: resolve(out, `${entry.name}.${format === 'esm' ? 'js' : 'cjs'}`),
      bundle: true,
      format,
      platform: 'browser',
      target: ['es2020', 'chrome90', 'firefox90', 'safari15'],
      jsx: 'automatic',
      loader: { '.js': 'jsx', '.jsx': 'jsx' },
      external,
      sourcemap: true,
      legalComments: 'none',
    });
  }
}

await cp(resolve(root, 'types'), out, { recursive: true });

console.log('built -> dist/{index,react}.{js,cjs} + .d.ts');
