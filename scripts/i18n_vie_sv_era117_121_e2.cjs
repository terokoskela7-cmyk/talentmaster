#!/usr/bin/env node
/* OSA E2 (muu liikunta + Minun viikkoni) — sv-vienti: erät 117 (liik.*, viikko.*), 122 (viikko.kal_osittain, PM 30.12.2026) ja 121 (PM:n numerointi: 120 on toisen session erä; liik.virhe_*, kestot, raskaus, viikko.*). PM 29.12.2026.
   Code EI kirjoita ruotsia (§0): fi + sv kopioidaan PM:n palautuksista MERKKI MERKILTÄ → lib/tm_lang.js + tm_lang_sv.js ryhmä pelaaja (avain liik_* / viikko_*). en = Code (PM: "en-tekstit Code").
   Idempotentti; virhe → mitään ei kirjoiteta. Ajo: node scripts/i18n_vie_sv_era117_121_e2.cjs [--kuiva] */
'use strict';
const fs = require('fs'), path = require('path');
const LL = require('./lang_lahde.cjs');
const { sopii } = require('./i18n_vie_sv_era53_19.cjs');
const ROOT = path.join(__dirname, '..');
const ERAT = ['117', '121', '122'], POIS = ['tan.nayta_ohje'];   // tan.nayta_ohje on jo koodissa (C2)
const EN = {
  liik_rivi: 'Did you move otherwise?', liik_merkitse: 'Add', liik_otsikko: 'What else did you do?', liik_ohje: 'All movement counts, not only football.', liik_milloin: 'When?', liik_tanaan: 'Today', liik_eilen: 'Yesterday', liik_muu_paiva: 'Other day', liik_mita: 'What did you do?',
  liik_pallottelu: 'Ball juggling', liik_pihapelit: 'Backyard games', liik_toinen_laji: 'Another sport', liik_mika_laji: 'Which sport?', liik_juoksu: 'Running or cycling', liik_lihaskunto: 'Strength training', liik_lepo: 'Rest day', liik_kauan: 'How long?', liik_raskas: 'How hard was it?', liik_tallenna: 'Save',
  viikko_otsikko: 'My week', viikko_ala: 'Week {n} · your coach sees the same', viikko_joukkue: 'Team', viikko_oma: 'Own training', viikko_muu: 'Other activity', viikko_tulossa: 'upcoming', viikko_lisaa: 'Add activity', viikko_tyhja: 'Add what you have done and you will see your week here.',
  liik_virhe_tuleva: "You can't add a future day.", liik_virhe_vanha: 'You can add up to 14 days back.', liik_virhe_pitka: 'The sport name can be at most 30 characters.', liik_virhe_verkko: "Saving didn't work. Check your connection and try again.", liik_virhe_poisto: "Deleting didn't work. Check your connection and try again.",
  liik_valitse_paiva: 'Choose a day', liik_laji_vihje: 'For example swimming', liik_tallennettu: 'Added.', liik_poista: 'Delete entry', liik_poista_varma: 'Delete this entry?', liik_poista_kylla: 'Delete', liik_peru: 'Cancel',
  viikko_joukkueharjoitus: 'Team training', viikko_ottelu: 'Match', viikko_takaisin_tanaan: '← Today', viikko_takaisin_mina: '← Me',
  viikko_kal_osittain: 'Team events are only partly shown for this week.', viikko_edellinen: 'Previous week', viikko_seuraava: 'Next week', liik_kesto_15: '15 min', liik_kesto_30: '30 min', liik_kesto_60: '60 min', liik_kesto_90: '90+ min', liik_kevyt: 'Light', liik_sopiva: 'Just right', liik_raskas_v: 'Hard' };
const avain = (k) => k.replace('.', '_');
const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
function lataaLang(t) { const sb = { module: { exports: {} }, console: { log() {}, warn() {} }, window: undefined, localStorage: undefined, navigator: undefined }; require('vm').createContext(sb); require('vm').runInContext(t + '\n;this.__x = TM_LANG;', sb); return sb.__x; }
const lueEra = (juuri, n) => JSON.parse(fs.readFileSync(path.join(juuri, 'docs', 'i18n', 'sv_kaannoserae_' + n + '_palautus.json'), 'utf8')).osiot.tekstit.rivit;
const RIVIT = ERAT.flatMap((n) => Object.keys(lueEra(ROOT, n)).filter((k) => !POIS.includes(k)).map((k) => [n, k]));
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
    const OT = '// OSA E2 — muu liikunta + Minun viikkoni (sv-erät 117 + 120; vienti scripts/i18n_vie_sv_era117_121_e2.cjs)';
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
