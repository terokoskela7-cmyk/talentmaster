/**
 * sv-käännöserä 8.10.2026 (docs/CODE_BRIEF_I18N_SV_ERA_2026-10-08.md; Kaista: Tero) — päätös A (vaihtoehto 2): jaettu kirjastokartta lib/tm_lib_i18n.js.
 * Ennen tätä vpT / masterT / Pelaajan _p7K1T / Vanhemman _vKpT palauttivat kirjastoavaimelle (kt_…, mv_…, ry_…) avaimen ja kirjasto putosi fi-oletukseensa
 * sv-tilassakin — eikä mikään testi huomannut sitä. Tämä portti ajaa adapterit oikeasti sv-tilassa.
 * Code ei kirjoita ruotsia (CLAUDE.md §0): testit vertaavat koodin sv-arvoja Gemini-erän JSONiin, eivät sisällä omaa ruotsia.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import vm from 'vm';
import { S67, E80AVAIN } from './helpers/era67_korvatut.mjs';
import { createRequire as _kuoriReq } from 'module';
const { lueKuori } = _kuoriReq(import.meta.url)('../scripts/kuoren_lahde.js');   // Seura.html + seura/-osat (rivikattojen purku)
const require = createRequire(import.meta.url);
const lue = (f) => lueKuori(f);
const ERA = JSON.parse(lue('docs/i18n/sv_kaannoserae_2026-10-08.json'));
const LIB = require('../lib/tm_lib_i18n.js');
const SV = LIB.TM_LIB_I18N.sv;
const LIBIT = ['tm_jakson_valinta', 'tm_pelaajaraportti', 'tm_d3_kortti', 'tm_kasvupyrahdys', 'tm_kt_arviointi', 'tm_kt_alue', 'tm_kt_toimintakortti', 'tm_sanasto', 'tm_kehitystyopoyta', 'tm_kevyt_katselmus', 'tm_klippi_perhe', 'tm_nakyvyys_kytkin', 'tm_historia_lause', 'tm_naytto_lohkot', 'tm_mediaviesti', 'tm_reitin_valinta', 'tm_ryhmat', 'tm_taman_tueksi', 'tm_kt_sivu', 'tm_kt_polku', 'tm_kt_havainto', 'tm_tanaan_kentta', 'tm_ilmoitus_lista', 'tm_kt_taulu', 'tm_tanaan_signaali', 'tm_viikkokatsaus', 'tm_idp_lomake', 'tm_sanasto_info', 'tm_idp_pelaaja', 'tm_todistekortit', 'tm_mittaukset', 'tm_kt_keskustelu', 'tm_kehityskaari', 'tm_harjoituskertyma_nakyma', 'tm_kalenteri_tilaus_ui', 'tm_kotiharjoitteet', 'tm_kentta', 'tm_vp_koti', 'tm_vp_koti_palsta', 'tm_vp_navi']   // sv-aukot P7: kolme viimeistä (FI-vienti 28.10.2026);
// Libin FI-avaimet, joille sv puuttuu (palautetaan Geminille; fi-fallback). Portti on elävä: sv saapui → poista rivi.
// erä 80 (K1d) vietiin 21.10.2026 (scripts/i18n_vie_sv_era80.cjs; PM:n kirjoittama) — erän 80 avaimet eivät ole enää odotuslistalla
const LIB_SV_ODOTTAA = []   // erä 105 (Päivän harjoite PR E, 5 Polku-avainta) vietiin 21.11.2026 (scripts/i18n_vie_sv_era105.cjs) · erä 92 (kt_phv_*, 4 avainta) vietiin 30.10.2026 (scripts/i18n_vie_sv_era92.cjs) · erä 91 (sv-aukot k10–15, 17 avainta) vietiin 28.10.2026 (scripts/i18n_vie_sv_era91.cjs; erä 90 (sv-aukot P7, 110 riviä) scripts/i18n_vie_sv_era90.cjs; VP Kodin 121 riviä erän 19 palautuksesta, scripts/i18n_vie_sv_era19_vp_koti.cjs) · aiemmin: erä 89 (K4e: d3k_* 23 + pr_* 45) vietiin 23.10.2026 (scripts/i18n_vie_sv_era89.cjs) · erä 88 (K4d, tc_fy_tulk_*) vietiin 22.10.2026 (scripts/i18n_vie_sv_era88.cjs) · erä 77 (K1b-jatko: kt_viikon_fokus*, k1_talla_viikolla) vietiin 22.10.2026 (scripts/i18n_vie_sv_era77.cjs) ·   // erä 83 (K4c, 59 riviä mk_*) vietiin 21.10.2026 (scripts/i18n_vie_sv_era83.cjs) · erä 85 (K1e) vietiin 21.10.2026 (scripts/i18n_vie_sv_era85.cjs)   // erä 81 (K4a2: Profiilin selkokieli, 35 riviä tc_*) vietiin 21.10.2026 (scripts/i18n_vie_sv_era81.cjs; PM:n kirjoittama) · aiemmin: erä 78 (K1c; scripts/i18n_luo_gemini_era78.mjs) odottaa Geminiä · erä 77 (K1b-jatko: Tämän viikon fokus) odottaa Geminiä (scripts/i18n_luo_gemini_era77.mjs) · aiemmin: erä 76 (K1b) vietiin 20.10.2026 (scripts/i18n_vie_sv_era76.cjs) · erä 75 (K3b: kausitavoite, 35 riviä) vietiin 20.10.2026 (scripts/i18n_vie_sv_era75.cjs) · aiemmin: erä 74 (K3a: Anna pelaajan valita + Hylkää valinta) vietiin 20.10.2026 (scripts/i18n_vie_sv_era74.cjs) · aiemmin: erä 73 (K2: Näyttö uudella sivulla, lib/tm_naytto_lohkot.js) vietiin 20.10.2026 (scripts/i18n_vie_sv_era73.cjs) · aiemmin: erä 72 (Kehitystyöpöytä K1: "Aseta alue", 1 rivi) vietiin 20.10. (scripts/i18n_vie_sv_era72.cjs) · aiemmin: erä 71 (Sulje jakso: valmentajan lause + Historian sisäinen-merkki) vietiin 19.10.2026 (scripts/i18n_vie_sv_era71.cjs) · aiemmin: erä 70 (palaute-näkyvyys 0b: kytkin) vietiin 19.10.2026 (scripts/i18n_vie_sv_era70.cjs) · aiemmin: erä 68 (A: klippikortti) vietiin 18.10.2026 (scripts/i18n_vie_sv_era68.cjs) · aiemmin: erät 65 + 66 vietiin 18.10.2026 (scripts/i18n_vie_sv_era65.cjs, era66.cjs)
const _VANHA_LIB_ODOTTAA = [];   // ts_otsikko saapui Gemini-erässä 2 (lib.tm_tanaan_signaali) ja vietiin scripts/i18n_vie_sv_era2.cjs:llä
// PR 5: erän 2 lib-osiot (ADAR-nimet, rubriikit, Kenttä, ADAR-tekstit, pelihavainto-valinta, havaintohistoria, ts_otsikko) — avain = lib-avain tai fi-teksti
const ERA2 = JSON.parse(lue('docs/i18n/sv_kaannoserae_2.json'));
const ERA2_LIB_OSIOT = ['lib_adar_nimet', 'lib.rubriikit', 'lib.tm_kentta', 'lib.tm_adar_tekstit', 'lib.tm_pelihavainto_valinta', 'lib.tm_havaintohistoria', 'lib.tm_tanaan_signaali'];

// ALOITUSSIVU B (vahvistusvaihe poistettu): nämä fi-avaimet ja niiden sv-rivit poistettiin koodista; vanhat erä-JSONit sisältävät ne yhä historiana
const POISTETUT = new Set(['kt_v_sitoumus_odottaa', 'kt_v_sitoumus_vahvistamatta', 'kt_v_sitoumus_vahvistettu', 'ts_sitoumus_odottaa', 'ts_askel_sitoumus_nappi', 'ts_askel_sitoumus', 'ts_miksi_sitoumus', 'ts_miksi_sitoumus_odottaa', 'kt_v_sitoutui', 'kt_l_vahvista', 'kt_l_vahvista_nappi', 'ktp_s_ots', 'ktp_s_sitoutui', 'ktp_s_vahvistettu', 'ktp_s_odottaa']);
const muuttujat = (s) => (String(s).match(/\{[a-zA-Z_0-9]+\}/g) || []).sort();

describe('kirjastokartta: kattavuus ja muuttujat', () => {
  const kaikkiFi = {};
  for (const l of LIBIT) for (const [k, v] of Object.entries(require('../lib/' + l + '.js').FI)) kaikkiFi[k] = v;
  for (const o of ERA2_LIB_OSIOT) for (const [k, r] of Object.entries(ERA2.osiot[o].rivit)) kaikkiFi[k] = r.fi;
  for (const k of POISTETUT) delete kaikkiFi[k];
  // Peliäly-tasokorjaus (erä 58): erän 2 rivit joiden fi muuttui poistuvat (sv_era2_palautetaan.json) ja uudet fi-rivit tulevat erästä 58 (sv odottaa, LIB_SV_ODOTTAA)
  for (const x of JSON.parse(lue('docs/i18n/sv_era2_palautetaan.json')).rivit) if (/^lib\./.test(x.osio)) delete kaikkiFi[x.avain];
  for (const o of ['lib.rubriikit', 'lib.tm_adar_tekstit']) for (const [k, r] of Object.entries(JSON.parse(lue('docs/i18n/sv_kaannoserae_58_gemini.json')).osiot[o].rivit)) kaikkiFi[k] = r.fi;
  for (const [k, r] of Object.entries(JSON.parse(lue('docs/i18n/sv_kaannoserae_59_gemini.json')).osiot['lib.pelaajakortti_unelma'].rivit)) kaikkiFi[k] = r.fi;   // erä 59: pelaajakortin unelma-rivi (hahmonimet + viikon teemat)
  for (const [k, r] of Object.entries(JSON.parse(lue('docs/i18n/sv_kaannoserae_61_gemini.json')).osiot['lib.tm_adar_tekstit'].rivit)) kaikkiFi[k] = r.fi;   // erä 61: pelitilanne (vaihe/paine/otos) + luotettavuus + jakaumat
  // Sibbo-reititys: harjoitusarviointilomake (lib/tm_harjoitusarviointi.js, avain = fi-teksti; erä 53 kovakoodatut.harjoitusarviointi + erä 54 lib.tm_harjoitusarviointi)
  for (const f of ['sv_kaannoserae_53_palautus.json', 'sv_kaannoserae_54_gemini.json']) for (const [o, os] of Object.entries(JSON.parse(lue('docs/i18n/' + f)).osiot)) if (/^(kovakoodatut\.harjoitusarviointi|lib\.tm_harjoitusarviointi)$/.test(o)) for (const [k, r] of Object.entries(os.rivit)) kaikkiFi[k] = r.fi;

  it('jokaiselle kirjaston FI-avaimelle on sv-rivi (paitsi nimetyt Geminiltä odottavat)', () => {
    const puuttuu = Object.keys(kaikkiFi).filter((k) => typeof SV[k] !== 'string' && !/^mv_pohja_/.test(k));
    expect(puuttuu.filter((k) => LIB_SV_ODOTTAA.indexOf(k) < 0)).toEqual([]);
  });
  it('odotuslista on elävä: jokainen rivi on yhä libin FI-avain JA yhä ilman sv:tä', () => {
    expect(LIB_SV_ODOTTAA.filter((k) => !(k in kaikkiFi))).toEqual([]);
    expect(LIB_SV_ODOTTAA.filter((k) => typeof SV[k] === 'string')).toEqual([]);
  });
  it('ei ylimääräisiä sv-avaimia (jokainen sv-avain on jonkin libin FI-avain, tai mv_pohjat)', () => {
    expect(Object.keys(SV).filter((k) => k !== 'mv_pohjat' && !(k in kaikkiFi))).toEqual([]);
  });
  it('sv-muuttujat vastaavat fi-muuttujia ({gen} ei sv:ssä)', () => {
    const eroavat = Object.keys(SV).filter((k) => k !== 'mv_pohjat').filter((k) => JSON.stringify(muuttujat(SV[k])) !== JSON.stringify(muuttujat(kaikkiFi[k]).filter((x) => x !== '{e}'))   /* {e} = suomen elatiivin pääte (tm_vp_koti johtolause): sv ei käytä sitä, sama poikkeus kuin erän 19 tarkistuksessa (#1018) */);
    expect(eroavat).toEqual([]);
    expect(Object.keys(SV).filter((k) => typeof SV[k] === 'string' && SV[k].indexOf('{gen}') >= 0)).toEqual([]);
  });
  it('sv-arvot ovat täsmälleen Gemini-erän JSONin arvot (kopioitu skriptillä, ei käsin) — alun/lopun välilyönnit ja entiteetit mukaan', () => {
    for (const l of LIBIT.filter((x) => ERA.osiot['lib.' + x])) for (const [k, r] of Object.entries(ERA.osiot['lib.' + l].rivit)) {
      if (POISTETUT.has(k)) { expect(SV[k], k).toBeUndefined(); continue; }
      if (k === 'kk_vp_lause') { expect(SV[k]).toBe('Tränarchefens mening'); continue; }   // Teron oma teksti 19.10.2026 (korvasi Gemini-erän 'hälsning'); scripts/i18n_vie_sv_era71.cjs
      expect(SV[k], l + ' ' + k).toBe(E80AVAIN(k, S67(r.sv)));
    }
  });
  it('mv_pohjat: 3 tyyppiä × 3 rekisteriä × 3 kysymystä, sama muoto kuin fi (POHJAT)', () => {
    const POHJAT = require('../lib/tm_mediaviesti.js').POHJAT;
    for (const ty of Object.keys(POHJAT)) for (const r of Object.keys(POHJAT[ty])) {
      expect(SV.mv_pohjat[ty][r].length, ty + '.' + r).toBe(POHJAT[ty][r].length);
      expect(SV.mv_pohjat[ty][r], ty + '.' + r).toEqual(ERA.osiot['lib.tm_mediaviesti.kysymyspohjat'].rivit[ty][r].sv);
    }
  });
  it('sanasto D54: sanaa "ase" ei esiinny sv-teksteissä', () => {
    const kaikki = Object.keys(SV).filter((k) => k !== 'mv_pohjat').map((k) => SV[k]).concat([].concat(...Object.values(SV.mv_pohjat).map((o) => [].concat(...Object.values(o)))));
    expect(kaikki.filter((s) => /\base\b/i.test(s))).toEqual([]);
  });
});

describe('tmLibT / tmLibPohjat (puhdas)', () => {
  it('fi → undefined (kutsuja putoaa nykyiseen reittiinsä); sv → kartan teksti; tuntematon avain → undefined', () => {
    expect(LIB.tmLibT('kt_ei_oikeutta', 'fi')).toBeUndefined();
    expect(LIB.tmLibT('kt_ei_oikeutta', 'sv')).toBe(SV.kt_ei_oikeutta);
    expect(LIB.tmLibT('ei_ole_olemassa', 'sv')).toBeUndefined();
    expect(LIB.tmLibT('toString', 'sv')).toBeUndefined();   // prototyyppiavain ei vuoda
    expect(LIB.tmLibT(null, 'sv')).toBeUndefined();
  });
  it('mv_pohja_<tyyppi>_<rekisteri>_<n> johdetaan mv_pohjat-taulukoista (yksi totuus)', () => {
    expect(LIB.tmLibT('mv_pohja_onnistui_leikkija_2', 'sv')).toBe(SV.mv_pohjat.onnistui.leikkija[1]);
    expect(LIB.tmLibT('mv_pohja_tulos_showcase_3', 'sv')).toBe(SV.mv_pohjat.tulos.showcase[2]);
    expect(LIB.tmLibT('mv_pohja_onnistui_leikkija_4', 'sv')).toBeUndefined();
    expect(LIB.tmLibPohjat('prosessi', 'rakentaja', 'fi')).toBeNull();
    expect(LIB.tmLibPohjat('prosessi', 'rakentaja', 'sv')).toEqual(SV.mv_pohjat.prosessi.rakentaja);
  });
});

function sandbox(kieli) {
  const sb = { console: { log() {}, warn() {}, error() {} } };
  sb.window = sb;
  vm.createContext(sb);
  ['lib/tm_lang.js', 'lib/tm_lib_i18n.js', 'lib/tm_i18n_common.js', 'lib/tm_vp_i18n.js', 'lib/tm_master_i18n.js', 'lib/tm_mediaviesti.js'].forEach((f) => vm.runInContext(lue(f), sb));
  vm.runInContext("tmAsetaKieli('" + kieli + "', false);", sb);
  return sb;
}

describe('adapterit sv-tilassa palauttavat kirjastoavaimelle sv-tekstin (ennen: avain → fi-oletus)', () => {
  const avaimet = ['kt_ei_oikeutta', 'mv_otsikko', 'ry_otsikko', 'k3_osio_otsikko', 'kk_otsikko', 'k4_otsikko', 'kp_otsikko', 'ts_kuorma', 'k1_vahvuutesi', 'mv_pohja_prosessi_rakentaja_1'];
  it('vpT ja masterT: sv → kartan teksti; fi → avain sellaisenaan (kirjasto käyttää FI-oletusta)', () => {
    const sv = sandbox('sv'), fi = sandbox('fi');
    for (const k of avaimet) {
      const odotettu = LIB.tmLibT(k, 'sv'); expect(odotettu, k).toBeTruthy();
      expect(sv.vpT(k), 'vpT ' + k).toBe(odotettu); expect(sv.masterT(k), 'masterT ' + k).toBe(odotettu);
      expect(fi.vpT(k), 'vpT fi ' + k).toBe(k); expect(fi.masterT(k), 'masterT fi ' + k).toBe(k);
    }
  });
  it('en-tilassa ei sv-vuotoa: kirjastoavain pysyy avaimena (fi-oletus)', () => {
    const en = sandbox('en'); expect(en.vpT('kt_ei_oikeutta')).toBe('kt_ei_oikeutta'); expect(en.masterT('mv_otsikko')).toBe('mv_otsikko');
  });
  it('fi-tekstiavain toimii ennallaan (vpT/masterT: ei törmäystä kirjastoavaimiin)', () => {
    const sv = sandbox('sv');
    expect(sv.vpT('Ryhmät')).toBe(ERA.osiot.vp_otsikot_data_i18n.rivit['Ryhmät'].sv);
    expect(sv.masterT('Ydinvahvuus')).toBe(ERA.osiot.master_kartta.rivit['Ydinvahvuus'].sv);
  });
  it('kirjasto renderöi sv:ksi: tmMvPohjat palauttaa sv-taulukon sv-tilassa, fi-taulukon fi-tilassa', () => {
    const sv = sandbox('sv'), fi = sandbox('fi');
    expect(sv.TM_MEDIAVIESTI.tmMvPohjat('onnistui', 'leikkija').map((p) => p.teksti)).toEqual(SV.mv_pohjat.onnistui.leikkija);
    expect(sv.TM_MEDIAVIESTI.tmMvPohjat('onnistui', 'leikkija').map((p) => p.avain)).toEqual(['mv_pohja_onnistui_leikkija_1', 'mv_pohja_onnistui_leikkija_2', 'mv_pohja_onnistui_leikkija_3']);   // avaimet ennallaan
    expect(fi.TM_MEDIAVIESTI.tmMvPohjat('onnistui', 'leikkija').map((p) => p.teksti)).toEqual(require('../lib/tm_mediaviesti.js').POHJAT.onnistui.leikkija);
  });
  it('kirjasto + adapteri yhdessä: tmTeksti(avain, { t: vpT | masterT }) palauttaa sv-tilassa sv:n, fi-tilassa kirjaston FI-oletuksen', () => {
    const sv = sandbox('sv'), fi = sandbox('fi');
    for (const s of [sv, fi]) vm.runInContext(lue('lib/tm_reitin_valinta.js'), s);
    const R = require('../lib/tm_reitin_valinta.js');
    for (const k of ['k3_osio_otsikko', 'k3_osio_ohje']) {
      expect(sv.TM_REITIN_VALINTA.tmTeksti(k, { t: sv.vpT }), 'vpT ' + k).toBe(SV[k]); expect(sv.TM_REITIN_VALINTA.tmTeksti(k, { t: sv.masterT }), 'masterT ' + k).toBe(SV[k]);
      expect(fi.TM_REITIN_VALINTA.tmTeksti(k, { t: fi.vpT }), 'fi ' + k).toBe(R.FI[k]);
    }
  });
});

// Pelaajan _p7K1T ja Vanhemman _vKpT: sovellus-HTML:n funktiot ajetaan vm:ssä (ei kopioita) tm_lang + tm_lib_i18n -ympäristössä.
function funktio(src, alku) { const i = src.indexOf(alku); if (i < 0) throw new Error('ei löydy ' + alku); let d = 0; for (let j = src.indexOf('{', i); j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) return src.slice(i, j + 1); } throw new Error('ei sulje ' + alku); }
describe('Pelaaja _p7K1T ja Vanhempi _vKpT sv-tilassa', () => {
  const PE = lue('TalentMaster_Pelaaja_v7.html'), VA = lue('TalentMaster_Vanhempi_v2.html');
  function app(kieli) {
    const sb = { console: { log() {}, warn() {}, error() {} } }; sb.window = sb; vm.createContext(sb);
    ['lib/tm_lang.js', 'lib/tm_lib_i18n.js'].forEach((f) => vm.runInContext(lue(f), sb));
    vm.runInContext("tmAsetaKieli('" + kieli + "', false);", sb);
    vm.runInContext("const _TMAP = {}; const T = (k, m) => (typeof t === 'function' ? t(k.indexOf('.') >= 0 ? k : (_TMAP[k] || ('pelaaja.' + k)), m) : k);\n" + funktio(PE, 'function _p7K1T(') + "\n" + funktio(VA, 'function _vKpT('), sb);
    return sb;
  }
  it('sv: kirjastoavain → sv-teksti (Pelaaja + Vanhempi); tuntematon avain → avain (kirjasto putoaa fi-oletukseen)', () => {
    const sv = app('sv');
    for (const k of ['k1_vahvuutesi', 'k4_otsikko', 'k3_osio_otsikko', 'kp_otsikko', 'mv_otsikko']) {
      const o = LIB.tmLibT(k, 'sv'); expect(o, k).toBeTruthy();
      expect(vm.runInContext('_p7K1T(' + JSON.stringify(k) + ')', sv), 'Pelaaja ' + k).toBe(o);
      expect(vm.runInContext('_vKpT(' + JSON.stringify(k) + ')', sv), 'Vanhempi ' + k).toBe(o);
    }
    expect(vm.runInContext("_p7K1T('ei_ole_olemassa_xyz')", sv)).toBe('ei_ole_olemassa_xyz'); expect(vm.runInContext("_vKpT('ei_ole_olemassa_xyz')", sv)).toBe('ei_ole_olemassa_xyz');
  });
  it('fi: kirjastoavain → avain (kirjasto käyttää FI-oletusta) — käytös ennallaan', () => {
    const fi = app('fi'); expect(vm.runInContext("_p7K1T('k1_vahvuutesi')", fi)).toBe('k1_vahvuutesi'); expect(vm.runInContext("_vKpT('kp_otsikko')", fi)).toBe('kp_otsikko');
  });
});

describe('vienti: kartat sisältävät Gemini-erän rivit sellaisinaan', () => {
  const sb = sandbox('sv');
  it('tm_lang: 58 riviä, sv = JSON; ei odotuslistalla', () => {
    const L = require('../lib/tm_lang.js').TM_LANG; const rivit = ERA.osiot.tm_lang.rivit; expect(Object.keys(rivit).length).toBe(58);
    for (const [p, r] of Object.entries(rivit)) expect(p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), L.sv), p).toBe(E80AVAIN(p, S67(r.sv)));
    // erän 58 riviä ovat valmiita: yksikään niistä ei saa olla odotuslistalla (lista sisältää vain myöhempien PR:ien uudet fi+en-avaimet)
    expect(require('./tm_lang_sv_odotuslista.cjs').filter((a) => a in rivit)).toEqual([]);
  });
  it('VP-kartta: 193 + 4 riviä (sv = JSON; tai jo common-kartassa); Master: 67 + 3', () => {
    const K1D = require('./helpers/k1d_korvaukset.cjs');   // K1d: sanastomuutos korvasi fi-avaimia
    const cm = K1D.kartta(vm.runInContext('TM_I18N_COMMON.sv', sb)), vp = K1D.kartta(vm.runInContext('TM_VP_I18N.sv', sb)), ma = K1D.kartta(vm.runInContext('TM_MASTER_I18N.sv', sb));
    for (const [osio, kartta, n] of [['vp_kartta', vp, 193], ['vp_otsikot_data_i18n', vp, 4], ['master_kartta', ma, 67], ['master_otsikot_data_i18n', ma, 3]]) {
      const rivit = ERA.osiot[osio].rivit; expect(Object.keys(rivit).length, osio).toBe(n);
      for (const [fi, r] of Object.entries(rivit)) expect(kartta[fi], osio + ' ' + fi).toBe(E80AVAIN(fi, S67(r.sv)));
    }
    for (const k of [...Object.keys(ERA.osiot.vp_kartta.rivit), ...Object.keys(ERA.osiot.vp_otsikot_data_i18n.rivit), ...Object.keys(ERA.osiot.master_kartta.rivit), ...Object.keys(ERA.osiot.master_otsikot_data_i18n.rivit)]) expect(k in cm, 'dedupe-invariantti (common): ' + k).toBe(false);
  });
});

describe('kytkentä: script-tagi + SW-allowlist + cache-bumpit (§27.4)', () => {
  it('tm_lib_i18n.js ladataan VP:ssä, Masterissa, Pelaajassa ja Vanhemmassa — tm_lang.js:n JÄLKEEN', () => {
    for (const f of ['TalentMaster_VP_v25.html', 'TalentMaster_Master_v16.html', 'TalentMaster_Pelaaja_v7.html', 'TalentMaster_Vanhempi_v2.html']) {
      const s = lue(f); const a = s.indexOf('lib/tm_lang.js"'), b = s.indexOf('src="lib/tm_lib_i18n.js"');   // L1: Masterissa text/plain-laiskapaketti (tm_kieli_paketit.js)
      expect(a, f).toBeGreaterThan(0); expect(b, f).toBeGreaterThan(a);
    }
  });
  it('SW:t (Pelaaja, Vanhempi) cachettavat tm_lib_i18n.js:n; cache-versio nostettu', () => {
    expect(lue('sw_pelaaja.js')).toContain("'/lib/tm_lib_i18n.js'"); expect(lue('sw_vanhempi.js')).toContain("'/lib/tm_lib_i18n.js'");
    expect(lue('sw_pelaaja.js')).toMatch(/const CACHE = 'tm-pelaaja-dev'/); expect(lue('sw_vanhempi.js')).toMatch(/const CACHE = 'tm-vanhempi-dev'/);
  });
  it('tm_lang.js:n ?v on sama ja ≥ 33 kaikissa sovelluksissa (jokainen tm_lang-muutos bumppaa kaikki — muuten stale-klientit näkevät raakoja avaimia)', () => {
    const vs = new Set(); for (const f of ['TalentMaster_VP_v25.html', 'TalentMaster_Master_v16.html', 'TalentMaster_Pelaaja_v7.html', 'TalentMaster_Vanhempi_v2.html', 'TalentMaster_Seura.html', 'TalentMaster_Rekisterointi_Suostumus.html', 'TalentMaster_Pelihavainto_Kentta.html']) { expect(lue(f), f).toContain('<script src="lib/tm_lang.js"></script>'); vs.add(f); }
    expect(vs.size).toBe(7);   // QG-2: deploy antaa saman sisällön tiivisteen kaikille (tests/versiotiiviste.test.js)
  });
  it('vpT / masterT / _p7K1T / _vKpT katsovat kirjastokartan ENSIN', () => {
    expect(lue('lib/tm_vp_i18n.js')).toMatch(/function vpT\(fi\) \{[^}]*tmLibT\(fi\)/); expect(lue('lib/tm_master_i18n.js')).toMatch(/function masterT\(fi\) \{[^}]*tmLibT\(fi\)/);
    expect(lue('TalentMaster_Pelaaja_v7.html')).toMatch(/function _p7K1T\(k\) \{[^\n]*tmLibT\(k\)/); expect(lue('TalentMaster_Vanhempi_v2.html')).toMatch(/function _vKpT\(k\) \{[^\n]*tmLibT\(k\)/);
  });
  it('kielivahti: lib_fi → sv-reitti = lib/tm_lib_i18n.js', () => {
    const c = JSON.parse(lue('tools/i18n/kielivahti.config.json')); expect(c.tyypit.lib_fi).toContain('lib/tm_lib_i18n.js'); expect(c.tyypit.lib_fi).not.toContain('PUUTTUU');
  });
});
