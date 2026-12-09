/* Master: näkymien piirrot kylmässä avauksessa (9.12.2026; staging 46 piirtoa #sDash:ssa → tavoite < 10).
   (1) Piilossa olevat näkymät (Kausi, Kehitys, Tänään, Kalenteri; Inboxin lista; Koti/Havainnot/Pulssi/Testit) eivät piirry datavaiheissa vaan vasta kun setWs avaa ne.
   (2) Avattaessa sisältö = sama kuin tuore piirto (ei vanhentunutta). (3) tmNavBadge ei piirrä navia uudelleen samalla arvolla.
   Oikea sivu file://-osoitteesta, Firebase-SDK = kt_sivu.mjs:n muististubi (ei verkkoa); vain keksityt nimet. Pohja kuten master_valmentaja_luvut_selain.test.js. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join } from 'path';
import { createRequire } from 'module';
import { STUB, selainKaynnista, CHROME, JUURI } from './helpers/kt_sivu.mjs';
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
  await p.addInitScript(() => { window.__piirrot = []; const d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML'); Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { try { if (String(v).length > 500 && this.closest && this.closest('#sDash')) window.__piirrot.push(this.id || this.className); } catch (e) {} d.set.call(this, v); } }); });
  await p.goto(SIVU, { waitUntil: 'load' });
  await p.waitForFunction(() => (window.__pyynnot || []).some((x) => /\/lista_joukkue(\/|$)|\/pelaajat$/.test(x)), null, { timeout: 15000 });
  await p.waitForTimeout(2500);   // avauksen jälkeiset piirrot ja myöhemmät haut ehtivät
  const luvut = () => p.evaluate(() => { const k = {}; (window.__pyynnot || []).forEach((x) => { const a = x.split('/').map((s, i) => (i % 2 ? '*' : s)).join('/'); k[a] = (k[a] || 0) + 1; }); return { kutsut: k, dokit: Object.assign({}, window.__dokit), yht: (window.__pyynnot || []).length }; });
  return { sk, p, virheet, luvut };
}

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('Master: piirrot kylmässä avauksessa', () => {
  beforeAll(async () => { selain = await selainKaynnista(); }, 30000);
  afterAll(async () => { if (selain) await selain.close(); });

  it('valmentaja: ensipiirrot < 10, piilonäkymät tyhjiä kunnes avataan; avattaessa sisältö = tuore piirto', async () => {
    const { sk, p, virheet } = await avaa('valmentaja', OMAT);
    try {
      const piirrot = await p.evaluate(() => window.__piirrot.slice());
      expect(virheet).toEqual([]);
      expect(piirrot.length).toBeLessThan(10);
      expect(piirrot.filter((x) => x !== 'kotiView')).toEqual([]);   // vain näkyvä Koti piirtyy
      for (const id of ['calWeek', 'seasonJoukkuejakso', 'actionList', 'inboxList']) expect([id, await p.evaluate((i) => document.getElementById(i).innerHTML.length, id)]).toEqual([id, 0]);
      for (const v of ['cal', 'season', 'dev', 'today']) {
        await p.evaluate((x) => setWs(x), v); await p.waitForTimeout(600);
        const eka = await p.evaluate((x) => document.querySelector('.ws-view[data-view="' + x + '"]').innerHTML.replace(/\s+/g, ' '), v);
        expect(eka.length).toBeGreaterThan(200);
        await p.evaluate((x) => ({ cal: renderCal, season: renderSeason, dev: renderDev, today: renderToday })[x](), v); await p.waitForTimeout(600);
        expect(await p.evaluate((x) => document.querySelector('.ws-view[data-view="' + x + '"]').innerHTML.replace(/\s+/g, ' '), v)).toBe(eka);
      }
      expect(await p.evaluate(() => document.getElementById('seasonJoukkuejakso').textContent)).toContain('Testijoukkue T0');
      expect(await p.evaluate(() => (window.__pyynnot || []).filter((x) => /\/joukkueet\/[^/]+$/.test(x)).length)).toBeGreaterThan(0);
    } finally { await sk.close(); }
  }, 60000);

  it('talenttivalmentaja: ensipiirrot < 10 ja Kalenteri piirtyy avattaessa', async () => {
    const { sk, p, virheet } = await avaa('talenttivalmentaja', []);
    try {
      expect((await p.evaluate(() => window.__piirrot.length))).toBeLessThan(10);
      expect(await p.evaluate(() => document.getElementById('calWeek').innerHTML.length)).toBe(0);
      await p.evaluate(() => setWs('cal')); await p.waitForTimeout(600);
      expect(await p.evaluate(() => document.getElementById('calWeek').innerHTML.length)).toBeGreaterThan(200);
      expect(virheet).toEqual([]);
    } finally { await sk.close(); }
  }, 60000);
});
