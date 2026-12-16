/* Pelaaja M2 · modulaarinen SDK omalta originilta (vendor/firebase/<versio>/) — vartija.
   Syy (A/B 2.12.): gstatic palveli firebase-firestore.js:n hitaimmissa avauksissa pakkaamattomana (1,30–1,39 MB vs 0,97) + oma origin/TLS; Hosting palvelee brotlilla, SW cachettaa samalla allowlistillä.
   Vartioi: (1) vendoroidut tiedostot = manifestin tiivisteet (ei käsin muokattu), (2) ei ulkoisia tuonteja (muuten paketit toisivat gstaticista oman app-instanssinsa), (3) tm_pelaaja_sdk.js tuo vain vendorista ja
   kaikki tuonnit resolvoituvat, (4) versio = MODULAR_VERSIO (firebase_sdk_versio.test.js), (5) SW-allowlist + Hosting-cache (immutable), (6) Pelaajan deploy-sivu ei viittaa gstatic-SDK:hon.
   Upstream-puoli (gstaticin tiedosto = manifestin upstream-tiiviste): `node scripts/vendoroi_firebase_sdk.mjs --tarkista` (verkko; ei CI-testissä). */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const VERSIO = (/const MODULAR_VERSIO = '([\d.]+)'/.exec(readFileSync(join(JUURI, 'tests/firebase_sdk_versio.test.js'), 'utf8')) || [])[1];
const HAKEMISTO = join(JUURI, 'vendor', 'firebase', VERSIO);
const PAKETIT = ['app', 'app-check', 'auth', 'firestore', 'functions', 'storage'];   // + storage (Master M1m, laiska import())
const PELAAJAN = PAKETIT.filter((p) => p !== 'storage');   // lib/tm_pelaaja_sdk.js: vaiheen 1 viisi pakettia
const sha = (b) => createHash('sha256').update(b).digest('hex');

describe('vendor/firebase — modulaarinen SDK omalta originilta', () => {
  const manifesti = JSON.parse(readFileSync(join(HAKEMISTO, 'MANIFEST.json'), 'utf8'));
  it('hakemisto = MODULAR_VERSIO; täsmälleen kuusi pakettia + manifesti + LICENSE', () => {
    expect(VERSIO).toMatch(/^\d+\.\d+\.\d+$/); expect(manifesti.versio).toBe(VERSIO);
    expect(readdirSync(HAKEMISTO).sort()).toEqual(PAKETIT.map((p) => 'firebase-' + p + '.js').concat('MANIFEST.json', 'LICENSE').sort());
  });
  it('tiedostot = manifestin tiivisteet (ei käsin muokattu; muutos = aja scripts/vendoroi_firebase_sdk.mjs)', () => {
    for (const p of PAKETIT) {
      const n = 'firebase-' + p + '.js', b = readFileSync(join(HAKEMISTO, n)), m = manifesti.tiedostot[n];
      expect(m, n).toBeTruthy(); expect(sha(b), n).toBe(m.sha256); expect(b.length, n).toBe(m.tavua); expect(m.upstream_sha256, n).toMatch(/^[0-9a-f]{64}$/);
    }
  });
  it('LICENSE (Apache-2.0, Firebase JS SDK) mukana ja = manifestin tiiviste; app-paketin @license-otsikot ennallaan', () => {
    const l = readFileSync(join(HAKEMISTO, 'LICENSE')); expect(l.toString('utf8')).toMatch(/Apache License\s+Version 2\.0/); expect(manifesti.lisenssi.sha256).toBe(sha(l)); expect(manifesti.lisenssi.tavua).toBe(l.length);
    expect(readFileSync(join(HAKEMISTO, 'firebase-app.js'), 'utf8')).toMatch(/@license[\s\S]{0,80}Google LLC/);
  });
  it('ei ulkoisia tuonteja: kaikki paketit tuovat app-paketin suhteellisesti (./firebase-app.js) → yksi app-instanssi, ei gstatic-latausta; ei sourceMappingURL-viitteitä', () => {
    for (const p of PAKETIT) {
      const t = readFileSync(join(HAKEMISTO, 'firebase-' + p + '.js'), 'utf8');
      expect(t, p).not.toMatch(/from\s*["']https?:|import\s*\(\s*["']https?:|import\s*["']https?:/); expect(t, p).not.toMatch(/sourceMappingURL/);
      const tuonnit = [...t.matchAll(/from\s*(["'])([^"']+)\1/g)].map((m) => m[2]);
      if (p === 'app') expect(tuonnit, p).toEqual([]); else expect([...new Set(tuonnit)], p).toEqual(['./firebase-app.js']);
    }
  });
  it('lib/tm_pelaaja_sdk.js tuo VAIN vendorista (../vendor/firebase/<versio>/), kaikki tiedostot olemassa, ei gstatic-importteja', () => {
    const s = readFileSync(join(JUURI, 'lib/tm_pelaaja_sdk.js'), 'utf8'), tuonnit = [...s.matchAll(/^import[^;]*?from\s*'([^']+)'/gm)].map((m) => m[1]);
    expect(tuonnit.length).toBe(5);
    for (const t of tuonnit) { expect(t).toMatch(new RegExp('^\\.\\./vendor/firebase/' + VERSIO.replace(/\./g, '\\.') + '/firebase-[\\w-]+\\.js$')); expect(existsSync(join(JUURI, 'lib', t)), t).toBe(true); }
    expect(tuonnit.map((t) => /firebase-([\w-]+)\.js/.exec(t)[1]).sort()).toEqual(PELAAJAN.slice().sort());   // Pelaaja ei tuo storagea
    expect(s).not.toMatch(/import[^;]*from\s*'https?:/);
  });
  it('Pelaajan deploy-sivu ei viittaa gstatic-SDK:hon (compat eikä ESM); module-tagi ennallaan', () => {
    const r = require('../scripts/versiotiiviste.js').laske(JUURI), h = r.tiedostot['TalentMaster_Pelaaja_v7.html'];
    expect(r.virheet).toEqual([]); expect(h).not.toMatch(/gstatic\.com\/firebasejs/); expect(h).toMatch(/<script type="module" src="lib\/tm_pelaaja_sdk\.js\?v=[0-9a-f]{8}">/);
  });
  it('SW-allowlist: vendoroidut SDK-tiedostot cache-first (offline-avaus); vieras/versiotonta polkua ei', () => {
    const sw = readFileSync(join(JUURI, 'sw_pelaaja.js'), 'utf8'), f = new Function(sw.slice(sw.indexOf('function onAllowlist'), sw.indexOf("self.addEventListener('fetch'")) + '; return onAllowlist;')();
    for (const p of PAKETIT) expect(f('https://x.github.io/talentmaster/vendor/firebase/' + VERSIO + '/firebase-' + p + '.js'), p).toBe(true);
    expect(f('https://x.github.io/talentmaster/vendor/firebase/firebase-app.js')).toBe(false); expect(f('https://x.github.io/talentmaster/vendor/muu/1.0.0/x.js')).toBe(false);
    expect(f('https://www.google.com/recaptcha/enterprise.js')).toBe(false);
  });
  it('Hosting: vendor-SDK muuttumaton (versio polussa) → immutable 1 v -cache; HTML/SW/version.json no-cache ennallaan; CSP script-src sallii \'self\' (gstatic jää muille compat-sivuille + reCAPTCHA)', () => {
    const fb = JSON.parse(readFileSync(join(JUURI, 'firebase.json'), 'utf8')), h = Array.isArray(fb.hosting) ? fb.hosting[0] : fb.hosting;
    const v = h.headers.find((x) => x.source === '/vendor/firebase/*/*.js'); expect(v).toBeTruthy(); expect(v.headers).toEqual([{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }]);
    for (const s of ['/sw_*.js', '/version.json', '**/*.html']) expect(h.headers.some((x) => x.source === s), s).toBe(true);
    const csp = h.headers.flatMap((x) => x.headers).find((x) => x.key === 'Content-Security-Policy').value; expect(/script-src ([^;]+)/.exec(csp)[1]).toContain("'self'");
    expect((h.ignore || []).some((g) => /vendor/.test(g)), 'vendor ei ole Hostingin ignore-listalla').toBe(false);
  });
});
