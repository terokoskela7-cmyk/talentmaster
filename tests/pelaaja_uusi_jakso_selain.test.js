/* PELAAJA · uusi jakso (CODE_BRIEF_PELAAJA_UUSI_JAKSO, PM 26.12.2026) — selaintesti 393 × 852. Synteettinen pelaaja (ALEX) Topiaksen tilanteessa: kauden tavoite "Tasaisuus", vanha sitoumus, uusi jakso, vanha vastattu klippi.
   Kattaa: kortin otsikko/kauden tavoite/väli/banneri, Tänään-järjestys, klippi 6/8 pv, Hyvä jakso 6/8 pv, ei vielä alkanut -rivi, tauko, tyhjä sitoumus, viikon osa, fi + sv, ei hyppyä. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
import { ALEX } from '../tools/i18n/sv_fixtuuri.mjs';
const SIVU = process.env.TM_SIVU_VERTAILU || join(dirname(fileURLToPath(import.meta.url)), '..', 'TalentMaster_Pelaaja_v7.html');

describe.skipIf(!CHROME_KAYTOSSA)('Pelaaja · uusi jakso (selain)', () => {
  let selain, a;
  beforeAll(async () => {
    selain = await kaynnistaSelain();
    a = await avaaSivu(selain, { tiedosto: SIVU }, { viewport: { width: 393, height: 852 }, odota: () => typeof draw === 'function' && window.TM_P7_JAKSO !== undefined });
    await a.p.evaluate((pel) => { window.__pel = pel; localStorage.setItem('tm_pelaaja_tervetullut_' + pel.id, '1'); localStorage.setItem('tm_pwa_kehote_ohitettu', String(Date.now())); }, Object.assign({ id: 'x1' }, ALEX));
  }, 60000);
  afterAll(async () => { if (a) await a.sulje(); if (selain) await selain.close(); });

  /* o: { kausi, jakso:{avain,nimi,alku(pv),kesto,viikon_osa}|null, hist:[{paattyi(pv)}], sitoumus:'vanha'|'tama'|null, vastaukset, klippi:[{t(pv), vast(pv)|null}], kieli, idpLuettu, sivu:'tanaan'|'mina' } */
  const aseta = (o) => a.p.evaluate((o) => {
    const [y, m, d] = _paivaIso().split('-').map(Number), noon = (n) => new Date(y, m - 1, d + n, 12).toISOString(), pv = (n) => noon(n).slice(0, 10), pel = JSON.parse(JSON.stringify(window.__pel));
    if (typeof tmAsetaKieli === 'function') tmAsetaKieli(o.kieli || 'fi', false);
    delete pel.luotu; pel.syntymaVuosi = y - 13; pel.jaksofokus_historia = (o.hist || []).map((h) => ({ konsepti_avain: 'y_h2', konsepti_nimi: 'Syöttäminen', sulkutapa: 'suljettu', lause: 'Hienoa menoa', alkoi: noon(h.paattyi - 28), paattyi: pv(h.paattyi), suljettu: noon(h.paattyi) }));
    const J = o.jakso; pel.jaksofokus = J ? { konsepti_avain: J.avain || 'y_h1', konsepti_nimi: J.nimi || 'HALTUUNOTTO', alkoi: noon(J.alku), kesto_vk: J.kesto || 6, osat: 'osat' in J ? J.osat : [{ teksti: 'Ensimmäinen osa' }], viikon_osa: J.viikon_osa ? { koodi: J.viikon_osa, pvm: pv(0) } : undefined } : null;
    _isDemoUser = false; _uloskirjautunut = false; _pelaaja = pel; window._seuraId = pel.seuraId; _ladattu.k1liput = true; window._p7Liput = true; _ladattu.idp = true; window._p7IdpLuettu = o.idpLuettu !== false;
    _p7Tavoite = window._p7Tavoite = o.kausi ? { fokus: { nimi: o.kausi }, status: 'aktiivinen' } : null; pel.idp_fokus = null;
    window._p7Sitoumus = o.sitoumus ? { jakso_alkoi: o.sitoumus === 'tama' && pel.jaksofokus ? pel.jaksofokus.alkoi : noon(-60), itsearvio: o.vastaukset || { q1: 'Vanha vastaus' }, sitoumus_pvm: pv(-60) } : null;
    window._p7Kp = { ladattu: Date.now(), ketjut: (o.klippi || []).map((k, i) => ({ id: 'k' + i, t: new Date(y, m - 1, d + k.t, 12).getTime(), suljettu: false, kuittaus_lause: '', vastaus: k.vast == null ? null : { valinta: 'a', teksti: '', aika: new Date(y, m - 1, d + k.vast, 12).getTime(), luettu: false } })), valittu: null, valinta: '', teksti: '', tallentaa: false };
    window._p7Vk = { pvm: null, tila: null, valinnat: {}, lause: '', tallentaa: false, kysymykset: [] };
    _sc = 'main'; _tab = o.sivu || 'tanaan'; draw(); document.querySelectorAll('.fc-ov,#thOv,[id*=Tervetul]').forEach((e) => e.remove());
    return null;
  }, o).then(() => a.p.waitForTimeout(150));
  const nayt = () => a.p.evaluate(() => {
    const top = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; }, teksti = (s) => { const e = document.querySelector(s); return e ? e.innerText : null; };
    return { kentta: top('.k1-kentta'), treeni: top('.k1-treeni'), sit: top('[data-k3-sitoumus]'), klippi: top('[data-kp-kortti]'),
      sitTeksti: teksti('[data-k3-sitoumus]'), body: document.body.innerText, osat: document.querySelectorAll('.k1-osa').length, tuleva: teksti('[data-k1-tuleva]'), tulevaTop: top('[data-k1-tuleva]'), hyva: Array.from(document.querySelectorAll('.k4-paatos')).map((e) => e.innerText).join('|'), hyvaTop: top('.k4-paatos'),
      textarea: document.querySelectorAll('[id^=p7sit_q]').length, nappi: (() => { const b = document.getElementById('p7sitBtn'); return b ? { disabled: b.disabled } : null; })(), luku: document.querySelectorAll('[data-sit-luku]').length, kpMerkki: !!document.querySelector('[data-kp-merkki]'), vali: window.TM_P7_JAKSO.tmJaksoVali(_pelaaja.jaksofokus || {}) };
  });
  const virheet = () => a.virheet.filter((e) => !/tmKertymaLueCallable|fn\(\.\.\.\)\.then/.test(e));   // harjoituskertymän callable-tynkä (testiympäristö), ei kuulu tähän
  const TOPIAS = { kausi: 'Tasaisuus', jakso: { alku: 0 }, sitoumus: 'vanha', klippi: [{ t: -4, vast: -2 }] };

  it('Topiaksen tilanne (fi): kortin otsikko = jakson aihe, kauden tavoite alla, väli alkupäivän tilalla, uusi banneri; ei arkistoväitettä', async () => {
    await aseta(TOPIAS); const n = await nayt();
    expect(n.sit, 'sitoumuskortti Tänään-sivulla').not.toBeNull();
    expect(n.sitTeksti).toContain('1. kosketus'); expect(n.sitTeksti).not.toContain('HALTUUNOTTO'); expect(n.sitTeksti).toContain('Kauden tavoite: Tasaisuus'); expect(n.sitTeksti).toContain(n.vali); expect(n.vali).toMatch(/^\d+\.\d+\.–\d+\.\d+\.$/);
    expect(n.sitTeksti).toContain('Uusi jakso alkoi. Vastaa nyt tähän jaksoon.'); expect(n.sitTeksti).not.toMatch(/📍|Alkoi \d|arkisto|edellinen/);   // ei alkupäivärivi eikä arkistoväite
    expect(n.sitTeksti.indexOf('1. kosketus')).toBeLessThan(n.sitTeksti.indexOf('Kauden tavoite'));
    expect(virheet()).toEqual([]);
  }, 60000);
  it('Tänään-järjestys: kenttä/viikon osa → päivän treeni → sitoumuskortti → vastattu klippi alimpana', async () => {
    await aseta(TOPIAS); const n = await nayt();
    expect(n.kentta).not.toBeNull(); expect(n.kentta).toBeLessThan(n.treeni); expect(n.treeni).toBeLessThan(n.sit); expect(n.sit).toBeLessThan(n.klippi);
  }, 60000);
  it('vastaamaton klippi on ylimpänä (ennen kenttää); uusi-merkki vain 7 pv lähetyksestä; yli 14 pv vanha vastaamaton siirtyy treenin alle', async () => {
    await aseta(Object.assign({}, TOPIAS, { klippi: [{ t: -3, vast: null }] })); let n = await nayt(); expect(n.klippi).toBeLessThan(n.kentta); expect(n.kpMerkki).toBe(true);
    await aseta(Object.assign({}, TOPIAS, { klippi: [{ t: -8, vast: null }] })); n = await nayt(); expect(n.klippi).toBeLessThan(n.kentta); expect(n.kpMerkki).toBe(false);
    await aseta(Object.assign({}, TOPIAS, { klippi: [{ t: -15, vast: null }] })); n = await nayt(); expect(n.klippi).toBeGreaterThan(n.treeni); expect(n.klippi).not.toBeNull();   // edelleen vastattavissa
  }, 60000);
  it('vastattu klippi: 6 pv vastauksesta näkyy, 8 pv ei', async () => {
    await aseta(Object.assign({}, TOPIAS, { klippi: [{ t: -9, vast: -6 }] })); expect((await nayt()).klippi).not.toBeNull();
    await aseta(Object.assign({}, TOPIAS, { klippi: [{ t: -10, vast: -8 }] })); expect((await nayt()).klippi).toBeNull();
  }, 60000);
  it('jakso ilman kauden tavoitetta: otsikko aihe, ei "Kauden tavoite" -riviä; sitoutunut tähän jaksoon → ei korttia Tänään-sivulla', async () => {
    await aseta({ jakso: { alku: 0 }, sitoumus: 'vanha' }); let n = await nayt(); expect(n.sitTeksti).toContain('1. kosketus'); expect(n.sitTeksti).not.toContain('Kauden tavoite');
    await aseta({ kausi: 'Tasaisuus', jakso: { alku: 0 }, sitoumus: 'tama' }); n = await nayt(); expect(n.sit).toBeNull();
  }, 60000);
  it('Hyvä jakso -kortti: jakso päättyi 6 pv sitten → näkyy; 8 pv sitten → pois (ei uutta jaksoa)', async () => {
    await aseta({ kausi: 'Tasaisuus', jakso: null, hist: [{ paattyi: -6 }] }); expect((await nayt()).hyva).toContain('Hyvä jakso');
    await aseta({ kausi: 'Tasaisuus', jakso: null, hist: [{ paattyi: -8 }] }); expect((await nayt()).hyva).not.toContain('Hyvä jakso');
  }, 60000);
  it('jakso ei vielä alkanut: yksi rivi "Uusi jakso alkaa {pvm}: {aihe}", ei viikkoa/osia/sitoumusta; edellisen jakson kortti ylempänä', async () => {
    await aseta({ kausi: 'Tasaisuus', jakso: { alku: 3 }, hist: [{ paattyi: -3 }], sitoumus: 'vanha' }); const n = await nayt();
    expect(n.tuleva).toMatch(/^Uusi jakso alkaa \d+\.\d+\.: 1\. kosketus$/); expect(n.sit).toBeNull(); expect(n.osat).toBe(0); expect(n.body).not.toMatch(/Viikko 1/); expect(n.hyva).toContain('Hyvä jakso'); expect(n.hyvaTop).toBeLessThan(n.tulevaTop);
    await aseta({ kausi: 'Tasaisuus', jakso: { alku: 3 }, sitoumus: null }); expect((await nayt()).tuleva).not.toBeNull();
  }, 60000);
  it('tauko (ei jaksoa) Minä-sivulla: kauden tavoite otsikkona, ei lomaketta, tauolla annetut vastaukset luettavina', async () => {
    await aseta({ kausi: 'Tasaisuus', jakso: null, sitoumus: 'vanha', vastaukset: { q1: 'Vastaus tauolla' }, sivu: 'mina' }); const n = await nayt();
    expect(n.body).toContain('Tasaisuus'); expect(n.textarea).toBe(0); expect(n.nappi).toBeNull(); expect(n.luku).toBeGreaterThan(0); expect(n.body).toContain('Vastaus tauolla');
    await aseta({ kausi: 'Tasaisuus', jakso: { alku: 0 }, sitoumus: 'vanha', sivu: 'mina' }); const m = await nayt(); expect(m.textarea).toBe(3);   // jakso käynnissä → lomake
  }, 60000);
  it('tyhjää sitoumusta ei voi tallentaa: nappi pois käytöstä kunnes jokin kenttä on täytetty; tallennusfunktio ei tee mitään tyhjällä', async () => {
    await aseta(Object.assign({}, TOPIAS, { klippi: [] })); let n = await nayt(); expect(n.nappi).toEqual({ disabled: true });
    const ennen = await a.p.evaluate(() => JSON.stringify(window._p7Sitoumus)); await a.p.evaluate(() => _tallennaSitoumus()); expect(await a.p.evaluate(() => JSON.stringify(window._p7Sitoumus))).toBe(ennen);
    await a.p.fill('#p7sit_q1', 'Kirjoitan jotain'); expect(await a.p.evaluate(() => document.getElementById('p7sitBtn').disabled)).toBe(false);
    await a.p.fill('#p7sit_q1', '   '); expect(await a.p.evaluate(() => document.getElementById('p7sitBtn').disabled)).toBe(true);
  }, 60000);
  it('viikon osa aina mukana: pelaaja näkee enintään 3 osaa ja viikon osa on niiden joukossa', async () => {
    const avain = await a.p.evaluate(() => { for (const k of ['y_h1', 'y_h2', 'y_h3', 'y_h4', 'y_h5', 'y_h6', 'y_h7', 'y_h8', 'y_h9', 'y_p1', 'y_p2']) { const c = tmKonseptiKaanon(k); if (c && c.kpi && c.kpi.length >= 5) return k; } return null; });
    expect(avain, 'kaanonissa konsepti jolla ≥ 5 osaa').not.toBeNull();
    const koodi = await a.p.evaluate((k) => tmKonseptiKaanon(k).kpi[3].koodi, avain);
    await aseta({ kausi: 'Tasaisuus', jakso: { alku: 0, avain, nimi: 'X', osat: undefined, viikon_osa: koodi }, sitoumus: 'tama' });
    const r = await a.p.evaluate(() => ({ n: document.querySelectorAll('.k1-osa').length, kirjaimet: Array.from(document.querySelectorAll('.k1-osa')).map((e) => e.innerText.trim().charAt(0).toLowerCase()), viikonOsaSisalla: !!document.querySelector('.k1-osa .k1-viikon-osa, .k1-osa.k1-fokus, .k1-osa [class*=viikon]') }));
    expect(r.n).toBeLessThanOrEqual(3); expect(r.kirjaimet.join('')).toBe('cde'); expect(r.viikonOsaSisalla).toBe(true);
  }, 60000);
  it('sitoumuskortti ei aiheuta hyppyä: kenttä ja treeni pysyvät paikoillaan kun sitoumus ehtii latautua myöhässä', async () => {
    await aseta(Object.assign({}, TOPIAS, { idpLuettu: false, klippi: [] })); const ennen = await nayt(); expect(ennen.sit).toBeNull();
    await aseta(Object.assign({}, TOPIAS, { idpLuettu: true, klippi: [] })); const jalkeen = await nayt(); expect(jalkeen.sit).not.toBeNull();
    expect(Math.abs(jalkeen.kentta - ennen.kentta)).toBeLessThanOrEqual(2); expect(Math.abs(jalkeen.treeni - ennen.treeni)).toBeLessThanOrEqual(2);   // alipikselin pyöristys sallitaan; todellinen hyppy olisi kortin korkuinen expect(jalkeen.sit).toBeGreaterThan(jalkeen.treeni);
  }, 60000);
  it('ruotsi: banneri, aiheen nimi ja ei-alkanut-rivi pelaajan kielellä; ei suomea sitoumuskortissa', async () => {
    await aseta(Object.assign({}, TOPIAS, { kieli: 'sv', klippi: [] })); let n = await nayt(); const svNimi = await a.p.evaluate(() => tmLibT('sn_y_h1', 'sv'));
    expect(n.sitTeksti).toContain('En ny period har börjat. Svara nu för den här perioden.'); expect(n.sitTeksti).toContain(svNimi); expect(n.sitTeksti).not.toContain('1. kosketus'); expect(n.sitTeksti).not.toContain('Uusi jakso alkoi');
    await aseta({ kausi: 'Tasaisuus', jakso: { alku: 3 }, kieli: 'sv' }); n = await nayt(); expect(n.tuleva).toMatch(/^Ny period börjar \d+\.\d+\.: /); expect(n.tuleva).toContain(svNimi);
    await a.p.evaluate(() => tmAsetaKieli('fi', false)); expect(virheet()).toEqual([]);
  }, 60000);
  it('y_h7 "Vartioinnista irtaantuminen" mahtuu 393 px:n sitoumuskortin otsikkoon ja Tänään-riviin (ei vaakavieritystä)', async () => {
    await aseta({ kausi: 'Tasaisuus', jakso: { alku: 0, avain: 'y_h7', nimi: 'X' }, sitoumus: 'vanha' }); const n = await nayt();
    expect(n.sitTeksti).toContain('Vartioinnista irtaantuminen'); expect(await a.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await aseta({ kausi: 'Tasaisuus', jakso: { alku: 3, avain: 'y_h7', nimi: 'X' } }); expect((await nayt()).tuleva).toContain('Vartioinnista irtaantuminen'); expect(await a.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  }, 60000);
});
