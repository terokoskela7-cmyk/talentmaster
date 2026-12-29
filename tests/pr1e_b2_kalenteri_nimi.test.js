'use strict';
const J = require('../lib/tm_joukkue.js');
const M = require('../lib/tm_kalenteri_malli.js');
const fs = require('fs');
const VP = fs.readFileSync(require('path').join(__dirname, '../TalentMaster_VP_v25.html'), 'utf8');
const nimet = { kpv_u13: 'KPV P14', kpv_u12: 'KPV P13' };
describe('PR 1e-B2: kalenterin joukkuenimi ja oletuspaikka tunnisteella', () => {
  test('tuleva tapahtuma näyttää nykyisen nimen, vaikka joukkue_nimi on vanha', () => {
    expect(J.tmKalJoukkueNimi({ joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', pvm: '2027-01-10' }, nimet, '2026-12-29')).toBe('KPV P14');
  });
  test('tämän päivän tapahtuma on tuleva', () => {
    expect(J.tmKalJoukkueNimi({ joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', pvm: '2026-12-29' }, nimet, '2026-12-29')).toBe('KPV P14');
  });
  test('mennyt tapahtuma säilyttää vanhan nimen (kohta 8)', () => {
    expect(J.tmKalJoukkueNimi({ joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', pvm: '2026-12-01' }, nimet, '2026-12-29')).toBe('KPV P13');
  });
  test('alkaa-aikaleimasta (Timestamp) päätellään menneisyys', () => {
    const ts = (iso) => ({ toMillis: () => Date.parse(iso) });
    expect(J.tmKalJoukkueNimi({ joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', alkaa: ts('2026-11-01T12:00:00') }, nimet, '2026-12-29')).toBe('KPV P13');
    expect(J.tmKalJoukkueNimi({ joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', alkaa: ts('2027-02-01T12:00:00') }, nimet, '2026-12-29')).toBe('KPV P14');
  });
  test('varalinjat: ei tunnistetta → joukkue_nimi; tuntematon tunniste → joukkue_nimi → raaka; tyhjä → viiva', () => {
    expect(J.tmKalJoukkueNimi({ joukkue_nimi: 'Edustus', pvm: '2027-01-10' }, nimet, '2026-12-29')).toBe('Edustus');
    expect(J.tmKalJoukkueNimi({ joukkue: 'outo', pvm: '2027-01-10' }, nimet, '2026-12-29')).toBe('outo');
    expect(J.tmKalJoukkueNimi({ joukkue: 'outo', joukkue_nimi: 'X', pvm: '2027-01-10' }, nimet, '2026-12-29')).toBe('X');
    expect(J.tmKalJoukkueNimi(null, nimet)).toBe('—');
    expect(J.tmKalJoukkueNimi({}, nimet)).toBe('—');
  });
  test('joukkueet[]-tunniste riittää', () => {
    expect(J.tmKalJoukkueNimi({ joukkueet: ['kpv_u13'], joukkue_nimi: 'KPV P13', pvm: '2027-01-10' }, nimet, '2026-12-29')).toBe('KPV P14');
  });
  const ev = [
    { tyyppi: 'harjoitus', joukkue: 'kpv_u12', joukkue_nimi: 'KPV P13', paikka: 'Halli', pvm: '2026-12-01' },
    { tyyppi: 'harjoitus', joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', paikka: 'Kenttä 2', pvm: '2026-12-10' },
  ];
  test('oletuspaikka: vanha nimi ei osu toisen joukkueen tapahtumaan, tunniste osuu', () => {
    expect(M.tmKalOletusPaikka(ev, { id: 'kpv_u13', nimi: 'KPV P14' }, 'harjoitus')).toBe('Kenttä 2');
    expect(M.tmKalOletusPaikka(ev, { id: 'kpv_u12', nimi: 'KPV P13' }, 'harjoitus')).toBe('Halli');
  });
  test('oletuspaikka: merkkijono (vanha kutsu) toimii ja tyhjä = ei rajausta', () => {
    expect(M.tmKalOletusPaikka(ev, 'kpv_u13', 'harjoitus')).toBe('Kenttä 2');
    expect(M.tmKalOletusPaikka(ev, '', 'harjoitus')).toBe('Kenttä 2');
  });
  test('VP:n jNimi käyttää jaettua funktiota, ei oman joukkue_nimi-ensin-ketjun', () => {
    expect(VP).toMatch(/function jNimi\(t\) \{ return tmKalJoukkueNimi\(t, _joukkueNimet\); \}/);
  });
});
