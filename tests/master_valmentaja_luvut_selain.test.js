/* Master: valmentajan Firestore-luvut kylmässä avauksessa (8.12.2026; staging valmentaja1 192 lukua → tavoite selvästi < 72).
   (1) Rooli 'valmentaja' lukee joukkuedokumenteista VAIN omansa (kayttajat.joukkueet, id-in-kysely), ei koko kokoelmaa; SA/VP/talenttivalmentaja edelleen koko kokoelman (valitsin "Kaikki joukkueet").
   (2) Joukkuejakso (_mJjRender) ratkaisee joukkueen id:n joukkuedokumenteista → ei koko kokoelman lukua, kun doc-id ≠ nimestä johdettu tunniste (kuormadata: kuorma_s01_… vs. "Testijoukkue …").
   (3) Pulssin kertymäkoosteet luetaan vasta kun Pulssi-näkymä avataan (ei jokaisessa _paivitaKaikkiNakymat-piirrossa).
   (4) Harjoitusprioriteetti luetaan kerran per joukkue (piirto kutsuu _renderTodayFokusia monesti).
   (5) Varapolku: jos oma tunniste ei löydy (legacy: nimi id:n paikalla), luetaan koko kokoelma kuten ennen.
   Oikea sivu file://-osoitteesta, Firebase-SDK = kt_sivu.mjs:n muististubi (ei verkkoa); vain keksityt nimet. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join } from 'path';
import { createRequire } from 'module';
import { STUB, selainKaynnista, CHROME, JUURI } from './helpers/kt_sivu.mjs';
import { asennaEsmReitti } from './helpers/firebase_tynkat.mjs';
const require = createRequire(import.meta.url);
globalThis.window = globalThis.window || globalThis;
require('../lib/tm_joukkue.js');
const LY = require('../lib/tm_lista_yhteenveto.js');
const SIVU = 'file://' + join(JUURI, 'TalentMaster_Master_v16.html');
const J = Array.from({ length: 25 }, (_, i) => 'kuorma_s01_t' + i), NIMI = (id) => 'Testijoukkue T' + id.split('_t').pop();
const OMAT = J.filter((_, k) => k % 6 === 0);   // 5 omaa joukkuetta

function dokit(rooli, omat) {
  const D = { 'seurat/demo': { nimi: 'Demo FC', kieli: 'fi' }, 'seurat/demo/liput/julkiset': { lista_yhteenveto: true, kentta: true } };
  J.forEach((id) => { D['seurat/demo/joukkueet/' + id] = { nimi: NIMI(id) }; });
  let n = 0; for (const j of J) for (let k = 0; k < 6; k++) { n++; D['seurat/demo/pelaajat/p' + n] = { etunimi: 'Pelaaja' + n, sukunimi: 'Keksitty' + n, syntymaVuosi: 2013, sukupuoli: 'M', joukkue: NIMI(j), joukkueet: [j] }; }
  const pel = Object.keys(D).filter((k) => /^seurat\/demo\/pelaajat\/[^/]+$/.test(k)).map((k) => ({ id: k.split('/').pop(), data: D[k] }));
  LY.tmListaJoukkueDokumentit(pel, J.map((id) => ({ id, nimi: NIMI(id) })), Date.now()).forEach((d) => { d.data.laskettu = Date.now(); D['seurat/demo/lista_joukkue/' + d.id] = d.data; });
  D['seurat/demo/kayttajat/u1'] = { rooli, joukkueet: omat, joukkueetNimet: omat.map((x) => J.indexOf(x) >= 0 ? NIMI(x) : x), joukkue: omat[0] ? (J.indexOf(omat[0]) >= 0 ? NIMI(omat[0]) : omat[0]) : null, etunimi: 'Testi', sukunimi: 'Valmentaja' };
  return D;
}

let selain;
async function avaa(rooli, omat) {
  const cfg = { dokit: dokit(rooli, omat), claims: { seuraId: 'demo', rooli }, kayttaja: {} };
  const sk = await selain.newContext({ viewport: { width: 1280, height: 900 } }), p = await sk.newPage(), virheet = [];
  p.on('pageerror', (e) => virheet.push(e.message));
  await p.route('**/*', (r) => {
    const u = r.request().url();
    if (/gstatic\.com\/firebasejs\/.*firebase-app-compat\.js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: STUB(cfg) });
    if (/gstatic\.com\/firebasejs\//.test(u) || /sentry-cdn\.com/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: '' });
    if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(u)) return r.fulfill({ contentType: 'text/css', body: '' });
    if (u.startsWith('file://') || u.startsWith('data:')) return r.continue();
    return r.abort();
  });
  await asennaEsmReitti(p, STUB(cfg));   // M2m: Master lataa Firebasen modulaarisena (vendor/firebase/<v>/*.js) → sama muististubi ESM-pinnan takana
  await p.goto(SIVU, { waitUntil: 'load' });
  await p.waitForFunction(() => (window.__pyynnot || []).some((x) => /\/lista_joukkue(\/|$)|\/pelaajat$/.test(x)), null, { timeout: 15000 });
  await p.waitForTimeout(2500);   // avauksen jälkeiset piirrot ja myöhemmät haut ehtivät
  const luvut = () => p.evaluate(() => { const k = {}; (window.__pyynnot || []).forEach((x) => { const a = x.split('/').map((s, i) => (i % 2 ? '*' : s)).join('/'); k[a] = (k[a] || 0) + 1; }); return { kutsut: k, dokit: Object.assign({}, window.__dokit), yht: (window.__pyynnot || []).length }; });
  return { sk, p, virheet, luvut };
}

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('Master: valmentajan luvut kylmässä avauksessa', () => {
  beforeAll(async () => { selain = await selainKaynnista(); }, 30000);
  afterAll(async () => { if (selain) await selain.close(); });

  it('valmentaja: joukkuedokumenteista vain omat (5/25), ei koko kokoelman lukua; valitsin = omat joukkueet; joukkuejakso löytää joukkueen; ei koosteita; prioriteetti kerran', async () => {
    const { sk, p, virheet, luvut } = await avaa('valmentaja', OMAT);
    try {
      const l = await luvut();
      expect(virheet).toEqual([]);
      expect(l.kutsut['seurat/*/joukkueet']).toBe(1);
      expect(l.dokit['seurat/*/joukkueet']).toBe(OMAT.length);
      expect(l.kutsut['seurat/*/pelaajat/*/kooste/*'] || 0).toBe(0);
      expect(l.kutsut['seurat/*/joukkueet/*/harjoitusprioriteetti/*'] || 0).toBe(0);   // 9.12.: Tänään piirtyy vasta avattaessa
      expect(await p.evaluate(() => [...document.querySelectorAll('#valm-joukkue-valitsin option')].map((o) => o.value).sort())).toEqual(OMAT.slice().sort());
      await p.evaluate(() => setWs('today')); await p.waitForTimeout(600);   // prioriteetti luetaan kerran per joukkue kun Tänään avataan, ei joka piirrolla
      expect(await p.evaluate(() => window.__pyynnot.filter((x) => /harjoitusprioriteetti/.test(x)).length)).toBe(1);
      await p.evaluate(() => setWs('season')); await p.waitForTimeout(600);   // joukkuejakso piirtyy kun Kausi avataan
      expect(await p.evaluate(() => document.getElementById('seasonJoukkuejakso').textContent)).toContain('Testijoukkue T0');
      expect(await p.evaluate(() => document.getElementById('seasonJoukkuejakso').textContent)).not.toMatch(/Joukkuedokumenttia ei ole|Pyydä VP:tä/);
      // Joukkuejakson doc-luku käyttää oikeaa doc-id:tä (ei nimestä johdettua testijoukkue_t0)
      expect(await p.evaluate(() => window.__pyynnot.filter((x) => /\/joukkueet\/[^/]+$/.test(x)).every((x) => /\/joukkueet\/kuorma_s01_t\d+$/.test(x)))).toBe(true);
      expect(l.yht).toBeLessThan(72);
    } finally { await sk.close(); }
  }, 60000);

  it('Pulssi avattaessa luetaan koosteet (siirretty, ei poistettu)', async () => {
    const { sk, p, virheet } = await avaa('valmentaja', OMAT);
    try {
      const ennen = await p.evaluate(() => window.__pyynnot.length);
      await p.evaluate(() => setWs('pulse'));
      await p.waitForTimeout(800);
      const uudet = await p.evaluate((e) => window.__pyynnot.slice(e).filter((x) => /\/kooste\//.test(x)).length, ennen);
      expect(uudet).toBe(6);   // oman joukkueen pelaajat
      expect(virheet).toEqual([]);
    } finally { await sk.close(); }
  }, 60000);

  it('talenttivalmentaja (koko seura): joukkuedokumentit edelleen koko kokoelmasta (valitsin "Kaikki joukkueet")', async () => {
    const { sk, virheet, luvut } = await avaa('talenttivalmentaja', []);
    try {
      const l = await luvut();
      expect(virheet).toEqual([]);
      expect(l.dokit['seurat/*/joukkueet']).toBe(25);
      expect(l.kutsut['seurat/*/joukkueet']).toBe(1);
    } finally { await sk.close(); }
  }, 60000);

  it('varapolku: oma tunniste ei ole doc-id (legacy-nimi id:n paikalla) → koko kokoelma, valmentaja näkee joukkueensa', async () => {
    const legacy = ['Testijoukkue T0', OMAT[1]];
    const { sk, p, virheet, luvut } = await avaa('valmentaja', legacy);
    try {
      const l = await luvut();
      expect(virheet).toEqual([]);
      expect(l.dokit['seurat/*/joukkueet']).toBe(1 + 25);   // in-kysely (1 osuma) + koko kokoelma
      await p.evaluate(() => setWs('season')); await p.waitForTimeout(600);
      expect(await p.evaluate(() => document.getElementById('seasonJoukkuejakso').textContent)).toContain('Testijoukkue T0');
    } finally { await sk.close(); }
  }, 60000);
});
