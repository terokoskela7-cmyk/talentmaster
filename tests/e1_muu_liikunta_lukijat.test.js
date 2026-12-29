/**
 * Osa E · E1 — muun liikunnan LUKIJAT (ei vielä merkintänäkymää pelaajalle).
 * Merkintä on päivän `sessiot`-listassa: { sk:'muu:'+id, id, lahde:'muu_liikunta', laji, kesto_min, ... } ilman ylätason tyyppi/tehty/takautuva.
 * Neljä selvityksestä puuttunutta kohtaa (jokaisesta testi, joka kaatuu ilman korjausta) + todistus: vanhojen kirjausten tulokset eivät muutu.
 * Oikea koodi ajetaan: Pelaaja/VP/Vanhempi-HTML-funktiot vm:ssä, lib/ ja functions/-kopio requirella.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import vm from 'vm';
const require = createRequire(import.meta.url);
const lue = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const H = require('../lib/tm_harjoituskertyma.js');
const HF = require('../functions/tm_harjoituskertyma.js');
const KT = require('../lib/tm_kirjaus_tyypit.js');

function pura(HTML, t) {
  const i = HTML.indexOf(t); expect(i, t).toBeGreaterThan(-1);
  let d = 0;
  for (let k = HTML.indexOf('{', i); k < HTML.length; k++) { if (HTML[k] === '{') d++; else if (HTML[k] === '}') { d--; if (!d) return HTML.slice(i, k + 1); } }
  throw new Error('ei sulkua: ' + t);
}

const muu = (laji, extra = {}) => Object.assign({ sk: 'muu:' + laji, id: laji, lahde: 'muu_liikunta', laji, kesto_min: 30, raskaus: 'sopiva', lisatty: '2026-12-29T10:00:00Z' }, extra);
const LEPO = { sessiot: [muu('lepo', { kesto_min: undefined, raskaus: undefined })], paivitetty: 'x' };
const PIHA = { sessiot: [muu('pihapelit')], paivitetty: 'x' };
const TYHJA = { sessiot: [], paivitetty: 'x' };
const VALM = { sk: 'valmentaja', lahde: 'valmentaja', tyyppi: 'treeni', rpe: 5, kesto_min: 60 };

/* ═══ Vanhat dokumentit: tulos täsmälleen kuin ennen (alkuperäinen laskenta kopioituna viitteeksi) ═══ */
function vanhaOnTreeni(data) {   // _kirjausOnTreeni ennen E1:tä (Pelaaja_v7)
  if (!data || typeof data !== 'object') return false;
  const lepo = data.tyyppi === 'lepo';
  return (!lepo && data.tehty === true) || (!!data.tyyppi && !lepo) || !!(data.takautuva && data.takautuva.tyyppi && data.takautuva.tyyppi !== 'lepo') || (Array.isArray(data.sessiot) && data.sessiot.length > 0);
}
function vanhaOnLepo(data) { return !!data && typeof data === 'object' && (data.tyyppi === 'lepo' || !!(data.takautuva && data.takautuva.tyyppi === 'lepo')) && !vanhaOnTreeni(data); }
function vanhaKori(kirjaukset) {   // tmViikkoKori.omatoimi ennen E1:tä
  const o = { n: 0, min: 0 };
  kirjaukset.forEach((r) => { if (!r || r.tehty === false || r.tyyppi === 'lepo') return; o.n++; o.min += +r.kesto_min > 0 ? +r.kesto_min : 0; });
  return o;
}
const VANHAT = [];
['D', 'S', 'T', 'joukkue', 'vapaa', 'jalkapallo', 'lepo', undefined].forEach((tyyppi) => [true, false, undefined].forEach((tehty) => [undefined, { tyyppi: 'lepo' }, { tyyppi: 'D' }].forEach((takautuva) => [undefined, [], [{ tyyppi: 'lepo' }], [{ sk: 'valmentaja', lahde: 'valmentaja', tyyppi: 'treeni' }], [{ sk: 'pelaaja:T', lahde: 'pelaaja', tyyppi: 'T' }]].forEach((sessiot) => {
  const d = { kesto_min: 45 }; if (tyyppi !== undefined) d.tyyppi = tyyppi; if (tehty !== undefined) d.tehty = tehty; if (takautuva) d.takautuva = takautuva; if (sessiot) d.sessiot = sessiot; VANHAT.push(d);
}))));
VANHAT.push({ fiilinki: 4, lahde: 'fiilinki', luotu: 'x' }, { sessiot: [{ sk: 'pelaaja:T', lahde: 'pelaaja', tyyppi: 'T' }] }, { sessiot: [{ tyyppi: 'lepo' }] }, {}, null, undefined, 'x');

describe('vanhojen kirjausten tulokset eivät muutu', () => {
  it(`_kirjausOnTreeni / _kirjausOnLepo: ${VANHAT.length} vanhaa muotoa → sama tulos kuin ennen (lib ja Pelaaja_v7:n funktiot)`, () => {
    const sb = { TM_HARJOITUSKERTYMA: H, Array, Object }; vm.createContext(sb);
    const HTML = lue('TalentMaster_Pelaaja_v7.html');
    vm.runInContext(pura(HTML, 'function _kirjausOnTreeni(') + '\n' + pura(HTML, 'function _kirjausOnLepo(') + '\nthis.t=_kirjausOnTreeni;this.l=_kirjausOnLepo;', sb);
    for (const d of VANHAT) {
      const kuva = JSON.stringify(d);
      expect(sb.t(d), 'treeni ' + kuva).toBe(vanhaOnTreeni(d));
      expect(sb.l(d), 'lepo ' + kuva).toBe(vanhaOnLepo(d));
      expect(H.tmKirjausOnTreeni(d), 'lib treeni ' + kuva).toBe(vanhaOnTreeni(d));
    }
  });
  it('kertymäkori: vanhojen dokumenttien omatoimi {n,min} sama kuin ennen — lib ja functions/-kopio', () => {
    // ainoa tarkoituksellinen poikkeus: ei ylätason merkintää + tyhjä sessiot-lista (= poiston jälkeen tyhjäksi jäänyt päivä) ei ole enää omatoimista
    const tyhjaUusi = (d) => !d.tyyppi && d.tehty === undefined && !d.takautuva && Array.isArray(d.sessiot) && d.sessiot.length === 0;
    const vanhatDokit = VANHAT.filter((d) => d && typeof d === 'object' && !tyhjaUusi(d));
    [H, HF].forEach((L) => {
      const kori = L.tmViikkoKori({ kirjaukset: vanhatDokit, nyt: Date.UTC(2026, 11, 29) });
      expect(kori.omatoimi).toEqual(vanhaKori(vanhatDokit));
    });
  });
  it('uudet ja vanhat sekaisin: vanhojen osuus korissa ennallaan', () => {
    const vanhat = VANHAT.filter((d) => d && typeof d === 'object');
    const a = H.tmViikkoKori({ kirjaukset: vanhat, nyt: 0 }).omatoimi, b = H.tmViikkoKori({ kirjaukset: vanhat.concat([LEPO, TYHJA]), nyt: 0 }).omatoimi;
    expect(b).toEqual(a);
  });
});

/* ═══ 1) _kirjausOnTreeni: lepo listassa ei kasvata putkea ═══ */
describe('1) lepopäivä sessiot-listassa ei ole treeni (putki)', () => {
  const HTML = lue('TalentMaster_Pelaaja_v7.html');
  const kone = () => {
    const FD = class extends Date { constructor(...a) { if (a.length) super(...a); else super(2026, 11, 29, 12); } };   // "tänään" 29.12.2026
    const sb = { TM_HARJOITUSKERTYMA: H, Date: FD, String, Array, Object, RegExp, Math, console };
    vm.createContext(sb);
    vm.runInContext(['function _laskeStreak(', 'function _kirjausOnTreeni(', 'function _treeniPaivaIdt(', 'function _kirjausOnLepo(', 'function _lepoPaivaIdt('].map((t) => pura(HTML, t)).join('\n')
      + '\nthis.laske=_laskeStreak;this.treeni=_kirjausOnTreeni;this.lepo=_kirjausOnLepo;this.treeniIdt=_treeniPaivaIdt;this.lepoIdt=_lepoPaivaIdt;', sb);
    return sb;
  };
  const snap = (o) => ({ docs: Object.keys(o).map((id) => ({ id, data: () => o[id] })) });
  it('pelkkä lepo = lepopäivä, ei treeni', () => {
    const K = kone();
    expect(K.treeni(LEPO)).toBe(false);
    expect(K.lepo(LEPO)).toBe(true);
  });
  it('putki: treeni 29., lepo 28., treeni 27. = 2 (lepo ei kasvata eikä katkaise)', () => {
    const K = kone();
    const s = snap({ '2026-12-29': { tyyppi: 'D', tehty: true }, '2026-12-28': LEPO, '2026-12-27': { tyyppi: 'D', tehty: true } });
    expect(K.laske(K.treeniIdt(s), K.lepoIdt(s))).toBe(2);
  });
  it('treeni voittaa levon: lepo + muu liikunta tai lepo + valmentajan sessio samana päivänä = treeni', () => {
    const K = kone();
    expect(K.treeni({ sessiot: [muu('lepo'), muu('pihapelit')] })).toBe(true);
    expect(K.treeni({ sessiot: [muu('lepo'), VALM] })).toBe(true);
    expect(K.lepo({ sessiot: [muu('lepo'), muu('pihapelit')] })).toBe(false);
  });
  it('muu liikunta = putkipäivä; kaksi muuta liikuntaa + treeni samana päivänä = YKSI putkipäivä', () => {
    const K = kone();
    const s = snap({ '2026-12-29': { sessiot: [muu('pihapelit'), muu('lihaskunto'), VALM] } });
    expect(K.treeniIdt(s)).toEqual(['2026-12-29']);
    expect(K.laske(K.treeniIdt(s), K.lepoIdt(s))).toBe(1);
    expect(K.treeni(PIHA)).toBe(true);
  });
  it('poiston jälkeen tyhjäksi jäänyt päivä (sessiot: []) ei ole treeni eikä lepo', () => {
    const K = kone();
    expect(K.treeni(TYHJA)).toBe(false);
    expect(K.lepo(TYHJA)).toBe(false);
  });
});

/* ═══ 2) VP:n viikkosuunnittelu: muu liikunta ei ole muokattava rivi, eikä katoa tallennuksessa ═══ */
describe('2) VP viikkosuunnittelu säilyttää pelaajan muun liikunnan', () => {
  const HTML = lue('TalentMaster_VP_v25.html');
  const rivi = (iso) => ({ iso, kesto_min: null, rpe: null, tavoite_tag: null, fokus_nimi: null, konsepti_avain: null, lepo: false, lahde: 'valmentaja', lasna: null, terveys_lippu: false, vahvistettu: false, sessioId: null, sessiot: [], rivilahdeSk: 'valmentaja' });
  const aja = async (alku) => {
    const ISO = '2026-12-29', kauppa = { [ISO]: alku };
    const doc = (id) => ({ get: async () => (kauppa[id] ? { exists: true, data: () => kauppa[id] } : { exists: false, data: () => undefined }), set: async (d) => { kauppa[id] = Object.assign({}, kauppa[id], d); } });
    const ketju = { collection() { return ketju; }, doc(id) { return id === ISO ? doc(id) : ketju; } };
    const st = { pid: 'p1', p: { id: 'p1' }, tavoitteet: [], days: [{ iso: ISO }], rows: { [ISO]: rivi(ISO) }, ladattu: false, auki: null };
    const sb = { window: { _vpViikko: st }, db: ketju, _seuraId: 's1', _isDemoMode: false, _uid: 'v1', _kalenteriTapahtumat: [], firebase: { firestore: { FieldValue: { serverTimestamp: () => 'TS' } }, auth: () => ({ currentUser: null }) }, toast() {}, vpT: (x) => x, console, Date, Array, Object, Promise,
      _vpViikkoState: () => st, _vpViikkoReRender() {}, _vpViikkoTagMeta: () => null, tmPaivaIso: () => ISO };
    vm.createContext(sb);
    vm.runInContext(['function _vpViikkoSessioSk(', 'function _vpViikkoMergeSessio(', 'async function _vpViikkoLataa(', 'async function _vpViikkoTallennaRivi('].map((t) => pura(HTML, t)).join('\n') + '\nthis.lataa=_vpViikkoLataa;this.tallenna=_vpViikkoTallennaRivi;', sb);
    await sb.lataa(st.p);
    return { st, row: st.rows[ISO], kauppa: () => kauppa[ISO], tallenna: async () => { await sb.tallenna('p1', ISO); } };
  };
  it('päivä jolla vain pelaajan muu liikunta: rivi on uusi valmentajan rivi, ei muun liikunnan rivi', async () => {
    const o = await aja({ sessiot: [muu('pihapelit')], paivitetty: 'x' });
    expect(o.row.rivilahdeSk).toBe('valmentaja');
    expect(o.row.lahde).not.toBe('muu_liikunta');
    expect(o.row.vahvistettu).toBe(false);
  });
  it('valmentaja tallentaa rivin → pelaajan muu liikunta säilyy muuttumattomana rinnalla', async () => {
    const piha = muu('pihapelit');
    const o = await aja({ sessiot: [piha], paivitetty: 'x' });
    o.row.rpe = 6; o.row.kesto_min = 60; o.row.fokus_nimi = 'Pallonhallinta'; o.row.vahvistettu = true;
    await o.tallenna();
    const ss = o.kauppa().sessiot;
    expect(ss).toHaveLength(2);
    expect(ss.find((s) => s.lahde === 'muu_liikunta')).toEqual(piha);
    expect(ss.find((s) => s.sk === 'valmentaja')).toMatchObject({ rpe: 6, kesto_min: 60 });
  });
  it('muu liikunta ensimmäisenä listassa ja valmentajan sessio toisena: valmentajan sessio on edelleen rivi', async () => {
    const piha = muu('pihapelit');
    const o = await aja({ tyyppi: 'treeni', sessiot: [piha, Object.assign({}, VALM, { fokus_nimi: 'X' })], paivitetty: 'x' });
    expect(o.row.rivilahdeSk).toBe('valmentaja');
    expect(o.row.rpe).toBe(5);
    await o.tallenna();
    expect(o.kauppa().sessiot.find((s) => s.lahde === 'muu_liikunta')).toEqual(piha);
  });
  it('vanha käytös ennallaan: päivällä vain pelaajan oma treeni (lahde:pelaaja) → rivi näyttää sen ja tallennus korvaa sen (R5.3)', async () => {
    const pelaaja = { sk: 'pelaaja:T', lahde: 'pelaaja', tyyppi: 'T', rpe: 5, kesto_min: 30 };
    const o = await aja({ sessiot: [pelaaja], paivitetty: 'x' });
    expect(o.row.rivilahdeSk).toBe('pelaaja:T');
  });
});

/* ═══ 3) tmViikkoKori: lepo ja tyhjä päivä eivät ole omatoimista; muu liikunta lasketaan kerran + minuutit ═══ */
describe('3) kertymä (lib/ ja functions/-kopio)', () => {
  [['lib', H], ['functions', HF]].forEach(([nimi, L]) => {
    const kori = (kirjaukset) => L.tmViikkoKori({ kirjaukset, nyt: Date.UTC(2026, 11, 29) }).omatoimi;
    it(`${nimi}: pelkkä lepopäivä ei ole omatoimista`, () => { expect(kori([LEPO])).toEqual({ n: 0, min: 0 }); });
    it(`${nimi}: poiston jälkeen tyhjäksi jäänyt päivä ei ole omatoimista`, () => { expect(kori([TYHJA])).toEqual({ n: 0, min: 0 }); });
    it(`${nimi}: muu liikunta = yksi omatoiminen päivä, kesto_min mukaan minuutteihin`, () => { expect(kori([PIHA])).toEqual({ n: 1, min: 30 }); });
    it(`${nimi}: kaksi muuta liikuntaa + treeni samana päivänä = yksi kertymäpäivä, minuutit summataan`, () => {
      expect(kori([{ sessiot: [muu('pihapelit'), muu('lihaskunto', { kesto_min: 60 }), VALM] }])).toEqual({ n: 1, min: 90 });
    });
    it(`${nimi}: lepo + muu liikunta samana päivänä lasketaan kerran, lepo ei lisää minuutteja`, () => {
      expect(kori([{ sessiot: [muu('lepo', { kesto_min: 90 }), muu('pihapelit', { kesto_min: 15 })] }])).toEqual({ n: 1, min: 15 });
    });
  });
  it('functions/-kopio on tavu tavulta lib-kopio', () => { expect(lue('functions/tm_harjoituskertyma.js')).toBe(lue('lib/tm_harjoituskertyma.js')); });
  it('seurakooste ei muutu: harjoite-lukuun ei lisätä muuta liikuntaa (D119)', () => {
    expect(Object.keys(H.tmViikkoKori({ kirjaukset: [PIHA], nyt: 0 })).sort()).toEqual(['aamu', 'omatoimi', 'ottelu', 'ryhma', 'srpe', 'treeni']);
    expect(lue('lib/tm_seuran_kooste.js')).not.toMatch(/muu_liikunta/);
  });
});

/* ═══ 4) Vanhempi_v2: pelkkä muu liikunta ei näy pallotreeninä ═══ */
describe('4) huoltajan viimeisin kirjaus ohittaa pelkän muun liikunnan', () => {
  const HTML = lue('TalentMaster_Vanhempi_v2.html');
  const ajaLataus = async (docs) => {
    const d = (id, data) => ({ id, data: () => data });
    const snapDocs = Object.keys(docs).map((id) => d(id, docs[id]));
    const kysely = { where() { return kysely; }, orderBy() { return kysely; }, limit() { return kysely; }, get: async () => ({ docs: snapDocs, empty: snapDocs.length === 0, size: snapDocs.length }) };
    const ketju = { collection() { return ketju; }, doc() { return ketju; }, where: () => kysely, orderBy: () => kysely, limit: () => kysely, get: async () => ({ docs: snapDocs, empty: snapDocs.length === 0 }) };
    const sb = { TM_HARJOITUSKERTYMA: H, window: { TM_HARJOITUSKERTYMA: H }, _db: { collection: () => ({ doc: () => ({ collection: () => ({ doc: () => ({ collection: (n) => (n === 'kirjaukset' ? kysely : { doc: () => ({ get: async () => ({ exists: false }) }), where: () => ({ where: () => ({ limit: () => ({ get: async () => ({ docs: [] }) }) }) }) }) }) }) }) }) },
      firebase: { firestore: { Timestamp: { fromDate: (x) => x } } }, console, Date, Array, Object, Promise, _viimeisinKirjaus: null, _viikkoKirjaukset: [], _kehuLahetetty: false };
    vm.createContext(sb);
    const src = pura(HTML, 'async function _lataaLapsenData(');
    // vain kirjausosuus: katkaistaan valmentajan viestien haun alkuun, loput ovat tässä ulkopuolella
    const raja = src.indexOf('// Valmentajan viestit');
    expect(raja).toBeGreaterThan(-1);
    vm.runInContext(src.slice(0, raja) + '} catch (e) { throw e; } }\nthis.aja=_lataaLapsenData;', sb);
    await sb.aja('s1', 'p1', () => true);
    return sb;
  };
  const LUOTU = (n) => ({ toDate: () => new Date(2026, 11, n) });
  it('uusin dokumentti on pelkkää muuta liikuntaa → näytetään edellinen oikea kirjaus (ei T / pallotreeni)', async () => {
    const sb = await ajaLataus({ '2026-12-29': Object.assign({}, PIHA, { luotu: LUOTU(29) }), '2026-12-28': { tyyppi: 'D', kesto_min: 40, luotu: LUOTU(28) } });
    expect(sb._viimeisinKirjaus).toMatchObject({ id: '2026-12-28', tyyppi: 'D', pvm: '2026-12-28' });
  });
  it('vain muuta liikuntaa → ei viimeisintä kirjausta', async () => {
    const sb = await ajaLataus({ '2026-12-29': Object.assign({}, PIHA, { luotu: LUOTU(29) }) });
    expect(sb._viimeisinKirjaus).toBe(null);
  });
  it('vanha käytös ennallaan: dokumentti ilman tyyppiä ja ilman sessiot-listaa (esim. fiilinki) → entinen oletus T', async () => {
    const sb = await ajaLataus({ '2026-12-29': { fiilinki: 4, luotu: LUOTU(29) } });
    expect(sb._viimeisinKirjaus).toMatchObject({ id: '2026-12-29', tyyppi: 'T' });
  });
  it('treeni + muu liikunta samana päivänä (ylätasolla tyyppi) → näytetään kirjauksena', async () => {
    const sb = await ajaLataus({ '2026-12-29': { tyyppi: 'D', sessiot: [muu('pihapelit')], luotu: LUOTU(29) } });
    expect(sb._viimeisinKirjaus).toMatchObject({ tyyppi: 'D' });
  });
});

/* ═══ Näyttö (Master Viestit/Pulssi): lajin nimi, lepopäivä; vanhat otsikot ennallaan ═══ */
describe('Master/VP: muu liikunta lajin nimellä, lepopäivä "Lepopäivä"', () => {
  it('"Muu liikunta · Pihapelit"', () => { expect(KT.tmKirjausRivi(PIHA)).toBe('Muu liikunta · Pihapelit'); });
  it('toinen laji näyttää pelaajan oman lajitekstin', () => { expect(KT.tmKirjausRivi({ sessiot: [muu('toinen_laji', { laji_teksti: 'Tennis' })] })).toBe('Muu liikunta · Tennis'); });
  it('lepopäivä = "Lepopäivä" (ei "Kirjasi treenin")', () => { expect(KT.tmKirjausOtsikko(LEPO)).toBe('Lepopäivä'); });
  it('vanhat otsikot ennallaan', () => {
    expect(KT.tmKirjausOtsikko({ tyyppi: 'D' })).toBe('Päivän harjoitus');
    expect(KT.tmKirjausOtsikko({ fiilinki: 3 })).toBe('Kirjasi treenin');
    expect(KT.tmKirjausRivi({ tyyppi: 'D', sessiot: [{ tyyppi: 'D', harjoite_nimi: 'Syöttöpeli' }] })).toBe('Päivän harjoitus · Syöttöpeli');
  });
  it('Master: tyhjää (poiston jälkeen) dokumenttia ei lisätä Viestit-listaan; minuutit muusta liikunnasta', () => {
    const HTML = lue('TalentMaster_Master_v16.html');
    expect(HTML).toContain("kp.uusi && kp.tila === 'ei'");
    expect(HTML).toContain('minutes: kp.muuMin');
  });
});

/* ═══ PR-katselmointi: vanha ylätason merkintä + uusi muu_liikunta-sessio samassa päivässä ═══ */
describe('vanha merkintä + muu liikunta samassa dokumentissa', () => {
  const ML = muu('lepo', { kesto_min: undefined, raskaus: undefined });
  const VLEPO = { sk: 'valmentaja', lahde: 'valmentaja', tyyppi: 'lepo' };
  const PELT = { sk: 'pelaaja:T', lahde: 'pelaaja', tyyppi: 'T' };
  const HTML = lue('TalentMaster_Pelaaja_v7.html');
  const sb = { TM_HARJOITUSKERTYMA: H, Array, Object }; vm.createContext(sb);
  vm.runInContext(pura(HTML, 'function _kirjausOnTreeni(') + '\n' + pura(HTML, 'function _kirjausOnLepo(') + '\nthis.t=_kirjausOnTreeni;this.l=_kirjausOnLepo;', sb);
  const lepoPaivat = [
    ['tyyppi lepo + tehty + muu lepo', { tyyppi: 'lepo', tehty: true, sessiot: [ML] }],
    ['takautuva lepo + muu lepo', { takautuva: { tyyppi: 'lepo' }, sessiot: [ML] }],
    ['tehty false + muu lepo', { tehty: false, sessiot: [ML] }],
    ['tyyppi lepo + valmentajan lepo + muu lepo', { tyyppi: 'lepo', tehty: true, sessiot: [VLEPO, ML] }],
    ['uusi: pelkkä muu lepo', { sessiot: [ML] }],
  ];
  lepoPaivat.forEach(([nimi, d]) => {
    it(`putki: ${nimi} = lepopäivä, ei treeni (Pelaaja_v7 + lib)`, () => {
      expect(sb.t(d)).toBe(false); expect(sb.l(d)).toBe(true);
      expect(H.tmKirjausOnTreeni(d)).toBe(false); expect(H.tmKirjausOnLepo(d)).toBe(true);
    });
  });
  it('treeni voittaa levon vanhassakin: tyyppi T + muu lepo = treeni; lepo-dokumentti + pihapelit = treeni', () => {
    expect(sb.t({ tyyppi: 'T', tehty: true, sessiot: [PELT, ML] })).toBe(true);
    expect(sb.l({ tyyppi: 'T', tehty: true, sessiot: [PELT, ML] })).toBe(false);
    expect(sb.t({ tyyppi: 'lepo', tehty: true, sessiot: [ML, muu('pihapelit')] })).toBe(true);
  });
  [['lib', H], ['functions', HF]].forEach(([nimi, L]) => {
    const kori = (k) => L.tmViikkoKori({ kirjaukset: k, nyt: 0 }).omatoimi;
    lepoPaivat.forEach(([n, d]) => it(`${nimi}: ${n} ei ole omatoimista`, () => { expect(kori([d])).toEqual({ n: 0, min: 0 }); }));
    it(`${nimi}: tyyppi lepo + pihapelit 60 → n 1, min 60`, () => { expect(kori([{ tyyppi: 'lepo', tehty: true, sessiot: [muu('pihapelit', { kesto_min: 60 })] }])).toEqual({ n: 1, min: 60 }); });
    it(`${nimi}: tyyppi lepo + valmentajan lepo + pihapelit 60 → n 1, min 60`, () => { expect(kori([{ tyyppi: 'lepo', sessiot: [VLEPO, muu('pihapelit', { kesto_min: 60 })] }])).toEqual({ n: 1, min: 60 }); });
    it(`${nimi}: takautuva lepo + muu lepo + pihapelit 60 → n 1, min 60`, () => { expect(kori([{ takautuva: { tyyppi: 'lepo', kesto_min: 99 }, sessiot: [ML, muu('pihapelit', { kesto_min: 60 })] }])).toEqual({ n: 1, min: 60 }); });
    it(`${nimi}: T + kesto 15 + pelaajan T + pihapelit 60 → n 1, min 75`, () => { expect(kori([{ tyyppi: 'T', tehty: true, kesto_min: 15, sessiot: [PELT, muu('pihapelit', { kesto_min: 60 })] }])).toEqual({ n: 1, min: 75 }); });
    it(`${nimi}: T + muu lepo (treeni voittaa) → n 1, min = ylätason kesto`, () => { expect(kori([{ tyyppi: 'T', tehty: true, kesto_min: 15, sessiot: [PELT, ML] }])).toEqual({ n: 1, min: 15 }); });
    it(`${nimi}: tehty false + pihapelit 60 → n 1, min 60 (muu liikunta lasketaan, ylätason kesto ei)`, () => { expect(kori([{ tehty: false, kesto_min: 40, sessiot: [muu('pihapelit', { kesto_min: 60 })] }])).toEqual({ n: 1, min: 60 }); });
  });
  it('ilman muu_liikunta-sessiota: vanha tulos (lepo-merkintä + sessiot-lista = treeni kuten ennen)', () => {
    const d = { tyyppi: 'lepo', tehty: true, sessiot: [VLEPO] };
    expect(sb.t(d)).toBe(vanhaOnTreeni(d)); expect(sb.l(d)).toBe(vanhaOnLepo(d));
    expect(H.tmViikkoKori({ kirjaukset: [d], nyt: 0 }).omatoimi).toEqual(vanhaKori([d]));
  });
  it('Master Viestit: treeni + muu liikunta → otsikko ennallaan, alariville lajit; lepo + muu lepo → Lepopäivä', () => {
    const d = { tyyppi: 'D', sessiot: [{ tyyppi: 'D', harjoite_nimi: 'Syöttöpeli' }, muu('pihapelit'), muu('lihaskunto')] };
    expect(KT.tmKirjausOtsikko(d)).toBe('Päivän harjoitus');
    expect(KT.tmKirjausAlarivi(d)).toBe('Syöttöpeli · Muu liikunta: Pihapelit, Lihaskunto');
    expect(KT.tmKirjausRivi(d)).toBe('Päivän harjoitus · Syöttöpeli · Muu liikunta: Pihapelit, Lihaskunto');
    expect(KT.tmKirjausAlarivi({ tyyppi: 'D', sessiot: [muu('pihapelit')] })).toBe('Muu liikunta: Pihapelit');
    expect(KT.tmKirjausOtsikko({ tyyppi: 'lepo', sessiot: [ML] })).toBe('Lepopäivä');
    expect(KT.tmKirjausAlarivi({ tyyppi: 'D', sessiot: [{ tyyppi: 'D', harjoite_nimi: 'X' }] })).toBe('X');   // ilman muuta liikuntaa ennallaan
  });
});
