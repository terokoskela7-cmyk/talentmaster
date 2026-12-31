#!/usr/bin/env node
/* Pelipaikkaharjoitteet oikeisiin teemoihin — sv-avainten siirto (PM 31.12.2026).
 *
 * Parseri (docs/data/parse_oma_versio.py, EXCEL_SIIRTO) siirsi Excel-harjoitteet oikeisiin teemoihin.
 * Tämä skripti siirtää harjoitteiden ruotsinkieliset tekstit samalle avaimelle:
 *   harjoite.<vanha koodi>.<i>.<kenttä>  →  harjoite.<teema>.<j>.<kenttä>
 * Arvoihin ei kosketa (merkki merkiltä). Ei uusia käännöksiä.
 *
 * Vanha→uusi-vastaavuus johdetaan SISÄLLÖSTÄ (pelipaikka + teema + painopisteet): vanhan lib-tiedoston (git-ref,
 * oletus origin/main) jokainen harjoite etsitään uudesta libistä. Sama taulukko ohjaa siis fi:tä ja sv:tä — ei
 * kahta käsin ylläpidettyä listaa. Pois jää vain Excelin KK-P6 (täsmälleen sama kuin KK-P5): kolme avainta.
 *
 * Käyttö:  node scripts/i18n_siirra_pelipaikkaharjoitteet_sv.cjs [--ref=origin/main] [--apply]
 *   ilman --apply: kuivaajo. Idempotentti: jos vanhoja avaimia ei enää ole, ei tee mitään.
 * Kohteet: docs/i18n/curriculum_kaannettava.sv.MASTER.json (sv, paikallaan), lib/tm_teknistaktiset_sv.js (sidecar,
 * generoidaan samalla kuin i18n_curriculum.cjs), docs/i18n/curriculum_kaannettava.sv.json (fi-lähde = irrota()).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const vm = require('vm');

const JUURI = path.join(__dirname, '..');
const MASTER = path.join(JUURI, 'docs/i18n/curriculum_kaannettava.sv.MASTER.json');
const FI_JSON = path.join(JUURI, 'docs/i18n/curriculum_kaannettava.sv.json');
const SIDECAR = path.join(JUURI, 'lib/tm_teknistaktiset_sv.js');
const LIB = 'lib/tm_teknistaktiset.js';

function lataaLib(lahde) {
  const m = { exports: {} };
  vm.runInNewContext(lahde, { module: m, exports: m.exports, window: undefined, console });
  return m.exports;
}
const lista = (v) => (Array.isArray(v) ? v : [v]);
const sisalto = (h) => JSON.stringify([h.pelipaikka, h.teema, h.painopisteet]);

/** Vanhan lib-version harjoite (koodi, i) → uuden libin (teema, j); pois jääneet erikseen. */
function vastaavuus(vanhaLib, uusiLib) {
  const uusi = [];
  Object.keys(uusiLib.TM_TT_HARJOITTEET).filter((k) => !/^Y-/.test(k)).forEach((k) => {
    lista(uusiLib.TM_TT_HARJOITTEET[k]).forEach((h, j) => uusi.push({ k, j, s: sisalto(h), kaytetty: false }));
  });
  const kartta = {}, pois = [];
  // Ensin sama koodi (säilyttää KK-P5 ≠ KK-P6 -kaksoiskappaleen oikein), sitten mikä tahansa vapaa.
  const vanhat = [];
  Object.keys(vanhaLib.TM_TT_HARJOITTEET).filter((k) => !/^Y-/.test(k)).forEach((k) => {
    lista(vanhaLib.TM_TT_HARJOITTEET[k]).forEach((h, i) => vanhat.push({ k, i, s: sisalto(h) }));
  });
  const etsi = (v, sama) => uusi.find((u) => !u.kaytetty && u.s === v.s && (!sama || u.k === v.k));
  const jaljella = [];
  vanhat.forEach((v) => { const u = etsi(v, true); if (u) { u.kaytetty = true; kartta[v.k + '.' + v.i] = u.k + '.' + u.j; } else jaljella.push(v); });
  jaljella.forEach((v) => { const u = etsi(v, false); if (u) { u.kaytetty = true; kartta[v.k + '.' + v.i] = u.k + '.' + u.j; } else pois.push(v.k + '.' + v.i); });
  const ilmanVanhaa = uusi.filter((u) => !u.kaytetty).map((u) => u.k + '.' + u.j);
  return { kartta, pois, ilmanVanhaa };
}

const KENTTA = /^harjoite\.([A-Z]+-[PH]\d+)\.(\d+)\.(.+)$/;
function nimeaa(avain, kartta, pois) {
  const m = KENTTA.exec(avain);
  if (!m) return avain;
  const tunnus = m[1] + '.' + m[2];
  if (pois.has(tunnus)) return null;
  const uusi = kartta[tunnus];
  return uusi ? 'harjoite.' + uusi + '.' + m[3] : avain;
}
function siirraKartta(obj, kartta, pois) {
  const ulos = {};
  Object.keys(obj).forEach((k) => {
    const n = nimeaa(k, kartta, pois);
    if (n === null) return;
    if (Object.prototype.hasOwnProperty.call(ulos, n)) throw new Error('Avainten yhteentörmäys: ' + n);
    ulos[n] = obj[k];
  });
  return ulos;
}

function ajaSiirto(opts) {
  opts = opts || {};
  const ref = opts.ref || 'origin/main';
  const apply = !!opts.apply;
  const uusiLib = lataaLib(fs.readFileSync(path.join(JUURI, LIB), 'utf8'));
  const vanhaLib = lataaLib(cp.execFileSync('git', ['show', ref + ':' + LIB], { cwd: JUURI, maxBuffer: 1 << 26 }).toString());
  const { kartta, pois, ilmanVanhaa } = vastaavuus(vanhaLib, uusiLib);
  if (ilmanVanhaa.length) throw new Error('Uudessa libissä harjoite ilman vanhaa vastinetta: ' + ilmanVanhaa.join(', '));
  const poisJoukko = new Set(pois);
  const siirrettyja = Object.keys(kartta).filter((k) => kartta[k] !== k).length;

  const master = JSON.parse(fs.readFileSync(MASTER, 'utf8'));
  const vanhaHarj = Object.keys(master).filter((k) => KENTTA.test(k));
  const fiAvaimet = new Set(Object.keys(require('./i18n_curriculum.cjs').irrota().avaimet).filter((k) => KENTTA.test(k)));
  const onVanhaa = !(vanhaHarj.length === fiAvaimet.size && vanhaHarj.every((k) => fiAvaimet.has(k)));
  if (!onVanhaa) { console.log('Jo tehty: MASTER-tiedoston harjoiteavaimet vastaavat uutta libiä. Ei muutoksia.'); return { tehty: false }; }

  const uusiMaster = siirraKartta(master, kartta, poisJoukko);
  const sidecarVanha = lataaSidecar();
  const uusiSidecar = siirraKartta(sidecarVanha, kartta, poisJoukko);

  const P = require('./i18n_curriculum.cjs');
  const fi = P.irrota().avaimet;
  // Tarkistukset: arvot ennallaan, avainjoukko = suomen avaimet.
  const arvot = (o) => Object.keys(o).filter((k) => KENTTA.test(k)).map((k) => o[k]).sort();
  const poistetutArvot = Object.keys(master).filter((k) => { const m = KENTTA.exec(k); return m && poisJoukko.has(m[1] + '.' + m[2]); });
  const vertaa = (a, b, nimi) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('Arvot muuttuivat: ' + nimi); };
  const odotetut = (o) => Object.keys(o).filter((k) => KENTTA.test(k) && !poistetutArvot.includes(k)).map((k) => o[k]).sort();
  vertaa(arvot(uusiMaster), odotetut(master), 'MASTER');
  vertaa(arvot(uusiSidecar), odotetut(sidecarVanha), 'sidecar');
  const fiH = Object.keys(fi).filter((k) => k.startsWith('harjoite.')).sort();
  vertaa(Object.keys(uusiMaster).filter((k) => k.startsWith('harjoite.')).sort(), fiH, 'MASTER-avaimet');
  vertaa(Object.keys(uusiSidecar).filter((k) => k.startsWith('harjoite.')).sort(), fiH, 'sidecar-avaimet');
  if (poistetutArvot.length !== 3 || !poistetutArvot.every((k) => k.startsWith('harjoite.KK-P6.0.'))) throw new Error('Odotettiin vain KK-P6:n kolme avainta pois, tuli: ' + poistetutArvot.join(', '));

  console.log('Siirrettäviä harjoitteita: ' + siirrettyja + ' · pois: ' + pois.join(', ') + ' (' + poistetutArvot.length + ' avainta) · harjoiteavaimia sv: ' + fiH.length);
  if (!apply) { console.log('(kuivaajo — lisää --apply kirjoittaaksesi)'); return { tehty: false, kartta, pois }; }

  fs.writeFileSync(MASTER, JSON.stringify(uusiMaster, null, 2) + '\n');
  fs.writeFileSync(SIDECAR, P.sidecarSisalto(uusiSidecar, fi, { pakota: true }));
  fs.writeFileSync(FI_JSON, JSON.stringify(fi, null, 2) + '\n');
  console.log('Kirjoitettu: MASTER, lib/tm_teknistaktiset_sv.js, fi-lähde (sv.json).');
  return { tehty: true, kartta, pois };
}

function lataaSidecar() {
  const m = { exports: {} };
  vm.runInNewContext(fs.readFileSync(SIDECAR, 'utf8'), { module: m, exports: m.exports, window: undefined });
  return m.exports.TM_TT_SV;
}

if (require.main === module) {
  const a = process.argv.slice(2);
  const ref = (a.find((x) => x.startsWith('--ref=')) || '').split('=')[1];
  try { ajaSiirto({ ref, apply: a.includes('--apply') }); } catch (e) { console.error('VIRHE: ' + e.message); process.exit(1); }
}
module.exports = { vastaavuus, nimeaa, siirraKartta, ajaSiirto };
