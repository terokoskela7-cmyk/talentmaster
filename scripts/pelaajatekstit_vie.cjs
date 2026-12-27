#!/usr/bin/env node
/* Pelaajatekstit (sv-erä 115) → lib/tm_pelaajatekstit_data.js. Code EI kirjoita ruotsia (CLAUDE.md §0): fi ja sv kopioidaan JSONista sellaisenaan.
   Ajo: node scripts/pelaajatekstit_vie.cjs [polku/sv_kaannoserae_115_palautus.json]   (oletus: .sv_palautukset/sv_kaannoserae_115_palautus.json repon juuresta tai päärepon vierestä)
   Avain = <aihe>.<osa>.<ikä> (ikä 13_19 | 8_12) tai <aihe>.miksi. en puuttuu tarkoituksella → en-kieli putoaa nykyiseen tekstiin. Idempotentti. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const kandidaatit = [process.argv[2], path.join(ROOT, '.sv_palautukset/sv_kaannoserae_115_palautus.json'), path.join(process.env.HOME || '', 'talentmaster/.sv_palautukset/sv_kaannoserae_115_palautus.json')].filter(Boolean);
const lahde = kandidaatit.find((f) => fs.existsSync(f)); if (!lahde) { console.error('erä 115 puuttuu'); process.exit(1); }
const J = JSON.parse(fs.readFileSync(lahde, 'utf8')), rivit = J.osiot.pelaajatekstit.rivit, ulos = {}, viat = [];
Object.keys(rivit).forEach((k) => {
  const p = k.split('.'), r = rivit[k]; if (typeof r.fi !== 'string' || !r.fi || typeof r.sv !== 'string' || !r.sv) { viat.push(k); return; }
  const a = (ulos[p[0]] = ulos[p[0]] || {});
  if (p[1] === 'miksi' && p.length === 2) a.miksi = { fi: r.fi, sv: r.sv };
  else if (p.length === 3 && /^[a-z]$/.test(p[1]) && (p[2] === '13_19' || p[2] === '8_12')) ((a[p[1]] = a[p[1]] || {})[p[2]] = { fi: r.fi, sv: r.sv });
  else viat.push(k);
});
if (viat.length) { console.error('virheelliset rivit:', viat.join(', ')); process.exit(1); }
/* yksi rivi per osa (lib/-tiedoston rivikatto: vartija 1) */
const muoto = (o) => '{\n' + Object.keys(o).map((a) => '    ' + JSON.stringify(a) + ': {\n' + Object.keys(o[a]).map((k) => '      ' + JSON.stringify(k) + ': ' + JSON.stringify(o[a][k])).join(',\n') + '\n    }').join(',\n') + '\n  }';
const sis = '/* ════════════════════════════════════════════════════════════════════════\n   tm_pelaajatekstit_data.js — GENEROITU (scripts/pelaajatekstit_vie.cjs ← .sv_palautukset/sv_kaannoserae_115_palautus.json, PM 26.12.2026). ÄLÄ MUOKKAA KÄSIN (CLAUDE.md §0).\n   Pelaajan sovelluksen omat tekstit: 14 aihetta × osat a–g × kaksi ikäversiota (13_19 | 8_12) + miksi. { <aihe>: { miksi:{fi,sv}, <osa>: { "13_19":{fi,sv}, "8_12":{fi,sv} } } }\n   Dual-export: module.exports || window.TM_PELAAJATEKSTIT_DATA.\n════════════════════════════════════════════════════════════════════════ */\n(function (root) {\n  \'use strict\';\n  var D = ' + muoto(ulos) + ';\n  if (typeof module !== \'undefined\' && module.exports) module.exports = D; else if (root) root.TM_PELAAJATEKSTIT_DATA = D;\n})(typeof window !== \'undefined\' ? window : this);\n';
fs.writeFileSync(path.join(ROOT, 'lib/tm_pelaajatekstit_data.js'), sis);
console.log('ok', Object.keys(ulos).length, 'aihetta,', Object.keys(rivit).length, 'riviä ←', lahde);
