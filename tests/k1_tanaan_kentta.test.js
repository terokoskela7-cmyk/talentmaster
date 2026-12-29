/**
 * K1 osa 2b — lib/tm_tanaan_kentta.js (tilat, osat, HTML) ja Pelaaja_v7-adapteri (rA1Kentta, lippu, päivän treeni). Fixturet keksittyjä; Topias K. = KPV U13 -testipelaaja.
 */
import { describe, it, expect } from 'vitest';
import { vi, beforeEach, afterEach, afterAll } from 'vitest';
// Kiinteä kello (QG-1b, #1162:n jatko): ikä, kausi ja vuosi lasketaan samasta kellosta → testi ei vanhene. Vain Date — setTimeout pysyy aitona.
const KELLO = new Date('2026-10-15T09:00:00');
vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(KELLO);   // moduulitason päivät
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(KELLO); });
afterEach(() => { vi.useRealTimers(); });
afterAll(() => { vi.useRealTimers(); });
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
const require = createRequire(import.meta.url);
const juuri = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(juuri, 'TalentMaster_Pelaaja_v7.html'), 'utf8');
const K = require('../lib/tm_tanaan_kentta.js'), TKent = require('../lib/tm_kentta.js'), JJ = require('../lib/tm_joukkuejakso.js'), HL = require('../harjoitelogiikka_v4.js');

const TANAAN = '2026-11-11';   // keskiviikko
const ALKOI = new Date(2026, 10, 9).toISOString();   // paikallinen keskiyö → ISO (kuten V1/J4 kirjoittavat)
const SNAP = JJ.tmJoukkuejaksoSnapshot({ jaksofokus: { osa_alueet: { tekninen_taktinen: { nimi: 'Kuljettaminen' } }, alku: '2026-11-09', kesto_vk: 6, viikot: [{ vk: 1, tavoite: 'Ensikosketus pelaa' }] } }, 'kpv_u13');
const H1 = { id: 'h1', nimi: 'Seinäsyöttö', kesto_min: 10, tila: 'hyvaksytty', kaytto: 'koti', lahde: 'seura', lahde_nimi: 'Keksitty FC', pelaajan_ohje: 'Syötä seinään.' };
const TT1 = { alue: 'fy_ketteryys', kuvaus: 'Kehonhallinta', perustelu: 'Tukee ydinvahvuutta (Tempokuljetus): kehonhallinta.', lahde: { tyyppi: 'testi', viite: 'lin30m', pvm: '2026-10-01' }, harjoitteet: [H1] };
const JAKSO = (lisa) => Object.assign({ konsepti_avain: 'y_h2', konsepti_nimi: 'Kuljettaminen', kesto_vk: 6, alkoi: ALKOI, tukitavoitteet: [TT1], joukkuejakso_viite: SNAP }, lisa || {});
const TOPIAS = (lisa) => Object.assign({ id: 'topias', etunimi: 'Topias', seuraId: 'kpv', syntymaVuosi: 2013, luotu: '2026-03-01', tki_kehityskohde: 'syotto', ydinvahvuus: { kuvaus: 'Tempokuljetus' }, jaksofokus: JAKSO() }, lisa || {});

describe('tmTanaanTila — neljä tilaa', () => {
  it('jakso käynnissä: viikko lasketaan jakson omasta alusta paikallisena päivänä; nimi = konsepti_nimi (ei teknistä avainta)', () => {
    expect(K.tmTanaanTila(TOPIAS(), { tanaan: TANAAN })).toEqual({ tila: 'jakso', nimi: 'Kuljettaminen', vahvuus: 'Tempokuljetus', viikko: { n: 1, k: 6 }, kesto_vk: 6 });
    expect(K.tmTanaanTila(TOPIAS(), { tanaan: '2026-11-18' }).viikko).toEqual({ n: 2, k: 6 }); expect(K.tmTanaanTila(TOPIAS(), { tanaan: '2026-12-20' }).viikko).toEqual({ n: 6, k: 6 });
    expect(K.tmTanaanTila(TOPIAS(), { tanaan: '2026-11-08' }).viikko).toEqual({ n: 1, k: 6 });   // ennen alkua → viikko 1
    expect(K.tmTanaanTila(TOPIAS({ jaksofokus: JAKSO({ konsepti_nimi: undefined }) }), { tanaan: TANAAN }).nimi).toBeNull();
    expect(K.tmTanaanTila(TOPIAS({ jaksofokus: JAKSO({ alkoi: undefined, alku: '2026-11-02' }) }), { tanaan: TANAAN }).viikko.n).toBe(2);
  });
  it('sunnuntai (jakso käynnissä) → tila sunnuntai; muuten ei', () => { expect(K.tmTanaanTila(TOPIAS(), { tanaan: '2026-11-15' }).tila).toBe('sunnuntai'); expect(K.tmTanaanTila(TOPIAS(), { tanaan: '2026-11-14' }).tila).toBe('jakso'); expect(K.tmTanaanTila(TOPIAS({ jaksofokus: null }), { tanaan: '2026-11-15' }).tila).toBe('vahvuus'); });
  it('ei jaksoa + vahvuus (ydinvahvuus tai pelaajan valinta) → vahvuus; ei vahvuutta → tyhja; umpeutunut jakso ja "valittavana" = ei jaksoa; tyhjä/rikkinäinen pelaaja ei heitä', () => {
    expect(K.tmTanaanTila(TOPIAS({ jaksofokus: null }), { tanaan: TANAAN })).toMatchObject({ tila: 'vahvuus', vahvuus: 'Tempokuljetus', viikko: null, nimi: null });
    expect(K.tmTanaanTila({ ydinvahvuus_valinta: { vaihtoehto: 'Nopea 1v1' } }, { tanaan: TANAAN })).toMatchObject({ tila: 'vahvuus', vahvuus: 'Nopea 1v1' });
    expect(K.tmTanaanTila({}, { tanaan: TANAAN })).toMatchObject({ tila: 'tyhja', vahvuus: null }); expect(K.tmTanaanTila(TOPIAS({ ydinvahvuus: null, jaksofokus: null }), { tanaan: TANAAN }).tila).toBe('tyhja');
    expect(K.tmTanaanTila(TOPIAS(), { tanaan: '2026-12-21' }).tila).toBe('vahvuus');   // 9.11. + 42 pv = 21.12. → päättynyt
    expect(K.tmTanaanTila(TOPIAS({ jaksofokus: JAKSO({ tila: 'valittavana' }) }), { tanaan: TANAAN }).tila).toBe('vahvuus');
    for (const v of [null, undefined, 5, 'x']) expect(() => K.tmTanaanTila(v, { tanaan: TANAAN })).not.toThrow(); expect(K.tmTanaanTila(null).tila).toBe('tyhja');
  });
});

const P = (a) => a.map((o) => ({ k: o.k, teksti: o.teksti }));   // vertailu ilman koodi-kenttää (henkilökunnan osa-arviot käyttävät sitä)
describe('tmTanaanOsat — jaksofokus.osat → konsepti_avain → kpi → piiloon (ei arvata)', () => {
  const KAANON = (avain) => (avain === 'y_h2' ? { kpi: [{ koodi: 'a', teksti: 'Laukaus vauhdista' }, { koodi: 'b', teksti: 'Heikompi jalka' }, { koodi: 'c', teksti: 'Katse maaliin' }, { koodi: 'd', teksti: 'Neljäs ei mukaan' }] } : null);
  it('jaksofokus.osat voittaa (merkkijonot ja {teksti|kuvaus|nimi}); enintään 3; kirjaimet a–c', () => {
    expect(P(K.tmTanaanOsat({ osat: ['Yksi', { teksti: 'Kaksi' }, { kuvaus: 'Kolme' }, { nimi: 'Neljä' }], konsepti_avain: 'y_h2' }, { kaanon: KAANON }))).toEqual([{ k: 'a', teksti: 'Yksi' }, { k: 'b', teksti: 'Kaksi' }, { k: 'c', teksti: 'Kolme' }]);
  });
  it('ilman osia → konsepti_avain → kanonin kpi-tekstit (a–c, max 3); tuntematon avain / ei kaanon-hakua → []', () => {
    expect(P(K.tmTanaanOsat({ konsepti_avain: 'y_h2' }, { kaanon: KAANON }))).toEqual([{ k: 'a', teksti: 'Laukaus vauhdista' }, { k: 'b', teksti: 'Heikompi jalka' }, { k: 'c', teksti: 'Katse maaliin' }]);
    expect(K.tmTanaanOsat({ konsepti_avain: 'x_x' }, { kaanon: KAANON })).toEqual([]); expect(K.tmTanaanOsat({ konsepti_avain: 'y_h2' }, {})).toEqual([]); expect(K.tmTanaanOsat({ konsepti_avain: 'y_h2' }, { kaanon: () => { throw new Error('x'); } })).toEqual([]);
    expect(K.tmTanaanOsat({ osat: [] , konsepti_avain: 'y_h2' }, { kaanon: KAANON })).toHaveLength(3); expect(K.tmTanaanOsat(null, { kaanon: KAANON })).toEqual([]); expect(K.tmTanaanOsat({}, { kaanon: KAANON })).toEqual([]);
  });
  it('kielletyt sanat ja tekniset avaimet jätetään pois yksittäin (KIELLETYT, fy_, ketjunimet)', () => {
    expect(P(K.tmTanaanOsat({ osat: ['Heikkous pelissä', 'fy_nopeus', 'SBL-ketju', 'Hyvä osa', 'Rajoite'] }, {}))).toEqual([{ k: 'a', teksti: 'Hyvä osa' }]);
  });
});

describe('tmTanaanKenttaHTML', () => {
  const kentta = (spec) => TKent.tmKentta(spec, { wrap: true });
  const x = (p, tanaan) => Object.assign(K.tmTanaanTila(p, { tanaan: tanaan || TANAAN }), { osat: [{ k: 'a', teksti: 'Laukaus vauhdista' }, { k: 'b', teksti: 'Heikompi jalka' }] });
  it('jakso: "Viikko N" + jakson nimi · kesto · vahvuus; kenttä (koko puoli, EI asetta eikä reittiä); osat a–b sanoin', () => {
    const h = K.tmTanaanKenttaHTML(x(TOPIAS()), { kentta });
    expect(h).toContain('data-k1-tila="jakso"'); expect(h).toContain('Viikko 1'); expect(h).toContain('Kuljettaminen · 6 viikkoa · vahvuutesi: Tempokuljetus'); expect(h).toContain('class="kt"'); expect(h).toContain('viewBox="0 0 100 84"'); expect(h).not.toMatch(/class="kt-(ase|reitti|vk|vk-tehty|vk-nyt)"/); expect(h).not.toMatch(/kt-ase|oma alue|ase puuttuu/); expect(h).toContain('<div class="kt-layer"></div>');   // pelkkä kenttä: ei aluelaatikkoa, ei tekstiä
    expect(h).toContain('Laukaus vauhdista'); expect(h).toContain('Heikompi jalka'); expect(h).not.toContain('k1-tyhja');
  });
  it('vahvuus: "Oma kenttä" + valmentaja valmistelee + vahvuuden nimi; tyhja: "Vielä tyhjä, ja se on ok" + "Siihen asti: pelaa."; sunnuntai: K4-koukku, sisältö tyhjä', () => {
    const v = K.tmTanaanKenttaHTML(x(TOPIAS({ jaksofokus: null })), { kentta }); expect(v).toContain('Oma kenttä'); expect(v).toContain('Valmentaja valmistelee jaksoa'); expect(v).toContain('Vahvuutesi: <b'); expect(v).toContain('Tempokuljetus'); expect(v).not.toContain('k1-osa"');
    const t = K.tmTanaanKenttaHTML(x({}), { kentta }); expect(t).toContain('Vielä tyhjä, ja se on ok'); expect(t).toContain('Siihen asti: pelaa.'); expect(t).toContain('data-k1-tila="tyhja"');
    const s = K.tmTanaanKenttaHTML(x(TOPIAS(), '2026-11-15'), { kentta }); expect(s).toContain('data-k1-tila="sunnuntai"'); expect(s).toContain('id="k1-sunnuntai"'); expect(s).toContain('Viikko 1');
  });
  it('ilman kenttä-funktiota ei kaadu; arvot escapataan; t() läpi (avain → fi-oletus)', () => {
    expect(() => K.tmTanaanKenttaHTML(x(TOPIAS()), {})).not.toThrow(); const p = TOPIAS(); p.jaksofokus.konsepti_nimi = '<b>x</b>'; const h = K.tmTanaanKenttaHTML(x(p), { kentta }); expect(h).not.toContain('<b>x'); expect(h).toContain('&lt;b&gt;x');
    expect(K.tmTanaanKenttaHTML(x(TOPIAS()), { t: (k) => (k === 'k1_viikko' ? 'Vecka' : k) })).toContain('Vecka 1');
  });
});

// ── Pelaaja_v7-adapteri (SIVUN oikea koodi vm:ssä) ──
function pura(tunniste) { const i = SRC.indexOf(tunniste); expect(i, tunniste).toBeGreaterThan(-1); let d = 0; for (let k = SRC.indexOf('{', i); k < SRC.length; k++) { if (SRC[k] === '{') d++; else if (SRC[k] === '}' && !--d) return SRC.slice(i, k + 1); } throw new Error('sulkeet'); }
function ymp({ p = TOPIAS(), julkiset = { kentta: true }, julkisetPuuttuu = false, julkisetVirhe = false, pankki = [], demo = false, libit = true, stage = '2_rakentaja', tab = 'tanaan' } = {}) {
  const log = { luvut: [], draw: 0, kuittaus: null };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const node = (path, ehto) => ({ collection: (c) => node(path + '/' + c), doc: (d) => node(path + '/' + d), where: (f, op, v) => node(path, (ehto ? ehto + '&' : '') + f + op + v),
    get: async () => { log.luvut.push(path + (ehto ? '?' + ehto : ''));
      if (path === 'seurat/kpv/liput/julkiset') { if (julkisetVirhe) throw new Error('permission-denied'); return { exists: !julkisetPuuttuu, data: () => (julkisetPuuttuu ? undefined : julkiset) }; }
      if (path === 'seurat/kpv/harjoitepankki') { return { docs: pankki.map((h, i) => ({ id: 'r' + i, data: () => clone(h) })) }; }
      return { exists: false, data: () => undefined, docs: [] }; } });
  const sb = { console: { warn() {} }, Date, Object, Array, String, Number, JSON, Math, Promise, setTimeout, _isDemoUser: demo, _ladattu: {}, _pelaaja: p, _tab: tab, _sc: 'main', _stage: stage, _viimeisinKehu: null, _seuraId: 'kpv',
    _db: node('seurat').doc ? null : null, _paivaIso: () => TANAAN, _thEsc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    T: (k) => ({ pallo_joka_paiva: 'Pallo joka päivä', kirjaa_tehdyksi: 'Kirjaa tehdyksi', takautuva_linkki: 'Kirjaa takautuvasti' }[k] || 'pelaaja.' + k), hdr: (v) => '<div class="hdr">' + v + '</div>',
    rA1: () => 'VANHA-RA1', _p7NotifHTML: () => '<div class="notif-merkki"></div>', _p7AikatauluHTML: () => '<div class="aikataulu-merkki"></div>', draw: () => { log.draw++; }, valitsePaivanHarjoite: HL.valitsePaivanHarjoite, PANKKI: HL.PANKKI,
    tmKonseptiKaanon: (a) => (a === 'y_h2' ? { kpi: [{ koodi: 'a', teksti: 'Laukaus vauhdista' }, { koodi: 'b', teksti: 'Heikompi jalka' }] } : null) };
  sb._db = node('seurat').doc ? { collection: (c) => node(c) } : null;
  sb.window = sb; sb.history = {}; sb.addEventListener = () => {};   // C2: tmTrLiima rekisteröi popstate-kuuntelijan ja saa history-olion
  if (libit) Object.assign(sb, { TM_LIPUT: require('../lib/tm_liput.js'), TM_TANAAN_KENTTA: K, TM_TREENI_SIVU: require('../lib/tm_treeni_sivu.js'), TM_TANAAN_C3: require('../lib/tm_tanaan_c3.js'), TM_TAMAN_TUEKSI: require('../lib/tm_taman_tueksi.js'), tmKentta: TKent.tmKentta, tmKenttaCss: TKent.tmKenttaCss, TM_JOUKKUEJAKSO: JJ, TM_TUKITAVOITTEET: require('../lib/tm_tukitavoitteet.js'), TM_KIELLETYT: require('../lib/tm_kielletyt.js'), TM_KOTIHARJOITTEET: require('../lib/tm_kotiharjoitteet.js') });
  vm.createContext(sb);
  vm.runInContext(['function _p7Kieli(', 'function _p7TtSv(', 'function _p7KonseptiNimi(', 'function _p7TaitoNimi(', 'function _p7KaanonNaytto(', 'function _p7KaanonFn(', 'function _p7PtFn(', 'function _ennakkoId(', 'function _ennakkoOta(', 'function _hakuLiput(', 'function _hakuPankki(', 'async function _p7LataaLiput(', 'function _p7KenttaKaytossa(', 'async function _p7LataaSeuranPankki(', 'function _p7K1T(', 'function _p7TrL(', 'function _p7TrS(', 'function _p7K1KehuHTML(', 'function _p7K3Lisa(', 'function _p7JvO(', 'function _p7JvOsat(', 'function _p7JvTanaan(', 'function _p7JvPuuttuu(', 'function _p7JvKortti(', 'function _p7JvAihe(', 'function _p7JvTeksti(', 'function _p7JvViikolla(', 'function _p7JvLoppuPaatos(', 'function _p7JvLoppuNappi(', 'function _p7VkHTML(', 'function _p7C3Mina(', 'function rA1Kentta('].map(pura).concat(['var _p7TrLi = null;', 'function _haeStreak() { return 0; }', 'var _kirjVanhin = null;', 'var _kirjDpv;', 'function _laskeStage() { return _stage; }', 'function _p7PaikkaPitka() { return ""; }', 'function _p7Vkopv(n) { return ["Su", "Ma", "Ti", "Ke", "To", "Pe", "La"][n]; }', 'function _p7Kuitatut() { return []; }', 'function _p7LataaKalenteri() {}', 'function _p7LataaNotif() {}', 'function _p7KpHTML() { return ""; }', 'var _ennakko = { id: null, p: Object.create(null) }']).join(';\n') + ';\nthis._p7LataaLiput=_p7LataaLiput;this._p7KenttaKaytossa=_p7KenttaKaytossa;this._p7LataaSeuranPankki=_p7LataaSeuranPankki;this.rA1Kentta=rA1Kentta;this._p7C3Mina=_p7C3Mina;', sb);
  sb.document = { getElementById: (id) => (id === 'k1Kuittaus' ? { style: { set display(v) { log.kuittaus = v; } } } : null) };
  return { sb, log };
}
const lopeta = () => new Promise((r) => setTimeout(r, 0));
const kortti = (e) => e.sb.rA1Kentta();
const mina = (e) => { e.sb._p7KenttaKaytossa = () => true; return e.sb._p7C3Mina('matka'); };   // C3: Tänäänistä Minään siirretyt (Tämän tueksi, joukkueen jakso, osat)

describe('Pelaaja_v7 · lippu liput/julkiset', () => {
  it('lippu päällä: ensimmäinen kutsu palauttaa false + käynnistää luvun; luku ({kentta:true}) → true + uudelleenpiirto; pelaaja lukee VAIN seurat/kpv/liput/julkiset', async () => {
    const e = ymp(); expect(e.sb._p7KenttaKaytossa()).toBe(false); await e.sb._p7LataaLiput(); await lopeta(); expect(e.sb._p7KenttaKaytossa()).toBe(true); expect(e.log.draw).toBe(1); expect(e.log.luvut).toEqual(['seurat/kpv/liput/julkiset']);
    expect(e.sb._p7KenttaKaytossa()).toBe(true); expect(e.log.luvut).toHaveLength(1);   // luetaan kerran
  });
  it('lippu pois / dokumentti puuttuu / luku heittää / ei boolean → false, EI uudelleenpiirtoa, vanha näkymä; ei kaada', async () => {
    for (const opts of [{ julkiset: { kentta: false } }, { julkisetPuuttuu: true }, { julkiset: {} }, { julkiset: { kentta: 'true' } }, { julkisetVirhe: true }]) {
      const e = ymp(opts); e.sb._p7KenttaKaytossa(); await e.sb._p7LataaLiput(); await lopeta(); expect(e.sb._p7KenttaKaytossa(), JSON.stringify(opts)).toBe(false); expect(e.log.draw).toBe(0);
    }
  });
  it('demo ja puuttuva tietokanta: ei lueta lainkaan; Kenttä ei koskaan demossa', async () => {
    const d = ymp({ demo: true }); expect(d.sb._p7KenttaKaytossa()).toBe(false); await d.sb._p7LataaLiput(); expect(d.log.luvut).toEqual([]);
    const n = ymp(); n.sb._db = null; await n.sb._p7LataaLiput(); expect(n.sb._p7KenttaKaytossa()).toBe(false);
  });
  it('lähdetaso: dispatcher valitsee rA1Kentta vain lipulla; rA1() on TÄSMÄLLEEN ennallaan (snapshot-hash) eikä sisällä K1-koodia; skriptit ja SW-allowlist', () => {
    expect(SRC).toContain("html=(typeof _p7KenttaKaytossa==='function' && _p7KenttaKaytossa()) ? (_trs ? rTreeniSivu() : rA1Kentta()) : rA1();");   // C2: ohje/Tehty-sivu vain Kenttä-haarassa
    // hash päivitetty sv-läpiajo PR 2:ssa: rA1:n suomenkieliset tekstit reititetty T()-kutsuiksi (fi-renderöinti identtinen, todennettu läpiajon fi-dumpilla) · hash päivitetty 26.12.2026 (päivän treeni jakson aiheesta): rA1:n päivän treeni saa seuraPankin · hash päivitetty 26.12.2026 (uusi jakso kohta 2): rA1:n jakson aiheen treenin otsikko kulkee _p7KonseptiNimi:n (sanasto) kautta — ainoa muutos rA1:ssä kuten Kenttä + jakson aiheen treenillä ei testidatan kehityskohteen otsikkoa/perustetta; ilman aihetta ja ilman seuran pankkia ennallaan
    const ra1 = pura('function rA1()'); expect(createHash('sha256').update(ra1).digest('hex')).toBe('9dd814637e9a31745f1ca5563fdb6a8754774acb77ac0579d4cddeca7f837f27'); expect(ra1).not.toMatch(/K1|rA1Kentta|k1-/);
    for (const s of ['tm_liput.js', 'tm_kielletyt.js', 'tm_tukitavoitteet.js', 'tm_joukkuejakso.js', 'tm_taman_tueksi.js', 'tm_kentta_spec.js', 'tm_tanaan_kentta.js']) expect(SRC, s).toContain('<script src="lib/' + s + '"></script>');
    const sw = readFileSync(join(juuri, 'sw_pelaaja.js'), 'utf8'); expect(sw).toMatch(/const CACHE = 'tm-pelaaja-dev'/); expect(sw).toContain('tm_(liput|kielletyt|tukitavoitteet|joukkuejakso|taman_tueksi|tanaan_kentta');   // K4 lisäsi |viikkokatsaus
    expect(SRC).not.toContain('_p7K1NaytaKuittaus');   // C2: kuittauskortti (#k1Kuittaus) poistui Kenttä-näkymästä → sen näyttäjä oli kuollutta koodia
  });
});

describe('Pelaaja_v7 · rA1Kentta — Topias neljässä tilassa + §7.22-portti', () => {
  const VIIKKO = () => ymp();
  it('JAKSO KÄYNNISSÄ (C3): Viikko 1, jakson nimi · kesto, kenttä, päivän treeni (yksi täytetty nappi), linkkirivi (Pallo joka päivä · Lisää mennyt päivä · kehityskortti); Tämän tueksi + joukkueen jakso + osat EIVÄT ole Tänäänissä vaan Minässä', () => {
    const h = kortti(VIIKKO());
    expect(h).toContain('data-c3="jakso"'); expect(h).toContain('Viikko 1'); expect(h).toContain('Kuljettaminen · 6 viikon jakso'); expect(h).toContain('class="kt"'); expect(h).not.toContain('class="kt-ase');   // kenttä näkyy aina; ei valmentajan aluetta → ei aluetta
    expect(h).not.toContain('Tämän tueksi'); expect(h).not.toContain('Joukkueen jakso'); expect(h).not.toContain('class="k1-pallo"');
    expect(h).toContain('Päivän treeni'); expect(h).toContain('data-tr-aloita'); expect(h).not.toContain('id="dKirjausBtn"'); expect(h).not.toContain('id="k1Kuittaus"'); expect(h).toContain('id="tKirjausBtn"'); expect(h).toContain('Pallo joka päivä'); expect(h).toContain('data-c3-takautuva'); expect(h).toContain('data-card'); expect(h).not.toContain('VANHA-RA1');
    expect(h).not.toContain('notif-merkki'); expect(h).not.toContain('aikataulu-merkki');   // ilmoitukset + aikataulu → Meistä
    expect(h.match(/data-c3-linkit[\s\S]*$/)[0]).toContain('tKirjausBtn');   // linkkirivi sivun lopussa
  });
  it('C3 · MINÄ: Tämän tueksi (kuvaus + "Tukee vahvuuttasi (…)" + kotiharjoite), Joukkueen jakso + viikon tavoite ja osat (kpi a–b) löytyvät Minästä; ei Kenttä-lipulla / ei jaksoa → tyhjä', () => {
    const m = mina(VIIKKO());
    expect(m).toContain('Tämän tueksi'); expect(m).toContain('Kehonhallinta'); expect(m).toContain('Tukee vahvuuttasi (Tempokuljetus): kehonhallinta.'); expect(m).toContain('Seinäsyöttö'); expect(m).toContain('Keksitty FC');
    expect(m).toContain('Joukkueen jakso · Viikko 1'); expect(m).toContain('Ensikosketus pelaa'); expect(m).toContain('Laukaus vauhdista'); expect(m).toContain('Heikompi jalka');
    const pois = VIIKKO(); pois.sb._p7KenttaKaytossa = () => false; expect(pois.sb._p7C3Mina('matka')).toBe('');   // lippu pois → vanha Minä ennallaan
    expect(mina(ymp({ p: TOPIAS({ jaksofokus: null }) }))).toBe('');
  });
  it('EI JAKSOA (vahvuus näkyy): Oma kenttä + ensimmäinen viikko + vahvuus; ei Tämän tueksi -korttia eikä joukkueen jaksoa; päivän treeni silti', () => {
    const h = kortti(ymp({ p: TOPIAS({ jaksofokus: null }) })); expect(h).toContain('data-c3="uusi"'); expect(h).toContain('Oma kenttä'); expect(h).toContain('Ensimmäinen viikkosi sovelluksessa'); expect(h).toContain('Tempokuljetus'); expect(h).not.toContain('Tämän tueksi'); expect(h).not.toContain('Joukkueen jakso'); expect(h).toContain('Päivän treeni'); expect(h).toContain('Siihen asti');
  });
  it('EI VAHVUUTTA EIKÄ JAKSOA (uusi pelaaja): Oma kenttä, kenttä ILMAN aluetta (ei arvata), "Valmentaja merkitsee tähän vahvuutesi…", "Siihen asti — Pelaa, kokeile ja tee päivän treeni."', () => {
    const h = kortti(ymp({ p: TOPIAS({ jaksofokus: null, ydinvahvuus: null }) })); expect(h).toContain('data-c3="uusi"'); expect(h).toContain('Oma kenttä'); expect(h).toContain('Valmentaja merkitsee tähän vahvuutesi, kun on nähnyt pelejäsi.'); expect(h).toContain('Pelaa, kokeile ja tee päivän treeni.'); expect(h).toContain('class="kt"'); expect(h).not.toContain('class="kt-ase'); expect(h).not.toContain('class="kt-reitti');
  });
  it('SUNNUNTAI: jakso käynnissä, ei avoimia kysymyksiä (K4 tyhjä) → normaali jaksosivu; Tämän tueksi Minässä', () => {
    const e = ymp(); e.sb._paivaIso = () => '2026-11-15'; const h = kortti(e); expect(h).toContain('data-c3="jakso"'); expect(h).toContain('Viikko'); expect(h).not.toContain('Tämän tueksi'); expect(mina(e)).toContain('Tämän tueksi');
  });
  it('TÄMÄN TUEKSI (Minässä): ei tukitavoitteita (Leikkijä/D18=0) → kortti piiloon; vanha jakso pelkällä tukiosalla → yksi rivi; perustelu jossa numero → vain kuvaus', () => {
    expect(mina(ymp({ p: TOPIAS({ jaksofokus: JAKSO({ tukitavoitteet: [] }) }) }))).not.toContain('Tämän tueksi');
    const vanha = mina(ymp({ p: TOPIAS({ jaksofokus: JAKSO({ tukitavoitteet: undefined, tukiosa: { alue: 'Kehonhallinta', perustelu: 'Jotta pysyt mukana', harjoitteet: [H1] } }) }) })); expect(vanha).toContain('Tämän tueksi'); expect(vanha).toContain('Jotta pysyt mukana'); expect(vanha).toContain('Seinäsyöttö');
    const num = mina(ymp({ p: TOPIAS({ jaksofokus: JAKSO({ tukitavoitteet: [Object.assign({}, TT1, { perustelu: 'Tavoite 3 x 5' })] }) }) })); expect(num).toContain('Kehonhallinta'); expect(num).not.toContain('Tavoite 3 x 5');
    const jarj = mina(ymp({ p: TOPIAS({ jaksofokus: JAKSO({ tukitavoitteet: [Object.assign({}, TT1, { perustelu: '1. kosketukseen kuluu hyvä pallon suojaus ja havainnointi' })] }) }) })); expect(jarj).toContain('1. kosketukseen kuluu hyvä pallon suojaus ja havainnointi');   // järjestysnumero taidon nimessä sallittu (K1-korjaus)
  });
  it('JOUKKUEEN JAKSO -rivi (Minässä) vain pelaajalle jonka jakso on aloitettu joukkuejaksosta: ei viitettä / vanha {jid, alku} -viite / umpeutunut → rivi piiloon', () => {
    for (const viite of [undefined, null, { jid: 'kpv_u13', alku: '2026-11-09' }]) expect(mina(ymp({ p: TOPIAS({ jaksofokus: JAKSO({ joukkuejakso_viite: viite }) }) })), JSON.stringify(viite)).not.toContain('Joukkueen jakso');
    const e = ymp(); e.sb._paivaIso = () => '2026-12-21'; expect(mina(e)).not.toContain('Joukkueen jakso');
  });
  it('§7.22 / D24: ei X/5, OVR, FLEI, lähdesanoja (testistä/havainnosta/arviosta), fy_-avaimia, ketjunimiä, "ydinvahvuus"-sanaa, heikkoutta/rajoitetta/kriittistä, hex-värejä eikä symboleja tukitavoitteille kentällä — kaikissa tiloissa', () => {
    const tilat = [ymp(), ymp({ p: TOPIAS({ jaksofokus: null }) }), ymp({ p: TOPIAS({ jaksofokus: null, ydinvahvuus: null }) }), (() => { const e = ymp(); e.sb._paivaIso = () => '2026-11-15'; return e; })()];
    for (const e of tilat) { const h = kortti(e).replace(/<style>[\s\S]*?<\/style>/g, '');
      expect(h).not.toMatch(/\d\s*\/\s*5\b/); expect(h).not.toMatch(/\bOVR\b|\bFLEI\b/); expect(h).not.toMatch(/testistä|havainnosta|arviosta|lin30m/i); expect(h).not.toMatch(/fy_|\b(SBL|SFL|LL|DIAG|DFL)\b/); expect(h).not.toMatch(/ydinvahvuu/i); expect(h).not.toMatch(/heikkou|rajoite|kriittin/i);
      expect(h).not.toMatch(/#[0-9a-fA-F]{3,8}\b/); expect(h).not.toMatch(/class="kt-ase/); expect(h).not.toMatch(/ase puuttuu|oma alue/); }   // C3: reitti + jakson viikot piirtyvät jaksolla, aluetta ei arvata
  });
  it('PÄIVÄN TREENI: jakso ensin — seuran hyväksytty koti-rivi jonka konsepti = jakson konsepti_avain → treeni siitä + "jaksosta"; ilman riviä testipolku (TM-pankki); seuran pankki ladataan vain kerran ja vain kahdella yhtäsuuruusehdolla', async () => {
    const rivi = { nimi: 'Seuran porttikuljetus', tyyppi: 'T', lahde: 'seura', tila: 'hyvaksytty', kaytto: 'koti', konsepti: 'y_h2', ohje: 'Kuljeta pallo porttien läpi.', kesto_min: 12, ika_min: 10, ika_max: 16 };
    const e = ymp({ pankki: [rivi] }); e.sb._ladattu = {}; kortti(e); await lopeta(); await lopeta(); expect(e.log.luvut).toContain('seurat/kpv/harjoitepankki?tila==hyvaksytty&kaytto==koti'); kortti(e); expect(e.log.luvut.filter((x) => /harjoitepankki/.test(x))).toHaveLength(1);
    const h = kortti(e); expect(h).toContain('Seuran porttikuljetus'); expect(h).toContain('Päivän treeni · 12 min');   // C2: ohje on ohjesivulla, kortilla nimi + minuutit
    const ilman = ymp({ pankki: [Object.assign({}, rivi, { konsepti: 'y_h9' })] }); kortti(ilman); await lopeta(); await lopeta(); const hi = kortti(ilman); expect(hi).not.toContain('Seuran porttikuljetus'); expect(hi).toContain('Päivän treeni');
  });
  it('VARAPOLKU: libit puuttuvat → vanha rA1(); päivän treenin virhe ei kaada näkymää', () => {
    expect(kortti(ymp({ libit: false }))).toBe('VANHA-RA1');
    const e = ymp(); e.sb.valitsePaivanHarjoite = () => { throw new Error('x'); }; const h = kortti(e); expect(h).toContain('Viikko 1'); expect(h).not.toContain('id="dKirjausBtn"');
  });
});

describe('tmTanaanOsat · ctx.max (A13 jatko 2): pelaajasovellus enintään 3, henkilökunta kaikki osat + kanonin koodi', () => {
  const KPI5 = () => ({ kpi: [1, 2, 3, 4, 5].map((i) => ({ koodi: 'k' + i, teksti: 'Osa ' + i + ': kuvaus ' + i })) });
  it('oletus (pelaajasovellus) = 3 osaa; ctx.max → kaikki viisi; koodi kanonista; kirjaimet a–e', () => {
    expect(K.tmTanaanOsat({ konsepti_avain: 'x' }, { kaanon: KPI5 })).toHaveLength(3);
    const kaikki = K.tmTanaanOsat({ konsepti_avain: 'x' }, { kaanon: KPI5, max: 26 });
    expect(kaikki.map((o) => o.k).join('')).toBe('abcde'); expect(kaikki.map((o) => o.koodi)).toEqual(['k1', 'k2', 'k3', 'k4', 'k5']);
  });
});

/* ── C (18.10.2026): pelaajan Kenttä näyttää valmentajan asettaman alueen (ydinvahvuus.alue) — sama tmKentta + tm_kentta_spec.js-adapteri, rooli pelaaja (D98).
   Ei numeroita pelaajalle (§7.22); ei aluetta → ei kenttäpiirrosta lainkaan (ei tyhjää kenttää). Reitti/viikkomerkit/osat jäävät R1:een. ── */
describe('C · pelaajan Kenttä: valmentajan asettama alue', () => {
  const ALUE = { x: 30, y: 40, w: 40, h: 30 };
  const ALUEELLA = (lisa) => TOPIAS(Object.assign({ ydinvahvuus: { kuvaus: 'Tempokuljetus', alue: ALUE, asetti_uid: 'u1', asetettu_pvm: '2026-11-03' } }, lisa || {}));
  const teksti = (h) => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ');
  it('tmKenttaPelaajalle: alue asetettu → ase (alue + nimi), ei reittiä/viikkoja/osia/historiaa; ei aluetta / kelvoton alue / tyhjä pelaaja → null', () => {
    const s = K.tmKenttaPelaajalle(ALUEELLA(), { tanaan: TANAAN });
    expect(s.ase).toEqual({ alue: ALUE, nimi: 'Tempokuljetus', tila: 'ok' }); expect(s.koko).toBe('puoli');
    expect([s.reitti, s.viikot, s.lempipaikka, s.vaihtoehdot]).toEqual([null, null, null, null]); expect(s.osat).toEqual([]); expect(s.historia).toEqual([]); expect(s.ilmanAluetta).toBeUndefined();
    for (const p of [TOPIAS(), TOPIAS({ ydinvahvuus: null }), ALUEELLA({ ydinvahvuus: { kuvaus: 'X', alue: { x: 90, y: 40, w: 40, h: 30 } } }), ALUEELLA({ ydinvahvuus: { kuvaus: 'X', alue: 'iso' } }), {}, null]) expect(K.tmKenttaPelaajalle(p, { tanaan: TANAAN }), JSON.stringify(p)).toBeNull();
  });
  it('valmentajan reitti, osa-arviot ja historia eivät vuoda pelaajalle (arviointitasot §7.22)', () => {
    const p = ALUEELLA({ jaksofokus: Object.assign(JAKSO(), { reitti: { loppu: 'maali' }, osa_arviot: { y_h2: { k1: 3 } } }), jaksofokus_historia: [{ reitti: { loppu: 'kaveri' } }] });
    const s = K.tmKenttaPelaajalle(p, { tanaan: TANAAN }), h = TKent.tmKentta(s, { wrap: true });
    expect(s.reitti).toBeNull(); expect(h).not.toMatch(/kt-(reitti|vk|osa|piste|hist)/); expect(h).toContain('kt-ase');
  });
  it('alue ulottuu yli puolikkaan → koko kenttä; muuten puolikas', () => { expect(K.tmKenttaPelaajalle(ALUEELLA({ ydinvahvuus: { kuvaus: 'X', alue: { x: 30, y: 90, w: 40, h: 30 } } }), { tanaan: TANAAN }).koko).toBe('koko'); });
  it('rA1Kentta: alue asetettu → kenttä piirtyy alueen kanssa ("sinun vahvuutesi"), jaksokortti ja osat sanoin säilyvät; ei numeroita kenttäkorttiin (viikko-otsikko poislukien)', () => {
    const h = kortti(ymp({ p: ALUEELLA() }));
    expect(h).toContain('class="kt"'); expect(h).toMatch(/class="kt-ase"[^>]*><b>Tempokuljetus<\/b><span>[^<]+<\/span>/); expect(h).toContain('Viikko 1');
    const kt = /<div class="kt">[\s\S]*?<\/div>\s*<\/div>/.exec(h.replace(/<style[\s\S]*?<\/style>/g, ''))[0];
    expect(teksti(kt).replace(/Tempokuljetus/g, '')).not.toMatch(/\d/);   // kentän teksteissä ei lukuja (alue/nimi/sub); koordinaatit vain tyyleissä
    expect(kt).not.toMatch(/kt-(osa|piste|hist)/);   // C3: jakson reitti + viikkopisteet piirtyvät (malli AB); osatagit/historia eivät
  });
  it('rA1Kentta (C3): ei aluetta → kenttä näkyy aina mutta ILMAN aluetta (ei arvata) missään tilassa (jakso / vahvuus / tyhjä)', () => {
    for (const [p, tila] of [[TOPIAS(), 'jakso'], [TOPIAS({ jaksofokus: null }), 'vahvuus'], [TOPIAS({ ydinvahvuus: null, jaksofokus: null }), 'tyhja']]) {
      const h = kortti(ymp({ p })); expect(h, tila).toContain('class="kt"'); expect(h, tila).not.toContain('class="kt-ase'); expect(h, tila).not.toContain('class="kt-ase-puuttuu');   // C3: kenttä näkyy aina, mutta aluetta ei arvata
    }
  });
  it('rA1Kentta: alue ilman jaksoa (vahvuus-tila) → kenttä piirtyy; sv-tila: "din styrka"', () => {
    const h = kortti(ymp({ p: ALUEELLA({ jaksofokus: null }) })); expect(h).toContain('data-c3="uusi"'); expect(h).toContain('class="kt"'); expect(h).toContain('kt-ase');
  });
  it('lähdetaso: adapteri ladataan ennen tm_tanaan_kentta.js:ää, SW cachettaa sen, Rules: pelaaja lukee oman pelaajadokumentin (onPelaajaItse) → ei Rules-muutosta', () => {
    expect(SRC.indexOf('lib/tm_kentta_spec.js"')).toBeGreaterThan(-1); expect(SRC.indexOf('lib/tm_kentta_spec.js"')).toBeLessThan(SRC.indexOf('lib/tm_tanaan_kentta.js"'));
    expect(readFileSync(join(juuri, 'sw_pelaaja.js'), 'utf8')).toContain("/lib/tm_kentta_spec.js");
    const rules = readFileSync(join(juuri, 'tm_admin/firestore.rules'), 'utf8'), i = rules.indexOf('match /pelaajat/{pelaajaId} {');
    expect(i).toBeGreaterThan(-1); expect(rules.slice(i, i + 700)).toMatch(/allow read:[\s\S]*onPelaajaItse\(seuraId, pelaajaId\)/);
  });
});
