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
  /* Fonttivaraus (GitHubin ja Teron koneen fontit eroavat, sv · päättynyt ylitti +11 px): tilateksti pysyy kokonaisena (ei katkaisua) ja tilatekstin ja nappien väliin jää ≥ 20 px — tai napit rivittyvät omalle riville. */
  it('tilateksti ei katkea eikä ellipsoidu ja varaa on ≥ 20 px (fi + sv, kaikki tilat)', async () => {
    const selain = await selainKaynnista();
    try {
      for (const kieli of ['fi', 'sv']) for (const [nimi, o] of TILAT) {
        const { sk, p } = await kaynnista(selain, Object.assign({ leveys: 1024, korkeus: 900, dokit: { 'seurat/demo': { nimi: 'Demo FC', kieli } } }, o));
        await p.waitForSelector('.kt-ot', { timeout: 15000 });
        const m = await p.evaluate(() => {
          const chip = document.querySelector('.kt-ot .kt-chip[data-kt-rivitila]'), fyll = document.querySelector('.kt-ot-fyll'), cs = getComputedStyle(chip), c = chip.getBoundingClientRect(), f = fyll.getBoundingClientRect();
          const ensimmainen = Array.from(document.querySelector('.kt-ot-rivi').children).filter((e) => e !== chip && e.getBoundingClientRect().left >= f.right - 0.5 && e.getBoundingClientRect().width > 0)[0];
          const sama = !ensimmainen || Math.abs(ensimmainen.getBoundingClientRect().top - c.top) < c.height;   // napit samalla rivillä kuin tilateksti?
          return { katkeaa: chip.scrollWidth > chip.clientWidth + 0.5, rivita: c.height > 2 * parseFloat(cs.lineHeight || '0') + 8 && parseFloat(cs.lineHeight || '0') > 0, ellipsi: cs.textOverflow === 'ellipsis', vara: sama ? f.width : 99 };
        });
        expect(m.katkeaa, kieli + ' · ' + nimi).toBe(false); expect(m.ellipsi, kieli + ' · ' + nimi).toBe(false); expect(m.vara, kieli + ' · ' + nimi).toBeGreaterThanOrEqual(20);
        await sk.close();
      }
    } finally { await selain.close(); }
  }, 240000);
});
