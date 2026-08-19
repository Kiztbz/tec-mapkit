/**
 * node test/license.test.mjs
 *
 * Licence verification. This is the paywall, so the failure modes matter more
 * than the happy path: a forged key must never verify, an expired one must
 * stop working, and a key lifted from one customer's bundle must not work on
 * someone else's domain.
 */
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyLicense, LICENSE_PUBLIC_KEY, _setPublicKeyForTests } from '../src/license.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('  FAIL', name, extra); }
};
const rejects = async (name, fn, code) => {
  try { await fn(); ok(name, false, 'resolved when it should have thrown'); }
  catch (err) { ok(name, err.code === code, `got code "${err.code}": ${err.message}`); }
};

const b64url = (bytes) =>
  Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/* Sign with the project's real private key, so the suite exercises the same
 * keypair customers' keys are issued from rather than a parallel scheme. */
let secret;
try {
  secret = JSON.parse(await readFile(resolve(root, '.license-key.json'), 'utf8'));
} catch {
  console.log('  SKIP  no .license-key.json — run `node scripts/gen-keypair.mjs`');
  process.exit(0);
}

ok('the embedded public key matches the signing keypair', secret.publicKey === LICENSE_PUBLIC_KEY,
  'src/license.js is verifying against a different key than issue-key.mjs signs with');

const privateKey = await crypto.subtle.importKey(
  'pkcs8', Buffer.from(secret.privateKey, 'base64'),
  { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'],
);

async function issue(claims, prefix = 'mk_live_') {
  const bytes = new TextEncoder().encode(JSON.stringify(claims));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, bytes);
  return `${prefix}${b64url(bytes)}.${b64url(new Uint8Array(sig))}`;
}

const HOUR = 3600;
const now = Math.floor(Date.now() / 1000);

console.log('valid keys:');
{
  const key = await issue({ c: 'Acme Ltd', d: ['acme.com'], p: 'pro', exp: now + HOUR });
  const claims = await verifyLicense(key, { hostname: 'acme.com' });
  ok('a well-formed key verifies', claims.customer === 'Acme Ltd');
  ok('claims carry the plan', claims.plan === 'pro');
  ok('claims carry the expiry', claims.expires instanceof Date);
  ok('subdomains of a licensed domain are allowed',
    (await verifyLicense(key, { hostname: 'maps.acme.com' })).customer === 'Acme Ltd');
  ok('localhost always passes, so dev against a prod key works',
    (await verifyLicense(key, { hostname: 'localhost' })).customer === 'Acme Ltd');
  ok('a key with no domains works anywhere',
    (await verifyLicense(await issue({ c: 'Any', d: [] }), { hostname: 'wherever.com' })).customer === 'Any');
  ok('a key with no expiry never expires',
    (await verifyLicense(await issue({ c: 'Perpetual', d: [] }), { hostname: null })).expires === null);
  const testKey = await issue({ c: 'Trial', d: [] }, 'mk_test_');
  ok('mk_test_ keys verify and are flagged as test',
    (await verifyLicense(testKey, { hostname: null })).test === true);
}

console.log('rejected keys:');
await rejects('no key at all', () => verifyLicense(undefined), 'missing');
await rejects('empty string', () => verifyLicense(''), 'missing');
await rejects('a non-string', () => verifyLicense({}), 'missing');
await rejects('wrong prefix', () => verifyLicense('sk_live_nope.nope'), 'malformed');
await rejects('no signature part', () => verifyLicense('mk_live_abc'), 'malformed');
await rejects('garbage payload', () => verifyLicense('mk_live_!!!.!!!'), 'malformed');

{
  const key = await issue({ c: 'Acme', d: [], exp: now - 1 });
  await rejects('an expired key', () => verifyLicense(key, { hostname: null }), 'expired');
}
{
  const key = await issue({ c: 'Acme', d: ['acme.com'] });
  await rejects('a key used on an unlicensed domain',
    () => verifyLicense(key, { hostname: 'evil.com' }), 'domain');
  /* endsWith() would accept this — the check has to compare whole labels or
   * anyone can register `notacme.com` and use someone else's licence. */
  await rejects('a domain that merely ends with the licensed one',
    () => verifyLicense(key, { hostname: 'notacme.com' }), 'domain');
}

console.log('forgery:');
{
  /* The whole scheme rests on this: a payload someone edits themselves must
   * not verify, however plausible it looks. */
  const legit = await issue({ c: 'Acme', d: ['acme.com'], exp: now + HOUR });
  const [, sig] = legit.slice('mk_live_'.length).split('.');
  const forgedPayload = b64url(new TextEncoder().encode(
    JSON.stringify({ c: 'Freeloader', d: [], exp: now + 99999999 })));
  await rejects('hand-written claims with a stolen signature',
    () => verifyLicense(`mk_live_${forgedPayload}.${sig}`, { hostname: null }), 'invalid');

  await rejects('a tampered expiry',
    () => verifyLicense(`mk_live_${b64url(new TextEncoder().encode(
      JSON.stringify({ c: 'Acme', d: ['acme.com'], exp: now + 99999999 })))}.${sig}`,
    { hostname: null }), 'invalid');

  /* Signed by a *different* keypair — the case of someone running
   * gen-keypair.mjs themselves and issuing their own keys. */
  const rogue = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const bytes = new TextEncoder().encode(JSON.stringify({ c: 'Rogue', d: [] }));
  const rogueSig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, rogue.privateKey, bytes);
  await rejects('a key signed by someone else\'s keypair',
    () => verifyLicense(`mk_live_${b64url(bytes)}.${b64url(new Uint8Array(rogueSig))}`,
      { hostname: null }), 'invalid');
}

console.log('the engine refuses to run unlicensed:');
{
  const { MapEngine } = await import('../src/engine.js');

  let err = null;
  try { await new MapEngine({ container: {} }).mount(); } catch (e) { err = e; }
  ok('mount() rejects with no key', err?.code === 'missing', String(err?.code));

  err = null;
  try { await new MapEngine({ container: {}, apiKey: 'mk_live_bogus.bogus' }).mount(); } catch (e) { err = e; }
  ok('mount() rejects a forged key', err?.code === 'malformed' || err?.code === 'invalid', String(err?.code));

  /* The commercial point of checking the licence *first*: an unlicensed
   * integration must not end up holding the map data. If this ever regresses,
   * the package is giving away the product to anyone who ignores the error. */
  const unlicensed = new MapEngine({ container: {} });
  try { await unlicensed.mount(); } catch { /* expected */ }
  ok('no basemap data is loaded without a licence', unlicensed.options.basemap === undefined);
  ok('no districts are loaded without a licence', unlicensed._zoneFeatures.length === 0);
  ok('no businesses are loaded without a licence', unlicensed._markers.length === 0);
  ok('no road network, so no routing either', unlicensed._roadNetworkGeoJson === null);
  ok('license claims stay null', unlicensed.license === null);
}

console.log('key rotation safety:');
{
  /* Verification must be pinned to the embedded key, not to whatever the
   * caller supplies — otherwise "verified" means nothing. */
  const rogue = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  _setPublicKeyForTests(Promise.resolve(rogue.publicKey));
  const bytes = new TextEncoder().encode(JSON.stringify({ c: 'Rogue', d: [] }));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, rogue.privateKey, bytes);
  const claims = await verifyLicense(`mk_live_${b64url(bytes)}.${b64url(new Uint8Array(sig))}`, { hostname: null });
  ok('the test seam swaps the verifying key (proving it is the only one used)', claims.customer === 'Rogue');
  _setPublicKeyForTests(null);
  await rejects('...and restoring it rejects that key again',
    () => verifyLicense(`mk_live_${b64url(bytes)}.${b64url(new Uint8Array(sig))}`, { hostname: null }), 'invalid');
}

console.log('setup diagnostics:');
{
  /* Every one of these otherwise renders as a blank rectangle, which is the
   * whole reason the mapping exists — the symptom carries no information. */
  const { describeMountError } = await import('../src/diagnostics.js');
  const d = (e) => describeMountError(e);
  const licErr = (msg, code) => Object.assign(new Error(msg), { name: 'LicenseError', code });

  const missing = d(licErr('[mapkit] an API key is required.', 'missing'));
  ok('a missing key is a setup problem', missing.setup === true);
  ok('...titled as unconfigured rather than unavailable', missing.title === 'Map not configured');
  ok('...with the [mapkit] prefix stripped for display', !missing.detail.includes('[mapkit]'));

  /* An end user can legitimately hit an expired or off-domain key, so it must
   * not read like a developer error or point them at a CLI they cannot run. */
  const expired = d(licErr('[mapkit] API key expired on 2020-01-01.', 'expired'));
  ok('an expired key is NOT a setup problem', expired.setup === false);
  ok('...and reads as unavailable', expired.title === 'Map unavailable');
  ok('an off-domain key is NOT a setup problem',
    d(licErr('[mapkit] not licensed for "x.com".', 'domain')).setup === false);

  const noMaplibre = d(new Error('[mapkit] maplibre-gl not found. Run `npm install maplibre-gl`'));
  ok('a missing peer dep is identified', noMaplibre.code === 'no-maplibre');
  ok('...and names the install command', noMaplibre.detail.includes('npm install maplibre-gl'));

  ok('a missing container is identified',
    d(new Error('[mapkit] `container` is required.')).code === 'no-container');

  const unknown = d(new Error('something else entirely'));
  ok('anything else still produces a usable message', unknown.code === 'unknown' && !!unknown.detail);
  ok('a non-Error is handled', typeof d('a bare string').detail === 'string');
  ok('undefined is handled', !!d(undefined).title);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
