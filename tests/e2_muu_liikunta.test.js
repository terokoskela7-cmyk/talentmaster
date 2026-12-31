/* OSA E2 — muu liikunta + Minun viikkoni: malli, tallennus (transaktio), kymmenen testitilannetta (CODE_BRIEF_ALOITUSSIVU_JA_VALINTA.md "E2: tarkennukset ja testit"), sv-vienti (erät 117 + 121).
   Tilanteet: 1 samanaikaisuus · 2 kaksoisnapautus · 3 verkkovirhe · 4 putki/viikko heti (selaintesti) · 5 seuraava pelaaja · 6 keskiyö · 7 vapaa teksti · 8 näppäimistö (selaintesti) · 9 Rules (tests/rules/e2_muu_liikunta.rules.test.js) · 10 lipun ollessa pois (selaintesti + tämä). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const teksti = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ML = require('../lib/tm_muu_liikunta.js');
const { luoFakeDb, FV, TS, FP } = require('./helpers/e2_fake_db.cjs');
const KT = require('../lib/tm_kirjaus_tyypit.js');
const H = require('../lib/tm_harjoituskertyma.js');
const V = require('../scripts/i18n_vie_sv_era117_121_e2.cjs');
const era = (n) => JSON.parse(teksti('docs/i18n/sv_kaannoserae_' + n + '_palautus.json')).osiot.tekstit.rivit;

const PVM = '2026-12-28', TANAAN = '2026-12-28';
const sess = (id, v) => ML.tmMlSessio(Object.assign({ pvm: PVM, laji: 'pallottelu', kesto: 30, raskaus: 'sopiva' }, v || {}), id, '2026-12-28T10:00:00.000Z', false);
function luo(o) {
  o = o || {}; const db = luoFakeDb(o.alku), toast = [], kuuntelijat = [], tila = { paiva: o.paiva || TANAAN, pid: o.pid || 'p1', verkossa: o.verkossa !== false, piirrot: 0, paivitykset: 0 };
  const W = { addEventListener: (n, f) => { if (n === 'popstate') kuuntelijat.push(f); } };
  const env = { win: W, hist: { pushState() {}, back() { kuuntelijat.forEach((f) => f()); }, go() {} }, doc: { getElementById: () => null, querySelector: () => null, activeElement: null }, paiva: () => tila.paiva, pelaaja: () => ({ id: tila.pid }), db: () => db, sid: () => 's', fv: () => FV, ts: () => TS, fp: () => FP,
    leikkija: () => !!o.leikkija, demo: () => false, verkossa: () => tila.verkossa, aikaraja: (p) => p, token: () => Promise.resolve(), t: (k) => k, vkopv: (n) => ['Su', 'Ma', 'Ti', 'Ke', 'To', 'Pe', 'La'][n], kalenteri: () => [], piirra: () => { tila.piirrot++; }, paivita: () => { tila.paivitykset++; }, toast: (m) => toast.push(m) };
  const A = ML.tmMlLiima(env); return { A, db, W, tila, toast, polku: (p) => 's/p1/' + p };
}
const dokPolku = (db, pvm) => Object.keys(db._docs).filter((k) => k.endsWith('/' + pvm));
const valitse = (A, v) => { A.avaa('lomake', 'tanaan'); A.milloin(v.milloin || 'tanaan'); A.laji(v.laji || 'pallottelu'); if (v.teksti != null) A.teksti(v.teksti); if (v.laji !== 'lepo') { A.kesto(v.kesto || 30); A.raskaus(v.raskaus || 'sopiva'); } };

describe('E2 · malli', () => {
  it('tarkistus: tuleva, yli 14 pv taakse, pitkä laji, puuttuva päivä', () => {
    expect(ML.tmMlVirhe({ pvm: '2026-12-29', laji: 'pallottelu' }, TANAAN)).toBe('tuleva');
    expect(ML.tmMlVirhe({ pvm: '2026-12-14', laji: 'pallottelu' }, TANAAN)).toBe(null); expect(ML.tmMlVirhe({ pvm: '2026-12-13', laji: 'pallottelu' }, TANAAN)).toBe('vanha');
    expect(ML.tmMlVirhe({ pvm: PVM, laji: 'toinen_laji', teksti: 'x'.repeat(31) }, TANAAN)).toBe('pitka'); expect(ML.tmMlVirhe({ pvm: PVM, laji: 'toinen_laji', teksti: 'x'.repeat(30) }, TANAAN)).toBe(null);
    expect(ML.tmMlVirhe({ laji: 'pallottelu' }, TANAAN)).toBe('puutteellinen');
  });
  it('Tallenna vasta kun pakolliset valinnat on tehty; ei esivalintoja; lepo ei vaadi kestoa; leikkijältä ei raskautta', () => {
    expect(ML.tmMlValmis({ pvm: PVM }, false)).toBe(false); expect(ML.tmMlValmis({ pvm: PVM, laji: 'pallottelu', kesto: 30 }, false)).toBe(false);
    expect(ML.tmMlValmis({ pvm: PVM, laji: 'pallottelu', kesto: 30, raskaus: 'kevyt' }, false)).toBe(true); expect(ML.tmMlValmis({ pvm: PVM, laji: 'pallottelu', kesto: 30 }, true)).toBe(true);
    expect(ML.tmMlValmis({ pvm: PVM, laji: 'lepo' }, false)).toBe(true); expect(ML.tmMlValmis({ pvm: PVM, laji: 'toinen_laji', kesto: 30, raskaus: 'kevyt' }, false)).toBe(false);
    expect(ML.tmMlValmis({ pvm: PVM, laji: 'toinen_laji', teksti: '   ', kesto: 30, raskaus: 'kevyt' }, false)).toBe(false);
  });
  it('merkinnän muoto: vain sessiot-listan alkio (ei rpe, ei ylätason tyyppi/tehty/lahde/kesto_min/takautuva); lepolla ei kestoa; leikkijällä ei raskautta; laji_teksti ≤ 30 vain toinen_laji', () => {
    const s = sess('a'); expect(Object.keys(s).sort()).toEqual(['id', 'kesto_min', 'lahde', 'laji', 'lisatty', 'raskaus', 'sk']); expect(s.sk).toBe('muu:a'); expect(s.lahde).toBe('muu_liikunta'); expect('rpe' in s).toBe(false);
    expect(Object.keys(sess('b', { laji: 'lepo' })).sort()).toEqual(['id', 'lahde', 'laji', 'lisatty', 'sk']);
    expect('raskaus' in ML.tmMlSessio({ pvm: PVM, laji: 'pihapelit', kesto: 15 }, 'c', 't', true)).toBe(false);
    expect(sess('d', { laji: 'toinen_laji', teksti: ' ' + 'ä'.repeat(40) }).laji_teksti).toBe('ä'.repeat(30)); expect('laji_teksti' in sess('e', { teksti: 'uinti' })).toBe(false);
  });
  it('lajin nimi coachille/VP:lle: oma teksti sellaisenaan, muut tf:n läpi', () => {
    expect(ML.tmMlLajiNimi({ laji: 'toinen_laji', laji_teksti: 'Uinti' }, (x) => 'SV:' + x)).toBe('Uinti'); expect(ML.tmMlLajiNimi({ laji: 'pihapelit' }, (x) => 'SV:' + x)).toBe('SV:Pihapelit'); expect(ML.tmMlLajiNimi({ laji: 'outo' })).toBe('Muu liikunta');
  });
  it('viikko ma–su: joukkue (kalenteri), oma treeni, muu liikunta, vanha takautuva; ei summia', () => {
    const docs = { '2026-12-28': { sessiot: [{ lahde: 'pelaaja', harjoite_nimi: 'Vastaanota', kesto_min: 15 }, { lahde: 'muu_liikunta', id: 'a', laji: 'toinen_laji', laji_teksti: 'Uinti', kesto_min: 60 }] }, '2026-12-27': { tyyppi: 'D', tehty: true, kesto_min: 20 }, '2026-12-26': { tyyppi: 'T', tehty: true, takautuva: { tyyppi: 'muu_urheilu', kesto_min: 45 } } };
    const kal = [{ id: 'e', tyyppi: 'harjoitus', alkaa: '2026-12-29T15:00:00', paattyy: '2026-12-29T16:30:00' }];
    const v = ML.tmMlViikko({ paiva: '2026-12-28', docs, kal, nyt: new Date('2026-12-28T12:00:00') }); expect(v.ma).toBe('2026-12-28'); expect(v.su).toBe('2027-01-03'); expect(v.paivat).toHaveLength(7); expect(v.vk).toBe(53);
    expect(v.paivat[0].rivit.map((r) => r.tyyppi)).toEqual(['oma', 'muu']); expect(v.paivat[0].rivit[1]).toMatchObject({ laji_teksti: 'Uinti', min: 60, poistettava: true, id: 'a' }); expect(v.paivat[1].rivit[0]).toMatchObject({ tyyppi: 'joukkue', min: 90, tulossa: true });
    const edellinen = ML.tmMlViikko({ paiva: '2026-12-27', docs, kal: [] }); expect(edellinen.paivat[6].rivit[0]).toMatchObject({ tyyppi: 'oma', min: 20 }); expect(edellinen.paivat[5].rivit.map((r) => r.tyyppi)).toEqual(['oma', 'muu']); expect(edellinen.paivat[5].rivit[1].min).toBe(45);
  });
});

describe('E2 · tilanne 1: kaksi merkintää samalle päivälle + valmentajan samanaikainen tallennus säilyy', () => {
  it('kaksi merkintää samana päivänä pysyvät; saman id:n uusinta ei tuplaa', async () => {
    const t = luo(), E = { db: t.db, ref: (p) => t.db.collection('s').doc('p1').collection('k').doc(p), fv: FV, ts: TS };
    expect(await ML.tmMlLisaa(E, PVM, sess('a'))).toBe('lisatty'); expect(await ML.tmMlLisaa(E, PVM, sess('b', { laji: 'lihaskunto' }))).toBe('lisatty'); expect(await ML.tmMlLisaa(E, PVM, sess('a'))).toBe('jo');
    expect(Object.values(t.db._docs)[0].sessiot.map((s) => s.id)).toEqual(['a', 'b']);
  });
  it('valmentaja tallentaa samalle päivälle KESKEN pelaajan transaktion → transaktio yritetään uudelleen, kumpikin säilyy', async () => {
    const t = luo(), ref = (p) => t.db.collection('s').doc('p1').collection('k').doc(p), E = { db: t.db, ref, fv: FV, ts: TS };
    await ML.tmMlLisaa(E, PVM, sess('a'));
    let kerran = true; t.db._E.ennenLukua = async (polku, yritys) => { if (kerran) { kerran = false; const d = t.db._docs[polku]; await ref(PVM).set(Object.assign({}, d, { sessiot: d.sessiot.concat([{ sk: 'valmentaja:1', lahde: 'valmentaja', tyyppi: 'T', kesto_min: 60 }]) })); } };
    await ML.tmMlLisaa(E, PVM, sess('b', { laji: 'pihapelit' }));
    expect(Object.values(t.db._docs)[0].sessiot.map((s) => s.sk)).toEqual(['muu:a', 'valmentaja:1', 'muu:b']);
    t.db._E.ennenLukua = null; kerran = true; t.db._E.ennenLukua = async (polku) => { if (kerran) { kerran = false; const d = t.db._docs[polku]; await ref(PVM).set(Object.assign({}, d, { sessiot: d.sessiot.concat([{ sk: 'valmentaja:2', lahde: 'valmentaja', tyyppi: 'D' }]) })); } };
    expect(await ML.tmMlPoista(E, PVM, 'a')).toBe('poistettu');   // poisto kilpa-ajossa: valmentajan uusi sessio ei katoa
    expect(Object.values(t.db._docs)[0].sessiot.map((s) => s.sk)).toEqual(['valmentaja:1', 'muu:b', 'valmentaja:2']);
  });
  it('poisto: vain lahde:muu_liikunta poistuu (valmentajan sessio samalla id:llä ei), dokumenttia ei poisteta', async () => {
    const t = luo({ alku: { 's/p1/k/2026-12-28': { pvm: PVM, sessiot: [{ sk: 'valmentaja:x', id: 'x', lahde: 'valmentaja', tyyppi: 'T' }, sess('x')] } } }), E = { db: t.db, ref: (p) => t.db.collection('s').doc('p1').collection('k').doc(p), fv: FV, ts: TS };
    expect(await ML.tmMlPoista(E, PVM, 'x')).toBe('poistettu'); expect(t.db._docs['s/p1/k/2026-12-28'].sessiot).toHaveLength(1); expect(t.db._docs['s/p1/k/2026-12-28'].sessiot[0].lahde).toBe('valmentaja');
    expect(await ML.tmMlPoista(E, PVM, 'x')).toBe('ei'); expect(await ML.tmMlPoista(E, '2026-12-20', 'x')).toBe('ei');
  });
  it('lepopäivä enintään kerran päivässä; vanha dokumentti (ylätason kirjaus) säilyy ja saa sessiot-listan', async () => {
    const t = luo({ alku: { 's/p1/k/2026-12-28': { pvm: PVM, tyyppi: 'D', tehty: true, kesto_min: 40, lahde: 'pelaaja' } } }), E = { db: t.db, ref: (p) => t.db.collection('s').doc('p1').collection('k').doc(p), fv: FV, ts: TS };
    expect(await ML.tmMlLisaa(E, PVM, sess('l1', { laji: 'lepo' }))).toBe('lisatty'); expect(await ML.tmMlLisaa(E, PVM, sess('l2', { laji: 'lepo' }))).toBe('jo');
    const d = t.db._docs['s/p1/k/2026-12-28']; expect(d.sessiot.map((s) => s.id)).toEqual(['l1']); expect(d).toMatchObject({ tyyppi: 'D', tehty: true, kesto_min: 40, lahde: 'pelaaja' });
  });
  it('uuden dokumentin ylätaso: vain pvm, sessiot, paivitetty, luotu (= kirjattava päivä)', async () => {
    const t = luo(), E = { db: t.db, ref: (p) => t.db.collection('s').doc('p1').collection('k').doc(p), fv: FV, ts: TS }; await ML.tmMlLisaa(E, '2026-12-20', sess('a'));
    const d = Object.values(t.db._docs)[0]; expect(Object.keys(d).sort()).toEqual(['luotu', 'paivitetty', 'pvm', 'sessiot']); expect(d.luotu).toEqual({ __fromDate: '2026-12-20T00:00:00.000Z' });
  });
});

describe('E2 · tilanne 2: kaksoisnapautus Tallenna → yksi merkintä', () => {
  it('kaksi tallenna()-kutsua peräkkäin synkronisesti', async () => {
    const t = luo(); valitse(t.A, { laji: 'pihapelit' }); await Promise.all([t.A.tallenna(), t.A.tallenna()]);
    const d = Object.values(t.db._docs); expect(d).toHaveLength(1); expect(d[0].sessiot).toHaveLength(1); expect(t.toast).toEqual(['Merkitty.']); expect(t.A.sivu()).toBe(null);
  });
  it('hidas verkko + toinen napautus kesken tallennuksen: edelleen yksi; epäonnistunut yritys + uusi yritys samalla id:llä ei tuplaa', async () => {
    const t = luo(); t.db._E.viive = 20; valitse(t.A, { laji: 'lihaskunto' }); const a = t.A.tallenna(); const b = t.A.tallenna(); await Promise.all([a, b]); expect(Object.values(t.db._docs)[0].sessiot).toHaveLength(1);
    const u = luo(); valitse(u.A, {}); u.db._E.virhe = 'unavailable'; await u.A.tallenna(); expect(u.A.S().virhe).toBe('verkko'); u.db._E.virhe = null; const id = u.A.S().id; await u.A.tallenna();
    expect(Object.values(u.db._docs)[0].sessiot.map((s) => s.id)).toEqual([id]);
  });
});

describe('E2 · tilanne 3: verkkovirhe — teksti näkyy, valinnat säilyvät', () => {
  it('ei verkkoa: ei kirjoitusta, virhe verkko, lomake auki, kaikki valinnat tallessa; yhteyden palattua tallennus onnistuu', async () => {
    const t = luo({ verkossa: false }); valitse(t.A, { laji: 'toinen_laji', teksti: 'Uinti', kesto: 60, raskaus: 'raskas' }); await t.A.tallenna();
    const S = t.A.S(); expect(S.virhe).toBe('verkko'); expect(S.tallentaa).toBe(false); expect(t.A.sivu()).toBe('lomake'); expect(S).toMatchObject({ laji: 'toinen_laji', teksti: 'Uinti', kesto: 60, raskaus: 'raskas' }); expect(t.db._E.log).toEqual([]);
    const html = ML.tmMlLomakeHTML({ t: (k) => k, S, tanaan: TANAAN, leikkija: false }); expect(html).toContain('data-ml-virhe'); expect(html).toContain('Tallennus ei onnistunut. Tarkista verkkoyhteys ja yritä uudelleen.'); expect(html).toContain('value="Uinti"');
    t.tila.verkossa = true; await t.A.tallenna(); expect(t.A.sivu()).toBe(null); expect(Object.values(t.db._docs)[0].sessiot[0]).toMatchObject({ laji: 'toinen_laji', laji_teksti: 'Uinti', kesto_min: 60, raskaus: 'raskas' });
  });
  it('palvelinvirhe (permission-denied) käsitellään samoin; poiston virhe jättää merkinnän paikalleen ja näyttää tekstin', async () => {
    const t = luo(); valitse(t.A, {}); t.db._E.virhe = 'permission-denied'; await t.A.tallenna(); expect(t.A.S().virhe).toBe('verkko');
    const u = luo({ alku: { 's/p1/k/2026-12-28': { pvm: PVM, sessiot: [sess('a')] } } }); u.A.avaa('viikko', 'mina'); u.A.kysy('a'); u.db._E.virhe = 'unavailable'; await u.A.poista('a', PVM);
    expect(u.A.S().poistoVirhe).toBe(true); expect(u.db._docs['s/p1/k/2026-12-28'].sessiot).toHaveLength(1);
  });
  it('tallennus epäonnistuu hiljaa -vartija: onnistuminen kuitataan vasta kun kirjoitus on tehty', async () => {
    const t = luo(); valitse(t.A, {}); t.db._E.viive = 30; const p = t.A.tallenna(); expect(t.toast).toEqual([]); expect(t.A.S().tallentaa).toBe(true); await p; expect(t.toast).toEqual(['Merkitty.']);
  });
});

describe('E2 · tilanne 4: putki ja viikko päivittyvät heti tallennuksen ja poiston jälkeen (kutsut)', () => {
  it('tallennus kutsuu paivita() (putki + kertymä) ja lataa viikon uudelleen; poisto samoin', async () => {
    const t = luo(); t.A.avaa('viikko', 'mina'); await t.A.lataaViikko(); valitse(t.A, { laji: 'pallottelu' }); const ennen = t.tila.paivitykset; await t.A.tallenna(); expect(t.tila.paivitykset).toBe(ennen + 1);
    await t.A.lataaViikko(); const docs = t.A.S().docs; expect(Object.keys(docs)).toEqual([PVM]); const id = docs[PVM].sessiot[0].id;
    t.A.kysy(id); await t.A.poista(id, PVM); expect(t.tila.paivitykset).toBe(ennen + 2); expect(t.A.S().docs[PVM].sessiot).toEqual([]);
    expect(H.tmKirjausPaiva({ sessiot: [] })).toMatchObject({ tila: expect.anything() });
  });
  it('E1-lukija: pelkkä muun liikunnan päivä pitää putken, lepo ei; tyhjä sessiot-lista (poiston jälkeen) = ei mitään', () => {
    expect(H.tmKirjausOnTreeni({ sessiot: [sess('a')] })).toBe(true); expect(H.tmKirjausOnTreeni({ sessiot: [sess('a', { laji: 'lepo' })] })).toBe(false); expect(H.tmKirjausOnTreeni({ sessiot: [] })).toBe(false);
  });
});

describe('E2 · tilanne 5: seuraava pelaaja samalla puhelimella ei näe edellisen valintoja', () => {
  it('tila nollataan pelaajakohtaisesti (pid) ja uloskirjautuessa (IKKUNA_OLETUKSET)', () => {
    const t = luo(); valitse(t.A, { laji: 'toinen_laji', teksti: 'Uinti', kesto: 60 }); expect(t.A.S().teksti).toBe('Uinti');
    t.tila.pid = 'p2'; const uusi = t.A.S(); expect(uusi.pid).toBe('p2'); expect(uusi).toMatchObject({ laji: null, teksti: '', kesto: null, sivu: null }); expect(t.A.sivu()).toBe(null);
    const N = require('../lib/tm_p7_nakyma.js'); const win = { _p7Ml: { pid: 'p1', laji: 'x' } }; N.nollaaIkkuna(win); expect(win._p7Ml).toBe(null);
  });
});

describe('E2 · tilanne 6: päivä vaihtuu keskiyöllä lomakkeen ollessa auki', () => {
  it('"Tänään"-valinta tallentuu päivälle, jonka pelaaja näki; Tänään/Eilen-valinta seuraa kelloa; liian vanha päivä hylätään', async () => {
    const t = luo({ paiva: '2026-12-28' }); valitse(t.A, { milloin: 'tanaan', laji: 'pallottelu' }); t.tila.paiva = '2026-12-29';
    const html = ML.tmMlLomakeHTML({ t: (k) => k, S: t.A.S(), tanaan: '2026-12-29', leikkija: false }); expect(html).toMatch(/aria-pressed="true"[^>]*>Eilen/); expect(html).toMatch(/aria-pressed="false"[^>]*>Tänään/);
    await t.A.tallenna(); expect(Object.keys(t.db._docs)).toEqual(['seurat/s/pelaajat/p1/kirjaukset/2026-12-28']);
    const u = luo({ paiva: '2026-12-28' }); u.A.avaa('lomake', 'tanaan'); u.A.pvm('2026-12-14'); u.A.laji('lepo'); u.tila.paiva = '2026-12-29'; await u.A.tallenna(); expect(u.A.S().virhe).toBe('vanha'); expect(u.db._E.log).toEqual([]);
    const v = luo({ paiva: '2026-12-28' }); v.A.avaa('lomake', 'tanaan'); v.A.milloin('tanaan'); v.A.laji('lepo'); v.tila.paiva = '2026-12-27'; await v.A.tallenna(); expect(v.A.S().virhe).toBe('tuleva');   // kello taaksepäin (aikavyöhykkeen vaihto) → ei tulevaan päivään
  });
  it('viikkonäkymä lasketaan joka piirrolla tuoreesta päivästä (sunnuntai → maanantai vaihtaa viikon)', () => {
    expect(ML.tmMlViikko({ paiva: '2027-01-03', docs: {}, kal: [] }).ma).toBe('2026-12-28'); expect(ML.tmMlViikko({ paiva: '2027-01-04', docs: {}, kal: [] }).ma).toBe('2027-01-04');
  });
});

describe('E2 · tilanne 7: oma laji 30 merkkiä; erikoismerkit ja < > näkyvät tekstinä myös valmentajalle', () => {
  const ILKEA = '<img src=x onerror=alert(1)> & "\'';
  it('30 merkkiä menee läpi, 31. ei; HTML ei tulkita pelaajan eikä valmentajan näkymissä', () => {
    const t = ML.tmMlSessio({ pvm: PVM, laji: 'toinen_laji', teksti: ILKEA, kesto: 30, raskaus: 'kevyt' }, 'z', 't', false); expect(t.laji_teksti).toBe(ILKEA.slice(0, 30));
    const viikko = ML.tmMlViikkoHTML({ t: (k) => k, S: {}, tanaan: TANAAN, vkopv: () => 'Ma', vk: ML.tmMlViikko({ paiva: TANAAN, docs: { [PVM]: { sessiot: [Object.assign({}, t, { id: 'z' })] } }, kal: [] }) });
    expect(viikko).not.toContain('<img'); expect(viikko).toContain('&lt;img src=x onerror=alert(1)&gt;');
    const lomake = ML.tmMlLomakeHTML({ t: (k) => k, S: { pvm: PVM, laji: 'toinen_laji', teksti: ILKEA }, tanaan: TANAAN, leikkija: false }); expect(lomake).not.toContain('<img'); expect(lomake).toContain('&quot;');
  });
  it('valmentaja (Master Viestit): lib palauttaa raakatekstin, Master escapaa (_mEsc) sekä otsikon että alarivin; VP-kortti escapaa (esc)', () => {
    const e = { sessiot: [{ lahde: 'muu_liikunta', id: 'z', laji: 'toinen_laji', laji_teksti: ILKEA.slice(0, 30), kesto_min: 30 }] };
    expect(KT.tmKirjausAlarivi(e, {})).toContain('<img'); const m = teksti('TalentMaster_Master_v16.html'); expect(m).toContain('_mEsc(harjoiteRivi)'); expect(m).toContain('_mEsc(title)');
    const vp = teksti('TalentMaster_VP_v25.html'); expect(vp).toMatch(/esc\(muuNimet\.join\(', '\)\)/);
  });
});

describe('E2 · tilanne 10: lipun ollessa pois vanha näkymä täsmälleen ennallaan', () => {
  const C3 = require('../lib/tm_tanaan_c3.js');
  it('ilman liikRivi-kenttää C3-sivun linkkirivi on sama kuin ennen (Pallo joka päivä, Lisää mennyt päivä, Oma kehityskorttisi)', () => {
    const c = { t: (k) => k, esc: (x) => String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'), kieli: 'fi', nyt: new Date('2026-12-28T10:00:00'), paiva: TANAAN, nimi: 'A', streak: 0, x: { tila: 'uusi' }, frag: {}, kalenteri: [], notif: [], kuitatut: {}, vkopv: () => 'Ma' };
    const l = 'min-height:44px;display:inline-flex;align-items:center;color:var(--ink3);font-size:13px;text-decoration:none;cursor:pointer;background:none;border:0;padding:0 6px;font-family:inherit';
    const VANHA = '<div data-c3-linkit style="display:flex;flex-wrap:wrap;justify-content:center;gap:2px 14px;padding:18px 20px 22px"><button type="button" id="tKirjausBtn" style="' + l + '" onclick="_kirjaaHarjoite(\'T\',{eiNollaa:true})">'
      + C3.OLETUS.pallo_joka_paiva + ' · ' + C3.OLETUS.kirjaa_tehdyksi + '</button><a data-c3-takautuva style="' + l + '" onclick="_avaaTakautuvaModal()">' + C3.OLETUS.takautuva_linkki + '</a><a data-card data-c3-kortti style="' + l + '">' + C3.OLETUS.oma_kehityskorttisi + '</a></div></div>';
    const b = C3.tmC3HTML(c); expect(b.endsWith(VANHA)).toBe(true); expect(b).toContain('tKirjausBtn'); expect(b).toContain('data-c3-takautuva'); expect(b).not.toContain('data-ml-rivi');
    const uusi = C3.tmC3HTML(Object.assign({}, c, { liikRivi: ML.tmMlRiviHTML({ t: (k) => k }) })); expect(uusi).toContain('data-ml-rivi'); expect(uusi).not.toContain('tKirjausBtn'); expect(uusi).not.toContain('data-c3-takautuva'); expect(uusi).toContain('data-c3-kortti');
  });
  it('Pelaaja_v7: uusi näkymä kytkeytyy vain Kenttä-lipulla (_p7MlSivu) ja rivikatto pitää (≤ 7 050)', () => {
    const h = teksti('TalentMaster_Pelaaja_v7.html'); expect(h).toMatch(/function _p7MlSivu\(\) \{[^\n]*_p7KenttaKaytossa\(\)/); expect(h.split('\n').length).toBeLessThanOrEqual(7050);
    expect(h).toMatch(/liikRivi: window\.TM_MUU_LIIKUNTA \? _p7MlL\(\)\.rivi\(\) : ''/);   // rA1Kentta = vain lipun takana; rA1() ei tunne rivi-lohkoa
    const ra1 = h.slice(h.indexOf('\nfunction rA1() {'), h.indexOf('\nfunction rA1Kentta()')); expect(ra1).not.toContain('_p7Ml'); expect(ra1).not.toContain('liikRivi');
  });
});


describe('E2 korjauskierros · selaus aiempiin viikkoihin', () => {
  const ILM = (a, b, id, tyyppi) => ({ id: id || 'e', tyyppi: tyyppi || 'harjoitus', alkaa: a, paattyy: b });
  it('maanantai + eilinen (sunnuntain) merkintä: kuluvalla viikolla ei näy, edellisellä viikolla näkyy ja on poistettavissa; vanhin viikko = −2, ei tulevia', () => {
    const TANAAN2 = '2027-01-04', docs = { '2027-01-03': { sessiot: [Object.assign(sess('y', { laji: 'pihapelit', pvm: '2027-01-03' }))] } };
    const nyt = ML.tmMlViikko({ paiva: TANAAN2, siirto: 0, docs, kal: [] }), ed = ML.tmMlViikko({ paiva: TANAAN2, siirto: -1, docs, kal: [] });
    expect(nyt.paivat.every((p) => p.rivit.length === 0)).toBe(true); expect(ed.ma).toBe('2026-12-28'); expect(ed.paivat[6]).toMatchObject({ iso: '2027-01-03' }); expect(ed.paivat[6].rivit[0]).toMatchObject({ tyyppi: 'muu', laji: 'pihapelit', poistettava: true, id: 'y' });
    expect(ML.tmMlMinSiirto(TANAAN2)).toBe(-2); expect(ML.tmMlMinSiirto('2026-12-27')).toBe(-2); expect(ML.tmMlMinSiirto('2026-12-30')).toBe(-2);
    expect(ML.tmMlViikko({ paiva: TANAAN2, siirto: +3, docs: {}, kal: [] }).siirto).toBe(0);   // ei tulevia viikkoja
    for (const t of ['2026-12-21', '2026-12-27', '2027-01-04', '2027-03-10']) { const m = ML.tmMlMinSiirto(t), v = ML.tmMlViikko({ paiva: t, siirto: m, docs: {}, kal: [] }); expect(v.ma <= ML.tmMlSiirra(t, -14), t).toBe(true); expect(v.su >= ML.tmMlSiirra(t, -14), t).toBe(true); }   // vanhimman viikon sisällä on 14 päivän takaraja
    expect(ML.tmMlSiirtoPaivalle(TANAAN2, '2027-01-03')).toBe(-1); expect(ML.tmMlSiirtoPaivalle(TANAAN2, '2027-01-04')).toBe(0);
  });
  it('vuodenvaihde: viikkonumero 53 → 1 ja 52 → 53; "Tänään" korostetaan vain kuluvalla viikolla; nuolet: ← ei käytössä vanhimmalla, → ei käytössä kuluvalla; aria-labelit', () => {
    expect(ML.tmMlViikko({ paiva: '2027-01-04', siirto: -1, docs: {}, kal: [] }).vk).toBe(53); expect(ML.tmMlViikko({ paiva: '2027-01-04', siirto: 0, docs: {}, kal: [] }).vk).toBe(1); expect(ML.tmMlViikko({ paiva: '2027-01-04', siirto: -2, docs: {}, kal: [] }).vk).toBe(52);
    expect(ML.tmMlViikko({ paiva: '2027-01-04', siirto: -1, docs: {}, kal: [] }).paivat[0].iso).toBe('2026-12-28');
    const html = (siirto) => ML.tmMlViikkoHTML({ t: (k) => k, S: {}, tanaan: '2027-01-04', vkopv: () => 'Ma', minSiirto: -2, vk: ML.tmMlViikko({ paiva: '2027-01-04', siirto, docs: {}, kal: [] }) });
    const h0 = html(0), h1 = html(-1), h2 = html(-2);
    expect(h0).toContain('Viikko 1 ·'); expect(h1).toContain('Viikko 53 ·'); expect(h0).toMatch(/data-ml-vk="1" disabled/); expect(h0).not.toMatch(/data-ml-vk="-1" disabled/); expect(h2).toMatch(/data-ml-vk="-1" disabled/); expect(h1).not.toMatch(/disabled/);
    expect(h0).toContain('aria-label="Edellinen viikko"'); expect(h0).toContain('aria-label="Seuraava viikko"'); expect(h0).toContain('width:44px;height:44px');
    expect(h0).toContain('color:var(--teal-d)'); expect(h1).not.toContain('color:var(--teal-d)');   // vain kuluvalla viikolla tämän päivän korostus
  });
  it('aiempien viikkojen joukkueen tapahtumat: raakalista (päättyneet) näkyy; yli −7 pv vanhat viikot saavat maininnan (kalOsittain), tuoreet eivät', () => {
    const kal = [ILM('2026-12-30T17:00:00', '2026-12-30T18:30:00', 'a'), ILM('2026-12-30T17:00:00', '2026-12-30T18:30:00', 'a')];   // sama id kahdesti (koostettu + raaka) → yksi
    const v = ML.tmMlViikko({ paiva: '2027-01-04', siirto: -1, docs: {}, kal, nyt: new Date('2027-01-04T10:00:00') }); expect(v.paivat[2].rivit).toHaveLength(1); expect(v.paivat[2].rivit[0]).toMatchObject({ tyyppi: 'joukkue', min: 90, tulossa: false });
    expect(v.kalOsittain).toBe(false); expect(ML.tmMlViikko({ paiva: '2027-01-04', siirto: -1, docs: {}, kal: [] }).kalOsittain).toBe(false); expect(ML.tmMlViikko({ paiva: '2027-01-06', siirto: -1, docs: {}, kal: [] }).kalOsittain).toBe(true);
    expect(ML.tmMlViikko({ paiva: '2027-01-04', siirto: -2, docs: {}, kal: [] }).kalOsittain).toBe(true);
    const h = ML.tmMlViikkoHTML({ t: (k) => k, S: {}, tanaan: '2027-01-06', vkopv: () => 'Ma', minSiirto: -2, vk: ML.tmMlViikko({ paiva: '2027-01-06', siirto: -1, docs: {}, kal: [] }) }); expect(h).toContain('data-ml-kal-osittain'); expect(h).toContain('Joukkueen tapahtumat näkyvät tältä viikolta vain osittain.');
  });
  it('valmentajan kirjaus = Joukkue-rivi, ei Oma treeni; kalenterin tapahtuman kanssa samana päivänä vain yksi Joukkue-rivi; pelaajan oma treeni näkyy silti', () => {
    const P = '2026-12-29', treeni = { tyyppi: 'treeni', lahde: 'valmentaja', kesto_min: 90, sessiot: [{ sk: 'valmentaja:1', lahde: 'valmentaja', tyyppi: 'T', kesto_min: 90 }] };
    const ilman = ML.tmMlViikko({ paiva: P, docs: { [P]: treeni }, kal: [] }).paivat[1].rivit; expect(ilman.map((r) => r.tyyppi)).toEqual(['joukkue']); expect(ilman[0].min).toBe(90);
    const kalenterilla = ML.tmMlViikko({ paiva: P, docs: { [P]: treeni }, kal: [ILM('2026-12-29T17:00:00', '2026-12-29T18:30:00')], nyt: new Date('2026-12-29T10:00:00') }).paivat[1].rivit; expect(kalenterilla.map((r) => r.tyyppi)).toEqual(['joukkue']); expect(kalenterilla[0].tulossa).toBe(true);
    const pelaajaJoukkue = { tyyppi: 'joukkue', lahde: 'pelaaja', kesto_min: 75, sessiot: [{ sk: 'pelaaja:1', lahde: 'pelaaja', tyyppi: 'joukkue', kesto_min: 75 }] };
    expect(ML.tmMlViikko({ paiva: P, docs: { [P]: pelaajaJoukkue }, kal: [] }).paivat[1].rivit.map((r) => r.tyyppi)).toEqual(['joukkue']);
    expect(ML.tmMlViikko({ paiva: P, docs: { [P]: pelaajaJoukkue }, kal: [ILM('2026-12-29T17:00:00', '2026-12-29T18:30:00')] }).paivat[1].rivit.map((r) => r.tyyppi)).toEqual(['joukkue']);
    const kumpikin = { sessiot: [{ sk: 'valmentaja:1', lahde: 'valmentaja', tyyppi: 'T', kesto_min: 90 }, { sk: 'pelaaja:2', lahde: 'pelaaja', tyyppi: 'D', kesto_min: 20, harjoite_nimi: 'Vastaanota' }] };
    expect(ML.tmMlViikko({ paiva: P, docs: { [P]: kumpikin }, kal: [ILM('2026-12-29T17:00:00', '2026-12-29T18:30:00')] }).paivat[1].rivit.map((r) => r.tyyppi)).toEqual(['joukkue', 'oma']);
    expect(ML.tmMlViikko({ paiva: P, docs: { [P]: kumpikin }, kal: [] }).paivat[1].rivit.map((r) => r.tyyppi)).toEqual(['joukkue', 'oma']);
    expect(ML.tmMlViikko({ paiva: P, docs: { [P]: { tyyppi: 'D', tehty: true, lahde: 'pelaaja', kesto_min: 20 } }, kal: [] }).paivat[1].rivit.map((r) => r.tyyppi)).toEqual(['oma']);   // vanha pelaajan kirjaus ennallaan
  });
  it('muun liikunnan kesto 90 näkyy viikossa "90+ min" (kuten lomakkeessa); muiden rivien minuutit sellaisinaan', () => {
    const docs = { '2026-12-29': { sessiot: [{ lahde: 'muu_liikunta', id: 'a', laji: 'juoksu_pyora', kesto_min: 90 }, { lahde: 'pelaaja', tyyppi: 'D', kesto_min: 90, harjoite_nimi: 'X' }] } };
    const h = ML.tmMlViikkoHTML({ t: (k) => k, S: {}, tanaan: '2026-12-29', vkopv: () => 'Ti', minSiirto: -2, vk: ML.tmMlViikko({ paiva: '2026-12-29', docs, kal: [] }) });
    expect(h).toContain('90+ min'); expect((h.match(/>90 min</g) || []).length).toBe(1);
  });
  it('lomakkeelta tallennus viikkonäkymästä aiemmalle viikolle → palataan sille viikolle; Tänäänistä avattu viikko alkaa kuluvasta', async () => {
    const t = luo({ paiva: '2027-01-04' }); t.A.avaa('viikko', 'mina'); t.A.vk(-1); expect(t.A.S().vkSiirto).toBe(-1); t.A.vk(-1); t.A.vk(-1); expect(t.A.S().vkSiirto).toBe(-2); t.A.vk(1); t.A.vk(1); t.A.vk(1); expect(t.A.S().vkSiirto).toBe(0);
    t.A.vk(-1); t.A.avaa('lomake', 'mina'); t.A.pvm('2026-12-21'); t.A.laji('lepo'); await t.A.tallenna(); expect(t.A.sivu()).toBe('viikko'); expect(t.A.S().vkSiirto).toBe(-2); expect(Object.keys(t.db._docs)).toEqual(['seurat/s/pelaajat/p1/kirjaukset/2026-12-21']);
    t.A.takaisin(); t.A.avaa('viikko', 'mina'); expect(t.A.S().vkSiirto).toBe(0);
  });
});

describe('E2 · tekstit (sv-erät 117 + 121 + 122, en)', () => {
  it('palautus = tarkistettu tiedosto (sha); 27 + 26 riviä', () => {
    const sha = (f) => createHash('sha256').update(teksti(f)).digest('hex');
    expect(sha('docs/i18n/sv_kaannoserae_117_palautus.json')).toBe('6c8061e39964693c884166316aae63e9dc03254333d5b8467fe2727d80cc646e'); expect(sha('docs/i18n/sv_kaannoserae_121_palautus.json')).toBe('319ae2448027fbf2161bbececd7a4fe0c71d94d193d39caa5c446110aa054e16'); expect(sha('docs/i18n/sv_kaannoserae_122_palautus.json')).toBe('4a8f27289b0aee7072f50739128212bd47a28ea8035b93826e2fb023f8da6d7e'); expect(Object.keys(era('122'))).toEqual(['viikko.kal_osittain']);
    expect(Object.keys(era('117'))).toHaveLength(27); expect(Object.keys(era('121'))).toHaveLength(26);
  });
  it('koodin fi/sv = palautus merkki merkiltä (pelaaja-ryhmä tm_lang*), en on olemassa; idempotentti', () => {
    const L = (f) => { const sb = { module: { exports: {} }, console, window: undefined, localStorage: undefined, navigator: undefined }; require('vm').createContext(sb); require('vm').runInContext(teksti(f) + '\n;this.__x = TM_LANG;', sb); return sb.__x; };
    const lang = require('../scripts/lang_lahde.cjs').lue(new URL('..', import.meta.url).pathname), t = (() => { const sb = { module: { exports: {} }, console, window: undefined, localStorage: undefined, navigator: undefined }; require('vm').createContext(sb); require('vm').runInContext(lang + '\n;this.__x = TM_LANG;', sb); return sb.__x; })(); void L;
    let n = 0; for (const [e, rivit] of [['117', era('117')], ['121', era('121')], ['122', era('122')]]) for (const [k, r] of Object.entries(rivit)) { if (k === 'tan.nayta_ohje') continue; const a = V.avain(k); expect(t.fi.pelaaja[a], k).toBe(r.fi); expect(t.sv.pelaaja[a], k).toBe(r.sv); expect(typeof t.en.pelaaja[a], k).toBe('string'); n++; }
    expect(n).toBe(53); const x = V.vie({ kirjoita: false }); expect(x.virheet).toEqual([]); expect(x.lisatty).toBe(0); expect(x.ohitettu).toHaveLength(53);
    const O = ML.OLETUS; for (const a of Object.keys(O)) { expect(t.fi.pelaaja[a], a).toBe(O[a]); }   // kal_osittain = erä 122, sv odottaa PM:ää (vain lib-oletus)   // lib-oletus = fi-teksti (ei ristiriitaa)
  });
  it('Master + VP: lajien ja "Muu liikunta"/"Lepopäivä" sv = palautus 117 merkki merkiltä', () => {
    const r = era('117'), M = require('../lib/tm_master_i18n.js'), VP = require('../lib/tm_vp_i18n.js'), m = (M.TM_MASTER_I18N || M).sv, v = (VP.TM_VP_I18N || VP).sv;
    for (const k of ['liik.pallottelu', 'liik.pihapelit', 'liik.toinen_laji', 'liik.juoksu', 'liik.lihaskunto', 'liik.lepo', 'viikko.muu']) { expect(m[r[k].fi], k).toBe(r[k].sv); if (k !== 'liik.lepo') expect(v[r[k].fi], k).toBe(r[k].sv); }
  });
});

describe('E2 · valmentajan lepo (#1426 katselmointi): yksi Lepopäivä-rivi, treeni voittaa', () => {
  const ISO = '2026-12-30', I = 2;   // keskiviikko, viikon indeksi 2
  const VL_SESS = { sk: 'valmentaja', lahde: 'valmentaja', tyyppi: 'lepo' }, VL_YLA = { tyyppi: 'lepo', lahde: 'valmentaja' };
  const MUODOT = { 'sessio': (sess) => ({ tyyppi: 'lepo', lahde: 'valmentaja', sessiot: [VL_SESS].concat(sess) }), 'ylätaso (vanha)': (sess) => ({ tyyppi: 'lepo', lahde: 'valmentaja', sessiot: sess }) };
  const KAL = [{ id: 'k1', tyyppi: 'harjoitus', alkaa: ISO + 'T18:00:00', paattyy: ISO + 'T19:00:00' }];
  const rivit = (d, kal) => ML.tmMlViikko({ paiva: ISO, docs: { [ISO]: d }, kal: kal || [], nyt: new Date(ISO + 'T08:00:00') }).paivat[I].rivit;
  const lisat = { 'ei muuta': { sess: [], kal: [], odota: ['lepo'], poisto: false },
    'oma treeni': { sess: [{ lahde: 'pelaaja', harjoite_nimi: 'Vastaanota', kesto_min: 20 }], kal: [], odota: ['oma'] },
    'muu liikunta': { sess: [{ lahde: 'muu_liikunta', id: 'm', laji: 'juoksu', kesto_min: 30 }], kal: [], odota: ['muu'] },
    'pelaajan oma lepo': { sess: [{ lahde: 'muu_liikunta', id: 'l', laji: 'lepo' }], kal: [], odota: ['lepo'], poisto: true },
    'kalenterin tapahtuma': { sess: [], kal: KAL, odota: ['joukkue'] },
    'valmentajan joukkuekirjaus': { sess: [{ lahde: 'valmentaja', tyyppi: 'joukkue', kesto_min: 60 }], kal: [], odota: ['joukkue'] } };
  for (const [muoto, mk] of Object.entries(MUODOT)) for (const [nimi, l] of Object.entries(lisat)) {
    it(muoto + ' + ' + nimi, () => {
      const r = rivit(Object.assign(mk(l.sess), muoto === 'sessio' ? {} : {}), l.kal);
      expect(r.map((x) => x.tyyppi)).toEqual(l.odota); expect(r.some((x) => x.nimi === 'joukkueharjoitus') && l.odota[0] !== 'joukkue').toBe(false);
      if ('poisto' in l) expect(r.map((x) => x.poistettava === true)).toEqual([l.poisto]);
    });
  }
  it('pelkkä valmentajan lepo ei ole Joukkueharjoitus eikä poistettava (sessio + ylätaso)', () => {
    for (const d of [{ sessiot: [VL_SESS] }, Object.assign({}, VL_YLA, { sessiot: [VL_SESS] }), Object.assign({}, VL_YLA)]) { const r = rivit(d); expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ tyyppi: 'lepo', min: 0 }); expect(r[0].poistettava).toBeUndefined(); expect(r[0].id).toBeUndefined(); }
  });
  it('takautuva oma lepo / treeni voittaa valmentajan levon', () => {
    expect(rivit({ sessiot: [VL_SESS], takautuva: { tyyppi: 'muu_urheilu', kesto_min: 40 } }).map((x) => x.tyyppi)).toEqual(['muu']);
    expect(rivit({ sessiot: [VL_SESS], takautuva: { tyyppi: 'D', kesto_min: 40 } }).map((x) => x.tyyppi)).toEqual(['oma']);
  });
  it('kaksi valmentajan lepoa samana päivänä → yksi rivi', () => { expect(rivit({ sessiot: [VL_SESS, VL_SESS] })).toHaveLength(1); });
  it('valmentajan joukkuekirjaus ja pelaajan lepo ilman valmentajan lepoa toimivat kuten ennen', () => {
    expect(rivit({ sessiot: [{ lahde: 'valmentaja', tyyppi: 'joukkue', kesto_min: 60 }] }).map((x) => x.tyyppi)).toEqual(['joukkue']);
    expect(rivit({ sessiot: [{ lahde: 'muu_liikunta', id: 'l', laji: 'lepo' }] })[0]).toMatchObject({ tyyppi: 'lepo', poistettava: true, id: 'l' });
  });
});

describe('E2 · kalenterin peruttu/poistettu: id nähdyksi ennen tarkistusta (tuorein ensin)', () => {
  const ISO = '2026-12-30', vanha = { id: 'x', tyyppi: 'harjoitus', alkaa: ISO + 'T18:00:00', paattyy: ISO + 'T19:00:00' };
  const kal = (lista) => ML.tmMlViikko({ paiva: ISO, docs: {}, kal: lista, nyt: new Date(ISO + 'T08:00:00') }).paivat[2].rivit.length;
  it.each([['peruttu', { tila: 'peruttu' }], ['peruutettu', { tila: 'peruutettu' }], ['poistettu', { poistettu: true }]])('%s tuoreempi ensin + vanha versio samalla id:llä → ei riviä', (_n, lisa) => {
    const uusi = Object.assign({}, vanha, lisa);
    expect(kal([uusi, vanha])).toBe(0); expect(kal([uusi])).toBe(0); expect(kal([vanha])).toBe(1);
  });
  it('tuorein ensin ratkaisee myös toiseen suuntaan: voimassa oleva ensin, peruttu vanha perässä → näkyy kerran', () => {
    expect(kal([vanha, Object.assign({}, vanha, { tila: 'peruttu' })])).toBe(1); expect(kal([vanha, vanha])).toBe(1);
  });
  it('eri id:t eivät vaikuta toisiinsa; id:tön peruttu ei estä muita', () => {
    expect(kal([Object.assign({}, vanha, { tila: 'peruttu' }), Object.assign({}, vanha, { id: 'y' })])).toBe(1);
    expect(kal([{ tyyppi: 'harjoitus', tila: 'peruttu', alkaa: ISO + 'T18:00:00' }, Object.assign({}, vanha, { id: 'y' })])).toBe(1);
  });
  it('tmKalenteriKoosta säilyttää saman id:n järjestyksen (vakaa lajittelu) → tuorein ensin pysyy ensin', () => {
    const K = require('../lib/tm_kalenteri_ilmoitus.js'), uusi = Object.assign({}, vanha, { tila: 'peruttu' });
    const out = K.tmKalenteriKoosta({ tapahtumat: [uusi, vanha] }, new Date(ISO + 'T08:00:00')); expect(out.map((e) => e.tila)).toEqual(['peruttu', undefined]);
  });
});
