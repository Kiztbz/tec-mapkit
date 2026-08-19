import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const root = dirname(fileURLToPath(import.meta.url));

// The two files this tool exists to edit — the source of truth gen-overlays.mjs
// (in packages/mapkit) reads to build what the library actually ships. See
// that script's docstring for the full pipeline this is one end of.
const DATA_DIR = resolve(root, '../mapkit/data');
const FILES = {
  districts: resolve(DATA_DIR, 'districts.json'),
  businesses: resolve(DATA_DIR, 'businesses.json'),
};

/**
 * Dev-only save-to-disk endpoints. This is the entire reason this tool isn't
 * "shipped as a service" — there's no runtime, no auth, no deployment target;
 * it's a `configureServer` hook, which Vite only ever runs under `vite dev`.
 * `vite build` doesn't execute this file's plugin bodies at request time, so
 * there's no code path that could ship this into a production bundle even by
 * accident — see package.json's `build` script for the other half of that
 * guarantee.
 *
 * Whole-file replace on every save, not a partial/patch update: simplest to
 * reason about, and safe for a tool with exactly one person using it at a
 * time, which is the only scenario this was built for.
 */
function diskWritePlugin() {
  return {
    name: 'tec-mapkit-admin-disk-write',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const match = /^\/api\/(districts|businesses)$/.exec(req.url ?? '');
        if (!match) return next();
        const key = match[1];
        const path = FILES[key];

        if (req.method === 'GET') {
          try {
            res.setHeader('content-type', 'application/json');
            res.end(await readFile(path, 'utf8'));
          } catch (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: String(err.message) }));
          }
          return;
        }

        if (req.method === 'PUT') {
          let body = '';
          req.on('data', (chunk) => { body += chunk; });
          req.on('end', async () => {
            try {
              // Parse-then-stringify rather than writing the raw body: rejects
              // malformed JSON before it touches disk, and normalises
              // formatting so every save produces a clean, diffable file.
              const parsed = JSON.parse(body);
              await writeFile(path, JSON.stringify(parsed, null, 2) + '\n');
              res.setHeader('content-type', 'application/json');
              res.end(JSON.stringify({ ok: true }));
            } catch (err) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: String(err.message) }));
            }
          });
          return;
        }

        res.statusCode = 405;
        res.end('Method not allowed');
      });
    },
  };
}

/**
 * Sign a short-lived licence key for this dev session.
 *
 * The map refuses to render without a valid key, and this tool is no
 * exception — the gate is in `engine.mount()`, which every entry point goes
 * through, so there is deliberately no internal bypass to maintain (a bypass
 * would also be a hole, since `tec-mapkit/authoring` is published).
 *
 * Rather than commit a key, the dev server mints one at startup from the
 * signing key on this machine. Anyone holding `.license-key.json` is the
 * issuer and can already mint keys; anyone without it can't run the admin
 * tool at all, which is correct — it's the tool that authors the product's
 * data. Keys last a day so a stale one can't leak anywhere useful.
 */
async function devLicensePlugin() {
  const b64url = (bytes) =>
    Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  let key = '';
  try {
    const secret = JSON.parse(await readFile(resolve(root, '../mapkit/.license-key.json'), 'utf8'));
    const privateKey = await crypto.subtle.importKey(
      'pkcs8', Buffer.from(secret.privateKey, 'base64'),
      { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'],
    );
    const claims = {
      c: 'tec-mapkit admin (dev)',
      d: [],
      p: 'internal',
      exp: Math.floor(Date.now() / 1000) + 86400,
    };
    const bytes = new TextEncoder().encode(JSON.stringify(claims));
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, bytes);
    key = `mk_live_${b64url(bytes)}.${b64url(new Uint8Array(sig))}`;
  } catch {
    console.warn(
      '\n[admin] No signing key found at packages/mapkit/.license-key.json, so the map '
      + 'will refuse to render.\n        Run: cd packages/mapkit && node scripts/gen-keypair.mjs\n',
    );
  }

  return {
    name: 'tec-mapkit-admin-dev-license',
    config: () => ({ define: { __MAPKIT_DEV_KEY__: JSON.stringify(key) } }),
  };
}

export default defineConfig(async () => ({
  plugins: [react(), diskWritePlugin(), await devLicensePlugin()],
  resolve: {
    // Same reason as site/vite.config.js: tec-mapkit is a workspace symlink,
    // and without this Vite resolves it to its real path and tries to apply
    // React Fast Refresh to the library's own built output.
    preserveSymlinks: true,
  },
  optimizeDeps: {
    // Same reason as site/vite.config.js: without this, edits to
    // packages/mapkit/dist never reach the browser until the dep cache is
    // cleared by hand.
    exclude: ['tec-mapkit'],
  },
  server: {
    port: Number(process.env.PORT) || 5174,
  },
}));
