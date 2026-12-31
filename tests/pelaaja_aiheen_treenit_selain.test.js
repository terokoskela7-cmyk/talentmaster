/* PELAAJA · päivän treeni jakson aiheesta (PM 25.12.2026) — selaintesti: sivu lataa libit (aiheen taulukko + kasvupyrähdys) ennen moottoria; Kenttä (lippu päällä) ja vanha Tänään (lippu pois) näyttävät saman aiheen treenin;
   jakson aiheen treenillä ei näytetä testidatan kehityskohdetta eikä "jaksosta"-lähdemerkintää pelaajalle. Synteettinen pelaaja (ALEX). */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
import { ALEX } from '../tools/i18n/sv_fixtuuri.mjs';
const SIVU = join(dirname(fileURLToPath(import.meta.url)), '..', 'TalentMaster_Pelaaja_v7.html');

describe.skipIf(!CHROME_KAYTOSSA)('Pelaaja · päivän treeni jakson aiheesta (selain)', () => {
  let selain;
  beforeAll(async () => { selain = await kaynnistaSelain(); }, 60000);
  afterAll(async () => { if (selain) await selain.close(); });
  const avaa = async (avain, kentta, w = 390, h = 844, lisa) => {
    const a = await avaaSivu(selain, { tiedosto: SIVU }, { viewport: { width: w, height: h }, odota: () => typeof draw === 'function' && typeof valitsePaivanHarjoite === 'function' });
    await a.p.evaluate(({ pel, avain, kentta }) => {
      localStorage.setItem('tm_pelaaja_tervetullut_' + pel.id, '1'); localStorage.setItem('tm_pwa_kehote_ohitettu', String(Date.now()));
      pel.jaksofokus = avain ? { konsepti_avain: avain, konsepti_nimi: { y_h1: 'Haltuunotto', y_h9: 'Viimeistely', y_p1: '1v1-puolustaminen' }[avain] || 'Aihe', alku: _paivaIso(), kesto_vk: 4, osat: [{ teksti: 'Ensimmäinen osa' }] } : undefined;
      delete pel.luotu; pel.syntymaVuosi = 2013;
      _isDemoUser = false; _uloskirjautunut = false; _pelaaja = pel; window._seuraId = pel.seuraId;
      _ladattu.k1liput = true; window._p7Liput = !!kentta; _sc = 'a1'; _tab = 'tanaan'; draw();
      document.querySelectorAll('.fc-ov,#thOv,[id*=Tervetul]').forEach((e) => e.remove());
    }, { pel: Object.assign({ id: 'x1' }, ALEX, lisa || {}), avain, kentta });
    await a.p.waitForTimeout(300);
    return a;
  };
  it('libit ladattu ennen moottoria: TM_AIHEEN_TREENIT + TM_KASVUPYRAHDYS; ei sivuvirheitä', async () => {
    const { p, sulje } = await avaa('y_h1', true);
    const m = await p.evaluate(() => ({ aihe: typeof TM_AIHEEN_TREENIT, kp: typeof TM_KASVUPYRAHDYS, t: valitsePaivanHarjoite(_pelaaja, window.PANKKI, _paivaIso(), null, { jaksoEnsin: true }) }));
    expect(m.aihe).toBe('object'); expect(m.kp).toBe('object'); expect(m.t.aiheesta).toBe(true);
    await sulje();
  }, 60000);
  for (const [avain, nimi] of [['y_h1', null], ['y_h9', null], ['y_p1', '1v1-peli']]) for (const kentta of [true, false]) {
    it(avain + ' · lippu kentta ' + (kentta ? 'päällä (Kenttä)' : 'pois (vanha Tänään)') + ': päivän treeni on aiheen treeni; ei testidatan kehityskohdetta eikä lähdemerkintää', async () => {
      const { p, sulje } = await avaa(avain, kentta);
      const m = await p.evaluate(() => { const t = valitsePaivanHarjoite(_pelaaja, window.PANKKI, _paivaIso(), window._p7SeuraPankki || null, { jaksoEnsin: true }); return { t, teksti: document.body.innerText }; });
      expect(m.t.aiheesta).toBe(true);
      expect(m.teksti, 'treenin nimi näkyy').toContain(m.t.nimi);
      if (nimi) expect(m.t.nimi).toContain(nimi);
      if (avain === 'y_h1') { expect(m.t.nimi).not.toMatch(/Maestro|Railgun|Shadowstep|Titan/); expect(m.teksti).not.toMatch(/(Maestro|Railgun|Shadowstep|Titan) [—–-] /); }   // KEHON TREENIT PR 1: profiilin nimi pois treenin otsikosta
      expect(m.teksti).not.toMatch(/\bjaksosta\b/i);   // seuran treenin merkintä; aiheen treenillä ei lähdettä pelaajalle
      await sulje();
    }, 60000);
  }
  it('ilman jaksoa päivän treeni on testidatan mukainen (ei aiheesta), sama kuin ennen', async () => {
    const { p, sulje } = await avaa(null, true);
    const t = await p.evaluate(() => valitsePaivanHarjoite(_pelaaja, window.PANKKI, _paivaIso(), null, { jaksoEnsin: true }));
    expect(t.aiheesta).toBeUndefined(); await sulje();
  }, 60000);
});
