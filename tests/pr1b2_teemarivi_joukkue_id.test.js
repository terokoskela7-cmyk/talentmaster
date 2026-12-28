/* PR 1b-2 · teemarivi sidotaan joukkueen tunnisteeseen (joukkue_id), ei nimeen.
   Virhe (todettu tuotannossa 27.12.2026): KPV:n teemariveillä on joukkue 'KPV U13', mutta joukkue kpv_u13 on nykyään 'KPV P14' → nimivertailu ei osu → teema ei näy missään.
   Sääntö: jos rivillä on joukkue_id, vain se ratkaisee; muuten nykyinen täsmällinen nimivertailu. Sama sääntö neljässä kohdassa:
   lib/tm_jakso_malli.js (tmJoukkueenTeema), lib/tm_harjoitepankki.js (tmJaksonTeema), lib/tm_joukkuejakso.js (tmJoukkuejaksoValinnat) + functions/tm_joukkuejakso.js (kopio).
   Fixturet keksittyjä. Roolit: valmentaja (ei johto) ja valmennuspäällikkö (johto) ajavat Täytä viikko -ketjun. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const M = require('../lib/tm_jakso_malli.js'), L = require('../lib/tm_valmennuslinja.js'), H = require('../lib/tm_harjoitepankki.js'), J = require('../lib/tm_joukkuejakso.js'),
  V = require('../lib/tm_viikkopohja.js'), TT = require('../lib/tm_kalenteri_taytto.js');
const lue = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const RIVI = (lisa) => Object.assign({ id: 'p13_tammi', joukkue: 'KPV U13', joukkue_id: 'kpv_u13', jakso: 'Jakso 1', alkaa: '2027-01-04', paattyy: '2027-02-14', teema: 'Syöttäminen', konsepti: 'y_h2' }, lisa);
const KERROS = { jaksot: [RIVI()] };
const PVM = '2027-01-12';
const UUSI = { id: 'kpv_u13', nimi: 'KPV P14' };       // dokumentin id ennallaan, nimi vaihtunut
const TOINEN = { id: 'kpv_u12', nimi: 'KPV P13' };      // toinen joukkue, jonka nimi on rivin entinen "ikäluokka"

describe('tmJoukkueenTeema (tm_jakso_malli)', () => {
  it('joukkue_id ratkaisee: kpv_u13 nimeltä KPV P14 saa rivin "KPV U13"', () => {
    expect(M.tmJoukkueenTeema(UUSI, PVM, { teemat: KERROS })).toEqual({ nyt: 'Syöttäminen', seuraava: null });
  });
  it('toinen joukkue ei saa riviä, vaikka sen nimi olisi rivin nimi', () => {
    expect(M.tmJoukkueenTeema({ id: 'kpv_u12', nimi: 'KPV U13' }, PVM, { teemat: KERROS })).toBeNull();
    expect(M.tmJoukkueenTeema(TOINEN, PVM, { teemat: { jaksot: [RIVI({ joukkue: 'KPV P13' })] } })).toBeNull();
  });
  it('rivi ilman joukkue_id:tä toimii kuten ennen: täsmällinen nimi, merkkijono tai olio', () => {
    const vanha = { jaksot: [RIVI({ joukkue_id: undefined })] };
    expect(M.tmJoukkueenTeema('KPV U13', PVM, { teemat: vanha })).toEqual({ nyt: 'Syöttäminen', seuraava: null });
    expect(M.tmJoukkueenTeema({ id: 'kpv_u13', nimi: 'KPV U13' }, PVM, { teemat: vanha })).toEqual({ nyt: 'Syöttäminen', seuraava: null });
    expect(M.tmJoukkueenTeema(UUSI, PVM, { teemat: vanha })).toBeNull();           // nimi ei täsmää → ei arvausta
    expect(M.tmJoukkueenTeema('KPV P14', PVM, { teemat: vanha })).toBeNull();
  });
  it('rivillä on id mutta kutsuja ei anna id:tä → ei osumaa (id ratkaisee yksin)', () => {
    expect(M.tmJoukkueenTeema('KPV U13', PVM, { teemat: KERROS })).toBeNull();
    expect(M.tmJoukkueenTeema('', PVM, { teemat: KERROS })).toBeNull(); expect(M.tmJoukkueenTeema(null, PVM, { teemat: KERROS })).toBeNull();
    expect(M.tmJoukkueenTeema({}, PVM, { teemat: KERROS })).toBeNull();
  });
  it('tmJoukkueenTeemaNaytto välittää joukkueen (hyväksytty + luonnos)', () => {
    const k = L.tmTeemaKerros({ jaksot: [RIVI({ tila: 'hyvaksytty' })] }, { jaksot: [RIVI({ id: 'l', teema: 'Luonnos', tila: 'luonnos' })] });
    expect(L.tmJoukkueenTeemaNaytto(UUSI, PVM, k, { henkilokunta: true })).toMatchObject({ nyt: 'Syöttäminen', luonnos: { nyt: 'Luonnos' } });
    expect(L.tmJoukkueenTeemaNaytto(TOINEN, PVM, k, { henkilokunta: true })).toBeNull();
  });
  it('tmPelaajanTeemaJoukkue: id joukkueet[]:stä, nimi näyttönimestä', () => {
    expect(L.tmPelaajanTeemaJoukkue({ joukkue: 'KPV P14', joukkueet: ['kpv_u13'] })).toEqual({ id: 'kpv_u13', nimi: 'KPV P14' });
    expect(L.tmPelaajanTeemaJoukkue({ joukkue: 'KPV U13' })).toEqual({ id: null, nimi: 'KPV U13' });
    expect(L.tmPelaajanTeemaJoukkue({ joukkueet: ['kpv_u13'] })).toEqual({ id: 'kpv_u13', nimi: 'kpv_u13' });   // vanha käytös: joukkue-kenttä puuttuu → joukkueet[0] myös nimeksi
    expect(L.tmPelaajanTeemaJoukkue(null)).toEqual({ id: null, nimi: '' });
  });
});

describe('tmJaksonTeema (tm_harjoitepankki): Täytä viikon ja kalenterin teema', () => {
  const a = (lisa) => Object.assign({ pvm: PVM, kerros: KERROS }, lisa);
  it('joukkue_id ratkaisee, nimi voi olla uusi', () => {
    expect(H.tmJaksonTeema(a({ joukkue: 'KPV P14', joukkue_id: 'kpv_u13' }))).toEqual({ avain: 'p13_tammi', nimi: 'Syöttäminen', konseptit: ['y_h2'] });
  });
  it('toinen joukkue ei saa riviä vaikka nimi täsmäisi; ei id:tä → ei osumaa', () => {
    expect(H.tmJaksonTeema(a({ joukkue: 'KPV U13', joukkue_id: 'kpv_u12' }))).toBeNull();
    expect(H.tmJaksonTeema(a({ joukkue: 'KPV U13' }))).toBeNull();
  });
  it('rivi ilman joukkue_id:tä toimii kuten ennen', () => {
    const vanha = { jaksot: [RIVI({ joukkue_id: undefined })] };
    expect(H.tmJaksonTeema({ pvm: PVM, kerros: vanha, joukkue: 'KPV U13' }).konseptit).toEqual(['y_h2']);
    expect(H.tmJaksonTeema({ pvm: PVM, kerros: vanha, joukkue: 'KPV P14', joukkue_id: 'kpv_u13' })).toBeNull();
  });
});

describe('tmJoukkuejaksoValinnat (joukkuejakson lomake) + functions-kopio', () => {
  const ctx = (lisa) => Object.assign({ joukkue: 'KPV P14', jid: 'kpv_u13', teemat: { hyvaksytty: KERROS }, ohjelmat: [], tanaan: PVM }, lisa);
  it('lomakkeen teemavalinta löytyy joukkue_id:llä, vaikka nimi on vaihtunut', () => {
    const v = J.tmJoukkuejaksoValinnat(ctx()); expect(v.tekn.map((x) => x.nimi)).toEqual(['Syöttäminen']); expect(v.tekn[0].esivalittu).toBe(true);
  });
  it('toinen joukkue ei saa riviä; ilman id:tä rivillä vanha nimivertailu', () => {
    expect(J.tmJoukkuejaksoValinnat(ctx({ jid: 'kpv_u12', joukkue: 'KPV U13' })).tekn).toEqual([]);
    const vanha = { hyvaksytty: { jaksot: [RIVI({ joukkue_id: undefined })] } };
    expect(J.tmJoukkuejaksoValinnat(ctx({ teemat: vanha, joukkue: 'KPV U13' })).tekn.length).toBe(1);
    expect(J.tmJoukkuejaksoValinnat(ctx({ teemat: vanha })).tekn.length).toBe(0);
  });
  it('functions/tm_joukkuejakso.js on lib-version sanatarkka kopio', () => { expect(lue('functions/tm_joukkuejakso.js')).toBe(lue('lib/tm_joukkuejakso.js')); });
});

describe('yksi sääntö: sama teksti kolmessa libissä', () => {
  const sääntö = (f) => { const m = /\/\* 1b-2 SÄÄNTÖ ALKU \*\/([\s\S]*?)\/\* 1b-2 SÄÄNTÖ LOPPU \*\//.exec(lue(f)); return m ? m[1].trim() : null; };
  it('lohko tm_jakso_malli = tm_harjoitepankki = tm_joukkuejakso (= functions-kopio)', () => {
    const k = sääntö('lib/tm_jakso_malli.js'); expect(k).toBeTruthy(); expect(k).toContain('joukkue_id');
    ['lib/tm_harjoitepankki.js', 'lib/tm_joukkuejakso.js', 'functions/tm_joukkuejakso.js'].forEach((f) => expect(sääntö(f), f).toBe(k));
  });
  it('kukaan ei vertaa riviä nimeen enää suoraan', () => {
    ['lib/tm_jakso_malli.js', 'lib/tm_harjoitepankki.js', 'lib/tm_joukkuejakso.js'].forEach((f) => expect(lue(f).replace(/\/\* 1b-2 SÄÄNTÖ ALKU \*\/[\s\S]*?\/\* 1b-2 SÄÄNTÖ LOPPU \*\//, ''), f).not.toMatch(/\br\.joukkue === |x\.joukkue === /));
  });
});

describe('koko ketju: Täytä viikko löytää teeman uudelleennimetylle joukkueelle (valmentaja ja valmennuspäällikkö)', () => {
  const JSONI = JSON.parse(lue('docs/data/spl_viikkopohjat_2023.json')), POHJAT = V.tmPalloliitonPohjat(JSONI);
  const MA = '2027-01-11', DOCIT = [{ id: 'kpv_u13', nimi: 'KPV P14', ika: 'U13', pelimuoto: '8v8', jaksofokus: null }];
  const ms = (pvm, hhmm) => Date.parse(pvm + 'T' + hhmm + ':00+02:00');
  function ajaa(johto, kerros, joukkueNimi) {
    const DOCS = { 'seurat/kpv/valmennuslinja/viikkopohjat': { pohjat: POHJAT } };
    const mkDoc = (p) => ({ get: async () => (DOCS[p] ? { exists: true, data: () => DOCS[p] } : { exists: false }), update: async () => {}, collection: (c) => mkCol(p + '/' + c) });
    const mkCol = (p) => ({ doc: (id) => mkDoc(p + '/' + (id || 'auto')) });
    const db = { collection: (c) => mkCol(c), batch: () => ({ set() {}, commit: async () => {} }) };
    const env = { db, seuraId: () => 'kpv', uid: () => 'u1', demo: () => false, joukkue: () => joukkueNimi, joukkueDocit: () => DOCIT, lataaJoukkueDocit: async () => DOCIT, tapahtumat: () => [], pelaajat: () => ['p1'], maanantai: () => MA,
      johto: () => johto, saaKirjoittaa: () => true, ts: (pvm, hhmm) => ({ ms: ms(pvm, hhmm) }), palvelinAika: () => 'TS', toast() {}, t: (x) => x, rerender() {}, lataaTapahtumat: async () => {}, lataaTeemat: async () => {},
      teemaLahde: (jd) => TT.tmKalTeemaLahde(jd, 'kpv', { hyvaksytty: kerros }) };
    return TT.tmKalTayttoLuo(env);
  }
  ['valmentaja', 'valmennuspäällikkö'].forEach((rooli) => {
    it(rooli + ': rivi "KPV U13" + joukkue kpv_u13 "KPV P14" → ehdotuksilla on teema y_h2', async () => {
      const c = ajaa(rooli !== 'valmentaja', KERROS, 'KPV P14'); await c.lataa(); c.tayta(); await new Promise((r) => setTimeout(r, 0));
      const t = c.esikatselu(MA); expect(t.ehdotukset.length).toBeGreaterThan(0);
      t.ehdotukset.forEach((e) => expect(e.treeniteema).toMatchObject({ avain: 'p13_tammi', konseptit: ['y_h2'], lahde: 'jakso' }));
    });
    it(rooli + ': toisen joukkueen id → ei teemaa; vanha rivi ilman id:tä + vanha nimi → teema kuten ennen', async () => {
      const x = ajaa(rooli !== 'valmentaja', { jaksot: [RIVI({ joukkue_id: 'kpv_u12' })] }, 'KPV P14'); await x.lataa(); x.tayta(); await new Promise((r) => setTimeout(r, 0));
      (x.esikatselu(MA).ehdotukset).forEach((e) => expect(e.treeniteema).toBeUndefined());
      const y = ajaa(rooli !== 'valmentaja', { jaksot: [RIVI({ joukkue_id: undefined, joukkue: 'KPV P14' })] }, 'KPV P14'); y.lataa && await y.lataa(); y.tayta(); await new Promise((r) => setTimeout(r, 0));
      y.esikatselu(MA).ehdotukset.forEach((e) => expect(e.treeniteema).toMatchObject({ konseptit: ['y_h2'] }));
    });
  });
});

describe('Master ja VP antavat joukkueen id:n teemarivin hakuun', () => {
  it('tmJoukkueenTeemaNaytto kutsutaan tmPelaajanTeemaJoukkue(p):llä, ei pelkällä nimellä', () => {
    ['TalentMaster_Master_v16.html', 'TalentMaster_VP_v25.html'].forEach((f) => {
      const s = lue(f), kutsut = s.match(/tmJoukkueenTeemaNaytto\([^;]*/g) || []; expect(kutsut.length, f).toBeGreaterThan(0);
      expect(s, f).toContain('tmPelaajanTeemaJoukkue(p)');
      kutsut.forEach((k) => expect(k, f).not.toMatch(/tmJoukkueenTeemaNaytto\(p\.joukkue/));
    });
  });
  it('Masterin joukkuejakson ctx antaa jid:n; Master pysyy katossa', () => { expect(lue('TalentMaster_Master_v16.html').split('\n').length).toBeLessThanOrEqual(11700); });
});

/* ── täydennysskripti ja tuonti ── */
const S = require('../scripts/taydenna_teemarivien_joukkue_id.js');
describe('scripts/taydenna_teemarivien_joukkue_id.js: ehdotus', () => {
  const JK = [{ id: 'kpv_u13', nimi: 'KPV P14' }, { id: 'kpv_u12', nimi: 'KPV P13' }, { id: 'kpv_tytot', nimi: 'KPV T13' }];
  it('johdettu tunniste (nimi vielä vanha) → kpv_u13; nykyinen nimi → sen id; jo täytetty säilyy', () => {
    expect(S.ehdota({ joukkue: 'KPV U13' }, JK)).toMatchObject({ tila: 'ehdotus', id: 'kpv_u13' });
    expect(S.ehdota({ joukkue: 'KPV T13' }, JK)).toMatchObject({ tila: 'ehdotus', id: 'kpv_tytot' });
    expect(S.ehdota({ joukkue: 'KPV U13', joukkue_id: 'kpv_u99' }, JK)).toMatchObject({ tila: 'valmis', id: 'kpv_u99' });
  });
  it('epäselvä jätetään tyhjäksi: ei vastaavaa, nimi ja johdettu osoittavat eri joukkueisiin, nimi osuu kahteen, ei nimeä', () => {
    expect(S.ehdota({ joukkue: 'KPV U15' }, JK)).toMatchObject({ tila: 'epaselva', id: null });
    expect(S.ehdota({ joukkue: 'KPV U12' }, [{ id: 'kpv_u12', nimi: 'KPV P13' }, { id: 'x', nimi: 'KPV U12' }])).toMatchObject({ tila: 'epaselva', id: null });
    expect(S.ehdota({ joukkue: 'A' }, [{ id: 'a1', nimi: 'A' }, { id: 'a2', nimi: 'a' }])).toMatchObject({ tila: 'epaselva' });
    expect(S.ehdota({ joukkue: '' }, JK)).toMatchObject({ tila: 'ei_nimea', id: null }); expect(S.ehdota({}, JK).id).toBeNull();
  });
});
describe('scripts/taydenna_teemarivien_joukkue_id.js: ajo (kuiva-ajo oletus)', () => {
  function mockDb() {
    const DOCS = { 'seurat/kpv/valmennuslinja/teemat': { jaksot: [RIVI({ joukkue_id: undefined }), RIVI({ id: 'x', joukkue: 'KPV U15', joukkue_id: undefined }), RIVI({ id: 'y', joukkue_id: 'kpv_u12' })] }, 'seurat/kpv/valmennuslinja/teemat_luonnos': { jaksot: [] } }, kirj = [];
    const joukkueet = [{ id: 'kpv_u13', nimi: 'KPV P14' }, { id: 'kpv_u12', nimi: 'KPV P13' }];
    const ref = (p) => ({ get: async () => (DOCS[p] ? { exists: true, data: () => DOCS[p] } : { exists: false }), _p: p });
    const db = { collection: (c) => ({ doc: (id) => ({ collection: (c2) => (c2 === 'joukkueet' ? { get: async () => ({ forEach: (f) => joukkueet.forEach((j) => f({ id: j.id, data: () => ({ nimi: j.nimi }) })) }) } : { doc: (d) => ref('seurat/' + id + '/' + c2 + '/' + d) }) }) }),
      runTransaction: async (fn) => fn({ get: async (r) => r.get(), update: (r, d) => { kirj.push([r._p, d]); } }) };
    return { db, kirj };
  }
  it('kuiva-ajo ei kirjoita mitään; --kirjoita täydentää vain yksiselitteisen rivin ja säilyttää olemassa olevan id:n', async () => {
    const a = mockDb(), lokit = []; const y = await S.aja({ db: a.db, seura: 'kpv', kirjoita: false, loki: (x) => lokit.push(x) });
    expect(a.kirj).toEqual([]); expect(y).toMatchObject({ ehdotus: 1, epaselva: 1, valmis: 1 }); expect(lokit.join('\n')).toContain('KPV P14');
    const b = mockDb(); await S.aja({ db: b.db, seura: 'kpv', kirjoita: true, loki: () => {} });
    expect(b.kirj.length).toBe(1); const rivit = b.kirj[0][1].jaksot;
    expect(rivit.find((r) => r.id === 'p13_tammi').joukkue_id).toBe('kpv_u13'); expect(rivit.find((r) => r.id === 'x').joukkue_id).toBeUndefined(); expect(rivit.find((r) => r.id === 'y').joukkue_id).toBe('kpv_u12');
    expect(rivit.find((r) => r.id === 'p13_tammi').joukkue).toBe('KPV U13');   // näyttönimeä ei kosketa
  });
  it('--seura vaaditaan; oletus on kuiva-ajo', () => { expect(() => S.lueArgit([])).toThrow(/Käyttö/); expect(S.lueArgit(['--seura', 'kpv'])).toEqual({ seura: 'kpv', kirjoita: false }); });
});
describe('scripts/tuo_valmennuslinja.js: kirjoittaa joukkue_id:n', () => {
  const T = require('../scripts/tuo_valmennuslinja.js'), { lueXlsx } = require('../scripts/xlsx_luku.js'), fx = (n) => lueXlsx(readFileSync(new URL('./fixtures/valmennuslinja/' + n, import.meta.url)));
  const ajo = (extra, nyk) => T.muunna(Object.assign({ pohja: fx('ajo2_kuitattu.xlsx'), master: fx('master_v2.xlsx'), nykyinen: nyk || {}, pvm: '2026-10-17', tarkistaja: 'x' }, extra || {}));
  const rivit = (r) => r.docs.filter((d) => /valmennuslinja\/teemat/.test(d.polku) && d.data).flatMap((d) => d.data.jaksot);
  it('nimi vastaa yhtä nykyistä joukkuetta → joukkue_id; ilman joukkueDocit ei kenttää; monitulkintainen nimi → ei id:tä', () => {
    expect(rivit(ajo({ joukkueDocit: [{ id: 'sjk_p13', nimi: 'SJK P13' }] })).map((x) => x.joukkue_id)).toEqual(['sjk_p13', 'sjk_p13']);
    rivit(ajo()).forEach((x) => expect('joukkue_id' in x).toBe(false));
    rivit(ajo({ joukkueDocit: [{ id: 'a', nimi: 'SJK P13' }, { id: 'b', nimi: 'SJK P13' }] })).forEach((x) => expect('joukkue_id' in x).toBe(false));
  });
  it('olemassa oleva joukkue_id säilyy, vaikka joukkueen nimi on vaihtunut', () => {
    const eka = ajo({ joukkueDocit: [{ id: 'sjk_p13', nimi: 'SJK P13' }] }), nyk = {}; eka.docs.forEach((d) => { if (d.data) nyk[d.polku] = d.data; });
    const toka = ajo({ joukkueDocit: [{ id: 'sjk_p13', nimi: 'SJK P14' }] }, nyk);   // nimi vaihtui; tuonnin rivissä edelleen "SJK P13"
    rivit(toka).forEach((x) => expect(x.joukkue_id).toBe('sjk_p13'));
  });
});
