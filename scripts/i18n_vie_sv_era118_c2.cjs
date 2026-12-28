#!/usr/bin/env node
/* TÄNÄÄN C2 (treenin ohjesivu + Tehty) — sv-vienti: erä 116 (tanaan.tehty/aloita/tein/miksi) + erä 118 (tan.treeni_min/ohje_min/valmis/fiilis_*). PM 28.12.2026.
   Code EI kirjoita ruotsia (§0): fi + sv kopioidaan PM:n palautuksista MERKKI MERKILTÄ → lib/tm_lang.js + tm_lang_sv.js ryhmä pelaaja (avain tan_* / tanaan_*). en = Code (PM: "en-tekstit Code").
   Idempotentti; virhe → mitään ei kirjoiteta. Ajo: node scripts/i18n_vie_sv_era118_c2.cjs [--kuiva] */
'use strict';
const fs = require('fs'), path = require('path');
const LL = require('./lang_lahde.cjs');
const { sopii } = require('./i18n_vie_sv_era53_19.cjs');
const ROOT = path.join(__dirname, '..');
const RIVIT = [['116', 'tanaan.tehty'], ['116', 'tanaan.aloita'], ['116', 'tanaan.tein'], ['116', 'tanaan.miksi'], ['118', 'tan.treeni_min'], ['118', 'tan.ohje_min'], ['118', 'tan.valmis'],
  ['118', 'tan.fiilis_1'], ['118', 'tan.fiilis_2'], ['118', 'tan.fiilis_4'], ['118', 'tan.fiilis_5'], ['118', 'tan.fiilis_leikkija_1'], ['118', 'tan.fiilis_leikkija_3'], ['118', 'tan.fiilis_leikkija_5']];
const EN = { tanaan_tehty: 'Training done', tanaan_aloita: 'Start', tanaan_tein: 'I did the training', tanaan_miksi: 'Why?', tan_treeni_min: "Today's training · {n} min", tan_ohje_min: '{n} min', tan_valmis: 'Done',
  tan_fiilis_1: 'Bad', tan_fiilis_2: 'Sluggish', tan_fiilis_4: 'Good', tan_fiilis_5: 'Great', tan_fiilis_leikkija_1: 'Bad', tan_fiilis_leikkija_3: 'Okay', tan_fiilis_leikkija_5: 'Good' };
const avain = (k) => k.replace(/^tanaan\./, 'tanaan_').replace(/^tan\./, 'tan_');
const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
function lataaLang(t) { const sb = { module: { exports: {} }, console: { log() {}, warn() {} }, window: undefined, localStorage: undefined, navigator: undefined }; require('vm').createContext(sb); require('vm').runInContext(t + '\n;this.__x = TM_LANG;', sb); return sb.__x; }
function vie(opts) {
  opts = opts || {}; const juuri = opts.juuri || ROOT, virheet = [], ohitettu = [], uudet = [];
  const lue = (n) => JSON.parse(fs.readFileSync(path.join(juuri, 'docs', 'i18n', 'sv_kaannoserae_' + n + '_palautus.json'), 'utf8')).osiot.tekstit.rivit;
  const P = { '116': lue('116'), '118': lue('118') };
  let src = LL.lue(juuri); const L = lataaLang(src);
  for (const [era, k] of RIVIT) {
    const r = P[era][k]; if (!r || !r.fi || !r.sv) { virheet.push(k + ': puuttuu'); continue; }
    const s = sopii(r.fi, r.sv); if (s) { virheet.push(k + ': ' + s); continue; }
    const a = avain(k), fi0 = L.fi.pelaaja[a], sv0 = L.sv.pelaaja[a], en0 = L.en.pelaaja[a];
    if (fi0 === r.fi && sv0 === r.sv && en0 === EN[a]) { ohitettu.push(a); continue; }
    if (fi0 !== undefined || sv0 !== undefined || en0 !== undefined) { virheet.push(a + ': osittain koodissa'); continue; }
    uudet.push([a, r.fi, r.sv, EN[a]]);
  }
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  if (uudet.length) {
    const lines = src.split('\n'), idx = lines.map((l, i) => (/^    pelaaja: \{/.test(l) ? i : -1)).filter((i) => i >= 0); if (idx.length !== 3) throw new Error('pelaaja-lohkoja ei 3');
    const kohta = idx.map((i0) => { let j = i0 + 1; while (!/^    \},?\s*(\/\/.*)?$/.test(lines[j])) j++; return j; });
    const OT = '// TÄNÄÄN C2 — treenin ohjesivu + Tehty (sv-erät 116 + 118; vienti scripts/i18n_vie_sv_era118_c2.cjs)';
    [['en', 2, 3], ['sv', 1, 2], ['fi', 0, 1]].forEach(([, n, c]) => lines.splice(kohta[n], 0, '      ' + uudet.map((u) => u[0] + ': ' + q(u[c]) + ',').join(' ') + '   ' + OT.trim()));   // yksi rivi/kieli (lib_vartijat: tm_lang-tiedostojen rivikatto)
    src = lines.join('\n');
    const U = lataaLang(src);
    for (const u of uudet) { if (U.fi.pelaaja[u[0]] !== u[1]) virheet.push('verif fi ' + u[0]); if (U.sv.pelaaja[u[0]] !== u[2]) virheet.push('verif sv ' + u[0]); if (U.en.pelaaja[u[0]] !== u[3]) virheet.push('verif en ' + u[0]); }
    if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  }
  const kirjoita = !!(opts.kirjoita && uudet.length); if (kirjoita) LL.kirjoita(juuri, src);
  return { virheet, lisatty: uudet.length, ohitettu, kirjoitettu: kirjoita };
}
module.exports = { vie, RIVIT, EN, avain };
if (require.main === module) { const t = vie({ kirjoita: !process.argv.includes('--kuiva') }); if (t.virheet.length) { console.error('VIENTI KAATUI:\n- ' + t.virheet.join('\n- ')); process.exit(1); } console.log(JSON.stringify(t)); }
