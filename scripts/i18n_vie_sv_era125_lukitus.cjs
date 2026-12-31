#!/usr/bin/env node
/* Erä 125 (PM 31.12.2026): lukitusviestin (pelaaja.liian_monta_yritysta_yrita_myohemm) teksti fi + sv + en, MERKKI MERKILTÄ palautuksesta.
   Muuttaa olemassa olevaa avainta: vanha teksti tarkistetaan ennen korvausta, korvattava rivi löytyy tasan kerran. Idempotentti. Ajo: node scripts/i18n_vie_sv_era125_lukitus.cjs [--kuiva] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PALAUTUS = 'docs/i18n/sv_kaannoserae_125_palautus.json';
const AVAIN = 'liian_monta_yritysta_yrita_myohemm';
const VANHA = { fi: 'Liian monta yritystä. Yritä myöhemmin.', sv: 'För många försök. Försök senare.', en: 'Too many attempts. Try again later.' };
const TIEDOSTO = { fi: 'lib/tm_lang.js', sv: 'lib/tm_lang_sv.js', en: 'lib/tm_lang_en.js' };
const q = (s) => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
function vie(opts) {
  opts = opts || {}; const juuri = opts.juuri || ROOT, virheet = [], tehty = [], ohitettu = [];
  const r = JSON.parse(fs.readFileSync(path.join(juuri, PALAUTUS), 'utf8')).osiot.tekstit.rivit['pelaaja.' + AVAIN];
  const kirjoitus = {};
  for (const k of ['fi', 'sv', 'en']) {
    const f = path.join(juuri, TIEDOSTO[k]), src = fs.readFileSync(f, 'utf8');
    const vanha = '      ' + AVAIN + ': ' + q(VANHA[k]) + ',', uusi = '      ' + AVAIN + ': ' + q(r[k]) + ',';
    if (src.split(uusi).length - 1 === 1 && src.split(vanha).length - 1 === 0) { ohitettu.push(k); continue; }
    const n = src.split(vanha).length - 1;
    if (n !== 1) { virheet.push(k + ': korvattava rivi löytyi ' + n + ' kertaa (pitää olla 1)'); continue; }
    kirjoitus[f] = src.replace(vanha, () => uusi); tehty.push(k);
  }
  if (!virheet.length && !opts.kuiva) for (const [f, s] of Object.entries(kirjoitus)) fs.writeFileSync(f, s);
  return { virheet, tehty, ohitettu };
}
module.exports = { vie, AVAIN, PALAUTUS, VANHA, TIEDOSTO, q };
if (require.main === module) { const t = vie({ kuiva: process.argv.includes('--kuiva') }); console.log(JSON.stringify(t)); process.exit(t.virheet.length ? 1 : 0); }
