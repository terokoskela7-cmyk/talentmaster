#!/usr/bin/env node
/* Kotiharjoitteet (kehon treenit): generoi lib/tm_kotitreeni_data.js docs/data/kotiharjoitteet_v1.json:sta.
   Ajo:  node scripts/generoi_kotiharjoitteet.cjs            → kirjoittaa tiedoston (idempotentti)
         node scripts/generoi_kotiharjoitteet.cjs --tarkista → poistuu 1:llä, jos lib ei vastaa JSONia
   Ei käsin muokkausta: libin otsikossa on lähteen sha256, jota testi vertaa (tests/kotitreeni_data.test.js).
   Muoto: yksi rivi per harjoite (tiivis JSON), ei välilyöntejä. Dual-export: module.exports || window.TM_KOTITREENI_DATA. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const LAHDE = path.join(ROOT, 'docs/data/kotiharjoitteet_v1.json'), KOHDE = path.join(ROOT, 'lib/tm_kotitreeni_data.js');

function sisalto(lahdeTeksti) {
  const d = JSON.parse(lahdeTeksti);
  if (!d || !Array.isArray(d.harjoitteet) || !d.parit) throw new Error('kotiharjoitteet_v1.json: parit/harjoitteet puuttuvat');
  const sha = crypto.createHash('sha256').update(lahdeTeksti).digest('hex');
  const rivit = d.harjoitteet.map((h) => '    ' + JSON.stringify(h));
  return '/* GENEROITU — ÄLÄ MUOKKAA KÄSIN. Lähde: docs/data/kotiharjoitteet_v1.json (sha256 ' + sha + '). Generaattori: node scripts/generoi_kotiharjoitteet.cjs.\n'
    + '   Kehon treenien harjoitteet (22), parit ja tekstit fi + sv (PM 31.12.2026). Logiikka: lib/tm_kotitreeni.js. Dual-export: module.exports || window.TM_KOTITREENI_DATA. */\n'
    + '(function (root) {\n  \'use strict\';\n  var DATA = {\n    sha: ' + JSON.stringify(sha) + ',\n    parit: ' + JSON.stringify(d.parit) + ',\n    harjoitteet: [\n' + rivit.join(',\n') + '\n    ]\n  };\n'
    + '  if (typeof module !== \'undefined\' && module.exports) module.exports = DATA; else if (root) root.TM_KOTITREENI_DATA = DATA;\n})(typeof window !== \'undefined\' ? window : this);\n';
}
function aja(tarkista) {
  const ulos = sisalto(fs.readFileSync(LAHDE, 'utf8'));
  const nyt = fs.existsSync(KOHDE) ? fs.readFileSync(KOHDE, 'utf8') : null;
  if (tarkista) return nyt === ulos;
  if (nyt !== ulos) fs.writeFileSync(KOHDE, ulos);
  return true;
}
if (require.main === module) {
  const tarkista = process.argv.includes('--tarkista'), ok = aja(tarkista);
  if (tarkista && !ok) { console.error('lib/tm_kotitreeni_data.js ei vastaa lähdettä — aja: node scripts/generoi_kotiharjoitteet.cjs'); process.exit(1); }
  console.log(tarkista ? 'Vastaa lähdettä.' : 'Kirjoitettu: lib/tm_kotitreeni_data.js');
}
module.exports = { sisalto, aja, LAHDE, KOHDE };
