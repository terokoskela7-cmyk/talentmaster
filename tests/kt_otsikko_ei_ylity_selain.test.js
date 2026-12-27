/* ALOITUSSIVU B: Kehitystyöpöydän otsikkorivi ei ylitä leveyttä 1024 px:llä missään jaksotilassa (fi + sv). Syy: vk 1:n rivitila oli "Jakso käynnissä · vk 1 · pelaajan lupaus odottaa" (+4 px);
   vahvistusvaihe poistettiin, rivitila on nyt aina "Jakso käynnissä · vk n/N". Tilat: viikot 1, 2, 3, 6 · päättynyt · valittavana · valinta tehty · ei jaksoa. */
import { describe, it, expect } from 'vitest';
import { kaynnista, selainKaynnista, CHROME, PELAAJAT } from './helpers/kt_sivu.mjs';
const JF = (o) => Object.assign({ konsepti_avain: 'y_h1', konsepti_nimi: 'Haltuunotto', kesto_vk: 6, lahde: 'valmentaja', domeeni: 'teknis_taktinen' }, o || {});
const TILAT = [
  ['vk 1', { jaksoPv: 2 }], ['vk 2', { jaksoPv: 9 }], ['vk 3', { jaksoPv: 16 }], ['vk 6', { jaksoPv: 37 }], ['päättynyt', { jaksoPv: 60 }],
  ['valittavana', { pelaajat: PELAAJAT.map((p) => (p.id === 'p2' ? Object.assign({}, p, { jaksofokus: JF({ tila: 'valittavana', alkoi: undefined }) }) : p)) }],
  ['valinta tehty', { pelaajat: PELAAJAT.map((p) => (p.id === 'p2' ? Object.assign({}, p, { jaksofokus: JF({ tila: 'valittavana', alkoi: undefined }), ydinvahvuus_valinta: { vaihtoehto: 'y_h1', valittu_pvm: '2026-10-10' } }) : p)) }],
  ['ei jaksoa', { pelaajat: PELAAJAT.map((p) => (p.id === 'p2' ? Object.assign({}, p, { jaksofokus: undefined }) : p)) }],
];
describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('Kehitystyöpöytä · otsikkorivi 1024 px (fi + sv)', () => {
  for (const kieli of ['fi', 'sv']) {
    it('kieli ' + kieli + ': ei vaakavieritystä eikä otsikkorivin ylitystä missään tilassa', async () => {
      const selain = await selainKaynnista();
      try {
        for (const [nimi, o] of TILAT) {
          const { sk, p } = await kaynnista(selain, Object.assign({ leveys: 1024, korkeus: 900, dokit: { 'seurat/demo': { nimi: 'Demo FC', kieli } } }, o));
          await p.waitForSelector('.kt-ot', { timeout: 15000 });
          const m = await p.evaluate(() => { const d = document.documentElement, ot = document.querySelector('.kt-ot'); return { sivu: d.scrollWidth - d.clientWidth, otsikko: ot ? ot.scrollWidth - ot.clientWidth : 0, rivi: Array.from(document.querySelectorAll('.kt-ot *')).filter((e) => e.getBoundingClientRect().right > d.clientWidth + 0.5).length }; });
          expect(m, kieli + ' · ' + nimi).toEqual({ sivu: 0, otsikko: 0, rivi: 0 }); await sk.close();
        }
      } finally { await selain.close(); }
    }, 180000);
  }
});
