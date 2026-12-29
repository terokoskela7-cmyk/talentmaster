/* Gemini-erä 2 (docs/i18n/sv_kaannoserae_2.json) on palautettu ja suljettu (sv_era2_palautetaan.json). Vartija: jokainen sv-odotuslistan avain on erässä 2
 * TAI uudemmassa erässä, joka on poissuljettu alla (ERA54/55/56/69-malli), jotta yksikään uusi avain ei jää PM:ltä pyytämättä.
 * Uusi avain → uusi docs/i18n/sv_kaannoserae_N_gemini.json + poissulku tähän. ÄLÄ aja scripts/i18n_luo_gemini_era.cjs erälle 2: skripti kieltäytyy (B11).
 * Code EI kirjoita ruotsia: sv-kentät ovat tyhjiä kunnes PM täyttää. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const require = createRequire(import.meta.url);
const juuri = join(dirname(fileURLToPath(import.meta.url)), '..');
const ERA = JSON.parse(readFileSync(join(juuri, 'docs/i18n/sv_kaannoserae_2.json'), 'utf8'));
const L = require('../lib/tm_lang.js').TM_LANG;
// erän 54 (Sibbo-reititys) avaimet ovat odotuslistalla mutta kuuluvat erään 54, eivät erään 2
const ERA54 = new Set(Object.keys(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'docs/i18n/sv_kaannoserae_54_gemini.json'), 'utf8')).osiot.tm_lang.rivit));
const ERA55 = new Set(Object.keys(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'docs/i18n/sv_kaannoserae_55_gemini.json'), 'utf8')).osiot.tm_lang.rivit));   // erän 55 avaimet (suostumus vaihe 1, staattinen markup) kuuluvat erään 55
const ERA56 = new Set(Object.keys(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'docs/i18n/sv_kaannoserae_56_gemini.json'), 'utf8')).osiot.tm_lang.rivit));   // erän 56 avaimet (tietosuojaikkuna, Sibbo-viimeistely) kuuluvat erään 56
const ERA69 = new Set(Object.keys(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'docs/i18n/sv_kaannoserae_69_gemini.json'), 'utf8')).osiot.tm_lang.rivit));   // erän 69 avaimet (palaute-näkyvyys 0a: merkkinäkymä)
const ERA109 = new Set(Object.keys(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'docs/i18n/sv_kaannoserae_109_gemini.json'), 'utf8')).osiot.tm_lang.rivit));   // erän 109 avain (Pelaaja K2: taustalatauksen virhetoast)
const ERA112 = new Set(Object.keys(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'docs/i18n/sv_kaannoserae_112_gemini.json'), 'utf8')).osiot.tm_lang.rivit));   // erän 112 avain (Pelaaja erä 1 PR A: uloskirjauksen vahvistusikkuna)
const ERA117 = new Set(Object.keys(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'docs/i18n/sv_kaannoserae_117_gemini.json'), 'utf8')).osiot.tm_lang.rivit));   // erän 117 avain (PR 1e-B1: samannimisen joukkueen luonti estetty)
const ODOTTAA = require('./tm_lang_sv_odotuslista.cjs').filter((p) => !ERA54.has(p) && !ERA55.has(p) && !ERA56.has(p) && !ERA69.has(p) && !ERA109.has(p) && !ERA112.has(p) && !ERA117.has(p));
const hae = (kieli, polku) => polku.split('.').reduce((o, k) => (o == null ? undefined : o[k]), L[kieli]);
const rivit = ERA.osiot.tm_lang.rivit;
// B11: erä 2 on suljettu → ohje osoittaa nykykäytäntöön, ei skriptin ajoon (skripti kieltäytyy palautetusta erästä)
const UUSI_ERA = 'erä 2 on palautettu ja suljettu — lisää avaimet uuteen docs/i18n/sv_kaannoserae_N_gemini.json:iin ja poissulje erä tässä testissä (ERA54/55/56/69-malli); älä aja i18n_luo_gemini_era.cjs:ää';
const ERA3 = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'docs/i18n/sv_kaannoserae_3.json'), 'utf8'));

describe('Gemini-erä 2 — tm_lang-osio', () => {
  it('jokainen sv-odotuslistan avain on erässä, fi/en täsmäävät tm_lang.js:ään', () => {
    const puuttuu = ODOTTAA.filter((p) => !rivit[p]);
    expect(puuttuu, UUSI_ERA).toEqual([]);
    const eroaa = ODOTTAA.filter((p) => rivit[p].fi !== hae('fi', p) || rivit[p].en !== hae('en', p));
    expect(eroaa, 'fi/en muuttui — ' + UUSI_ERA).toEqual([]);
  });
  it('erässä ei vanhentuneita rivejä: rivi joka ei ole odotuslistalla on täytetty (sv saapui)', () => {
    // erän 2 tyhjät tm_lang-rivit täyttyivät erässä 3 (vienti scripts/i18n_vie_sv_era3.cjs)
    const era3 = ERA3.osiot.tm_lang.rivit;
    const vanhentuneet = Object.keys(rivit).filter((p) => !ODOTTAA.includes(p) && !rivit[p].sv && !(era3[p] && era3[p].sv));
    expect(vanhentuneet).toEqual([]);
  });
  it('sv-kentät ovat merkkijonoja; Code ei ole täyttänyt ruotsia (tyhjä tai Geminin tuoma)', () => {
    Object.values(rivit).forEach((r) => expect(typeof r.sv).toBe('string'));
  });
  it('ADAR-nimikanoni (lib) mukana ja kattaa tmAdarNimet:n avaimet', () => {
    const lib = ERA.osiot.lib_adar_nimet.rivit;
    ['pelaaja', 'valmentaja'].forEach((r) => ['a', 'd', 'ac', 'r'].forEach((k) => expect(lib['adar_nimi_' + r + '_' + k], r + k).toBeTruthy()));
    const N = require('../lib/tm_pelialy_yksilo.js').TM_ADAR_NIMET;
    ['pelaaja', 'valmentaja'].forEach((r) => ['a', 'd', 'ac', 'r'].forEach((k) => expect(lib['adar_nimi_' + r + '_' + k].fi).toBe(({ valmentaja_d: 'Päätös', valmentaja_r: 'Palautuminen', pelaaja_r: 'Palautuminen' })[r + '_' + k] || N[r][k])));   // K1d (20.10.2026): henkilökunnan D = "Päätöksenteko" (erän 2 fi "Päätös" korvataan erässä 80)
  });
  it('muuttujat {…} ja HTML-tagit säilyvät fi → en (sama joukko)', () => {
    const joukko = (s) => (s.match(/\{[A-Za-z0-9_]+\}|<\/?[a-z]+>/g) || []).sort().join('|');
    const rikki = Object.entries(rivit).filter(([, r]) => joukko(r.fi) !== joukko(r.en)).map(([p]) => p);
    expect(rikki).toEqual([]);
  });
});

describe('Gemini-erä 2 — lib.rubriikit (kortin tasokuvaukset)', () => {
  const A = require('../lib/tm_adar_rubriikki.js'), K = require('../lib/tm_kortti_rubriikit.js');
  const rub = ERA.osiot['lib.rubriikit'].rivit;
  it('jokainen kirjaston palauttama tekstikenttä (nyt/askel/vahvuus) on erässä avaimena fi-tekstinä', () => {
    const kaikki = [];
    for (let t = 1; t <= 5; t++) [K.fysTaso(t), K.psyTaso(t, null)].forEach((r) => kaikki.push(r.nyt, r.askel));
    // ÄLY (peliäly-tasokorjaus 16.10.): askel-tekstit (ASKEL + ylläpito) ja tason 5 nyt ennallaan → erässä 2; tasojen 1–4 nyt + kaikki nimet ovat erässä 58 (sv odottaa)
    const E58 = JSON.parse(readFileSync(join(juuri, 'docs/i18n/sv_kaannoserae_58_gemini.json'), 'utf8')).osiot['lib.rubriikit'].rivit;
    kaikki.push(A.TASOT[5].nyt, A.YLLAPITO, ...Object.values(A.ASKEL));
    for (let t = 1; t <= 5; t++) { const r = A.alyTaso(t); expect(E58[r.nimi], 'erä 58: nimi ' + r.nimi).toBeTruthy(); if (t < 5) expect(E58[r.nyt], 'erä 58: nyt ' + r.nyt).toBeTruthy(); }
    ['inner_drive', 'coachability', 'resilience', 'focus', 'emotional_control'].forEach((k) => kaikki.push(K.psyTaso(1, { [k]: 3 }).vahvuus));
    const puuttuu = kaikki.filter((fi) => !rub[fi]);
    expect(puuttuu, UUSI_ERA).toEqual([]);
    Object.entries(rub).forEach(([avain, r]) => expect(r.fi).toBe(avain));
  });
  it('Pelaaja_v7 ei näytä ADAR/FYS/PSY-tasokuvauksia pelaajalle (palaute-näkyvyys 0a, 19.10.2026): ei alyTaso/fysTaso/psyTaso-kutsuja eikä r.nyt-renderöintiä', () => {
    const src = readFileSync(join(juuri, 'TalentMaster_Pelaaja_v7.html'), 'utf8');
    expect(src).not.toMatch(/TM_ADAR_RUBRIIKKI\.alyTaso\(/); expect(src).not.toMatch(/TM_KORTTI_RUBRIIKIT\.(fysTaso|psyTaso)\(/);
    expect(src).not.toMatch(/_p7RubT\(r\.(nyt|askel|vahvuus)\)/);
  });
  it('_p7RubT: sv-rivi → sv; ei riviä / ei tmLibT:tä → teksti ennallaan', () => {
    const src = readFileSync(join(juuri, 'TalentMaster_Pelaaja_v7.html'), 'utf8');
    const f = src.slice(src.indexOf('function _p7RubT('), src.indexOf('\n', src.indexOf('function _p7RubT(')));
    const aja = (win) => new Function('window', f + '\nreturn _p7RubT;')(win);
    expect(aja({ tmLibT: (s) => (s === 'x' ? 'Y' : undefined) })('x')).toBe('Y');
    expect(aja({ tmLibT: () => undefined })('x')).toBe('x');
    expect(aja({})('x')).toBe('x');
  });
});

describe('Gemini-erä 2 — lib.tm_kentta', () => {
  it('Kenttä-komponentin t(\'…\')-avaimet ja OSA_TILA-sanat ovat erässä', () => {
    const src = readFileSync(join(juuri, 'lib/tm_kentta.js'), 'utf8');
    const rivit2 = ERA.osiot['lib.tm_kentta'].rivit;
    const avaimet = new Set([...src.matchAll(/\bt\('([^']+)'\)/g)].map((m) => m[1]));
    const ot = src.match(/var OSA_TILA = \{([^}]*)\}/); [...ot[1].matchAll(/:\s*'([^']+)'/g)].forEach((m) => avaimet.add(m[1]));
    ['ydinvahvuus', 'sinun vahvuutesi'].forEach((k) => { expect(src).toContain("'" + k + "'"); avaimet.add(k); });   // ternary-avaimet
    expect([...avaimet].filter((k) => !rivit2[k])).toEqual([]);
  });
});
