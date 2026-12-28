/* TÄNÄÄN C2 — treenin ohjesivu + Tehty, pelaajan näkymä selaimessa (393 × 852 ja 360 × 740). Muistivarainen db: tallennukset (batch/set merge/update) ajetaan oikeasti.
   Kattaa: kolme ikäryhmää × fi/sv, kaksoisnapautus, verkkovirhe tallennuksessa, sivun sulkeminen ennen fiilistä, paluu ohjeesta ilman kirjausta, puhelimen takaisin-painike,
   päivä vaihtuu sivun ollessa auki, treeni jo tehty tänään, kielenvaihto sivun ollessa auki, lippu pois = vanha sivu. Kuvat: docs/ui-kuvat/tanaan-c2/ (TM_KUVAT=1). */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync } from 'fs';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
import { ALEX } from '../tools/i18n/sv_fixtuuri.mjs';
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..'), SIVU = join(JUURI, 'TalentMaster_Pelaaja_v7.html'), KUVAT = process.env.TM_KUVAT_HAKEMISTO || join(JUURI, 'docs', 'ui-kuvat', 'tanaan-c2');
const KUVIA = process.env.TM_KUVAT === '1';
const PITKA = 'Pelaa pallo seinään ja vastaanota se sisäterällä niin, että ensimmäinen kosketus vie pallon jo seuraavaan suuntaan. Avaa lantio ennen kosketusta ja katso olkapään yli ennen kuin pallo tulee. Vaihda jalkaa jokaisen sarjan jälkeen ja pidä pieni tauko välissä, jotta tekniikka pysyy puhtaana koko ajan.';

describe.skipIf(!CHROME_KAYTOSSA)('Pelaaja · treenin ohjesivu + Tehty (selain)', () => {
  let selain, a;
  beforeAll(async () => {
    selain = await kaynnistaSelain(); if (KUVIA) mkdirSync(KUVAT, { recursive: true });
    a = await avaaSivu(selain, { tiedosto: SIVU }, { viewport: { width: 393, height: 852 }, odota: () => typeof draw === 'function' && window.TM_TREENI_SIVU !== undefined });
    await a.p.evaluate((pel) => { window.__pel = pel; localStorage.setItem('tm_pelaaja_tervetullut_' + pel.id, '1'); localStorage.setItem('tm_pwa_kehote_ohitettu', String(Date.now())); }, Object.assign({ id: 'x1' }, ALEX));
  }, 60000);
  afterAll(async () => { if (a) await a.sulje(); if (selain) await selain.close(); }, 30000);
  const virheet = () => a.virheet.filter((e) => !/tmKertymaLueCallable|fn\(\.\.\.\)\.then/.test(e));
  /* o: { ika, kieli, lippu (oletus true), db (true = muistivarainen db), valmiiksi (päivän kirjaus), verkko (false = offline), harj ({nimi, ohje, kesto, cue}) } */
  const aseta = (o) => a.p.evaluate((o) => {
    const pel = JSON.parse(JSON.stringify(window.__pel)); delete pel.luotu; const y = new Date().getFullYear();
    if (typeof tmAsetaKieli === 'function') tmAsetaKieli(o.kieli || 'fi', false);
    pel.syntymaVuosi = y - (o.ika || 13);
    _isDemoUser = false; _uloskirjautunut = false; _pelaaja = pel; _stage = _laskeStage(pel.syntymaVuosi, pel); window._seuraId = pel.seuraId; _ladattu.k1liput = true; window._p7Liput = o.lippu !== false; _ladattu.idp = true; window._p7IdpLuettu = true;
    Object.defineProperty(navigator, 'onLine', { get: () => o.verkko !== false, configurable: true });
    window.__kirj = []; window.__store = {}; _ladattu.kertyma = true; window._p7Kertyma = null;
    if (o.db) {
      const st = window.__store, pol = (p) => p;
      const ref = (p) => ({ path: p, id: p.split('/').pop(), collection: (c) => ({ doc: (d) => ref(p + '/' + c + '/' + d) }), async get() { const d = st[p]; return { exists: !!d, data: () => (d ? JSON.parse(JSON.stringify(d)) : undefined) }; }, async set(v, op) { window.__kirj.push([p, Object.keys(v)]); st[p] = op && op.merge ? Object.assign({}, st[p] || {}, v) : v; } });
      window._db = { collection: (c) => ({ doc: (d) => ref(c + '/' + d) }), batch: () => { const ops = []; return { set: (r, v, op) => ops.push(() => r.set(v, op)), update: (r, v) => ops.push(() => r.set(v, { merge: true })), commit: async () => { for (const f of ops) await f(); } }; } };
      pel.id = 'x1'; _pelaaja.seuraId = 'qg'; window._seuraId = 'qg';
      if (o.valmiiksi) st['seurat/qg/pelaajat/x1/kirjaukset/' + _paivaIso()] = o.valmiiksi;
    } else { delete window._db; }
    window._p7Kp = { ladattu: Date.now(), ketjut: [], valittu: null }; window._p7Vk = { pvm: null, tila: null, valinnat: {}, lause: '', tallentaa: false, kysymykset: [] };
    window._p7Tr = undefined; window._p7SeuraPankki = o.harj ? { seuraId: 'qg', harjoitteet: [Object.assign({ id: 'h1', tila: 'hyvaksytty', konsepti: pel.jaksofokus && pel.jaksofokus.konsepti_avain, kaytto: 'kotiin' }, o.harj)] } : null;
    window.__harj = o.harj || null;
    _sc = 'main'; _tab = 'tanaan'; draw(); document.querySelectorAll('.fc-ov,#thOv,[id*=Tervetul]').forEach((e) => e.remove());
  }, o).then(() => a.p.waitForTimeout(250));
  /* Pakotetaan päivän treeni (valintalogiikka ei ole testin kohde): rA1Kentta lukee valitsePaivanHarjoite-funktiota */
  const pakotaTreeni = (h) => a.p.evaluate((h) => { window.valitsePaivanHarjoite = () => h; draw(); }, h).then(() => a.p.waitForTimeout(150));
  const HARJ = { nimi: 'Vastaanota ja käännä', ohje: 'Syötä seinään ja avaa lantio. Käännä pallo uuteen suuntaan yhdellä kosketuksella. Vaihda jalkaa.', kesto: '15 min', cue: 'Kun ensimmäinen kosketus menee oikeaan suuntaan, olet askeleen edellä puolustajaa.' };
  const ei_vaaka = () => a.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.querySelector('#phBody').scrollWidth <= window.innerWidth + 1);
  const kuva = async (nimi) => { if (KUVIA) await a.p.waitForTimeout(400), await a.p.screenshot({ path: join(KUVAT, nimi + '.png') }); };
  const nakyy = (sel) => a.p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= -1 && r.bottom <= window.innerHeight + 1; }, sel);
  const tila = () => a.p.evaluate(() => ({ sivu: window._p7Tr && window._p7Tr.sivu, tehty: window._p7Tr && window._p7Tr.tehty, kirj: window.__kirj.filter((k) => /\/kirjaukset\//.test(k[0]) && k[1].includes('tehty_D')).length, doc: JSON.stringify(window.__store) }));
  const avaa = async () => { await a.p.click('[data-tr-aloita]'); await a.p.waitForSelector('[data-tr-ohje]'); };

  it('kortti Tänään: "Päivän treeni · 15 min" + nimi + Aloita (kolme ikäryhmää × fi/sv); ei vanhaa kirjaa tehdyksi -nappia; ei vaakavieritystä', async () => {
    for (const [ika, kieli] of [[10, 'fi'], [13, 'fi'], [17, 'fi'], [10, 'sv'], [13, 'sv'], [17, 'sv']]) {
      await aseta({ ika, kieli }); await pakotaTreeni(HARJ);
      const k = await a.p.evaluate(() => { const e = document.querySelector('[data-tr-kortti]'); return e ? { t: e.innerText, vanha: !!document.getElementById('dKirjausBtn'), kuittaus: !!document.getElementById('k1Kuittaus') } : null; });
      expect(k, ika + kieli).not.toBeNull(); expect(k.vanha).toBe(false); expect(k.kuittaus).toBe(false); expect(k.t).toContain('15 min'); expect(k.t).toContain('Vastaanota ja käännä'); expect(k.t).toContain(kieli === 'sv' ? 'Börja' : 'Aloita'); expect(await ei_vaaka()).toBe(true);
      if (ika === 13) await kuva('393-kortti-' + kieli);
    }
    expect(virheet()).toEqual([]);
  }, 90000);

  it('ohjesivu: vaiheet (enintään 3) kaikille ikäryhmille, Miksi? vain cue:n kanssa, nappi näkyvissä, ei alatabeja; ← Tänään palaa ilman kirjausta', async () => {
    for (const ika of [10, 13, 17]) {
      await aseta({ ika, db: true }); await pakotaTreeni(HARJ); await avaa();
      const o = await a.p.evaluate(() => ({ vaiheita: document.querySelectorAll('[data-tr-vaihe]').length, miksi: !!document.querySelector('[data-tr-miksi]'), tabit: !!document.querySelector('.tabs'), min: document.querySelector('[data-tr-ohje]').innerText.includes('15 min') }));
      expect(o.vaiheita).toBe(3); expect(o.miksi).toBe(true); expect(o.tabit).toBe(false); expect(o.min).toBe(true); expect(await nakyy('[data-tr-tein]')).toBe(true); expect(await ei_vaaka()).toBe(true);
      if (ika === 13) await kuva('393-ohje-fi');
      await a.p.click('[data-tr-takaisin]'); await a.p.waitForSelector('[data-tr-kortti]'); await a.p.waitForTimeout(100);
      const t = await tila(); expect(t.kirj).toBe(0); expect(t.tehty).toBe(false); expect(t.sivu).toBeNull();   // paluu ohjeesta ilman kirjausta
    }
    await pakotaTreeni(Object.assign({}, HARJ, { cue: null })); await avaa(); expect(await a.p.evaluate(() => !!document.querySelector('[data-tr-miksi]'))).toBe(false);
    expect(virheet()).toEqual([]);
  }, 90000);

  it('"Tein treenin" tallentaa heti (tehty_D) → Tehty-sivu; fiilis ja raskaus täydentävät samaa kirjausta (arvot 4 ja 5); Valmis → kortti "Treeni tehty"', async () => {
    await aseta({ ika: 13, db: true }); await pakotaTreeni(HARJ); await avaa(); await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]');
    let s = JSON.parse((await tila()).doc), d = s['seurat/qg/pelaajat/x1/kirjaukset/' + new Date().toLocaleDateString('sv-SE')]; expect(d.tehty_D).toBe(true); expect(d.harjoite_nimi).toBe('Vastaanota ja käännä'); await kuva('393-tehty-fi');
    expect(await a.p.evaluate(() => document.querySelectorAll('[data-tr-ryhma="fiilis"] [data-tr-arvo]').length)).toBe(4);
    await a.p.click('[data-tr-ryhma="fiilis"] [data-tr-arvo="4"]'); await a.p.waitForTimeout(100); await a.p.click('[data-tr-ryhma="raskaus"] [data-tr-arvo="5"]'); await a.p.waitForTimeout(100);
    s = JSON.parse((await tila()).doc); d = s['seurat/qg/pelaajat/x1/kirjaukset/' + new Date().toLocaleDateString('sv-SE')]; expect(d.fiilinki).toBe(4); expect(d.rpe).toBe(5); expect(d.tehty_D).toBe(true);
    expect(await a.p.evaluate(() => document.querySelectorAll('[data-tr-arvo][aria-pressed="true"]').length)).toBe(2);
    await a.p.click('[data-tr-valmis]'); await a.p.waitForSelector('[data-tr-kortti="tehty"]'); expect(await a.p.evaluate(() => !!document.querySelector('[data-tr-aloita]'))).toBe(false); await kuva('393-kortti-tehty');
    expect(virheet()).toEqual([]);
  }, 60000);

  it('leikkijä: fiilis kolmella sanalla (1,3,5)', async () => {
    await aseta({ ika: 10, db: true }); await pakotaTreeni(HARJ); await avaa(); await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]');
    expect(await a.p.evaluate(() => Array.from(document.querySelectorAll('[data-tr-ryhma="fiilis"] [data-tr-arvo]')).map((b) => b.dataset.trArvo))).toEqual(['1', '3', '5']);
  }, 60000);

  it('kaksoisnapautus: yksi kirjaus', async () => {
    await aseta({ ika: 13, db: true }); await pakotaTreeni(HARJ); await avaa();
    await a.p.evaluate(() => { const b = document.querySelector('[data-tr-tein]'); b.click(); b.click(); }); await a.p.waitForSelector('[data-tr-tehty]'); await a.p.waitForTimeout(200);
    const t = await tila(); expect(t.kirj).toBe(1);
  }, 60000);

  it('verkkovirhe tallennuksessa: pelaaja näkee viestin, ohjesivu jää auki, treeniä ei väitetä tehdyksi, ei kirjausta; verkon palattua uusi yritys onnistuu', async () => {
    await aseta({ ika: 13, db: true, verkko: false }); await pakotaTreeni(HARJ); await avaa(); await a.p.click('[data-tr-tein]'); await a.p.waitForTimeout(400);
    const r = await a.p.evaluate(() => ({ ohje: !!document.querySelector('[data-tr-ohje]'), tehtySivu: !!document.querySelector('[data-tr-tehty]'), nappiPaalla: !document.querySelector('[data-tr-tein]').disabled, toast: Array.from(document.body.children).some((e) => /ei yhteytt|nätverk|anslutning|verkko|Ei yhteyttä/i.test(e.textContent || '') && e.style.position === 'fixed') }));
    expect(r.ohje).toBe(true); expect(r.tehtySivu).toBe(false); expect(r.nappiPaalla).toBe(true); expect(r.toast).toBe(true); const t = await tila(); expect(t.kirj).toBe(0); expect(t.tehty).toBe(false); await kuva('393-verkkovirhe');
    await a.p.evaluate(() => Object.defineProperty(navigator, 'onLine', { get: () => true, configurable: true })); await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]'); expect((await tila()).kirj).toBe(1);
  }, 60000);

  it('sivun sulkeminen ennen fiilistä: treeni säilyy (kirjaus tallessa; uudelleenlataus näyttää "Treeni tehty")', async () => {
    await aseta({ ika: 13, db: true }); await pakotaTreeni(HARJ); await avaa(); await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]');
    const doc = await a.p.evaluate(() => JSON.stringify(window.__store));
    await aseta({ ika: 13, db: true, valmiiksi: JSON.parse(doc)['seurat/qg/pelaajat/x1/kirjaukset/' + new Date().toLocaleDateString('sv-SE')] }); await pakotaTreeni(HARJ); await a.p.waitForSelector('[data-tr-kortti="tehty"]', { timeout: 5000 });
    await a.p.click('[data-tr-kortti="tehty"]'); await a.p.waitForSelector('[data-tr-tehty]'); expect(await a.p.evaluate(() => document.querySelectorAll('[data-tr-arvo][aria-pressed="true"]').length)).toBe(0);   // fiilis täydennettävissä myöhemmin
  }, 60000);

  it('puhelimen takaisin-painike sulkee ohjesivun (ei poistu sovelluksesta, ei kirjausta); Tehty-sivulla sama', async () => {
    await aseta({ ika: 13, db: true }); await pakotaTreeni(HARJ); const h0 = await a.p.evaluate(() => history.length); await avaa(); expect(await a.p.evaluate(() => history.length)).toBe(h0 + 1);
    await a.p.evaluate(() => history.back()); await a.p.waitForSelector('[data-tr-kortti="aloita"]'); expect((await tila()).kirj).toBe(0);
    await avaa(); await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]'); await a.p.evaluate(() => history.back()); await a.p.waitForSelector('[data-tr-kortti="tehty"]');
    await a.p.click('[data-tr-kortti="tehty"]'); await a.p.waitForSelector('[data-tr-tehty]'); await a.p.evaluate(() => history.back()); await a.p.waitForSelector('[data-tr-kortti="tehty"]');   // Tehty-kortti avaa Tehty-sivun; takaisin sulkee
  }, 60000);

  it('päivä vaihtuu sivun ollessa auki: kirjaus menee päivälle, jonka treeni näytettiin; uusi päivä alkaa tyhjästä', async () => {
    await aseta({ ika: 13, db: true }); await pakotaTreeni(HARJ); await avaa(); const eilen = await a.p.evaluate(() => _paivaIso());
    await a.p.evaluate(() => { const vanha = window._paivaIso; const d = new Date(); d.setDate(d.getDate() + 1); const huomenna = vanha(d); window._paivaIso = function (x) { return x ? vanha(x) : huomenna; }; });
    await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]'); const s = JSON.parse((await tila()).doc);
    expect(s['seurat/qg/pelaajat/x1/kirjaukset/' + eilen].tehty_D).toBe(true); expect(Object.keys(s).filter((k) => k.endsWith('/kirjaukset/' + eilen)).length).toBe(1); expect(Object.keys(s).filter((k) => /\/kirjaukset\//.test(k)).length).toBe(1);
    await a.p.click('[data-tr-valmis]'); await a.p.waitForSelector('[data-tr-kortti]'); expect(await a.p.evaluate(() => ({ tehty: window._p7Tr.tehty, paiva: window._p7Tr.paiva !== undefined }))).toEqual({ tehty: false, paiva: true });
    expect(await a.p.evaluate(() => !!document.querySelector('[data-tr-kortti="aloita"]'))).toBe(true);   // uusi päivä: uusi treeni, ei "tehty"
    await a.p.evaluate(() => { delete window._paivaIso; });
  }, 60000);

  it('kielenvaihto sivun ollessa auki (fi → sv): ohje- ja Tehty-sivu vaihtavat kielen', async () => {
    await aseta({ ika: 13, db: true }); await pakotaTreeni(HARJ); await avaa();
    await a.p.evaluate(() => { tmAsetaKieli('sv', false); draw(); }); await a.p.waitForTimeout(300);
    const o = await a.p.evaluate(() => document.querySelector('[data-tr-ohje]').innerText); expect(o).toContain('Jag har gjort träningen'); expect(o).toContain('Idag'); expect(o).toContain('Varför?'); await kuva('393-ohje-sv');
    await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]'); const t = await a.p.evaluate(() => document.querySelector('[data-tr-tehty]').innerText); expect(t).toContain('Träningen är klar'); expect(t).toContain('Toppen'); expect(t).toContain('Klar'); await kuva('393-tehty-sv');
  }, 60000);

  it('lippu pois: vanha sivu — vanha Kirjaa tehdyksi -nappi, ei C2-korttia', async () => {
    await aseta({ ika: 13, lippu: false }); await pakotaTreeni(HARJ);
    expect(await a.p.evaluate(() => ({ uusi: !!document.querySelector('[data-tr-kortti]'), vanha: !!document.getElementById('dKirjausBtn') }))).toEqual({ uusi: false, vanha: true });
  }, 60000);

  it('360 × 740: pisin ohje + pitkä nimi mahtuu (ei vaakavieritystä), nappi näkyvissä; Tehty-sivu mahtuu; sv', async () => {
    await a.p.setViewportSize({ width: 360, height: 740 });
    for (const kieli of ['fi', 'sv']) {
      await aseta({ ika: 13, db: true, kieli }); await pakotaTreeni({ nimi: 'Vartioinnista irtaantuminen ja ensimmäinen kosketus', ohje: PITKA + ' Lopuksi kirjoita paras tuloksesi muistiin.', kesto: '25 min', cue: 'Kun ensimmäinen kosketus menee oikeaan suuntaan, olet aina askeleen edellä puolustajaa, vaikka peli olisi nopea.' });
      expect(await nakyy('[data-tr-kortti] [data-tr-aloita]')).toBe(true); await kuva('360-kortti-' + kieli); await avaa();
      expect(await ei_vaaka()).toBe(true); expect(await nakyy('[data-tr-tein]')).toBe(true); expect(await nakyy('[data-tr-nimi]')).toBe(true); await kuva('360-ohje-pitka-' + kieli);
      await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]'); expect(await ei_vaaka()).toBe(true); await a.p.evaluate(() => document.querySelector('[data-tr-valmis]').scrollIntoView()); expect(await nakyy('[data-tr-valmis]')).toBe(true); await kuva('360-tehty-' + kieli);
    }
    expect(virheet()).toEqual([]); await a.p.setViewportSize({ width: 393, height: 852 });
  }, 90000);
});
