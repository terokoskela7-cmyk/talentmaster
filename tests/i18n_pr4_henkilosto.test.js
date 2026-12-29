/* sv-läpiajo PR 4 — henkilöstösivut (Seura, ADAR-pikakortti, Pelihavainto) + VP: reititys, ADAR-tekstien lib, Gemini-erä 2 -kattavuus.
 * Code EI kirjoita ruotsia (CLAUDE.md §0): testit tarkistavat rakenteen ja fi-säilymisen, eivät sv-sisältöä. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { skannaaHtml, lataaSallitut, onSallittu } from '../tools/i18n/sv_staattinen.mjs';
import { createRequire as _kuoriReq } from 'module';
const { lueKuori } = _kuoriReq(import.meta.url)('../scripts/kuoren_lahde.js');   // Seura.html + seura/-osat (rivikattojen purku)

const require = createRequire(import.meta.url);
const juuri = join(dirname(fileURLToPath(import.meta.url)), '..');
const lue = (f) => lueKuori(f);
const ERA = JSON.parse(lue('docs/i18n/sv_kaannoserae_2.json'));
const { poimi } = require('../tools/i18n/reititin_avaimet.cjs');

describe('tmHT — henkilöstösivujen teksti-avainreititin', () => {
  const H = require('../lib/tm_henkilosto_i18n.js');
  it('fi (ei kieltä) ja kartaton avain → teksti ennallaan', () => {
    expect(H.tmHT('Ei vielä pelaajia')).toBe('Ei vielä pelaajia');
    expect(H.tmHT('tätä ei ole missään kartassa')).toBe('tätä ei ole missään kartassa');
  });
  it('sv-kartta on viety Gemini-erästä 2 (scripts/i18n_vie_sv_era2.cjs) ja vastaa erää (tests/i18n_era2_vienti.test.js)', () => {
    // erän 2 rivit − käytöstä poistetut (sv_era2_palautetaan.json: "Seuraava askel:" → Pikakortti käyttää "Harjoitusvinkki:", erä 59)
    const poistetut = JSON.parse(lue('docs/i18n/sv_era2_palautetaan.json')).rivit.filter((r) => r.osio === 'henkilosto_kartta' && r.syy.indexOf('poistettu') >= 0).length;
    const lisatyt = ['59', '60', '62', '63', '82', '86', '93', '94'].reduce((a, n) => a + Object.keys(JSON.parse(lue('docs/i18n/sv_kaannoserae_' + n + '_palautus.json')).osiot.henkilosto_kartta.rivit).length, 0);   // erät 59–63: uudet Pikakortin avaimet; erä 82: Seura-tuonti; erä 86: STATUS-merkit; erä 93: 8–9 v -esto; erä 94: B9 suostumuksen peruminen
    const lainat = (lue('lib/tm_henkilosto_i18n.js').match(/^\s*'(?:[^'\\]|\\.)*':\s*'(?:[^'\\]|\\.)*',\s*\/\/ laina:/gm) || []).length;   // B12: VP-/Master-kartasta sellaisenaan kopioidut rivit (tests/b12_seura_reititys.test.js)
    expect(lainat).toBe(9);
    const s98 = lue('lib/tm_henkilosto_i18n.js'), a98 = s98.indexOf('// sv-käännöserä 98 '), a99 = s98.indexOf('// sv-käännöserä 99 '), era98 = (s98.slice(a98, a99).match(/^\s*'(?:[^'\\]|\\.)*':\s*'/gm) || []).length;   // erä 98 (B12 Seura): vienti scripts/i18n_vie_sv_era98.cjs (tests/i18n_era98_vienti.test.js)
    const a100 = s98.indexOf('// sv-käännöserä 100 '), avain = /^\s*'(?:[^'\\]|\\.)*':\s*'/gm;
    const era99 = (s98.slice(a99, a100).match(avain) || []).length;   // erä 99 (B12 Seuran muodot): scripts/i18n_vie_sv_era99.cjs (tests/i18n_era99_vienti.test.js)
    const a103 = s98.indexOf('// sv-käännöserä 103 '), era100 = (s98.slice(a100, a103).match(avain) || []).length, a104 = s98.indexOf('// sv-käännöserä 104 '), era103 = (s98.slice(a103, a104).match(avain) || []).length, a107 = s98.indexOf('// sv-käännöserä 107 '), era104 = (s98.slice(a104, a107).match(avain) || []).length, a108 = s98.indexOf('// sv-käännöserä 108 '), era107 = (s98.slice(a107, a108).match(avain) || []).length, a119 = s98.indexOf('// sv-käännöserä 119 '), era108 = (s98.slice(a108, a119).match(avain) || []).length, era119 = (s98.slice(a119, s98.indexOf('\n  },', a119)).match(avain) || []).length;   // erä 119 (Kauden vaihto, 43 riviä, joista 4 jo kartassa → 39 uutta): scripts/i18n_vie_sv_era119.cjs
      // erä 108 (Arkistoidut-estoselitteet, 2 riviä): scripts/i18n_vie_sv_era108.cjs   // erä 107 (lista_seura, 18 riviä, joista 'Ei aktiivinen' jo kartassa → 17 uutta): scripts/i18n_vie_sv_era107.cjs   // erä 103 (sähköpostin vaihto): scripts/i18n_vie_sv_era103.cjs (tests/i18n_era103_vienti.test.js)
    //   // erä 100 (B12 Kaikki luvut): scripts/i18n_vie_sv_era100.cjs (tests/i18n_era100_vienti.test.js)
    expect(era98).toBe(57); expect(era99).toBe(121); expect(era100).toBe(127); expect(era103).toBe(7); expect(era104).toBe(1); expect(era107).toBe(17); expect(era108).toBe(2); expect(era119).toBe(39);
    expect(Object.keys(H.TM_HENKILOSTO_I18N.sv).length).toBe(Object.keys(ERA.osiot.henkilosto_kartta.rivit).length - poistetut + lisatyt + lainat + era98 + era99 + era100 + era103 + era104 + era107 + era108 + era119);
    expect(H.tmHT('Ei vielä pelaajia')).toBe('Ei vielä pelaajia');   // ilman kieltä (fi) teksti ennallaan
  });
  it('kolme henkilöstösivua lataa tmHT:n ennen ensimmäistä käyttöä', () => {
    for (const f of ['TalentMaster_Seura.html', 'TalentMaster_ADAR_Pikakortti.html', 'TalentMaster_Pelihavainto_Kentta.html']) {
      const src = lue(f);
      const a = src.indexOf('lib/tm_henkilosto_i18n.js'); expect(a, f).toBeGreaterThan(0);
      expect(src.indexOf('lib/tm_i18n_common.js'), f).toBeGreaterThan(0);
      expect(src.indexOf('lib/tm_i18n_common.js'), f).toBeLessThan(a);
      expect(src.indexOf('tmHT('), f).toBeGreaterThan(a);
    }
  });
  it('Pelihavainnon phT osoittaa tmHT:hen (yksi jaettu kartta)', () => {
    expect(lue('TalentMaster_Pelihavainto_Kentta.html')).toMatch(/function phT\(fi\) \{ return \(typeof tmHT === 'function'\) \? tmHT\(fi\) : fi; \}/);
  });
});

describe('ADAR-pikakortti — tekstit libissä (lib/tm_adar_tekstit.js)', () => {
  const T = require('../lib/tm_adar_tekstit.js');
  const alku = JSON.parse(readFileSync(join(juuri, 'tests/fixtures/adar_ph_tekstit_alkup.json'), 'utf8'));
  /* Peliäly-tasokorjaus 16.10.: D- ja R-tasokuvausten sekuntirajat poistettu tarkoituksella (rubriikin aikarajat vihjeiksi, ei mittauksiksi). Muu fi (q, tip, A/Act-kuvaukset) ennallaan. */
  const KORJATUT_D = { D: { 1: 'Epäröi pitkään tai valitsee toistuvasti väärin.', 2: 'Ratkaisee kohtuullisen nopeasti, oikein yli puolessa tilanteista.', 3: 'Ratkaisee nopeasti ja johdonmukaisesti oikein.' },
    R: { 1: 'Jää virheeseen kiinni ja putoaa pelistä pitkäksi aikaa.', 2: 'Palaa peliin, mutta isot virheet vievät hetkeksi pois.', 3: 'Palaa peliin heti; virhe ei näy seuraavassa tilanteessa.' } };
  it('fi-tekstit täsmäävät alkuperäisiin PH_TEKSTIT-vakioihin (fixture) paitsi 6 tarkoituksellista D/R-kuvausmuutosta — muu fi ei muutu', () => {
    for (const dim of ['A', 'D', 'Act', 'R']) {
      const k = T.tmAdarKortti(dim, (x) => x);
      expect(k.q, dim).toBe(alku.PH_TEKSTIT[dim].q);
      expect(k.d, dim).toEqual(KORJATUT_D[dim] || alku.PH_TEKSTIT[dim].d);
      expect(k.tip, dim).toEqual(dim === 'R' ? Object.assign({}, alku.PH_TEKSTIT.R.tip, { 2: 'Sovi yhteinen reagointitapa, esim. taputus ja seuraava tehtävä.' }) : alku.PH_TEKSTIT[dim].tip);   // K1d (20.10.2026): R = Reagointi → vinkki 2 ei enää "palautumisele"
    }
    for (const dim of ['D', 'R']) for (const n of [1, 2, 3]) expect(KORJATUT_D[dim][n], dim + n).not.toBe(alku.PH_TEKSTIT[dim].d[n]);   // muutos on todellinen
  });
  it('D/R-kuvauksissa ei sekuntirajoja (kellotus pois: ei "s"-lukuja)', () => {
    for (const dim of ['D', 'R']) for (const n of [1, 2, 3]) expect(T.FI['adar_' + dim + '_d' + n], dim + n).not.toMatch(/\d+\s*(s\b|sek)/);
    expect(T.FI.adar_D_v1 + T.FI.adar_D_v3).not.toMatch(/\d/);
  });
  it('tr-funktio ohjaa jokaisen tekstin (sv-reitti): tr saa polkuavaimen ja tulos käytetään', () => {
    const k = T.tmAdarKortti('A', (a) => '«' + a + '»');
    expect(k.q).toBe('«adar_A_q»');
  });
  it('Gemini-erä 2: lib.tm_adar_tekstit kattaa jokaisen FI-avaimen ja fi täsmää', () => {
    const r = ERA.osiot['lib.tm_adar_tekstit'].rivit;
    /* erä 61 (pelitilanne, Vaihe 1) lisäsi uudet avaimet omaan erään → erä 2 kattaa FI:n ilman niitä */
    const E61 = JSON.parse(lue('docs/i18n/sv_kaannoserae_61_gemini.json')).osiot['lib.tm_adar_tekstit'].rivit;
    Object.keys(E61).forEach((a) => { expect(r[a], a + ' ei kuulu erään 2').toBeUndefined(); expect(E61[a].fi, a).toBe(T.FI[a]); });
    expect(Object.keys(r).sort()).toEqual(Object.keys(T.FI).filter((a) => !E61[a]).sort());
    // erän 2 rivit, joiden fi muuttui (peliäly-tasokorjaus) → uusi fi + odottava sv erässä 58 (vanha sv poistettu libistä)
    const E58 = JSON.parse(lue('docs/i18n/sv_kaannoserae_58_gemini.json')).osiot['lib.tm_adar_tekstit'].rivit;
    Object.keys(T.FI).filter((a) => !E61[a]).forEach((a) => { if (E58[a]) { expect(E58[a].fi, a).toBe(T.FI[a]); expect(r[a].fi, a).not.toBe(T.FI[a]); } else if (['adar_R_tip2', 'adar_partitiivi_r'].includes(a)) expect(r[a].fi, a).not.toBe(T.FI[a]);   /* K1d: R = Reagointi; uusi fi erässä 80 */ else expect(r[a].fi, a).toBe(T.FI[a]); });
    expect(Object.keys(E58).sort()).toEqual(['adar_D_d1', 'adar_D_d2', 'adar_D_d3', 'adar_D_v1', 'adar_D_v3', 'adar_R_d1', 'adar_R_d2', 'adar_R_d3']);
  });
  it('ADAR SW: uudet tiedostot allowlistissa ja cache nostettu', () => {
    const sw = lue('sw_adar.js');
    ['tm_lang', 'tm_i18n_common', 'tm_lib_i18n', 'tm_henkilosto_i18n', 'tm_adar_tekstit'].forEach((n) => expect(sw, n).toContain(n));
    expect(sw).toContain("const CACHE = 'tm-adar-dev';");   // QG-2: deploy laskee nimen
  });
});

describe('Gemini-erä 2 — PR 4 -osiot (VP, henkilöstö, jäännökset)', () => {
  const KARTAT_VP = [['lib/tm_vp_i18n.js', 'TM_VP_I18N'], ['lib/tm_i18n_common.js', 'TM_I18N_COMMON'], ['lib/tm_lib_i18n.js', 'TM_LIB_I18N']];
  const KARTAT_HENK = [['lib/tm_henkilosto_i18n.js', 'TM_HENKILOSTO_I18N'], ['lib/tm_i18n_common.js', 'TM_I18N_COMMON'], ['lib/tm_lib_i18n.js', 'TM_LIB_I18N']];
  const ei = (t) => /^(var\(|#)/.test(t) || /^[:%]/.test(t) || t.length < 2;
  it('vp_kartta kattaa jokaisen vpT-avaimen jolla ei ole sv-riviä (aja: node scripts/i18n_luo_gemini_era.cjs)', () => {
    const p = poimi({ juuri, tiedostot: ['TalentMaster_VP_v25.html'], routerit: ['vpT', '_mT'], kartat: KARTAT_VP, taulukot: ['TM_TESTI_OHJEET', '_ONB_VP', '_PHV_LABEL', '_VP_POS_NIMI', '_TAL_LAJINIMI', '_VP_HH_FOKUS_NIMI', '_VP_OHJ_PHV_NIMI', '_JSV_HH_TEEMA', 'TK_LAJI_NIMET', '_VKO_LASNA', '_JA_POSRYHMA'] });
    const rivit = Object.assign({}, ERA.osiot.vp_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_4.json')).osiot.vp_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_5.json')).osiot.vp_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_6.json')).osiot.vp_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_7.json')).osiot.vp_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_9.json')).osiot.vp_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_15.json')).osiot.vp_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_16.json')).osiot.vp_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_17.json')).osiot.vp_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_18.json')).osiot.vp_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_20.json')).osiot.vp_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_80_gemini.json')).osiot.vp_kartta.rivit);   // erä 80 (K1d) uudet/korvattavat rivit; erä 2 suljettu → uudet avaimet erässä 4
    const puuttuu = p.puuttuu.filter((t) => !ei(t) && !rivit[t]);
    expect(puuttuu).toEqual([]);
  });
  it('henkilosto_kartta kattaa Seuran, ADARin ja Pelihavainnon tmHT/phT-avaimet', () => {
    const p = poimi({ juuri, tiedostot: ['TalentMaster_Seura.html', 'TalentMaster_ADAR_Pikakortti.html', 'TalentMaster_Pelihavainto_Kentta.html'], routerit: ['tmHT', 'phT'], kartat: KARTAT_HENK });
    const rivit = ERA.osiot.henkilosto_kartta.rivit, E59 = Object.assign({}, JSON.parse(lue('docs/i18n/sv_kaannoserae_59_gemini.json')).osiot.henkilosto_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_60_gemini.json')).osiot.henkilosto_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_62_gemini.json')).osiot.henkilosto_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_63_gemini.json')).osiot.henkilosto_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_82_gemini.json')).osiot.henkilosto_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_86_gemini.json')).osiot.henkilosto_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_93_gemini.json')).osiot.henkilosto_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_119_gemini.json')).osiot.henkilosto_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_103_gemini.json')).osiot.henkilosto_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_104_gemini.json')).osiot.henkilosto_kartta.rivit, JSON.parse(lue('docs/i18n/sv_kaannoserae_107_gemini.json')).osiot.henkilosto_kartta.rivit);   // 104: Google-tunnus (sv odottaa Geminiä)   // 103: sähköpostin vaihto (sv odottaa Geminiä)   // 93: 8–9 v -esto (sv odottaa Geminiä)   // erät 59 + 60 + 62 + 82 (Seura-tuonti; sv odottaa PM:ää): uudet Pikakortin avaimet (62: sv odottaa)
    expect(p.puuttuu.filter((t) => !ei(t) && !rivit[t] && !E59[t])).toEqual([]);
  });
  it('#892:n jäännökset mukana: ts_otsikko, Förening-rivit, kausifokus, VP×Master', () => {
    expect(ERA.osiot['lib.tm_tanaan_signaali'].rivit.ts_otsikko.fi).toBe('Seuraava askel');
    expect(Object.keys(ERA.osiot['jaannos.seura_forening'].rivit).length).toBeGreaterThan(20);
    expect(ERA.osiot['jaannos.kausifokus'].rivit['vp:Kehityskaari (kausifokus)']).toBeTruthy();
    const vm = ERA.osiot['jaannos.vp_master'].rivit; expect(Object.keys(vm).length).toBeGreaterThan(50);
    Object.values(vm).forEach((r) => { expect(r.sv_vp).toBeTruthy(); expect(r.sv_master).toBeTruthy(); expect(r.sv_vp).not.toBe(r.sv_master); });
  });
  it('termistölisäykset mukana (ADAR-termit + pelihavainto/otteluhavainnointi/ottelutarkkailu)', () => {
    const k = ERA.termisto.kaannettava;
    ['Havainnointi', 'Päätös / Päätöksenteko', 'Toteutus', 'Reagointi', 'Pelihavainto', 'Otteluhavainnointi', 'Ottelutarkkailu'].forEach((t) => expect(k[t === 'Reagointi' ? 'Palautuminen' : t], t).toBeTruthy());   // K1d: R = Reagointi (erän 2 rivin avain oli 'Palautuminen')
  });
  it('jokaisella PR 4 -rivillä on fi ja sv on merkkijono (tyhjä kunnes Gemini täyttää)', () => {
    for (const o of ['vp_kartta', 'henkilosto_kartta', 'lib.tm_adar_tekstit', 'lib.tm_pelihavainto_valinta', 'lib.tm_havaintohistoria', 'jaannos.seura_forening', 'jaannos.kausifokus', 'jaannos.vp_master']) {
      Object.entries(ERA.osiot[o].rivit).forEach(([a, r]) => { expect(typeof r.sv, o + ' ' + a).toBe('string'); if (!o.startsWith('jaannos.vp_master')) expect(r.fi, o + ' ' + a).toBeTruthy(); });
    }
  });
});

describe('VP ja Seura — reititysmittaus', () => {
  const S = lataaSallitut();
  it('VP_v25: ei reitittämätöntä suomea (sallitut poislukien)', () => {
    const { loydot } = skannaaHtml(lue('TalentMaster_VP_v25.html'), 'TalentMaster_VP_v25.html');
    expect(loydot.filter((f) => !onSallittu(f, S)).map((f) => f.rivi + ' ' + f.teksti.slice(0, 60))).toEqual([]);
  });
  it('Seura: reitittämättömiä korkeintaan raportoidun jäännöksen verran (kasvukatto — vain pienenee)', () => {
    const { loydot } = skannaaHtml(lue('TalentMaster_Seura.html'), 'TalentMaster_Seura.html');
    const jaljella = loydot.filter((f) => !onSallittu(f, S));
    const raportoitu = lue('docs/i18n/seura_reitittamatta_jaljella.tsv').trim().split('\n').length;
    expect(jaljella.length, 'päivitä docs/i18n/seura_reitittamatta_jaljella.tsv jos jäännös pieneni').toBeLessThanOrEqual(raportoitu);
  });
});
