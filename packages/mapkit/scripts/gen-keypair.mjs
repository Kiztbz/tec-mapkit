/**
 * Generate the licence signing keypair. **Run once, ever.**
 *
 *   node scripts/gen-keypair.mjs
 *
 * Writes the private key to `.license-key.json` (gitignored, never published)
 * and prints the public key to paste into `LICENSE_PUBLIC_KEY` in
 * src/license.js.
 *
 * Running this again mints a *different* keypair, which invalidates every key
 * already issued to every customer — so it refuses to overwrite an existing
 * private key unless you pass --force and mean it.
 */
import { writeFile, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const privatePath = resolve(root, '.license-key.json');
const force = process.argv.includes('--force');

try {
  await readFile(privatePath, 'utf8');
  if (!force) {
    console.error(
      `Refusing to overwrite ${privatePath}\n\n` +
      'A signing key already exists. Generating a new one invalidates EVERY key\n' +
      'ever issued to every customer — every paying integration would break at once.\n' +
      'If that is genuinely what you want, re-run with --force.',
    );
    process.exit(1);
  }
} catch {
  // No existing key — the normal first-run path.
}

const pair = await crypto.subtle.generateKey(
  { name: 'ECDSA', namedCurve: 'P-256' },
  true,
  ['sign', 'verify'],
);

const b64 = (buf) => Buffer.from(new Uint8Array(buf)).toString('base64');
const publicKey = b64(await crypto.subtle.exportKey('spki', pair.publicKey));
const privateKey = b64(await crypto.subtle.exportKey('pkcs8', pair.privateKey));

await writeFile(
  privatePath,
  `${JSON.stringify({ privateKey, publicKey, created: new Date().toISOString() }, null, 2)}\n`,
  { mode: 0o600 },
);

console.log('Private key written to .license-key.json (gitignored — back it up somewhere safe).');
console.log('\nPaste this into LICENSE_PUBLIC_KEY in src/license.js:\n');
console.log(`  '${publicKey}';\n`);
