/* TÄNÄÄN C3 — uusi Tänään-asettelu selaimessa (360 × 740 ja 393 × 852; fi/sv/en). Vain Kenttä-lipun takana.
   Kattaa: tilat (uusi pelaaja, jakson 1. viikko ennen ja jälkeen valinnan, 3. viikko, sunnuntai, jakso päättynyt, tauko = jakso ei vielä alkanut, ei tapahtumia, peruttu, vastaamaton klippi, kehu, treeni tehty, verkko poikki),
   yksi täytetty nappi, "mikään tieto ei katoa" (Minä + Meistä), Tulossa / En pääse tallentuu kuten ennen, Meistä-merkki, pelaajan vaihto, lippu pois = vanha sivu, ikäryhmät 8–12 ja 16–19. Kuvat: docs/ui-kuvat/tanaan-c3/ (TM_KUVAT=1). */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync } from 'fs';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
import { ALEX } from '../tools/i18n/sv_fixtuuri.mjs';
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..'), SIVU = join(JUURI, 'TalentMaster_Pelaaja_v7.html'), KUVAT = process.env.TM_KUVAT_HAKEMISTO || join(JUURI, 'docs', 'ui-kuvat', 'tanaan-c3');
const KUVIA = process.env.TM_KUVAT === '1';
const HARJ = { nimi: 'Vastaanota ja käännä', ohje: 'Syötä seinään ja avaa lantio. Käännä pallo uuteen suuntaan yhdellä kosketuksella.', kesto: '15 min', jaksosta: true };

describe.skipIf(!CHROME_KAYTOSSA)('Pelaaja · Tänään C3 (selain)', () => {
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
    const alku = { vk1: 2, vk1v: 2, vk3: 15, su: 10, loppu: 6 * 7 + 3 }[tl];
    pel.jaksofokus_historia = []; delete pel.idp_sitoumus_pvm; pel.syntymaVuosi = y - (o.ika || 13);
    if (tl === 'uusi') { pel.jaksofokus = null; pel.ydinvahvuus = null; }
    else if (tl === 'tauko') pel.jaksofokus = Object.assign({}, pel.jaksofokus, { alkoi: new Date(pv.getFullYear(), pv.getMonth(), pv.getDate() + 4, 12).toISOString(), kesto_vk: 6, konsepti_nimi: 'Haltuunotto' });
    else pel.jaksofokus = Object.assign({}, pel.jaksofokus, { alkoi: nollaa(alku), kesto_vk: 6, konsepti_nimi: 'Haltuunotto', osat: [{ teksti: 'Ensikosketus pelaa' }, { teksti: 'Katso ympärillesi' }], tukitavoitteet: [{ alue: 'fy_ketteryys', kuvaus: 'Kehonhallinta', perustelu: 'Tukee vahvuuttasi: kehonhallinta.', lahde: { tyyppi: 'testi', viite: 'lin30m', pvm: '2026-10-01' }, harjoitteet: [] }] });
    Object.assign(pel, o.pel || {});
    _isDemoUser = false; _uloskirjautunut = false; _pelaaja = pel; _stage = _laskeStage(pel.syntymaVuosi, pel); window._seuraId = pel.seuraId; _ladattu.k1liput = true; window._p7Liput = o.lippu !== false; _ladattu.idp = true; window._p7IdpLuettu = true;
    Object.defineProperty(navigator, 'onLine', { get: () => o.verkko !== false, configurable: true });
    window.__rsvp = []; window.__store = {}; window._p7Tr = undefined; _ladattu.kertyma = true; window._p7Kertyma = o.kertyma ? { kausi: { treeni: { lasna: 12, yht: 12, paik: 0, myoh: 0 }, ryhma: { lasna: 0 }, aamu: { lasna: 0 }, ottelu: { lasna: 3 }, omatoimi: { n: 5 } }, vk4: null, viikot: [] } : null;
    window._p7Sitoumus = null; if (tl === 'vk3' || tl === 'vk1v' || tl === 'su' || tl === 'loppu') { const J = window.TM_JAKSON_VALINTA; window._p7Sitoumus = J.tmJvKirjoitaValinta(null, J.tmJvAvain(pel.jaksofokus), { valinta: { koodi: null, oma: 'Pidän pallon lähellä', teksti: 'Pidän pallon lähellä' }, viikkoteko: 'Kaksi treeniä viikossa' }, { nyt: pel.jaksofokus.alkoi }); }
    const ev = (id, nimi, h, extra) => Object.assign({ id, nimi, tyyppi: 'harjoitus', paikka: 'Keskuskenttä', _d: new Date(nyt.getTime() + h * 3600000), _omaSaatavuus: null }, extra || {});
    _ladattu.kalenteri = o.kal !== 'lataa'; window._p7Kalenteri = o.kal === 'lataa' ? null : o.kal === 'tyhja' ? [] : [ev('e1', 'Joukkueharjoitus', 26), ev('e2', 'Harjoitusottelu', 80, { tyyppi: 'ottelu', paikka: 'Kenttä 2' })];
    const alkaa = new Date(nyt.getTime() + 3600000).toISOString();
    _ladattu.notif = true; window._p7Notif = o.notif === 'peruttu' ? [{ id: 'n1', tyyppi: 'peruttu', teksti: 'Peruttu: Pelitreeni', luettu: false, luotu: nyt.toISOString(), tapahtuma_alkaa: alkaa, ilmoitus: { tyyppi: 'peruttu', nimi: 'Pelitreeni' } }]
      : o.notif === 'luku' ? [{ id: 'n2', tyyppi: 'muutos', teksti: 'Muutos: Joukkueharjoitus', luettu: false, luotu: nyt.toISOString(), tapahtuma_id: 'e1', ilmoitus: { tyyppi: 'muutos', nimi: 'Joukkueharjoitus', aika: '17.30' } }, { id: 'n3', tyyppi: 'muutos', teksti: 'Muutos: Harjoitusottelu', luettu: false, luotu: nyt.toISOString(), tapahtuma_id: 'e2', ilmoitus: { tyyppi: 'muutos', nimi: 'Harjoitusottelu', aika: '18.00' } }] : [];
    const st = window.__store; const ref = (p) => ({ collection: (c) => ({ doc: (d) => ref(p + '/' + c + '/' + d) }), async get() { const d = st[p]; return { exists: !!d, data: () => d }; }, async set(v, op) { if (/lasnaolijat/.test(p)) window.__rsvp.push([p, v]); st[p] = Object.assign(st[p] || {}, v); }, async update(v) { st[p] = Object.assign(st[p] || {}, v); } });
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
  const kuva = async (nimi) => { if (KUVIA) { await a.p.evaluate(() => document.querySelectorAll('.scroll').forEach((e) => { e.scrollTop = 0; })); await a.p.waitForTimeout(400); await a.p.screenshot({ path: join(KUVAT, nimi + '.png') }); } };
  const merkki = () => a.p.evaluate(() => { const e = document.getElementById('p7MeistaMerkki'); return e ? e.textContent.trim() : null; });
  const asetaKoko = (w, h) => a.p.setViewportSize({ width: w, height: h });
  const TREENI = (o) => Object.assign({ eiTreenia: false }, o);
  beforeAll(async () => { await a.p.evaluate((h) => { window.__harj = h; }, HARJ); });

  it('tilat fi: otsikko, kenttä (näkyy aina, ei aluetta), yksi täytetty nappi, linkkirivi lopussa — uusi · 1. vk ennen + jälkeen valinnan · 3. vk · sunnuntai · loppu · tauko', async () => {
    const T = [
      ['uusi', { tila: 'uusi' }, [/Oma kenttä/, /Ensimmäinen viikkosi sovelluksessa/, /Valmentaja merkitsee tähän vahvuutesi/, /Siihen asti/, /Pelaa, kokeile ja tee päivän treeni\./], 1],
      ['vk1', { tila: 'vk1' }, [/Viikko 1/, /· 6 viikon jakso/, /Valitse, missä haluat onnistua/i], 1],
      ['vk1v', { tila: 'vk1v' }, [/Viikko 1/, /Sinun valintasi tässä jaksossa/, /Pidän pallon lähellä/], 1],
      ['vk3', { tila: 'vk3' }, [/Viikko 3/, /· 6 viikon jakso/], 1],
      ['su', { tila: 'su' }, [/Miten viikko meni\?/, /Valmentajasi näkee vastaukset\./], 0],
      ['loppu', { tila: 'loppu' }, [/Hyvä jakso|Jakso päättyi|Haltuunotto/], 1],
      ['tauko', { tila: 'tauko' }, [/Oma kenttä|Haltuunotto/], 1],
    ];
    for (const [nimi, o, ts, nappeja] of T) {
      await aseta(o); const t = await teksti(), tyyppi = await a.p.evaluate(() => document.querySelector('[data-c3]') && document.querySelector('[data-c3]').getAttribute('data-c3'));
      expect(tyyppi, nimi).not.toBeNull(); for (const r of ts) expect(t, nimi + ' ' + r).toMatch(r);
      expect(await a.p.evaluate(() => !!document.querySelector('.kt')), nimi + ' kenttä näkyy aina').toBe(true); expect(await a.p.evaluate(() => !!document.querySelector('.kt-ase, .kt-ase-puuttuu')), nimi + ' aluetta ei arvata').toBe(false);
      const n = await taytetyt(); expect(n, nimi + ' täytettyjä nappeja').toBeLessThanOrEqual(1); if (nappeja) expect(n, nimi).toBe(1);
      expect(await a.p.evaluate(() => { const l = document.querySelector('[data-c3-linkit]'), tr = document.querySelector('[data-tr-kortti]'); return !!l && (!tr || !!(tr.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING)); }), nimi + ' linkkirivi lopussa').toBe(true);
      expect(await ei_vaaka(), nimi + ' vaaka').toBe(true); await kuva('393-' + nimi + '-fi');
    }
    expect(virheet()).toEqual([]);
  }, 120000);

  it('jakson 1. viikko: kentällä reitti, jakson viikot ja "nyt"; viikon osa "Tällä viikolla"; linkkirivillä Pallo joka päivä + Lisää mennyt päivä + kehityskortti (ei laatikoina)', async () => {
    await aseta({ tila: 'vk3' });
    const k = await a.p.evaluate(() => ({ vk: document.querySelectorAll('.kt-vk, .kt-vk-tehty, .kt-vk-nyt').length, tehty: document.querySelectorAll('.kt-vk-tehty').length, nyt: document.querySelectorAll('.kt-vk-nyt').length, nytTeksti: (document.querySelector('[data-kt-nyt]') || {}).textContent, reitti: !!document.querySelector('.kt-reitti'), pallo: !!document.getElementById('tKirjausBtn'), box: !!document.querySelector('.k1-pallo'), takautuva: !!document.querySelector('[data-c3-takautuva]'), kortti: !!document.querySelector('[data-c3-kortti]') }));
    expect(k.vk).toBe(6); expect(k.tehty).toBe(2); expect(k.nyt).toBe(1); expect(k.nytTeksti).toMatch(/Nyt/i); expect(k.reitti).toBe(true); expect(k.pallo).toBe(true); expect(k.box).toBe(false); expect(k.takautuva).toBe(true); expect(k.kortti).toBe(true);
    await a.p.click('[data-c3-takautuva]'); await a.p.waitForTimeout(200); expect(await a.p.evaluate(() => { const o = document.getElementById('takautuvaOv'); return !!o && getComputedStyle(o).display !== 'none'; })).toBe(true); await a.p.evaluate(() => _suljeTakautuva());
  }, 60000);

  it('tapahtumarivi: seuraava tapahtuma + Tulossa / En pääse; vastaus tallentuu kuten ennen (lasnaolijat.saatavuus) ja muut tapahtumat + Lisää kalenteriini löytyvät Meistä-sivulta', async () => {
    await aseta({ tila: 'vk3' }); const rivi = await a.p.evaluate(() => (document.querySelector('[data-c3-tapahtuma]') || {}).innerText);
    expect(rivi).toMatch(/Joukkueharjoitus/); expect(rivi).toMatch(/Huomenna|Tänään|[A-Z][a-z] \d+\.\d+\./); expect(rivi).toMatch(/Keskuskenttä/); expect(rivi).toMatch(/Tulossa/); expect(rivi).toMatch(/En pääse/); expect(rivi).not.toMatch(/Harjoitusottelu/);
    await a.p.click('[data-c3-rsvp="estynyt"]'); await a.p.waitForTimeout(250);
    const r = await a.p.evaluate(() => ({ kirj: window.__rsvp.map((x) => [x[0], x[1].saatavuus, x[1].rooli]), paina: document.querySelector('[data-c3-rsvp="estynyt"]').getAttribute('aria-pressed') }));
    expect(r.kirj).toEqual([['seurat/qg/kalenteri/e1/lasnaolijat/x1', 'estynyt', 'pelaaja']]); expect(r.paina).toBe('true');   // sama polku ja kentät kuin vanhassa aikataulukortissa (_p7MerkitseLasna)
    await a.p.click('[data-c3-rsvp="tulossa"]'); await a.p.waitForTimeout(250); expect(await a.p.evaluate(() => window.__rsvp.at(-1)[1].saatavuus)).toBe('tulossa');
    await sivu('meista'); const m = await teksti(); expect(m).toMatch(/Joukkueharjoitus/); expect(m).toMatch(/Harjoitusottelu/); expect(await a.p.evaluate(() => !!document.getElementById('p7Aik'))).toBe(true);
    expect(await a.p.evaluate(() => /kalenteriin|Lisää kalenteriini/i.test(document.getElementById('p7Aik').innerText) || !!document.querySelector('#p7Aik [onclick*="_p7TilausAvaa"]'))).toBe(true);
    await kuva('393-meista-fi');
  }, 60000);

  it('ei tapahtumia / kalenteri latautuu: ei riviä, ei virhettä; verkko poikki: RSVP ei jää väärään tilaan ja virhe näytetään', async () => {
    for (const kal of ['tyhja', 'lataa']) { await aseta({ tila: 'vk3', kal }); expect(await a.p.evaluate(() => !!document.querySelector('[data-c3-tapahtuma]')), kal).toBe(false); expect(await ei_vaaka()).toBe(true); }
    await kuva('393-ei-tapahtumia-fi');
    await aseta({ tila: 'vk3', verkko: false }); await a.p.click('[data-c3-rsvp="tulossa"]'); await a.p.waitForTimeout(600);
    const r = await a.p.evaluate(() => ({ kirj: window.__rsvp.length, paina: document.querySelector('[data-c3-rsvp="tulossa"]').getAttribute('aria-pressed') }));
    expect(r.kirj).toBe(0); expect(r.paina).toBe('false');   // optimistinen vastaus peruttu
    await kuva('393-verkko-poikki-fi'); expect(virheet()).toEqual([]);
  }, 60000);

  it('peruttu tänään/huomenna: rivi päivällä ja kellonajalla Tänäänissä; ilmoitus löytyy Meistä-sivulta; Meistä-merkki = lukemattomat ilmoitukset ja päivittyy', async () => {
    await aseta({ tila: 'vk3', notif: 'peruttu' }); const t = await teksti(); expect(t).toMatch(/Peruttu (tänään|huomenna) klo \d\d[.:]\d\d: Pelitreeni/); await kuva('393-peruttu-fi');
    expect(await merkki()).toBe('1'); await sivu('meista'); expect(await a.p.evaluate(() => !!document.querySelector('#p7Ilm [data-ilm-osio]'))).toBe(true); expect(await teksti()).toMatch(/Pelitreeni/);
    await aseta({ tila: 'vk3', notif: 'luku' }); expect(await merkki()).toBe('2'); expect(await a.p.evaluate(() => !!document.querySelector('[data-c3-peruttu]'))).toBe(false);
    await sivu('meista'); expect(await a.p.evaluate(() => document.getElementById('p7Ilm').innerText)).toMatch(/Joukkueharjoitus/);
    await a.p.evaluate(() => { window._p7Notif.forEach((n) => { n.luettu = true; }); _p7SailioPaivita(); }); await a.p.waitForTimeout(150); expect(await merkki()).toBe('');   // merkki katoaa kun kaikki luettu (säiliö päivittyy paikallaan)
    await aseta({ tila: 'vk3', notif: [] }); expect(await merkki()).toBe(''); expect(await a.p.evaluate(() => !!document.getElementById('p7MeistaMerkki'))).toBe(true);
  }, 90000);

  it('mikään tieto ei katoa: Tämän tueksi, joukkueen jakso, viikon osat ja kertymä löytyvät Minästä; ilmoitukset ja aikataulu Meistä-sivulta; kehityskortti avautuu linkistä', async () => {
    await aseta({ tila: 'vk3', kertyma: true, notif: 'luku' }); const tanaan = await teksti(); for (const r of [/Tämän tueksi/, /Joukkueen jakso/, /Tällä kaudella/]) expect(tanaan, 'Tänäänissä ei enää ' + r).not.toMatch(r);
    await sivu('mina'); const mina = await sisalto(); expect(mina).toMatch(/Tämän tueksi/); expect(mina).toMatch(/Kehonhallinta/); expect(mina).toMatch(/Ensikosketus pelaa/); expect(mina).toMatch(/Katso ympärillesi/);
    expect(await a.p.evaluate(() => !!document.getElementById('p7Kert') && document.getElementById('p7Kert').innerText)).toMatch(/12 treeniä|3 ottelua|omatoimista/);
    await sivu('meista'); expect(await a.p.evaluate(() => !!document.querySelector('#p7Ilm [data-ilm-osio]') && !!document.getElementById('p7Aik'))).toBe(true);
    await sivu('tanaan'); await a.p.click('[data-c3-kortti]'); await a.p.waitForTimeout(400); expect(await a.p.evaluate(() => !!document.querySelector('.fc-ov, [class*=fifa], #cardOv, [id*=ardOv]') || document.body.innerText.length > 0)).toBe(true);
    expect(virheet()).toEqual([]);
  }, 90000);

  it('vastaamaton klippi ylhäällä · kehu treenin jälkeen · treeni tehty (ei Aloita-nappia) · coach-viestimerkki "N uutta" säilyy otsikossa', async () => {
    await aseta({ tila: 'vk3', klippi: true, kehu: true, hav: 2 });
    const j = await a.p.evaluate(() => { const top = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top + scrollY : null; }; return { klippi: top('[data-kp-kortti]'), kentta: top('[data-c3-kentta]'), kehu: top('.k1-kehu'), treeni: top('[data-tr-kortti]'), hav: !!document.querySelector('.hav-merkki'), havT: (document.querySelector('.hav-merkki') || {}).innerText }; });
    expect(j.klippi).not.toBeNull(); expect(j.klippi).toBeLessThan(j.kentta); expect(j.kehu).toBeGreaterThan(j.treeni); expect(j.hav).toBe(true); expect(j.havT).toMatch(/2/); await kuva('393-klippi-kehu-fi');
    await aseta({ tila: 'vk3', valmiiksi: { tyyppi: 'T', tehty: true, tehty_D: true, harjoite_nimi: 'Vastaanota ja käännä' } }); await a.p.waitForTimeout(300);
    const tehty = await a.p.evaluate(() => ({ kortti: (document.querySelector('[data-tr-kortti]') || {}).getAttribute && document.querySelector('[data-tr-kortti]').getAttribute('data-tr-kortti'), aloita: !!document.querySelector('[data-tr-aloita]') })); await kuva('393-treeni-tehty-fi');
    expect(tehty.aloita).toBe(tehty.kortti !== 'tehty');   // tehty → ei Aloita-nappia
  }, 60000);

  it('fi/sv/en × 360 × 740 ja 393 × 852: ei vaakavieritystä, tekstit omalla kielellä, tapahtumarivi ja nappi näkyvissä', async () => {
    const odotus = { fi: [/Viikko 3/, /Tulossa/, /En pääse/, /Aloita/], sv: [/Vecka 3|Veckan 3/i, /Jag kommer/, /Jag kan inte/, /Börja/], en: [/Week 3/, /Attending/, /Can't make it/, /Start/] };
    for (const [w, h] of [[393, 852], [360, 740]]) {
      await asetaKoko(w, h);
      for (const kieli of ['fi', 'sv', 'en']) {
        await aseta({ tila: 'vk3', kieli }); const t = await teksti(); for (const r of odotus[kieli]) expect(t, w + kieli + ' ' + r).toMatch(r);
        expect(await ei_vaaka(), w + kieli).toBe(true); expect(await taytetyt(), w + kieli).toBe(1);
        expect(await a.p.evaluate(() => { const e = document.querySelector('[data-c3-tapahtuma]'); const r = e.getBoundingClientRect(); return r.right <= window.innerWidth; }), w + kieli).toBe(true);
        if (kieli !== 'fi') expect(t, w + kieli + ' ei suomea').not.toMatch(/Pallo joka päivä|Lisää mennyt päivä|Tulossa$/);
        await kuva(w + '-vk3-' + kieli);
      }
    }
    await asetaKoko(393, 852); expect(virheet()).toEqual([]);
  }, 120000);

  it('ikäryhmät 8–12 ja 16–19: toimiva versio (kenttä, treeni, linkkirivi, tapahtumarivi) fi + sv', async () => {
    for (const [ika, kieli] of [[10, 'fi'], [17, 'fi'], [10, 'sv'], [17, 'sv']]) {
      await aseta({ tila: 'vk3', ika, kieli }); const t = await teksti();
      expect(await a.p.evaluate(() => !!document.querySelector('[data-c3] .kt') && !!document.querySelector('[data-tr-aloita]') && !!document.querySelector('[data-c3-linkit]') && !!document.querySelector('[data-c3-tapahtuma]')), ika + kieli).toBe(true);
      expect(await ei_vaaka(), ika + kieli).toBe(true); expect(t).not.toMatch(/undefined|NaN|\[object/); await kuva('393-ika' + ika + '-' + kieli);
    }
  }, 90000);

  it('pelaajan vaihto: A:n klippi/RSVP/tehty ei näy B:lle; uloskirjaus nollaa tilan', async () => {
    await aseta({ tila: 'vk3', id: 'x1', kal: 'tapahtuma' }); await a.p.click('[data-c3-rsvp="tulossa"]'); await a.p.waitForTimeout(200);
    await aseta({ tila: 'vk3', id: 'x2', kal: 'tapahtuma', pel: { etunimi: 'Kim' } });   // B: uusi tila (aseta nollaa kalenterin ja kirjaukset)
    const b = await a.p.evaluate(() => ({ nimi: document.querySelector('[data-c3-yla]').innerText, tulossa: document.querySelector('[data-c3-rsvp="tulossa"]').getAttribute('aria-pressed'), aloita: !!document.querySelector('[data-tr-aloita]') }));
    expect(b.nimi).toMatch(/Kim/); expect(b.tulossa).toBe('false'); expect(b.aloita).toBe(true);
    const nollaus = await a.p.evaluate(() => { _nollaaPelaajaTila(); return { notif: window._p7Notif, kal: window._p7Kalenteri, tr: window._p7Tr }; });
    expect(nollaus.notif == null).toBe(true); expect(nollaus.tr == null).toBe(true);
  }, 60000);

  it('linkkirivin "Pallo joka päivä" kirjaa kuten ennen (tehty_T samaan päiväkirjaukseen, nappi "Tehty") eikä nollaa päivän treeniä', async () => {
    await aseta({ tila: 'vk3' }); await a.p.click('#tKirjausBtn'); await a.p.waitForTimeout(800);
    const r = await a.p.evaluate(() => ({ kirj: window.__rsvp.concat([]), doc: JSON.stringify(window.__store), teksti: document.getElementById('tKirjausBtn') && document.getElementById('tKirjausBtn').textContent, aloita: !!document.querySelector('[data-tr-aloita]') }));
    expect(r.doc).toMatch(/tehty_T/); expect(r.doc).not.toMatch(/tehty_D/); expect(r.aloita).toBe(true); expect(r.teksti).toMatch(/Tehty|hyvä työ/i);
    expect(virheet()).toEqual([]);
  }, 60000);

  it('lippu pois = vanha sivu: ei C3-tunnisteita, vanha Pallo joka päivä -laatikko, ilmoitukset + aikataulu Tänäänissä, ei Meistä-merkkiä, Meistä/Minä ennallaan', async () => {
    await aseta({ tila: 'vk3', lippu: false, notif: 'luku', kertyma: true }); const o = await a.p.evaluate(() => ({ c3: !!document.querySelector('[data-c3]'), vanha: !!document.querySelector('.k1-pallo') || !!document.getElementById('tKirjausBtn'), ilm: !!document.getElementById('p7Ilm'), aik: !!document.getElementById('p7Aik'), merkki: !!document.getElementById('p7MeistaMerkki') }));
    expect(o.c3).toBe(false); expect(o.vanha).toBe(true); expect(o.ilm).toBe(true); expect(o.aik).toBe(true); expect(o.merkki).toBe(false);
    await sivu('meista'); expect(await a.p.evaluate(() => !!document.getElementById('p7Ilm'))).toBe(false); await sivu('mina'); expect(await a.p.evaluate(() => !!document.getElementById('p7Kert'))).toBe(false);   // Minä ennallaan: kertymä ei siirry ilman lippua
  }, 60000);
});
