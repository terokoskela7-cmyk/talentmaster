#!/usr/bin/env node
/* sv-erä 29 + puuttuvat kertymätekstit (PR K1-2; PM 31.12.2026): 17 riviä → VIENTI koodiin. Kohde lib/tm_lib_i18n.js TM_LIB_I18N.sv (avain = fi-teksti, jaettu Master/Polku/Pelaaja).
   Lähde: docs/i18n/sv_kaannoserae_29_palautus.json (PM) osio master_ja_kertyma. Code EI kirjoita ruotsia (§0): jokainen sv on PM:n rivi merkki merkiltä.
   Jos avaimella on jo sv: vanha jää ja ero raportoidaan (eivät virhe). Erän 29 aiemmin vietyjä rivejä ei muuteta. Idempotentti; virhe → mitään ei kirjoiteta.
   Ajo: node scripts/i18n_vie_sv_era29_kertyma.cjs [--kuiva] */
'use strict';
const fs = require('fs');
const path = require('path');
const { sopii, lataaSv, q } = require('./i18n_vie_sv_era53_19.cjs');
const ROOT = path.join(__dirname, '..');
const PALAUTUS = 'docs/i18n/sv_kaannoserae_29_palautus.json', OSIO = 'master_ja_kertyma', KARTTA = 'lib/tm_lib_i18n.js', NIMI = 'TM_LIB_I18N';
const ANKKURI = "      'Kausi on vasta alussa — jokainen treeni ja omatoiminen kirjaus kertyy tähän.': ";
const OTSAKE = 'sv-käännöserä 29 + puuttuvat kertymätekstit (PM 31.12.2026; ' + PALAUTUS + '; vienti scripts/i18n_vie_sv_era29_kertyma.cjs) — K1-2 Harjoittelu-kertymä';

function vie(opts) {
  opts = opts || {}; const juuri = opts.juuri || ROOT, lue = (f) => fs.readFileSync(path.join(juuri, f), 'utf8'), virheet = [], ohitettu = [], erot = [];
  const J = JSON.parse(lue(PALAUTUS)), PR = (J.osiot[OSIO] || {}).rivit;
  if (JSON.stringify(Object.keys(J.osiot)) !== '["' + OSIO + '"]' || !PR) return { virheet: ['osiot ≠ [' + OSIO + ']'], lisatty: 0, ohitettu, erot, kirjoitettu: false };
  if (Object.keys(PR).length !== J._rivit_yhteensa) virheet.push('rivejä ' + Object.keys(PR).length + ' ≠ _rivit_yhteensa ' + J._rivit_yhteensa);
  const src = lue(KARTTA), ol = lataaSv(src, NIMI), uudet = [];
  for (const [k, r] of Object.entries(PR)) {
    if (r.fi !== k) { virheet.push(k + ': fi ≠ avain'); continue; }
    if (typeof r.sv !== 'string' || !r.sv.trim()) { virheet.push(k + ': sv puuttuu'); continue; }
    const syy = sopii(r.fi, r.sv); if (syy) { virheet.push(k + ': ' + syy); continue; }
    if (typeof ol[k] === 'string') { if (ol[k] === r.sv) ohitettu.push(k); else { ohitettu.push(k); erot.push({ avain: k, vanha: ol[k], palautus: r.sv }); } continue; }
    uudet.push([k, r.sv]);
  }
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, erot, kirjoitettu: false };
  let uusi = src;
  if (uudet.length) {
    const i = src.indexOf(ANKKURI); if (i < 0 || src.indexOf(ANKKURI, i + 1) >= 0) return { virheet: ['lisäyskohtaa (erän 29 viimeinen rivi) ei löydy tasan kerran'], lisatty: 0, ohitettu, erot, kirjoitettu: false };
    const loppu = src.indexOf('\n', i) + 1;
    uusi = src.slice(0, loppu) + '      // ── ' + OTSAKE + '\n' + uudet.map(([k, sv]) => '      ' + q(k) + ': ' + q(sv) + ',').join('\n') + '\n' + src.slice(loppu);
  }
  const V = lataaSv(uusi, NIMI); for (const [k, sv] of uudet) if (V[k] !== sv) virheet.push('verifiointi: ' + k);
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, erot, kirjoitettu: false };
  const kirjoita = !!(opts.kirjoita && uudet.length); if (kirjoita) fs.writeFileSync(path.join(juuri, KARTTA), uusi);
  return { virheet, lisatty: uudet.length, ohitettu, erot, kirjoitettu: kirjoita };
}
module.exports = { vie, PALAUTUS, OSIO };
if (require.main === module) {
  const t = vie({ kirjoita: !process.argv.includes('--kuiva') });
  if (t.virheet.length) { console.error('VIENTI KAATUI, mitään ei kirjoitettu:\n- ' + t.virheet.join('\n- ')); process.exit(1); }
  console.log(JSON.stringify({ lisatty: t.lisatty, ohitettu: t.ohitettu, erot: t.erot, kirjoitettu: t.kirjoitettu }));
}
