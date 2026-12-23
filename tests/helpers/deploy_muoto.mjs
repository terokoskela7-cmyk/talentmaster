/* Masterin DEPLOY-muoto selaintesteihin: scripts/versiotiiviste.js laske() → pääskripti irrotettu tm_master_main.js:ään, head-lohkot tm_master_alku.js:ään, KAIKKI skriptilataukset defer (kuten staging/tuotanto).
   Repon inline-muoto ei paljasta deferin aiheuttamia järjestysvikoja (esim. laiskojen porttien asennus ennen pääskriptiä, 26.11.2026). Käyttö: sivu(html, JUURI, { deploy: true }) (kalenteri_sivu.mjs) tai deployHtml(JUURI). */
import fs from 'fs'; import os from 'os'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
/* vaihe2 (oletus false): Masterin kaksivaiheinen lataus (scripts/master_vaihe2.js) on deployn oletus, mutta tämän harnessin probe ajetaan DOMContentLoadedissa kirjastot (defer) paikoillaan ja ENNEN laiskojen
   porttien asennusta — vaiheistetussa muodossa kirjastot tulevat DCL:n jälkeen ja probe osuisi portteihin (setWs('cal') lataisi laiskat → L2/L3-väitteet "avaus ei hae" eivät pätisi). Siksi tämä harness
   ajaa A-muodon (TM_MASTER_VAIHE2=0); vaiheistettu muoto on oma testinsä (master_vaihe2_selain.test.js: deployHtml(juuri, sivu, { vaihe2: true })). */
export function deployHtml(juuri, sivuTiedosto = 'TalentMaster_Master_v16.html', opts = {}) {
  const VT = require('../../scripts/versiotiiviste.js'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'tm_deploy_')), vanha = process.env.TM_MASTER_VAIHE2;
  if (opts.vaihe2) delete process.env.TM_MASTER_VAIHE2; else process.env.TM_MASTER_VAIHE2 = '0';
  let r; try { r = VT.laske(juuri); } finally { if (vanha === undefined) delete process.env.TM_MASTER_VAIHE2; else process.env.TM_MASTER_VAIHE2 = vanha; }
  fs.writeFileSync(path.join(T, 'tm_master_main.js'), r.tiedostot['tm_master_main.js']);
  fs.writeFileSync(path.join(T, 'tm_master_alku.js'), r.tiedostot['tm_master_alku.js'].replace(/\?v=[0-9a-f]{8}/g, ''));
  let html = r.tiedostot[sivuTiedosto]
    .replace(/<script src="tm_master_main\.js\?v=[0-9a-f]{8}" defer>/, '<script src="file://' + path.join(T, 'tm_master_main.js') + '" defer>')
    .replace(/<script src="tm_master_alku\.js\?v=[0-9a-f]{8}" defer>/, '<script src="file://' + path.join(T, 'tm_master_alku.js') + '" defer>');
  if (r.tiedostot['tm_master_vaihe2.js'] != null) {   // vain opts.vaihe2: vaihe 2 -lataaja omaan tiedostoonsa; sen ladattavat lib-polut ratkeavat <base href>:illa
    fs.writeFileSync(path.join(T, 'tm_master_vaihe2.js'), r.tiedostot['tm_master_vaihe2.js']);
    html = html.replace(/<script src="tm_master_vaihe2\.js\?v=[0-9a-f]{8}" defer>/, '<script src="file://' + path.join(T, 'tm_master_vaihe2.js') + '" defer>');
  }
  return html;
}
/** harnessin probe-skripti on viimeinen inline-skripti → DOMContentLoadediin (deferatut skriptit on silloin ajettu; inline-muodossa sama hetki). */
export function probeDclHun(html) {
  const i = html.lastIndexOf('<script>'), j = html.lastIndexOf('</script>');
  if (html.slice(i + 8, j).startsWith('document.addEventListener("DOMContentLoaded"')) return html;   // M2m: kalenteri_sivu.sivu() kääri probe:n jo DCL:ään (Master alustaa Firebasen DCL:ssä) → idempotentti
  return html.slice(0, i) + '<script>document.addEventListener("DOMContentLoaded",function(){' + html.slice(i + 8, j) + '});</script>' + html.slice(j + 9);
}

/* PELAAJA (PM 27.11.2026): DEPLOY-muoto — pääskripti (tm_pelaaja_main.js) + P6 (tm_pelaaja_p6.js) irrotettu, kaikki skriptit defer, odotustilan tynkä (versiotiiviste.js LOHKOT_ULOS + LYKKAYS).
   → { html, dir }: html viittaa irrotettuihin tiedostoihin file://-poluilla (?v poistettu, kuten Masterin deployHtml); `<base href>` = juuri, jotta lib/…-polut toimivat file://-osoitteesta. */
export function deployPelaaja(juuri) {
  const VT = require('../../scripts/versiotiiviste.js'), r = VT.laske(juuri), T = fs.mkdtempSync(path.join(os.tmpdir(), 'tm_deploy_pel_'));
  let html = r.tiedostot['TalentMaster_Pelaaja_v7.html'];
  for (const n of ['tm_pelaaja_main.js', 'tm_pelaaja_p6.js', 'tm_pelaaja_vaihe2.js'].filter((x) => r.tiedostot[x] != null)) {   // vaihe 2 -lataaja (kaksivaiheinen lataus, oletus): sen ladattavat lib-polut ratkeavat <base href>:illa
    fs.writeFileSync(path.join(T, n), r.tiedostot[n]);
    html = html.replace(new RegExp('<script src="' + n.replace('.', '\\.') + '\\?v=[0-9a-f]{8}" defer>'), '<script src="file://' + path.join(T, n) + '" defer>');
  }
  return { html: html.replace(/\?v=[0-9a-f]{8}/g, ''), dir: T, raportti: r.raportti };
}
