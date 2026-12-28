#!/usr/bin/env node
/* TÄNÄÄN C3 (uusi Tänään-asettelu) — sv-vienti: erä 118 (tan.aihe, tulossa, en_paase, tap_x, uusi_x, sun_x, osa_nyt, peruttu_x) + erä 116 (tanaan.siihen_asti/uusi_ohje). PM 28.12.2026.
   Code EI kirjoita ruotsia (§0): fi + sv kopioidaan PM:n palautuksista MERKKI MERKILTÄ → lib/tm_lang.js + tm_lang_sv.js ryhmä pelaaja (avain tan_* / tanaan_*). en = Code (PM: "en-tekstit Code").
   Idempotentti; virhe → mitään ei kirjoiteta. Ajo: node scripts/i18n_vie_sv_era118_c2.cjs [--kuiva] */
'use strict';
const fs = require('fs'), path = require('path');
const LL = require('./lang_lahde.cjs');
const { sopii } = require('./i18n_vie_sv_era53_19.cjs');
const ROOT = path.join(__dirname, '..');
const RIVIT = [['118', 'tan.aihe'], ['118', 'tan.tulossa'], ['118', 'tan.en_paase'], ['118', 'tan.tap_tanaan'], ['118', 'tan.tap_huomenna'], ['118', 'tan.tap_muu'], ['118', 'tan.uusi_otsikko'], ['118', 'tan.uusi_vahvuus'],
  ['118', 'tan.sun_otsikko'], ['118', 'tan.sun_ohje'], ['118', 'tan.osa_nyt'], ['118', 'tan.peruttu_tanaan'], ['118', 'tan.peruttu_huomenna'], ['116', 'tanaan.siihen_asti'], ['116', 'tanaan.uusi_ohje']];
const EN = { tan_aihe: '{aihe} · {n}-week period', tan_tulossa: 'Attending', tan_en_paase: "Can't make it", tan_tap_tanaan: 'Today {klo} · {paikka}', tan_tap_huomenna: 'Tomorrow {klo} · {paikka}', tan_tap_muu: '{pv} {klo} · {paikka}', tan_uusi_otsikko: 'Your first week in the app',
  tan_uusi_vahvuus: 'Your coach will mark your strength here after seeing you play.', tan_sun_otsikko: 'How did the week go?', tan_sun_ohje: 'Your coach sees the answers.', tan_osa_nyt: 'this week', tan_peruttu_tanaan: 'Cancelled today at {klo}: {nimi}', tan_peruttu_huomenna: 'Cancelled tomorrow at {klo}: {nimi}',
  tanaan_siihen_asti: 'Until then', tanaan_uusi_ohje: "Play, try things out and do today's training." };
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
    const OT = '// TÄNÄÄN C3 — uusi Tänään-asettelu (sv-erät 116 + 118; vienti scripts/i18n_vie_sv_era118_c3.cjs)';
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
