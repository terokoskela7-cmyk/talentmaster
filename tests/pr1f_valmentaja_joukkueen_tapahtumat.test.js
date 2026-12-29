// PR 1f: valmentaja muokkaa oman joukkueensa harjoituksia luojasta riippumatta (lib-oikeusfunktio, Rules-peilaus, Master) + sivupalkin joukkuenimi + viikkootsikko.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
const KY = require('../lib/tm_kalenteri_kyselyt.js'), JK = require('../lib/tm_joukkue.js');
const lue = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const MASTER = lue('TalentMaster_Master_v16.html'), RULES = lue('tm_admin/firestore.rules');

const VAL = { uid: 'val-1', rooli: 'valmentaja', joukkueet: ['fcl_p13'] };
const VP = { uid: 'vp-9', rooli: 'vp', johto: true };
const T = (x) => Object.assign({ tyyppi: 'harjoitus', joukkue: 'fcl_p13', luoja_uid: 'vp-1' }, x || {});

describe('PR 1f · tmKalSaaMuokata — YKSI oikeusfunktio (Rules v3.86 peilaus)', () => {
  it('valmentaja: oman joukkueen VP:n luoma harjoitus ja ottelu ✓', () => {
    expect(KY.tmKalSaaMuokata(T(), VAL)).toBe(true); expect(KY.tmKalSaaMuokata(T({ tyyppi: 'ottelu' }), VAL)).toBe(true);
    expect(KY.tmKalSaaMuokata(T({ tyyppi: ' Harjoitus ' }), VAL)).toBe(true);
  });
  it('valmentaja: toisen joukkueen, tauko, palaveri, testitapahtuma, ryhmä, usean joukkueen, nimellä viitattu ✗', () => {
    expect(KY.tmKalSaaMuokata(T({ joukkue: 'fcl_p12' }), VAL)).toBe(false);
    for (const tyyppi of ['seuran_tauko', 'jaksopalaveri', 'testitapahtuma', 'joukkueen_vapaa', 'muu']) expect(KY.tmKalSaaMuokata(T({ tyyppi }), VAL), tyyppi).toBe(false);
    expect(KY.tmKalSaaMuokata(T({ kohde: { tyyppi: 'ryhma', ryhma_id: 'r1' } }), VAL)).toBe(false);
    expect(KY.tmKalSaaMuokata(T({ joukkueet: ['fcl_p13', 'fcl_p12'] }), VAL)).toBe(false);
    expect(KY.tmKalSaaMuokata(T({ joukkue: null }), VAL)).toBe(false); expect(KY.tmKalSaaMuokata(T({ joukkue: 'FCL P13' }), VAL)).toBe(false);
  });
  it('luoja ✓ (kuten ennen), johto ja SA ✓ kaikkeen; muu rooli ei saa joukkueperusteella', () => {
    expect(KY.tmKalSaaMuokata(T({ joukkue: 'x', luoja_uid: 'val-1' }), VAL)).toBe(true);
    for (const t of [T(), T({ tyyppi: 'seuran_tauko' }), T({ joukkue: 'fcl_p12' })]) { expect(KY.tmKalSaaMuokata(t, VP)).toBe(true); expect(KY.tmKalSaaMuokata(t, { sa: true })).toBe(true); }
    expect(KY.tmKalSaaMuokata(T(), { uid: 'f', rooli: 'fysioterapeutti', joukkueet: ['fcl_p13'] })).toBe(false);
    expect(KY.tmKalSaaMuokata(T(), { uid: 'f', rooli: 'talenttivalmentaja', joukkueet: ['fcl_p13'] })).toBe(false);
    expect(KY.tmKalSaaMuokata(T(), { uid: 'p', rooli: 'valmentaja', joukkueet: [] })).toBe(false); expect(KY.tmKalSaaMuokata(T(), null)).toBe(false); expect(KY.tmKalSaaMuokata(null, VAL)).toBe(false);
  });
  it('tmPoistoEste käyttää samaa funktiota: oman joukkueen VP:n tapahtuma → ei estettä; toisen joukkueen → syy', () => {
    expect(KY.tmPoistoEste(T(), VAL)).toBeNull(); expect(KY.tmPoistoEste(T({ joukkue: 'fcl_p12' }), VAL)).toEqual({ syy: KY.POISTO_SYY });
    expect(KY.POISTO_SYY).toBe('Et voi muokata tätä tapahtumaa. Pyydä muutosta tapahtuman luojalta tai seuran johdolta.'); expect(KY.tmPoistoEste(T({ tyyppi: 'seuran_tauko' }), VP)).toBeNull();
  });
  it('lib ja Rules samat tyypit: harjoitus|ottelu; Rules-haara olemassa ja versio 3.86', () => {
    expect(RULES).toMatch(/firestore\.rules v3\.86/); expect(RULES).toMatch(/function kalJoukkueMuokkaus/); expect(RULES).toMatch(/kalTyyppi\(d\) in \['harjoitus', 'ottelu'\]/);
    expect(RULES).toMatch(/\|\| kalJoukkueMuokkaus\(seuraId\)/); expect(RULES).toMatch(/Muutokset v3\.85 → v3\.86/);
    const sallitut = KY.JOUKKUE_MUOKKAUS_TYYPIT; expect(sallitut).toEqual(['harjoitus', 'ottelu']);
  });
  it('muokkaajarivi: nimi + päivä muokattu_pvm:stä; paivitetty (läsnäolo, RPE) ei vaikuta; puuttuva nimi → tyhjä', () => {
    const t = (x) => 'T:' + x, pvm = (y, k, p) => ({ toDate: () => new Date(y, k - 1, p, 12) });
    expect(KY.tmKalMuokkaajaRivi({ muokkaaja_nimi: 'Matti Meikäläinen', muokattu_pvm: pvm(2027, 1, 4), paivitetty: pvm(2027, 1, 9) }, t)).toBe('T:Viimeksi muutti: Matti Meikäläinen · 4.1.2027');
    expect(KY.tmKalMuokkaajaRivi({ muokkaaja_nimi: 'Matti', paivitetty: pvm(2027, 1, 9) }, t)).toBe('T:Viimeksi muutti: Matti');   // ei päivää paivitetystä
    expect(KY.tmKalMuokkaajaRivi({ muokattu_pvm: pvm(2027, 1, 4) }, t)).toBe(''); expect(KY.tmKalMuokkaajaRivi({}, t)).toBe(''); expect(KY.tmKalMuokkaajaRivi(null, t)).toBe('');
  });
  it('valmentaja muokkaa → toinen merkitsee läsnäolon → rivi ei muutu (läsnäolon kirjoitus ei koske muokkaaja_nimi/muokattu_pvm)', () => {
    let doc = { muokkaaja_nimi: 'Valmentaja V', muokattu_pvm: { toDate: () => new Date(2027, 0, 4) }, paivitetty: { toDate: () => new Date(2027, 0, 4) } };
    const rivi = () => KY.tmKalMuokkaajaRivi(doc, (x) => x), ennen = rivi();
    doc = Object.assign({}, doc, { lasnaolo_kooste: { paikalla: 8 }, paivitetty: { toDate: () => new Date(2027, 0, 11) }, muokkaaja_uid: 'toinen' });   // Masterin läsnäolokirjoitus (_tapPaiv)
    expect(rivi()).toBe(ennen);
    expect(MASTER).toMatch(/var _tapPaiv = \{ lasnaolo_kooste: kooste, paivitetty: [^}]*muokkaaja_uid: muid \}/);   // läsnäolo ei kirjoita nimeä eikä muokattu_pvm:ää
    expect(MASTER.match(/var _tapPaiv = \{[^}]*\}/)[0]).not.toMatch(/muokkaaja_nimi|muokattu_pvm/);
  });
  it('VP_v25 kirjoittaa muokkauksessa ja poistossa nimen + muokattu_pvm:n yhdessä (VP:n nimi näkyy)', () => {
    const VP = lue('TalentMaster_VP_v25.html');
    expect(VP).toMatch(/_mkNimi = await _vpOmaNimi\(\)/); expect((VP.match(/muokkaaja_nimi: _mkNimi, muokattu_pvm: firebase\.firestore\.FieldValue\.serverTimestamp\(\)/g) || []).length).toBe(2);
    const luku = VP.match(/var yhteiset = \{[\s\S]*?\n        \};/)[0]; expect(luku).toMatch(/muokkaaja_uid: muid, muokkaaja_nimi: _mkNimi, muokattu_pvm/);
    expect(MASTER.match(/function _calMuokkaaja\(\)[^\n]*/)[0]).toMatch(/muokkaaja_nimi:[^\n]*muokattu_pvm: firebase\.firestore\.FieldValue\.serverTimestamp\(\)/);
    // vm-ajo: VP:n omasta nimestä tulee rivin nimi
    const rivi = KY.tmKalMuokkaajaRivi({ muokkaaja_uid: 'vp-1', muokkaaja_nimi: 'Vesa VP', muokattu_pvm: { toDate: () => new Date(2027, 0, 5) } }, (x) => x); expect(rivi).toBe('Viimeksi muutti: Vesa VP · 5.1.2027');
  });
  it('Rules: kalJoukkueMuokkaus on update-ketjun VIIMEINEN haara (get() vasta kun halvemmat haarat eivät riitä)', () => {
    const upd = RULES.slice(RULES.indexOf("allow update: if !('muistiinpanot' in request.resource.data)"), RULES.indexOf('// Ei hard-deletea'));
    expect(upd.indexOf('kalJoukkueMuokkaus(seuraId)')).toBeGreaterThan(upd.indexOf('ryhmanVastaavaTapahtumassa(seuraId)')); expect(upd.indexOf('kalJoukkueMuokkaus(seuraId)')).toBeGreaterThan(upd.indexOf("hasOnly(['paivitetty', 'muokkaaja_uid'"));
    expect(upd.trim().endsWith('kalJoukkueMuokkaus(seuraId));')).toBe(true);
  });
});

describe('PR 1f · Master käyttää libin funktiota', () => {
  it('_calSaaMuokataTapahtuma + poiston este kutsuvat libiä samalla kontekstilla; kirjoitukset tallentavat muokkaajan nimen', () => {
    expect(MASTER).toMatch(/function _calSaaMuokataTapahtuma\(t\)[^\n]*tmKalSaaMuokata\(t, _calOik\(\)\)/);
    expect(MASTER).toMatch(/tmPoistoEste\(t, _calOik\(\)\)/);
    expect(MASTER).toMatch(/function _calOik\(\)/); expect((MASTER.match(/_calMuokkaaja\(\)/g) || []).length).toBeGreaterThanOrEqual(3);
    expect(MASTER).toMatch(/tmKalMuokkaajaRivi\(t, masterT\)/);
  });
  it('Master pysyy katossa 11 700', () => { expect(MASTER.split('\n').length).toBeLessThanOrEqual(11700); });
});

describe('PR 1f · sivupalkin joukkuenimi: tunniste → joukkuedokumentin nimi (yhden joukkueen valmentaja)', () => {
  const docs = [{ id: 'demo_u13', nimi: 'FC Demo P14' }, { id: 'demo_u12', nimi: 'FC Demo P15' }];
  it('tunniste → nimi; nimi säilyy nimenä; tuntematon ja tyhjä ennallaan', () => {
    expect(JK.tmJoukkueNimiTunnisteella('demo_u13', docs)).toBe('FC Demo P14');
    expect(JK.tmJoukkueNimiTunnisteella('FC Demo P14', docs)).toBe('FC Demo P14');
    expect(JK.tmJoukkueNimiTunnisteella('vanha_nimi', docs)).toBe('vanha_nimi'); expect(JK.tmJoukkueNimiTunnisteella('', docs)).toBe(''); expect(JK.tmJoukkueNimiTunnisteella('demo_u13', [])).toBe('demo_u13');
    expect(JK.tmJoukkueNimiTunnisteella('demo_u13', [{ id: 'demo_u13' }])).toBe('demo_u13');
  });
  it('Master asettaa _joukkue ja sivupalkin nimen kun joukkuedocit on jo ladattu (ei uutta lukua käynnistykseen)', () => {
    const f = MASTER.slice(MASTER.indexOf('async function _mLataaJoukkueDocs()'), MASTER.indexOf('function _mOmatJoukkueIdt()'));
    expect(f).toMatch(/_mJoukkueNimiNakyviin\(\)/);
    expect(MASTER).toMatch(/function _mJoukkueNimiNakyviin\(\)[^\n]*tmJoukkueNimiTunnisteella\(_joukkue, _mJoukkueDocs\)[^\n]*sbSeura/);
    expect((f.match(/\.get\(\)|_mJoukkueSnap\(/g) || []).length).toBe(2);   // ei uusia lukuja
  });
  it('ajotesti vm:ssä: tunnisteella ja nimellä', () => {
    const vm = require('vm'), m = /function _mJoukkueNimiNakyviin\(\)[^\n]*\n/.exec(MASTER)[0];
    const aja = (j) => { const el = { textContent: 'FC Demo · ' + j }, ctx = { _joukkue: j, _mJoukkueDocs: docs, tmJoukkueNimiTunnisteella: JK.tmJoukkueNimiTunnisteella, window: { _mSeuraNimi: 'FC Demo' }, document: { getElementById: () => el } };
      vm.createContext(ctx); vm.runInContext(m + '; _mJoukkueNimiNakyviin(); this.j = _joukkue;', ctx); return { j: ctx.j, sb: el.textContent }; };
    expect(aja('demo_u13')).toEqual({ j: 'FC Demo P14', sb: 'FC Demo · FC Demo P14' }); expect(aja('FC Demo P14')).toEqual({ j: 'FC Demo P14', sb: 'FC Demo · FC Demo P14' });
  });
});

describe('PR 1f · valmentajan kalenterin otsikko ei ole kiinteä "viikko 17"', () => {
  it('otsikko saa viikkonumeron renderCal:ssa (valittu viikko), ei kiinteää 17:ää HTML:ssä', () => {
    expect(MASTER).toMatch(/<div class="caps" id="calPlayersOts" data-i18n="Pelaajien omatoimisuus · viikko 17">/);   // vain alkuarvo; renderCal korvaa numeron valitulla viikolla
    expect(MASTER).toMatch(/id="calPlayersOts"/); expect(MASTER).toMatch(/calPlayersOts[^\n]*masterT\('Pelaajien omatoimisuus · viikko 17'\)\.replace\('17', weekNum\)/);
  });
});
