/**
 * Issue a licence key for a customer.
 *
 *   node scripts/issue-key.mjs --customer "Acme Ltd" --domains acme.com,www.acme.com --months 12
 *   node scripts/issue-key.mjs -c "Trial" -d example.com --days 14 --test
 *
 * Requires `.license-key.json` from gen-keypair.mjs. That file is the entire
 * security of the scheme — anyone holding it can mint unlimited keys.
 *
 * Keys are self-contained: the package verifies them offline, with no call
 * home. The flip side is that an issued key cannot be revoked before its
 * expiry, so prefer yearly keys over perpetual ones.
 */
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const flag = (long, short) => {
  const i = args.findIndex(a => a === `--${long}` || a === `-${short}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const has = (long) => args.includes(`--${long}`);

const customer = flag('customer', 'c');
const domainsRaw = flag('domains', 'd');
const months = Number(flag('months', 'm') ?? 0);
const days = Number(flag('days', 'D') ?? 0);
const isTest = has('test');

if (!customer) {
  console.error(
    'Usage: node scripts/issue-key.mjs --customer "Name" --domains a.com,b.com [--months 12 | --days 14] [--test]\n\n' +
    '  --domains  Comma-separated. Subdomains are included automatically.\n' +
    '             Omit to issue a key valid on any domain (avoid for real customers).\n' +
    '  --months / --days  Validity. Omit for a non-expiring key (avoid — it can never be revoked).\n' +
    '  --test     Issues an mk_test_ key instead of mk_live_.',
  );
  process.exit(1);
}

let secret;
try {
  secret = JSON.parse(await readFile(resolve(root, '.license-key.json'), 'utf8'));
} catch {
  console.error('No .license-key.json found. Run `node scripts/gen-keypair.mjs` first.');
  process.exit(1);
}

const domains = domainsRaw ? domainsRaw.split(',').map(s => s.trim()).filter(Boolean) : [];

let exp = null;
if (months > 0 || days > 0) {
  const d = new Date();
  if (months > 0) d.setMonth(d.getMonth() + months);
  if (days > 0) d.setDate(d.getDate() + days);
  exp = Math.floor(d.getTime() / 1000);
}

// Short keys read better in a dashboard and travel better in a config file,
// so claims use single-letter names — they are internal to this format.
const claims = { c: customer, d: domains, p: isTest ? 'test' : 'pro' };
if (exp) claims.exp = exp;

const privateKey = await crypto.subtle.importKey(
  'pkcs8',
  Buffer.from(secret.privateKey, 'base64'),
  { name: 'ECDSA', namedCurve: 'P-256' },
  false,
  ['sign'],
);

const payloadBytes = new TextEncoder().encode(JSON.stringify(claims));
const signature = await crypto.subtle.sign(
  { name: 'ECDSA', hash: 'SHA-256' },
  privateKey,
  payloadBytes,
);

const b64url = (bytes) =>
  Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const key = `${isTest ? 'mk_test_' : 'mk_live_'}${b64url(payloadBytes)}.${b64url(new Uint8Array(signature))}`;

console.log(`\ncustomer : ${customer}`);
console.log(`domains  : ${domains.length ? domains.join(', ') : 'ANY (unrestricted)'}`);
console.log(`expires  : ${exp ? new Date(exp * 1000).toISOString().slice(0, 10) : 'never (cannot be revoked)'}`);
console.log(`\n${key}\n`);
