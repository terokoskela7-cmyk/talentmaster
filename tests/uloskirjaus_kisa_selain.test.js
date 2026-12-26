/* ULOSKIRJAUS PYSYY VOIMASSA · VAIHE 2 (CODE_BRIEF_ULOSKIRJAUS_VAIHE2). Vaiheen 1 kisatoistot käännettynä: nyt uloskirjaus EI peru itseään.
   Kisa: toisen välilehden kesken oleva tokenin uusinta (getIdToken(true)) palautti uloskirjatun käyttäjän IndexedDB:hen (docs/ULOSKIRJAUS_KISA.md §1–2). Korjaus: lib/tm_istunto.js — uloskirjaus kirjoittaa localStorageen
   tm_uloskirjattu = {at: päättyneen istunnon auth_time, id}; istunto, jonka auth_time <= at, kirjataan ulos (storage-tapahtuma, pageshow, visibilitychange, onAuthStateChanged-käsittelijän alku).
   MENETELMÄ: oikea SDK (Master = modulaarinen 10.12.0, compat-sivu = VP/Seura/Admin 9.22.1 + lib/tm_istunto.js), stubattu backend. Backend antaa auth_time:n kuten Firebase: SAMA koko istunnon ajan (uusinnat eivät muuta), uusi arvo vain signInWithPassword:ssa.
   Uusijan securetoken-vastaus PIDÄTETÄÄN → toinen välilehti kirjaa ulos → vastaus VAPAUTETAAN. SDK:n 800 ms IndexedDB-pollaus jäädytetään uusijalla (deterministinen kisa). Vaiheen 1 ikkunamittaukset ja vanhan Masterin (5986028d) rivit on poistettu: ne ovat muistiossa (vanhan Masterin rivit ajettiin vain paikallisesti).
   Keksityt tunnukset, ei kirjoituksia oikeaan backendiin. Rivit ajetaan rinnakkain (describe.concurrent): tiedosto < 2 min. */
import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync, existsSync, writeFileSync } from 'fs';
import { join, dirname, extname } from 'path';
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
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const kaynnista = () => require('playwright-core').chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--hide-scrollbars'] });
const konteksti = (selain) => selain.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' });
const viive = (ms) => new Promise((r) => setTimeout(r, ms));

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
/* PALVELIN: kuten Firebase — auth_time on sama koko istunnon ajan (myös uusinnoissa) ja uusi vain kirjautumisessa; aina suurempi kuin edellinen (myös heti perään kirjauduttaessa). */
const PALVELIN = { viimeisin: 0, sessiot: {} };
function uusiKirjautuminen(uid) { PALVELIN.viimeisin = Math.max(Math.floor(Date.now() / 1000), PALVELIN.viimeisin + 1); PALVELIN.sessiot[uid] = PALVELIN.viimeisin; return PALVELIN.viimeisin; }
function jwt(uid, asetus) {
  const nyt = Math.floor(Date.now() / 1000), at = PALVELIN.sessiot[uid] || (PALVELIN.sessiot[uid] = uusiKirjautuminen(uid));
  const claims = { iss: 'https://securetoken.google.com/talentmaster-pilot', aud: 'talentmaster-pilot', auth_time: at, user_id: uid, sub: uid, iat: nyt, exp: nyt + 6 * 3600, rooli: 'valmentaja', firebase: { identities: {}, sign_in_provider: 'password' } };
  if (!(asetus && asetus.ilmanSeuraa)) claims.seuraId = 'demo';
  return b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64(claims) + '.sig';
}
const tokenVastaus = (uid, asetus) => JSON.stringify({ id_token: jwt(uid, asetus), access_token: jwt(uid, asetus), refresh_token: 'rt-' + uid, expires_in: '21600', user_id: uid });
let _laskettu = null;
const julkaisu = () => _laskettu || (_laskettu = require('../scripts/versiotiiviste.js').laske(JUURI));
function sisalto(rel) {
  if (DEPLOY) { const t = julkaisu().tiedostot[rel]; if (t != null) return Buffer.from(t); }
  const f = join(JUURI, rel);
  return f.startsWith(JUURI) && existsSync(f) ? readFileSync(f) : null;
}
/* portti: pidata = securetoken-vastaukset jonoon (vapauta() päästää läpi) · verkkovirhe = securetoken katkeaa · vanhentunut = palvelin vastaa TOKEN_EXPIRED */
const uusiPortti = (uid) => ({ pidata: false, verkkovirhe: false, vanhentunut: false, jono: [], uid, vapauta() { const j = this.jono.splice(0); j.forEach((r) => r.fulfill({ contentType: 'application/json', body: tokenVastaus(r.__uid || uid) }).catch(() => {})); return j.length; } });
async function backend(p, uid, loki, portti, asetus) {
  await p.route(/^https?:\/\//, async (r) => {
    const u = r.request().url();
    if (loki) loki.push(u);
    if (COMPAT_URL.test(u)) return haeCdn(u).then((body) => r.fulfill({ contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' }, body }));
    if (u.startsWith(ORIGIN + '/')) {
      const rel = decodeURIComponent(new URL(u).pathname.slice(1)) || 'TalentMaster_Master_v16.html', b = sisalto(rel);
      if (b == null) return r.fulfill({ status: 404, body: '' });
      return r.fulfill({ contentType: MIME[extname(rel)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: b });
    }
    if (/identitytoolkit\.googleapis\.com\/v1\/accounts:signInWithPassword/.test(u)) { uusiKirjautuminen(uid); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ idToken: jwt(uid, asetus), refreshToken: 'rt-' + uid, expiresIn: '21600', localId: uid, email: 'testi@example.test', registered: true }) }); }
    if (/identitytoolkit\.googleapis\.com\/v1\/accounts:lookup/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ users: [{ localId: uid, email: 'testi@example.test', providerUserInfo: [{ providerId: 'password', federatedId: 'testi@example.test', email: 'testi@example.test' }], lastLoginAt: String(Date.now()), createdAt: String(Date.now()) }] }) });
    if (/securetoken\.googleapis\.com\/v1\/token/.test(u)) {
      const m = /refresh_token=rt-([^&]+)/.exec(r.request().postData() || ''), kuka = m ? decodeURIComponent(m[1]) : uid;   // uusinta kuuluu sille käyttäjälle, jonka refresh_token on
      if (portti && portti.verkkovirhe) return r.abort('failed');
      if (portti && portti.vanhentunut) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: { code: 400, message: 'TOKEN_EXPIRED' } }) });
      if (portti && portti.pidata) { r.__uid = kuka; portti.jono.push(r); return; }   // PIDÄTETTY: vastataan vasta vapauta()
      return r.fulfill({ contentType: 'application/json', body: tokenVastaus(kuka, asetus) });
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
/* Pollauksen jäädytys: SDK:n IndexedDB-pollaus on setInterval(…, 800). Kääre ohittaa kutsun kun window.__pollTauko. Asennetaan ennen SDK:ta. */
const POLL_KAARE = () => {
  window.__pollTauko = false;
  const si = window.setInterval.bind(window);
  window.setInterval = function (f, t) { const rest = Array.prototype.slice.call(arguments, 2); if (t === 800 && typeof f === 'function') return si(function () { if (!window.__pollTauko) return f.apply(this, arguments); }, t, ...rest); return si.apply(window, [f, t].concat(rest)); };
};
/* laitteen kello eri aikaan kuin palvelimen (Date.now ja new Date()) */
const KELLO_KAARE = (off) => { const D = Date; class X extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } } window.Date = X; };
/* jäädytetty välilehti: ei storage-tapahtumia (herää vasta visibilitychange/pageshow) */
const EI_STORAGE = () => { const ae = window.addEventListener.bind(window); window.addEventListener = function (t) { if (t === 'storage') return; return ae.apply(null, arguments); }; };
/* localStorage heittää merkin avaimella (muu localStorage toimii: SDK ei kaadu) */
const LS_HEITTAA = () => { const s = Storage.prototype.setItem, g = Storage.prototype.getItem; Storage.prototype.setItem = function (k) { if (k === 'tm_uloskirjattu') throw new Error('QuotaExceeded'); return s.apply(this, arguments); }; Storage.prototype.getItem = function (k) { if (k === 'tm_uloskirjattu') throw new Error('SecurityError'); return g.apply(this, arguments); }; };
const COMPAT_SIVU = '<!doctype html><meta charset=utf-8><title>compat</title>'
  + '<script src="https://www.gstatic.com/firebasejs/9.22.1/firebase-app-compat.js"></script><script src="https://www.gstatic.com/firebasejs/9.22.1/firebase-auth-compat.js"></script><script src="lib/tm_istunto.js"></script>'
  + '<script>window.__tila={uid:"odottaa",n:0};var app=firebase.initializeApp({apiKey:"' + API_KEY + '",authDomain:"talentmaster-pilot.firebaseapp.com",projectId:"talentmaster-pilot",appId:"1:872561784446:web:05c4c7996dfd46ddd14a2f"});'
  + 'var a=firebase.auth();TM_ISTUNTO.tmIstuntoVartija(a);a.onAuthStateChanged(function(u){if(TM_ISTUNTO.tmIstuntoTarkista(a,u))return;window.__tila={uid:u?u.uid:null,n:window.__tila.n+1,t:Date.now()}});'
  + 'window.__kirjaudu=function(){return a.signInWithEmailAndPassword("testi@example.test","salasana-keksitty")};window.__ulos=function(){return TM_ISTUNTO.tmKirjauduUlos(a)};</script>';

/* Välilehtityypit: 'master' = oikea Master (modulaarinen 10.12.0), 'compat' = VP/Seura/Admin-muoto (9.22.1) + lib/tm_istunto.js. Uloskirjaus = sovelluksen oma polku (Masterin logout() → tmKirjauduUlos). */
const OMINAISUUDET = {
  master: { kuvaus: 'Master (10.12.0)', uid: '_auth.currentUser ? _auth.currentUser.uid : null', uusi: '_auth.currentUser.getIdToken(true)', ulos: 'logout()' },
  compat: { kuvaus: 'VP/compat (9.22.1)', uid: 'a.currentUser ? a.currentUser.uid : null', uusi: 'a.currentUser.getIdToken(true)', ulos: '__ulos()' },
};
/* kirjaudu: true = kirjaudu tässä välilehdessä · false = odota jaettua istuntoa · 'kylma' = istunto voi olla vanha: odota kirjautumisnäkymää (master) tai null-tilaa (compat) */
async function avaa(sk, tyyppi, uid, kirjaudu, valinnat) {
  valinnat = valinnat || {};
  const p = await sk.newPage(), pyynnot = [], portti = uusiPortti(uid), virheet = [];
  p.on('pageerror', (e) => virheet.push(String(e && e.message)));
  if (valinnat.kello) await p.addInitScript(KELLO_KAARE, valinnat.kello);
  if (valinnat.eiStorage) await p.addInitScript(EI_STORAGE);
  if (valinnat.lsHeittaa) await p.addInitScript(LS_HEITTAA);
  await p.addInitScript(POLL_KAARE);
  await backend(p, uid, pyynnot, portti, valinnat.asetus);
  if (tyyppi === 'compat') {
    await p.route(ORIGIN + '/compat.html', (r) => r.fulfill({ contentType: 'text/html', body: COMPAT_SIVU }));
    await p.goto(ORIGIN + '/compat.html', { waitUntil: 'load', timeout: 30000 });
    await p.waitForFunction(() => window.__tila && window.__tila.uid !== 'odottaa', null, { timeout: 20000 });
    if (kirjaudu === true) { await p.evaluate(() => window.__kirjaudu()); await p.waitForFunction((u) => window.__tila.uid === u, uid, { timeout: 20000 }); }
  } else {
    await p.goto(ORIGIN + '/TalentMaster_Master_v16.html', { waitUntil: 'load', timeout: 40000 });
    await p.waitForFunction(() => typeof _auth === 'object' && _auth !== null, null, { timeout: 20000 });
    if (kirjaudu === true) {
      await p.waitForFunction(() => !document.getElementById('sLogin').classList.contains('hidden'), null, { timeout: 20000 });
      await p.evaluate(() => { document.getElementById('lEmail').value = 'testi@example.test'; document.getElementById('lPass').value = 'salasana-keksitty'; return login(); });
      if (!valinnat.asetus) await p.waitForFunction((u) => _uid === u, uid, { timeout: 25000 }); else await viive(2500);
    } else if (kirjaudu === 'kylma') await p.waitForFunction(() => !document.getElementById('sLogin').classList.contains('hidden'), null, { timeout: 25000 });
    else await p.waitForFunction((u) => _uid === u, uid, { timeout: 25000 });
  }
  const o = OMINAISUUDET[tyyppi];
  return { p, tyyppi, pyynnot, portti, virheet, o, uid: () => p.evaluate((e) => (0, eval)(e), o.uid), merkki: () => p.evaluate(() => localStorage.getItem('tm_uloskirjattu')) };
}
/* IndexedDB: onko authUser-avainta (= käyttäjä tallessa) */
const idbKayttaja = (p) => p.evaluate(() => new Promise((res) => { const q = indexedDB.open('firebaseLocalStorageDb'); q.onsuccess = () => { const t = q.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAllKeys(); t.onsuccess = () => res(t.result.some((k) => /^firebase:authUser:/.test(k))); }; q.onerror = () => res(null); }));
const idbLue = (p) => p.evaluate(() => new Promise((res) => { const q = indexedDB.open('firebaseLocalStorageDb'); q.onsuccess = () => { const t = q.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll(); t.onsuccess = () => res(t.result); }; }));
const idbKirjoita = (p, rivit) => p.evaluate((r) => new Promise((res) => { const q = indexedDB.open('firebaseLocalStorageDb'); q.onsuccess = () => { const tx = q.result.transaction('firebaseLocalStorage', 'readwrite'), st = tx.objectStore('firebaseLocalStorage'); r.forEach((x) => st.put(x)); tx.oncomplete = () => res(true); }; }), rivit);
/* auth-liikenteen tauko (kirjautuminen pakottaa tokenin uusinnan → odotetaan että kaikki on asettunut ennen mittausta) */
async function rauhoitu(...sivut) {
  let n0 = -1, vakaa = 0; const kaikki = () => sivut.reduce((s, x) => s + x.pyynnot.filter((u) => /securetoken|identitytoolkit/.test(u)).length, 0);
  for (let i = 0; i < 40 && vakaa < 4; i++) { await viive(200); const n = kaikki(); vakaa = n === n0 ? vakaa + 1 : 0; n0 = n; }
}
async function odotaUid(a, arvo, ms) { try { await a.p.waitForFunction(([e, v]) => (0, eval)(e) === v, [a.o.uid, arvo], { timeout: ms || 6000 }); return true; } catch (e) { return false; } }
const uusiUid = (n) => 'u-' + n + '-' + Math.random().toString(36).slice(2, 8);

const TULOKSET = [];
/* KISA-toisto. uusija/ulos = tyyppi; sama = true → sama välilehti; tila: 'kisa' (pollaus jäädytetty, vastaus vapautetaan ennen kuin uusija huomaa uloskirjauksen) | 'myohassa' (uusija huomaa uloskirjauksen itse ENNEN vapautusta). kello = laitteen kellon siirto ms (kaikki välilehdet). */
async function toisto({ uusija, ulos, sama, tila, kello, nimi }) {
  const selain = await kaynnista(), UID = uusiUid('kisa'), v = { kello };
  try {
    const sk = await konteksti(selain);
    const R = await avaa(sk, uusija, UID, true, v);
    const S = sama ? R : await avaa(sk, ulos, UID, false, v);
    if (!sama) expect(await odotaUid(S, UID, 25000), 'uloskirjaaja näkee jaetun istunnon').toBe(true);
    await rauhoitu(R, S);
    if (tila === 'kisa') await R.p.evaluate(() => { window.__pollTauko = true; });
    R.portti.pidata = true;
    await R.p.evaluate((e) => { window.__uusiTulos = 'kesken'; (0, eval)(e).then(() => { window.__uusiTulos = 'valmis'; }, (x) => { window.__uusiTulos = 'virhe:' + (x && x.code || x); }); }, R.o.uusi);
    for (let i = 0; i < 80 && !R.portti.jono.length; i++) await viive(50);
    const pidatty = R.portti.jono.length;
    await S.p.evaluate((e) => (0, eval)(e), S.o.ulos);   // sovelluksen oma uloskirjaus (tmKirjauduUlos)
    const sUlosOk = await odotaUid(S, null, 5000), idbUlosVaiheessa = await idbKayttaja(S.p), merkkiKirjattu = !!(await S.merkki());
    let uusijaHuomasi = null;
    if (tila === 'myohassa') uusijaHuomasi = await odotaUid(R, null, 8000);
    const vapautettu = R.portti.vapauta();
    await R.p.waitForFunction(() => window.__uusiTulos !== 'kesken', null, { timeout: 15000 });
    const uusiTulos = await R.p.evaluate(() => window.__uusiTulos);
    if (tila === 'kisa') await R.p.evaluate(() => { window.__pollTauko = false; });
    await viive(2500);   // ≥ 3 pollauskierrosta: tila asettuu
    const lopuksi = { R: await R.uid(), S: sama ? null : await S.uid(), idb: await idbKayttaja(R.p) };
    const uusi = await avaa(sk, 'compat', UID, 'kylma', v).then(async (u) => { await viive(1200); return { uid: await u.uid(), idb: await idbKayttaja(u.p) }; }, (e) => ({ virhe: String(e && e.message) }));
    const rivi = { rivi: nimi, uusija: OMINAISUUDET[uusija].kuvaus, uloskirjaaja: sama ? '(sama välilehti)' : OMINAISUUDET[ulos].kuvaus, tila, kello_h: kello ? kello / 3600000 : 0, pidatty, vapautettu, uusiTulos, sUlosOk, merkkiKirjattu, idbUlosVaiheessa, uusijaHuomasi, uusijaLopuksi: lopuksi.R, ulosKirjaajaLopuksi: lopuksi.S, idbLopuksi: lopuksi.idb, uusiValilehti: uusi.uid, uusiValilehtiIdb: uusi.idb };
    TULOKSET.push(rivi);
    await sk.close();
    return rivi;
  } finally { await selain.close(); }
}
afterAll(() => { if (!TULOKSET.length) return; console.log('\nULOSKIRJAUS vaihe 2 (' + (DEPLOY ? 'deploy' : 'repo') + '-muoto)'); console.table(TULOKSET); if (process.env.TM_KISA_TULOS) writeFileSync(process.env.TM_KISA_TULOS, JSON.stringify(TULOKSET, null, 1)); });

const SUITE = describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME));
/* VAIHE 2: istunto EI palaa missään kisarivissä — uusija, uloskirjannut ja uusi välilehti ovat kaikki ulkona ja IndexedDB on tyhjä. */
function ULKONA(r) {
  expect(r.pidatty, 'uusinta oli kesken (vastaus pidätetty)').toBe(1);
  expect(r.sUlosOk, 'uloskirjaaja oli ulkona ennen vapautusta').toBe(true);
  expect(r.merkkiKirjattu, 'uloskirjaus kirjoitti merkin').toBe(true);
  expect(r.idbUlosVaiheessa, 'IndexedDB ilman käyttäjää ennen vapautusta').toBe(false);
  expect([r.uusijaLopuksi, r.ulosKirjaajaLopuksi === undefined ? null : r.ulosKirjaajaLopuksi, r.idbLopuksi, r.uusiValilehti, r.uusiValilehtiIdb], 'molemmat ulkona, IndexedDB tyhjä, uusi välilehti ei pääse sisään').toEqual([null, null, false, null, false]);
}
SUITE.concurrent('Uloskirjaus vaihe 2 · kisa (pidätetty securetoken-vastaus) ei peru uloskirjausta', () => {
  const RIVIT = [
    ['Master uusii · compat kirjaa ulos', { uusija: 'master', ulos: 'compat' }],
    ['compat uusii · Master kirjaa ulos', { uusija: 'compat', ulos: 'master' }],
    ['compat uusii · compat kirjaa ulos', { uusija: 'compat', ulos: 'compat' }],
  ];
  for (const [nimi, a] of RIVIT) {
    it('KISA ' + nimi + ': kaikki ulkona', async () => { ULKONA(await toisto({ ...a, tila: 'kisa', nimi: 'KISA ' + nimi })); }, 120000);
    it('KONTROLLI ' + nimi + ': uusija huomasi uloskirjauksen ENNEN vastausta → ulkona', async () => {
      const r = await toisto({ ...a, tila: 'myohassa', nimi: 'KONTROLLI ' + nimi });
      expect(r.pidatty).toBe(1); expect(r.uusijaHuomasi).toBe(true);
      expect([r.uusijaLopuksi, r.ulosKirjaajaLopuksi, r.idbLopuksi, r.uusiValilehti]).toEqual([null, null, false, null]);
    }, 120000);
  }
  it('SAMA VÄLILEHTI: Master — oma kesken oleva uusinta + uloskirjaus', async () => {
    const r = await toisto({ uusija: 'master', sama: true, tila: 'myohassa', nimi: 'SAMA Master' }); expect(r.pidatty).toBe(1);
    expect([r.uusijaLopuksi, r.idbLopuksi, r.uusiValilehti]).toEqual([null, false, null]);
  }, 120000);
  it('SAMA VÄLILEHTI: compat — oma kesken oleva uusinta + uloskirjaus', async () => {
    const r = await toisto({ uusija: 'compat', sama: true, tila: 'myohassa', nimi: 'SAMA compat' }); expect(r.pidatty).toBe(1);
    expect([r.uusijaLopuksi, r.idbLopuksi, r.uusiValilehti]).toEqual([null, false, null]);
  }, 120000);
  for (const [h, k] of [['+1 h', 3600000], ['-1 h', -3600000]]) {
    it('LAITTEEN KELLO ' + h + ' (kaikki välilehdet): kisa antaa saman tuloksen', async () => { ULKONA(await toisto({ uusija: 'compat', ulos: 'compat', tila: 'kisa', kello: k, nimi: 'KELLO ' + h })); }, 120000);
  }
});

/* KYLMÄ AVAUS: uloskirjattu istunto herää IndexedDB:stä (esim. viivästynyt uusinta kirjoitti sen takaisin) → kaikki välilehdet suljetaan, uusi avataan: kirjautumisnäkymä, ei yhtään Firestore-kutsua ennen uloskirjausta. */
async function kylmaAvaus(tyyppi) {
  const selain = await kaynnista(), UID = uusiUid('kylma');
  try {
    const sk = await konteksti(selain);
    await sk.route(ORIGIN + '/tyhja.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    const A = await avaa(sk, 'compat', UID, true); await rauhoitu(A);
    const tallessa = await idbLue(A.p);
    expect(tallessa.length, 'istunto IndexedDB:ssä').toBeGreaterThan(0);
    await A.p.evaluate(() => window.__ulos());
    expect(await odotaUid(A, null, 5000)).toBe(true);
    const merkki = JSON.parse(await A.merkki());
    expect(merkki.at, 'merkissä päättyneen istunnon auth_time').toBe(PALVELIN.sessiot[UID]);
    expect(Object.keys(merkki).sort(), 'ei uid:tä eikä muuta henkilötietoa').toEqual(['at', 'id']);
    await A.p.close();
    const T = await sk.newPage(); await T.goto(ORIGIN + '/tyhja.html'); await idbKirjoita(T, tallessa); await T.close();   // "herännyt" istunto
    for (const p of sk.pages()) await p.close();
    const U = await avaa(sk, tyyppi, UID, 'kylma');
    await viive(800);
    expect(await U.uid(), 'uusi välilehti: kirjautumisnäkymä, ei istuntoa').toBe(null);
    expect(U.pyynnot.filter((u) => /firestore\.googleapis\.com/.test(u)), 'yhtään Firestore-kutsua ei lähtenyt').toEqual([]);
    expect(await idbKayttaja(U.p), 'herännyt istunto poistettu IndexedDB:stä').toBe(false);
  } finally { await selain.close(); }
}
SUITE.concurrent('Uloskirjaus vaihe 2 · kylmä avaus, herääminen, uusi kirjautuminen, virhetilanteet', () => {
  it('KYLMÄ AVAUS (Master): herännyt istunto → kirjautumisnäkymä, 0 Firestore-kutsua', async () => { await kylmaAvaus('master'); }, 120000);
  it('KYLMÄ AVAUS (compat): herännyt istunto → ulkona', async () => { await kylmaAvaus('compat'); }, 120000);

  it('JÄÄDYTETTY VÄLILEHTI herää (visibilitychange) → ulkona', async () => {
    const selain = await kaynnista(), UID = uusiUid('jaadytetty');
    try {
      const sk = await konteksti(selain);
      const R = await avaa(sk, 'compat', UID, true, { eiStorage: true }), S = await avaa(sk, 'compat', UID, false);
      expect(await odotaUid(S, UID, 20000)).toBe(true); await rauhoitu(R, S);
      await R.p.evaluate(() => { window.__pollTauko = true; });   // ei pollausta, ei storage-tapahtumaa = jäädytetty
      await S.p.evaluate(() => window.__ulos());
      await viive(1800);
      expect(await R.uid(), 'jäädytetty välilehti ei vielä tiedä').toBe(UID);
      await R.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      expect(await odotaUid(R, null, 4000), 'heräämisessä ulos').toBe(true);
      await R.p.evaluate(() => { window.__pollTauko = false; }); await viive(1800);
      expect([await idbKayttaja(R.p), await R.uid()]).toEqual([false, null]);
    } finally { await selain.close(); }
  }, 120000);

  for (const [nimi, sama] of [['SAMA käyttäjä', true], ['ERI käyttäjä', false]]) {
    it('ULOS JA HETI UUSI KIRJAUTUMINEN (' + nimi + '): pysyy sisällä kaikissa välilehdissä', async () => {
      const selain = await kaynnista(), A = uusiUid('relogin-a'), B = sama ? A : uusiUid('relogin-b');
      try {
        const sk = await konteksti(selain);
        const R = await avaa(sk, 'compat', A, true), S = await avaa(sk, 'compat', A, false);
        expect(await odotaUid(S, A, 20000)).toBe(true); await rauhoitu(R, S);
        const N = await avaa(sk, 'compat', B, 'kylma');
        await S.p.evaluate(() => window.__ulos());
        await N.p.evaluate(() => window.__kirjaudu());   // heti perään, ei odoteta muiden välilehtien huomaamista
        await N.p.waitForFunction((u) => window.__tila.uid === u, B, { timeout: 20000 });
        await viive(3500);
        const F = await avaa(sk, 'compat', B, false);
        expect([await R.uid(), await S.uid(), await N.uid(), await F.uid(), await idbKayttaja(F.p)], 'kaikki välilehdet uudella kirjautumisella').toEqual([B, B, B, B, true]);
        expect(JSON.parse(await N.merkki()).at, 'merkki pysyy (ei tyhjennetä), uusi auth_time on suurempi').toBeLessThan(PALVELIN.sessiot[B]);
      } finally { await selain.close(); }
    }, 120000);
  }

  it('EI MERKKIÄ: tokenin vanheneminen (TOKEN_EXPIRED), verkkovirhe ja väärä rooli eivät kirjaa kenenkään ulos', async () => {
    const selain = await kaynnista();
    try {
      const sk = await konteksti(selain);
      /* verkkovirhe: uusinta epäonnistuu, käyttäjä pysyy, ei merkkiä */
      const U1 = uusiUid('verkko'), V = await avaa(sk, 'compat', U1, true), V2 = await avaa(sk, 'compat', U1, false);
      expect(await odotaUid(V2, U1, 20000)).toBe(true); await rauhoitu(V, V2);
      V.portti.verkkovirhe = true;
      expect(await V.p.evaluate(() => a.currentUser.getIdToken(true).then(() => 'ok', (e) => 'virhe:' + e.code)), 'uusinta epäonnistuu').toMatch(/^virhe:/);
      await viive(1500);
      expect([await V.uid(), await V2.uid(), await V.merkki(), await V2.merkki()], 'verkkovirhe: ei uloskirjausta, ei merkkiä').toEqual([U1, U1, null, null]);
      /* väärä rooli (Master: seuraId puuttuu claimeista): viesti + nappi, istunto säilyy, ei merkkiä */
      const U2 = uusiUid('rooli'), M = await avaa(sk, 'master', U2, true, { asetus: { ilmanSeuraa: true } });
      await viive(1500);
      expect([await M.p.evaluate(() => (_auth.currentUser ? _auth.currentUser.uid : null)), await M.merkki()], 'väärä rooli: istunto säilyy, ei merkkiä').toEqual([U2, null]);
      /* tokenin vanheneminen: palvelin hylkää uusinnan (TOKEN_EXPIRED) → SDK:n oma käsittely, lib ei kirjoita merkkiä */
      const U3 = uusiUid('vanhentunut'), E = await avaa(sk, 'compat', U3, true);
      E.portti.vanhentunut = true;
      await E.p.evaluate(() => a.currentUser.getIdToken(true).then(() => 0, () => 0));
      await viive(1000);
      expect(await E.merkki(), 'vanheneminen ei kirjoita merkkiä').toBe(null);
    } finally { await selain.close(); }
  }, 120000);

  it('localStorage HEITTÄÄ: uloskirjaus toimii kuten ennen (ei merkkiä, ulkona, IndexedDB tyhjä)', async () => {
    const selain = await kaynnista(), UID = uusiUid('ls');
    try {
      const sk = await konteksti(selain);
      const R = await avaa(sk, 'compat', UID, true, { lsHeittaa: true }); await rauhoitu(R);
      await R.p.evaluate(() => window.__ulos());
      expect(await odotaUid(R, null, 5000)).toBe(true);
      await viive(1200);
      expect([await R.p.evaluate(() => { try { return localStorage.getItem('tm_uloskirjattu'); } catch (e) { return 'heittaa'; } }), await idbKayttaja(R.p)]).toEqual(['heittaa', false]);
    } finally { await selain.close(); }
  }, 120000);
});
