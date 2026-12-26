#!/usr/bin/env node
/* sv-erä 114 (Pelaaja: uusi jakso; PM 26.12.2026): 3 uutta avainta → VIENTI koodiin. Kohde lib/tm_lang.js (fi), lib/tm_lang_sv.js, lib/tm_lang_en.js (kirjoitus scripts/lang_lahde.cjs:n kautta), ryhmä pelaaja.
   Lähde: docs/i18n/sv_kaannoserae_114_palautus.json (PM) ↔ docs/i18n/sv_kaannoserae_114_gemini.json (lähetetty erä). Kaista: Tero (koskee lib/tm_lang*.js).
   Avaimet ovat UUSIA kaikissa kolmessa kielessä (toisin kuin erä 112): fi ja en tulevat palautuksesta, sv merkki merkiltä. Code EI kirjoita ruotsia (§0). Vienti VERIFIOIDAAN lataamalla kartta uudelleen. Idempotentti; virhe → mitään ei kirjoiteta.
   Ajo: node scripts/i18n_vie_sv_era114.cjs [--kuiva] */
'use strict';
const path = require('path');
const LL = require('./lang_lahde.cjs');
const { sopii, q } = require('./i18n_vie_sv_era53_19.cjs');
const ROOT = path.join(__dirname, '..');
const PALAUTUS = 'docs/i18n/sv_kaannoserae_114_palautus.json', LAHETYS = 'docs/i18n/sv_kaannoserae_114_gemini.json';
const AVAIMET = ['pelaaja.uusi_jakso_alkaa', 'pelaaja.meista_tyhja', 'pelaaja.sitoumus_uusi_jakso'];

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
  if (JSON.stringify(Object.keys(PR)) !== JSON.stringify(AVAIMET) || JSON.stringify(Object.keys(GR)) !== JSON.stringify(AVAIMET)) virheet.push('avaimet ≠ ' + JSON.stringify(AVAIMET) + ' (palautus tai lähetetty erä)');
  let src = lue('lib/tm_lang.js'); const L = lataaLang(src), uudet = [];
  for (const [k, r] of Object.entries(PR)) {
    const g = GR[k] || {};
    if (g.fi !== r.fi || g.en !== r.en || g.sv !== '') { virheet.push(k + ': fi/en ≠ lähetetty erä tai lähetetty sv ei tyhjä'); continue; }
    if (typeof r.fi !== 'string' || !r.fi.trim() || typeof r.en !== 'string' || !r.en.trim() || typeof r.sv !== 'string' || !r.sv.trim()) { virheet.push(k + ': fi/en/sv puuttuu'); continue; }
    const syy = sopii(r.fi, r.sv); if (syy) { virheet.push(k + ': ' + syy); continue; }
    const fi0 = hae(L, 'fi', k), sv0 = hae(L, 'sv', k), en0 = hae(L, 'en', k);
    if (fi0 === r.fi && sv0 === r.sv && en0 === r.en) { ohitettu.push(k); continue; }
    if (fi0 !== undefined || sv0 !== undefined || en0 !== undefined) { virheet.push(k + ': osittain koodissa'); continue; }
    uudet.push([k.replace(/^pelaaja\./, ''), r]);
  }
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  if (uudet.length) {   // jokaisen kielen pelaaja-ryhmän loppuun (ryhmiä 3 järjestyksessä fi, sv, en)
    const lines = src.split('\n'), idx = lines.map((l, i) => (/^    pelaaja: \{/.test(l) ? i : -1)).filter((i) => i >= 0); if (idx.length !== 3) throw new Error('pelaaja-lohkoja ei 3');
    const kohta = idx.map((i0) => { let j = i0 + 1; while (!/^    \},?\s*(\/\/.*)?$/.test(lines[j])) j++; return j; });
    [['en', 2], ['sv', 1], ['fi', 0]].forEach(([kieli, n]) => lines.splice(kohta[n], 0, '      // sv-käännöserä 114 (PM 26.12.2026; vienti scripts/i18n_vie_sv_era114.cjs): uusi jakso (sitoumuskortti, Tänään-rivi, Meistä tyhjä)', ...uudet.map(([a, r]) => '      ' + a + ': ' + q(r[kieli]) + ',')));   // takaperin: rivinumerot eivät siirry
    src = lines.join('\n');
  }
  const U = lataaLang(src); for (const [a, r] of uudet) for (const kieli of ['fi', 'en', 'sv']) if (U[kieli].pelaaja[a] !== r[kieli]) virheet.push('verifiointi: ' + kieli + '.' + a);
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  const kirjoita = !!(opts.kirjoita && uudet.length); if (kirjoita) LL.kt(juuri, 'lib/tm_lang.js', src);
  return { virheet, lisatty: uudet.length, ohitettu, kirjoitettu: kirjoita };
}
module.exports = { vie, PALAUTUS, LAHETYS, AVAIMET };
if (require.main === module) {
  const t = vie({ kirjoita: !process.argv.includes('--kuiva') });
  if (t.virheet.length) { console.error('VIENTI KAATUI, mitään ei kirjoitettu:\n- ' + t.virheet.join('\n- ')); process.exit(1); }
  console.log(JSON.stringify(t));
}
