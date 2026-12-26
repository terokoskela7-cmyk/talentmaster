#!/usr/bin/env node
/* sv-erä 113 (päivän treeni jakson aiheesta, #1403; PM 26.12.2026): 25 riviä → VIENTI koodiin.
   lib.tm_kt_polku (2) → lib/tm_lib_i18n.js (avain) · masterT (2) → lib/tm_master_i18n.js (avain = fi-teksti) · aiheen_treenit (21): pankki.* → harjoitelogiikka_v4.js HARJOITE_I18N.sv.sisalto, muut → HARJOITE_I18N.sv.aihe (fi-teksti avaimena).
   Lähde: docs/i18n/sv_kaannoserae_113_palautus.json (PM) ↔ docs/i18n/sv_kaannoserae_113_gemini.json (lähetetty erä). Kaista: Tero.
   Code EI kirjoita ruotsia (§0): sv kopioidaan merkki merkiltä ja vienti VERIFIOIDAAN lataamalla kartat uudelleen. Idempotentti; virhe → mitään ei kirjoiteta.
   Ajo: node scripts/i18n_vie_sv_era113.cjs [--kuiva] */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { sopii, lataaSv, lisaaKarttaan, q } = require('./i18n_vie_sv_era53_19.cjs');
const ROOT = path.join(__dirname, '..');
const PALAUTUS = 'docs/i18n/sv_kaannoserae_113_palautus.json', LAHETYS = 'docs/i18n/sv_kaannoserae_113_gemini.json';
const OTSAKE = 'sv-käännöserä 113 (PM 26.12.2026; ' + PALAUTUS + '; vienti scripts/i18n_vie_sv_era113.cjs) — päivän treeni jakson aiheesta';
const OSIOT = ['lib.tm_kt_polku', 'masterT', 'aiheen_treenit'];

function harjoiteKartta(src) {
  const sb = { module: { exports: {} }, console: { log() {}, warn() {}, error() {} }, window: undefined }; vm.createContext(sb);
  vm.runInContext(src + '\n;this.__h = HARJOITE_I18N;', sb); return sb.__h.sv;
}
function vie(opts) {
  opts = opts || {}; const juuri = opts.juuri || ROOT, lue = (f) => fs.readFileSync(path.join(juuri, f), 'utf8'), virheet = [], ohitettu = [];
  const P = JSON.parse(lue(PALAUTUS)).osiot || {}, G = JSON.parse(lue(LAHETYS)).osiot || {};
  if (JSON.stringify(Object.keys(P)) !== JSON.stringify(OSIOT) || JSON.stringify(Object.keys(G)) !== JSON.stringify(OSIOT)) return { virheet: ['osiot ≠ ' + OSIOT.join(',')], lisatty: 0, ohitettu, kirjoitettu: false };
  let sLib = lue('lib/tm_lib_i18n.js'), sMa = lue('lib/tm_master_i18n.js'), sH = lue('harjoitelogiikka_v4.js');
  const olLib = lataaSv(sLib, 'TM_LIB_I18N'), olMa = lataaSv(sMa, 'TM_MASTER_I18N'), olH = harjoiteKartta(sH);
  const FIlib = require(path.join(juuri, 'lib/tm_kt_polku.js')).FI || {};
  const naytto = lue('lib/tm_naytto_lohkot.js'), AT = require(path.join(juuri, 'lib/tm_aiheen_treenit.js')), H = require(path.join(juuri, 'harjoitelogiikka_v4.js'));
  const aiheTekstit = new Set(); for (const a of AT.AIHEET_AVAIMET) for (const v of AT.tmAiheenViitteet(a)) { if (v.nayta) aiheTekstit.add(v.nayta); for (const t of [v.teksti, v.kevyt]) if (t) Object.values(t).forEach((x) => aiheTekstit.add(x)); }
  const pankkiT = new Set(); for (const sarja of Object.values(H.PANKKI.T)) for (const h of Object.values(sarja)) for (const k of Object.keys(h || {})) if (/^ohje_/.test(k) && typeof h[k] === 'string') pankkiT.add(h[k]);
  const uudet = { lib: [], ma: [], aihe: [], sis: [] };
  for (const o of OSIOT) {
    if (JSON.stringify(Object.keys(P[o].rivit)) !== JSON.stringify(Object.keys(G[o].rivit))) { virheet.push(o + ': avaimet ≠ lähetetty erä'); continue; }
    for (const [k, r] of Object.entries(P[o].rivit)) {
      const g = G[o].rivit[k];
      if (r.fi !== g.fi || g.sv !== '') { virheet.push(o + ' / ' + k + ': fi ≠ lähetetty erä tai lähetetty sv ei tyhjä'); continue; }
      const syy = sopii(r.fi, r.sv); if (syy) { virheet.push(o + ' / ' + k + ': ' + syy); continue; }
      let nyt, lista, avain = r.fi;
      if (o === 'lib.tm_kt_polku') { if (FIlib[k] !== r.fi) { virheet.push(k + ': fi ≠ tm_kt_polku FI'); continue; } nyt = olLib[k]; lista = uudet.lib; avain = k; }
      else if (o === 'masterT') { if (!naytto.includes("masterT('" + r.fi + "')")) { virheet.push(k + ': fi-tekstiä ei löydy tm_naytto_lohkot.js:stä'); continue; } nyt = olMa[r.fi]; lista = uudet.ma; }
      else if (k.startsWith('pankki.')) { if (!pankkiT.has(r.fi)) { virheet.push(k + ': fi ei ole T-pankin ohje'); continue; } nyt = (olH.sisalto || {})[r.fi]; lista = uudet.sis; }
      else { if (!aiheTekstit.has(r.fi)) { virheet.push(k + ': fi ≠ tm_aiheen_treenit.js'); continue; } nyt = (olH.aihe || {})[r.fi]; lista = uudet.aihe; }
      if (typeof nyt === 'string') { if (nyt === r.sv) ohitettu.push(k); else virheet.push(k + ': jo koodissa eri sv:llä'); continue; }
      if (lista.some(([x]) => x === avain)) { if (!lista.some(([x, y]) => x === avain && y === r.sv)) virheet.push(k + ': sama avain kahdesti eri sv:llä'); continue; }
      lista.push([avain, r.sv]);
    }
  }
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  if (uudet.lib.length) {   // tm_lib_i18n: flat-avaimet 'ktp_omat_lahde_tm'-rivin jälkeen
    const a = sLib.indexOf("      'ktp_omat_lahde_tm': "), e = sLib.indexOf('\n', a); if (a < 0) throw new Error('ktp_omat_lahde_tm ei löydy');
    sLib = sLib.slice(0, e + 1) + '      // ' + OTSAKE + '\n' + uudet.lib.map(([x, y]) => '      ' + q(x) + ': ' + q(y) + ',').join('\n') + '\n' + sLib.slice(e + 1);
  }
  if (uudet.ma.length) sMa = lisaaKarttaan(sMa, uudet.ma, OTSAKE);
  if (uudet.sis.length || uudet.aihe.length) {
    const lines = sH.split('\n'), iS = lines.findIndex((l) => /^    sisalto: \{/.test(l)); if (iS < 0) throw new Error('sisalto-lohkoa ei löydy');
    let jS = iS + 1; while (!/^    \},?\s*$/.test(lines[jS])) jS++;
    const iP = lines.findIndex((l, i) => i > jS && /^    pelaaja: \{/.test(l)); let jP = iP + 1; while (!/^    \},?\s*$/.test(lines[jP])) jP++;
    const aiheLohko = uudet.aihe.length ? ['    // ' + OTSAKE + ' — jakson aiheen treenit (lib/tm_aiheen_treenit.js; fi-teksti avaimena)', '    aihe: {', ...uudet.aihe.map(([x, y]) => '      ' + q(x) + ': ' + q(y) + ','), '    },'] : [];
    lines.splice(jP + 1, 0, ...aiheLohko);   // pelaaja-lohkon jälkeen
    if (uudet.sis.length) lines.splice(jS, 0, '      // ' + OTSAKE, ...uudet.sis.map(([x, y]) => '      ' + q(x) + ': ' + q(y) + ','));
    sH = lines.join('\n');
  }
  const vl = lataaSv(sLib, 'TM_LIB_I18N'), vm2 = lataaSv(sMa, 'TM_MASTER_I18N'), vh = harjoiteKartta(sH);
  for (const [x, y] of uudet.lib) if (vl[x] !== y) virheet.push('verifiointi lib: ' + x);
  for (const [x, y] of uudet.ma) if (vm2[x] !== y) virheet.push('verifiointi master: ' + x);
  for (const [x, y] of uudet.aihe) if ((vh.aihe || {})[x] !== y) virheet.push('verifiointi aihe: ' + x);
  for (const [x, y] of uudet.sis) if ((vh.sisalto || {})[x] !== y) virheet.push('verifiointi sisalto: ' + x);
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  const n = uudet.lib.length + uudet.ma.length + uudet.aihe.length + uudet.sis.length, kirjoita = !!(opts.kirjoita && n);
  if (kirjoita) { fs.writeFileSync(path.join(juuri, 'lib/tm_lib_i18n.js'), sLib); fs.writeFileSync(path.join(juuri, 'lib/tm_master_i18n.js'), sMa); fs.writeFileSync(path.join(juuri, 'harjoitelogiikka_v4.js'), sH); }
  return { virheet, lisatty: n, ohitettu, kirjoitettu: kirjoita };
}
module.exports = { vie, PALAUTUS, LAHETYS };
if (require.main === module) {
  const t = vie({ kirjoita: !process.argv.includes('--kuiva') });
  if (t.virheet.length) { console.error('VIENTI KAATUI, mitään ei kirjoitettu:\n- ' + t.virheet.join('\n- ')); process.exit(1); }
  console.log(JSON.stringify(t));
}
