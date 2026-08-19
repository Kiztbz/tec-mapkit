#!/usr/bin/env node
/**
 * `npx tec-mapkit doctor [key]`
 *
 * Everything that can go wrong before a map ever renders — a missing peer
 * dependency, an expired key, a key for someone else's domain — produces the
 * same symptom in a browser: a rectangle that stays empty. This checks each
 * of those directly and says which one it is.
 *
 * It deliberately makes no network calls. Keys verify offline, so the doctor
 * works on a plane, behind a firewall, and in CI.
 */
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(`${process.cwd()}/`);

/* Colour only when attached to a terminal, so piping to a file or a CI log
 * doesn't fill it with escape codes. */
const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code, s) => (tty ? `[${code}m${s}[0m` : s);
const bold = s => c('1', s);
const dim = s => c('2', s);
const green = s => c('32', s);
const yellow = s => c('33', s);
const red = s => c('31', s);

const PASS = green('✓');
const WARN = yellow('!');
const FAIL = red('✗');

let failures = 0;
let warnings = 0;
const line = (mark, label, detail) => {
  console.log(`  ${mark} ${label}${detail ? dim(` — ${detail}`) : ''}`);
};
const pass = (l, d) => line(PASS, l, d);
const warn = (l, d) => { warnings++; line(WARN, l, d); };
const fail = (l, d) => { failures++; line(FAIL, l, d); };

/** Resolve a dependency from the *user's* project, not from ours. */
function findPackage(name) {
  try {
    return require(`${name}/package.json`);
  } catch {
    try {
      // Some packages don't export package.json; fall back to resolving the
      // entry point and reading upward isn't worth it — knowing it resolves
      // at all is enough to say it's installed.
      require.resolve(name);
      return { version: '(unknown)' };
    } catch {
      return null;
    }
  }
}

/** Crude but sufficient semver-major check against a `>=x` style range. */
function satisfiesMajor(version, minMajor) {
  const major = Number(String(version).split('.')[0]);
  return Number.isFinite(major) ? major >= minMajor : true;
}

async function doctor(key) {
  const self = JSON.parse(await readFile(resolve(here, '../package.json'), 'utf8'));

  console.log(`\n${bold('tec-mapkit doctor')} ${dim(`v${self.version}`)}\n`);

  console.log(bold('Environment'));
  const node = Number(process.versions.node.split('.')[0]);
  if (node >= 18) pass('Node', process.versions.node);
  else fail('Node', `${process.versions.node} — needs 18 or newer`);

  // Keys verify with WebCrypto, which Node exposes globally from 19 (and 18
  // behind a flag). Worth checking here because its absence surfaces in the
  // browser as "your valid key is invalid".
  if (globalThis.crypto?.subtle) pass('WebCrypto', 'available');
  else warn('WebCrypto', 'unavailable in this Node — key verification cannot be checked here');

  console.log(`\n${bold('Dependencies')}`);
  const maplibre = findPackage('maplibre-gl');
  if (!maplibre) {
    fail('maplibre-gl', 'not installed — run `npm install maplibre-gl`');
  } else if (!satisfiesMajor(maplibre.version, 3)) {
    fail('maplibre-gl', `${maplibre.version} — needs 3.0.0 or newer`);
  } else {
    pass('maplibre-gl', maplibre.version);
  }

  const react = findPackage('react');
  if (react) {
    if (satisfiesMajor(react.version, 17)) pass('react', `${react.version} — tec-mapkit/react is usable`);
    else warn('react', `${react.version} — tec-mapkit/react needs 17 or newer`);
  } else {
    pass('react', 'not installed — using the framework-agnostic MapEngine');
  }

  console.log(`\n${bold('Licence key')}`);
  const supplied = key ?? process.env.MAPKIT_KEY ?? process.env.VITE_MAPKIT_KEY;
  if (!supplied) {
    warn('key', 'none given — pass one as an argument or set MAPKIT_KEY');
    console.log(dim('      npx tec-mapkit doctor mk_live_…'));
  } else if (!globalThis.crypto?.subtle) {
    warn('key', 'cannot verify without WebCrypto');
  } else {
    try {
      // dist, not src — `src/` isn't in the published tarball, so importing it
      // would work in this repo and fail for every actual user of the CLI.
      const { verifyLicense } = await import('../dist/index.js');
      // hostname: null skips the domain check — the doctor runs in Node, where
      // there is no page to check against. Domains are reported instead, so a
      // mismatch is still obvious to whoever reads it.
      const claims = await verifyLicense(supplied, { hostname: null });
      pass('signature', 'valid — issued by tec-mapkit');
      pass('licensed to', claims.customer);
      pass('domains', claims.domains.length ? claims.domains.join(', ') : 'any (unrestricted)');

      if (claims.expires) {
        const days = Math.round((claims.expires - Date.now()) / 86400000);
        const on = claims.expires.toISOString().slice(0, 10);
        if (days < 0) fail('expiry', `expired on ${on}`);
        else if (days <= 30) warn('expiry', `${on} — ${days} day${days === 1 ? '' : 's'} left`);
        else pass('expiry', `${on} (${days} days)`);
      } else {
        warn('expiry', 'never — this key cannot be revoked');
      }
      if (claims.test) warn('type', 'test key — not for production');
    } catch (err) {
      fail('key', String(err.message).replace(/^\[mapkit\]\s*/, ''));
    }
  }

  console.log('');
  if (failures) {
    console.log(red(`${failures} problem${failures === 1 ? '' : 's'} to fix before the map will render.\n`));
    process.exit(1);
  }
  if (warnings) {
    console.log(yellow(`Ready, with ${warnings} thing${warnings === 1 ? '' : 's'} worth a look.\n`));
  } else {
    console.log(green('Everything checks out.\n'));
  }
  console.log(dim('  import { MapCanvas } from \'tec-mapkit/react\';'));
  console.log(dim('  <div style={{ height: \'100vh\' }}>'));
  console.log(dim('    <MapCanvas apiKey={process.env.MAPKIT_KEY} directions />'));
  console.log(dim('  </div>\n'));
}

const [command, ...rest] = process.argv.slice(2);

if (command === 'doctor') {
  await doctor(rest[0]);
} else {
  console.log(`
${bold('tec-mapkit')} — the campus map as an npm package

  ${bold('npx tec-mapkit doctor')} [key]   Check the install, dependencies and a licence key

Keys are read from the argument, then ${bold('MAPKIT_KEY')}, then ${bold('VITE_MAPKIT_KEY')}.
Docs: https://github.com/Kiztbz/tec-mapkit/tree/main/packages/mapkit#readme
`);
  process.exit(command ? 1 : 0);
}
