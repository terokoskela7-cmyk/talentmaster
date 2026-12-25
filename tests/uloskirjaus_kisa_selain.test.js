/* ULOSKIRJAUS-KISA · TOISTOTESTI (CODE_BRIEF_ULOSKIRJAUS_KISA vaihe 1; dokumentoi NYKYTILAN, ei korjaa mitään).
   Kysymys: peruuntuuko uloskirjaus, kun toinen välilehti uusii tokenia (getIdToken(true)) samaan aikaan? Henkilökunnan sovellukset jakavat yhden [DEFAULT]-istunnon (IndexedDB firebaseLocalStorageDb).
   MENETELMÄ (ei ajastuksen varassa): oikea SDK (Master = modulaarinen 10.12.0, compat-sivu = VP/Seura/Admin 9.22.1, vanha Master = 5986028d compat), stubattu backend (kuten master_m2_modulaarinen_selain.test.js).
   1) uusijan securetoken-vastaus PIDÄTETÄÄN (route-kahva talteen, ei vastata) → 2) toinen välilehti kirjautuu ulos → 3) vastaus VAPAUTETAAN → 4) odotetaan tilan asettumista, luetaan: kummankin välilehden currentUser, IndexedDB:n authUser-avain, uuden välilehden tila.
   POLLAUS (SDK:n 800 ms IndexedDB-kysely, jolla toinen välilehti huomaa uloskirjauksen) JÄÄDYTETÄÄN uusijan sivulla ajon ajaksi (window.__pollTauko) → "käyttäjä ehtii saada tokenin ennen kuin pollaus huomaa uloskirjauksen" on deterministinen. Tämä on se ikkuna, jonka pituus mitataan erikseen
   (näkyvä välilehti: oikea 800 ms; tausta: simuloitu viive → ARVIO). Kontrolli "myöhässä": vastaus vapautetaan vasta kun uusija on itse huomannut uloskirjauksen → istunto EI saa palata.
   Ajetaan repo-muodossa (Master-rivit samalla julkaisu-/repomuodolla kuin M2m-testi; TM_DEPLOY_MUOTO=1 tukee deploy-muotoa). Tulokset: console.table + TM_KISA_TULOS=<polku> → JSON. Keksityt tunnukset, ei kirjoituksia oikeaan backendiin. */
import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync, existsSync, writeFileSync, mkdtempSync } from 'fs';
import { join, dirname, extname } from 'path';
import os from 'os';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { haeCdn } from './helpers/cdn_valimuisti.mjs';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
const DEPLOY = process.env.TM_DEPLOY_MUOTO === '1';
const ORIGIN = 'https://tm-m2m.test';
const API_KEY = 'AIzaSyAp471lOIntzP33p9bIW3y4KbeEyBt5kIo';   // Masterin _FB.apiKey (julkinen, kuuluu clientiin)
const COMPAT_URL = /^https:\/\/www\.gstatic\.com\/firebasejs\/9\.22\.1\/firebase-[\w-]+-compat\.js$/;
const VANHA_COMMIT = '5986028d';   // viimeinen Master ENNEN M2m:ää (#1392): compat 9.22.1
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const kaynnista = () => require('playwright-core').chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--hide-scrollbars'] });
const konteksti = (selain) => selain.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' });
const viive = (ms) => new Promise((r) => setTimeout(r, ms));

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(uid) {
  const nyt = Math.floor(Date.now() / 1000);
  return b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: 'https://securetoken.google.com/talentmaster-pilot', aud: 'talentmaster-pilot', auth_time: nyt, user_id: uid, sub: uid, iat: nyt, exp: nyt + 3600,
    rooli: 'valmentaja', seuraId: 'demo', firebase: { identities: {}, sign_in_provider: 'password' } }) + '.sig';
}
let _laskettu = null;
const julkaisu = () => _laskettu || (_laskettu = require('../scripts/versiotiiviste.js').laske(JUURI));
let _vanhaJuuri = null;
function vanhaJuuri() {   // git archive → tilapäishakemisto; null jos committia ei ole (matala kloonaus)
  if (_vanhaJuuri !== null) return _vanhaJuuri || null;
  try { execSync('git cat-file -e ' + VANHA_COMMIT + '^{commit}', { cwd: JUURI, stdio: 'ignore' }); const d = mkdtempSync(join(os.tmpdir(), 'tm_vanha_master_')); execSync('git archive ' + VANHA_COMMIT + ' | tar -x -C ' + JSON.stringify(d), { cwd: JUURI, stdio: 'ignore', shell: '/bin/sh' }); _vanhaJuuri = d; } catch (e) { _vanhaJuuri = false; }
  return _vanhaJuuri || null;
}
function sisalto(rel, juuri) {
  if (DEPLOY && juuri === JUURI) { const t = julkaisu().tiedostot[rel]; if (t != null) return Buffer.from(t); }
  const f = join(juuri, rel);
  return f.startsWith(juuri) && existsSync(f) ? readFileSync(f) : null;
}
/* portti: { pidata: bool, jono: [route…] } — pidätettyihin securetoken-vastauksiin EI vastata ennen vapauta()-kutsua. */
const uusiPortti = (uid) => ({ pidata: false, jono: [], uid, vapauta() { const j = this.jono.splice(0); j.forEach((r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ id_token: jwt(uid), access_token: jwt(uid), refresh_token: 'rt-' + uid, expires_in: '3600', user_id: uid }) }).catch(() => {})); return j.length; } });
async function backend(p, uid, loki, portti, juuri) {
  await p.route(/^https?:\/\//, async (r) => {
    const u = r.request().url();
    if (loki) loki.push(u);
    if (COMPAT_URL.test(u)) return haeCdn(u).then((body) => r.fulfill({ contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' }, body }));
    if (u.startsWith(ORIGIN + '/')) {
      const rel = decodeURIComponent(new URL(u).pathname.slice(1)) || 'TalentMaster_Master_v16.html', b = sisalto(rel, juuri);
      if (b == null) return r.fulfill({ status: 404, body: '' });
      return r.fulfill({ contentType: MIME[extname(rel)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: b });
    }
    if (/identitytoolkit\.googleapis\.com\/v1\/accounts:signInWithPassword/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ idToken: jwt(uid), refreshToken: 'rt-' + uid, expiresIn: '3600', localId: uid, email: 'testi@example.test', registered: true }) });
    if (/identitytoolkit\.googleapis\.com\/v1\/accounts:lookup/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ users: [{ localId: uid, email: 'testi@example.test', providerUserInfo: [{ providerId: 'password', federatedId: 'testi@example.test', email: 'testi@example.test' }], lastLoginAt: String(Date.now()), createdAt: String(Date.now()) }] }) });
    if (/securetoken\.googleapis\.com\/v1\/token/.test(u)) {
      if (portti && portti.pidata) { portti.jono.push(r); return; }   // PIDÄTETTY: vastataan vasta vapauta()
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ id_token: jwt(uid), access_token: jwt(uid), refresh_token: 'rt-' + uid, expires_in: '3600', user_id: uid }) });
    }
    if (/google\.com\/recaptcha\/enterprise\.js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: 'window.grecaptcha={enterprise:{ready:function(f){f()},render:function(){return 1},execute:function(){return Promise.resolve("fake")}}};' });
    if (/firebaseappcheck\.googleapis\.com.*exchangeRecaptchaEnterpriseToken/.test(u)) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ token: jwt('appcheck'), ttl: '3600s' }) });
    if (/apis\.google\.com\/js\/api\.js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: 'window.gapi=window.gapi||{load:function(){}};' });
    if (/\/__\/auth\/iframe/.test(u)) return r.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    if (/google\.com\/recaptcha|firebaseappcheck\.googleapis\.com|firebaseinstallations|firestore\.googleapis\.com|cloudfunctions\.net|identitytoolkit|securetoken/.test(u)) return r.abort();
    if (/\.css(\?|$)|fonts\.googleapis\.com/.test(u)) return r.fulfill({ contentType: 'text/css', body: '' });
    if (/\.js(\?|$)/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: '' });
    return r.fulfill({ status: 204, body: '' });
  });
}
/* Pollauksen jäädytys: SDK:n IndexedDB-pollaus on setInterval(…, 800). Kääre ohittaa kutsun kun window.__pollTauko (tai viivästää: window.__pollSkip = ohitettavien kierrosten määrä). Asennetaan ennen SDK:ta. */
const POLL_KAARE = () => {
  window.__pollTauko = false; window.__pollKierrokset = 0;
  const si = window.setInterval.bind(window);
  /* window.__pollVali (ms): simuloitu taustavälilehti — selain harventaa ajastimia (Chrome: ≥ 1 s taustalla, ~1/min pitkän piilossaolon jälkeen); headless-Chrome ei harvenna (visibilityState on aina 'visible') → viive simuloidaan korvaamalla jakso. */
  window.setInterval = function (f, t) { const rest = Array.prototype.slice.call(arguments, 2); if (t === 800 && typeof f === 'function') return si(function () { window.__pollKierrokset++; if (!window.__pollTauko) return f.apply(this, arguments); }, window.__pollVali || t, ...rest); return si.apply(window, [f, t].concat(rest)); };
};
const COMPAT_SIVU = '<!doctype html><meta charset=utf-8><title>compat</title>'
  + '<script src="https://www.gstatic.com/firebasejs/9.22.1/firebase-app-compat.js"></script><script src="https://www.gstatic.com/firebasejs/9.22.1/firebase-auth-compat.js"></script>'
  + '<script>window.__tila={uid:"odottaa",n:0};var app=firebase.initializeApp({apiKey:"' + API_KEY + '",authDomain:"talentmaster-pilot.firebaseapp.com",projectId:"talentmaster-pilot",appId:"1:872561784446:web:05c4c7996dfd46ddd14a2f"});'
  + 'var a=firebase.auth();a.onAuthStateChanged(function(u){window.__tila={uid:u?u.uid:null,n:window.__tila.n+1,t:Date.now()}});'
  + 'window.__kirjaudu=function(){return a.signInWithEmailAndPassword("testi@example.test","salasana-keksitty")};</script>';

/* Välilehtityypit: 'master' = nykyinen (modulaarinen 10.12.0), 'compat' = VP/Seura/Admin-muoto (9.22.1), 'vanha' = Master ennen M2m:ää (5986028d, compat 9.22.1). */
const OMINAISUUDET = {
  master: { kuvaus: 'Master (10.12.0)', uid: '_auth.currentUser ? _auth.currentUser.uid : null', uusi: '_auth.currentUser.getIdToken(true)', ulos: '_auth.signOut()', kuuntele: '_auth.onAuthStateChanged' },
  vanha: { kuvaus: 'vanha Master (9.22.1)', uid: '_auth.currentUser ? _auth.currentUser.uid : null', uusi: '_auth.currentUser.getIdToken(true)', ulos: '_auth.signOut()', kuuntele: '_auth.onAuthStateChanged' },
  compat: { kuvaus: 'VP/compat (9.22.1)', uid: 'a.currentUser ? a.currentUser.uid : null', uusi: 'a.currentUser.getIdToken(true)', ulos: 'a.signOut()', kuuntele: 'a.onAuthStateChanged' },
};
async function avaa(sk, tyyppi, uid, kirjaudu, pollVali) {
  const p = await sk.newPage(), pyynnot = [], portti = uusiPortti(uid), juuri = tyyppi === 'vanha' ? vanhaJuuri() : JUURI, virheet = [];
  p.on('pageerror', (e) => virheet.push(String(e && e.message)));
  if (pollVali) await p.addInitScript((v) => { window.__pollVali = v; }, pollVali);
  await p.addInitScript(POLL_KAARE);
  await backend(p, uid, pyynnot, portti, juuri);
  if (tyyppi === 'compat') {
    await p.route(ORIGIN + '/compat.html', (r) => r.fulfill({ contentType: 'text/html', body: COMPAT_SIVU }));
    await p.goto(ORIGIN + '/compat.html', { waitUntil: 'load', timeout: 30000 });
    await p.waitForFunction(() => window.__tila && window.__tila.uid !== 'odottaa', null, { timeout: 20000 });
    if (kirjaudu) { await p.evaluate(() => window.__kirjaudu()); await p.waitForFunction((u) => window.__tila.uid === u, uid, { timeout: 20000 }); }
  } else {
    await p.goto(ORIGIN + '/TalentMaster_Master_v16.html', { waitUntil: 'load', timeout: 40000 });
    await p.waitForFunction(() => typeof _auth === 'object' && _auth !== null, null, { timeout: 20000 });
    if (kirjaudu) {
      await p.waitForFunction(() => !document.getElementById('sLogin').classList.contains('hidden'), null, { timeout: 20000 });
      await p.evaluate(() => { document.getElementById('lEmail').value = 'testi@example.test'; document.getElementById('lPass').value = 'salasana-keksitty'; return login(); });
      await p.waitForFunction((u) => _uid === u, uid, { timeout: 25000 });
    } else await p.waitForFunction((u) => _uid === u, uid, { timeout: 25000 });
  }
  const o = OMINAISUUDET[tyyppi];
  await p.evaluate((k) => { window.__nullat = []; (0, eval)('(' + k + ')')(function (u) { window.__nullat.push({ uid: u ? u.uid : null, t: Date.now() }); }); }, o.kuuntele === 'a.onAuthStateChanged' ? 'function(cb){return a.onAuthStateChanged(cb)}' : 'function(cb){return _auth.onAuthStateChanged(cb)}');
  return { p, tyyppi, pyynnot, portti, virheet, o, uid: () => p.evaluate((e) => (0, eval)(e), o.uid) };
}
/* IndexedDB: onko authUser-avainta (= käyttäjä tallessa) */
const idbKayttaja = (p) => p.evaluate(() => new Promise((res) => { const q = indexedDB.open('firebaseLocalStorageDb'); q.onsuccess = () => { const t = q.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAllKeys(); t.onsuccess = () => res(t.result.some((k) => /^firebase:authUser:/.test(k))); }; q.onerror = () => res(null); }));
/* auth-liikenteen tauko (kirjautuminen pakottaa tokenin uusinnan → odotetaan että kaikki on asettunut ennen mittausta) */
async function rauhoitu(...sivut) {
  let n0 = -1, vakaa = 0; const kaikki = () => sivut.reduce((s, x) => s + x.pyynnot.filter((u) => /securetoken|identitytoolkit/.test(u)).length, 0);
  for (let i = 0; i < 80 && vakaa < 6; i++) { await viive(250); const n = kaikki(); vakaa = n === n0 ? vakaa + 1 : 0; n0 = n; }
}
async function odotaUid(a, arvo, ms) { try { await a.p.waitForFunction(([e, v]) => (0, eval)(e) === v, [a.o.uid, arvo], { timeout: ms || 6000 }); return true; } catch (e) { return false; } }

const TULOKSET = [];
/* Yksi toisto. uusija/ulos = tyyppi; sama = true → sama välilehti (uusija = uloskirjaaja); tila: 'kisa' (pollaus jäädytetty, vastaus vapautetaan ennen kuin uusija huomaa uloskirjauksen) | 'myohassa' (uusija huomaa uloskirjauksen itse ENNEN vapautusta). */
async function toisto({ uusija, ulos, sama, tila }) {
  const selain = await kaynnista(), UID = 'u-kisa-' + Math.random().toString(36).slice(2, 8);
  try {
    const sk = await konteksti(selain);
    const R = await avaa(sk, uusija, UID, true);
    const S = sama ? R : await avaa(sk, ulos, UID, false);
    if (!sama) expect(await odotaUid(S, UID, 25000), 'uloskirjaaja näkee jaetun istunnon').toBe(true);
    await rauhoitu(R, S);
    if (tila === 'kisa') await R.p.evaluate(() => { window.__pollTauko = true; });
    R.portti.pidata = true;
    await R.p.evaluate((e) => { window.__uusiTulos = 'kesken'; (0, eval)(e).then(() => { window.__uusiTulos = 'valmis'; }, (x) => { window.__uusiTulos = 'virhe:' + (x && x.code || x); }); }, R.o.uusi);
    for (let i = 0; i < 80 && !R.portti.jono.length; i++) await viive(50);
    const pidatty = R.portti.jono.length;
    await S.p.evaluate((e) => (0, eval)(e), S.o.ulos);   // uloskirjaus (odotetaan SDK:n signOut-lupaus)
    const sUlosOk = await odotaUid(S, null, 5000), idbUlosVaiheessa = await idbKayttaja(S.p);
    let uusijaHuomasi = null;
    if (tila === 'myohassa') uusijaHuomasi = await odotaUid(R, null, 8000);   // oma pollaus (800 ms) tai sama välilehti
    const vapautettu = R.portti.vapauta();
    await R.p.waitForFunction(() => window.__uusiTulos !== 'kesken', null, { timeout: 15000 });
    const uusiTulos = await R.p.evaluate(() => window.__uusiTulos);
    if (tila === 'kisa') await R.p.evaluate(() => { window.__pollTauko = false; });
    await viive(3000);   // ≥ 3 pollauskierrosta: tila asettuu
    const lopuksi = { R: await R.uid(), S: sama ? null : await S.uid(), idb: await idbKayttaja(R.p) };
    const uusi = await avaa(sk, 'compat', UID, false).then(async (u) => { await viive(1500); const r = { uid: await u.uid(), idb: await idbKayttaja(u.p) }; return r; }, (e) => ({ virhe: String(e && e.message) }));
    const rivi = { uusija: OMINAISUUDET[uusija].kuvaus, uloskirjaaja: sama ? '(sama välilehti)' : OMINAISUUDET[ulos].kuvaus, tila, pidatty, vapautettu, uusiTulos, sUlosOk, idbUlosVaiheessa, uusijaHuomasi, uusijaLopuksi: lopuksi.R, ulosKirjaajaLopuksi: lopuksi.S, idbLopuksi: lopuksi.idb, uusiValilehti: uusi.uid, uusiValilehtiIdb: uusi.idb };
    TULOKSET.push(rivi);
    await sk.close();
    return rivi;
  } finally { await selain.close(); }
}
afterAll(() => { if (!TULOKSET.length) return; console.log('\nULOSKIRJAUS-KISA toistot (' + (DEPLOY ? 'deploy' : 'repo') + '-muoto)'); console.table(TULOKSET); if (process.env.TM_KISA_TULOS) writeFileSync(process.env.TM_KISA_TULOS, JSON.stringify(TULOKSET, null, 1)); });

const SUITE = describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME));
SUITE('Uloskirjaus-kisa · toistot oikealla SDK:lla (pidätetty securetoken-vastaus)', () => {
  const RIVIT = [
    ['Master uusii · compat kirjaa ulos', { uusija: 'master', ulos: 'compat' }],
    ['compat uusii · Master kirjaa ulos', { uusija: 'compat', ulos: 'master' }],
    ['compat uusii · compat kirjaa ulos', { uusija: 'compat', ulos: 'compat' }],
  ];
  for (const [nimi, a] of RIVIT) {
    it('KISA ' + nimi + ': uloskirjaus peruuntuu (nykytila)', async () => {
      const r = await toisto({ ...a, tila: 'kisa' });
      expect(r.pidatty, 'uusinta oli kesken (vastaus pidätetty)').toBe(1);
      expect(r.uusiTulos).toBe('valmis');
      expect(r.sUlosOk, 'uloskirjaaja oli ulkona ennen vapautusta').toBe(true);
      expect(r.idbUlosVaiheessa, 'IndexedDB ilman käyttäjää ennen vapautusta').toBe(false);
      TULOS_ODOTUS(r);
    }, 120000);
    it('KONTROLLI ' + nimi + ': uusija huomasi uloskirjauksen ENNEN vastausta → istunto ei palaa', async () => {
      const r = await toisto({ ...a, tila: 'myohassa' });
      expect(r.pidatty).toBe(1);
      expect(r.uusijaHuomasi, 'uusija huomasi uloskirjauksen pollauksella').toBe(true);
      expect([r.uusijaLopuksi, r.ulosKirjaajaLopuksi, r.idbLopuksi, r.uusiValilehti]).toEqual([null, null, false, null]);
    }, 120000);
  }
  /* VANHA vs UUSI: sama toisto ennen #1392:ta olleella Masterilla (5986028d, compat 9.22.1; puretaan git archivella — ohitetaan jos committia ei ole, esim. matala kloonaus) */
  it.skipIf(!vanhaJuuri())('VANHA Master (5986028d) uusii · compat kirjaa ulos: sama kisa kuin uudella (ei M2m:n aiheuttama)', async () => {
    const r = await toisto({ uusija: 'vanha', ulos: 'compat', tila: 'kisa' });
    expect(r.pidatty).toBe(1); expect(r.sUlosOk).toBe(true); TULOS_ODOTUS(r);
  }, 120000);
  it.skipIf(!vanhaJuuri())('VANHA Master (5986028d): compat uusii · vanha Master kirjaa ulos: sama kisa', async () => {
    const r = await toisto({ uusija: 'compat', ulos: 'vanha', tila: 'kisa' });
    expect(r.pidatty).toBe(1); expect(r.sUlosOk).toBe(true); TULOS_ODOTUS(r);
  }, 120000);
  it('SAMA VÄLILEHTI: Master — oma kesken oleva uusinta + uloskirjaus samassa välilehdessä', async () => {
    const r = await toisto({ uusija: 'master', sama: true, tila: 'myohassa' });
    expect(r.pidatty).toBe(1);
    TULOS_SAMA(r);
  }, 120000);
  it('SAMA VÄLILEHTI: compat — oma kesken oleva uusinta + uloskirjaus samassa välilehdessä', async () => {
    const r = await toisto({ uusija: 'compat', sama: true, tila: 'myohassa' });
    expect(r.pidatty).toBe(1);
    TULOS_SAMA(r);
  }, 120000);
});
/* IKKUNAN PITUUS: aika uloskirjauksen valmistumisesta (S) siihen, kun uusijan (R) SDK huomaa sen (onAuthStateChanged(null)). Kuluttavan uloskirjauksen ja kisan ikkuna = tämä aika (uusinta, joka alkaa tai on kesken tässä ajassa, kirjoittaa käyttäjän takaisin). */
const IKKUNAT = [];
async function ikkuna(rTyyppi, pollVali, n) {
  const selain = await kaynnista(), UID = 'u-ikkuna-' + Math.random().toString(36).slice(2, 8);
  try {
    const sk = await konteksti(selain), S = await avaa(sk, 'compat', UID, true), R = await avaa(sk, rTyyppi, UID, false, pollVali), mitat = [];
    await rauhoitu(R, S);
    for (let i = 0; i < n; i++) {
      await viive(i * 173 + 40); const t0 = Date.now();
      await S.p.evaluate(() => a.signOut());
      await R.p.waitForFunction((t) => (window.__nullat || []).some((x) => x.uid === null && x.t >= t - 50), t0, { timeout: 90000, polling: 20 });
      mitat.push((await R.p.evaluate((t) => (window.__nullat.filter((x) => x.uid === null && x.t >= t - 50)[0] || {}).t, t0)) - t0);
      await S.p.evaluate(() => window.__kirjaudu()); await odotaUid(R, UID, 90000); await rauhoitu(R, S);
    }
    const rivi = { uusija: OMINAISUUDET[rTyyppi].kuvaus, pollaus_ms: pollVali || 800 + ' (oikea, näkyvä)', n, min_ms: Math.min(...mitat), max_ms: Math.max(...mitat), keskiarvo_ms: Math.round(mitat.reduce((a, b) => a + b, 0) / mitat.length), mitat: mitat.join(' ') };
    IKKUNAT.push(rivi); await sk.close(); return rivi;
  } finally { await selain.close(); }
}
afterAll(() => { if (IKKUNAT.length) { console.log('\nIKKUNAN PITUUS (uloskirjaus → toinen välilehti huomaa)'); console.table(IKKUNAT); if (process.env.TM_KISA_IKKUNAT) writeFileSync(process.env.TM_KISA_IKKUNAT, JSON.stringify(IKKUNAT, null, 1)); } });
SUITE('Uloskirjaus-kisa · ikkunan pituus', () => {
  it('näkyvä välilehti (oikea 800 ms pollaus): huomaaminen ≤ ~0,8 s (Master ja compat)', async () => {
    for (const t of ['compat', 'master']) { const r = await ikkuna(t, 0, 6); expect(r.max_ms, t + ': näkyvässä välilehdessä korkeintaan pollausjakso + marginaali').toBeLessThan(1500); }
  }, 300000);
  it('taustavälilehti (SIMULOITU ajastinharvennus 1000 ms ja 3000 ms; ARVIO — headless-Chrome ei harvenna)', async () => {
    for (const v of [1000, 3000]) { const r = await ikkuna('master', v, 3); expect(r.max_ms).toBeLessThan(v + 1500); }
  }, 300000);
});
/* NYKYTILA (dokumentoidaan, ei hyväksytä): uloskirjaus peruuntuu → uusija JA uloskirjaaja kirjautuneina, IndexedDB:ssä käyttäjä, uusi välilehti pääsee sisään. Vaihe 2 kääntää nämä väitteet (istunto EI palaa). */
function TULOS_ODOTUS(r) {
  expect(r.uusiTulos, 'uusinta onnistui').toBe('valmis');
  expect(r.uusijaLopuksi, 'uusijan välilehti kirjautuneena').toMatch(/^u-kisa-/);
  expect(r.ulosKirjaajaLopuksi, 'uloskirjannut välilehti kirjautui takaisin (huomasi IndexedDB:n käyttäjän)').toBe(r.uusijaLopuksi);
  expect(r.idbLopuksi, 'käyttäjä takaisin IndexedDB:ssä').toBe(true);
  expect(r.uusiValilehti, 'uusi välilehti pääsee sisään ilman kirjautumista').toBe(r.uusijaLopuksi);
}
/* Sama välilehti: SDK:n _persistUserIfCurrent (user === currentUser) estää herätyksen → turvallinen. */
function TULOS_SAMA(r) { expect([r.uusiTulos, r.uusijaLopuksi, r.idbLopuksi, r.uusiValilehti]).toEqual(['valmis', null, false, null]); }
