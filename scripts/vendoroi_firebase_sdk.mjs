/* Firebase modulaarinen SDK omalle originille (Pelaaja M2, PR "SDK omalta Hostingilta").
   Hakee gstatic-ESM-tiedostot (app, app-check, auth, firestore, functions, storage) ja kirjoittaa ne `vendor/firebase/<versio>/`:
     · `from"https://www.gstatic.com/firebasejs/<v>/firebase-app.js"` → `from"./firebase-app.js"` (muuten jokainen paketti toisi gstaticista OMAN app-instanssinsa → kaksi appia + gstatic-pyynnöt säilyvät)
     · `//# sourceMappingURL=…` -rivit pois (map-tiedostoja ei vendoroida → turha 404 devtoolsissa)
   `MANIFEST.json`: upstream-tiiviste (gstaticin alkuperäinen) + vendoroidun tiedoston tiiviste. Testi `tests/vendor_firebase_sdk.test.js` vartioi vendoroitua puolta; tämä skripti upstream-puolta.
   Käyttö:  node scripts/vendoroi_firebase_sdk.mjs [versio]            → kirjoittaa (versio oletus = lib/tm_pelaaja_sdk.js:n MODULAR_VERSIO-kommentti, nyt 10.12.0)
            node scripts/vendoroi_firebase_sdk.mjs --tarkista [versio]  → hakee uudelleen ja vertaa upstream-tiivisteisiin (exit 1 jos gstaticin tiedosto on muuttunut)
   Versionvaihto: aja uudella versiolla → uusi hakemisto; päivitä lib/tm_pelaaja_sdk.js:n importit + tests/firebase_sdk_versio.test.js MODULAR_VERSIO. Polku sisältää version → tiedostot ovat muuttumattomia (Hosting: immutable-cache). */
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PAKETIT = ['app', 'app-check', 'auth', 'firestore', 'functions', 'storage'];   // storage: Master M1m (laiska import(), ei Pelaajan eikä vaiheen 1 tavuissa)
const sha = (b) => createHash('sha256').update(b).digest('hex');
const args = process.argv.slice(2), tarkista = args.includes('--tarkista'), versio = args.find((a) => /^\d+\.\d+\.\d+$/.test(a)) || '10.12.0';
const LISENSSI_URL = 'https://raw.githubusercontent.com/firebase/firebase-js-sdk/firebase%40' + versio + '/LICENSE';
const kohde = join(JUURI, 'vendor', 'firebase', versio);

/** upstream-teksti → vendoroitu teksti (puhdas funktio; testi käyttää samaa) */
export function muunna(teksti, v, nimi) {
  const alku = 'https://www.gstatic.com/firebasejs/' + v + '/';
  let ulos = teksti.replace(/\n?\/\/# sourceMappingURL=\S+\s*$/, '\n');
  const tuonnit = [...ulos.matchAll(/from\s*(["'])(https?:[^"']+)\1/g)].map((m) => m[2]);
  for (const t of tuonnit) if (!t.startsWith(alku) || !/firebase-[\w-]+\.js$/.test(t)) throw new Error(nimi + ': odottamaton ulkoinen tuonti ' + t);
  ulos = ulos.replace(/from\s*(["'])https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/(firebase-[\w-]+\.js)\1/g, 'from"./$2"');
  if (/from\s*["']https?:|import\s*\(\s*["']https?:|import\s*["']https?:/.test(ulos)) throw new Error(nimi + ': ulkoinen tuonti jäi koodiin muunnoksen jälkeen');   // firebase-app.js sisältää gstatic-URL:n myös TUNNISTE-merkkijonoina (komponentin/loggerin nimi) — ne jäävät ennalleen, eivät ole latauksia
  return ulos;
}
async function hae(nimi) {
  const r = await fetch('https://www.gstatic.com/firebasejs/' + versio + '/' + nimi, { headers: { 'accept-encoding': 'identity' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(nimi + ': HTTP ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const manifestiP = join(kohde, 'MANIFEST.json'), vanha = existsSync(manifestiP) ? JSON.parse(readFileSync(manifestiP, 'utf8')) : null;
  const manifesti = { versio, lahde: 'https://www.gstatic.com/firebasejs/' + versio + '/', muunnos: 'gstatic-tuonnit → ./ (suhteellinen); sourceMappingURL poistettu (scripts/vendoroi_firebase_sdk.mjs)', tiedostot: {} };
  let ero = 0;
  for (const p of PAKETIT) {
    const nimi = 'firebase-' + p + '.js', alkuperainen = await hae(nimi), teksti = muunna(alkuperainen.toString('utf8'), versio, nimi);
    manifesti.tiedostot[nimi] = { upstream_sha256: sha(alkuperainen), sha256: sha(teksti), tavua: Buffer.byteLength(teksti) };
    if (tarkista) { const v = vanha && vanha.tiedostot[nimi]; if (!v || v.upstream_sha256 !== manifesti.tiedostot[nimi].upstream_sha256) { ero++; console.error('ERO ' + nimi + ': gstaticin tiedosto ≠ vendoroitu lähde'); } }
    else { mkdirSync(kohde, { recursive: true }); writeFileSync(join(kohde, nimi), teksti); }
  }
  const lic = Buffer.from(await (await fetch(LISENSSI_URL, { signal: AbortSignal.timeout(30000) })).arrayBuffer());   // Apache-2.0 (+ protobuf BSD-3) — vendoroitu koodi vaatii lisenssitekstin mukaan
  manifesti.lisenssi = { tiedosto: 'LICENSE', lahde: LISENSSI_URL, sha256: sha(lic), tavua: lic.length, huomio: 'Apache-2.0; protobuf-kirjasto BSD-3-Clause (kuvattu tiedostossa)' };
  if (tarkista) { if (!vanha || !vanha.lisenssi || vanha.lisenssi.sha256 !== manifesti.lisenssi.sha256) { ero++; console.error('ERO LICENSE'); } }
  else writeFileSync(join(kohde, 'LICENSE'), lic);
  if (tarkista) { console.log(ero ? ero + ' eroa' : 'upstream = vendoroitu lähde (' + PAKETIT.length + ' tiedostoa)'); process.exit(ero ? 1 : 0); }
  writeFileSync(manifestiP, JSON.stringify(manifesti, null, 2) + '\n');
  console.log('vendor/firebase/' + versio + ': ' + PAKETIT.length + ' tiedostoa, ' + Object.values(manifesti.tiedostot).reduce((s, f) => s + f.tavua, 0) + ' tavua');
}
