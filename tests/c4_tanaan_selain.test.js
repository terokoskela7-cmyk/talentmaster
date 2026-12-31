/* TÄNÄÄN C4 — ikäryhmien omat Tänään-sivut selaimessa (Leikkija 8–12 v, Showcase 16–19 v; 13–15 ennallaan). Vain Kenttä-lipun takana. 360 × 740 ja 393 × 852; fi/sv/en. Kuvat: docs/ui-kuvat/tanaan-c4/ (TM_KUVAT=1). */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync } from 'fs';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
import { ALEX } from '../tools/i18n/sv_fixtuuri.mjs';
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..'), SIVU = join(JUURI, 'TalentMaster_Pelaaja_v7.html'), KUVAT = process.env.TM_KUVAT_HAKEMISTO || join(JUURI, 'docs', 'ui-kuvat', 'tanaan-c4');
const KUVIA = process.env.TM_KUVAT === '1';
const HARJ = { nimi: 'Vastaanota ja käännä', ohje: 'Syötä seinään ja avaa lantio. Käännä pallo uuteen suuntaan yhdellä kosketuksella.', kesto: '15 min', jaksosta: true };

describe.skipIf(!CHROME_KAYTOSSA)('Pelaaja · Tänään C4 (selain)', () => {
  let selain, a;
  beforeAll(async () => {
    selain = await kaynnistaSelain(); if (KUVIA) mkdirSync(KUVAT, { recursive: true });
    a = await avaaSivu(selain, { tiedosto: SIVU }, { viewport: { width: 393, height: 852 }, odota: () => typeof draw === 'function' && window.TM_TANAAN_C3 !== undefined });
    await a.p.evaluate((pel) => { window.__pel = pel; window.__paivaIso0 = window._paivaIso; localStorage.setItem('tm_pelaaja_tervetullut_' + pel.id, '1'); localStorage.setItem('tm_pwa_kehote_ohitettu', String(Date.now())); }, Object.assign({ id: 'x1' }, ALEX));
  }, 60000);
  afterAll(async () => { if (a) await a.sulje(); if (selain) await selain.close(); }, 30000);
  const virheet = () => a.virheet.filter((e) => !/tmKertymaLueCallable|fn\(\.\.\.\)\.then/.test(e));
  /* o: { tila: uusi|vk1|vk1v|vk3|su|loppu|tauko, ika, kieli, id, lippu, kal ('tapahtuma'|'tyhja'|'lataa'), notif ('peruttu'|'luku'|[]), klippi, kehu, valmiiksi, verkko, kertyma, pel (muutokset) } */
  const aseta = (o) => a.p.evaluate((o) => {
    const pel = JSON.parse(JSON.stringify(window.__pel)); delete pel.luotu; const nyt = new Date(), y = nyt.getFullYear();
    if (typeof tmAsetaKieli === 'function') tmAsetaKieli(o.kieli || 'fi', false);
    const su = new Date(nyt); su.setDate(su.getDate() + ((7 - su.getDay()) % 7)); const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const tl = o.tila || 'vk1', pv = tl === 'su' || tl === 'loppu' ? su : nyt; window._paivaIso = () => iso(pv);   // sunnuntai/loppu: lähin sunnuntai; muuten oikea tänään
    const nollaa = (n) => new Date(pv.getFullYear(), pv.getMonth(), pv.getDate() - n, 12).toISOString();
    const alku = { vk1: 2, vk1v: 2, vk3: 15, vk6: 37, su: 10, loppu: 6 * 7 + 3 }[tl];
    pel.jaksofokus_historia = []; delete pel.idp_sitoumus_pvm; pel.syntymaVuosi = y - (o.ika || 13);
    if (tl === 'uusi') { pel.jaksofokus = null; pel.ydinvahvuus = null; }
    else if (tl === 'tauko') pel.jaksofokus = Object.assign({}, pel.jaksofokus, { alkoi: new Date(pv.getFullYear(), pv.getMonth(), pv.getDate() + 4, 12).toISOString(), kesto_vk: 6, konsepti_nimi: 'Haltuunotto' });
    else pel.jaksofokus = Object.assign({}, pel.jaksofokus, { alkoi: nollaa(alku), kesto_vk: 6, konsepti_nimi: 'Haltuunotto', osat: [{ teksti: 'Ensikosketus pelaa' }, { teksti: 'Katso ympärillesi' }], tukitavoitteet: [{ alue: 'fy_ketteryys', kuvaus: 'Kehonhallinta', perustelu: 'Tukee vahvuuttasi: kehonhallinta.', lahde: { tyyppi: 'testi', viite: 'lin30m', pvm: '2026-10-01' }, harjoitteet: [] }] });
    Object.assign(pel, o.pel || {}); if (o.jf) pel.jaksofokus = Object.assign({}, pel.jaksofokus, o.jf);
    _kirjVanhin = o.vanhin === 'ei' ? undefined : (o.vanhin === undefined ? null : o.vanhin);   // vanhin ladattu kirjauspäivä (oletus: ei kirjauksia = uusi pelaaja)
    _kirjDpv = o.dpv; _isDemoUser = false; _uloskirjautunut = false; _pelaaja = pel; _stage = _laskeStage(pel.syntymaVuosi, pel); window._seuraId = pel.seuraId; _ladattu.k1liput = true; window._p7Liput = o.lippu !== false; _ladattu.idp = true; window._p7IdpLuettu = true;
    Object.defineProperty(navigator, 'onLine', { get: () => o.verkko !== false, configurable: true });
    _streak = o.putki || 0; window.__rsvp = []; window.__kirj = []; window.__store = {}; window._p7Tr = undefined; _ladattu.kertyma = true; window._p7Kertyma = o.kertyma ? { kausi: { treeni: { lasna: 12, yht: 12, paik: 0, myoh: 0 }, ryhma: { lasna: 0 }, aamu: { lasna: 0 }, ottelu: { lasna: 3 }, omatoimi: { n: 5 } }, vk4: null, viikot: [] } : null;
    window._p7Sitoumus = null; if (tl === 'vk3' || tl === 'vk6' || tl === 'vk1v' || tl === 'su' || tl === 'loppu') { const J = window.TM_JAKSON_VALINTA; window._p7Sitoumus = J.tmJvKirjoitaValinta(null, J.tmJvAvain(pel.jaksofokus), { valinta: { koodi: null, oma: 'Pidän pallon lähellä', teksti: 'Pidän pallon lähellä' }, viikkoteko: 'Kaksi treeniä viikossa' }, { nyt: pel.jaksofokus.alkoi }); }
    const ev = (id, nimi, h, extra) => Object.assign({ id, nimi, tyyppi: 'harjoitus', paikka: 'Keskuskenttä', _d: new Date(nyt.getTime() + h * 3600000), _omaSaatavuus: null }, extra || {});
    _ladattu.kalenteri = o.kal !== 'lataa'; window._p7Kalenteri = o.kal === 'lataa' ? null : o.kal === 'tyhja' ? [] : [ev('e1', 'Joukkueharjoitus', 26), ev('e2', 'Harjoitusottelu', 80, { tyyppi: 'ottelu', paikka: 'Kenttä 2' })];
    const alkaa = new Date(nyt.getTime() + 3600000).toISOString();
    _ladattu.notif = true; window._p7Notif = o.notif === 'peruttu' ? [{ id: 'n1', tyyppi: 'peruttu', teksti: 'Peruttu: Pelitreeni', luettu: false, luotu: nyt.toISOString(), tapahtuma_alkaa: alkaa, ilmoitus: { tyyppi: 'peruttu', nimi: 'Pelitreeni' } }]
      : o.notif === 'paljon' ? Array.from({ length: 64 }, (_, i) => ({ id: 'm' + i, tyyppi: 'muutos', teksti: 'Muutos: Joukkueharjoitus', luettu: false, luotu: nyt.toISOString(), tapahtuma_id: i % 2 ? 'e1' : 'e2', ilmoitus: { tyyppi: 'muutos', nimi: 'Joukkueharjoitus', aika: '17.30' } }))
      : o.notif === 'luku' ? [{ id: 'n2', tyyppi: 'muutos', teksti: 'Muutos: Joukkueharjoitus', luettu: false, luotu: nyt.toISOString(), tapahtuma_id: 'e1', ilmoitus: { tyyppi: 'muutos', nimi: 'Joukkueharjoitus', aika: '17.30' } }, { id: 'n3', tyyppi: 'muutos', teksti: 'Muutos: Harjoitusottelu', luettu: false, luotu: nyt.toISOString(), tapahtuma_id: 'e2', ilmoitus: { tyyppi: 'muutos', nimi: 'Harjoitusottelu', aika: '18.00' } }] : [];
    const st = window.__store; const ref = (p) => ({ collection: (c) => ({ doc: (d) => ref(p + '/' + c + '/' + d) }), async get() { const d = st[p]; return { exists: !!d, data: () => d }; }, async set(v, op) { if (/lasnaolijat/.test(p)) window.__rsvp.push([p, v]); if (/kirjaukset/.test(p)) window.__kirj.push([p, Object.keys(v)]); st[p] = Object.assign(st[p] || {}, v); }, async update(v) { st[p] = Object.assign(st[p] || {}, v); } });
    window._db = { collection: (c) => ({ doc: (d) => ref(c + '/' + d) }), batch: () => { const ops = []; return { set: (r, v, op) => ops.push(() => r.set(v, op)), update: (r, v) => ops.push(() => r.set(v, { merge: true })), commit: async () => { for (const f of ops) await f(); } }; } }; pel.id = o.id || 'x1'; _pelaaja.seuraId = 'qg'; window._seuraId = 'qg';
    if (o.valmiiksi) st['seurat/qg/pelaajat/' + pel.id + '/kirjaukset/' + _paivaIso()] = o.valmiiksi;
    const ketju = (t, vast) => ({ id: 'k' + t, t: nyt.getTime() - t * 3600000, suljettu: false, kuittaus_lause: '', vastaus: vast ? { valinta: 'a', teksti: '', aika: nyt.getTime() - 1800000, luettu: false } : null });
    window._p7Kp = { ladattu: Date.now(), ketjut: o.klippi ? [ketju(5, false)] : [], valittu: null, valinta: '', teksti: '', tallentaa: false };
    window._viimeisinKehu = o.kehu ? { teksti: 'Hieno peli viikonloppuna!', lahettaja: 'Valmentaja', emoji: '' } : null; try { _viimeisinKehu = window._viimeisinKehu; } catch (e) {}
    window._p7Vk = tl === 'su' ? { pvm: iso(pv), tila: 'auki', valinnat: {}, lause: '', tallentaa: false, kysymykset: [] } : { pvm: null, tila: null, valinnat: {}, lause: '', tallentaa: false, kysymykset: [] };
    window._p7SeuraPankki = { seuraId: 'qg', harjoitteet: [Object.assign({ id: 'h1', tila: 'hyvaksytty', konsepti: pel.jaksofokus && pel.jaksofokus.konsepti_avain, kaytto: 'kotiin' }, o.harj || window.__harj)] };
    window.valitsePaivanHarjoite = () => (o.eiTreenia ? null : window.__harj);
    window._havLkm = o.hav || 0; _sc = 'main'; _tab = o.sivu || 'tanaan'; draw(); document.querySelectorAll('.fc-ov,#thOv,[id*=Tervetul]').forEach((e) => e.remove());
  }, o).then(() => a.p.waitForTimeout(300));
  const sivu = async (s) => { await a.p.evaluate((s) => { _tab = s; draw(); }, s); await a.p.waitForTimeout(200); };
  const teksti = () => a.p.evaluate(() => document.querySelector('#phBody').innerText);
  const sisalto = () => a.p.evaluate(() => document.querySelector('#phBody').textContent);   // myös kokoontaitetut Minä-ryhmät
  const ei_vaaka = () => a.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.querySelector('#phBody').scrollWidth <= window.innerWidth + 1);
  const taytetyt = () => a.p.evaluate(() => Array.from(document.querySelectorAll('#phBody button, #phBody [role=button], #phBody a')).filter((e) => { const c = getComputedStyle(e), b = c.backgroundColor, r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && b !== 'rgba(0, 0, 0, 0)' && b !== 'transparent' && !/^rgba\(\d+, \d+, \d+, 0(\.\d+)?\)$/.test(b) && !e.closest('.tabs') && !e.disabled; }).length);
  const kuva = async (nimi) => { if (KUVIA) { await a.p.evaluate(() => Array.from(document.body.children).forEach((e) => { if (e.style.position === 'fixed' && /yhteytt|nätverk/i.test(e.textContent || '')) e.remove(); })); await a.p.evaluate(() => document.querySelectorAll('.scroll').forEach((e) => { e.scrollTop = 0; })); await a.p.waitForTimeout(400); await a.p.screenshot({ path: join(KUVAT, nimi + '.png') }); } };
  const merkki = () => a.p.evaluate(() => { const e = document.getElementById('p7MeistaMerkki'); return e ? e.textContent.trim() : null; });
  const asetaKoko = (w, h) => a.p.setViewportSize({ width: w, height: h });
  const TREENI = (o) => Object.assign({ eiTreenia: false }, o);
  beforeAll(async () => { await a.p.evaluate((h) => { window.__harj = h; }, HARJ); });

  const SIJ2 = (sel) => a.p.evaluate((sel) => { const b = document.querySelector(sel), tab = document.querySelector('.tabs'), r = b && b.getBoundingClientRect(), tr = tab && tab.getBoundingClientRect(); return { on: !!b, top: r && r.top, bottom: r && r.bottom, tabTop: tr && tr.top, vieritetty: Array.from(document.querySelectorAll('.scroll')).some((e) => e.scrollTop !== 0) }; }, sel);
  const LEIKKIJA = 10, SHOW = 17, TILAT = ['uusi', 'vk1', 'vk1v', 'vk3', 'su', 'loppu', 'tauko'];
  const KIELET = { fi: { moi: 'Moi, Alex!', tehtava: 'Tässä on viikon tehtävä.', tein: 'Tein sen!', kerran: 'Tehty kerran', n: 'Tehty 3 kertaa', nyt: 'tällä viikolla', harj: 'harjoittelet' }, sv: { moi: 'Hej, Alex!', tehtava: 'Här är veckans uppgift.', tein: 'Jag gjorde det!', kerran: 'Gjort en gång', n: 'Gjort 3 gånger', nyt: 'den här veckan', harj: 'du övar' }, en: { moi: 'Hi, Alex!', tehtava: "Here's this week's challenge.", tein: 'I did it!', kerran: 'Done once', n: 'Done 3 times', nyt: 'this week', harj: 'practising' } };
  const TALLA_VIIKOLLA = () => a.p.evaluate(() => { const d = new Date(), ero = (d.getDay() + 6) % 7, p = (n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ero + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }; return { ma: p(0), ti: p(1), ke: p(2), edSu: p(-1), edLa: p(-2), seurMa: p(7) }; });

  it('Leikkija (8–12 v): "Moi, {nimi}!" + viikon tehtävä + yksi iso tehtävä + "Tein sen!" näkyy ilman vieritystä 393 × 852 kaikissa tiloissa (fi/sv/en); ei kenttää, jakson valintaa, tavoitelukua eikä palkkia', async () => {
    for (const kieli of ['fi', 'sv', 'en']) for (const tila of TILAT) {
      await aseta({ tila, kieli, ika: LEIKKIJA }); const K = KIELET[kieli], t = await teksti(), sel = kieli + ' ' + tila;
      if (tila === 'su') expect(t, sel + ' sunnuntain kysymykset eivät koske leikkijää (K4: "Leikkijä tulee K5:ssä", kuten C3:ssa)').not.toMatch(/Miten viikko meni|Hur gick veckan|How did the week go/);
      expect(t, sel).toContain(K.moi); expect(t, sel).toContain(K.tehtava); expect(t, sel).toContain('Vastaanota ja käännä'); expect(t, sel).toContain(K.tein); expect(t, sel).toMatch(/Syötä seinään/);
      expect(await a.p.evaluate(() => !!document.querySelector('.kt, [data-c3-kentta], [data-jv-kortti], [data-c3-viikolla], [data-c3-osat]') || /Valitse, missä haluat onnistua|Sinun valintasi tässä jaksossa/i.test(document.querySelector('#phBody').textContent)), sel + ' ei kenttää eikä jakson valintaa').toBe(false);
      expect(await a.p.evaluate(() => !!document.querySelector('[role=progressbar], progress, [data-tr-tehty-lkm]') || /\d+\s*\/\s*\d+/.test(document.querySelector('#phBody').innerText)), sel + ' ei palkkia eikä tavoitelukua').toBe(false);
      if (tila !== 'loppu') { const r = await SIJ2('[data-tr-tein-sen]'); expect(r.on, sel).toBe(true); expect(r.bottom, sel + ' Tein sen! alareuna').toBeLessThanOrEqual(r.tabTop); expect(r.top, sel).toBeGreaterThan(0); expect(r.vieritetty, 'ei vieritetty ' + sel).toBe(false); }
      expect(await taytetyt(), sel + ' yksi täytetty nappi').toBeLessThanOrEqual(1); expect(await ei_vaaka(), sel + ' vaaka').toBe(true);
      if (kieli === 'fi' || tila === 'vk3') await kuva('393-leikkija-' + tila + '-' + kieli);
    }
    expect(virheet()).toEqual([]);
  }, 240000);
  it('Leikkija 360 × 740: tehtävän nimi ja "Tein sen!" näkyvät ilman vieritystä (fi + sv)', async () => {
    await asetaKoko(360, 740);
    try { for (const kieli of ['fi', 'sv']) for (const tila of ['uusi', 'vk1', 'vk1v', 'vk3', 'tauko']) { await aseta({ tila, kieli, ika: LEIKKIJA }); const r = await SIJ2('[data-tr-tein-sen]'); expect(r.bottom, kieli + tila).toBeLessThanOrEqual(r.tabTop); expect(await ei_vaaka()).toBe(true); if (tila === 'vk3') await kuva('360-leikkija-vk3-' + kieli); } } finally { await asetaKoko(393, 852); }
  }, 180000);
  it('Leikkija: "Tehty kerran / Tehty n kertaa" = tämän kalenteriviikon (ma–su) päivän treenit; nolla → ei riviä; viime viikko ei lasketa', async () => {
    const P = await TALLA_VIIKOLLA(), rivi = () => a.p.evaluate(() => { const e = document.querySelector('[data-tr-tehty-lkm]'); return e ? e.textContent.trim() : null; });
    await aseta({ tila: 'vk3', ika: LEIKKIJA, dpv: [] }); expect(await rivi(), 'nolla').toBeNull();
    await aseta({ tila: 'vk3', ika: LEIKKIJA, dpv: [P.edSu, P.edLa, P.seurMa] }); expect(await rivi(), 'vain viime viikko / ensi viikko').toBeNull();
    await aseta({ tila: 'vk3', ika: LEIKKIJA, dpv: [P.edSu, P.ma] }); expect(await rivi()).toBe('Tehty kerran');
    for (const kieli of ['fi', 'sv', 'en']) { await aseta({ tila: 'vk3', ika: LEIKKIJA, kieli, dpv: [P.ma, P.ti, P.ke, P.edSu] }); expect(await rivi(), kieli).toBe(KIELET[kieli].n); if (kieli === 'fi') await kuva('393-leikkija-tehty-n'); }
    await aseta({ tila: 'vk3', ika: LEIKKIJA, dpv: undefined }); expect(await rivi(), 'kirjauksia ei vielä ladattu').toBeNull();
  }, 90000);
  it('Leikkija: "Tein sen!" tallentaa kuten C2 (yksi kirjaus, kaksoisnapautus ei tee kahta, verkkovirhe näkyy eikä väitä tehdyksi); jälkeen Tehty-sivu, paluussa "Tehty kerran" ja tehty-kortti; uudelleenlataus näyttää tehdyksi; ohje avautuu tehtävästä', async () => {
    const kirj = () => a.p.evaluate(() => window.__kirj.filter((k) => /\/kirjaukset\//.test(k[0]) && k[1].includes('tehty_D')).length);
    await aseta({ tila: 'vk3', ika: LEIKKIJA, dpv: [] }); await a.p.evaluate(() => { const b = document.querySelector('[data-tr-tein-sen]'); b.click(); b.click(); }); await a.p.waitForSelector('[data-tr-tehty]'); await a.p.waitForTimeout(250);
    expect(await kirj(), 'kaksoisnapautus: yksi kirjaus').toBe(1); expect(await a.p.evaluate(() => Object.values(window.__store).some((d) => d && d.tehty_D === true && d.harjoite_nimi === 'Vastaanota ja käännä' || d && d.tehty_D === true))).toBe(true);
    await kuva('393-leikkija-tehty-sivu'); await a.p.click('[data-tr-valmis]'); await a.p.waitForTimeout(250);
    const r = await a.p.evaluate(() => ({ rivi: (document.querySelector('[data-tr-tehty-lkm]') || {}).textContent, nappi: !!document.querySelector('[data-tr-tein-sen]'), kortti: !!document.querySelector('[data-tr-kortti="tehty"]') })); expect(r.rivi.trim()).toBe('Tehty kerran'); expect(r.nappi).toBe(false); expect(r.kortti).toBe(true); await kuva('393-leikkija-tehty');
    await a.p.evaluate(() => { window._p7Tr = undefined; _p7TrLataa(); draw(); }); await a.p.waitForTimeout(400); expect(await a.p.evaluate(() => !!document.querySelector('[data-tr-kortti="tehty"]')), 'uudelleenlataus: tehty').toBe(true); expect(await kirj(), 'ei toista kirjausta').toBe(1);
    await aseta({ tila: 'vk3', ika: LEIKKIJA, dpv: [], verkko: false }); await a.p.click('[data-tr-tein-sen]'); await a.p.waitForTimeout(400);
    const v = await a.p.evaluate(() => ({ sivu: !!document.querySelector('[data-tr-tehty]'), nappi: !!document.querySelector('[data-tr-tein-sen]') && !document.querySelector('[data-tr-tein-sen]').disabled, rivi: !!document.querySelector('[data-tr-tehty-lkm]'), toast: Array.from(document.body.children).some((e) => /ei yhteytt|nätverk|anslutning|verkko|Ei yhteyttä/i.test(e.textContent || '') && e.style.position === 'fixed') }));
    expect(v.sivu).toBe(false); expect(v.nappi, 'nappi takaisin päälle').toBe(true); expect(v.rivi).toBe(false); expect(v.toast, 'virheviesti').toBe(true); expect(await kirj()).toBe(0);
    await a.p.evaluate(() => Object.defineProperty(navigator, 'onLine', { get: () => true, configurable: true })); await a.p.click('[data-tr-tein-sen]'); await a.p.waitForSelector('[data-tr-tehty]'); expect(await kirj(), 'verkon palattua yksi kirjaus').toBe(1);
    await aseta({ tila: 'vk3', ika: LEIKKIJA }); await a.p.click('[data-tr-tehtava]'); await a.p.waitForSelector('[data-tr-ohje]'); expect(await a.p.evaluate(() => document.querySelector('[data-tr-ohje]').textContent)).toMatch(/Syötä seinään/); expect(await kirj(), 'ohjeen avaus ei kirjaa').toBe(0);
    await a.p.evaluate(() => _p7TrSulje(true)); expect(virheet()).toEqual([]);
  }, 120000);
  it('Leikkija: peruttu heti otsikon alla, klippi, seuraava tapahtuma ja kehu kuten C3:ssa; sunnuntain kysymykset kuten C3:ssa', async () => {
    await aseta({ tila: 'vk3', ika: LEIKKIJA, notif: 'peruttu', klippi: true, kehu: true }); const j = await a.p.evaluate(() => { const y = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top : null; }; return { otsikko: document.querySelector('[data-c3-ala]').getBoundingClientRect().bottom, peruttu: y('[data-c3-peruttu]'), klippi: y('[data-kp-kortti]'), tehtava: y('[data-tr-tehtava]'), tapahtuma: y('[data-c3-tapahtuma]'), kehu: y('.k1-kehu') }; });
    expect(j.peruttu).toBeGreaterThanOrEqual(j.otsikko - 1); expect(j.peruttu).toBeLessThan(j.tehtava); expect(j.tapahtuma).not.toBeNull(); expect(j.kehu).not.toBeNull(); await kuva('393-leikkija-peruttu');
    await aseta({ tila: 'su', ika: LEIKKIJA }); expect(await a.p.evaluate(() => !!document.getElementById('p7VkValmis'))).toBe(false); expect((await SIJ2('[data-tr-tein-sen]')).on).toBe(true); await kuva('393-leikkija-sunnuntai');
    await aseta({ tila: 'vk3', ika: LEIKKIJA, notif: 'peruttu' }); await kuva('393-leikkija-peruttu');
  }, 90000);

  const OSAT7 = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ teksti: ['Avaa peli linjan ohi', 'Syöttö linjan ohi', 'Tuki syötön jälkeen', 'Asento auki ennen syöttöä', 'Katso ympärillesi ennen kosketusta', 'Käännä peli nopeasti', 'Pidä pallo lähellä paineessa'][i] }));
  const OSAT7_PITKA = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ teksti: 'Osa ' + (i + 1) + ': avaa oikea syöttökulma ennen kuin pallo on tulossa sinulle' }));
  const rivit = () => a.p.evaluate(() => Array.from(document.querySelectorAll('[data-c4-osa]')).map((e) => ({ k: e.getAttribute('data-c4-osa'), tila: e.getAttribute('data-c4-tila'), t: e.textContent })));
  const jarjestys = () => a.p.evaluate(() => { const t = document.querySelector('[data-tr-kortti]'), o = document.querySelector('[data-c4-osalista]'); return t && o ? (t.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING ? 'treeni-ensin' : 'osat-ensin') : null; });

  it('Showcase (16–19 v): alarivillä aihe · jakson pituus · pelipaikka (jos tiedossa); kaikki osat tiloineen sanoin; ei kenttää; viikon osa = tällä viikolla; ei numeroita eikä tasoja (fi/sv/en)', async () => {
    for (const kieli of ['fi', 'sv', 'en']) {
      await aseta({ tila: 'vk3', kieli, ika: SHOW, pel: { pelipaikka: 'KP' } }); const K = KIELET[kieli], t = await teksti(), r = await rivit();
      expect(t, kieli).toMatch(/(Viikko|Vecka|Week) 3/); expect(await a.p.evaluate(() => document.querySelector('[data-c3-ala]').textContent), kieli + ' alarivi').toMatch(kieli === 'fi' ? /\S · 6 viikon jakso · keskuspuolustaja$/ : kieli === 'sv' ? /\S · period på 6 veckor · \S+/ : /\S · 6-week period · \S+/);
      expect(r.length, kieli + ' kaikki osat').toBe(2); expect(r.filter((x) => x.tila === 'nyt').length, 'yksi viikon osa').toBe(1); expect(r.filter((x) => x.tila === 'nyt')[0].t, kieli).toContain(K.nyt); expect(r.filter((x) => x.tila === 'harjoittelet')[0].t).toContain(K.harj);
      expect(await a.p.evaluate(() => !!document.querySelector('.kt, [data-c3-kentta], [data-c3-viikolla]')), kieli + ' ei kenttää').toBe(false); expect(await a.p.evaluate(() => /\d+\s*\/\s*\d+|taso|level|nivå/i.test(document.querySelector('[data-c4-osalista]').textContent)), 'ei numeroita eikä tasoja').toBe(false);
      expect(await taytetyt()).toBe(1); expect(await ei_vaaka()).toBe(true); if (kieli === 'fi' || true) await kuva('393-showcase-vk3-' + kieli);
    }
    await aseta({ tila: 'vk3', ika: SHOW, pel: { pelipaikka: '' } }); expect(await a.p.evaluate(() => document.querySelector('[data-c3-ala]').textContent)).toMatch(/\S · 6 viikon jakso$/); expect(virheet()).toEqual([]);
  }, 120000);
  it('Showcase: valmentajan arvioima itsenäisesti = "näkyy pelissä", viikon osa = "tällä viikolla", muut = "harjoittelet" (konseptin osista)', async () => {
    for (const kieli of ['fi', 'sv', 'en']) {
      await aseta({ tila: 'vk3', kieli, ika: SHOW, jf: { osat: null } }); const r = await rivit(); expect(r.length).toBeGreaterThanOrEqual(2);
      const tilat = r.map((x) => x.tila); expect(tilat.filter((x) => x === 'nyt').length).toBe(1); expect(tilat).toContain('nakyy'); expect(tilat.every((x) => ['nyt', 'nakyy', 'harjoittelet'].includes(x))).toBe(true);
      const sana = { fi: 'näkyy pelissä', sv: 'syns i matcher', en: 'shows in games' }[kieli]; expect(r.filter((x) => x.tila === 'nakyy').every((x) => x.t.includes(sana)), kieli).toBe(true);
      if (kieli === 'fi') await kuva('393-showcase-osat-tilat');
    }
  }, 60000);
  it('Showcase: seitsemän osaa ei työnnä "Aloita"-nappia piiloon 393 × 852 (treeni ennen osalistaa jos tila ei riitä); 360 × 740: nimi + napin yläosa; fi + sv', async () => {
    for (const [nimi, osat, odotus] of [['lyhyet', OSAT7, null], ['pitkat', OSAT7_PITKA, 'treeni-ensin']]) for (const kieli of ['fi', 'sv']) {
      await aseta({ tila: 'vk3', kieli, ika: SHOW, jf: { osat } }); expect((await rivit()).length).toBe(7); const r = await SIJ2('[data-tr-aloita]'), j = await jarjestys(), sel = nimi + ' ' + kieli;
      expect(r.bottom, sel + ' Aloita alareuna').toBeLessThanOrEqual(r.tabTop); expect(r.vieritetty).toBe(false); if (odotus) expect(j, sel).toBe(odotus); if (kieli === 'fi') await kuva('393-showcase-7-osaa-' + nimi);
    }
    await aseta({ tila: 'vk3', ika: SHOW }); expect(await jarjestys(), 'kaksi lyhyttä osaa: osat ensin kuten mallissa').toBe('osat-ensin');
    await asetaKoko(360, 740);
    try { for (const kieli of ['fi', 'sv']) for (const tila of ['vk1', 'vk1v', 'vk3']) for (const osat of [OSAT7, OSAT7_PITKA]) { await aseta({ tila, kieli, ika: SHOW, jf: { osat } }); const r = await SIJ2('[data-tr-aloita]'); expect(r.top, kieli + tila + ' napin yläosa 360').toBeLessThanOrEqual(r.tabTop - 16); expect(await ei_vaaka()).toBe(true); } await aseta({ tila: 'vk3', ika: SHOW, jf: { osat: OSAT7_PITKA } }); await kuva('360-showcase-vk3-7-osaa'); } finally { await asetaKoko(393, 852); }
  }, 240000);
  it('Showcase: jakson valinta säilyy (1. vk ennen ja jälkeen valinnan), 393 × 852 Aloita näkyy; sunnuntain kysymykset kuten C3:ssa; peruttu heti otsikon alla; uusi/tauko/loppu kuten C3', async () => {
    for (const tila of ['vk1', 'vk1v']) { await aseta({ tila, ika: SHOW }); const r = await SIJ2('[data-tr-aloita]'); expect(r.bottom, tila).toBeLessThanOrEqual(r.tabTop); expect(await teksti(), tila).toMatch(tila === 'vk1' ? /Valitse, missä haluat onnistua/i : /Pidän pallon lähellä/); await kuva('393-showcase-' + tila); }
    await aseta({ tila: 'su', ika: SHOW }); const su = await a.p.evaluate(() => ({ valmis: !!document.getElementById('p7VkValmis'), kentta: !!document.querySelector('.kt'), taytetyt: Array.from(document.querySelectorAll('#phBody button')).filter((e) => !/rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(e).backgroundColor)).map((e) => e.id) })); expect(su.valmis).toBe(true); expect(su.kentta).toBe(false); expect(su.taytetyt).toEqual(['p7VkValmis']); await kuva('393-showcase-sunnuntai');
    await aseta({ tila: 'vk3', ika: SHOW, notif: 'peruttu', klippi: true }); const j = await a.p.evaluate(() => { const y = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top : null; }; return { otsikko: document.querySelector('[data-c3-ala]').getBoundingClientRect().bottom, peruttu: y('[data-c3-peruttu]'), osat: y('[data-c4-osalista]') }; }); expect(j.peruttu).toBeGreaterThanOrEqual(j.otsikko - 1); expect(j.peruttu).toBeLessThan(j.osat); await kuva('393-showcase-peruttu');
    for (const tila of ['uusi', 'loppu', 'tauko']) { await aseta({ tila, ika: SHOW }); expect(await a.p.evaluate(() => !!document.querySelector('.kt')), tila + ' kenttä kuten C3').toBe(true); await kuva('393-showcase-' + tila); }
    expect(virheet()).toEqual([]);
  }, 120000);
  it('13–15 v ei muutu (kenttä, Tällä viikolla, vahvuus); korjaukset kaikille: peruttu-rivi ja "Tällä viikolla" amber-sävyllä (kontrasti ≥ 4,5), sv "Nu" kentällä', async () => {
    const kontrasti = (sel) => a.p.evaluate((sel) => { const e = document.querySelector(sel), c = getComputedStyle(e).color.match(/\d+(\.\d+)?/g).map(Number), L = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, lum = (x) => .2126 * L(x[0]) + .7152 * L(x[1]) + .0722 * L(x[2]); let b = e, bg = [17, 17, 16]; while (b) { const m = getComputedStyle(b).backgroundColor.match(/\d+(\.\d+)?/g); if (m && (m.length < 4 || +m[3] > .9)) { bg = m.slice(0, 3).map(Number); break; } b = b.parentElement; } const l1 = lum(c), l2 = lum(bg); return { vari: getComputedStyle(e).color, suhde: (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05) }; }, sel);
    await aseta({ tila: 'vk3', ika: 13, notif: 'peruttu' }); expect(await a.p.evaluate(() => !!document.querySelector('.kt') && !!document.querySelector('[data-c3-viikolla]') && !!document.querySelector('[data-c3-vahvuus]') && !document.querySelector('[data-c4-osalista], [data-tr-tein-sen]'))).toBe(true);
    for (const sel of ['[data-c3-peruttu] div', '[data-c3-viikolla] > div:first-child']) { const k = await kontrasti(sel); expect(k.vari, sel).not.toBe('rgb(168, 167, 159)'); expect(k.suhde, sel).toBeGreaterThanOrEqual(4.5); }
    await a.p.evaluate(() => document.documentElement.setAttribute('data-theme', 'light')); await a.p.evaluate(() => { document.documentElement.style.setProperty('--bg', '#F2EFE6'); }); const kv = await kontrasti('[data-c3-peruttu] div'); await a.p.evaluate(() => { document.documentElement.removeAttribute('data-theme'); document.documentElement.style.removeProperty('--bg'); }); expect(kv.vari, 'vaalea teema: tumma amber').toBe('rgb(154, 101, 18)');
    await aseta({ tila: 'vk3', ika: SHOW, notif: 'peruttu' }); expect((await kontrasti('[data-c3-peruttu] div')).suhde).toBeGreaterThanOrEqual(4.5); expect((await kontrasti('[data-c4-osa][data-c4-tila=nyt] span:last-child')).suhde).toBeGreaterThanOrEqual(4.5);
    for (const [kieli, nyt] of [['sv', 'Nu'], ['fi', 'Nyt'], ['en', 'Now']]) { await aseta({ tila: 'vk3', ika: 13, kieli }); expect(await a.p.evaluate(() => document.querySelector('[data-kt-nyt]').textContent), kieli).toBe(nyt); }
  }, 90000);
  it('ikäryhmän raja vuodenvaihteessa (_laskeStage): 12 → 13 ja 15 → 16; kesken oleva jakso ja valinta säilyvät', async () => {
    const kelloon = (iso) => a.p.evaluate((iso) => { window.__D0 = window.__D0 || Date; const D0 = window.__D0, t = new D0(iso).getTime(); window.Date = class extends D0 { constructor(...x) { if (x.length) super(...x); else super(t); } static now() { return t; } }; }, iso);
    const palauta = () => a.p.evaluate(() => { if (window.__D0) window.Date = window.__D0; });
    const tila = () => a.p.evaluate(() => ({ ika: document.querySelector('[data-c3], [data-c4-ika]').getAttribute('data-c4-ika'), jf: JSON.stringify(_pelaaja.jaksofokus), sit: JSON.stringify(window._p7Sitoumus), t: document.querySelector('#phBody').textContent }));
    try {
      for (const [sv, ennen, jalkeen] of [[2014, 'leikkija', 'rakentaja'], [2010, 'rakentaja', 'showcase']]) {   // 2026-12-31: ikä 12 / 16; 2027-01-01: 13 / 17
        const v = sv === 2014 ? 2014 : 2011, ens = sv === 2014 ? 'leikkija' : 'rakentaja', toi = sv === 2014 ? 'rakentaja' : 'showcase';
        await aseta({ tila: 'vk3', ika: 13, pel: { syntymaVuosi: v } }); await kelloon('2026-12-31T12:00:00'); await a.p.evaluate((v) => { _pelaaja.syntymaVuosi = v; draw(); }, v); await a.p.waitForTimeout(200); const e = await tila();
        await kelloon('2027-01-01T12:00:00'); await a.p.evaluate(() => draw()); await a.p.waitForTimeout(200); const j = await tila();
        expect(e.ika, 'ennen ' + v).toBe(ens); expect(j.ika, 'jälkeen ' + v).toBe(toi); expect(j.jf, 'jakso säilyy').toBe(e.jf); expect(j.sit, 'valinta säilyy').toBe(e.sit); expect(j.t).toContain('Pidän pallon lähellä'); expect(j.t).toMatch(/Viikko 3/);
        await palauta();
      }
      expect(await a.p.evaluate(() => { const D0 = window.__D0 || Date; return [2010, 2011, 2013, 2014].map((v) => { window.Date = class extends D0 { constructor(...x) { if (x.length) super(...x); else super('2026-12-31T12:00:00'); } }; const a = _laskeStage(v, {}); window.Date = class extends D0 { constructor(...x) { if (x.length) super(...x); else super('2027-01-01T12:00:00'); } }; const b = _laskeStage(v, {}); window.Date = D0; return a + '>' + b; }); })).toEqual(['3_showcase>3_showcase', '2_rakentaja>3_showcase', '2_rakentaja>2_rakentaja', '1_leikkija>2_rakentaja']);
    } finally { await palauta(); }
  }, 90000);

  it('E0: Leikkija — "Näytä ohje" -linkki ohjeen alla (≥ 44 px, fi/sv/en) avaa ohjesivun; Tein sen! näkyy yhä 393 × 852 ja 360 × 740', async () => {
    for (const [kieli, teksti_] of [['fi', 'Näytä ohje'], ['sv', 'Visa instruktionen'], ['en', 'Show instructions']]) {
      await aseta({ tila: 'vk3', kieli, ika: LEIKKIJA }); const r = await a.p.evaluate(() => { const l = document.querySelector('[data-tr-nayta-ohje]'), t = document.querySelector('[data-tr-tehtava]'), b = l.getBoundingClientRect(); return { teksti: l.textContent.trim(), h: b.height, w: b.width, ohjeAla: t.getBoundingClientRect().bottom, top: b.top }; });
      expect(r.teksti, kieli).toBe(teksti_); expect(r.h, kieli).toBeGreaterThanOrEqual(44); expect(r.w).toBeGreaterThanOrEqual(44); expect(r.top, 'linkki ohjeen alla').toBeGreaterThanOrEqual(r.ohjeAla - 1);
      expect((await SIJ2('[data-tr-tein-sen]')).bottom, kieli).toBeLessThanOrEqual((await SIJ2('[data-tr-tein-sen]')).tabTop); if (kieli === 'fi') await kuva('393-leikkija-nayta-ohje');
    }
    await aseta({ tila: 'vk3', ika: LEIKKIJA }); await a.p.click('[data-tr-nayta-ohje]'); await a.p.waitForSelector('[data-tr-ohje]'); expect(await a.p.evaluate(() => document.querySelector('[data-tr-ohje]').textContent)).toMatch(/Syötä seinään/); expect(await a.p.evaluate(() => window.__kirj.length), 'ei kirjausta').toBe(0); await a.p.evaluate(() => _p7TrSulje(true));
    await asetaKoko(360, 740);
    try { for (const kieli of ['fi', 'sv']) for (const tila of ['uusi', 'vk1', 'vk3']) { await aseta({ tila, kieli, ika: LEIKKIJA }); const r = await SIJ2('[data-tr-tein-sen]'); expect(r.bottom, kieli + tila).toBeLessThanOrEqual(r.tabTop); } await aseta({ tila: 'vk3', ika: LEIKKIJA }); await kuva('360-leikkija-nayta-ohje'); } finally { await asetaKoko(393, 852); }
  }, 120000);
  it('E0: ohje- ja Tehty-sivun yläosa = Tänään-sivun yläosa (päivä, nimi, nimikirjaimet); ei "Tervetuloa takaisin"; kaikki ikäryhmät fi/sv', async () => {
    for (const kieli of ['fi', 'sv']) for (const ika of [LEIKKIJA, 13, SHOW]) {
      await aseta({ tila: 'vk3', kieli, ika, db: true }); const tanaan = await a.p.evaluate(() => document.querySelector('[data-c3-yla]').innerText);
      const lukuyla = () => a.p.evaluate(() => { const y = document.querySelector('[data-c3-yla]'); return { t: y ? y.innerText : null, vanha: /Tervetuloa takaisin|Välkommen tillbaka|Welcome back/.test(document.querySelector('#phBody').textContent), ey: !!document.querySelector('#phBody .ey') }; });
      await a.p.evaluate(() => _p7TrAvaa()); await a.p.waitForSelector('[data-tr-ohje]'); let y = await lukuyla(); expect(y.t, 'ohje ' + ika + kieli).toBe(tanaan); expect(y.vanha).toBe(false); expect(tanaan).toMatch(/Alex/); expect(tanaan).toMatch(/AB/);
      await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]'); y = await lukuyla(); expect(y.t, 'tehty ' + ika + kieli).toBe(tanaan); expect(y.vanha).toBe(false); expect(y.ey, 'vanha .ey-otsikko pois').toBe(false); if (kieli === 'fi' && ika === 13) await kuva('393-tehty-yläosa'.replace('ä', 'a'));
      await a.p.evaluate(() => _p7TrSulje(true));
    }
    expect(virheet()).toEqual([]);
  }, 120000);
  it('KEHON TREENIT PR 1 · viikon osa = pelaajan valinta → yksi rivi "Tällä viikolla · sinun valintasi" (13–15 v ja Showcase, fi/sv); eri osa → kaksi riviä kuten ennen; Leikkijällä ei valintariviä', async () => {
    const valinta = (teksti) => a.p.evaluate((t) => { const J = window.TM_JAKSON_VALINTA; window._p7Sitoumus = J.tmJvKirjoitaValinta(null, J.tmJvAvain(_pelaaja.jaksofokus), { valinta: { koodi: null, oma: t, teksti: t }, viikkoteko: '' }, { nyt: _pelaaja.jaksofokus.alkoi }); draw(); }, teksti).then(() => a.p.waitForTimeout(250));
    const lkm = (h, t) => h.split(t).length - 1, rivit = () => a.p.evaluate(() => ({ viikolla: document.querySelectorAll('[data-c3-viikolla]').length, jv: document.querySelectorAll('[data-jv-viikolla]').length, sama: document.querySelectorAll('[data-jv-sama]').length, nyt: (document.querySelector('[data-c4-tila="nyt"]') || { textContent: '' }).textContent, keha: document.querySelector('#phBody').textContent }));
    for (const [ika, kieli, yhdistetty] of [[13, 'fi', 'Tällä viikolla · sinun valintasi'], [13, 'sv', 'Den här veckan · ditt val'], [17, 'fi', 'tällä viikolla · sinun valintasi'], [17, 'sv', 'den här veckan · ditt val']]) {
      const sc = ika >= 16; await aseta({ tila: 'vk3', ika, kieli });
      const osa = await a.p.evaluate((sc) => sc ? (document.querySelector('[data-c4-tila="nyt"] span') || {}).textContent : (document.querySelector('[data-c3-viikolla] div:nth-child(2)') || {}).textContent, sc);
      expect(osa, ika + ' ' + kieli).toBeTruthy();
      await valinta(osa); let r = await rivit();
      expect(r.sama, 'sama ' + ika + kieli).toBe(sc ? 0 : 1); expect(r.viikolla, 'viikolla-lohko pois ' + ika + kieli).toBe(0);
      expect(lkm(r.keha, yhdistetty), 'yksi rivi ' + ika + kieli).toBe(1); expect(r.jv).toBe(sc ? 0 : 1); if (sc) expect(r.nyt).toContain(yhdistetty); expect(lkm(r.keha, osa), 'osan lause kerran ' + ika + kieli).toBe(1);
      if (kieli === 'fi') expect(r.keha).not.toContain('Sinun valintasi tässä jaksossa');
      await valinta('Pidän pallon lähellä'); r = await rivit();
      expect(r.sama).toBe(0); expect(lkm(r.keha, yhdistetty)).toBe(0); expect(r.jv, 'valintarivi säilyy ' + ika + kieli).toBe(1); expect(r.viikolla).toBe(sc ? 0 : 1); expect(lkm(r.keha, osa)).toBeGreaterThanOrEqual(1);
    }
    await aseta({ tila: 'vk3', ika: 10, kieli: 'fi' }); await valinta('Pidän pallon lähellä'); const l = await rivit(); expect(l.jv).toBe(0); expect(l.sama).toBe(0);
    expect(virheet()).toEqual([]);
  }, 120000);
});
