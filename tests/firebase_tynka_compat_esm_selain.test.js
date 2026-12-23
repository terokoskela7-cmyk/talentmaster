/* M1.5 · testiharness tukee MODULAARISTA reittiä: SAMA tynkäsivu ajettuna compat-reitillä (gstatic firebase-app-compat.js → window.firebase)
   ja ESM-reitillä (vendor/firebase/10.12.0/*.js → tynkä + lib/tm_firestore_kaare.js) antaa SAMAN tuloksen (luku, kysely, kirjoitukset, batch, onSnapshot, virheinjektio).
   Lisäksi: havaintokoukku näkee ESM-reitin kutsut; chrome_ajo / perhe_sivu / kalenteri_sivu -apurit palvelevat vendor-tuonnit ilman verkkoa.
   Tuotantokoodia ei kosketa (vain tests/helpers/firebase_tynkat.mjs + apurit). */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join } from 'path';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { STUB, selainKaynnista, CHROME, JUURI } from './helpers/kt_sivu.mjs';
import { asennaEsmReitti } from './helpers/firebase_tynkat.mjs';
import { perheSivu } from './helpers/perhe_sivu.mjs';
import { sivu as kalenteriSivu } from './helpers/kalenteri_sivu.mjs';
import { avaaSivu, kaynnistaSelain } from './helpers/chrome_ajo.mjs';

const VENDOR = 'file://' + JUURI + '/vendor/firebase/10.12.0/';
const DOKIT = {
  'seurat/demo/pelaajat/p1': { etunimi: 'Aatu', sukunimi: 'Aalto', joukkue: 'Demo U13' },
  'seurat/demo/pelaajat/p2': { etunimi: 'Bertta', sukunimi: 'Bergh', joukkue: 'Demo U13' },
  'seurat/demo/pelaajat/p9': { etunimi: 'Dani', sukunimi: 'Dahl', joukkue: 'Demo U15' },
};
const CFG = { dokit: DOKIT, claims: {}, kayttaja: {}, kirjautunut: false };
/* Yksi skenaario, kirjoitettu compat-muotoon (db.collection().doc().get() …) — kääre antaa saman pinnan ESM-reitillä. */
const SKENAARIO = `async function skenaario(db) {
  const o = {}, p1 = db.doc('seurat/demo/pelaajat/p1');
  const d = await p1.get(); o.doc = [d.exists, d.id, d.data().etunimi];
  const eiOle = await db.doc('seurat/demo/pelaajat/pX').get(); o.eiOle = eiOle.exists;
  const q = await db.collection('seurat/demo/pelaajat').where('joukkue', '==', 'Demo U13').get(); o.kysely = [q.size, q.empty, q.docs.map((x) => x.id).sort()];
  await p1.update({ fokus: 'syöttö' }); await db.doc('seurat/demo/testi/a').set({ n: 1 }, { merge: true });
  const lisatty = await db.collection('seurat/demo/testi').add({ n: 2 }); o.lisatty = typeof lisatty.id;
  o.jalkeen = (await p1.get()).data().fokus;
  const b = db.batch(); b.set(db.doc('seurat/demo/testi/b'), { n: 3 }); b.update(db.doc('seurat/demo/pelaajat/p2'), { fokus: 'veto' }); await b.commit();
  o.snap = await new Promise((res) => { db.collection('seurat/demo/pelaajat').onSnapshot((s) => { res(s.docs.map((x) => x.id).sort()); }, () => res('virhe')); });
  window.__vika = ['pelaajat/p9']; try { await db.doc('seurat/demo/pelaajat/p9').get(); o.vika = 'ei heittänyt'; } catch (e) { o.vika = String(e.message).replace(/^.*stub-vika/, 'stub-vika'); } window.__vika = [];
  o.kirj = JSON.parse(JSON.stringify([].concat(window.__kirj || [], ...(window.__batch || []))));
  o.pyynnot = (window.__pyynnot || []).slice();
  return o;
}`;
const SIVU_COMPAT = '<!doctype html><meta charset="utf-8"><base href="file://' + JUURI + '/"><script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js"></script><script>' + SKENAARIO
  + 'skenaario(firebase.firestore()).then((r) => { window.__tulos = r; }, (e) => { window.__tulos = { virhe: String(e && e.stack || e) }; });</script>';
const SIVU_ESM = '<!doctype html><meta charset="utf-8"><base href="file://' + JUURI + '/"><script src="lib/tm_firestore_kaare.js"></script><script>window.__ev = []; window.__tmFsKoukut = [function (e) { if (e.vaihe === "loppu" || (e.vaihe === "alku" && e.tyyppi !== "kaare")) window.__ev.push(e.tyyppi + ":" + e.vaihe + ":" + e.polku); }];</script><script type="module">'
  + 'import * as A from "' + VENDOR + 'firebase-app.js"; import * as FS from "' + VENDOR + 'firebase-firestore.js";'
  + SKENAARIO + 'A.initializeApp({}); const k = window.TM_FIRESTORE_KAARE.tmFirestoreKaare(FS, FS.getFirestore());'
  + 'skenaario(k.db).then((r) => { window.__tulos = r; }, (e) => { window.__tulos = { virhe: String(e && e.stack || e) }; });</script>';

let selain, hak;
beforeAll(async () => { selain = await selainKaynnista(); hak = mkdtempSync(join(tmpdir(), 'tm-m15-')); }, 30000);
afterAll(async () => { if (selain) await selain.close(); if (hak) rmSync(hak, { recursive: true, force: true }); }, 30000);

async function aja(html, esm) {
  const sk = await selain.newContext(), p = await sk.newPage(), virheet = [], pyynnot = [];
  p.on('pageerror', (e) => virheet.push(e.message)); p.on('request', (r) => pyynnot.push(r.url()));
  await p.route('**/*', (r) => {
    const u = r.request().url();
    if (/gstatic\.com\/firebasejs\/.*firebase-app-compat\.js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: STUB(CFG) });
    if (u.startsWith('file://') || u.startsWith('data:')) return r.continue();
    return r.abort();
  });
  if (esm) await asennaEsmReitti(p, STUB(CFG));
  const f = join(hak, (esm ? 'esm' : 'compat') + '.html'); writeFileSync(f, html);
  await p.goto('file://' + f, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__tulos, null, { timeout: 15000 });
  const tulos = await p.evaluate(() => window.__tulos), ev = await p.evaluate(() => window.__ev || []);
  await sk.close();
  return { tulos, ev, virheet, pyynnot };
}

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('M1.5 · testiharness: compat- ja ESM-reitti', () => {
  it('sama tynkäsivu compat- ja ESM-reitillä antaa saman tuloksen; ESM-reitti ei hae gstaticia; havaintokoukku näkee kutsut', async () => {
    const c = await aja(SIVU_COMPAT, false), e = await aja(SIVU_ESM, true);
    expect(c.tulos.virhe, 'compat').toBeUndefined(); expect(e.tulos.virhe, 'esm').toBeUndefined();
    expect(c.virheet).toEqual([]); expect(e.virheet).toEqual([]);
    expect(e.tulos).toEqual(c.tulos);
    expect(c.tulos.doc).toEqual([true, 'p1', 'Aatu']); expect(c.tulos.eiOle).toBe(false); expect(c.tulos.kysely).toEqual([2, false, ['p1', 'p2']]);
    expect(c.tulos.jalkeen).toBe('syöttö'); expect(c.tulos.snap).toEqual(['p1', 'p2', 'p9']); expect(c.tulos.vika).toContain('stub-vika');
    expect(c.tulos.kirj.length).toBeGreaterThanOrEqual(3);
    expect(e.pyynnot.filter((u) => /gstatic\.com/.test(u))).toEqual([]);
    expect(e.pyynnot.filter((u) => u.startsWith(VENDOR)).length).toBeGreaterThan(0);
    expect(e.ev).toEqual(expect.arrayContaining(['get:alku:seurat/demo/pelaajat/p1', 'get:loppu:seurat/demo/pelaajat/p1', 'getDocs:loppu:seurat/demo/pelaajat', 'update:alku:seurat/demo/pelaajat/p1', 'set:alku:seurat/demo/testi/a']));
    expect(c.ev).toEqual([]);   // compat-reitillä ei käärettä → ei koukkuja
  }, 60000);

  it('chrome_ajo.avaaSivu: vendor-tuonnit palvelee salliva ESM-tynkä (ei verkkoa, ei oikeaa SDK:ta)', async () => {
    const sel = await kaynnistaSelain();
    try {
      const html = '<!doctype html><script type="module">import * as A from "' + VENDOR + 'firebase-app.js"; import * as FS from "' + VENDOR + 'firebase-firestore.js"; import * as AU from "' + VENDOR + 'firebase-auth.js";'
        + 'window.__ok = [typeof A.initializeApp, typeof FS.getDoc, typeof FS.onSnapshot, typeof AU.signOut, FS.getFirestore() != null].join(",");</script>';
      const { p, virheet, sulje } = await avaaSivu(sel, { html }, { odota: () => window.__ok });
      try { expect(await p.evaluate(() => window.__ok)).toBe('function,function,function,function,true'); expect(virheet).toEqual([]); } finally { await sulje(); }
    } finally { await sel.close(); }
  }, 60000);

  it('perhe_sivu (opts.esm) ja kalenteri_sivu (opts.esm): tuontikartta vendor-osoitteille; ilman opts.esm sivu ennallaan', async () => {
    const html = '<!doctype html><html><head></head><body></body></html>';
    const ilman = readFileSync(perheSivu(html, JUURI, 'return 1'), 'utf8'), kanssa = readFileSync(perheSivu(html, JUURI, 'return 1', { esm: true }), 'utf8');
    expect(ilman).not.toContain('importmap'); expect(kanssa).toContain('type="importmap"'); expect(kanssa).toContain(VENDOR + 'firebase-firestore.js');
    const m = readFileSync(join(JUURI, 'TalentMaster_Master_v16.html'), 'utf8');
    expect(readFileSync(kalenteriSivu(m, JUURI, { deploy: false }), 'utf8')).not.toContain('importmap');   // M2m: ilman opts.esm Master käyttää oikeaa vendor-SDK:ta levyltä
    expect(readFileSync(kalenteriSivu(m, JUURI, { deploy: false, esm: true }), 'utf8')).toContain(VENDOR + 'firebase-functions.js');
    const sk = await selain.newContext(), p = await sk.newPage();
    try {
      const f = perheSivu(html, JUURI, 'return import("' + VENDOR + 'firebase-firestore.js").then(function (m) { if (typeof m.getDoc !== "function" || typeof m.writeBatch !== "function") throw new Error("ei tynkää"); })', { esm: true });
      await p.goto('file://' + f); await p.waitForSelector('#probe-out', { state: 'attached', timeout: 15000 });
      expect(await p.locator('#probe-out').textContent()).toBe('ok');
    } finally { await sk.close(); }
  }, 60000);
});
