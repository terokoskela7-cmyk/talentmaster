/* #1363 · selain (chrome-tests-job): savutestin kirjoitusvartija (tools/savutesti/savutesti_lib.mjs vartijaLahde) addInitScriptinä M2-muotoiselle sivulle
   (modulaarinen SDK + oikea lib/tm_firestore_kaare.js, ei compat-luokkia). M2-sivun kirjoitusyritys jää vartijaan ja kirjautuu; SDK:n kirjoitusmetodia ei kutsuta.
   Compat-sivulla vartija asentuu ennallaan (tests/savutesti_lib.test.js, vm). Ei verkkoa, ei Firebasea. */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { createServer } from 'http';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { vartijaLahde, ESTO_VIESTI } from '../tools/savutesti/savutesti_lib.mjs';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const KAARE = readFileSync(join(JUURI, 'lib/tm_firestore_kaare.js'), 'utf8');
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));

const SIVU = `<!doctype html><meta charset="utf-8"><title>m2</title><h1>M2</h1><script src="/lib/tm_firestore_kaare.js"></script><script>
  window.__sdkKutsut = [];
  var ref = function (p) { return { path: p, id: String(p).split('/').pop() }; }, kirjaa = function (n) { return function () { window.__sdkKutsut.push(n); return Promise.resolve(); }; };
  var sdk = { collection: function (p, n) { return ref((p && p.fs ? '' : p.path + '/') + n); }, doc: function (p, n) { return ref((p && p.fs ? '' : p.path + '/') + (n || 'AUTOID')); },
    setDoc: kirjaa('setDoc'), updateDoc: kirjaa('updateDoc'), deleteDoc: kirjaa('deleteDoc'), addDoc: kirjaa('addDoc'),
    writeBatch: function () { return { set: function () {}, update: function () {}, delete: function () {}, commit: kirjaa('commit') }; },
    getDoc: function (r) { return Promise.resolve({ id: r.id, ref: r, metadata: {}, exists: function () { return true; }, data: function () { return {}; }, get: function () {} }); },
    serverTimestamp: function () { return { _methodName: 'serverTimestamp' }; }, Timestamp: {}, FieldPath: function () {}, documentId: function () { return {}; } };
  var K = TM_FIRESTORE_KAARE.tmFirestoreKaare(sdk, { fs: 1 });
  window._db = K.db; window._auth = { currentUser: { uid: 'pelaajaUid9' } };
  window.firebase = { firestore: { FieldValue: K.FieldValue, Timestamp: K.Timestamp, FieldPath: K.FieldPath }, functions: true };   // kuten Pelaaja_v7:n M2-sivu
</script>`;

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('savutesti · kirjoitusvartija M2-sivulla (selain)', () => {
  it('vartija asentuu (__savuVartija) ilman compat-luokkia; set/update/delete/add/batch hylätään ja kirjataan (op, polku, kentät, arvot, uid); luku menee läpi', async () => {
    const palvelin = createServer((rq, rs) => { if (rq.url.startsWith('/lib/tm_firestore_kaare.js')) { rs.setHeader('content-type', 'text/javascript'); rs.end(KAARE); } else { rs.setHeader('content-type', 'text/html'); rs.end(SIVU); } });
    await new Promise((r) => palvelin.listen(0, '127.0.0.1', r)); const portti = palvelin.address().port;
    const { chromium } = require('playwright-core'), selain = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    try {
      const ctx = await selain.newContext(), page = await ctx.newPage(); await ctx.addInitScript({ content: vartijaLahde(ESTO_VIESTI) });
      await page.goto('http://127.0.0.1:' + portti + '/');
      expect(await page.evaluate(() => window.__savuVartija === true)).toBe(true);
      const tulos = await page.evaluate(async () => {
        const yrita = async (f) => { try { await f(); return 'MENI'; } catch (e) { return e.code + ':' + e.message; } };
        const db = window._db, r = {};
        r.set = await yrita(() => db.doc('seurat/s1/pelaajat/pelaajaUid9/kirjaukset/2026-12-02').set({ tyyppi: 'jalkapallo', kesto_min: 30 }, { merge: true }));
        r.update = await yrita(() => db.doc('seurat/s1/pelaajat/pelaajaUid9').update({ viimeisin: window.firebase.firestore.FieldValue.serverTimestamp() }));
        r.delete = await yrita(() => db.doc('a/b').delete());
        r.add = await yrita(() => db.collection('seurat/s1/viestit').add({ tila: 'x' }));
        r.batch = await yrita(() => { const b = db.batch(); b.set(db.doc('a/1'), { k: 1 }); b.delete(db.doc('a/2')); return b.commit(); });
        r.luku = (await db.doc('a/b').get()).exists;
        return { r, sdk: window.__sdkKutsut, kirj: window.__savuKirj };
      });
      for (const k of ['set', 'update', 'delete', 'add', 'batch']) expect(tulos.r[k], k).toMatch(new RegExp('^permission-denied:' + ESTO_VIESTI.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
      expect(tulos.r.luku).toBe(true); expect(tulos.sdk).toEqual([]);   // SDK:n kirjoitusmetodia ei kutsuttu kertaakaan
      expect(tulos.kirj).toEqual([
        { op: 'set', polku: 'seurat/s1/pelaajat/pelaajaUid9/kirjaukset/2026-12-02', kentat: ['kesto_min', 'tyyppi'], arvot: { tyyppi: 'jalkapallo', kesto_min: 30 }, uid: 'pelaajaUid9' },
        { op: 'update', polku: 'seurat/s1/pelaajat/pelaajaUid9', kentat: ['viimeisin'], arvot: {}, uid: 'pelaajaUid9' },
        { op: 'delete', polku: 'a/b', kentat: [], arvot: {}, uid: 'pelaajaUid9' },
        { op: 'add', polku: 'seurat/s1/viestit/*', kentat: ['tila'], arvot: { tila: 'x' }, uid: 'pelaajaUid9' },
        { op: 'batch.set', polku: 'a/1', kentat: ['k'], arvot: { k: 1 }, uid: 'pelaajaUid9' },
        { op: 'batch.delete', polku: 'a/2', kentat: [], arvot: {}, uid: 'pelaajaUid9' }]);
      await ctx.close();
    } finally { await selain.close(); palvelin.close(); }
  }, 60000);
  it('fail-closed: sivu ilman kääreen alustusta ja ilman compat-luokkia → __savuVartija ei ole true (savutesti kirjaa ✗ "kirjoitusvartija ei asentunut")', async () => {
    const palvelin = createServer((rq, rs) => { rs.setHeader('content-type', 'text/html'); rs.end('<!doctype html><meta charset="utf-8"><title>x</title><h1>x</h1>'); });
    await new Promise((r) => palvelin.listen(0, '127.0.0.1', r)); const portti = palvelin.address().port;
    const { chromium } = require('playwright-core'), selain = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    try {
      const ctx = await selain.newContext(), page = await ctx.newPage(); await ctx.addInitScript({ content: vartijaLahde(ESTO_VIESTI) });
      await page.goto('http://127.0.0.1:' + portti + '/'); await page.waitForTimeout(300);
      expect(await page.evaluate(() => window.__savuVartija === true)).toBe(false); await ctx.close();
    } finally { await selain.close(); palvelin.close(); }
  }, 60000);
});
