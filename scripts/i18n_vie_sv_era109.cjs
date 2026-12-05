#!/usr/bin/env node
/* sv-erä 109 (Pelaaja K2: taustalatauksen virhetoast, #1369; PM 2.12.2026): 1 rivi → VIENTI koodiin. Kohde lib/tm_lang_sv.js (sv-paketti; kirjoitus scripts/lang_lahde.cjs:n kautta), ryhmä pelaaja.
   Lähde: docs/i18n/sv_kaannoserae_109_palautus.json (PM) ↔ docs/i18n/sv_kaannoserae_109_gemini.json (lähetetty erä). Kaista: Tero (koskee lib/tm_lang_sv.js:ää).
   Code EI kirjoita ruotsia (§0): koodin sv on PM:n rivi merkki merkiltä; vienti VERIFIOIDAAN lataamalla kartta uudelleen. Idempotentti; virhe → mitään ei kirjoiteta.
   Ajo: node scripts/i18n_vie_sv_era109.cjs [--kuiva] */
'use strict';
const path = require('path');
const LL = require('./lang_lahde.cjs');
const { sopii, q } = require('./i18n_vie_sv_era53_19.cjs');
const ROOT = path.join(__dirname, '..');
const PALAUTUS = 'docs/i18n/sv_kaannoserae_109_palautus.json', LAHETYS = 'docs/i18n/sv_kaannoserae_109_gemini.json';
const AVAIN = 'pelaaja.idp_moduuli_lataus_epaonnistui';

function lataaLang(teksti) {
  const sb = { module: { exports: {} }, console: { log() {}, warn() {} }, window: undefined, localStorage: undefined, navigator: undefined };
  require('vm').createContext(sb); require('vm').runInContext(teksti + '\n;this.__x = TM_LANG;', sb); return sb.__x;
}
const hae = (L, k, p) => p.split('.').reduce((o, x) => (o == null ? undefined : o[x]), L[k]);

function vie(opts) {
  opts = opts || {}; const juuri = opts.juuri || ROOT, lue = (f) => LL.lueTied(juuri, f), virheet = [], ohitettu = [];
  const P = JSON.parse(lue(PALAUTUS)).osiot, G = JSON.parse(lue(LAHETYS)).osiot;
  if (JSON.stringify(Object.keys(P)) !== '["tm_lang"]' || JSON.stringify(Object.keys(G)) !== '["tm_lang"]') return { virheet: ['osiot ≠ [tm_lang]'], lisatty: 0, ohitettu, kirjoitettu: false };
  const PR = P.tm_lang.rivit, GR = G.tm_lang.rivit;
  if (JSON.stringify(Object.keys(PR)) !== JSON.stringify([AVAIN]) || JSON.stringify(Object.keys(GR)) !== JSON.stringify([AVAIN])) virheet.push('avaimet ≠ [' + AVAIN + '] (palautus tai lähetetty erä)');
  let src = lue('lib/tm_lang.js'); const L = lataaLang(src), uudet = [];
  for (const [k, r] of Object.entries(PR)) {
    if (hae(L, 'fi', k) !== r.fi || (GR[k] || {}).fi !== r.fi || (GR[k] || {}).sv !== '') { virheet.push(k + ': fi ≠ tm_lang.fi / lähetetty erä'); continue; }
    if (typeof r.sv !== 'string' || !r.sv.trim()) { virheet.push(k + ': sv puuttuu'); continue; }
    const syy = sopii(r.fi, r.sv); if (syy) { virheet.push(k + ': ' + syy); continue; }
    const nyk = hae(L, 'sv', k); if (typeof nyk === 'string' && nyk) { if (nyk === r.sv) ohitettu.push(k); else virheet.push(k + ': jo koodissa eri sv:llä'); continue; }
    uudet.push([k.replace(/^pelaaja\./, ''), r.sv]);
  }
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  if (uudet.length) {   // tm_lang sv-lohkon pelaaja-ryhmän loppuun (ryhmiä 3: fi, sv, en)
    const lines = src.split('\n'), idx = lines.map((l, i) => (/^    pelaaja: \{/.test(l) ? i : -1)).filter((i) => i >= 0); if (idx.length !== 3) throw new Error('pelaaja-lohkoja ei 3');
    let j = idx[1] + 1; while (!/^    \},?\s*(\/\/.*)?$/.test(lines[j])) j++;
    lines.splice(j, 0, '      // sv-käännöserä 109 (PM 2.12.2026; vienti scripts/i18n_vie_sv_era109.cjs): taustalatautuvan tavoite-/piirrosmoduulin virhetoast', ...uudet.map(([a, sv]) => '      ' + a + ': ' + q(sv) + ','));
    src = lines.join('\n');
  }
  const U = lataaLang(src); for (const [a, sv] of uudet) if (U.sv.pelaaja[a] !== sv) virheet.push('verifiointi: ' + a);
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  const kirjoita = !!(opts.kirjoita && uudet.length); if (kirjoita) LL.kt(juuri, 'lib/tm_lang.js', src);
  return { virheet, lisatty: uudet.length, ohitettu, kirjoitettu: kirjoita };
}
module.exports = { vie, PALAUTUS, LAHETYS, AVAIN };
if (require.main === module) {
  const t = vie({ kirjoita: !process.argv.includes('--kuiva') });
  if (t.virheet.length) { console.error('VIENTI KAATUI, mitään ei kirjoitettu:\n- ' + t.virheet.join('\n- ')); process.exit(1); }
  console.log(JSON.stringify(t));
}
