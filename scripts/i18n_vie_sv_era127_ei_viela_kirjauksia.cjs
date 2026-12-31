#!/usr/bin/env node
/* sv-erä 127 · 'Ei vielä kirjauksia' jaettuun kirjastokarttaan (PR "main vihreäksi", PM 31.12.2026, issue #1435).
   Kertymänäkymän tyhjä rivi (lib/tm_harjoituskertyma_nakyma.js) haki tekstiä kartoista, jotka Kehitystyöpöytä lataa (tm_lib_i18n, tm_i18n_common, tm_master_i18n);
   ruotsinnos oli vain tm_henkilosto_i18n.js:ssä (erä 100), jota se ei lataa. Teksti = PM:n rivi erän 100 palautuksesta merkki merkiltä (Code ei kirjoita ruotsia, §0).
   Kohde lib/tm_lib_i18n.js TM_LIB_I18N.sv (avain = fi-teksti). Idempotentti; virhe → mitään ei kirjoiteta.   Ajo: node scripts/i18n_vie_sv_era127_ei_viela_kirjauksia.cjs [--kuiva] */
'use strict';
const fs = require('fs');
const path = require('path');
const { sopii, lataaSv, q } = require('./i18n_vie_sv_era53_19.cjs');
const ROOT = path.join(__dirname, '..');
const PALAUTUS = 'docs/i18n/sv_kaannoserae_100_palautus.json', OSIO = 'seura_kaikki', AVAIN = 'Ei vielä kirjauksia', KARTTA = 'lib/tm_lib_i18n.js', NIMI = 'TM_LIB_I18N';
const OTSAKE = '      // ── sv-erä 127: kertymän tyhjä rivi Kehitystyöpöydän kartoissa (PM:n rivi ' + PALAUTUS + '; vienti scripts/i18n_vie_sv_era127_ei_viela_kirjauksia.cjs)';
const ERA29 = "sv-käännöserä 29 + puuttuvat kertymätekstit";

function vie(opts) {
  opts = opts || {}; const juuri = opts.juuri || ROOT, lue = (f) => fs.readFileSync(path.join(juuri, f), 'utf8'), virheet = [];
  const r = ((JSON.parse(lue(PALAUTUS)).osiot[OSIO] || {}).rivit || {})[AVAIN];
  if (!r) return { virheet: ['rivi puuttuu: ' + AVAIN], lisatty: 0, kirjoitettu: false };
  if (r.fi !== AVAIN) virheet.push('fi ≠ avain'); if (typeof r.sv !== 'string' || !r.sv.trim()) virheet.push('sv puuttuu');
  const syy = virheet.length ? null : sopii(r.fi, r.sv); if (syy) virheet.push(syy);
  const src = lue(KARTTA), ol = lataaSv(src, NIMI);
  if (virheet.length) return { virheet, lisatty: 0, kirjoitettu: false };
  if (typeof ol[AVAIN] === 'string') return { virheet: ol[AVAIN] === r.sv ? [] : ['avaimella on jo eri sv: ' + ol[AVAIN]], lisatty: 0, kirjoitettu: false, ohitettu: true };
  const lines = src.split('\n'), i0 = lines.findIndex((l) => l.indexOf(ERA29) >= 0); if (i0 < 0) return { virheet: ['erän 29 lohkoa ei löydy'], lisatty: 0, kirjoitettu: false };
  let i = i0 + 1; while (/^      '/.test(lines[i])) i++;   // lohkon loppu
  lines.splice(i, 0, OTSAKE, '      ' + q(AVAIN) + ': ' + q(r.sv) + ',');
  const uusi = lines.join('\n');
  if (lataaSv(uusi, NIMI)[AVAIN] !== r.sv) return { virheet: ['verifiointi'], lisatty: 0, kirjoitettu: false };
  if (opts.kirjoita) fs.writeFileSync(path.join(juuri, KARTTA), uusi);
  return { virheet, lisatty: 1, kirjoitettu: !!opts.kirjoita };
}
module.exports = { vie, PALAUTUS, OSIO, AVAIN };
if (require.main === module) { const t = vie({ kirjoita: !process.argv.includes('--kuiva') }); console.log(JSON.stringify(t)); process.exit(t.virheet.length ? 1 : 0); }
