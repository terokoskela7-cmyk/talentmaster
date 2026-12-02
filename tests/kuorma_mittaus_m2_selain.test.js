/* Kääreen havainnointikoukku → mittari (scripts/kuorma/mittaus_instrumentointi.js) M2-Pelaajalle (selain; chrome-tests-job).
   Sama mittaus antaa compat- ja M2-sivulle saman lukumäärän (sama operaatiosarja), ja TTI ei voi olla 1. Firestore-luvun loppua aiempi
   (A/B 2.12.: B tti 5,6 s < 1. Firestore 5,9 s → "interaktiivinen −2,0 s" oli mittausharha). Ei verkkoa, ei Firebasea: vale-SDK:t + oikea lib/tm_firestore_kaare.js. */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { createServer } from 'http';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
const require = createRequire(import.meta.url);
const S = require('../scripts/kuorma/mittaa_sivut.js');
const { instrumentointi } = require('../scripts/kuorma/mittaus_instrumentointi.js');
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const KAARE = readFileSync(join(JUURI, 'lib/tm_firestore_kaare.js'), 'utf8');
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));

/* compat-vale-SDK (sama muoto kuin tests/kuorma_mittaus_selain.test.js) */
const COMPAT_SDK = `window.firebase = { apps: [], app: function () {} };
(function () {
  function Query(path) { this.path = path; }
  Query.prototype.get = function () { return Promise.resolve({ size: this.path === 'tyhja' ? 0 : 3, docs: (this.path === 'tyhja' ? [] : [1, 2, 3]).map(function () { return { data: function () { return { a: 'xx' }; } }; }) }); };
  Query.prototype.onSnapshot = function (a) { var f = typeof a === 'function' ? a : a.next; setTimeout(function () { f({ metadata: { fromCache: false }, docChanges: function () { return [{ doc: { data: function () { return { a: 'xx' }; } } }, { doc: { data: function () { return { a: 'xx' }; } } }]; }, size: 2 }); }, 40); setTimeout(function () { f({ metadata: { fromCache: true }, docChanges: function () { return [1, 2, 3, 4]; }, size: 4 }); }, 80); return function () {}; };
  function DocumentReference(path) { this.path = path; this.parent = { id: path.split('/').slice(-2, -1)[0] }; }
  DocumentReference.prototype.get = function () { return Promise.resolve({ exists: true, data: function () { return { a: 'xx' }; } }); };
  DocumentReference.prototype.onSnapshot = function (cb) { setTimeout(function () { cb({ metadata: { fromCache: false }, exists: true, data: function () { return { a: 'xx' }; } }); }, 30); return function () {}; };
  firebase.firestore = { Query: Query, DocumentReference: DocumentReference, CollectionReference: Query };
})();`;
/* Modulaarinen vale-SDK (kuten tm_pelaaja_sdk.js:n firestore-objekti, tyngät) → oikea kääre */
const M2_SDK = `(function () {
  var d = function (p) { return { id: String(p).split('/').pop(), ref: { path: p }, metadata: { fromCache: false }, exists: function () { return true; }, data: function () { return { a: 'xx' }; }, get: function () { return 'xx'; } }; };
  var ref = function (p) { return { path: p, id: String(p).split('/').pop() }; };
  window.__lukuViive = window.__lukuViive || 0;
  var viive = function (v) { return new Promise(function (r) { setTimeout(function () { r(v); }, window.__lukuViive); }); };
  var sdk = {
    collection: function (p, n) { return ref((p && p.fs ? '' : p.path + '/') + n); }, doc: function (p, n) { return ref((p && p.fs ? '' : p.path + '/') + (n || 'AUTOID')); },
    getDoc: function (r) { return viive(d(r.path)); },
    getDocs: function (q) { var n = q.path === 'tyhja' ? 0 : 3, docs = []; for (var i = 0; i < n; i++) docs.push(d(q.path + '/' + i)); return viive({ docs: docs, size: n, empty: n === 0, metadata: { fromCache: false } }); },
    query: function (q) { return q; }, where: function () { return {}; }, orderBy: function () { return {}; }, limit: function () { return {}; },
    onSnapshot: function (r, o, next) { var qs = r.path.split('/').length % 2 === 1;
      if (qs) { setTimeout(function () { next({ metadata: { fromCache: false }, docChanges: function () { return [{ doc: d('x/1') }, { doc: d('x/2') }]; }, docs: [] }); }, 40); setTimeout(function () { next({ metadata: { fromCache: true }, docChanges: function () { return [1, 2, 3, 4].map(function () { return { doc: d('x/1') }; }); }, docs: [] }); }, 80); }
      else setTimeout(function () { next({ metadata: { fromCache: false }, exists: function () { return true; }, id: 'p1', ref: ref(r.path), data: function () { return { a: 'xx' }; }, get: function () { return 'xx'; } }); }, 30);
      return function () {}; },
    serverTimestamp: function () { return {}; }, Timestamp: {}, FieldPath: function () {}, documentId: function () { return {}; }
  };
  window.__m2db = TM_FIRESTORE_KAARE.tmFirestoreKaare(sdk, { fs: 1 }).db;
})();`;
const OPS_COMPAT = `var fs = firebase.firestore; new fs.Query('seurat/s1/pelaajat').get(); new fs.Query('tyhja').get(); new fs.DocumentReference('seurat/s1').get();
 new fs.Query('seurat/s1/havainnot').onSnapshot({ next: function () {} }); new fs.DocumentReference('seurat/s1/pelaajat/p1').onSnapshot(function () {});`;
const OPS_M2 = `var db = window.__m2db; db.collection('seurat/s1/pelaajat').get(); db.collection('tyhja').get(); db.doc('seurat/s1').get();
 db.collection('seurat/s1/havainnot').onSnapshot({ next: function () {} }); db.doc('seurat/s1/pelaajat/p1').onSnapshot(function () {});`;
const sivu = (sdkSkriptit, ops) => `<!doctype html><meta charset="utf-8"><title>v</title><h1>Vale-sivu</h1>${sdkSkriptit}<script>${ops}
 var t = Date.now(); while (Date.now() - t < 120) {}</script>`;

async function palvele(reitit) {
  const p = createServer((rq, rs) => { const u = rq.url.split('?')[0], r = reitit[u] || reitit['/']; rs.setHeader('content-type', r.tyyppi || 'text/html'); rs.end(r.sisalto); });
  await new Promise((r) => p.listen(0, '127.0.0.1', r)); return { p, portti: p.address().port };
}

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('mittaus · M2 kääreen havainnointikoukku (selain)', () => {
  it('sama operaatiosarja → compat- ja M2-sivu antavat saman lukumäärän, kokoelmittain ja dokumenttitavuin; kiinnitetty=true molemmille', async () => {
    const compat = await palvele({ '/sdk.js': { tyyppi: 'text/javascript', sisalto: COMPAT_SDK }, '/': { sisalto: sivu('<script src="/sdk.js"></script>', OPS_COMPAT) } });
    const m2 = await palvele({ '/lib/tm_firestore_kaare.js': { tyyppi: 'text/javascript', sisalto: KAARE }, '/m2.js': { tyyppi: 'text/javascript', sisalto: M2_SDK }, '/': { sisalto: sivu('<script src="/lib/tm_firestore_kaare.js"></script><script src="/m2.js"></script>', OPS_M2) } });
    const { chromium } = require('playwright-core'), selain = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    try {
      const mittaa = async (portti) => { const ctx = await selain.newContext(), page = await ctx.newPage(); await ctx.addInitScript(instrumentointi, { token: 'T' }); const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable');
        const r = await S.mittaaAvaus(page, cdp, 'http://127.0.0.1:' + portti + '/', { ikkuna: 600, aikaraja: 20000 }); const kanava = await page.evaluate(() => window.__tmM.kanava); await ctx.close(); return { r, kanava }; };
      const a = await mittaa(compat.portti), b = await mittaa(m2.portti);
      expect(a.r.virhe).toBeNull(); expect(b.r.virhe).toBeNull();
      expect(a.r.kiinnitetty).toBe(true); expect(b.r.kiinnitetty).toBe(true); expect(a.kanava).toBe('compat'); expect(b.kanava).toBe('koukku');
      expect(b.r.luvut).toEqual({ pelaajat: 4, tyhja: 1, seurat: 1, havainnot: 2 });   // get 3 + doc-onSnapshot 1 · tyhjä kysely väh. 1 · doc.get 1 · 1. palvelinsnapshot 2 (välimuistisnapshot ohitetaan)
      expect(b.r.luvut).toEqual(a.r.luvut); expect(b.r.yht).toBe(a.r.yht); expect(b.r.yht).toBe(8);
      expect(b.r.dokTavut).toEqual(a.r.dokTavut);
      expect(b.r.tti_ms).toBeGreaterThanOrEqual(b.r.fcp_ms);
    } finally { await selain.close(); compat.p.close(); m2.p.close(); }
  }, 90000);
  it('odottavat operaatiot (myös onSnapshot) M2:ssa: kesken oleva lukeminen pitää TTI:n auki, virhe/peruutus sulkee; kuuntelijavirhe kirjataan', async () => {
    const SIVU = sivu('<script src="/lib/tm_firestore_kaare.js"></script><script src="/m2.js"></script>', `window.__lukuViive = 0; var db = window.__m2db;
      db.collection('seurat/s1/a').onSnapshot(function () {}, function () {}); var u = db.collection('seurat/s1/b').onSnapshot(function () {}); u();`);
    const m2 = await palvele({ '/lib/tm_firestore_kaare.js': { tyyppi: 'text/javascript', sisalto: KAARE }, '/m2.js': { tyyppi: 'text/javascript', sisalto: M2_SDK }, '/': { sisalto: SIVU } });
    const { chromium } = require('playwright-core'), selain = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    try {
      const ctx = await selain.newContext(), page = await ctx.newPage(); await ctx.addInitScript(instrumentointi, { token: 'T' }); const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable');
      const r = await S.mittaaAvaus(page, cdp, 'http://127.0.0.1:' + m2.portti + '/', { ikkuna: 600, aikaraja: 20000 });
      expect(r.virhe).toBeNull(); expect(r.peruttu).toHaveLength(1); expect(r.peruttu[0].n).toBe('b');   // peruttu ennen 1. snapshotia → ei roikkuva kuuntelija
      expect(r.luvut).toEqual({ a: 2 }); await ctx.close();
    } finally { await selain.close(); m2.p.close(); }
  }, 60000);
  it('TTI odottaa 1. Firestore-luvun valmistumista: kirjautuminen valmis ~1 s, 1. luku alkaa 3 s ja kestää 0,4 s → TTI ≥ 1. luvun loppu (ei kirjautumishetki)', async () => {
    const SIVU = `<!doctype html><html class="tm-auth-odottaa"><meta charset="utf-8"><title>t</title><h1>Ensipiirto</h1><script src="/lib/tm_firestore_kaare.js"></script><script src="/m2.js"></script><script>
      window.__lukuViive = 400; setTimeout(function () { window._auth = { currentUser: { uid: 'u1' } }; }, 300); setTimeout(function () { document.documentElement.classList.remove('tm-auth-odottaa'); }, 1000);
      setTimeout(function () { window.__m2db.collection('seurat/s1/pelaajat').get(); }, 3000);</script>`;
    const m2 = await palvele({ '/lib/tm_firestore_kaare.js': { tyyppi: 'text/javascript', sisalto: KAARE }, '/m2.js': { tyyppi: 'text/javascript', sisalto: M2_SDK }, '/': { sisalto: SIVU } });
    const { chromium } = require('playwright-core'), selain = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    try {
      const ctx = await selain.newContext(), page = await ctx.newPage(); await ctx.addInitScript(instrumentointi, { token: 'T' }); const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable');
      const r = await S.mittaaAvaus(page, cdp, 'http://127.0.0.1:' + m2.portti + '/', { ikkuna: 600, aikaraja: 30000, odotaKirjautunut: true });
      const ens = await page.evaluate(() => window.__tmM.ensLukuLoppu);
      expect(r.virhe).toBeFalsy(); expect(r.kirjautunut).toBe(true); expect(r.luvut).toEqual({ pelaajat: 3 });
      expect(ens).toBeGreaterThanOrEqual(3350);   // luku alkoi 3000 ms + 400 ms viive
      expect(r.tti_ms).toBeGreaterThanOrEqual(ens);   // vanha koodi: TTI ≈ 1,0 s (kirjautuminen), 1. luku vasta 3,4 s
      await ctx.close();
    } finally { if (m2.p.closeAllConnections) m2.p.closeAllConnections(); await selain.close(); m2.p.close(); }
  }, 90000);
});
