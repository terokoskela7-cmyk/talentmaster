#!/usr/bin/env node
/* OSA D (kirjautumissivu) — sv-vienti: erä 116 (vain kirj.*, 13 riviä) + erä 124 (5 riviä, PM 31.12.2026). Rivit ovat jo palautuksina docs/i18n/.
   Code EI kirjoita ruotsia (§0): fi + sv kopioidaan PM:n palautuksista MERKKI MERKILTÄ → lib/tm_lang.js + tm_lang_sv.js ryhmä pelaaja (avain kirj_*). en = Code (PM: "en-tekstit Code").
   Idempotentti; virhe → mitään ei kirjoiteta. Ajo: node scripts/i18n_vie_sv_era116_124_kirj.cjs [--kuiva] */
'use strict';
const fs = require('fs'), path = require('path');
const LL = require('./lang_lahde.cjs');
const { sopii } = require('./i18n_vie_sv_era53_19.cjs');
const ROOT = path.join(__dirname, '..');
const ERAT = ['116', '124'], POIS = [];
const EN = {
  kirj_hei_taas: 'Welcome back!', kirj_anna_pin: 'Enter your PIN', kirj_vaihda_pelaaja: 'Switch player', kirj_unohtuiko: 'Forgot your PIN?', kirj_unohtui_ohje: 'Ask your coach or guardian for a new PIN.', kirj_vaara_pin: "That PIN didn't match.", kirj_vaara_ohje: 'Try again or ask your coach for a new PIN.',
  kirj_eka_otsikko: 'Your own pitch is waiting', kirj_eka_ohje: 'Training, goals and messages from your coach.', kirj_palloid_ohje: 'If needed, ask your guardian or coach for the number.', kirj_jatka: 'Continue', kirj_mista_tunnukset: 'Where do I get my details?',
  kirj_tunnukset_ohje: 'Your club gives you the PIN once your guardian has given consent.', kirj_pin_annettu: '{n} of six digits entered', kirj_pin_tyhja: 'No digits entered', kirj_poista_numero: 'Delete the last digit', kirj_sivu_nimi: 'Sign in', kirj_tarkista_palloid: 'Also check your PalloID.' };
const avain = (k) => k.replace('.', '_');
const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
function lataaLang(t) { const sb = { module: { exports: {} }, console: { log() {}, warn() {} }, window: undefined, localStorage: undefined, navigator: undefined }; require('vm').createContext(sb); require('vm').runInContext(t + '\n;this.__x = TM_LANG;', sb); return sb.__x; }
const lueEra = (juuri, n) => JSON.parse(fs.readFileSync(path.join(juuri, 'docs', 'i18n', 'sv_kaannoserae_' + n + '_palautus.json'), 'utf8')).osiot.tekstit.rivit;
const RIVIT = ERAT.flatMap((n) => Object.keys(lueEra(ROOT, n)).filter((k) => k.startsWith('kirj.') && !POIS.includes(k)).map((k) => [n, k]));
function vie(opts) {
  opts = opts || {}; const juuri = opts.juuri || ROOT, virheet = [], ohitettu = [], uudet = [];
  const P = {}; ERAT.forEach((n) => { P[n] = lueEra(juuri, n); });
  let src = LL.lue(juuri); const L = lataaLang(src);
  for (const [era, k] of RIVIT) {
    const r = P[era][k]; if (!r || !r.fi || !r.sv) { virheet.push(k + ': puuttuu'); continue; }
    const s = sopii(r.fi, r.sv); if (s) { virheet.push(k + ': ' + s); continue; }
    const a = avain(k); if (!EN[a]) { virheet.push(a + ': en puuttuu'); continue; }
    const fi0 = L.fi.pelaaja[a], sv0 = L.sv.pelaaja[a], en0 = L.en.pelaaja[a];
    if (fi0 === r.fi && sv0 === r.sv && en0 === EN[a]) { ohitettu.push(a); continue; }
    if (fi0 !== undefined || sv0 !== undefined || en0 !== undefined) { virheet.push(a + ': osittain koodissa'); continue; }
    uudet.push([a, r.fi, r.sv, EN[a]]);
  }
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  if (uudet.length) {
    const lines = src.split('\n'), idx = lines.map((l, i) => (/^    pelaaja: \{/.test(l) ? i : -1)).filter((i) => i >= 0); if (idx.length !== 3) throw new Error('pelaaja-lohkoja ei 3');
    const kohta = idx.map((i0) => { let j = i0 + 1; while (!/^    \},?\s*(\/\/.*)?$/.test(lines[j])) j++; return j; });
    const OT = '// OSA D — kirjautumissivu (sv-erät 116 kirj.* + 124; vienti scripts/i18n_vie_sv_era116_124_kirj.cjs)';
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
