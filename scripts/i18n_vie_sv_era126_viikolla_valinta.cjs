#!/usr/bin/env node
/* Erä 126: uusi avain pelaaja.valinta_talla_viikolla_sinun ("Tällä viikolla · sinun valintasi") fi + sv + en, merkki merkiltä docs/i18n/sv_kaannoserae_126_brief.json:sta (fi + sv PM:n briiffistä, en Code).
   Lisätään avaimen valinta_sinun_valintasi jälkeen samalle riville (ei uusia rivejä: lib_vartijat-rivikatot). Idempotentti. Ajo: node scripts/i18n_vie_sv_era126_viikolla_valinta.cjs [--kuiva] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PALAUTUS = 'docs/i18n/sv_kaannoserae_126_brief.json', AVAIN = 'valinta_talla_viikolla_sinun';
const TIEDOSTO = { fi: 'lib/tm_lang.js', sv: 'lib/tm_lang_sv.js', en: 'lib/tm_lang_en.js' };
const q = (s) => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
function vie(opts) {
  opts = opts || {}; const juuri = opts.juuri || ROOT, virheet = [], tehty = [], ohitettu = [], kirjoitus = {};
  const r = JSON.parse(fs.readFileSync(path.join(juuri, PALAUTUS), 'utf8')).osiot.tekstit.rivit['pelaaja.' + AVAIN];
  for (const k of ['fi', 'sv', 'en']) {
    const f = path.join(juuri, TIEDOSTO[k]), src = fs.readFileSync(f, 'utf8'), uusi = AVAIN + ': ' + q(r[k]) + ',';
    if (src.split(uusi).length - 1 === 1) { ohitettu.push(k); continue; }
    if (src.indexOf(AVAIN + ':') >= 0) { virheet.push(k + ': avain on jo eri tekstillä'); continue; }
    const m = /valinta_sinun_valintasi: '(?:[^'\\]|\\.)*',/.exec(src); if (!m || src.split('valinta_sinun_valintasi:').length !== 2) { virheet.push(k + ': ankkuririviä ei löydy tasan kerran'); continue; }
    kirjoitus[f] = src.slice(0, m.index + m[0].length) + ' ' + uusi + src.slice(m.index + m[0].length); tehty.push(k);
  }
  if (!virheet.length && !opts.kuiva) for (const [f, s] of Object.entries(kirjoitus)) fs.writeFileSync(f, s);
  return { virheet, tehty, ohitettu };
}
module.exports = { vie, AVAIN, PALAUTUS, TIEDOSTO };
if (require.main === module) { const t = vie({ kuiva: process.argv.includes('--kuiva') }); console.log(JSON.stringify(t)); process.exit(t.virheet.length ? 1 : 0); }
