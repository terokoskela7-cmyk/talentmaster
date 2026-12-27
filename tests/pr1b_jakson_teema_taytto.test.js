/* PR 1b · jakson teema mukaan Täytä viikkoon. Koko ketju: teemarivi (konsepti y_h2) → jakson teema täytettävän päivän mukaan → Täytä viikko kirjoittaa
   treeniteema.konseptit → laskenta (tmJaksonHarjoitukset / tmTtKate / Masterin _msSessiot / VP:n _vpSulkuSessiot) näkee pelaajan jakson y_h2 mutta ei y_h3.
   Fixturet keksittyjä (ei seuran dataa). Roolit: valmentaja (ei johto) ja valmennuspäällikkö (johto) ajavat saman ketjun. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import vm from 'vm';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const H = require('../lib/tm_harjoitepankki.js'), V = require('../lib/tm_viikkopohja.js'), TT = require('../lib/tm_kalenteri_taytto.js'), JK = require('../lib/tm_jaksokooste.js'), TK = require('../lib/tm_treeniteema.js'), KM = require('../lib/tm_kalenteri_malli.js');
const JSONI = JSON.parse(readFileSync(new URL('../docs/data/spl_viikkopohjat_2023.json', import.meta.url), 'utf8')), POHJAT = V.tmPalloliitonPohjat(JSONI);
const lue = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const TEEMAT = { jaksot: [
  { id: 'p13_tammi', joukkue: 'Demo U13', teema: 'Syöttäminen', konsepti: 'y_h2', alkaa: '2027-01-04', paattyy: '2027-02-14' },
  { id: 'p13_helmi', joukkue: 'Demo U13', teema: 'Kuljettaminen', konsepti: 'Kuljettaminen', alkaa: '2027-02-15', paattyy: '2027-03-28' },
  { id: 'p13_tuntematon', joukkue: 'Demo U13', teema: 'Pelaamisen ilo', konsepti: 'jotain mitä ei ole', alkaa: '2027-03-29', paattyy: '2027-04-30' },
  { id: 'p13_tyhja', joukkue: 'Demo U13', teema: 'Kevät', konsepti: null, alkaa: '2027-05-01', paattyy: '2027-05-31' },
  { id: 'p12_tammi', joukkue: 'Demo U12', teema: 'Vartiointi', konsepti: 'y_p2', alkaa: '2027-01-04', paattyy: '2027-02-14' }] };

describe('tmTeemanKonseptit', () => {
  it('avain, nimi (tmHarjoiteKonsepti), lista; tyhjä / tuntematon / oma → []', () => {
    expect(H.tmTeemanKonseptit({ konsepti: 'y_h2' })).toEqual(['y_h2']);
    expect(H.tmTeemanKonseptit({ konsepti: 'Syöttäminen' })).toEqual(['y_h2']);
    expect(H.tmTeemanKonseptit({ konsepti: 'syottaminen' })).toEqual(['y_h2']);
    expect(H.tmTeemanKonseptit({ konsepti: 'Syöttäminen, Kuljettaminen' })).toEqual(['y_h2', 'y_h3']);
    ['', null, undefined, 'jotain mitä ei ole', 'oma:syotto', 'ei TalentMaster-konseptia'].forEach((k) => expect(H.tmTeemanKonseptit({ konsepti: k })).toEqual([]));
    expect(H.tmTeemanKonseptit(null)).toEqual([]); expect(H.tmTeemanKonseptit({})).toEqual([]);
  });
  it('seuran omat konseptit (opts.omat) tunnistetaan avaimesta tai nimestä', () => {
    const omat = [{ avain: 'seura_pressi', nimi: 'Seuran pressi' }];
    expect(H.tmTeemanKonseptit({ konsepti: 'seura_pressi' }, { omat })).toEqual(['seura_pressi']);
    expect(H.tmTeemanKonseptit({ konsepti: 'Seuran pressi' }, { omat })).toEqual(['seura_pressi']);
    expect(H.tmTeemanKonseptit({ konsepti: 'Seuran pressi' })).toEqual([]);
  });
});

describe('tmJaksonTeema: teema täytettävän päivän mukaan', () => {
  const L = { joukkue: 'Demo U13', kerros: TEEMAT };
  it('hyväksytty teemarivi päivän mukaan; päättynyt tai tuleva ei osu; toisen joukkueen rivi ei', () => {
    expect(H.tmJaksonTeema(Object.assign({ pvm: '2027-01-12' }, L))).toEqual({ avain: 'p13_tammi', nimi: 'Syöttäminen', konseptit: ['y_h2'] });
    expect(H.tmJaksonTeema(Object.assign({ pvm: '2027-02-15' }, L))).toEqual({ avain: 'p13_helmi', nimi: 'Kuljettaminen', konseptit: ['y_h3'] });
    expect(H.tmJaksonTeema(Object.assign({ pvm: '2026-12-20' }, L))).toBeNull();
    expect(H.tmJaksonTeema(Object.assign({ pvm: '2027-06-10' }, L))).toBeNull();
    expect(H.tmJaksonTeema({ pvm: '2027-01-12', joukkue: 'Demo U12', kerros: TEEMAT }).konseptit).toEqual(['y_p2']);
  });
  it('tyhjä tai tuntematon teema → teema löytyy mutta konseptit [] (ei arvausta)', () => {
    expect(H.tmJaksonTeema(Object.assign({ pvm: '2027-04-05' }, L))).toEqual({ avain: 'p13_tuntematon', nimi: 'Pelaamisen ilo', konseptit: [] });
    expect(H.tmJaksonTeema(Object.assign({ pvm: '2027-05-10' }, L)).konseptit).toEqual([]);
  });
  it('joukkueen jaksofokus (alku + kesto_vk) ensin; päättynyttä jaksoa ei käytetä', () => {
    const jf = { alku: '2027-01-04', kesto_vk: 3, konsepti_avain: 'p13_tammi', konsepti_nimi: 'Syöttäminen' };
    expect(H.tmJaksonTeema(Object.assign({ pvm: '2027-01-24', jaksofokus: jf }, L)).konseptit).toEqual(['y_h2']);
    expect(H.tmJaksonTeema(Object.assign({ pvm: '2027-01-25', jaksofokus: jf }, L)).konseptit).toEqual(['y_h2']);   // jakso päättynyt → hyväksytty teemarivi (p13_tammi päättyy 14.2.) vastaa
    expect(H.tmJaksonTeema(Object.assign({ pvm: '2027-03-01', jaksofokus: jf }, L)).avain).toBe('p13_helmi');       // jaksofokus päättynyt → ei sitä, vaan teemarivi
    const oma = { alku: '2027-01-04', kesto_vk: 6, konsepti_avain: 'oma:pressi', konsepti_nimi: 'Oma pressi' };
    expect(H.tmJaksonTeema(Object.assign({ pvm: '2027-01-12', jaksofokus: oma }, L))).toEqual({ avain: 'oma:pressi', nimi: 'Oma pressi', konseptit: [] });
  });
  it('päivä ratkaisee, ei tämä päivä (kutsu ei lue kelloa)', () => {
    const a = H.tmJaksonTeema(Object.assign({ pvm: '2030-01-01' }, L)); expect(a).toBeNull();
    expect(H.tmJaksonTeema(Object.assign({ pvm: '2027-02-10' }, L)).avain).toBe('p13_tammi');
  });
});

describe('tmTreeniteemaOsuu: yksi yhteinen osumafunktio', () => {
  it('avain tai konseptit; ei tyhjää', () => {
    expect(JK.tmTreeniteemaOsuu({ avain: 'y_h2' }, 'y_h2')).toBe(true);
    expect(JK.tmTreeniteemaOsuu({ avain: 'p13_tammi', konseptit: ['y_h2'] }, 'y_h2')).toBe(true);
    expect(JK.tmTreeniteemaOsuu({ avain: 'p13_tammi', konseptit: ['y_h2'] }, 'y_h3')).toBe(false);
    expect(JK.tmTreeniteemaOsuu({ avain: 'p13_tammi', konseptit: [] }, 'y_h2')).toBe(false);
    expect(JK.tmTreeniteemaOsuu({ avain: 'p13_tammi', konseptit: [] }, '')).toBe(false);
    expect(JK.tmTreeniteemaOsuu(null, 'y_h2')).toBe(false); expect(JK.tmTreeniteemaOsuu({ avain: null, konseptit: ['y_h2'] }, null)).toBe(false);
  });
  it('lähteitä ei ole kopioitu: kaikki neljä suodatinta + tmTtKate kutsuvat samaa funktiota', () => {
    expect(lue('TalentMaster_Master_v16.html')).toMatch(/function _msSessiot[\s\S]*?tmTreeniteemaOsuu\(t\.treeniteema, jf\.konsepti_avain\)/);
    expect(lue('TalentMaster_VP_v25.html')).toMatch(/function _vpSulkuSessiot[\s\S]*?tmTreeniteemaOsuu\(t\.treeniteema, jf\.konsepti_avain\)/);
    expect(lue('TalentMaster_Kehitystyopoyta.html')).toMatch(/function _ktSessiot[\s\S]*?tmTreeniteemaOsuu\(t\.treeniteema, jf\.konsepti_avain\)/);
    expect(lue('lib/tm_treeniteema.js')).toContain('tmTreeniteemaOsuu');
    expect(lue('lib/tm_jaksokooste.js')).toMatch(/tmJaksonHarjoitukset[\s\S]*?tmTreeniteemaOsuu\(tt, konseptiAvain\)/);
    ['TalentMaster_Master_v16.html', 'TalentMaster_VP_v25.html', 'TalentMaster_Kehitystyopoyta.html'].forEach((f) => expect(lue(f)).not.toMatch(/treeniteema\.avain\s*(===|!==)\s*jf\.konsepti_avain/));
  });
});

/* Ajetaan Masterin ja VP:n oikeat suodatinfunktiot hiekkalaatikossa (ei kopioita). */
function suodatin(tiedosto, nimi, kalenteri) {
  const h = lue(tiedosto), a = h.indexOf('function ' + nimi + '('), osa = h.slice(a); let syv = 0, i = osa.indexOf('{');
  for (let j = i; j < osa.length; j++) { if (osa[j] === '{') syv++; else if (osa[j] === '}' && --syv === 0) { i = j; break; } }
  const sb = { window: { TM_JAKSOKOOSTE: JK }, _kalLadattu: { alku: 0, loppu: 9e15 }, _kalenteriTapahtumat: kalenteri, _msJaksoData: {}, _msLataaJakso() {}, tmPaivaIso: (d) => d.toISOString().slice(0, 10) };
  vm.createContext(sb); vm.runInContext(osa.slice(0, i + 1), sb); return sb[nimi];
}

describe('koko ketju: teemarivi → Täytä viikko → pelaajan jakso', () => {
  const MA = '2027-01-11', DOCIT = [{ id: 'demo_u13', nimi: 'Demo U13', ika: 'U13', pelimuoto: '8v8', jaksofokus: null }];
  const ms = (pvm, hhmm) => Date.parse(pvm + 'T' + hhmm + ':00+02:00');
  function ajaa(johto, ma, jaksofokus) {
    const kirj = [], DOCS = { 'seurat/demo/valmennuslinja/viikkopohjat': { pohjat: POHJAT } };
    const mkDoc = (p) => ({ get: async () => (DOCS[p] ? { exists: true, data: () => DOCS[p] } : { exists: false }), update: async () => {}, collection: (c) => mkCol(p + '/' + c) });
    const mkCol = (p) => ({ doc: (id) => mkDoc(p + '/' + (id || 'auto')) });
    const db = { collection: (c) => mkCol(c), batch: () => { const ops = []; return { set: (r, d) => ops.push(d), commit: async () => { kirj.push(...ops); } }; } };
    const docit = [Object.assign({}, DOCIT[0], { jaksofokus: jaksofokus || null })];
    const env = { db, seuraId: () => 'demo', uid: () => 'u1', demo: () => false, joukkue: () => 'Demo U13', joukkueDocit: () => docit, lataaJoukkueDocit: async () => docit, tapahtumat: () => [], pelaajat: () => ['p1'], maanantai: () => ma,
      johto: () => johto, saaKirjoittaa: () => true, ts: (pvm, hhmm) => ({ ms: ms(pvm, hhmm) }), palvelinAika: () => 'TS', toast() {}, t: (x) => x, rerender() {}, lataaTapahtumat: async () => {}, lataaTeemat: async () => {},
      teemaLahde: (jd) => ({ jaksofokus: jd && jd.jaksofokus, kerros: TEEMAT, omat: [] }) };
    return { ctrl: TT.tmKalTayttoLuo(env), kirj };
  }
  ['valmentaja', 'valmennuspäällikkö'].forEach((rooli) => {
    it(rooli + ': y_h2-jaksolla näkyy harjoituksia, y_h3-jaksolla ei; teema valitaan täytettävän viikon mukaan', async () => {
      const a = ajaa(rooli !== 'valmentaja', MA); await a.ctrl.lataa(); a.ctrl.tayta(); await new Promise((r) => setTimeout(r, 0)); expect(a.ctrl.tila(MA)).toMatchObject({ tyyppi: 'vahvista' });
      const tulos = a.ctrl.esikatselu(MA); expect(tulos.ehdotukset.length).toBeGreaterThan(0);
      tulos.ehdotukset.forEach((e) => expect(e.treeniteema).toMatchObject({ avain: 'p13_tammi', nimi: 'Syöttäminen', konseptit: ['y_h2'], lahde: 'jakso', pelaajat_id: [] }));
      await a.ctrl.vahvista(); expect(a.kirj.length).toBe(tulos.ehdotukset.length || a.kirj.length);
      a.kirj.forEach((d) => expect(d.treeniteema).toEqual({ tyyppi: 'teknis_taktinen', avain: 'p13_tammi', nimi: 'Syöttäminen', koodi: null, lahde: 'jakso', konseptit: ['y_h2'], pelaajat_id: [] }));
      const tap = a.kirj.map((d) => ({ treeniteema: d.treeniteema, pvm: d.alkaa.ms ? new Date(d.alkaa.ms).toISOString().slice(0, 10) : '', pelaajat_id: d.pelaajat_id || [], lasnaolo: {} }));
      expect(tap.length).toBeGreaterThan(0);
      expect(JK.tmJaksonHarjoitukset(tap, 'y_h2', '2027-01-01', '2027-02-28', 'p1').harjoituksia).toBe(tap.length);   // pelaajan jakso y_h2
      expect(JK.tmJaksonHarjoitukset(tap, 'y_h3', '2027-01-01', '2027-02-28', 'p1').harjoituksia).toBe(0);            // pelaajan jakso y_h3 ei
      const kal = a.kirj.map((d, i) => Object.assign({ id: 'k' + i, poistettu: false, treeniteema: d.treeniteema, pvm: tap[i].pvm, pelaajat_id: d.pelaajat_id }));
      ['TalentMaster_Master_v16.html|_msSessiot', 'TalentMaster_VP_v25.html|_vpSulkuSessiot'].forEach((x) => {
        const [f, n] = x.split('|'), fn = suodatin(f, n, kal);
        expect(fn({ konsepti_avain: 'y_h2' }, '2027-01-01', '2027-02-28').length).toBe(kal.length);
        expect(fn({ konsepti_avain: 'y_h3' }, '2027-01-01', '2027-02-28').length).toBe(0);
      });
      const kate = TK.tmTtKate([{ jaksofokus: { konsepti_avain: 'y_h2', konsepti_nimi: 'Syöttäminen' } }, { jaksofokus: { konsepti_avain: 'y_h3', konsepti_nimi: 'Kuljettaminen' } }], tap, null, null);
      expect(kate.find((r) => r.avain === 'y_h2').harjoitus_n).toBe(tap.length); expect(kate.find((r) => r.avain === 'y_h3').harjoitus_n).toBe(0);
    });
  });
  it('viikko osuu seuraavaan jaksoon (15.2.): teema = Kuljettaminen (y_h3), ei y_h2', async () => {
    const a = ajaa(true, '2027-02-15'); await a.ctrl.lataa(); a.ctrl.tayta(); await new Promise((r) => setTimeout(r, 0)); const t = a.ctrl.esikatselu('2027-02-15');
    t.ehdotukset.forEach((e) => expect(e.treeniteema).toMatchObject({ avain: 'p13_helmi', konseptit: ['y_h3'] }));
  });
  it('tyhjä / tuntematon teema → ei konsepteja (ehdotus ei osu mihinkään pelaajan jaksoon); ei jaksoa → ei teemaa', async () => {
    const a = ajaa(true, '2027-04-05'); await a.ctrl.lataa(); a.ctrl.tayta(); await new Promise((r) => setTimeout(r, 0)); a.ctrl.esikatselu('2027-04-05').ehdotukset.forEach((e) => expect(e.treeniteema.konseptit).toEqual([]));
    const b = ajaa(true, '2027-09-06'); await b.ctrl.lataa(); b.ctrl.tayta(); await new Promise((r) => setTimeout(r, 0)); const tb = b.ctrl.esikatselu('2027-09-06'); (tb ? tb.ehdotukset : []).forEach((e) => expect(e.treeniteema).toBeUndefined());
  });
  it('esikatselussa teeman voi vaihtaa ja poistaa ennen vahvistusta', async () => {
    const a = ajaa(false, MA); await a.ctrl.lataa(); a.ctrl.tayta(); await new Promise((r) => setTimeout(r, 0));
    const v = a.ctrl.teemaValinnat(0); expect(v.valittu).toBe('jakso'); expect(v.vaihtoehdot[0]).toEqual({ arvo: 'jakso', nimi: 'Syöttäminen' }); expect(v.vaihtoehdot.length).toBe(15);
    a.ctrl.paivita(0, { teema: 'k:y_h4' }); expect(a.ctrl.esikatselu(MA).ehdotukset[0].treeniteema).toMatchObject({ avain: 'y_h4', konseptit: ['y_h4'], lahde: 'manuaalinen' });
    expect(a.ctrl.teemaValinnat(0).valittu).toBe('k:y_h4');
    a.ctrl.paivita(0, { teema: '' }); expect(a.ctrl.esikatselu(MA).ehdotukset[0].treeniteema).toBeUndefined();
    a.ctrl.paivita(0, { teema: 'jakso' }); expect(a.ctrl.esikatselu(MA).ehdotukset[0].treeniteema.avain).toBe('p13_tammi');
    a.ctrl.paivita(1, { alkaa: '18:00' }); expect(a.ctrl.esikatselu(MA).ehdotukset[1].treeniteema.avain).toBe('p13_tammi');   // muu päivitys ei koske teemaan
  });
  it('joukkueen jaksofokus voittaa teemarivin ja kuuluu täytettävään viikkoon', async () => {
    const a = ajaa(true, MA, { alku: '2027-01-04', kesto_vk: 6, konsepti_avain: 'p13_tammi', konsepti_nimi: 'Syöttäminen' }); await a.ctrl.lataa(); a.ctrl.tayta(); await new Promise((r) => setTimeout(r, 0));
    a.ctrl.esikatselu(MA).ehdotukset.forEach((e) => expect(e.treeniteema.konseptit).toEqual(['y_h2']));
  });
});

describe('Monista viikko: teema säilyy vain jos jakso on sama', () => {
  const ms = (pvm, hhmm) => Date.parse(pvm + 'T' + hhmm + ':00+02:00');
  const harj = (id, pvm, tt) => KM.tmKalNormalisoi({ id, tyyppi: 'harjoitus', nimi: '', alkaa: ms(pvm, '17:30'), paattyy: ms(pvm, '19:00'), joukkue: 'Demo U13', joukkue_nimi: 'Demo U13', tila: 'suunniteltu', poistettu: false, treeniteema: tt }, id);
  const lahde = { jaksofokus: null, kerros: TEEMAT, omat: [] };
  it('sama jakso: oma teema (esim. käsin vaihdettu nimi) säilyy; uusi jakso: uuden jakson teema; ei jaksoa: ei teemaa', () => {
    const vanha = { tyyppi: 'teknis_taktinen', avain: 'p13_tammi', nimi: 'Syöttäminen (oma)', koodi: null, lahde: 'jakso', konseptit: ['y_h2'], pelaajat_id: [] };
    const sama = V.tmMonistaViikko({ tapahtumat: [harj('a', '2027-01-12', vanha)], maanantai: '2027-01-18', joukkue: 'Demo U13', teemaLahde: lahde });
    expect(sama.ehdotukset[0].treeniteema.nimi).toBe('Syöttäminen (oma)');
    const uusi = V.tmMonistaViikko({ tapahtumat: [harj('a', '2027-02-10', vanha)], maanantai: '2027-02-15', joukkue: 'Demo U13', teemaLahde: lahde });
    expect(uusi.ehdotukset[0].treeniteema).toMatchObject({ avain: 'p13_helmi', konseptit: ['y_h3'] });
    const ei = V.tmMonistaViikko({ tapahtumat: [harj('a', '2027-08-10', vanha)], maanantai: '2027-08-16', joukkue: 'Demo U13', teemaLahde: lahde });
    expect(ei.ehdotukset[0].treeniteema).toBeUndefined();
    const ilmanLahdetta = V.tmMonistaViikko({ tapahtumat: [harj('a', '2027-01-12', vanha)], maanantai: '2027-01-18', joukkue: 'Demo U13' });
    expect(ilmanLahdetta.ehdotukset[0].treeniteema).toBeUndefined();
  });
});

describe('vanhat tapahtumat ja ilman lähdettä', () => {
  it('Täytä viikko ilman teemaLahdetta toimii kuten ennen (ei treeniteemaa); doc.teema ennallaan; vanhat {avain} -tapahtumat osuvat edelleen', () => {
    const r = V.tmTaytaViikko({ pohja: V.tmPohjaJoukkueelle(POHJAT, null, { id: 'demo_u13', pelimuoto: '8v8', ika: 'U13' }, '2027-01-11'), maanantai: '2027-01-11', joukkue: 'Demo U13', kohde: { joukkue: 'Demo U13' }, teema: 'Syöttö' });
    expect(r.ehdotukset.length).toBeGreaterThan(0); r.ehdotukset.forEach((e) => { expect(e.treeniteema).toBeUndefined(); expect(e.teema).toBe('Syöttö'); });
    expect(V.tmEhdotusDoc(r.ehdotukset[0], { joukkue: 'Demo U13', uid: 'u1' }).doc.treeniteema).toBeUndefined();
    expect(JK.tmJaksonHarjoitukset([{ treeniteema: { avain: 'y_h2' }, pvm: '2027-01-12', pelaajat_id: [] }, { avain: 'y_h2', pvm: '2027-01-13' }], 'y_h2', '2027-01-01', '2027-02-01', 'p1').harjoituksia).toBe(2);
  });
  it('tmKalNormalisoi säilyttää treeniteeman', () => { expect(KM.tmKalNormalisoi({ id: 'x', tyyppi: 'harjoitus', alkaa: 1, treeniteema: { avain: 'a' } }, 'x').treeniteema).toEqual({ avain: 'a' }); });
});

describe('Master: "Mitä harjoitellaan" uudessa ja muokattavassa harjoituksessa', () => {
  const M = lue('TalentMaster_Master_v16.html');
  it('kenttä vain harjoitukselle; oletus jakson teema luotavan päivän mukaan; poisto FieldValue.delete; ladataan tm_harjoitepankki.js', () => {
    expect(M).toContain('<script src="lib/tm_harjoitepankki.js">');
    expect(M).toMatch(/tmKalTeemaKentta\(\{[^}]*pvm: pvm, nayta: valittuTyyppi === 'harjoitus'/);
    expect(M).toMatch(/_tk0\.arvo\(pvmVal\)/);   // kertatapahtuma
    expect(M).toMatch(/teema: \(valittuTyyppi === 'harjoitus' && _tk0\) \? _tk0\.arvo : null/);   // sarja: jokainen tapahtuma oman päivänsä teeman
    expect(M).toMatch(/pvmInp\.onchange = function \(\) \{ if \(_tk0\) _tk0\.paivita\(pvmInp\.value\)/);
    expect(M).toMatch(/_tk0\.nayta\(valittuTyyppi === 'harjoitus'\)/);
    expect(M).toMatch(/_tk1\.kasittele\(_siirtoPv\)\) upd\.treeniteema = _tk1\.arvo\(_uusiPv\) \|\| firebase\.firestore\.FieldValue\.delete\(\)/);   // per tapahtuma, ei yhteiset-oliossa
    expect(M).not.toMatch(/yhteiset\.treeniteema/);
    expect(M).toMatch(/teema: tk\.value/);
    const L = lue('lib/tm_kalenteri_taytto.js'); expect(L).toMatch(/v === 'jakso' \? _teemaNyt\(o, pvm\)\.jt : null/);   // 'jakso' lasketaan aina annetun päivän mukaan
  });
});

describe('vain luku -raportti (kohta 9)', () => {
  it('laske: täytetty / tunnistuu / tuntematon / tyhjä', () => {
    const { laske } = require('../scripts/raportti_teema_konsepti.js');
    expect(laske([{ konsepti: 'y_h2' }, { konsepti: '' }, { konsepti: 'huu' }, null, { konsepti: 'Syöttäminen' }, { konsepti: null }])).toEqual({ rivit: 5, taytetty: 3, tunnistettu: 2, tuntematon: 1, tyhja: 2 });
    expect(laske(undefined)).toEqual({ rivit: 0, taytetty: 0, tunnistettu: 0, tuntematon: 0, tyhja: 0 });
  });
});

/* ── Korjaus 1: teemojen lataus odotetaan ennen laskentaa; lukuvirhe → ilmoitus, täyttö toimii ── */
describe('teemojen lataus (Masterin _mLataaTeemat + Täytä viikko)', () => {
  const MA = '2027-01-11', ms = (pvm, hhmm) => Date.parse(pvm + 'T' + hhmm + ':00+02:00');
  function ohjain(lataaTeemat) {
    const DOCS = { 'seurat/demo/valmennuslinja/viikkopohjat': { pohjat: POHJAT } }, viestit = [];
    const mkDoc = (p) => ({ get: async () => (DOCS[p] ? { exists: true, data: () => DOCS[p] } : { exists: false }), update: async () => {}, collection: (c) => mkCol(p + '/' + c) }), mkCol = (p) => ({ doc: (id) => mkDoc(p + '/' + (id || 'a')) });
    const db = { collection: (c) => mkCol(c), batch: () => ({ set() {}, commit: async () => {} }) }, docit = [{ id: 'demo_u13', nimi: 'Demo U13', ika: 'U13', pelimuoto: '8v8' }], tila = { kerros: null };
    const env = { db, seuraId: () => 'demo', uid: () => 'u1', demo: () => false, joukkue: () => 'Demo U13', joukkueDocit: () => docit, lataaJoukkueDocit: async () => docit, tapahtumat: () => [], pelaajat: () => ['p1'], maanantai: () => MA, johto: () => true, saaKirjoittaa: () => true,
      ts: (pvm, h) => ({ ms: ms(pvm, h) }), palvelinAika: () => 'TS', toast: (m, t) => viestit.push([m, t]), t: (x) => x, rerender() {}, lataaTapahtumat: async () => {},
      teemaLahde: () => ({ jaksofokus: null, kerros: tila.kerros, omat: [] }), lataaTeemat: () => lataaTeemat(tila) };
    return { ctrl: TT.tmKalTayttoLuo(env), viestit };
  }
  const odota = (n = 8) => new Promise((r) => { let i = 0; const t = () => (++i >= n ? r() : setTimeout(t, 0)); t(); });
  it('hidas lataus + heti Täytä → laskenta alkaa vasta latauksen jälkeen ja teema on mukana', async () => {
    let avaa, kutsuja = 0; const lupaus = new Promise((r) => { avaa = r; });
    const a = ohjain((tila) => { kutsuja++; return kutsuja === 1 ? Promise.resolve(true).then(() => { tila.kerros = TEEMAT; return true; }) : lupaus.then(() => { tila.kerros = TEEMAT; return true; }); });
    await a.ctrl.lataa(); a.ctrl.tayta(); await new Promise((r) => setTimeout(r, 0)); await odota(3);
    expect(a.ctrl.tila(MA)).not.toMatchObject({ tyyppi: 'vahvista' });   // ei vielä: odottaa latausta
    avaa(true); await odota();
    expect(a.ctrl.tila(MA)).toMatchObject({ tyyppi: 'vahvista' }); a.ctrl.esikatselu(MA).ehdotukset.forEach((e) => expect(e.treeniteema.konseptit).toEqual(['y_h2']));
    expect(a.viestit).toEqual([]);
  });
  it('Monista odottaa lupausta samalla tavalla', async () => {
    let avaa; const lupaus = new Promise((r) => { avaa = r; }); let n = 0;
    const a = ohjain((tila) => (++n === 1 ? Promise.resolve(true) : lupaus.then(() => { tila.kerros = TEEMAT; return true; })));
    await a.ctrl.lataa(); a.ctrl.monista(); await odota(3); expect(a.viestit).toEqual([]); avaa(true); await odota();
    expect(a.viestit.filter((v) => /Teemoja/.test(v[0]))).toEqual([]);
  });
  it('lataus epäonnistuu (false tai hylkäys) → ilmoitus "Teemoja ei saatu ladattua" ja täyttö toimii ilman teemaa', async () => {
    for (const vika of [() => Promise.resolve(false), () => Promise.reject(new Error('permission-denied'))]) {
      let n = 0; const a = ohjain((tila) => { n++; return n === 1 ? Promise.resolve(true) : vika(); });
      await a.ctrl.lataa(); a.ctrl.tayta(); await new Promise((r) => setTimeout(r, 0)); await odota();
      expect(a.viestit).toContainEqual(['Teemoja ei saatu ladattua', 'err']);
      expect(a.ctrl.tila(MA)).toMatchObject({ tyyppi: 'vahvista' }); a.ctrl.esikatselu(MA).ehdotukset.forEach((e) => expect(e.treeniteema).toBeUndefined());
    }
  });
  it('ilman env.lataaTeemat täyttö on synkroninen kuten ennen', async () => {
    const a = ohjain(() => 0); delete a.env; const src = lue('lib/tm_kalenteri_taytto.js'); expect(src).toMatch(/if \(!env\.lataaTeemat\) return _historia0\(ma, jatka\)/);
  });
  it('Masterin _mLataaTeemat (vm): kaksi kutsua samaan lupaukseen, yksi luku; virhe → false + virheliput; onnistuminen → true', async () => {
    const h = lue('TalentMaster_Master_v16.html'), a = h.indexOf('async function _mLataaTeemat('), b = h.indexOf('function _mTeemaRivi(p)', a), koodi = h.slice(a, b);
    const aja = async (virhe) => {
      let luettu = 0, avaa; const portti = new Promise((r) => { avaa = r; });
      const sb = { window: { TM_VALMENNUSLINJA: { tmTeemaKerros: (x, y) => ({ hyvaksytty: { jaksot: x ? x.jaksot : [] }, luonnos: { jaksot: [] } }) } }, _seuraId: 'demo', _demo: false, console: { warn() {} }, _mIdpReRender() {},
        _db: { collection: () => ({ doc: () => ({ collection: () => ({ doc: (id) => ({ get: async () => { luettu++; await portti; if (virhe) throw new Error('x'); return { exists: true, data: () => ({ jaksot: [{ id: id }] }) }; } }) }) }) }) } };
      vm.createContext(sb); vm.runInContext(koodi + '\nthis.f = _mLataaTeemat;', sb);
      const p1 = sb.f(), p2 = sb.f(); expect(sb.window._mTeemaLupaus).toBeTruthy(); avaa(); const [r1, r2] = await Promise.all([p1, p2]);
      return { r1, r2, luettu, sb, p3: await sb.f() };
    };
    const ok = await aja(false); expect([ok.r1, ok.r2, ok.p3]).toEqual([true, true, true]); expect(ok.luettu).toBe(2); expect(ok.sb.window._mTeemat.hyvaksytty.jaksot.length).toBe(1);
    const vika = await aja(true); expect([vika.r1, vika.r2, vika.p3]).toEqual([false, false, false]); expect(vika.sb.window._mTeemaVirhe).toBe(true); expect(vika.sb.window._mTeemat).toBeDefined();
  });
  it('_mLataaTeemat: lukuvirhe jää voimaan istunnoksi; vain Täytä/Monista (env.lataaTeemat → uudelleen===true) yrittää uudelleen, ei automaattista toistoa', async () => {
    const h = lue('TalentMaster_Master_v16.html'), a = h.indexOf('async function _mLataaTeemat('), b = h.indexOf('function _mTeemaRivi(p)', a), koodi = h.slice(a, b);
    let luettu = 0, virhe = true;
    const sb = { window: { TM_VALMENNUSLINJA: { tmTeemaKerros: (x) => ({ hyvaksytty: { jaksot: x ? x.jaksot : [] }, luonnos: { jaksot: [] } }) } }, _seuraId: 'demo', _demo: false, console: { warn() {} }, _mIdpReRender() {},
      _db: { collection: () => ({ doc: () => ({ collection: () => ({ doc: (id) => ({ get: async () => { luettu++; if (virhe) throw new Error('x'); return { exists: true, data: () => ({ jaksot: [{ id }] }) }; } }) }) }) }) } };
    vm.createContext(sb); vm.runInContext(koodi + '\nthis.f = _mLataaTeemat;', sb);
    expect(await sb.f()).toBe(false); expect(luettu).toBe(2);
    expect(await sb.f()).toBe(false); expect(await sb.f()).toBe(false); expect(luettu).toBe(2);   // automaattiset kutsut (ilman parametria) eivät lue uudelleen
    expect(await sb.f(true)).toBe(false); expect(luettu).toBe(4); expect(sb.window._mTeemaVirhe).toBe(true);   // Täytä yrittää, yhä virhe → yhä false
    virhe = false; const p1 = sb.f(true), p2 = sb.f(true); expect(await p1).toBe(true); expect(await p2).toBe(true); expect(luettu).toBe(6);   // yksi uusi luku (2 dokumenttia), rinnakkaiset jakavat lupauksen
    expect(sb.window._mTeemaVirhe).toBe(false); expect(sb.window._mTeemat.hyvaksytty.jaksot.length).toBe(1); expect(await sb.f(true)).toBe(true); expect(luettu).toBe(6);   // onnistuneen jälkeen ei lueta enää
    const h2 = lue('TalentMaster_Master_v16.html'); expect(h2).toMatch(/lataaTeemat: function \(\) \{ return _mLataaTeemat\(true\); \}/);
  });
  it('sv/en-käännökset: Ei teemaa, jakson teema, Teemoja ei saatu ladattua', () => {
    const C = require('../lib/tm_i18n_common.js').TM_I18N_COMMON;
    expect(C.sv['Ei teemaa']).toBe('Inget tema'); expect(C.sv['jakson teema']).toBe('periodens tema'); expect(C.sv['Teemoja ei saatu ladattua']).toBe('Temana kunde inte laddas');
    expect(C.en['Teemoja ei saatu ladattua']).toBe('Themes could not be loaded');
  });
});

/* ── Korjaus 2 + 3: teemarivin tunniste ei vuoda konseptiavaimeksi (VP:n viikon esitäyttö, harjoituksen tiedot) ── */
describe('sisältöavain ja VP:n viikon esitäyttö', () => {
  const TT = { tyyppi: 'teknis_taktinen', avain: 'p13_tammi', nimi: 'Syöttäminen', koodi: null, lahde: 'jakso', konseptit: ['y_h2'], pelaajat_id: [] };
  const TAV = [{ tag: 'A', avain: 'y_h3', nimi: 'Kuljettaminen' }, { tag: 'B', avain: 'y_h2', nimi: 'Syöttäminen' }];
  it('tmTreeniteemaSisaltoAvain: konseptit[0]; jakso ilman konsepteja → null; vanha {avain} → avain', () => {
    expect(JK.tmTreeniteemaSisaltoAvain(TT)).toBe('y_h2');
    expect(JK.tmTreeniteemaSisaltoAvain(Object.assign({}, TT, { konseptit: [] }))).toBeNull();
    expect(JK.tmTreeniteemaSisaltoAvain({ avain: 'y_h2', lahde: 'manuaalinen' })).toBe('y_h2');
    expect(JK.tmTreeniteemaSisaltoAvain({ avain: 'y_h2' })).toBe('y_h2');
    expect(JK.tmTreeniteemaSisaltoAvain(null)).toBeNull();
  });
  it('tmTeemaTavoitteelle: teema p13_tammi + konseptit [y_h2], tavoite y_h2 → oikea tavoite_tag ja konsepti_avain y_h2', () => {
    const r = JK.tmTeemaTavoitteelle(TT, TAV); expect(r.tavoite).toMatchObject({ tag: 'B', avain: 'y_h2' }); expect(r.konsepti_avain).toBe('y_h2');
    const e = JK.tmTeemaTavoitteelle(TT, [{ tag: 'A', avain: 'y_h3' }]); expect(e.tavoite).toBeNull(); expect(e.konsepti_avain).toBe('y_h2');   // ei vastaavaa tavoitetta: konsepti silti, ei tunnistetta
    const t = JK.tmTeemaTavoitteelle(Object.assign({}, TT, { konseptit: [] }), TAV); expect(t.tavoite).toBeNull(); expect(t.konsepti_avain).toBeNull();   // tunniste ei KOSKAAN riville
    expect(JK.tmTeemaTavoitteelle({ avain: 'y_h3', lahde: 'manuaalinen' }, TAV).tavoite.tag).toBe('A');   // vanha tapahtuma ennallaan
    expect(JK.tmTeemaTavoitteelle(null, TAV)).toEqual({ tavoite: null, konsepti_avain: null });
  });
  it('VP:n esitäyttö (oikea koodi vm:ssä): teema p13_tammi + y_h2 → rivin tavoite_tag B ja konsepti_avain y_h2; ei p13_tammi', () => {
    const h = lue('TalentMaster_VP_v25.html'), a = h.indexOf('const treeniPvm = {};'), b = h.indexOf('const onKalenteria', a), osa = h.slice(a, b);
    expect(osa).toMatch(/tmTeemaTavoitteelle\(tt, st\.tavoitteet\)/);
    const sb = { window: { TM_JAKSOKOOSTE: JK }, tmPaivaIso: (d) => d.toISOString().slice(0, 10), viikonIsot: { '2027-01-12': true }, jkl: 'demo u13', p: { id: 'p1' }, st: { tavoitteet: TAV }, _kalenteriTapahtumat: [{ id: 'k1', pvm: '2027-01-12', joukkue: 'Demo U13', treeniteema: TT, kesto_min: 70 }] };
    vm.createContext(sb); vm.runInContext(osa.replace('const treeniPvm', 'var treeniPvm') + '\nthis.treeniPvm = treeniPvm;', sb);
    const ev = sb.treeniPvm['2027-01-12']; expect(ev.tavoite.tag).toBe('B'); expect(ev.teemaAvain).toBe('y_h2'); expect(JSON.stringify(ev)).not.toContain('p13_tammi\"');
  });
  it('VP:n rivin kirjoitus: konsepti_avain = tavoite.avain tai teemaAvain (konsepti|null), ei treeniteema.avain-lukua', () => {
    const h = lue('TalentMaster_VP_v25.html'); expect(h).toMatch(/const m = ev\.tavoite;/); expect(h).not.toMatch(/teemaAvain = \(t\.treeniteema && t\.treeniteema\.avain\)/);
  });
  it('harjoituksen tiedot: Master ja VP hakevat pelitilanteen/cuen/harjoitteen sisältöavaimella, ei treeniteema.avain-tunnisteella', () => {
    const M = lue('TalentMaster_Master_v16.html'), V = lue('TalentMaster_VP_v25.html');
    expect(M).toMatch(/_tav = window\.TM_JAKSOKOOSTE\.tmTreeniteemaSisaltoAvain\(_tt\)/); expect(M).toMatch(/_mTtKysNayta\(_tav\)/); expect(M).toMatch(/_mTtHarjNayta\(_tav\)/); expect(M).toMatch(/_all\[_i\]\.avain === _tav/); expect(M).not.toMatch(/_mTtKysNayta\(_tt\.avain\)|_mTtHarjNayta\(_tt\.avain\)/);
    expect(V).toMatch(/_tav = window\.TM_JAKSOKOOSTE\.tmTreeniteemaSisaltoAvain\(_tt\)/); expect(V).toMatch(/_ttLoytaTeema\(_tav\)/); expect(V).toMatch(/_ttKys\(_tav\)/); expect(V).toMatch(/_ttHarj\(_tav\)/); expect(V).not.toMatch(/_ttKys\(_tt\.avain\)|_ttHarj\(_tt\.avain\)|_ttLoytaTeema\(_tt\.avain\)/);
    expect(M).toMatch(/jakso: masterT\('jakson teema'\)/); expect(V).toMatch(/jakso: vpT\('jakso'\), teemakeskittyma/);
  });
});


/* ── PR 1b katselmointi: sarjat, sarjan muokkaus, päivänvaihto, ohjeteksti ── */
function fakeDoc() {
  const mk = (tag) => ({ tag, children: [], style: {}, listeners: {}, selected: false, _v: '',
    appendChild(c) { this.children.push(c); return c; }, removeChild(c) { this.children.splice(this.children.indexOf(c), 1); },
    get firstChild() { return this.children[0] || null; }, addEventListener(e, f) { (this.listeners[e] = this.listeners[e] || []).push(f); },
    get value() { if (this.tag !== 'select') return this._v; const s = this.children.find((c) => c.selected); return s ? s.value : (this.children[0] ? this.children[0].value : ''); },
    set value(v) { if (this.tag === 'select') this.children.forEach((c) => { c.selected = c.value === v; }); else this._v = v; } });
  return { createElement: mk };
}
const valitse = (sel, v) => { sel.value = v; (sel.listeners.change || []).forEach((f) => f()); };
const nimet = (sel) => sel.children.map((c) => c.textContent);
const TLAHDE = { doc: fakeDoc(), t: (x) => x, joukkue: 'Demo U13', jd: null, teemat: { hyvaksytty: TEEMAT }, seuraId: null };
const KAL = require('../lib/tm_kalenteri.js');

describe('Korjaus 1: uusi toistuva harjoitus — jokainen tapahtuma oman päivänsä jakson teeman', () => {
  const sarja = (kentta, aamu) => { const r = KAL.tmKalenteriOccurrences('2027-01-12', 'viikoittain', '2027-03-02', 60); return KM.tmSarjaDokit({ joukkue: 'j', joukkueet: ['j'], nimi: 'Harjoitus' }, { tyyppi: 'harjoitus', aamu: !!aamu, pvmt: r.pvmt, alkaa: '17:30', paattyy: '19:00', kadenssi: 'viikoittain', paiva: 2, paattyyPvm: '2027-03-02', sarjaId: 's1', teema: kentta.arvo }); };
  it('sarja 12.1.–2.3., jaksot vaihtuvat 15.2.: ennen y_h2 (p13_tammi), sen jälkeen y_h3 (p13_helmi); oletusvalinta "jakson teema"', () => {
    const k = TT.tmKalTeemaKentta(Object.assign({}, TLAHDE, { pvm: '2027-01-12', nayta: true }));
    expect(k.wrap.children[1].value).toBe('jakso');
    const r = sarja(k); expect(r.ok).toBe(true); expect(r.docs.length).toBe(8);
    const per = KAL.tmKalenteriOccurrences('2027-01-12', 'viikoittain', '2027-03-02', 60).pvmt;
    r.docs.forEach((d, i) => {
      if (per[i] < '2027-02-15') expect(d.treeniteema).toMatchObject({ avain: 'p13_tammi', konseptit: ['y_h2'], lahde: 'jakso' });
      else expect(d.treeniteema).toMatchObject({ avain: 'p13_helmi', konseptit: ['y_h3'], lahde: 'jakso' });
    });
    expect(r.docs.filter((d) => d.treeniteema.konseptit[0] === 'y_h2').length).toBe(5); expect(r.docs.filter((d) => d.treeniteema.konseptit[0] === 'y_h3').length).toBe(3);
  });
  it('päivä jakson ulkopuolella → ei teemaa (myös pohjan teema poistuu); aamutreeni sama polku', () => {
    const k = TT.tmKalTeemaKentta(Object.assign({}, TLAHDE, { pvm: '2027-03-23', nayta: true }));   // 23.3. = p13_helmi
    const r = KM.tmSarjaDokit({ joukkue: 'j', joukkueet: ['j'], treeniteema: { avain: 'pohjan' } }, { tyyppi: 'harjoitus', aamu: true, pvmt: ['2027-03-23', '2027-03-30', '2027-04-06'], alkaa: '07:00', paattyy: '08:30', kadenssi: 'viikoittain', paiva: 2, paattyyPvm: '2027-04-06', sarjaId: 's2', teema: k.arvo });
    expect(r.docs[0].treeniteema).toMatchObject({ avain: 'p13_helmi', konseptit: ['y_h3'] });
    expect(r.docs[1].treeniteema).toMatchObject({ avain: 'p13_tuntematon', konseptit: [] });   // jakso on, mutta konsepti tuntematon → ei arvausta
    const k2 = TT.tmKalTeemaKentta(Object.assign({}, TLAHDE, { pvm: '2027-03-23', nayta: true })), r2 = KM.tmSarjaDokit({ joukkue: 'j', joukkueet: ['j'], treeniteema: { avain: 'pohjan' } }, { tyyppi: 'harjoitus', pvmt: ['2027-06-01'], alkaa: '17:30', paattyy: '19:00', kadenssi: 'viikoittain', paiva: 2, paattyyPvm: '2027-06-01', sarjaId: 's3', teema: k2.arvo });
    expect(r2.docs[0].treeniteema).toBeUndefined();   // 1.6.: ei jaksoa → ei teemaa, pohjan teema ei kopioidu
  });
  it("'k:<avain>' → sama teema kaikille; 'Ei teemaa' → ei kenttää; ilman o.teema-funktiota pohja kopioituu ennallaan", () => {
    const k = TT.tmKalTeemaKentta(Object.assign({}, TLAHDE, { pvm: '2027-01-12', nayta: true })), per = ['2027-01-12', '2027-02-16', '2027-06-01'];
    valitse(k.wrap.children[1], 'k:y_h4');
    const d = KM.tmSarjaDokit({ joukkue: 'j', joukkueet: ['j'] }, { tyyppi: 'harjoitus', pvmt: per, alkaa: '17:30', paattyy: '19:00', kadenssi: 'viikoittain', paiva: 2, paattyyPvm: '2027-06-01', sarjaId: 's4', teema: k.arvo }).docs;
    d.forEach((x) => expect(x.treeniteema).toMatchObject({ lahde: 'manuaalinen', konseptit: ['y_h4'] }));
    valitse(k.wrap.children[1], ''); KM.tmSarjaDokit({ joukkue: 'j', joukkueet: ['j'] }, { tyyppi: 'harjoitus', pvmt: per, alkaa: '17:30', paattyy: '19:00', kadenssi: 'viikoittain', paiva: 2, paattyyPvm: '2027-06-01', sarjaId: 's5', teema: k.arvo }).docs.forEach((x) => expect(x.treeniteema).toBeUndefined());
    expect(KM.tmSarjaDokit({ joukkue: 'j', joukkueet: ['j'], treeniteema: { avain: 'x' } }, { tyyppi: 'harjoitus', pvmt: per, alkaa: '17:30', paattyy: '19:00', sarjaId: 's6' }).docs[2].treeniteema).toEqual({ avain: 'x' });
  });
});

describe('Korjaus 2: sarjan muokkaus — jakso lasketaan jokaisen tapahtuman omasta päivästä', () => {
  const avattu = { pvm: '2027-02-10', treeniteema: null };
  it("muokkaus 10.2., koko sarja, valinta 'jakso' → 10.2. y_h2, 16.2. y_h3; siirto laskee uuden päivän mukaan", () => {
    const m = TT.tmKalTeemaMuokkaus(Object.assign({}, TLAHDE, { tapahtuma: avattu })); expect(m.sel.value).toBe('');
    valitse(m.sel, 'jakso'); expect(m.muuttui()).toBe(true); expect(m.kasittele(0)).toBe(true);
    expect(m.arvo('2027-02-10')).toMatchObject({ avain: 'p13_tammi', konseptit: ['y_h2'] });
    expect(m.arvo('2027-02-16')).toMatchObject({ avain: 'p13_helmi', konseptit: ['y_h3'] });
    expect(m.arvo('2027-06-01')).toBeNull();   // jakson ulkopuolella → poistetaan
    const siirretty = ['2027-02-10', '2027-02-17'].map((p) => KM.tmKalSiirraPaiva(p, 5));   // siirto +5 vrk: 15.2. ja 22.2.
    expect(siirretty.map((p) => m.arvo(p).konseptit[0])).toEqual(['y_h3', 'y_h3']);
  });
  it("'k:' ja poisto ennallaan kaikille; ei muutosta → ei kosketa; 'jakso' + päivän siirto → lasketaan uudelleen", () => {
    const m = TT.tmKalTeemaMuokkaus(Object.assign({}, TLAHDE, { tapahtuma: avattu }));
    expect(m.kasittele(0)).toBe(false); expect(m.kasittele(3)).toBe(false);   // ei teemaa, ei muutosta
    valitse(m.sel, 'k:y_h4'); ['2027-02-10', '2027-02-16'].forEach((p) => expect(m.arvo(p)).toMatchObject({ lahde: 'manuaalinen', konseptit: ['y_h4'] }));
    const poisto = TT.tmKalTeemaMuokkaus(Object.assign({}, TLAHDE, { tapahtuma: { pvm: '2027-02-10', treeniteema: { avain: 'p13_tammi', nimi: 'Syöttäminen', konseptit: ['y_h2'], lahde: 'jakso' } } }));
    valitse(poisto.sel, ''); expect(poisto.muuttui()).toBe(true); expect(poisto.kasittele(0)).toBe(true); ['2027-02-10', '2027-02-16'].forEach((p) => expect(poisto.arvo(p)).toBeNull());   // poisto kaikille
    const jo = TT.tmKalTeemaMuokkaus(Object.assign({}, TLAHDE, { tapahtuma: { pvm: '2027-02-10', treeniteema: { avain: 'p13_tammi', nimi: 'Syöttäminen', konseptit: ['y_h2'], lahde: 'jakso' } } }));
    expect(jo.sel.value).toBe('jakso'); expect(jo.kasittele(0)).toBe(false); expect(jo.kasittele(7)).toBe(true); expect(jo.arvo('2027-02-17').konseptit).toEqual(['y_h3']);
  });
});

describe('Korjaus 3: uuden tapahtuman lomake — päivän vaihtuessa valinnan nimi seuraa päivää', () => {
  it('oletusvalinnan nimi päivittyy uuden päivän jakson teemaan; käsin valittua ei vaihdeta; jakson ulkopuolella oletus → Ei teemaa', () => {
    const k = TT.tmKalTeemaKentta(Object.assign({}, TLAHDE, { pvm: '2027-01-12', nayta: true })), sel = k.wrap.children[1];
    expect(nimet(sel)[1]).toBe('Syöttäminen · jakson teema'); expect(sel.value).toBe('jakso');
    k.paivita('2027-02-16'); expect(nimet(sel)[1]).toBe('Kuljettaminen · jakson teema'); expect(sel.value).toBe('jakso'); expect(k.arvo('2027-02-16')).toMatchObject({ avain: 'p13_helmi' });
    k.paivita('2027-06-10'); expect(sel.value).toBe(''); expect(nimet(sel).some((n) => /jakson teema/.test(n))).toBe(false);
    k.paivita('2027-01-12'); expect(sel.value).toBe('jakso');
    valitse(sel, 'k:y_h4'); k.paivita('2027-02-16'); expect(sel.value).toBe('k:y_h4');   // käsin valittu säilyy
    valitse(sel, ''); k.paivita('2027-01-12'); expect(sel.value).toBe('');                // käsin "Ei teemaa" säilyy
    valitse(sel, 'jakso'); k.paivita('2027-02-16'); expect(sel.value).toBe('jakso'); expect(nimet(sel)[1]).toBe('Kuljettaminen · jakson teema');   // käsin valittu "jakson teema": nimi seuraa päivää
  });
});

describe('Korjaus 5: esikatselun ohje mainitsee teeman', () => {
  it('fi-teksti, sv (PM) ja en; vanha teksti poissa koodista', () => {
    const N = lue('lib/tm_kalenteri_nakyma.js'), uusi = 'Ehdotukset näkyvät katkoviivalla; napauta korttia muokataksesi aikaa, paikkaa ja teemaa.';
    expect(N).toContain(uusi); expect(N).not.toContain('muokataksesi aikaa ja paikkaa');
    const C = require('../lib/tm_i18n_common.js').TM_I18N_COMMON;
    expect(C.sv[uusi]).toBe('Förslagen visas med streckad linje; tryck på kortet för att ändra tid, plats och tema.'); expect(C.en[uusi]).toBeTruthy();
    const B = JSON.parse(lue('docs/i18n/sv_kaannoserae_jakson_teema_1b_gemini.json')); expect(B.osiot.tm_i18n_common.rivit[uusi].sv).toBe(C.sv[uusi]);
  });
});
