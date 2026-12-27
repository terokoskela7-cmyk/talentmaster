/* PELAAJA · kirjaukset (CODE_BRIEF_PELAAJA_KIRJAUKSET) — selaintesti 393 × 852: mennyt päivä (virhe näkyy / onnistuminen kuitataan) ja Meistä-sivun tyhjä tila. TM_KUVAT=hakemisto → kuvat sinne. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
import { ALEX } from '../tools/i18n/sv_fixtuuri.mjs';
const SIVU = process.env.TM_SIVU_VERTAILU || join(dirname(fileURLToPath(import.meta.url)), '..', 'TalentMaster_Pelaaja_v7.html');
const KUVAT = process.env.TM_KUVAT || '';

describe.skipIf(!CHROME_KAYTOSSA)('Pelaaja · kirjaukset (selain)', () => {
  let selain, a;
  beforeAll(async () => {
    selain = await kaynnistaSelain();
    a = await avaaSivu(selain, { tiedosto: SIVU }, { viewport: { width: 393, height: 852 }, odota: () => typeof draw === 'function' });
    await a.p.evaluate((pel) => { localStorage.setItem('tm_pelaaja_tervetullut_' + pel.id, '1'); localStorage.setItem('tm_pwa_kehote_ohitettu', String(Date.now())); window.__pel = pel; }, Object.assign({ id: 'x' }, ALEX));
  }, 60000);
  afterAll(async () => { if (a) await a.sulje(); if (selain) await selain.close(); });
  const kuva = async (nimi) => { if (KUVAT) await a.p.screenshot({ path: join(KUVAT, nimi + '.png') }); };
  /* db-tynkä: kirjaukset/{pvm}.get() → ei dokumenttia; .set() → virhe (koodi) tai ok. Kirjoitukset kerätään window.__kirj:iin. */
  const alusta = (virhe) => a.p.evaluate((virhe) => {
    window.__kirj = [];
    const dok = (id) => ({ get: async () => ({ exists: false, data: () => undefined }), set: async (o) => { if (virhe) throw Object.assign(new Error('x'), { code: virhe }); window.__kirj.push({ id, o }); } });
    const kok = { doc: dok, orderBy() { return kok; }, limit() { return kok; }, get: async () => ({ docs: [], size: 0 }) };
    window._db = { collection: () => ({ doc: () => ({ collection: () => ({ doc: () => ({ collection: () => kok }) }) }) }) };
    const pel = JSON.parse(JSON.stringify(window.__pel)); delete pel.luotu;
    _isDemoUser = false; _uloskirjautunut = false; _pelaaja = pel; window._seuraId = pel.seuraId; _sc = 'main'; _tab = 'tanaan'; try { draw(); } catch (e) { if (!/fn\(\.\.\.\)\.then/.test(String(e))) throw e; }
    document.querySelectorAll('.fc-ov,#thOv,[id*=Tervetul]').forEach((e) => e.remove());
    document.querySelectorAll('div').forEach((e) => { if (/^(Kirjaus|Kirjausta|Tarkista|Ei yhteyttä|Kirjaudu)/.test(e.textContent) && e.style.position === 'fixed') e.remove(); });
    _avaaTakautuvaModal();
    document.querySelector('[data-tk-tyyppi="jalkapallo"]').click(); document.querySelector('[data-tk-kesto]').click();
  }, virhe).then(() => a.p.waitForTimeout(150));
  const tila = () => a.p.evaluate(() => ({ auki: document.getElementById('takautuvaOv').style.display === 'flex', toastit: Array.from(document.querySelectorAll('div')).filter((e) => e.style.position === 'fixed' && e.style.zIndex === '999').map((e) => e.textContent), kirj: window.__kirj.length, valittu: document.querySelectorAll('[data-tk-tyyppi].on,[data-tk-kesto].on').length }));
  const virheet = () => a.virheet.filter((e) => !/tmKertymaLueCallable|fn\(\.\.\.\)\.then/.test(e));

  it('kirjoitus epäonnistuu (permission-denied): virheilmoitus näkyy, ikkuna ja valinnat jäävät', async () => {
    await alusta('permission-denied'); await a.p.evaluate(() => _tallennaTakautuva()); await a.p.waitForTimeout(250);
    const n = await tila(); expect(n.auki).toBe(true); expect(n.kirj).toBe(0); expect(n.valittu).toBe(2); expect(n.toastit.length).toBe(1); expect(n.toastit[0]).toMatch(/kirjaudu/i);
    await kuva('mennyt_paiva_virhe'); expect(virheet()).toEqual([]);
  }, 60000);
  it('ei verkkoa: ei kirjoitusta, Ei yhteyttä -ilmoitus, ikkuna jää', async () => {
    await alusta(null); await a.p.evaluate(() => { window.__verkko = _p7Verkossa; _p7Verkossa = () => false; });
    await a.p.evaluate(() => _tallennaTakautuva()); await a.p.waitForTimeout(250);
    const n = await tila(); await a.p.evaluate(() => { _p7Verkossa = window.__verkko; });
    expect(n.auki).toBe(true); expect(n.kirj).toBe(0); expect(n.toastit.length).toBe(1);
  }, 60000);
  it('onnistuu: kirjoitus tehty, ikkuna kiinni, lyhyt kuittaus', async () => {
    await alusta(null); await a.p.evaluate(() => _tallennaTakautuva()); await a.p.waitForTimeout(250);
    const n = await tila(); expect(n.auki).toBe(false); expect(n.kirj).toBe(1); expect(n.toastit).toContain('Kirjaus tallennettu — näkyy valmentajallesi');
    await kuva('mennyt_paiva_onnistui'); expect(virheet()).toEqual([]);
  }, 60000);
  it('Meistä: ei viestejä → selittävä teksti (fi, sv), ei tyhjä sivu', async () => {
    for (const [kieli, teksti] of [['fi', 'Täällä näkyvät valmentajan viestit sinulle.'], ['sv', 'Här ser du tränarens meddelanden till dig.']]) {
      await a.p.evaluate((kieli) => { document.getElementById('takautuvaOv').style.display = 'none'; tmAsetaKieli(kieli, false); window._havKaikki = []; _tab = 'meista'; draw(); window.scrollTo(0, 0); }, kieli);
      await a.p.waitForTimeout(200);
      expect(await a.p.evaluate(() => document.body.innerText)).toContain(teksti);
      await kuva('meista_tyhja_' + kieli);
    }
    expect(virheet()).toEqual([]);
  }, 60000);
});
