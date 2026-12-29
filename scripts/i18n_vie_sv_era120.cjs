#!/usr/bin/env node
/* sv-erä 120 (PR 1f, #1425: kalenteritapahtuman muokkausoikeuden selite + Viimeksi muutti; PM 29.12.2026): 2 riviä → VIENTI koodiin. Kohde lib/tm_master_i18n.js (masterT, avain = fi-teksti).
   Lähde: docs/i18n/sv_kaannoserae_120_palautus.json (PM) ↔ docs/i18n/sv_kaannoserae_120_gemini.json (lähetetty erä). Kaista: Tero.
   Code EI kirjoita ruotsia (§0): arvo kopioidaan merkki merkiltä ja vienti VERIFIOIDAAN lataamalla kartta uudelleen. Idempotentti; virhe → ei kirjoiteta mitään.
   Ajo: node scripts/i18n_vie_sv_era120.cjs [--kuiva] */
'use strict';
const fs = require('fs');
const path = require('path');
const { sopii, lataaSv, lisaaKarttaan } = require('./i18n_vie_sv_era53_19.cjs');
const ROOT = path.join(__dirname, '..');
const PALAUTUS = 'docs/i18n/sv_kaannoserae_120_palautus.json', LAHETYS = 'docs/i18n/sv_kaannoserae_120_gemini.json', OSIO = 'master_kalenteri';
const KARTTA = 'lib/tm_master_i18n.js', NIMI = 'TM_MASTER_I18N', LAHTEET = ['lib/tm_kalenteri_kyselyt.js'];
/* Kartta: lib/tm_master_i18n.js (masterT) — lib kutsuu t('…') */
const OTSAKE = 'sv-käännöserä 120 (PM 29.12.2026; ' + PALAUTUS + '; vienti scripts/i18n_vie_sv_era120.cjs) — PR 1f: kalenteritapahtuman muokkausoikeus (#1425)';

function vie(opts) {
  opts = opts || {}; const juuri = opts.juuri || ROOT, lue = (f) => fs.readFileSync(path.join(juuri, f), 'utf8'), virheet = [], ohitettu = [];
  const P = JSON.parse(lue(PALAUTUS)).osiot || {}, G = JSON.parse(lue(LAHETYS)).osiot || {};
  if (JSON.stringify(Object.keys(P)) !== '["' + OSIO + '"]' || JSON.stringify(Object.keys(G)) !== '["' + OSIO + '"]') return { virheet: ['osiot ≠ [' + OSIO + ']'], lisatty: 0, ohitettu, kirjoitettu: false };
  const PR = P[OSIO].rivit, GR = G[OSIO].rivit;
  if (JSON.stringify(Object.keys(PR).sort()) !== JSON.stringify(Object.keys(GR).sort())) virheet.push('avaimet ≠ lähetetty erä');
  const src = lue(KARTTA), ol = lataaSv(src, NIMI), koodi = LAHTEET.map(lue).join('\n'), uudet = [];
  for (const [k, r] of Object.entries(PR)) {
    const g = GR[k] || {};
    if (r.fi !== k || g.fi !== k || g.sv !== '') { virheet.push(k + ': fi ≠ lähetetty erä'); continue; }
    if (typeof r.sv !== 'string' || !r.sv.trim()) { virheet.push(k + ': sv puuttuu'); continue; }
    if (!koodi.includes("'" + k + "'")) { virheet.push(k + ': fi-tekstiä ei löydy koodista'); continue; }
    const syy = sopii(k, r.sv); if (syy) { virheet.push(k + ': ' + syy); continue; }
    if (typeof ol[k] === 'string') { if (ol[k] === r.sv) ohitettu.push(k); else virheet.push(k + ': jo kartassa eri sv:llä'); continue; }
    uudet.push([k, r.sv]);
  }
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  const uusi = uudet.length ? lisaaKarttaan(src, uudet, OTSAKE) : src, V = lataaSv(uusi, NIMI);
  for (const [k, sv] of uudet) if (V[k] !== sv) virheet.push('verifiointi: ' + k);
  if (virheet.length) return { virheet, lisatty: 0, ohitettu, kirjoitettu: false };
  const kirjoita = !!(opts.kirjoita && uudet.length); if (kirjoita) fs.writeFileSync(path.join(juuri, KARTTA), uusi);
  return { virheet, lisatty: uudet.length, ohitettu, kirjoitettu: kirjoita };
}
module.exports = { vie, PALAUTUS, LAHETYS };
if (require.main === module) {
  const t = vie({ kirjoita: !process.argv.includes('--kuiva') });
  if (t.virheet.length) { console.error('VIENTI KAATUI, mitään ei kirjoitettu:\n- ' + t.virheet.join('\n- ')); process.exit(1); }
  console.log(JSON.stringify(t));
}
