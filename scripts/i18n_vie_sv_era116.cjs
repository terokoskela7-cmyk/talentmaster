#!/usr/bin/env node
/* sv-erä 116 (ALOITUSSIVU B: jakson valinta; PM 26.12.2026) — VIENTI koodiin. Vain osan B rivit (valinta.* ja henk.*); kirj.* (D) ja tanaan.* (C) viedään niiden omissa PR:issä.
   Lähde: docs/i18n/sv_kaannoserae_116_palautus.json (PM:n tiedosto sellaisenaan; myös .sv_palautukset/ tai argv[2]). Code EI kirjoita ruotsia (§0): sv kopioidaan MERKKI MERKILTÄ ja vienti VERIFIOIDAAN lataamalla kartat uudelleen.
   Kohteet: valinta.* → lib/tm_lang.js + lib/tm_lang_sv.js ryhmä pelaaja (avain valinta_<loppu>; fi + sv, en putoaa fi:hin t():n varapolulla) · henk.* ja valinta.usein/joskus/ei_viela → lib/tm_lib_i18n.js (jv_*; henkilökunnan näkymä tmLibT) ·
   henk.ei_valintaa → myös ts_valinta_puuttuu (signaali). Idempotentti; virhe → mitään ei kirjoiteta. Ajo: node scripts/i18n_vie_sv_era116.cjs [--kuiva] [palautustiedosto] */
'use strict';
const fs = require('fs');
const path = require('path');
const LL = require('./lang_lahde.cjs');
const { sopii, lataaSv, q } = require('./i18n_vie_sv_era53_19.cjs');
const ROOT = path.join(__dirname, '..');
const NIMI = 'sv_kaannoserae_116_palautus.json';
const LIB = { 'henk.pelaajan_valinta': 'jv_pelaajan_valinta', 'henk.teko': 'jv_teko', 'henk.loppu': 'jv_loppu', 'henk.ei_valintaa': ['jv_ei_valintaa', 'ts_valinta_puuttuu'], 'valinta.usein': 'jv_usein', 'valinta.joskus': 'jv_joskus', 'valinta.ei_viela': 'jv_ei_viela' };
function palautus(juuri, arg) {
  const ehdokkaat = [arg, path.join(juuri, 'docs', 'i18n', NIMI), path.join(juuri, '.sv_palautukset', NIMI), path.join(process.env.HOME || '', 'talentmaster', '.sv_palautukset', NIMI)].filter(Boolean);
  const f = ehdokkaat.find((x) => fs.existsSync(x)); if (!f) throw new Error('palautusta ei löydy: ' + NIMI);
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}
function lataaLang(teksti) {
  const sb = { module: { exports: {} }, console: { log() {}, warn() {} }, window: undefined, localStorage: undefined, navigator: undefined };
  require('vm').createContext(sb); require('vm').runInContext(teksti + '\n;this.__x = TM_LANG;', sb); return sb.__x;
}
function vie(opts) {
  opts = opts || {}; const juuri = opts.juuri || ROOT, virheet = [], ohitettu = [];
  const rivit = palautus(juuri, opts.tiedosto).osiot.tekstit.rivit;
  const pelaaja = [], lib = [];   // pelaaja: [avain, fi, sv] · lib: [avain, sv]
  for (const [k, r] of Object.entries(rivit)) {
    if (typeof r.fi !== 'string' || !r.fi.trim()) { virheet.push(k + ': fi puuttuu'); continue; }
    if (/^valinta\./.test(k)) {
      const syy = sopii(r.fi, r.sv); if (syy) { virheet.push(k + ': ' + syy); continue; }
      pelaaja.push([k.replace(/^valinta\./, 'valinta_'), r.fi, r.sv]);
    }
    if (LIB[k]) { const syy = sopii(r.fi, r.sv); if (syy) { virheet.push(k + ': ' + syy); continue; } [].concat(LIB[k]).forEach((a) => lib.push([a, r.sv])); }
  }
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  let src = LL.lue(juuri), sLib = fs.readFileSync(path.join(juuri, 'lib/tm_lib_i18n.js'), 'utf8');
  const L = lataaLang(src), olLib = lataaSv(sLib, 'TM_LIB_I18N'), uudetP = [], uudetL = [];
  for (const [a, fi, sv] of pelaaja) {
    const fi0 = (L.fi.pelaaja || {})[a], sv0 = (L.sv.pelaaja || {})[a];
    if (fi0 === fi && sv0 === sv) { ohitettu.push(a); continue; }
    if (fi0 !== undefined || sv0 !== undefined) { virheet.push(a + ': osittain koodissa'); continue; }
    uudetP.push([a, fi, sv]);
  }
  for (const [a, sv] of lib) { if (olLib[a] === sv) { ohitettu.push(a); continue; } if (olLib[a] !== undefined) { virheet.push(a + ': eri arvo koodissa'); continue; } uudetL.push([a, sv]); }
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  const OTSAKE = 'sv-käännöserä 116 (PM 26.12.2026; vienti scripts/i18n_vie_sv_era116.cjs): jakson valinta (ALOITUSSIVU B)';
  if (uudetP.length) {
    const lines = src.split('\n'), idx = lines.map((l, i) => (/^    pelaaja: \{/.test(l) ? i : -1)).filter((i) => i >= 0); if (idx.length !== 3) throw new Error('pelaaja-lohkoja ei 3');
    const kohta = idx.map((i0) => { let j = i0 + 1; while (!/^    \},?\s*(\/\/.*)?$/.test(lines[j])) j++; return j; });
    [['sv', 1], ['fi', 0]].forEach(([kieli, n]) => lines.splice(kohta[n], 0, '      // ' + OTSAKE, ...uudetP.map(([a, fi, sv]) => '      ' + a + ': ' + q(kieli === 'fi' ? fi : sv) + ',')));
    src = lines.join('\n');
  }
  if (uudetL.length) {
    const a = sLib.indexOf("      'ktp_omat_lahde_tm': "), e = sLib.indexOf('\n', a); if (a < 0) throw new Error("'ktp_omat_lahde_tm' ei löydy");
    sLib = sLib.slice(0, e + 1) + '      // ' + OTSAKE + '\n' + uudetL.map(([x, y]) => '      ' + q(x) + ': ' + q(y) + ',').join('\n') + '\n' + sLib.slice(e + 1);
  }
  const U = lataaLang(src), UL = lataaSv(sLib, 'TM_LIB_I18N');
  for (const [a, fi, sv] of uudetP) { if (U.fi.pelaaja[a] !== fi) virheet.push('verifiointi fi.' + a); if (U.sv.pelaaja[a] !== sv) virheet.push('verifiointi sv.' + a); }
  for (const [a, sv] of uudetL) if (UL[a] !== sv) virheet.push('verifiointi lib.' + a);
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  const kirjoita = !!(opts.kirjoita && (uudetP.length || uudetL.length));
  if (kirjoita) { if (uudetP.length) LL.kirjoita(juuri, src); if (uudetL.length) fs.writeFileSync(path.join(juuri, 'lib/tm_lib_i18n.js'), sLib); }
  return { virheet, lisatty: uudetP.length + uudetL.length, ohitettu, kirjoitettu: kirjoita };
}
module.exports = { vie, LIB };
if (require.main === module) {
  const t = vie({ kirjoita: !process.argv.includes('--kuiva'), tiedosto: process.argv.filter((x) => /\.json$/.test(x))[0] });
  if (t.virheet.length) { console.error('VIENTI KAATUI, mitään ei kirjoitettu:\n- ' + t.virheet.join('\n- ')); process.exit(1); }
  console.log(JSON.stringify(t));
}
