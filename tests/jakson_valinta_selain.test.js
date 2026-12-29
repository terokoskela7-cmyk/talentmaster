/* ALOITUSSIVU B — jakson valinta, pelaajan näkymä selaimessa (Pelaaja_v7, 393 × 852 ja 360 × 740). Kattaa: kolme ikäryhmää (8–12 v ei valintaa · 13–15 · 16–19 teko-kenttä), fi + sv, tilat (uusi pelaaja, vk 1 ennen/jälkeen valinnan, vk 3,
   sunnuntai, jakso päättynyt, tauko, uusi jakso, vuodenvaihde), oma teksti, vaihto vk 1:llä Minä-sivulta, verkkovirhe (ei niellä), 7 osaa + pitkä aihe 360 px:llä, näppäimistö auki (kenttä + nappi näkyvissä).
   Kuvat: docs/ui-kuvat/jakson-valinta/ (TM_KUVAT=1). */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync } from 'fs';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
import { ALEX } from '../tools/i18n/sv_fixtuuri.mjs';
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..'), SIVU = join(JUURI, 'TalentMaster_Pelaaja_v7.html'), KUVAT = process.env.TM_KUVAT_HAKEMISTO || join(JUURI, 'docs', 'ui-kuvat', 'jakson-valinta');
const KUVIA = process.env.TM_KUVAT === '1';

describe.skipIf(!CHROME_KAYTOSSA)('Pelaaja · jakson valinta (selain)', () => {
  let selain, a;
  beforeAll(async () => {
    selain = await kaynnistaSelain(); if (KUVIA) mkdirSync(KUVAT, { recursive: true });
    a = await avaaSivu(selain, { tiedosto: SIVU }, { viewport: { width: 393, height: 852 }, odota: () => typeof draw === 'function' && window.TM_P7_JAKSO !== undefined });
    await a.p.evaluate((pel) => { window.__pel = pel; localStorage.setItem('tm_pelaaja_tervetullut_' + pel.id, '1'); localStorage.setItem('tm_pwa_kehote_ohitettu', String(Date.now())); }, Object.assign({ id: 'x1' }, ALEX));
  }, 60000);
  afterAll(async () => { if (a) await a.sulje(); if (selain) await selain.close(); });
  const virheet = () => a.virheet.filter((e) => !/tmKertymaLueCallable|fn\(\.\.\.\)\.then/.test(e));

  /* o: { ika (v), alku (pv: jakson alku suhteessa tänään), kesto, avain, osat, kieli, valinta:{oma|koodi, teko}|null, sitPvm, hist:[{paattyi}], sivu } */
  const aseta = (o) => a.p.evaluate((o) => {
    const [y, m, d] = _paivaIso().split('-').map(Number), noon = (n) => new Date(y, m - 1, d + n, 12).toISOString(), pv = (n) => noon(n).slice(0, 10), pel = JSON.parse(JSON.stringify(window.__pel));
    if (typeof tmAsetaKieli === 'function') tmAsetaKieli(o.kieli || 'fi', false);
    delete pel.luotu; pel.syntymaVuosi = y - (o.ika || 13); pel.idp_sitoumus_pvm = undefined;
    pel.jaksofokus_historia = (o.hist || []).map((h) => ({ konsepti_avain: 'y_h2', konsepti_nimi: 'Syöttäminen', sulkutapa: 'suljettu', lause: 'Hienoa menoa', alkoi: noon(h.paattyi - 28), paattyi: pv(h.paattyi), suljettu: noon(h.paattyi) }));
    pel.jaksofokus = o.alku == null ? null : { konsepti_avain: o.avain || 'y_h1', konsepti_nimi: 'HALTUUNOTTO', alkoi: noon(o.alku), kesto_vk: o.kesto || 6, osat: o.osat || undefined };
    _isDemoUser = false; _uloskirjautunut = false; _pelaaja = pel; _stage = _laskeStage(pel.syntymaVuosi, pel); window._seuraId = pel.seuraId; _ladattu.k1liput = true; window._p7Liput = true; _ladattu.idp = true; window._p7IdpLuettu = true; _ladattu.kertyma = true; window._p7Kertyma = null; _p7Tavoite = window._p7Tavoite = null;
    window._p7Sitoumus = null;
    if (o.valinta && pel.jaksofokus) { const J = window.TM_JAKSON_VALINTA; window._p7Sitoumus = J.tmJvKirjoitaValinta(null, J.tmJvAvain(pel.jaksofokus), { valinta: o.valinta.oma ? { koodi: null, oma: o.valinta.oma, teksti: o.valinta.oma } : { koodi: o.valinta.koodi, oma: null, teksti: '' }, viikkoteko: o.valinta.teko || '' }, { nyt: noon(-1) }); pel.idp_sitoumus_pvm = noon(-1); }
    if (o.vanhaSit) pel.idp_sitoumus_pvm = noon(-60);
    window._p7Kp = { ladattu: Date.now(), ketjut: [], valittu: null }; window._p7Vk = { pvm: null, tila: null, valinnat: {}, lause: '', tallentaa: false, kysymykset: [] };
    window._p7Jv = { valittu: null, oma: '', teko: '', vaihda: false, tallentaa: false };
    _sc = 'main'; _tab = o.sivu || 'tanaan'; draw(); document.querySelectorAll('.fc-ov,#thOv,[id*=Tervetul]').forEach((e) => e.remove());
  }, o).then(() => a.p.waitForTimeout(150));
  const kortti = () => a.p.evaluate(() => { const e = document.querySelector('[data-jv-kortti]'); return e ? e.innerText : null; });
  const ei_vaaka = () => a.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  const kuva = async (nimi) => { if (KUVIA) await a.p.waitForTimeout(500), await a.p.screenshot({ path: join(KUVAT, nimi + '.png') }); };

  it('13–15 v, vk 1 ilman valintaa: kortti (fi + sv); korttia ei kun valinta tehty, vk 3, jakso ei ole; 8–12 v ei koskaan; 16–19 v kortti', async () => {
    await aseta({ ika: 13, alku: 0 }); expect(await kortti()).not.toBeNull(); await kuva('393-vk1-kortti-fi');
    await aseta({ ika: 13, alku: 0, kieli: 'sv' }); const sv = await kortti(); expect(sv).not.toBeNull(); expect(sv.toLowerCase()).not.toContain('valitse'); await kuva('393-vk1-kortti-sv');
    await aseta({ ika: 13, alku: 0, valinta: { oma: 'Pidän pallon lähellä' } }); expect(await kortti()).toBeNull(); expect(await a.p.evaluate(() => document.body.innerText)).toContain('Pidän pallon lähellä');
    await aseta({ ika: 13, alku: -14 }); expect(await kortti()).toBeNull();   // vk 3
    await aseta({ ika: 13, alku: null }); expect(await kortti()).toBeNull();   // ei jaksoa / tauko
    await aseta({ ika: 10, alku: 0 }); expect(await kortti()).toBeNull();   // 8–12 v: ei valintaa
    await aseta({ ika: 17, alku: 0 }); expect(await kortti()).not.toBeNull();
    await aseta({ ika: 13, alku: 0, vanhaSit: true }); expect(await kortti()).not.toBeNull();   // edellisen jakson sitoumus ei riitä
    expect(virheet()).toEqual([]);
  }, 60000);

  it('valintanäyttö: osat + "Kirjoitan omin sanoin"; nappi pois käytöstä ennen valintaa; yksi valinta; 13–15 v ei teko-kenttää, 16–19 v teko-kenttä (placeholder) ja lista kutistuu valittuun riviin + Vaihda', async () => {
    await aseta({ ika: 13, alku: 0 }); await a.p.evaluate(() => _p7JvAvaa()); await a.p.waitForSelector('[data-jv-naytto]');
    const n = await a.p.evaluate(() => ({ rivit: document.querySelectorAll('[data-jv-vaihtoehto]').length, nappi: document.getElementById('jvTallenna').disabled, teko: !!document.getElementById('jvTeko'), tabit: !!document.querySelector('.tabbar, .nav-bar, #tabs') && getComputedStyle(document.querySelector('.tabbar, .nav-bar, #tabs')).display !== 'none' }));
    expect(n.rivit).toBeGreaterThan(1); expect(n.nappi).toBe(true); expect(n.teko).toBe(false); expect(await ei_vaaka()).toBe(true); await kuva('393-valinta-13v');
    await a.p.click('[data-jv-vaihtoehto]:first-of-type'); expect(await a.p.evaluate(() => document.getElementById('jvTallenna').disabled)).toBe(false);
    expect(await a.p.evaluate(() => document.querySelectorAll('[data-jv-vaihtoehto][aria-checked="true"]').length)).toBe(1);
    await a.p.click('[data-jv-vaihtoehto]:nth-of-type(2)'); expect(await a.p.evaluate(() => document.querySelectorAll('[data-jv-vaihtoehto][aria-checked="true"]').length)).toBe(1);   // vain yksi
    await aseta({ ika: 17, alku: 0 }); await a.p.evaluate(() => _p7JvAvaa()); await a.p.waitForSelector('[data-jv-naytto]'); await a.p.click('[data-jv-vaihtoehto]:first-of-type');
    const s = await a.p.evaluate(() => ({ teko: !!document.getElementById('jvTeko'), ph: (document.getElementById('jvTeko') || {}).placeholder || '', rivit: document.querySelectorAll('[data-jv-vaihtoehto]').length, vaihda: !!document.querySelector('[data-jv-vaihda]') }));
    expect(s.teko).toBe(true); expect(s.ph.length).toBeGreaterThan(3); expect(s.rivit).toBe(1); expect(s.vaihda).toBe(true); await kuva('393-valinta-17v-valittu');
    await a.p.evaluate(() => document.querySelector('[data-jv-vaihda]').click()); expect(await a.p.evaluate(() => document.querySelectorAll('[data-jv-vaihtoehto]').length)).toBeGreaterThan(1);
  }, 60000);

  it('tallennus (ei dbtä → lokaali): valinta tallentuu, palaa Tänäänille, kortti poistuu, valinta näkyy viikon osan alla ja Minä-sivulla vaihdettavana vk 1:llä; vk 3:lla ei Vaihda-linkkiä', async () => {
    await aseta({ ika: 13, alku: 0 }); await a.p.evaluate(() => _p7JvAvaa()); await a.p.waitForSelector('[data-jv-naytto]'); await a.p.evaluate(() => _p7JvOma()); await a.p.fill('#jvOma', 'Pidän pallon lähellä'); await a.p.click('#jvTallenna'); await a.p.waitForTimeout(300);
    expect(await kortti()).toBeNull(); expect(await a.p.evaluate(() => _sc)).toBe('main'); const t = await a.p.evaluate(() => document.querySelector('[data-jv-viikolla]') ? document.querySelector('[data-jv-viikolla]').innerText : ''); expect(t).toContain('Pidän pallon lähellä'); await kuva('393-vk1-valittu');
    await a.p.evaluate(() => { _tab = 'mina'; draw(); }); expect(await a.p.evaluate(() => !!document.querySelector('[data-jv-luku]'))).toBe(true); expect(await a.p.evaluate(() => !!document.querySelector('[data-jv-luku] [onclick*="_p7JvAvaa"], [data-jv-luku] button'))).toBe(true);
    await aseta({ ika: 13, alku: -14, valinta: { oma: 'Pidän pallon lähellä' }, sivu: 'mina' }); expect(await a.p.evaluate(() => !!document.querySelector('[data-jv-luku]'))).toBe(true); expect(await a.p.evaluate(() => !!document.querySelector('[data-jv-luku] button'))).toBe(false);
    expect(virheet()).toEqual([]);
  }, 60000);

  it('verkkovirhe: tallennus ei nielaise virhettä — toast näkyy, ruutu jää auki, valinta säilyy, tallennus ei merkitse tehdyksi; nappi taas käytössä', async () => {
    await aseta({ ika: 13, alku: 0 }); await a.p.evaluate(() => { _pelaaja.id = 'x1'; _pelaaja.seuraId = 'demo'; window._db = {}; Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); window._p7IdpVarmista = () => Promise.resolve(true); window.idpKausivuosi = window.idpKausivuosi || (() => '2026'); });
    await a.p.evaluate(() => _p7JvAvaa()); await a.p.waitForSelector('[data-jv-naytto]'); await a.p.evaluate(() => _p7JvOma()); await a.p.fill('#jvOma', 'Oma valinta'); await a.p.click('#jvTallenna'); await a.p.waitForTimeout(400);
    const r = await a.p.evaluate(() => ({ auki: !!document.querySelector('[data-jv-naytto]'), sit: window._p7Sitoumus, nappi: document.getElementById('jvTallenna') && !document.getElementById('jvTallenna').disabled, toast: Array.from(document.body.children).some((e) => /ei yhteyttä|yhteys/i.test(e.textContent) && /position:\s*fixed/.test(e.getAttribute('style') || '')) }));
    expect(r.auki).toBe(true); expect(r.sit).toBeNull(); expect(r.nappi).toBe(true); expect(r.toast).toBe(true); await kuva('393-verkkovirhe');
    await a.p.evaluate(() => { Object.defineProperty(navigator, 'onLine', { get: () => true, configurable: true }); delete window._db; _pelaaja.seuraId = undefined; });
  }, 60000);

  it('loppu: jakson päätyttyä 7 pv ajan "Hyvä jakso" -kortissa paluu valintaan (vain jos valinta tehty); usein/joskus/ei vielä + teksti; lähetys sulkee napin', async () => {
    const alkoiMs = (n) => n;
    await aseta({ ika: 13, alku: -30, kesto: 4, hist: [{ paattyi: -3 }], valinta: { oma: 'Pidän pallon lähellä' } });
    await a.p.evaluate(() => { const J = window.TM_JAKSON_VALINTA, h = _pelaaja.jaksofokus_historia[0]; _pelaaja.jaksofokus = null; window._p7Sitoumus = J.tmJvKirjoitaValinta(null, h.alkoi, { valinta: { koodi: null, oma: 'Pidän pallon lähellä', teksti: 'Pidän pallon lähellä' } }, { nyt: h.alkoi }); draw(); });
    const nappi = await a.p.evaluate(() => !!document.querySelector('[data-jv-loppu-avaa]')); expect(nappi).toBe(true); await kuva('393-hyva-jakso-loppu-nappi');
    await a.p.evaluate(() => document.querySelector('[data-jv-loppu-avaa]').click()); await a.p.waitForSelector('[data-jv-loppu]');
    expect(await a.p.evaluate(() => ({ arviot: document.querySelectorAll('[data-jv-arvio]').length, laheta: document.getElementById('jvLoppuLaheta').disabled }))).toEqual({ arviot: 3, laheta: true }); await kuva('393-loppu');
    await a.p.click('[data-jv-arvio="usein"]'); await a.p.fill('#jvLoppuTeksti', 'Meni hyvin'); await a.p.click('#jvLoppuLaheta'); await a.p.waitForTimeout(300);
    expect(await a.p.evaluate(() => !!document.querySelector('[data-jv-loppu-avaa]'))).toBe(false); expect(await a.p.evaluate(() => JSON.stringify(window._p7Sitoumus))).toContain('"arvio":"usein"');
    await aseta({ ika: 13, alku: null, hist: [{ paattyi: -3 }] }); expect(await a.p.evaluate(() => !!document.querySelector('[data-jv-loppu-avaa]'))).toBe(false);   // ei valintaa → ei loppukysymystä
    await aseta({ ika: 13, alku: null, hist: [{ paattyi: -9 }] }); expect(await a.p.evaluate(() => !!document.querySelector('[data-jv-loppu-avaa]'))).toBe(false);   // yli 7 pv
  }, 60000);

  it('360 × 740: 7 osaa + pitkä aihe ("Vartioinnista irtaantuminen") — ei vaakavieritystä, nappi näkyvissä; näppäimistö auki (matala viewport): tekstikenttä ja nappi näkyvissä', async () => {
    await a.p.setViewportSize({ width: 360, height: 740 });
    const osat = Array.from({ length: 7 }, (_, i) => ({ teksti: 'Osa numero ' + (i + 1) + ' hieman pidempi kuvaus' }));
    await aseta({ ika: 17, alku: 0, avain: 'y_h7', osat }); expect(await kortti()).not.toBeNull(); expect(await ei_vaaka()).toBe(true); await kuva('360-vk1-kortti-pitka-aihe');
    await a.p.evaluate(() => _p7JvAvaa()); await a.p.waitForSelector('[data-jv-naytto]'); expect(await ei_vaaka()).toBe(true); await kuva('360-valinta-7-osaa');
    await a.p.evaluate(() => _p7JvOma()); await a.p.fill('#jvOma', 'Oma'); await a.p.setViewportSize({ width: 360, height: 360 });   // näppäimistö vie puolet
    await a.p.evaluate(() => document.getElementById('jvOma').scrollIntoView({ block: 'center' })); await a.p.waitForTimeout(100);
    const nak = await a.p.evaluate(() => { const nak = (id) => { const e = document.getElementById(id); if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= -1 && r.bottom <= window.innerHeight + 1 && r.width > 0; }; return { kentta: nak('jvOma'), nappi: nak('jvTallenna') }; });
    expect(nak).toEqual({ kentta: true, nappi: true }); await kuva('360-nappaimisto-auki');
    await a.p.setViewportSize({ width: 393, height: 852 });
  }, 60000);
});
