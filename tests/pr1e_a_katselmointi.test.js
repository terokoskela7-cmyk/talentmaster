/**
 * PR 1e-A katselmoinnin korjaukset (briiffi "Katselmoinnin tulokset PR #1416"):
 *  1. tmPelaajanJoukkueId: kahden joukkueen pelaajalla valitaan jäsenyys, jonka nimi on pelaajan `joukkue`; muuten ensimmäinen.
 *  2. Joukkueen luonti ei kirjoita olemassa olevaan dokumenttiin (VP _vpPelUusiJoukkue, Seura tallennaJoukkue): transaktio + vapaa jatke.
 * Fixturet keksittyjä.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import vm from 'vm';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const lue = (p) => readFileSync(join(JUURI, p), 'utf8');
const J = require('../lib/tm_joukkue.js');
const JF = require('../functions/tm_joukkue.js');
function pura(src, t) { const i = src.indexOf(t); expect(i, t).toBeGreaterThan(-1); let d = 0; for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && !--d) return src.slice(i, k + 1); } throw new Error('sulkeet'); }

const DOCS = [{ id: 'x_p13', nimi: 'X P13' }, { id: 'x_p14', nimi: 'X P14' }];
describe('tmPelaajanJoukkueId — kahden joukkueen pelaaja', () => {
  for (const [nimi, M] of [['lib', J], ['functions', JF]]) {
    it(nimi + ': joukkue "X P13", joukkueet [x_p14, x_p13] → x_p13', () => {
      expect(M.tmPelaajanJoukkueId({ joukkue: 'X P13', joukkueet: ['x_p14', 'x_p13'] }, DOCS)).toBe('x_p13');
    });
    it(nimi + ': joukkue = id tai nimi ei jäsenyyksissä → ensimmäinen; nimi ei lisää jäsenyyttä', () => {
      expect(M.tmPelaajanJoukkueId({ joukkue: 'x_p13', joukkueet: ['x_p14', 'x_p13'] }, DOCS)).toBe('x_p13');
      expect(M.tmPelaajanJoukkueId({ joukkue: 'X P13', joukkueet: ['x_p14'] }, DOCS)).toBe('x_p14');
      expect(M.tmPelaajanJoukkueId({ joukkueet: ['x_p14', 'x_p13'] }, DOCS)).toBe('x_p14');
      expect(M.tmPelaajanJoukkueId({ joukkueet: [] }, DOCS)).toBeNull();
    });
  }
  it('lib ja functions identtiset', () => { expect(lue('functions/tm_joukkue.js')).toBe(lue('lib/tm_joukkue.js')); });
});

function fakeDb(alku) {
  const store = new Map(Object.entries(alku));
  const ref = (path) => ({ path, set() { throw new Error('suora set ilman transaktiota: ' + path); } });
  const col = (base) => ({ doc: (id) => ref(base + '/' + id) });
  const db = { store, collection: () => ({ doc: () => ({ collection: () => col('seurat/s/joukkueet') }) }),
    async runTransaction(fn) {
      const kirj = [];
      const tx = { async get(r) { const v = store.get(r.path); return { exists: v !== undefined, data: () => v }; }, set(r, d) { kirj.push([r.path, d]); } };
      const t = await fn(tx); kirj.forEach(([p, d]) => store.set(p, d)); return t;
    } };
  return db;
}
const PRE = 'seurat/s/joukkueet/';
const ALKU = () => ({ [PRE + 'x_p10']: { nimi: 'X P11', vanha: true } });

describe('VP _vpPelUusiJoukkue — ei kirjoita olemassa olevaan', () => {
  const VP = lue('TalentMaster_VP_v25.html');
  async function aja(nimi, db) {
    const toastit = [], sb = { t: () => '', tmNormJoukkueAvain: J.tmNormJoukkueAvain, db, _seuraId: 's', _joukkueNimet: {}, toast: (m, t) => toastit.push([m, t]), vpT: (x) => x, prompt: () => nimi,
      _vpPelTaytaKohdeValitsin() {}, document: { getElementById: () => ({}) }, firebase: { firestore: { FieldValue: { serverTimestamp: () => 'TS' } } } };
    vm.createContext(sb); vm.runInContext(pura(VP, 'async function _vpPelUusiJoukkue('), sb); await vm.runInContext('_vpPelUusiJoukkue()', sb); return { sb, toastit };
  }
  it('x_p10 on nimeltään "X P11"; uusi "X P10" → vanha dokumentti ei muutu, uusi saa vapaan jatkeen', async () => {
    const db = fakeDb(ALKU()); const { sb } = await aja('X P10', db);
    expect(db.store.get(PRE + 'x_p10')).toEqual({ nimi: 'X P11', vanha: true });
    expect(db.store.get(PRE + 'x_p10_2').nimi).toBe('X P10');
    expect(sb._joukkueNimet.x_p10_2).toBe('X P10'); expect('x_p10' in sb._joukkueNimet).toBe(false);
  });
  it('vapaa tunniste käytetään sellaisenaan; seuraava varattu → _3', async () => {
    const db = fakeDb({}); await aja('X P10', db); expect(db.store.has(PRE + 'x_p10')).toBe(true);
    const db2 = fakeDb({ ...ALKU(), [PRE + 'x_p10_2']: { nimi: 'Muu' } }); await aja('X P10', db2);
    expect(db2.store.get(PRE + 'x_p10_3').nimi).toBe('X P10'); expect(db2.store.get(PRE + 'x_p10_2')).toEqual({ nimi: 'Muu' });
  });
  it('lähdekoodissa ei merge:true-kirjoitusta luonnissa', () => { expect(pura(VP, 'async function _vpPelUusiJoukkue(')).not.toMatch(/merge:\s*true/); });
});

describe('Seura tallennaJoukkue — ei korvaa olemassa olevaa', () => {
  const SH = lue('seura/seura_hallinta.js');
  it('x_p10 "X P11" olemassa; uusi id x_p10 → vanha ei muutu, uusi x_p10_2', async () => {
    const db = fakeDb(ALKU()); const arvot = { jouk_nimi: 'X P10', jouk_ika: 'P10', jouk_id: 'x_p10', jouk_vuosi: '2016' };
    const toastit = [], sb = { t: () => '', tmNormJoukkueAvain: J.tmNormJoukkueAvain, db, tila: { seuraId: 's' }, tmHT: (x) => x, naytaModalVirhe: (a, m) => toastit.push(m), naytaToast: (m) => toastit.push(m), suljeModal() {},
      document: { getElementById: (id) => (id in arvot ? { value: arvot[id] } : { disabled: false, textContent: '' }) }, firebase: { firestore: { FieldValue: { serverTimestamp: () => 'TS' } } } };
    vm.createContext(sb); vm.runInContext(pura(SH, 'async function tallennaJoukkue('), sb); await vm.runInContext('tallennaJoukkue()', sb);
    expect(db.store.get(PRE + 'x_p10')).toEqual({ nimi: 'X P11', vanha: true });
    expect(db.store.get(PRE + 'x_p10_2')).toMatchObject({ nimi: 'X P10', ikaryhma: 'P10', vuosi: '2016' });
  });
});
