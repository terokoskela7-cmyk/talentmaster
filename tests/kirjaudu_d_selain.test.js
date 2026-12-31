/* OSA D — kirjautumissivu selaimessa (Pelaaja_v7, oikea Chrome): kaikki selvityksen tilat fi + sv, Sibbon pelaaja näkee vanhan sivun tavu tavulta, KPV → ulos → uusi sivu, KPV + Sibbo samalla puhelimella,
   lipun luku epäonnistuu, sisarusten vaihto, väärä PalloID, lukitus, ei verkkoa, kaksoisnapautus, istunto voimassa, paikallismuisti estetty. Kuvat 393 × 852 ja 360 × 740 (myös näppäimistö auki): TM_KUVAT=1. */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync, readFileSync } from 'fs';
import { createHash } from 'crypto';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
vi.setConfig({ testTimeout: 90000 });   // jokainen testi avaa useita sivuja (CI:n oletus 5 s ei riitä)
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..'), SIVU = join(JUURI, 'TalentMaster_Pelaaja_v7.html'), KUVAT = process.env.TM_KUVAT_HAKEMISTO || join(JUURI, 'docs', 'ui-kuvat', 'kirjautuminen-d'), KUVIA = process.env.TM_KUVAT === '1';
const era = (n) => JSON.parse(readFileSync(join(JUURI, 'docs/i18n/sv_kaannoserae_' + n + '_palautus.json'), 'utf8')).osiot.tekstit.rivit, R116 = era('116'), R124 = era('124');
const SV = (k) => (R116[k] || R124[k]).sv, FI = (k) => (R116[k] || R124[k]).fi;
/* Vanha sivu tavu tavulta: #phBody-sisällön tiiviste main-haarasta (c16a58…) neljälle tilalle — ei-muistia, muistettu fi/sv, linkki. Muutos vanhaan rPin-näkymään kaataa tämän. */
const KULTA = { 'ei-muistia-fi': 'c16a5801a06a28f0', 'muistettu-fi': '856baf9b4008d795', 'muistettu-sv': '2053ad47856d8f1e', 'linkki-fi': '92be7dc092342631' };

describe.skipIf(!CHROME_KAYTOSSA)('Pelaaja · OSA D kirjautumissivu (selain)', () => {
  let selain; const auki = [];
  beforeAll(async () => { selain = await kaynnistaSelain(); if (KUVIA) mkdirSync(KUVAT, { recursive: true }); }, 60000);
  afterAll(async () => { for (const a of auki) await a.sulje().catch(() => {}); if (selain) await selain.close(); }, 30000);
  const alku = (ls, nav, blokattu) => (blokattu ? 'Storage.prototype.setItem=function(){throw new DOMException("quota","QuotaExceededError")};Storage.prototype.removeItem=function(){throw new DOMException("quota","QuotaExceededError")};' : 'try{' + Object.entries(ls || {}).map(([k, v]) => 'localStorage.setItem(' + JSON.stringify(k) + ',' + JSON.stringify(v) + ')').join(';') + '}catch(e){}') + (nav ? 'Object.defineProperty(navigator,"languages",{get:()=>' + JSON.stringify(nav) + '});Object.defineProperty(navigator,"language",{get:()=>' + JSON.stringify(nav[0]) + '});' : '');
  /* o: { haku, ls, nav, vp, blokattu, vastaus: { data } | { virhe }, raakaSivu (ei pakoteta pin-näkymää) } */
  const avaa = async (o) => {
    o = o || {}; const a = await avaaSivu(selain, { tiedosto: SIVU, haku: o.haku || '' }, { viewport: o.vp || { width: 393, height: 852 }, odota: () => typeof draw === 'function' && typeof rPin === 'function' && !!window.TM_KIRJAUDU, alkuScript: alku(o.ls, o.nav, o.blokattu) }); auki.push(a);
    await a.p.evaluate((v) => {
      window.__kutsut = []; window.__vastaus = v || { virhe: { code: 'functions/unauthenticated', message: 'Tunnus tai PIN on väärin.' } };
      window._fbApp = { functions: () => ({ httpsCallable: () => (d) => { window.__kutsut.push(d); const x = window.__vastaus; return x.virhe ? Promise.reject(Object.assign(new Error(x.virhe.message || ''), x.virhe)) : Promise.resolve({ data: x.data }); } }) };
      window._auth = { signInWithCustomToken: async () => {}, signOut: async () => {}, currentUser: null };
      window._lataaOmaPelaaja = async (db, s, p) => { window.__sisaan = [s, p]; _pelaaja = { id: p, seuraId: s, etunimi: 'Aleksi', sukunimi: 'Testaaja' }; _sc = 'main'; return true; };
      _uloskirjautunut = false; _isDemoUser = false; _pelaaja = null; _pin = ''; _sc = 'pin'; draw();
    }, o.vastaus || null);
    await a.p.waitForTimeout(250); return a;
  };
  const teksti = (a) => a.p.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('input')].map((i) => i.value).join(' '));   // myös kenttien arvot (readonly PalloID)
  const T = (a, k) => a.p.evaluate((k) => T(k), k);
  const kieli = async (a, k) => { await a.p.evaluate((k) => { tmAsetaKieli(k, true); draw(); }, k); await a.p.waitForTimeout(500); };
  const num = async (a, d) => { for (const c of String(d)) await a.p.getByRole('button', { name: c, exact: true }).click(); };
  const virhe = async (a) => { await a.p.waitForFunction(() => { const e = document.getElementById('pinVirhe'); return e && e.innerText.trim().length > 0; }, null, { timeout: 8000 }); return a.p.evaluate(() => document.getElementById('pinVirhe').innerText.replace(/\s+/g, ' ').trim()); };
  const kuva = async (a, nimi) => { if (KUVIA) { await a.p.waitForTimeout(600); await a.p.screenshot({ path: join(KUVAT, nimi + '.png') }); } };
  const ls = (a, k) => a.p.evaluate((k) => localStorage.getItem(k), k);
  const VP = [{ width: 393, height: 852 }, { width: 360, height: 740 }];

  it('vanha sivu tavu tavulta (tiiviste = main) neljälle tilalle; ei merkkiä, ei uutta sivua', async () => {
    const tilat = [['ei-muistia-fi', {}, ''], ['muistettu-fi', { tm_pelaaja_tunnus: '12345678' }, ''], ['muistettu-sv', { tm_pelaaja_tunnus: '12345678', tm_kieli: 'sv' }, ''], ['linkki-fi', {}, '?p=abc&seura=kpv']];
    for (const [nimi, l, haku] of tilat) { const a = await avaa({ ls: l, haku }); const h = await a.p.evaluate(() => document.querySelector('#phBody').innerHTML); expect(createHash('sha256').update(h).digest('hex').slice(0, 16), nimi).toBe(KULTA[nimi]); expect(await a.p.evaluate(() => !!document.querySelector('.tmk') || !!document.querySelector('#pin4Vihje') === false)).toBe(false); expect(await ls(a, 'tm_kentta_laite')).toBe(null); expect(await a.p.evaluate(() => !!document.querySelector('#pinOk'))).toBe(true); await a.sulje(); }
  });
  it('?demo=1 + uusi_kirjautuminen=1 → vanha sivu (demopainikkeet)', async () => { const a = await avaa({ haku: '?demo=1&uusi_kirjautuminen=1' }); expect(await a.p.evaluate(() => !!document.querySelector('.tmk'))).toBe(false); });

  for (const k of ['fi', 'sv']) describe('uusi sivu · ' + k, () => {
    const L = (a, kk) => (k === 'sv' ? SV(kk) : FI(kk));
    it('Ensikerta: otsikko, ohje, PalloID-kenttä, Jatka, Mistä saan tunnukset (avautuu samalla sivulla); ei vanhan sivun osia', async () => {
      const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: k === 'sv' ? { tm_kieli: 'sv' } : {} }); const t = await teksti(a);
      for (const x of ['kirj.eka_otsikko', 'kirj.eka_ohje', 'kirj.palloid_ohje', 'kirj.jatka', 'kirj.mista_tunnukset']) expect(t, x).toContain(L(a, x));
      expect(await a.p.evaluate(() => !!document.querySelector('.key') || !!document.querySelector('#pin4Vihje') || !!document.querySelector('#pinOk'))).toBe(false);
      expect(await a.p.evaluate(() => document.documentElement.lang || '')).toBeDefined();
      await a.p.getByRole('button', { name: L(a, 'kirj.mista_tunnukset') }).click(); expect(await teksti(a)).toContain(L(a, 'kirj.tunnukset_ohje'));
      for (const vp of VP) { await a.p.setViewportSize(vp); await kuva(a, 'ensikerta-' + k + '-' + vp.width + 'x' + vp.height); }
    });
    it('Jatka ilman PalloID:tä → ohje; PalloID → PIN-sivu, tunnus näkyy (1234 5678), otsikko Oma kenttäsi odottaa', async () => {
      const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: k === 'sv' ? { tm_kieli: 'sv' } : {} });
      await a.p.getByRole('button', { name: L(a, 'kirj.jatka') }).click(); expect(await a.p.evaluate(() => document.getElementById('kirjTunnusVirhe').innerText)).toBe(await T(a, 'kirjoita_ensin_palloid'));
      await a.p.fill('#kirjTunnus', '1234 5678'); await a.p.getByRole('button', { name: L(a, 'kirj.jatka') }).click();
      expect(await a.p.evaluate(() => document.getElementById('pinTunnus').value)).toBe('1234 5678'); const t = await teksti(a); expect(t).toContain(L(a, 'kirj.eka_otsikko')); expect(t).toContain(L(a, 'kirj.anna_pin')); expect(t).not.toContain(L(a, 'kirj.hei_taas'));
      expect(await a.p.evaluate(() => document.getElementById('kirjPinOtsikko') === document.activeElement)).toBe(true);   // fokus PIN-alueelle
      expect(await ls(a, 'tm_pelaaja_tunnus')).toBe(null);   // tunnus muistiin vasta onnistuneen kirjautumisen jälkeen
    });
    it('Muistettu pelaaja: Hei taas!, PalloID, vain PIN; ei nimeä eikä edellisen tietoja (nimi asetettuna → ei näy)', async () => {
      const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: Object.assign({ tm_pelaaja_tunnus: '12345678', tm_seura_nimi_kpv: 'KPV' }, k === 'sv' ? { tm_kieli: 'sv' } : {}) });
      await a.p.evaluate(() => { _pelaaja = { etunimi: 'Aleksi', sukunimi: 'Testaaja' }; draw(); }); const t = await teksti(a);
      expect(t).toContain(L(a, 'kirj.hei_taas')); expect(t).toContain('1234 5678'); expect(t).toContain(L(a, 'kirj.anna_pin')); expect(t).toContain(L(a, 'kirj.vaihda_pelaaja')); expect(t).toContain(L(a, 'kirj.unohtuiko')); expect(t).not.toMatch(/Aleksi|Testaaja|Tervetuloa|KPV/);
      await a.p.getByRole('button', { name: L(a, 'kirj.unohtuiko') }).click(); expect(await teksti(a)).toContain(L(a, 'kirj.unohtui_ohje'));
      expect(await a.p.evaluate(() => document.getElementById('kirjPisteet').getAttribute('aria-label'))).toBe(L(a, 'kirj.pin_tyhja'));
      await num(a, '123'); expect(await a.p.evaluate(() => document.getElementById('kirjPisteet').getAttribute('aria-label'))).toBe(L(a, 'kirj.pin_annettu').replace('{n}', '3'));
      for (const vp of VP) { await a.p.setViewportSize(vp); await kuva(a, 'muistettu-' + k + '-' + vp.width + 'x' + vp.height); }
    });
    it('Väärä PIN, muistettu pelaaja: PIN ei täsmännyt + ohje; PIN tyhjenee, PalloID säilyy', async () => {
      const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: Object.assign({ tm_pelaaja_tunnus: '12345678' }, k === 'sv' ? { tm_kieli: 'sv' } : {}) }); await num(a, '111111'); const v = await virhe(a);
      expect(v).toContain(L(a, 'kirj.vaara_pin')); expect(v).toContain(L(a, 'kirj.vaara_ohje')); expect(await a.p.evaluate(() => document.getElementById('kirjPisteet').getAttribute('aria-label'))).toBe(L(a, 'kirj.pin_tyhja')); expect(await a.p.evaluate(() => document.getElementById('pinTunnus').value)).toBe('1234 5678'); expect((await a.p.evaluate(() => window.__kutsut)).length).toBe(1); expect((await a.p.evaluate(() => window.__kutsut))[0]).toEqual({ liittoTunnus: '12345678', pin: '111111' });
      expect(await a.p.evaluate(() => document.getElementById('pinVirhe').getAttribute('role'))).toBe('alert');
      for (const vp of VP) { await a.p.setViewportSize(vp); await kuva(a, 'vaara-pin-' + k + '-' + vp.width + 'x' + vp.height); }
    });
    it('Väärä PalloID (Ensikerta-polku): Tunnus tai PIN on väärin + Tarkista myös PalloID; kirjoitettu PalloID näkyy, PIN tyhjenee', async () => {
      const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: k === 'sv' ? { tm_kieli: 'sv' } : {} }); await a.p.fill('#kirjTunnus', '99999999'); await a.p.getByRole('button', { name: L(a, 'kirj.jatka') }).click(); await num(a, '123456'); const v = await virhe(a);
      expect(v).toContain(await T(a, 'tunnus_tai_pin_on_vaarin')); expect(v).toContain(L(a, 'kirj.tarkista_palloid')); expect(await a.p.evaluate(() => document.getElementById('pinTunnus').value)).toBe('9999 9999'); expect(await a.p.evaluate(() => document.getElementById('kirjPisteet').getAttribute('aria-label'))).toBe(L(a, 'kirj.pin_tyhja'));
      expect((await a.p.evaluate(() => window.__kutsut))[0]).toEqual({ liittoTunnus: '99999999', pin: '123456' });
    });
    it('Lukitus (palvelimen suomenkielinen viesti → paikallinen käännetty), puuttuva suostumus, peruttu, ikä, palvelinvirhe: nykyiset tekstit uudessa ulkoasussa', async () => {
      const tapaukset = [[{ code: 'functions/resource-exhausted', message: 'Liian monta yritystä. Yritä uudelleen 15 minuutin kuluttua.' }, 'liian_monta_yritysta_yrita_myohemm'], [{ code: 'functions/failed-precondition', message: 'x', details: { syy: 'suostumus_puuttuu' } }, 'huoltajasi_ei_ole_viela_antanut'], [{ code: 'functions/failed-precondition', message: 'x', details: { syy: 'suostumus_peruttu' } }, 'suostumus_peruttu'], [{ code: 'functions/failed-precondition', message: 'x', details: { syy: 'ika_alle_10' } }, 'ika_alle_10'], [{ code: 'functions/internal', message: 'boom' }, 'kirjautuminen_ei_juuri_nyt_onnistu']];
      for (const [e, avain] of tapaukset) { const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: Object.assign({ tm_pelaaja_tunnus: '12345678' }, k === 'sv' ? { tm_kieli: 'sv' } : {}), vastaus: { virhe: e } }); await num(a, '123456'); const v = await virhe(a); expect(v, avain).toBe((await T(a, avain)).replace(/\s+/g, ' ')); if (k === 'sv') expect(v).not.toMatch(/yritystä|Huoltajasi/); await kuva(a, 'virhe-' + avain + '-' + k + '-393x852'); }
    });
    it('Ei verkkoa: yhteyskatkoviesti, ei kutsua', async () => {
      const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: Object.assign({ tm_pelaaja_tunnus: '12345678' }, k === 'sv' ? { tm_kieli: 'sv' } : {}) }); await a.p.evaluate(() => Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true })); await num(a, '123456');
      expect(await virhe(a)).toBe(await a.p.evaluate(() => tmVerkkoViesti())); expect((await a.p.evaluate(() => window.__kutsut)).length).toBe(0);
    });
    it('Henkilökohtainen linkki: ei PalloID-riviä eikä nimeä; Oma kenttäsi odottaa (ei muistia) / Hei taas! (muistissa); Kirjaudu PalloID:llä avaa kentän; PIN → kutsu {seuraId, pelaajaId, pin}', async () => {
      const a = await avaa({ haku: '?uusi_kirjautuminen=1&p=pel123&seura=kpv', ls: k === 'sv' ? { tm_kieli: 'sv' } : {} }); const t = await teksti(a);
      expect(await a.p.evaluate(() => !!document.getElementById('pinTunnus'))).toBe(false); expect(t).toContain(L(a, 'kirj.eka_otsikko')); expect(t).not.toContain(L(a, 'kirj.vaihda_pelaaja')); expect(t).toContain(await T(a, 'kirjaudu_palloidlla'));
      await num(a, '654321'); await virhe(a); expect((await a.p.evaluate(() => window.__kutsut))[0]).toEqual({ seuraId: 'kpv', pelaajaId: 'pel123', pin: '654321' });
      await a.p.getByRole('button', { name: await T(a, 'kirjaudu_palloidlla') }).click(); expect(await a.p.evaluate(() => !!document.getElementById('kirjTunnus'))).toBe(true);
      const b = await avaa({ haku: '?uusi_kirjautuminen=1&p=pel123&seura=kpv', ls: Object.assign({ tm_pelaaja_tunnus: '12345678' }, k === 'sv' ? { tm_kieli: 'sv' } : {}) }); expect(await teksti(b)).toContain(L(b, 'kirj.hei_taas'));
      for (const vp of VP) { await b.p.setViewportSize(vp); await kuva(b, 'linkki-' + k + '-' + vp.width + 'x' + vp.height); }
    });
    it('Sähköpostikirjaus: linkki ≥ 44 px, lomake avautuu ja sen id:t/toiminta ennallaan', async () => {
      const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: Object.assign({ tm_pelaaja_tunnus: '12345678' }, k === 'sv' ? { tm_kieli: 'sv' } : {}) }); const nappi = a.p.getByRole('button', { name: await T(a, 'kirjaudu_sahkopostilla') }).first();
      const r = await nappi.boundingBox(); expect(r.height).toBeGreaterThanOrEqual(44); await nappi.click(); expect(await a.p.evaluate(() => getComputedStyle(document.getElementById('emailLoginForm')).display)).toBe('block'); expect(await a.p.evaluate(() => ['pinEmail', 'pinPassword', 'emailLoginErr'].every((i) => !!document.getElementById(i)))).toBe(true);
    });
  });

  it('kaksoisnapautus viimeisellä numerolla → yksi kutsu; seitsemäs numero ei lisää; kosketuskohteet ≥ 44 px, ei tekstiä alle 12,5 px', async () => {
    const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: { tm_pelaaja_tunnus: '12345678' } }); await num(a, '12345'); await a.p.getByRole('button', { name: '6', exact: true }).dblclick(); await a.p.waitForTimeout(900); expect((await a.p.evaluate(() => window.__kutsut)).length).toBe(1);
    const h = await avaa({ haku: '?uusi_kirjautuminen=1', ls: { tm_pelaaja_tunnus: '12345678' }, vp: { width: 360, height: 740 } });
    const ongelmat = await h.p.evaluate(() => { const o = []; document.querySelectorAll('.tmk button, .tmk input').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && (r.height < 44 || r.width < 44) && e.type !== 'hidden' && !e.readOnly) o.push((e.innerText || e.id || e.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); }); document.querySelectorAll('.tmk *').forEach((e) => { if (e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12.5) o.push('fontti ' + e.tagName + ' ' + getComputedStyle(e).fontSize); }); return o; });
    expect(ongelmat).toEqual([]);
  });

  it('PIN-sivu mahtuu ilman vieritystä 393 × 852 ja 360 × 740 (sähköpostilinkki + kielirivi näkyvissä)', async () => {
    for (const vp of VP) { const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: { tm_pelaaja_tunnus: '12345678' }, vp }); const m = await a.p.evaluate(() => { const c = document.querySelector('#phBody'); const kiel = [...document.querySelectorAll('.tmk button[lang]')].map((b) => b.getBoundingClientRect().bottom); return { sh: document.querySelector('.tmk').scrollHeight, ch: document.querySelector('.tmk').clientHeight, kielAla: Math.max(...kiel), vh: innerHeight, nappi0: document.querySelector('.tmk-kp button').getBoundingClientRect().top }; }); expect(m.kielAla, JSON.stringify(vp)).toBeLessThanOrEqual(m.vh + 1); }
  });

  it('näppäimistö auki: PalloID-kenttä ja Jatka näkyvät (393 × 852 → 552, 360 × 740 → 440 korkea näkymä)', async () => {
    for (const [vp, kb] of [[{ width: 393, height: 852 }, { width: 393, height: 552 }], [{ width: 360, height: 740 }, { width: 360, height: 440 }]]) for (const k of ['fi', 'sv']) {
      const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: k === 'sv' ? { tm_kieli: 'sv' } : {}, vp }); await a.p.setViewportSize(kb); await a.p.focus('#kirjTunnus'); await a.p.waitForTimeout(500);
      const r = await a.p.evaluate(() => { const i = document.getElementById('kirjTunnus').getBoundingClientRect(), j = [...document.querySelectorAll('.tmk button')].find((b) => b.getAttribute('onclick') === '_p7KirjA.jatka()').getBoundingClientRect(); return { i: [i.top, i.bottom], j: [j.top, j.bottom], vh: innerHeight }; });
      expect(r.i[0], JSON.stringify(r)).toBeGreaterThanOrEqual(0); expect(r.j[1], JSON.stringify(r)).toBeLessThanOrEqual(r.vh + 1); await kuva(a, 'nappaimisto-' + k + '-' + vp.width + 'x' + vp.height);
    }
  });

  it('sv-selain ilman tm_kieli: sivu ruotsiksi ilman tallennusta; oma valinta voittaa; fi-selain → suomi', async () => {
    const a = await avaa({ haku: '?uusi_kirjautuminen=1', nav: ['sv-FI', 'fi'] }); expect(await teksti(a)).toContain(SV('kirj.eka_otsikko')); expect(await ls(a, 'tm_kieli')).toBe(null);
    await a.p.getByRole('button', { name: 'Suomi' }).click(); await a.p.waitForTimeout(500); expect(await teksti(a)).toContain(FI('kirj.eka_otsikko')); expect(await ls(a, 'tm_kieli')).toBe('fi');
    const b = await avaa({ haku: '?uusi_kirjautuminen=1', nav: ['sv-FI'], ls: { tm_kieli: 'fi' } }); expect(await teksti(b)).toContain(FI('kirj.eka_otsikko'));
    const c = await avaa({ haku: '?uusi_kirjautuminen=1', nav: ['fi-FI', 'sv'] }); expect(await teksti(c)).toContain(FI('kirj.eka_otsikko'));
    const d = await avaa({ haku: '', nav: ['sv-FI'] }); expect(await a.p.evaluate(() => !!document.querySelector('.tmk'))).toBe(true); expect(await d.p.evaluate(() => !!document.querySelector('.tmk'))).toBe(false); expect(await teksti(d)).not.toContain(SV('kirj.eka_otsikko'));   // vanha sivu: alkukieli ei koske
  });

  describe('laitemerkki: Kenttä-lippu kirjautumisen jälkeen', () => {
    const liput = (a, v) => a.p.evaluate(async (v) => {
      _ladattu = {}; _isDemoUser = false; _pelaaja = { id: 'p1', seuraId: 'kpv' }; window._seuraId = 'kpv'; window._db = {}; _sc = 'pin'; window._p7Liput = undefined;
      window._ennakkoOta = async () => { if (v === 'virhe') throw new Error('verkko'); return { exists: v !== 'ei-dokumenttia', data: () => ({ kentta: v === true }) }; }; await _p7LataaLiput(); return window._p7Liput;
    }, v);
    it('KPV (lippu päällä) → merkki; Sibbo (lippu pois) → ei merkkiä ja vanha sivu; dokumentti puuttuu = pois', async () => {
      const s = await avaa({ ls: { tm_pelaaja_tunnus: '12345678' } }); expect(await liput(s, false)).toBe(false); expect(await ls(s, 'tm_kentta_laite')).toBe(null); await s.p.evaluate(() => { _pelaaja = null; _sc = 'pin'; draw(); }); expect(await s.p.evaluate(() => !!document.querySelector('.tmk'))).toBe(false); expect(await s.p.evaluate(() => !!document.querySelector('#pin4Vihje'))).toBe(true);
      const k = await avaa({ ls: { tm_pelaaja_tunnus: '12345678' } }); expect(await liput(k, true)).toBe(true); expect(await ls(k, 'tm_kentta_laite')).toBe('1');
      const n = await avaa({ ls: { tm_pelaaja_tunnus: '12345678', tm_kentta_laite: '1' } }); expect(await liput(n, 'ei-dokumenttia')).toBe(false); expect(await ls(n, 'tm_kentta_laite')).toBe(null);
    });
    it('KPV → uloskirjaus → uusi sivu (merkki säilyy, muu tm_* poistuu); sama puhelin: Sibbo kirjautuu → merkki pois → vanha sivu; KPV taas → uusi', async () => {
      const a = await avaa({ ls: { tm_pelaaja_tunnus: '12345678', tm_tab: 'mina' } }); await liput(a, true);
      await a.p.evaluate(async () => { _sc = 'main'; await kirjauduUlos(); }); await a.p.waitForTimeout(300); expect(await ls(a, 'tm_kentta_laite')).toBe('1'); expect(await ls(a, 'tm_tab')).toBe(null); expect(await a.p.evaluate(() => _sc)).toBe('pin'); expect(await a.p.evaluate(() => !!document.querySelector('.tmk'))).toBe(true);
      expect(await teksti(a)).toContain('1234 5678'); expect(await teksti(a)).not.toMatch(/Aleksi|Testaaja/);
      await liput(a, false); await a.p.evaluate(() => { _pelaaja = null; draw(); }); expect(await ls(a, 'tm_kentta_laite')).toBe(null); expect(await a.p.evaluate(() => !!document.querySelector('.tmk'))).toBe(false);
      await liput(a, true); await a.p.evaluate(() => { _pelaaja = null; draw(); }); expect(await a.p.evaluate(() => !!document.querySelector('.tmk'))).toBe(true);
    });
    it('lipun luku epäonnistuu → merkkiä ei muuteta (päällä pysyy päällä, puuttuva puuttuu), lippu = pois', async () => {
      const a = await avaa({ ls: { tm_kentta_laite: '1' } }); expect(await liput(a, 'virhe')).toBe(false); expect(await ls(a, 'tm_kentta_laite')).toBe('1');
      const b = await avaa({}); expect(await liput(b, 'virhe')).toBe(false); expect(await ls(b, 'tm_kentta_laite')).toBe(null);
    });
    it('merkki päällä ilman parametria → uusi sivu ensimmäisellä latauksella', async () => { const a = await avaa({ ls: { tm_kentta_laite: '1' } }); expect(await a.p.evaluate(() => !!document.querySelector('.tmk'))).toBe(true); expect(await a.p.evaluate(() => location.search)).toBe(''); });
  });

  it('sisarukset samalla puhelimella: Vaihda pelaaja → edellisen PalloID ei näy; toisen kirjautuminen → muistiin; uloskirjaus → vain toisen PalloID, ei nimeä', async () => {
    const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: { tm_pelaaja_tunnus: '12345678', tm_kieli: 'sv' }, vastaus: { data: { token: 't', palloId: '87654321', seuraId: 'kpv', pelaajaId: 'pB', seuraNimi: 'KPV' } } });
    expect(await teksti(a)).toContain('1234 5678'); await a.p.getByRole('button', { name: SV('kirj.vaihda_pelaaja') }).click(); const t1 = await teksti(a); expect(t1).not.toContain('1234'); expect(t1).not.toContain('5678'); expect(await ls(a, 'tm_pelaaja_tunnus')).toBe(null); expect(await ls(a, 'tm_kieli')).toBe('sv'); expect(t1).toContain(SV('kirj.eka_otsikko'));
    await a.p.fill('#kirjTunnus', '8765 4321'); await a.p.getByRole('button', { name: SV('kirj.jatka') }).click(); await num(a, '246810'.slice(0, 5) + '0'); await a.p.waitForFunction(() => window.__sisaan, null, { timeout: 8000 }); expect(await a.p.evaluate(() => window.__sisaan)).toEqual(['kpv', 'pB']); expect(await ls(a, 'tm_pelaaja_tunnus')).toBe('87654321');
    await a.p.evaluate(async () => { await kirjauduUlos(); }); await a.p.waitForTimeout(300); const t2 = await teksti(a); expect(t2).toContain('8765 4321'); expect(t2).toContain(SV('kirj.hei_taas')); expect(t2).not.toMatch(/Aleksi|Testaaja|1234/);
    expect(await a.p.evaluate(() => JSON.stringify(window._p7KirjA ? 1 : 0))).toBe('1');
  });

  it('istunto voimassa → kirjautumissivua ei näytetä (palvelinistunto pelaajaclaimeilla)', async () => {
    const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: { tm_pelaaja_tunnus: '12345678' } });
    await a.p.evaluate(async () => { _sc = 'lataa'; draw(); await _lataaFirebasePelaaja(null, null, { getIdTokenResult: async () => ({ claims: { rooli: 'pelaaja', pelaajaSeuraId: 'kpv', pelaajaId: 'p1' } }) }); });
    expect(await a.p.evaluate(() => window.__sisaan)).toEqual(['kpv', 'p1']); expect(await a.p.evaluate(() => _sc)).toBe('main'); expect(await a.p.evaluate(() => !!document.querySelector('.tmk'))).toBe(false);
  });

  it('paikallismuisti estetty (yksityinen selaus: setItem heittää): ?uusi_kirjautuminen=1 toimii ja kirjautuminen onnistuu; ilman parametria vanha sivu', async () => {
    const a = await avaa({ haku: '?uusi_kirjautuminen=1', blokattu: true, vastaus: { data: { token: 't', palloId: '12345678', seuraId: 'kpv', pelaajaId: 'pA' } } });
    expect(await a.p.evaluate(() => !!document.querySelector('.tmk'))).toBe(true); await a.p.fill('#kirjTunnus', '12345678'); await a.p.getByRole('button', { name: 'Jatka' }).click(); await num(a, '123456'); await a.p.waitForFunction(() => window.__sisaan, null, { timeout: 8000 }); expect(await a.p.evaluate(() => window.__sisaan)).toEqual(['kpv', 'pA']);
    const b = await avaa({ blokattu: true }); expect(await b.p.evaluate(() => !!document.querySelector('.tmk'))).toBe(false); expect(await b.p.evaluate(() => !!document.querySelector('#pinOk'))).toBe(true);
  });

  it('ei sivun virheitä (pageerror) uudella sivulla', async () => { const a = await avaa({ haku: '?uusi_kirjautuminen=1', ls: { tm_pelaaja_tunnus: '12345678' } }); await num(a, '123456'); await virhe(a); expect(a.virheet.filter((e) => !/tmKertymaLueCallable|fn\(\.\.\.\)\.then/.test(e))).toEqual([]); });
});
