/* K1-2 · Polku-välilehden "Harjoittelu" oikealla sivulla (Playwright + Chrome), valmentajan ja VP:n roolilla. Firebase stubattu (tests/helpers/kt_sivu.mjs), ei ulkoverkkoa.
   Data: 3 aamutreeniä viikolla 43/2026 (sivun kello 19.10.2026) (kertymädokumentti = Aug–Jul-lokero, sama muoto kuin tuotannossa). Sama luku kuin pelaajan/huoltajan callablella (functions/harjoituskertyma.js). */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { kaynnista, selainKaynnista, CHROME } from './helpers/kt_sivu.mjs';
const require = createRequire(import.meta.url);
const HK = require('../lib/tm_harjoituskertyma.js'), FHK = require('../functions/harjoituskertyma.js');
const SUODATA = (v) => v.filter((e) => !/sentry|integrity|Failed to load resource|net::ERR/i.test(e));
const odota = (p) => p.waitForSelector('[data-kt-polku]', { timeout: 15000 });
const NYT = new Date(2026, 9, 19, 12, 0).getTime(), ISO = '2026-10-19';   // sama kiinteä kello kuin tests/helpers/kt_sivu.mjs (sivun Date on 19.10.2026)
const kori = (aamu) => ({ treeni: { paik: 0, myoh: 0, poissa: { sairas: 0, estynyt: 0, muu: 0 }, ei_kirjattu: 0 }, aamu: { paik: aamu, myoh: 0, poissa: { sairas: 0, estynyt: 0, muu: 0 }, ei_kirjattu: 0 }, omatoimi: { n: 0, min: 0 }, srpe: null });
const VK = HK.tmKertymaVkAvain(ISO), MA = HK.tmKertymaVkRajat(ISO).ma;
const LOKERO = 'kertyma_' + HK.tmKertymaKausiAvain(MA);   // viikon maanantai ratkaisee dokumentin
const POLKU = 'seurat/demo/pelaajat/p2/kooste/';
const DOKIT = { [POLKU + LOKERO]: { kausi: LOKERO.slice(8), viikot: { [VK]: kori(3) } } };
const avaa = (selain, opts) => kaynnista(selain, Object.assign({ hash: '#pelaaja/p2/tanaan', dokit: DOKIT }, opts || {}));
const koosteLuvut = (p) => p.evaluate(() => window.__pyynnot.filter((x) => /\/kooste\//.test(x)).length);
const sarakkeet = (p) => p.locator('[data-kt-harjoittelu] .hk-sarakkeet > div').evaluateAll((l) => l.map((d) => Array.from(d.querySelectorAll('.hk-rivi')).map((r) => Array.from(r.children).map((c) => c.textContent.trim()).join(' '))));
async function callable() {   // pelaajan/huoltajan polku samasta datasta
  const store = { 'seurat/demo': { nimi: 'Demo FC' }, 'seurat/demo/pelaajat/p2': { etunimi: 'Bertta', suostumusTila: 'annettu' } };
  Object.keys(DOKIT).forEach((k) => { store[k] = DOKIT[k]; });
  const doc = (polku) => ({ get: async () => ({ exists: store[polku] !== undefined, data: () => store[polku] }), collection: (c) => ({ doc: (id) => doc(polku + '/' + c + '/' + id) }) });
  class HttpsError extends Error { constructor(c, m) { super(m); this.code = c; } }
  const kas = FHK.luoKertymaKasittelija({ db: { collection: (c) => ({ doc: (id) => doc(c + '/' + id) }) }, HttpsError, nyt: () => NYT });
  return (await kas({ seuraId: 'demo', pelaajaId: 'p2' }, { auth: { uid: 'x', token: { rooli: 'pelaaja', pelaajaSeuraId: 'demo', pelaajaId: 'p2' } } })).kertyma;
}
describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('K1-2 · Polku: Harjoittelu', () => {
  for (const rooli of ['valmentaja', 'vp']) {
    it(rooli.toUpperCase() + ': 3 aamutreeniä → "Aamutreenit 3/3" 4 viikkoa- ja Kausi-sarakkeessa, sama luku kuin callablella; TM_PELIKAUSI ladattu; Polku 1–2 lukua, muut välilehdet 0; paikka Tämä viikon jälkeen', async () => {
      const selain = await selainKaynnista(); try {
        const { sk, p, virheet } = await avaa(selain, { rooli });
        await p.waitForSelector('.kt-nimi', { timeout: 15000 }); await p.waitForTimeout(400);
        expect(await p.evaluate(() => typeof window.TM_PELIKAUSI && typeof window.TM_PELIKAUSI.tmPelikausi)).toBe('function');
        expect(await koosteLuvut(p)).toBe(0);   // Tänään: ei kertymälukuja
        await p.evaluate(() => window._ktValilehti('p2', 'polku')); await odota(p); await p.waitForSelector('[data-kt-harjoittelu="ok"]', { timeout: 10000 });
        const luvut = await koosteLuvut(p); expect(luvut).toBeGreaterThanOrEqual(1); expect(luvut).toBeLessThanOrEqual(2);
        await expect.poll(async () => { const [a, b] = await sarakkeet(p); return (a || []).includes('Aamutreenit 3/3') && (b || []).includes('Aamutreenit 3/3'); }, { timeout: 8000 }).toBe(true);
        const k = await callable(); expect(k.vk4.aamu.lasna).toBe(3); expect(k.vk4.aamu.yht).toBe(3); expect(k.kausi.aamu.lasna).toBe(3); expect(k.kausi.aamu.yht).toBe(3);   // sama luku kuin pelaajalla ja huoltajalla
        const jarj = await p.locator('.kt-jana > .kt-jr .kt-eb').evaluateAll((l) => l.map((x) => x.textContent)); const i = jarj.findIndex((x) => /^Tämä viikko/.test(x)); expect(i).toBeGreaterThanOrEqual(0); expect(jarj[i + 1]).toBe('Harjoittelu');
        expect(jarj.indexOf('Historia')).toBeGreaterThan(i + 1);
        await p.evaluate(() => window._ktValilehti('p2', 'profiili')); await p.waitForTimeout(400); await p.evaluate(() => window._ktValilehti('p2', 'tanaan')); await p.waitForTimeout(400);
        expect(await koosteLuvut(p)).toBe(luvut);   // muut välilehdet 0; Polun uudelleenavaus käyttää välimuistia
        expect(SUODATA(virheet)).toEqual([]); await sk.close();
      } finally { await selain.close(); }
    }, 120000);
  }
  it('PELAAJAN SILMIN: pelaajan oman sovelluksen kortti ("Tällä kaudella: 3 aamutreeniä"), luvut näkyvissä, ei 4 vk/Kausi-sarakkeita eikä poissaolon syitä', async () => {
    const selain = await selainKaynnista(); try {
      const { sk, p, virheet } = await avaa(selain, { hash: '#pelaaja/p2/polku' }); await odota(p); await p.waitForSelector('[data-kt-harjoittelu="ok"]', { timeout: 10000 });
      await p.evaluate(() => window._ktSilmin()); await p.waitForSelector('#ktNakyma.kt-silmin [data-kt-harjoittelu="ok"] .hk-kortti', { timeout: 10000 }); await p.waitForTimeout(300);
      const t = await p.locator('[data-kt-harjoittelu]').innerText(); expect(t).toContain('Tällä kaudella: 3 aamutreeniä'); expect(await p.locator('[data-kt-harjoittelu] .hk-sarakkeet').count()).toBe(0); expect(t).not.toMatch(/Poissa ilmoitettu|ei kirjattu/);
      expect(await p.locator('[data-kt-harjoittelu] .kt-hk').count()).toBe(0);   // silmin-tilan lukupiilotus ei koske tätä kohtaa: pelaaja näkee omat lukunsa
      expect(SUODATA(virheet)).toEqual([]); await sk.close();
    } finally { await selain.close(); }
  }, 120000);
  it('SV-TILA, kertymässä DATAA: ruotsinkielisessä Polussa ei yhtään suomenkielistä kertymätekstiä (otsikko, sarakkeet, poissaolot, palkkien selite); sama pelaajan silmin (PM 31.12.2026)', async () => {
    const k = (o) => Object.assign({ paik: 0, myoh: 0, poissa: { sairas: 0, estynyt: 0, muu: 0 }, ei_kirjattu: 0 }, o);
    const rikas = { treeni: k({ paik: 2, poissa: { sairas: 1, estynyt: 1, muu: 0 }, ei_kirjattu: 1 }), aamu: k({ paik: 1 }), ryhma: k({ paik: 1 }), ottelu: k({ paik: 1 }), omatoimi: { n: 2, min: 60 }, srpe: null };
    const dokit = { 'seurat/demo': { nimi: 'Demo FC', kieli: 'sv' }, [POLKU + LOKERO]: { kausi: LOKERO.slice(8), viikot: { [VK]: rikas } } };
    const FI_SANAT = ['Harjoittelu', 'Joukkueharjoitukset', 'Ryhmätreenit', 'Aamutreenit', 'Ottelut', 'Omatoimiset', 'Poissa ilmoitettu', 'sairas', 'estynyt', '4 viikkoa', 'Kausi', 'Ohjattu', 'Omatoiminen', 'Viikoittainen harjoittelu', 'Tällä kaudella', 'treeniä', 'aamutreeniä', 'ottelua', 'omatoimista', 'Kertymä alkaa näkyä', 'Kirjaa läsnäolot', 'läsnäoloja ei kirjattu', 'Ei vielä kirjauksia', 'ei kirjattu'];
    const selain = await selainKaynnista(); try {
      const { sk, p, virheet } = await avaa(selain, { hash: '#pelaaja/p2/polku', dokit }); await odota(p); await p.waitForSelector('[data-kt-harjoittelu="ok"]', { timeout: 10000 });
      await expect.poll(() => p.locator('[data-kt-harjoittelu]').innerText(), { timeout: 8000 }).toContain('Lagträningar');
      const luettu = async () => (await p.locator('[data-kt-harjoittelu]').evaluate((e) => e.parentElement.innerText))
      let t = await luettu(); expect(t).toMatch(/^träning\s*4 veckor/i); expect(t).toMatch(/Lagträningar\s*2\/4/); expect(t).toContain('Anmäld frånvaro: 1 sjuk · 1 förhindrad'); expect(t).toContain('1 ej registrerad'); expect(t).toContain('Matcher');
      for (const fi of FI_SANAT) expect(t, fi).not.toContain(fi);
      await p.evaluate(() => window._ktSilmin()); await p.waitForSelector('#ktNakyma.kt-silmin [data-kt-harjoittelu="ok"] .hk-kortti', { timeout: 10000 }); await p.waitForTimeout(300);
      t = await luettu(); expect(t).toContain('Den här säsongen'); expect(t).toMatch(/träningar|morgonträningar|matcher|egna träningar/);
      for (const fi of FI_SANAT) expect(t, fi).not.toContain(fi);
      expect(SUODATA(virheet)).toEqual([]); await sk.close();
    } finally { await selain.close(); }
  }, 120000);
  it('SV-TILA, kertymä TYHJÄ ja "4 viikkoa" tyhjä (vain vanhaa dataa): "Inga registreringar ännu" / ruotsinkielinen tyhjä tila, ei suomenkielisiä kertymätekstejä (issue #1435: Kehitystyöpöytä ei lataa tm_henkilosto_i18n)', async () => {
    const VANHA = '2026-09-01', VK0 = HK.tmKertymaVkAvain(VANHA), LOK0 = 'kertyma_' + HK.tmKertymaKausiAvain(HK.tmKertymaVkRajat(VANHA).ma);
    const k = (o) => Object.assign({ paik: 0, myoh: 0, poissa: { sairas: 0, estynyt: 0, muu: 0 }, ei_kirjattu: 0 }, o);
    const vanha = { treeni: k({ paik: 2 }), aamu: k(), ryhma: k(), ottelu: k(), omatoimi: { n: 0, min: 0 }, srpe: null };
    const FI = ['Ei vielä kirjauksia', 'Kertymä alkaa näkyä', 'Kausi on vasta alussa', 'Harjoittelu', 'Joukkueharjoitukset', '4 viikkoa', 'Ohjattu', 'Omatoiminen', 'Viikoittainen harjoittelu', 'Kirjaa läsnäolot', 'läsnäoloja ei kirjattu'];
    const selain = await selainKaynnista(); try {
      for (const [nimi, dokit, odotus] of [
        ['täysin tyhjä kertymä', { 'seurat/demo': { nimi: 'Demo FC', kieli: 'sv' } }, /Sammanställningen visas/],
        ['vain vanhaa dataa (4 vk -sarake tyhjä)', { 'seurat/demo': { nimi: 'Demo FC', kieli: 'sv' }, [POLKU + LOK0]: { kausi: LOK0.slice(8), viikot: { [VK0]: vanha } } }, /Inga registreringar ännu/]]) {
        const { sk, p, virheet } = await avaa(selain, { hash: '#pelaaja/p2/polku', dokit }); await odota(p); await p.waitForSelector('[data-kt-harjoittelu="ok"]', { timeout: 10000 });
        await p.waitForTimeout(400); const t = await p.locator('[data-kt-harjoittelu]').evaluate((e) => e.parentElement.innerText);
        expect(t, nimi).toMatch(odotus); for (const fi of FI) expect(t, nimi + ': ' + fi).not.toContain(fi);
        expect(SUODATA(virheet), nimi).toEqual([]); await sk.close();
      }
    } finally { await selain.close(); }
  }, 120000);
  it('TYHJÄ TILA näytetään; LUKUVIRHE piilottaa kohdan (ei virhebanneria)', async () => {
    const selain = await selainKaynnista(); try {
      const a = await avaa(selain, { hash: '#pelaaja/p2/polku', dokit: {} }); await odota(a.p); await a.p.waitForSelector('[data-kt-harjoittelu="ok"]', { timeout: 10000 });
      expect(await a.p.locator('[data-kt-harjoittelu]').innerText()).toContain('Kertymä alkaa näkyä'); await a.sk.close();
      const b = await avaa(selain, { hash: '#pelaaja/p2/polku', vika: ['/kooste/'] }); await odota(b.p); await b.p.waitForSelector('[data-kt-viikko="ok"]', { timeout: 10000 }); await b.p.waitForTimeout(500);
      expect(await b.p.locator('[data-kt-harjoittelu]').count()).toBe(0); expect(await b.p.locator('[data-kt-polku]').innerText()).not.toContain('Harjoittelu'); await b.sk.close();
    } finally { await selain.close(); }
  }, 120000);
});
