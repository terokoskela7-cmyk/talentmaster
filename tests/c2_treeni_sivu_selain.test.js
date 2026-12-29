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
  /* o: { id (oletus x1), perii (true = window._p7Tr jää ennalleen: oikea uloskirjaus nollaa sen), ika, kieli, lippu (oletus true), db (true = muistivarainen db), valmiiksi (päivän kirjaus), verkko (false = offline), harj ({nimi, ohje, kesto, cue}) } */
  const aseta = (o) => a.p.evaluate((o) => {
    const pel = JSON.parse(JSON.stringify(window.__pel)); delete pel.luotu; const y = new Date().getFullYear();
    if (typeof tmAsetaKieli === 'function') tmAsetaKieli(o.kieli || 'fi', false);
    pel.syntymaVuosi = y - (o.ika || 13);
    _isDemoUser = false; _uloskirjautunut = false; _pelaaja = pel; _stage = _laskeStage(pel.syntymaVuosi, pel); window._seuraId = pel.seuraId; _ladattu.k1liput = true; window._p7Liput = o.lippu !== false; _ladattu.idp = true; window._p7IdpLuettu = true;
    Object.defineProperty(navigator, 'onLine', { get: () => o.verkko !== false, configurable: true });
    window.__kirj = []; if (!o.perii || !window.__store) window.__store = {}; _ladattu.kertyma = true; window._p7Kertyma = null;   // perii: tallennetut dokumentit säilyvät pelaajanvaihdon yli
    if (o.db) {
      const st = window.__store, pol = (p) => p;
      const ref = (p) => ({ path: p, id: p.split('/').pop(), collection: (c) => ({ doc: (d) => ref(p + '/' + c + '/' + d) }), async get() { const d = st[p]; return { exists: !!d, data: () => (d ? JSON.parse(JSON.stringify(d)) : undefined) }; }, async set(v, op) { window.__kirj.push([p, Object.keys(v)]); st[p] = op && op.merge ? Object.assign({}, st[p] || {}, v) : v; } });
      window._db = { collection: (c) => ({ doc: (d) => ref(c + '/' + d) }), batch: () => { const ops = []; return { set: (r, v, op) => ops.push(() => r.set(v, op)), update: (r, v) => ops.push(() => r.set(v, { merge: true })), commit: async () => { for (const f of ops) await f(); } }; } };
      pel.id = o.id || 'x1'; _pelaaja.seuraId = 'qg'; window._seuraId = 'qg';
      if (o.valmiiksi) st['seurat/qg/pelaajat/' + pel.id + '/kirjaukset/' + _paivaIso()] = o.valmiiksi;
    } else { delete window._db; }
    window._p7Kp = { ladattu: Date.now(), ketjut: [], valittu: null }; window._p7Vk = { pvm: null, tila: null, valinnat: {}, lause: '', tallentaa: false, kysymykset: [] };
    if (!o.perii) window._p7Tr = undefined; window._p7SeuraPankki = o.harj ? { seuraId: 'qg', harjoitteet: [Object.assign({ id: 'h1', tila: 'hyvaksytty', konsepti: pel.jaksofokus && pel.jaksofokus.konsepti_avain, kaytto: 'kotiin' }, o.harj)] } : null;
    window.__harj = o.harj || null;
    _sc = 'main'; _tab = 'tanaan'; draw(); document.querySelectorAll('.fc-ov,#thOv,[id*=Tervetul]').forEach((e) => e.remove());
  }, o).then(() => a.p.waitForTimeout(250));
  /* Pakotetaan päivän treeni (valintalogiikka ei ole testin kohde): rA1Kentta lukee valitsePaivanHarjoite-funktiota */
  const pakotaTreeni = (h) => a.p.evaluate((h) => { window.valitsePaivanHarjoite = () => h; draw(); }, h).then(() => a.p.waitForTimeout(150));
  const MIKSI_FI = 'Kun ensimmäinen kosketus menee oikeaan suuntaan, olet askeleen edellä puolustajaa.', MIKSI_SV = 'När första touchen går åt rätt håll är du ett steg före försvararen.';
  const HARJ = { nimi: 'Vastaanota ja käännä', ohje: 'Syötä seinään ja avaa lantio. Käännä pallo uuteen suuntaan yhdellä kosketuksella. Vaihda jalkaa.', kesto: '15 min', cue: 'Valmentajan muistio: nilkkavamma ja Smith 2019.', jaksosta: true };
  const ei_vaaka = () => a.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.querySelector('#phBody').scrollWidth <= window.innerWidth + 1);
  const kuva = async (nimi) => { if (KUVIA) await a.p.waitForTimeout(400), await a.p.screenshot({ path: join(KUVAT, nimi + '.png') }); };
  const nakyy = (sel) => a.p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= -1 && r.bottom <= window.innerHeight + 1; }, sel);
  const tila = () => a.p.evaluate(() => ({ sivu: window._p7Tr && window._p7Tr.sivu, tehty: window._p7Tr && window._p7Tr.tehty, kirj: window.__kirj.filter((k) => /\/kirjaukset\//.test(k[0]) && k[1].includes('tehty_D')).length, doc: JSON.stringify(window.__store) }));
  const avaa = async () => { await a.p.click('[data-tr-aloita], [data-tr-tehtava]'); await a.p.waitForSelector('[data-tr-ohje]'); };   // C4: leikkijällä ohje aukeaa tehtävästä (nappi on "Tein sen!")

  it('kortti Tänään: "Päivän treeni · 15 min" + nimi + Aloita (kolme ikäryhmää × fi/sv); ei vanhaa kirjaa tehdyksi -nappia; ei vaakavieritystä', async () => {
    for (const [ika, kieli] of [[10, 'fi'], [13, 'fi'], [17, 'fi'], [10, 'sv'], [13, 'sv'], [17, 'sv']]) {
      await aseta({ ika, kieli }); await pakotaTreeni(HARJ);
      const k = await a.p.evaluate(() => { const e = document.querySelector('[data-tr-kortti]'); return e ? { t: e.innerText, vanha: !!document.getElementById('dKirjausBtn'), kuittaus: !!document.getElementById('k1Kuittaus') } : null; });
      expect(k, ika + kieli).not.toBeNull(); expect(k.vanha).toBe(false); expect(k.kuittaus).toBe(false); expect(k.t).toContain('15 min'); expect(k.t).toContain('Vastaanota ja käännä'); expect(k.t).toContain(ika === 10 ? (kieli === 'sv' ? 'Jag gjorde det!' : 'Tein sen!') : kieli === 'sv' ? 'Börja' : 'Aloita'); expect(await ei_vaaka()).toBe(true);
      if (ika === 13) await kuva('393-kortti-' + kieli);
    }
    expect(virheet()).toEqual([]);
  }, 90000);

  it('ohjesivu: vaiheet (enintään 3) kaikille ikäryhmille, Miksi? vain jakson aiheesta (tmPelaajaMiksi), ei koskaan cue-kentästä, nappi näkyvissä, ei alatabeja; ← Tänään palaa ilman kirjausta', async () => {
    for (const ika of [10, 13, 17]) {
      await aseta({ ika, db: true }); await pakotaTreeni(HARJ); await avaa();
      const o = await a.p.evaluate(() => ({ teksti: document.querySelector('[data-tr-ohje]').innerText, vaiheita: document.querySelectorAll('[data-tr-vaihe]').length, miksi: !!document.querySelector('[data-tr-miksi]'), tabit: !!document.querySelector('.tabs'), min: document.querySelector('[data-tr-ohje]').innerText.includes('15 min') }));
      expect(o.vaiheita).toBe(3); expect(o.miksi).toBe(true); expect(o.teksti).toContain(MIKSI_FI); expect(o.teksti).not.toMatch(/Smith|nilkkavamma|muistio/); expect(o.tabit).toBe(false); expect(o.min).toBe(true); expect(await nakyy('[data-tr-tein]')).toBe(true); expect(await ei_vaaka()).toBe(true);
      if (ika === 13) await kuva('393-ohje-fi');
      await a.p.click('[data-tr-takaisin]'); await a.p.waitForSelector('[data-tr-kortti]'); await a.p.waitForTimeout(100);
      const t = await tila(); expect(t.kirj).toBe(0); expect(t.tehty).toBe(false); expect(t.sivu).toBeNull();   // paluu ohjeesta ilman kirjausta
    }
    await pakotaTreeni(Object.assign({}, HARJ, { jaksosta: false })); await avaa(); expect(await a.p.evaluate(() => !!document.querySelector('[data-tr-miksi]') || /Smith|nilkkavamma/.test(document.body.innerText))).toBe(false);   // ei jakson aiheesta → ei Miksi?-kohtaa; cue ei näy missään tapauksessa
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
    await a.p.evaluate(() => { const vanha = window.__paivaIso0 = window._paivaIso; const d = new Date(); d.setDate(d.getDate() + 1); const huomenna = vanha(d); window._paivaIso = function (x) { return x ? vanha(x) : huomenna; }; });
    await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]'); const s = JSON.parse((await tila()).doc);
    expect(s['seurat/qg/pelaajat/x1/kirjaukset/' + eilen].tehty_D).toBe(true); expect(Object.keys(s).filter((k) => k.endsWith('/kirjaukset/' + eilen)).length).toBe(1); expect(Object.keys(s).filter((k) => /\/kirjaukset\//.test(k)).length).toBe(1);
    await a.p.click('[data-tr-valmis]'); await a.p.waitForSelector('[data-tr-kortti]'); expect(await a.p.evaluate(() => ({ tehty: window._p7Tr.tehty, paiva: window._p7Tr.paiva !== undefined }))).toEqual({ tehty: false, paiva: true });
    expect(await a.p.evaluate(() => !!document.querySelector('[data-tr-kortti="aloita"]'))).toBe(true);   // uusi päivä: uusi treeni, ei "tehty"
    await a.p.evaluate(() => { window._paivaIso = window.__paivaIso0; });   // delete ei poista funktiodeklaraatiota → palautetaan alkuperäinen (muuten seuraavat testit näkevät huomisen)
  }, 60000);

  it('kielenvaihto sivun ollessa auki (fi → sv): ohje- ja Tehty-sivu vaihtavat kielen', async () => {
    await aseta({ ika: 13, db: true }); await pakotaTreeni(HARJ); await avaa();
    await a.p.evaluate(() => { tmAsetaKieli('sv', false); draw(); }); await a.p.waitForTimeout(300);
    const o = await a.p.evaluate(() => document.querySelector('[data-tr-ohje]').innerText); expect(o).toContain('Jag har gjort träningen'); expect(o).toContain('Idag'); expect(o).toContain('Varför?'); expect(o).toContain(MIKSI_SV); expect(o).not.toMatch(/Smith|nilkkavamma/); await kuva('393-ohje-sv');
    await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]'); const t = await a.p.evaluate(() => document.querySelector('[data-tr-tehty]').innerText); expect(t).toContain('Träningen är klar'); expect(t).toContain('Toppen'); expect(t).toContain('Klar'); await kuva('393-tehty-sv');
  }, 60000);

  /* PR #1417 · koko polku kolmella ikäryhmällä (8–12, 13–15, 16–19) fi + sv: Aloita → ohje → Tein treenin → fiilis → raskaus → Valmis; kirjaus menee dokumenttiin */
  it('koko polku Aloita → ohje → Tein treenin → fiilis → Valmis: 8–12, 13–15 ja 16–19, suomeksi ja ruotsiksi', async () => {
    const SV = { aloita: 'Börja', tein: 'Jag har gjort träningen', tehty: 'Träningen är klar', valmis: 'Klar', fiilis: { 10: 'Helt okej', 13: 'Bra', 17: 'Bra' }, miksi: 'Varför?' };
    const FI = { aloita: 'Aloita', tein: 'Tein treenin', tehty: 'Treeni tehty', valmis: 'Valmis', fiilis: { 10: 'Ihan ok', 13: 'Hyvä', 17: 'Hyvä' }, miksi: 'Miksi?' };
    for (const kieli of ['fi', 'sv']) for (const [ika, fiilisArvo] of [[10, 3], [13, 4], [17, 4]]) {
      const T = kieli === 'sv' ? SV : FI, ctx = ika + kieli;
      await aseta({ ika, kieli, db: true }); await pakotaTreeni(HARJ);
      expect(await a.p.evaluate(() => document.querySelector('[data-tr-aloita], [data-tr-tein-sen]').innerText), ctx).toBe(ika === 10 ? (kieli === 'sv' ? 'Jag gjorde det!' : 'Tein sen!') : T.aloita);
      await avaa(); const o = await a.p.evaluate(() => document.querySelector('[data-tr-ohje]').innerText);
      expect(o, ctx).toContain(T.tein); expect(o, ctx).toContain(T.miksi); expect(o, ctx).toContain(kieli === 'sv' ? MIKSI_SV : MIKSI_FI); expect(o, ctx).not.toMatch(/Smith|nilkkavamma/);
      expect(await a.p.evaluate(() => document.querySelectorAll('[data-tr-vaihe]').length), ctx).toBe(3);
      await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]');
      const t = await a.p.evaluate(() => document.querySelector('[data-tr-tehty]').innerText); expect(t, ctx).toContain(T.tehty); expect(t, ctx).toContain(T.fiilis[ika]); expect(t, ctx).toContain(T.valmis);
      await a.p.click('[data-tr-ryhma="fiilis"] [data-tr-arvo="' + fiilisArvo + '"]'); await a.p.waitForTimeout(100); await a.p.click('[data-tr-ryhma="raskaus"] [data-tr-arvo="5"]'); await a.p.waitForTimeout(100);
      const d = JSON.parse((await tila()).doc)['seurat/qg/pelaajat/x1/kirjaukset/' + new Date().toLocaleDateString('sv-SE')];
      expect(d.tehty_D, ctx).toBe(true); expect(d.fiilinki, ctx).toBe(fiilisArvo); expect(d.rpe, ctx).toBe(5);
      await a.p.click('[data-tr-valmis]'); await a.p.waitForSelector('[data-tr-kortti="tehty"]');
      expect(await a.p.evaluate(() => document.querySelector('[data-tr-kortti="tehty"]').innerText), ctx).toContain(T.tehty);
    }
    expect(virheet()).toEqual([]);
  }, 180000);

  /* PR #1417 · uloskirjaus: window._p7Tr / _p7TrH nollataan (IKKUNA_KENTAT) → seuraava pelaaja samalla puhelimella ei peri "Treeni tehty" -tilaa eikä ladattu-merkintää */
  const doc = (id) => a.p.evaluate((id) => JSON.parse(JSON.stringify(window.__store))['seurat/qg/pelaajat/' + id + '/kirjaukset/' + new Date().toLocaleDateString('sv-SE')] || null, id);
  const ulos = () => a.p.evaluate(async () => { await kirjauduUlos(); return { tr: window._p7Tr, trh: window._p7TrH }; });
  it('A tekee treenin → kirjautuu ulos → B samana päivänä: kortissa "Aloita", B:n kirjaus menee B:lle, A:n dokumentti ennallaan', async () => {
    await aseta({ ika: 13, db: true, id: 'x1' }); await pakotaTreeni(HARJ); await avaa(); await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]');
    const aDoc = await doc('x1'); expect(aDoc.tehty_D).toBe(true);
    expect(await ulos()).toEqual({ tr: null, trh: null });   // molemmat nollattu uloskirjauksessa
    await aseta({ ika: 13, db: true, id: 'x2', perii: true }); await pakotaTreeni(HARJ);
    expect(await a.p.evaluate(() => window._p7Tr && window._p7Tr.tehty), 'B ei peri A:n tilaa').toBeFalsy();
    await a.p.waitForSelector('[data-tr-kortti="aloita"]'); expect(await a.p.evaluate(() => !!document.querySelector('[data-tr-kortti="tehty"]'))).toBe(false);
    await a.p.waitForTimeout(300); expect(await doc('x2'), 'B:n lukua ei estetty eikä B:lle kirjattu A:n tilaa').toBeNull();
    await avaa(); await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]');
    const bDoc = await doc('x2'); expect(bDoc.tehty_D).toBe(true); expect(await doc('x1')).toEqual(aDoc);   // B:n kirjaus B:lle; A:n dokumentti koskematta
    await a.p.click('[data-tr-ryhma="fiilis"] [data-tr-arvo="4"]'); await a.p.waitForTimeout(150); expect((await doc('x2')).fiilinki).toBe(4); expect((await doc('x1')).fiilinki ?? null).toBeNull();   // A:n fiilis ei muutu
    expect(virheet()).toEqual([]);
  }, 90000);

  it('A kirjautuu ulos OHJESIVULTA (ei vielä tehnyt) → B: kortti "Aloita", ei A:n ohjesivua; B:n kirjaus menee B:lle', async () => {
    await aseta({ ika: 13, db: true, id: 'x1' }); await pakotaTreeni(HARJ); await avaa();
    expect(await ulos()).toEqual({ tr: null, trh: null });
    await aseta({ ika: 13, db: true, id: 'x2', perii: true }); await pakotaTreeni(HARJ);
    await a.p.waitForSelector('[data-tr-kortti="aloita"]'); expect(await a.p.evaluate(() => !!document.querySelector('[data-tr-ohje]'))).toBe(false);
    await avaa(); await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]'); expect((await doc('x2')).tehty_D).toBe(true); expect(await doc('x1')).toBeNull();
    expect(virheet()).toEqual([]);
  }, 90000);

  it('A:n "Treeni tehty" luettu päivän kirjauksesta → uloskirjaus → B, jolla ei kirjausta: B ei näe "tehty"-korttia; B:n oma aiempi kirjaus luetaan', async () => {
    await aseta({ ika: 13, db: true, id: 'x1', valmiiksi: { tehty_D: true, fiilinki: 2 } }); await pakotaTreeni(HARJ); await a.p.waitForSelector('[data-tr-kortti="tehty"]', { timeout: 5000 });
    await ulos(); await aseta({ ika: 13, db: true, id: 'x2', perii: true }); await pakotaTreeni(HARJ); await a.p.waitForSelector('[data-tr-kortti="aloita"]'); await a.p.waitForTimeout(300);
    expect(await a.p.evaluate(() => !!document.querySelector('[data-tr-kortti="tehty"]'))).toBe(false);
    await ulos(); await aseta({ ika: 13, db: true, id: 'x3', perii: true, valmiiksi: { tehty_D: true, fiilinki: 5 } }); await pakotaTreeni(HARJ);
    await a.p.waitForSelector('[data-tr-kortti="tehty"]', { timeout: 5000 });   // B:n (x3) oma kirjaus luetaan: ladattu-merkintä ei estä
    expect(virheet()).toEqual([]);
  }, 90000);

  it('lippu pois: vanha sivu — vanha Kirjaa tehdyksi -nappi, ei C2-korttia', async () => {
    await aseta({ ika: 13, lippu: false }); await pakotaTreeni(HARJ);
    expect(await a.p.evaluate(() => ({ uusi: !!document.querySelector('[data-tr-kortti]'), vanha: !!document.getElementById('dKirjausBtn') }))).toEqual({ uusi: false, vanha: true });
  }, 60000);

  it('360 × 740: pisin ohje + pitkä nimi mahtuu (ei vaakavieritystä), nappi näkyvissä; Tehty-sivu mahtuu; sv', async () => {
    await a.p.setViewportSize({ width: 360, height: 740 });
    for (const kieli of ['fi', 'sv']) {
      await aseta({ ika: 13, db: true, kieli }); await pakotaTreeni({ nimi: 'Vartioinnista irtaantuminen ja ensimmäinen kosketus', ohje: PITKA + ' Lopuksi kirjoita paras tuloksesi muistiin.', kesto: '25 min', cue: 'Kun ensimmäinen kosketus menee oikeaan suuntaan, olet aina askeleen edellä puolustajaa, vaikka peli olisi nopea.' });
      await a.p.evaluate(() => document.querySelector('[data-tr-kortti] [data-tr-aloita]').scrollIntoView({ block: 'center' })); expect(await nakyy('[data-tr-kortti] [data-tr-aloita]')).toBe(true); await kuva('360-kortti-' + kieli); await avaa();   // C3: kortti on kentän alla → 360 × 740:ssä vieritetään näkyviin
      expect(await ei_vaaka()).toBe(true); expect(await nakyy('[data-tr-tein]')).toBe(true); expect(await nakyy('[data-tr-nimi]')).toBe(true); await kuva('360-ohje-pitka-' + kieli);
      await a.p.click('[data-tr-tein]'); await a.p.waitForSelector('[data-tr-tehty]'); expect(await ei_vaaka()).toBe(true); await a.p.evaluate(() => document.querySelector('[data-tr-valmis]').scrollIntoView()); expect(await nakyy('[data-tr-valmis]')).toBe(true); await kuva('360-tehty-' + kieli);
    }
    expect(virheet()).toEqual([]); await a.p.setViewportSize({ width: 393, height: 852 });
  }, 90000);
});
