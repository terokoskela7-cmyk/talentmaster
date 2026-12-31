/* OSA E2 — muu liikunta + Minun viikkoni selaimessa (Pelaaja_v7 + Kenttä-lippu): Tänään-rivi kolmelle ikäryhmälle (ei työnnä treeninappia), lomake, viikko, poisto, kaikki tallennus fake-Firestorea vasten (transaktio). 393 × 852 ja 360 × 740; fi/sv. Kuvat: docs/ui-kuvat/e2-muu-liikunta/ (TM_KUVAT=1). Testitilanteet 3, 4, 5, 6, 8, 10. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync, readFileSync } from 'fs';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
import { createRequire } from 'module';
import { ALEX } from '../tools/i18n/sv_fixtuuri.mjs';
const FAKE = createRequire(import.meta.url)('./helpers/e2_fake_db.cjs');
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..'), SIVU = join(JUURI, 'TalentMaster_Pelaaja_v7.html'), KUVAT = process.env.TM_KUVAT_HAKEMISTO || join(JUURI, 'docs', 'ui-kuvat', 'e2-muu-liikunta');
const KUVIA = process.env.TM_KUVAT === '1';
const HARJ = { nimi: 'Vastaanota ja käännä', ohje: 'Syötä seinään ja avaa lantio. Käännä pallo uuteen suuntaan yhdellä kosketuksella.', kesto: '15 min', jaksosta: true };

describe.skipIf(!CHROME_KAYTOSSA)('Pelaaja · E2 muu liikunta (selain)', () => {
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
  /* ── E2-apurit ── */
  const asetaE = async (o) => { await a.p.evaluate(() => { window._p7Ml = null; }); return aseta(o); };   // edellisen testin sivutila ei periydy
  const FAKE_SRC = readFileSync(join(JUURI, 'tests', 'helpers', 'e2_fake_db.cjs'), 'utf8');
  const SV117 = JSON.parse(readFileSync(join(JUURI, 'docs', 'i18n', 'sv_kaannoserae_117_palautus.json'), 'utf8')).osiot.tekstit.rivit;
  const SV121 = JSON.parse(readFileSync(join(JUURI, 'docs', 'i18n', 'sv_kaannoserae_121_palautus.json'), 'utf8')).osiot.tekstit.rivit;
  const fake = (alku) => a.p.evaluate(([src, alku]) => {   // oma Firestore-tynkä (transaktio, kokoelmahaku) + firebase.firestore-apuoliot; E2-tila nollataan
    const m = { exports: {} }; new Function('module', src)(m); window.__F = m.exports; window._db = m.exports.luoFakeDb(alku || {}); window._p7Ml = null; if (!window.__ennakkoAlku) { window.__ennakkoAlku = _ennakkoOta; _ennakkoOta = (k, f) => (k === 'kertyma' ? Promise.resolve(null) : window.__ennakkoAlku(k, f)); }
    const fs = { FieldValue: m.exports.FV, Timestamp: m.exports.TS, FieldPath: m.exports.FP }; if (!window.__fbAlku) window.__fbAlku = window.firebase; window.firebase = new Proxy(window.__fbAlku, { get: (t, p) => (p === 'firestore' ? fs : t[p]) });
  }, [FAKE_SRC, alku]);
  const dokit = () => a.p.evaluate(() => { const o = {}; Object.keys(window._db._docs).forEach((k) => { o[k.split('/').pop()] = window._db._docs[k]; }); return o; });
  const tanaanIso = () => a.p.evaluate(() => _paivaIso());
  const treeninNappi = () => a.p.evaluate(() => { const b = document.querySelector('[data-tr-tein-sen], [data-tr-aloita]'), tab = document.querySelector('.tabs'), r = b && b.getBoundingClientRect(), tr = tab && tab.getBoundingClientRect(); return { on: !!b, top: r && Math.round(r.top), bottom: r && Math.round(r.bottom), tabTop: tr && Math.round(tr.top), vieritetty: Array.from(document.querySelectorAll('.scroll')).some((e) => e.scrollTop !== 0) }; });
  const odota = (ms) => a.p.waitForTimeout(ms || 250);
  const avaaLomake = async () => { await a.p.evaluate(() => document.querySelector('[data-ml-rivi]').click()); await a.p.waitForSelector('[data-ml="lomake"]'); await odota(150); };
  const valitse = async (o) => { await a.p.evaluate((o) => { const k = (s) => document.querySelector(s).click(); if (o.milloin) { Array.from(document.querySelectorAll('[onclick^="_p7MlA.milloin"]')).find((b) => b.getAttribute('onclick').includes("'" + o.milloin + "'")).click(); } k('[data-ml-laji="' + o.laji + '"]'); }, o);
    if (o.teksti) await a.p.fill('[data-ml-teksti]', o.teksti);
    if (o.kesto) await a.p.evaluate((n) => document.querySelector('[onclick="_p7MlA.kesto(' + n + ')"]').click(), o.kesto);
    if (o.raskaus) await a.p.evaluate((r) => document.querySelector('[onclick="_p7MlA.raskaus(\'' + r + '\')"]').click(), o.raskaus); await odota(120); };
  const tallennaPainettu = () => a.p.evaluate(() => { const b = document.querySelector('[data-ml-tallenna]'); return b ? !b.disabled : null; });
  const KIELI = async (k) => a.p.evaluate((k) => { tmAsetaKieli(k, false); }, k);
  const VK_ALKU = () => a.p.evaluate(() => {   // viikon data: edelliset päivät tällä viikolla (oma treeni, muu liikunta, lepo) + tänään
    const d = new Date(), ero = (d.getDay() + 6) % 7, iso = (n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }, o = {}, ts = new Date().toISOString();
    const dok = (pvm, ss) => { o['seurat/qg/pelaajat/x1/kirjaukset/' + pvm] = { pvm, sessiot: ss, paivitetty: { __ts: 1 }, luotu: { __fromDate: pvm } }; };
    const oma = (n) => ({ sk: 'pelaaja:' + n, lahde: 'pelaaja', tyyppi: 'D', kesto_min: 20, harjoite_nimi: 'Vastaanota ja käännä' }), muu = (id, laji, min, teksti) => Object.assign({ sk: 'muu:' + id, id, lahde: 'muu_liikunta', laji, kesto_min: min, raskaus: 'sopiva', lisatty: ts }, teksti ? { laji_teksti: teksti } : {});
    if (ero >= 1) dok(iso(ero), [oma('a')]); if (ero >= 2) dok(iso(ero - 1), [muu('m1', 'toinen_laji', 45, 'Uinti')]); if (ero >= 3) dok(iso(ero - 2), [muu('m2', 'lepo')]);
    dok(iso(0), [oma('b'), muu('m3', 'pihapelit', 30)]); return o; });

  it('tilanne 10 + Tänään-rivi: kaikille kolmelle ikäryhmälle (fi, sv) rivi "Liikuitko muuten? + Merkitse"; päivän treenin nappi ei siirry eikä piiloudu 393 × 852 ja 360 × 740; vanhat Pallo joka päivä / Lisää mennyt päivä -linkit korvattu; yksi täytetty nappi', async () => {
    for (const [w, h] of [[393, 852], [360, 740]]) {
      await asetaKoko(w, h);
      try {
        for (const [ika, nimi] of [[10, 'leikkija'], [14, 'rakentaja'], [17, 'showcase']]) for (const kieli of ['fi', 'sv']) {
          await asetaE({ tila: 'vk3', ika, kieli }); const sel = w + ' ' + nimi + ' ' + kieli;
          await a.p.evaluate(() => { document.querySelectorAll('.scroll').forEach((e) => { e.scrollTop = 0; }); window.__L = window.TM_MUU_LIIKUNTA; window.TM_MUU_LIIKUNTA = undefined; draw(); }); await odota(350); const ilman = await treeninNappi(), rivi0 = await a.p.evaluate(() => !!document.querySelector('[data-ml-rivi]')), vanha0 = await a.p.evaluate(() => !!document.querySelector('#tKirjausBtn')); await a.p.evaluate(() => { window.TM_MUU_LIIKUNTA = window.__L; });
          expect(rivi0, sel + ' lib pois: ei riviä').toBe(false); expect(vanha0, sel + ' vanha linkkirivi tallella ilman E2:ta').toBe(true);
          await a.p.evaluate(() => { document.querySelectorAll('.scroll').forEach((e) => { e.scrollTop = 0; }); draw(); }); await odota(350); const nyt = await treeninNappi();
          expect(nyt.on, sel).toBe(true); expect({ top: nyt.top, bottom: nyt.bottom }, sel + ' treeninappi ei siirry').toEqual({ top: ilman.top, bottom: ilman.bottom }); if (w === 393) expect(nyt.bottom, sel + ' nappi tabien yläpuolella').toBeLessThanOrEqual(nyt.tabTop); else expect(nyt.top, sel + ' 360 × 740: napin yläosa näkyy (kuten C4; rivi ei muuta paikkaa)').toBeLessThan(nyt.tabTop); expect(nyt.vieritetty, sel).toBe(false);
          const r = await a.p.evaluate(() => { const e = document.querySelector('[data-ml-rivi]'); e.scrollIntoView({ block: 'end' }); const b = e.getBoundingClientRect(), tr = document.querySelector('.tabs').getBoundingClientRect(); return { teksti: e.innerText.replace(/\s+/g, ' ').trim(), korkeus: Math.round(b.height), bottom: Math.round(b.bottom), tabTop: Math.round(tr.top), vanhat: !!document.querySelector('#tKirjausBtn, [data-c3-takautuva]'), kehitys: !!document.querySelector('[data-c3-kortti]'), fs: parseFloat(getComputedStyle(e.firstElementChild).fontSize) }; });
          const odotettu = kieli === 'fi' ? 'Liikuitko muuten? + Merkitse' : SV117['liik.rivi'].sv + ' + ' + SV117['liik.merkitse'].sv; expect(r.teksti, sel).toBe(odotettu); expect(r.korkeus, sel + ' kosketuskohde').toBeGreaterThanOrEqual(44); expect(r.bottom, sel + ' rivi vieritettynä tabien yläpuolella').toBeLessThanOrEqual(r.tabTop); expect(r.vanhat, sel).toBe(false); expect(r.kehitys, sel + ' Oma kehityskorttisi säilyy').toBe(true); expect(r.fs, sel + ' fontti ≥ 12,5').toBeGreaterThanOrEqual(12.5);
          expect(await taytetyt(), sel + ' yksi täytetty nappi').toBeLessThanOrEqual(1); expect(await ei_vaaka(), sel + ' vaaka').toBe(true);
          if (w === 393 || nimi === 'leikkija') await kuva('tanaan-' + w + '-' + nimi + '-' + kieli);
        }
      } finally { await asetaKoko(393, 852); }
    }
    expect(virheet()).toEqual([]);
  }, 300000);

  it('lomake → tallennus → Tänään; putki päivittyy heti (4); viikko → poisto vahvistuksella samalla sivulla → putki päivittyy heti (4); ei summia eikä tavoitteita', async () => {
    await asetaE({ tila: 'vk3', ika: 10, putki: 0 }); await fake({}); await avaaLomake();
    expect(await a.p.evaluate(() => !document.querySelector('.tabs') && !!document.querySelector('h1[data-ml-otsikko]'))).toBe(true); expect(await tallennaPainettu(), 'ei esivalintoja → Tallenna pois käytöstä').toBe(false);
    expect(await a.p.evaluate(() => document.querySelectorAll('[aria-pressed="true"],[aria-checked="true"]').length), 'ei esivalintoja').toBe(0); expect(await a.p.evaluate(() => /Kuinka raskasta/.test(document.body.innerText)), 'leikkijälle ei raskautta').toBe(false);
    await kuva('lomake-leikkija-tyhja'); await valitse({ milloin: 'tanaan', laji: 'pihapelit', kesto: 30 }); expect(await tallennaPainettu()).toBe(true); await kuva('lomake-leikkija-valmis');
    await a.p.click('[data-ml-tallenna]'); await a.p.waitForSelector('[data-c3]'); await odota(900);
    const dok = await dokit(), tanaan = await tanaanIso(); expect(Object.keys(dok)).toEqual([tanaan]); expect(dok[tanaan].sessiot).toHaveLength(1); expect(dok[tanaan].sessiot[0]).toMatchObject({ lahde: 'muu_liikunta', laji: 'pihapelit', kesto_min: 30 }); expect('rpe' in dok[tanaan].sessiot[0] || 'raskaus' in dok[tanaan].sessiot[0]).toBe(false);
    expect(await a.p.evaluate(() => _streak), 'tilanne 4: putki päivittyi heti tallennuksen jälkeen ilman uudelleenlatausta').toBeGreaterThanOrEqual(1); expect(await a.p.evaluate(() => Array.from(document.body.children).some((e) => e.style.position === 'fixed' && /Merkitty/.test(e.textContent)))).toBe(true);
    await a.p.evaluate(() => { _tab = 'mina'; draw(); }); await odota(200); await a.p.evaluate(() => { const g = document.querySelector('[onclick*="g_edist"]'); if (g && g.getAttribute('aria-expanded') !== 'true') g.click(); }); await odota(250);   // Edistyminen-ryhmä auki (kuten pelaaja avaa sen)
    const nakyy = await a.p.evaluate(() => { const b = document.querySelector('[data-ml-mina]'); if (b) b.scrollIntoView({ block: 'center' }); const r = b && b.getBoundingClientRect(); return !!b && r.width > 0 && r.height >= 44; }); expect(nakyy, 'Minä-sivulla viikkorivi näkyvissä (ei kokoontaitetussa ryhmässä), ≥ 44 px').toBe(true); if (KUVIA) await a.p.screenshot({ path: join(KUVAT, 'mina-viikkorivi.png') });
    await a.p.evaluate(() => document.querySelector('[data-ml-mina]').click()); await a.p.waitForSelector('[data-ml="viikko"]'); await odota(300);
    let t = await a.p.evaluate(() => document.querySelector('[data-ml="viikko"]').innerText); expect(t).toContain('Minun viikkoni'); expect(t).toContain('Pihapelit'); expect(t).toContain('30 min'); expect(t).not.toMatch(/yhteensä|tavoite|kuorma|vertaa|XP/i);
    expect(await a.p.evaluate(() => !!document.querySelector('[data-ml-vahvista]'))).toBe(false); const url0 = await a.p.evaluate(() => location.href + history.length);
    await a.p.evaluate(() => document.querySelector('[data-ml-poista]').click()); await odota(150); expect(await a.p.evaluate(() => !!document.querySelector('[data-ml-vahvista]') && /Poistetaanko tämä merkintä\?/.test(document.querySelector('[data-ml-vahvista]').innerText))).toBe(true);
    expect(await a.p.evaluate(() => location.href + history.length), 'vahvistus samalla sivulla').toBe(url0); await kuva('viikko-poiston-vahvistus');
    await a.p.evaluate(() => Array.from(document.querySelectorAll('[data-ml-vahvista] button')).find((b) => b.textContent.trim() === 'Peru').click()); await odota(150); expect(await a.p.evaluate(() => !!document.querySelector('[data-ml-vahvista]')), 'Peru sulkee vahvistuksen').toBe(false); expect(Object.values(await dokit())[0].sessiot).toHaveLength(1);
    await a.p.evaluate(() => document.querySelector('[data-ml-poista]').click()); await odota(120); await a.p.evaluate(() => Array.from(document.querySelectorAll('[data-ml-vahvista] button')).find((b) => b.textContent.trim() === 'Poista').click()); await odota(900);
    expect(Object.values(await dokit())[0].sessiot, 'merkintä poistettu, dokumentti ja lista säilyvät').toEqual([]); expect(await a.p.evaluate(() => !!document.querySelector('[data-ml-poista]'))).toBe(false); expect(await a.p.evaluate(() => _streak), 'tilanne 4: putki päivittyi heti poiston jälkeen').toBe(0);
    expect(await a.p.evaluate(() => !!document.querySelector('[data-ml-tyhja]')), 'tyhjä viikko → selittävä teksti').toBe(true); await kuva('viikko-tyhja');
    await a.p.evaluate(() => document.querySelector('[data-ml-takaisin]').click()); await odota(300); expect(await a.p.evaluate(() => !document.querySelector('[data-ml="viikko"]') && !!document.querySelector('.tabs'))).toBe(true); expect(virheet()).toEqual([]);
  }, 120000);

  it('tilanne 3: ei verkkoa → virheteksti näkyy, valinnat säilyvät; verkon palattua tallennus onnistuu (rakentaja: raskaus mukana)', async () => {
    await asetaE({ tila: 'vk3', ika: 14, verkko: false }); await fake({}); await avaaLomake(); await valitse({ milloin: 'eilen', laji: 'toinen_laji', teksti: 'Uinti', kesto: 60, raskaus: 'raskas' });
    await a.p.evaluate(() => document.querySelector('[data-ml-tallenna]').click()); await odota(400);
    const n = await a.p.evaluate(() => ({ virhe: (document.querySelector('[data-ml-virhe]') || {}).textContent, valittu: Array.from(document.querySelectorAll('[aria-pressed="true"],[aria-checked="true"]')).map((e) => e.textContent.trim()).sort(), teksti: (document.querySelector('[data-ml-teksti]') || {}).value, lomake: !!document.querySelector('[data-ml="lomake"]'), kirj: window._db._E.log.length }));
    expect(n.virhe).toBe('Tallennus ei onnistunut. Tarkista verkkoyhteys ja yritä uudelleen.'); expect(n.lomake).toBe(true); expect(n.teksti).toBe('Uinti'); expect(n.valittu).toEqual(['60 min', 'Eilen', 'Raskas', 'Toinen laji']); expect(n.kirj).toBe(0); await kuva('lomake-rakentaja-verkkovirhe');
    await a.p.evaluate(() => Object.defineProperty(navigator, 'onLine', { get: () => true, configurable: true })); await a.p.evaluate(() => document.querySelector('[data-ml-tallenna]').click()); await a.p.waitForSelector('[data-c3]'); await odota(300);
    const d = Object.values(await dokit()); expect(d).toHaveLength(1); expect(d[0].sessiot[0]).toMatchObject({ laji: 'toinen_laji', laji_teksti: 'Uinti', kesto_min: 60, raskaus: 'raskas' }); expect(virheet()).toEqual([]);
  }, 90000);

  it('tilanne 5: seuraava pelaaja samalla puhelimella ei näe edellisen valintoja (pelaajan vaihto + uloskirjaus)', async () => {
    await asetaE({ tila: 'vk3', ika: 14 }); await fake({}); await avaaLomake(); await valitse({ laji: 'lihaskunto', kesto: 90, raskaus: 'kevyt' });
    await a.p.evaluate(() => { _pelaaja = Object.assign({}, _pelaaja, { id: 'x2' }); draw(); }); await odota(250); expect(await a.p.evaluate(() => !document.querySelector('[data-ml="lomake"]') && !!document.querySelector('[data-c3]')), 'toinen pelaaja → Tänään, ei lomaketta').toBe(true);
    await avaaLomake(); expect(await a.p.evaluate(() => document.querySelectorAll('[aria-pressed="true"],[aria-checked="true"]').length), 'ei edellisen valintoja').toBe(0);
    await a.p.evaluate(() => { TM_P7_NAKYMA.nollaaIkkuna(window); }); expect(await a.p.evaluate(() => window._p7Ml)).toBe(null);
  }, 60000);

  it('tilanne 6: päivä vaihtuu keskiyöllä lomakkeen ollessa auki → merkintä tallentuu päivälle, jonka pelaaja valitsi; Eilen-valinta seuraa kelloa', async () => {
    await asetaE({ tila: 'vk3', ika: 14 }); await fake({}); const D = await tanaanIso(); await avaaLomake(); await valitse({ milloin: 'tanaan', laji: 'lepo' });
    await a.p.evaluate(() => { const vanha = _paivaIso(), d = new Date(vanha + 'T12:00:00'); d.setDate(d.getDate() + 1); window._paivaIso = () => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
    await a.p.evaluate(() => _p7MlA.laji('lepo')); await odota(100); await a.p.evaluate(() => _p7MlA.laji('lepo'));   // piirto uudelleen uudella "tänään"-päivällä
    const chips = await a.p.evaluate(() => Array.from(document.querySelectorAll('[aria-pressed="true"]')).map((e) => e.textContent.trim())); expect(chips).toContain('Eilen'); expect(chips).not.toContain('Tänään');
    await a.p.evaluate(() => document.querySelector('[data-ml-tallenna]').click()); await a.p.waitForSelector('[data-c3]'); await odota(300); expect(Object.keys(await dokit())).toEqual([D]);
  }, 60000);

  it('tilanne 8: näppäimistö auki (viewport 393 × 516) — oma laji -kenttä ja Tallenna näkyvät; 360 × 740 -lomake mahtuu', async () => {
    await asetaE({ tila: 'vk3', ika: 14 }); await fake({}); await avaaLomake(); await valitse({ laji: 'toinen_laji', milloin: 'tanaan' });
    await a.p.setViewportSize({ width: 393, height: 516 });
    try {
      await a.p.focus('[data-ml-teksti]'); await a.p.evaluate(() => document.querySelector('[data-ml-teksti]').scrollIntoView({ block: 'center' })); await odota(200);
      const r = await a.p.evaluate(() => { const k = document.querySelector('[data-ml-teksti]').getBoundingClientRect(), b = document.querySelector('[data-ml-tallenna]').getBoundingClientRect(), H = window.innerHeight; return { kentta: [Math.round(k.top), Math.round(k.bottom)], nappi: [Math.round(b.top), Math.round(b.bottom)], H }; });
      expect(r.kentta[0]).toBeGreaterThanOrEqual(0); expect(r.kentta[1]).toBeLessThanOrEqual(r.H); expect(r.nappi[0]).toBeGreaterThanOrEqual(0); expect(r.nappi[1], 'Tallenna (sticky) näkyy näppäimistön yllä').toBeLessThanOrEqual(r.H); await kuva('lomake-nappaimisto-393x516');
      await a.p.fill('[data-ml-teksti]', 'Uinti'); await odota(100); expect(await a.p.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-ml-teksti')), 'kirjoittaessa kenttä pitää fokuksen').toBe(true);
    } finally { await asetaKoko(393, 852); }
    await asetaKoko(360, 740); try { await a.p.evaluate(() => window.scrollTo(0, 0)); const r = await a.p.evaluate(() => { const b = document.querySelector('[data-ml-tallenna]').getBoundingClientRect(); return { bottom: b.bottom, H: window.innerHeight, vaaka: document.documentElement.scrollWidth <= window.innerWidth + 1 }; }); expect(r.bottom).toBeLessThanOrEqual(r.H); expect(r.vaaka).toBe(true); } finally { await asetaKoko(393, 852); }
  }, 60000);

  it('näkymät kuvina: kolme ikäryhmää × fi/sv × 393 × 852 ja 360 × 740 — lomake, tyhjä viikko, täysi viikko, poiston vahvistus; tekstit ≥ 12,5 px, kosketuskohteet ≥ 44 px, ei vaakavieritystä, yksi täytetty nappi', async () => {
    const ALKU = await (async () => { await asetaE({ tila: 'vk3', ika: 14 }); return VK_ALKU(); })();
    for (const [w, h] of [[393, 852], [360, 740]]) {
      await asetaKoko(w, h);
      try {
        for (const [ika, nimi] of [[10, 'leikkija'], [14, 'rakentaja'], [17, 'showcase']]) for (const kieli of ['fi', 'sv']) {
          const sel = w + ' ' + nimi + ' ' + kieli;
          await asetaE({ tila: 'vk3', ika, kieli }); await fake({}); await avaaLomake(); await valitse({ laji: 'toinen_laji', teksti: 'Uinti', milloin: 'tanaan', kesto: 60, raskaus: ika === 10 ? undefined : 'sopiva' });
          const l = await a.p.evaluate(() => { const pienet = [], isot = []; document.querySelectorAll('[data-ml="lomake"] *').forEach((e) => { const r = e.getBoundingClientRect(); if (!r.width || !r.height) return; const t = Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim()); if (t && parseFloat(getComputedStyle(e).fontSize) < 12.5) pienet.push(e.textContent.trim().slice(0, 20)); if (e.matches('button,input')) { if (r.height < 43.5) isot.push((e.textContent || e.name || '').trim().slice(0, 20) + ':' + Math.round(r.height)); } }); return { pienet, isot, vaaka: document.documentElement.scrollWidth <= window.innerWidth + 1, teksti: document.body.innerText }; });
          expect(l.pienet, sel + ' fontit').toEqual([]); expect(l.isot, sel + ' kosketuskohteet').toEqual([]); expect(l.vaaka, sel + ' vaaka').toBe(true); expect(await taytetyt(), sel + ' yksi täytetty nappi lomakkeella').toBeLessThanOrEqual(1);
          if (kieli === 'sv') { expect(l.teksti, sel).toContain(SV117['liik.otsikko'].sv); expect(l.teksti).toContain(SV117['liik.tallenna'].sv); }
          await kuva('lomake-' + w + '-' + nimi + '-' + kieli);
          await fake({}); await a.p.evaluate(() => { _p7MlA.avaa('viikko', 'tanaan'); }); await a.p.waitForSelector('[data-ml="viikko"]'); await odota(250); await kuva('viikko-tyhja-' + w + '-' + nimi + '-' + kieli);
          await fake(ALKU); await a.p.evaluate(() => { _p7MlA.takaisin(); }); await odota(200); await a.p.evaluate(() => { _p7MlA.avaa('viikko', 'tanaan'); }); await a.p.waitForSelector('[data-ml="viikko"]'); await odota(350);
          const v = await a.p.evaluate(() => { const bad = []; document.querySelectorAll('[data-ml="viikko"] *').forEach((e) => { const r = e.getBoundingClientRect(); if (!r.width || !r.height) return; const t = Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim()); if (t && parseFloat(getComputedStyle(e).fontSize) < 12.5) bad.push(e.textContent.trim().slice(0, 20)); }); const poista = document.querySelector('[data-ml-poista]'), r = poista && poista.getBoundingClientRect(); return { bad, rivit: document.querySelectorAll('[data-ml-rivi-tyyppi]').length, poistaKorkeus: r && Math.round(r.height), vaaka: document.documentElement.scrollWidth <= window.innerWidth + 1, teksti: document.querySelector('[data-ml="viikko"]').innerText }; });
          expect(v.bad, sel + ' viikko fontit').toEqual([]); expect(v.rivit, sel).toBeGreaterThanOrEqual(3); expect(v.poistaKorkeus, sel + ' poista-kohde').toBeGreaterThanOrEqual(44); expect(v.vaaka, sel).toBe(true); expect(v.teksti, sel).not.toMatch(/yhteensä|totalt|total|tavoite|kuorma/i);
          if (kieli === 'sv') { expect(v.teksti).toContain(SV117['viikko.otsikko'].sv); expect(v.teksti).toContain(SV117['viikko.lisaa'].sv); expect(v.teksti).toContain(SV117['viikko.tulossa'].sv); }
          await kuva('viikko-taysi-' + w + '-' + nimi + '-' + kieli);
          await a.p.evaluate(() => document.querySelector('[data-ml-poista]').click()); await odota(150); await kuva('viikko-poisto-' + w + '-' + nimi + '-' + kieli);
          if (kieli === 'sv') expect(await a.p.evaluate(() => document.querySelector('[data-ml-vahvista]').innerText)).toContain(SV121['liik.poista_varma'].sv);
          await a.p.evaluate(() => { window._p7Ml = null; });
        }
      } finally { await asetaKoko(393, 852); }
    }
    expect(virheet()).toEqual([]);
  }, 600000);

  it('korjauskierros: maanantai + eilinen (sunnuntain) merkintä — kuluvalla viikolla ei näy, nuoli "Edellinen viikko" (≥ 44 px, aria-label) näyttää sen ja sen voi poistaa; ei tulevia viikkoja; vuodenvaihde 53 → 1; "Tänään" vain kuluvalla viikolla; kuvat viime viikosta 393/360 × fi/sv', async () => {
    const ALKU = { ['seurat/qg/pelaajat/x1/kirjaukset/2027-01-03']: { pvm: '2027-01-03', sessiot: [{ sk: 'muu:y', id: 'y', lahde: 'muu_liikunta', laji: 'pihapelit', kesto_min: 90, lisatty: '2027-01-03T10:00:00.000Z' }] } };
    for (const [w, h] of [[393, 852], [360, 740]]) {
      await asetaKoko(w, h);
      try {
        for (const kieli of ['fi', 'sv']) {
          const sel = w + ' ' + kieli;
          await asetaE({ tila: 'vk3', ika: 14, kieli }); await a.p.evaluate(() => { window._paivaIso = () => '2027-01-04'; }); await fake(ALKU); await a.p.evaluate(() => { _p7MlA.avaa('viikko', 'tanaan'); }); await a.p.waitForSelector('[data-ml="viikko"]'); await odota(400);
          const nyt = await a.p.evaluate(() => { const t = document.querySelector('[data-ml="viikko"]').innerText; const n = (k) => document.querySelector('[data-ml-vk="' + k + '"]'); const r = (e) => { const b = e.getBoundingClientRect(); return [b.width, b.height]; }; return { t, vk: /(\d+)/.exec(document.querySelector('[data-ml-otsikko]').parentElement.innerText)[1], ed: r(n(-1)), seur: r(n(1)), edL: n(-1).getAttribute('aria-label'), seurL: n(1).getAttribute('aria-label'), seurPois: n(1).disabled, edPois: n(-1).disabled, vaaka: document.documentElement.scrollWidth <= innerWidth + 1 }; });
          expect(nyt.t, sel + ' kuluva viikko: sunnuntain merkintä ei näy').not.toContain('Pihapelit'); expect(nyt.ed[0]).toBeGreaterThanOrEqual(44); expect(nyt.ed[1]).toBeGreaterThanOrEqual(44); expect(nyt.seur[1]).toBeGreaterThanOrEqual(44);
          expect(nyt.edL).toBe(kieli === 'sv' ? SV121['viikko.edellinen'].sv : 'Edellinen viikko'); expect(nyt.seurL).toBe(kieli === 'sv' ? SV121['viikko.seuraava'].sv : 'Seuraava viikko'); expect(nyt.seurPois, 'ei tulevia viikkoja').toBe(true); expect(nyt.edPois).toBe(false); expect(nyt.vaaka).toBe(true);
          const teal = (k) => a.p.evaluate(() => Array.from(document.querySelectorAll('[data-ml="viikko"] *')).filter((e) => e.children.length === 0 && getComputedStyle(e).color === getComputedStyle(document.documentElement).getPropertyValue('--teal-d').trim()).length);
          await a.p.evaluate(() => document.querySelector('[data-ml-vk="-1"]').click()); await odota(500);
          const ed = await a.p.evaluate(() => ({ t: document.querySelector('[data-ml="viikko"]').innerText, poista: !!document.querySelector('[data-ml-poista]'), seurPois: document.querySelector('[data-ml-vk="1"]').disabled, otsikko: document.querySelector('[data-ml-otsikko]').parentElement.innerText }));
          expect(ed.t, sel + ' viime viikko: eilinen merkintä näkyy').toContain(kieli === 'sv' ? 'Lekar ute' : 'Pihapelit'); expect(ed.t).toContain('90+ min'); expect(ed.poista).toBe(true); expect(ed.seurPois).toBe(false); expect(ed.otsikko).toContain('53'); expect(nyt.vk).toBe('1');
          await kuva('viikko-viime-' + w + '-' + kieli);
          await a.p.evaluate(() => document.querySelector('[data-ml-poista]').click()); await odota(200); await a.p.evaluate(() => Array.from(document.querySelectorAll('[data-ml-vahvista] button')).find((b) => /^(Poista|Ta bort)$/.test(b.textContent.trim())).click()); await odota(700);
          expect(await a.p.evaluate(() => document.querySelector('[data-ml="viikko"]').innerText), sel + ' poisto viime viikolta').not.toMatch(/Pihapelit|Lekar ute/);
          await a.p.evaluate(() => document.querySelector('[data-ml-vk="1"]').click()); await odota(300); expect(await a.p.evaluate(() => /\b1\b/.test(document.querySelector('[data-ml-otsikko]').parentElement.innerText))).toBe(true);
          await a.p.evaluate(() => { window._p7Ml = null; });
        }
      } finally { await asetaKoko(393, 852); }
    }
  }, 300000);
});
