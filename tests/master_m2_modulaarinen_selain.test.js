/* Master M2m · SELAIN (Playwright + Chrome; chrome-tests-job): Masterin Firebase on modulaarinen 10.12.0 (vendor/firebase/10.12.0/, lib/tm_master_sdk.js) compat-muotoisen kääreen + window.firebase-shimmin takana.
   Kaksi kerrosta:
   A) OIKEA SDK (vendor ESM + compat 9.22.1 CDN-välimuistista), backend tynkätty (identitytoolkit/securetoken/App Check; Firestore katkaistu) — palvelin = https://tm-m2m.test (route) → istunnot jaetaan samalla originilla kuin tuotannossa:
      (a) mobiili-UA, kirjautunut kylmä avaus: 0 pyyntöä apis.google.com / __/auth/iframe; SDK omalta originilta; Storage EI latautunut (laiska)
      (b) login-ruutu: gapi ladataan taustalla (esilämmitys) — vasta login-ruudussa
      (c) RINNAKKAISET SOVELLUKSET: compat-sivu (9.22.1, [DEFAULT]; VP/Seura/Admin-muoto) ja Master (modulaarinen) samassa kontekstissa → sama uid; uloskirjaus Masterissa → compat näkee sen, ja päinvastoin (IndexedDB-synkka)
      (e) esilämmitys + popup = YKSI resolveri-instanssi: __/auth/iframe avataan kerran, ei uudelleen klikkauksessa
      (f) SDK ei lataudu → login-ruutu näyttää latausvirheen, ei salasanavirhettä
      (d) vanha Master-build (compat 9.22.1, [DEFAULT]) kirjautunut → uusi build avautuu kirjautuneena
      EI Auth-emulaattoria: identitytoolkit/securetoken-tynkä riittää, koska SDK ei tarkista JWT:n allekirjoitusta (sama menetelmä kuin pelaaja_m2_modulaarinen_selain.test.js).
   B) MUISTISTUBI (kt_sivu STUB + vendor-ESM-tynkä, M1.5-harness): (b) popup kutsuu resolverin, popup-blocked → redirect + lippu, redirect-paluu käsitellään (ei login-välähdystä); (e) demo, sv-kielenvaihto, Storage-polku (put/getDownloadURL/delete), Storage-latausvirhe.
   Ajetaan repo- JA deploy-muodossa (TM_DEPLOY_MUOTO=1; A: palveltu sivu = versiotiiviste.laske, B: deployHtml). Ei kirjoituksia oikeaan backendiin; keksityt tunnukset. */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, writeFileSync } from 'fs';
import { join, dirname, extname } from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { haeCdn } from './helpers/cdn_valimuisti.mjs';
import { STUB, DOKIT } from './helpers/kt_sivu.mjs';
import { asennaEsmReitti } from './helpers/firebase_tynkat.mjs';
import { deployHtml } from './helpers/deploy_muoto.mjs';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
const DEPLOY = process.env.TM_DEPLOY_MUOTO === '1';
const ORIGIN = 'https://tm-m2m.test';
const MOBIILI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const API_KEY = 'AIzaSyAp471lOIntzP33p9bIW3y4KbeEyBt5kIo';   // Masterin _FB.apiKey (julkinen, kuuluu clientiin)
const COMPAT_URL = /^https:\/\/www\.gstatic\.com\/firebasejs\/9\.22\.1\/firebase-(app|auth)-compat\.js$/;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const kaynnista = () => require('playwright-core').chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--hide-scrollbars'] });
const kaynnistaFile = () => require('playwright-core').chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--hide-scrollbars', '--allow-file-access-from-files'] });   // B-kerros: file://-sivu lataa type=module -skriptin (lib/tm_master_sdk.js) ilman CORS-estoa
const konteksti = (selain, mobiili) => selain.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block', ...(mobiili ? { userAgent: MOBIILI, isMobile: true, hasTouch: true } : {}) });

/* ── A) oikea SDK ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const AT = {};   // auth_time kuten Firebase: sama koko istunnon ajan, uusi (aina suurempi) vain kirjautumisessa (uloskirjaus-vaihe 2: lib/tm_istunto.js vertaa sitä)
function jwt(uid) {
  const nyt = Math.floor(Date.now() / 1000);
  return b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: 'https://securetoken.google.com/talentmaster-pilot', aud: 'talentmaster-pilot', auth_time: AT[uid] || (AT[uid] = nyt), user_id: uid, sub: uid, iat: nyt, exp: nyt + 3600,
    rooli: 'valmentaja', seuraId: 'demo', firebase: { identities: {}, sign_in_provider: 'password' } }) + '.sig';
}
let _laskettu = null;
const julkaisu = () => _laskettu || (_laskettu = require('../scripts/versiotiiviste.js').laske(JUURI));
function sisalto(rel) {
  if (DEPLOY) { const t = julkaisu().tiedostot[rel]; if (t != null) return Buffer.from(t); }   // deploy-muoto: sivut + irrotetut pääskripti/alku/vaihe 2 -tiedostot muistista; muu (lib/, vendor/) repon tiedostoina
  const f = join(JUURI, rel);
  return f.startsWith(JUURI) && existsSync(f) ? readFileSync(f) : null;
}
/* Backend-tynkät. loki = kaikki pyynnöt (url). uid = kirjautuvan käyttäjän uid. Firestore/Functions katkaistaan (ei merkitystä auth-polulle). gapi + __/auth/iframe vastaavat tyhjällä → pyyntö näkyy lokissa (resolveri). */
async function backend(p, uid, loki, vendorLoki) {
  await p.route(/^https?:\/\//, async (r) => {
    const u = r.request().url();
    if (loki) loki.push(u);
    if (COMPAT_URL.test(u)) return haeCdn(u).then((body) => r.fulfill({ contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' }, body }));
    if (u.startsWith(ORIGIN + '/')) {
      const rel = decodeURIComponent(new URL(u).pathname.slice(1)) || 'TalentMaster_Master_v16.html', b = sisalto(rel);
      if (vendorLoki && /(^|\/)vendor\/firebase\//.test(rel)) vendorLoki.push(rel);
      if (b == null) return r.fulfill({ status: 404, body: '' });
      return r.fulfill({ contentType: MIME[extname(rel)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: b });
    }
    if (/identitytoolkit\.googleapis\.com\/v1\/accounts:signInWithPassword/.test(u)) AT[uid] = Math.max(Math.floor(Date.now() / 1000), (AT[uid] || 0) + 1);   // uusi kirjautuminen → uusi auth_time
    if (/identitytoolkit\.googleapis\.com\/v1\/accounts:signInWithPassword/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ idToken: jwt(uid), refreshToken: 'rt-' + uid, expiresIn: '3600', localId: uid, email: 'testi@example.test', registered: true }) });
    if (/identitytoolkit\.googleapis\.com\/v1\/accounts:lookup/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ users: [{ localId: uid, email: 'testi@example.test', providerUserInfo: [{ providerId: 'password', federatedId: 'testi@example.test', email: 'testi@example.test' }], lastLoginAt: String(Date.now()), createdAt: String(Date.now()) }] }) });
    if (/securetoken\.googleapis\.com\/v1\/token/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ id_token: jwt(uid), access_token: jwt(uid), refresh_token: 'rt-' + uid, expires_in: '3600', user_id: uid }) });
    if (/google\.com\/recaptcha\/enterprise\.js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: 'window.grecaptcha={enterprise:{ready:function(f){f()},render:function(){return 1},execute:function(){return Promise.resolve("fake")}}};' });
    if (/firebaseappcheck\.googleapis\.com.*exchangeRecaptchaEnterpriseToken/.test(u)) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ token: jwt('appcheck'), ttl: '3600s' }) });
    if (/apis\.google\.com\/js\/api\.js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: 'window.gapi=window.gapi||{load:function(){}};' });   // resolverin gapi → pyyntö riittää todisteeksi
    if (/\/__\/auth\/iframe/.test(u)) return r.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    if (/google\.com\/recaptcha|firebaseappcheck\.googleapis\.com|firebaseinstallations|firestore\.googleapis\.com|cloudfunctions\.net|identitytoolkit|securetoken/.test(u)) return r.abort();
    if (/\.css(\?|$)|fonts\.googleapis\.com/.test(u)) return r.fulfill({ contentType: 'text/css', body: '' });
    if (/\.js(\?|$)/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: '' });   // Sentry ym.
    return r.fulfill({ status: 204, body: '' });
  });
}
/* Compat-sivu (9.22.1, oletusappi [DEFAULT]) = VP/Seura/Admin-muoto JA vanha Master-build: onAuthStateChanged-tila näkyy window.__tila:ssa. Kirjautuminen vain kun ?kirjaudu=1. */
const COMPAT_SIVU = '<!doctype html><meta charset=utf-8><title>compat</title>'
  + '<script src="https://www.gstatic.com/firebasejs/9.22.1/firebase-app-compat.js"></script><script src="https://www.gstatic.com/firebasejs/9.22.1/firebase-auth-compat.js"></script>'
  + '<script>window.__tila={uid:"odottaa",n:0};var app=firebase.initializeApp({apiKey:"' + API_KEY + '",authDomain:"talentmaster-pilot.firebaseapp.com",projectId:"talentmaster-pilot",appId:"1:872561784446:web:05c4c7996dfd46ddd14a2f"});'
  + 'var a=firebase.auth();a.onAuthStateChanged(function(u){window.__tila={uid:u?u.uid:null,n:window.__tila.n+1}});'
  + 'window.__kirjaudu=function(){return a.signInWithEmailAndPassword("testi@example.test","salasana-keksitty")};window.__ulos=function(){return a.signOut()};</script>';
async function avaaCompat(sk, uid, kirjaudu) {
  const p = await sk.newPage(); await backend(p, uid, null);
  await p.route(ORIGIN + '/compat.html', (r) => r.fulfill({ contentType: 'text/html', body: COMPAT_SIVU }));
  await p.goto(ORIGIN + '/compat.html', { waitUntil: 'load', timeout: 30000 });
  await p.waitForFunction(() => window.__tila && window.__tila.uid !== 'odottaa', null, { timeout: 20000 });
  if (kirjaudu) { await p.evaluate(() => window.__kirjaudu()); await p.waitForFunction((u) => window.__tila.uid === u, uid, { timeout: 20000 }); }
  return p;
}
async function avaaMaster(sk, uid, seuranta) {
  const p = await sk.newPage(), pyynnot = [], vendor = [], virheet = [];
  p.on('pageerror', (e) => virheet.push(String(e && e.message)));
  if (process.env.TM_DIAG) { p.on('console', (m) => console.log('[konsoli]', m.text().slice(0, 300))); p.on('pageerror', (e) => console.log('[sivuvirhe]', String(e && e.message).slice(0, 300))); }
  await backend(p, uid, pyynnot, vendor);
  await p.goto(ORIGIN + '/TalentMaster_Master_v16.html', { waitUntil: 'load', timeout: 40000 });
  if (seuranta !== false) await p.waitForFunction(() => typeof _auth === 'object' && _auth !== null, null, { timeout: 20000 });
  return { p, pyynnot, vendor, virheet };
}
const MASTER_UID = (p) => p.evaluate(() => (_auth.currentUser && _auth.currentUser.uid) || null);
const gapi = (l) => l.filter((u) => /apis\.google\.com/.test(u) || /\/__\/auth\/iframe/.test(u));

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('Master M2m · oikea modulaarinen SDK (selain' + (DEPLOY ? ', deploy-muoto' : '') + ')', () => {
  it('(a) mobiili-UA, kirjautunut kylmä avaus: Master EI pyydä apis.google.com:ia eikä __/auth/iframea; SDK omalta originilta (5 pakettia, Storage ei); istunto palautuu (sama uid)', async () => {
    const selain = await kaynnista(), UID = 'u-master-a';
    try {
      const sk = await konteksti(selain, true);
      /* 1. lataus: kirjautumaton → login-ruutu → salasanakirjautuminen (kääre → modulaarinen signInWithEmailAndPassword) */
      const eka = await avaaMaster(sk, UID);
      await eka.p.waitForFunction(() => !document.getElementById('sLogin').classList.contains('hidden'), null, { timeout: 20000 });
      await eka.p.evaluate(() => { document.getElementById('lEmail').value = 'testi@example.test'; document.getElementById('lPass').value = 'salasana-keksitty'; return login(); });
      await eka.p.waitForFunction((u) => _uid === u, UID, { timeout: 20000 });
      await eka.p.waitForTimeout(800);   // IndexedDB-persistenssi ehtii kirjoittaa
      await eka.p.close();
      /* 2. KYLMÄ avaus: uusi sivu, istunto IndexedDB:stä. Pyyntöloki alkaa tyhjästä. */
      const toka = await avaaMaster(sk, UID);
      await toka.p.waitForFunction((u) => _uid === u, UID, { timeout: 25000 });
      expect(await MASTER_UID(toka.p), 'istunto palautui').toBe(UID);
      expect(gapi(toka.pyynnot), 'kirjautuneen kylmä avaus ei koske gapiin eikä auth-iframeen').toEqual([]);
      expect(toka.pyynnot.filter((u) => /gstatic\.com\/firebasejs\//.test(u)), 'ei gstatic-SDK:ta (ei compat, ei ESM)').toEqual([]);
      const paketit = [...new Set(toka.vendor.map((v) => /firebase-([\w-]+)\.js/.exec(v)[1]))].sort();
      expect(paketit, 'SDK omalta originilta, Storage laiska (ei vaiheessa 1)').toEqual(['app', 'app-check', 'auth', 'firestore', 'functions']);
      expect(toka.virheet.filter((v) => /firebase|auth\/|SDK|is not a function|ReferenceError|TypeError/i.test(v)), 'ei SDK-/kääre-virheitä').toEqual([]);
      expect(await toka.p.evaluate(() => [typeof firebase.auth, typeof firebase.firestore, typeof firebase.storage, typeof firebase.app().functions, typeof firebase.auth.GoogleAuthProvider, firebase.apps.length])).toEqual(['function', 'function', 'function', 'function', 'function', 1]);
      await sk.close();
    } finally { await selain.close(); }
  }, 120000);

  it('(b) login-ruutu: gapi ladataan taustalla VASTA login-ruudussa (esilämmitys), ei ennen — kontrolli että tunnistin toimii', async () => {
    const selain = await kaynnista();
    try {
      const sk = await konteksti(selain, true), m = await avaaMaster(sk, 'u-master-b');
      await m.p.waitForFunction(() => !document.getElementById('sLogin').classList.contains('hidden'), null, { timeout: 20000 });
      await m.p.waitForFunction(() => true); await m.p.waitForTimeout(2500);
      expect(m.pyynnot.some((u) => /apis\.google\.com\/js\/api\.js/.test(u)), 'esilämmitys lataa gapin kun login-ruutu on näkyvissä (popup ei vanhene klikkaukseen)').toBe(true);
      expect(await MASTER_UID(m.p)).toBeNull();
      await sk.close();
    } finally { await selain.close(); }
  }, 90000);

  it('(e) esilämmitys ja popup jakavat YHDEN resolveri-instanssin: __/auth/iframe avataan täsmälleen kerran koko polulla (0 uutta klikkauksen jälkeen) ja window.open kutsutaan', async () => {
    /* SDK (vendor 10.12.0): signInWithPopup → _withDefaultResolver → _getInstance(luokka) = oma välimuisti-instanssi LUOKKAA kohti; eventManagers/iframes ovat instanssikohtaisia. Esilämmitys, joka lämmittää toisen instanssin kuin popup,
       jättää klikkaukselle uuden __/auth/iframe-avauksen (initAndGetManager → _openIframe) ENNEN window.openia → iOS Safarin käyttäjäele voi vanhentua. Oikea _openIframe vaatii gapi.iframes-oliot (ei tynkättävissä uskottavasti), joten
       laskuri on SDK:n OMASSA resolveriluokassa: prototype.initAndGetManager on _openIframen ainoa kutsuja (1 kutsu = 1 iframe-avaus); se korvataan tynkällä, joka laskee kutsut ja palauttaa toimivan eventManager-tynkän (SDK:n omat _initialize/_openPopup/PopupOperation ajetaan oikeina). */
    const selain = await kaynnista();
    try {
      const sk = await konteksti(selain, true), p = await sk.newPage(), pyynnot = [];
      await backend(p, 'u-master-e', pyynnot);
      await p.addInitScript(() => {
        window.__iframeAvaukset = 0; window.__popupit = [];
        let sdk; Object.defineProperty(window, '__tmFbSdk', { configurable: true, get: () => sdk, set: (v) => {
          sdk = v; const R = v && v.browserPopupRedirectResolver;
          if (R && R.prototype) R.prototype.initAndGetManager = async function (auth) { window.__iframeAvaukset++; const m = { registerConsumer() {}, unregisterConsumer() {} }; await null; /* _initialize kirjoittaa {promise} synkronisesti kutsun jälkeen; manager asetetaan sen jälkeen kuten oikeassa */ this.eventManagers[auth._key()] = { manager: m }; this.iframes[auth._key()] = { send() {} }; return m; };
        } });
        window.open = function (u) { window.__popupit.push(String(u)); return { closed: false, focus() {}, close() {} }; };
      });
      await p.goto(ORIGIN + '/TalentMaster_Master_v16.html', { waitUntil: 'load', timeout: 40000 });
      await p.waitForFunction(() => !document.getElementById('sLogin').classList.contains('hidden'), null, { timeout: 20000 });
      await p.waitForFunction(() => window.__iframeAvaukset >= 1, null, { timeout: 10000 });   // esilämmitys valmis
      expect(await p.evaluate(() => window.__iframeAvaukset), 'esilämmitys avaa iframen kerran').toBe(1);
      p.evaluate(() => { window.__popupVirhe = null; const f = firebase.auth().signInWithPopup; firebase.auth().signInWithPopup = function () { return f.apply(this, arguments).catch((e) => { window.__popupVirhe = e && (e.code || e.message); throw e; }); }; return kirjauduGooglella(); }).catch(() => {});   // popup jää odottamaan oikeaa Googlea; testi ei odota sen valmistumista
      await p.waitForFunction(() => window.__popupit.length >= 1, null, { timeout: 15000 }).catch(async (e) => { throw new Error('window.open ei kutsuttu; iframe-avauksia ' + (await p.evaluate(() => window.__iframeAvaukset)) + '; popup-virhe: ' + (await p.evaluate(() => String(window.__popupVirhe)))); });
      expect(await p.evaluate(() => window.__popupit.length), 'window.open kutsuttu').toBe(1);
      expect(await p.evaluate(() => window.__iframeAvaukset), 'klikkaus ei avaa __/auth/iframea uudelleen (sama instanssi kuin esilämmityksessä)').toBe(1);
      await sk.close();
    } finally { await selain.close(); }
  }, 90000);

  it('(f) SDK-moduuli ei lataudu (vendor-pyyntö epäonnistuu): login-ruutu näyttää lataus-/verkkovirheen, EI "virheellinen salasana"; login(), kirjauduGooglella() ja _unohditSalasana() eivät yritä ilman _auth:ia', async () => {
    const selain = await kaynnista();
    try {
      const sk = await konteksti(selain, false), p = await sk.newPage(), virheet = [];
      p.on('pageerror', (e) => virheet.push(String(e && e.message)));
      await backend(p, 'u-master-f', null);
      await p.route(/\/vendor\/firebase\/10\.12\.0\/firebase-auth\.js/, (r) => r.abort());   // SDK:n auth-paketti ei lataudu → moduuliketju kaatuu → window.__tmFbSdk puuttuu
      await p.goto(ORIGIN + '/TalentMaster_Master_v16.html', { waitUntil: 'load', timeout: 40000 });
      await p.waitForFunction(() => !document.getElementById('sLogin').classList.contains('hidden'), null, { timeout: 20000 });
      const VIRHE = 'Kirjautumisen alustus epäonnistui — tarkista verkkoyhteys ja päivitä sivu', err = () => p.evaluate(() => document.getElementById('lErr').textContent);
      expect(await p.evaluate(() => typeof _auth), 'alustus epäonnistui').toBe('undefined');
      expect(await err(), 'login-ruutu kertoo latausvirheestä heti').toBe(VIRHE);
      await p.evaluate(() => { document.getElementById('lEmail').value = 'testi@example.test'; document.getElementById('lPass').value = 'salasana-keksitty'; document.getElementById('lErr').textContent = ''; return login(); });
      expect(await err(), 'login(): ei salasanavirhettä').toBe(VIRHE);
      await p.evaluate(() => { document.getElementById('lErr').textContent = ''; return kirjauduGooglella(); });
      expect(await err(), 'kirjauduGooglella(): ei "Google-kirjautuminen epäonnistui: TypeError"').toBe(VIRHE);
      await p.evaluate(() => { document.getElementById('lErr').textContent = ''; return _unohditSalasana(); });
      expect(await err(), '_unohditSalasana(): sama virhe, ei yritystä').toBe(VIRHE);
      expect(await p.evaluate(() => _kirjautuminenKesken), 'kirjautumislippu ei jäänyt päälle (uusi yritys mahdollinen)').toBeFalsy();
      await sk.close();
    } finally { await selain.close(); }
  }, 90000);

  it('(d) vanha Master-build (compat 9.22.1, [DEFAULT]) kirjautunut → uusi build (modulaarinen) avautuu kirjautuneena samassa kontekstissa, ei login-ruutua', async () => {
    const selain = await kaynnista(), UID = 'u-master-d';
    try {
      const sk = await konteksti(selain, false), vanha = await avaaCompat(sk, UID, true);
      const avaimet = await vanha.evaluate(async () => new Promise((res) => { const q = indexedDB.open('firebaseLocalStorageDb'); q.onsuccess = () => { const t = q.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAllKeys(); t.onsuccess = () => res(t.result); }; q.onerror = () => res(null); }));
      expect(avaimet, 'vanha build kirjoitti istunnon oletusappin avaimella').toContain('firebase:authUser:' + API_KEY + ':[DEFAULT]');
      await vanha.close();
      const m = await avaaMaster(sk, UID);
      await m.p.waitForFunction((u) => _uid === u, UID, { timeout: 25000 });
      expect(await MASTER_UID(m.p)).toBe(UID);
      await m.p.waitForTimeout(1500);
      expect(await MASTER_UID(m.p), 'ei kirjattu ulos').toBe(UID);
      await sk.close();
    } finally { await selain.close(); }
  }, 120000);

  it('(c) RINNAKKAISET SOVELLUKSET: compat-sivu (9.22.1) kirjautunut → Master näkee saman uid:n; uloskirjaus Masterissa → compat näkee; kirjautuminen/uloskirjaus compatissa → Master näkee', async () => {
    const selain = await kaynnista(), UID = 'u-master-c';
    try {
      const sk = await konteksti(selain, false), compat = await avaaCompat(sk, UID, true);
      const m = await avaaMaster(sk, UID);
      await m.p.waitForFunction((u) => _uid === u, UID, { timeout: 25000 });
      expect(await MASTER_UID(m.p), 'Master näkee compat-sovelluksen istunnon').toBe(UID);
      /* Master → compat: uloskirjaus */
      await m.p.evaluate(() => logout());
      await m.p.waitForFunction(() => _auth.currentUser === null, null, { timeout: 15000 });
      await compat.waitForFunction(() => window.__tila.uid === null, null, { timeout: 20000 });   // IndexedDB-synkka (kysely ~800 ms)
      /* compat → Master: kirjautuminen compatissa; Master seuraa */
      await compat.evaluate(() => window.__kirjaudu());
      await compat.waitForFunction((u) => window.__tila.uid === u, UID, { timeout: 20000 });
      await m.p.waitForFunction((u) => _auth.currentUser && _auth.currentUser.uid === u, UID, { timeout: 20000 });
      /* Master on kirjautuessaan pakottanut tokenin uusinnan (getIdToken(true), CLAUDE.md §7.2) → securetoken/lookup-vastaus kirjoittaa käyttäjän IndexedDB:hen. Jos compatin uloskirjaus osuu ENNEN tuota kirjoitusta, Master kirjoittaa käyttäjän takaisin ja compat kirjautuu uudelleen
         (CI-kuormassa todettu: compat tila uid säilyi, IDB:ssä käyttäjä). Odotetaan että Masterin auth-liikenne on tauonnut ennen uloskirjausta → testi mittaa synkkaa, ei kilpaa. */
      { let n0 = -1, vakaa = 0; const authLiikenne = () => m.pyynnot.filter((u) => /securetoken|identitytoolkit/.test(u)).length;
        for (let i = 0; i < 60 && vakaa < 6; i++) { await m.p.waitForTimeout(250); const n = authLiikenne(); vakaa = n === n0 ? vakaa + 1 : 0; n0 = n; } }
      /* compat → Master: uloskirjaus compatissa → Master näkee currentUser=null (onAuthStateChanged(null)) */
      await compat.evaluate(() => window.__ulos());
      await m.p.waitForFunction(() => _auth.currentUser === null, null, { timeout: 20000 });   // SDK-taso (IndexedDB-synkka). UI-tilaa ei vahdita: kesken oleva async kirjautuneen haara (Firestore katkaistu) voi piilottaa login-ruudun myöhemmin → kisa pre-existing, ei M2m:n piirre
      await sk.close();
    } finally { await selain.close(); }
  }, 150000);
});

/* ── B) muististubi ───────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const CFG = (kirj) => ({ dokit: DOKIT({ rooli: 'valmentaja' }), claims: { seuraId: 'demo', rooli: 'valmentaja' }, kayttaja: {}, kirjautunut: kirj });
/* Lisätynkät compat-stubin päälle: Google-popup/redirect (resolveri talteen), Storage-tynkä, redirect-paluun tulos (window.__rrTulos: 'user' | 'null'; viive 700 ms) */
const LISA = ';(function(){var F=window.firebase,A=F.auth(),cbs=[];var vanha=A.onAuthStateChanged;A.onAuthStateChanged=function(cb){cbs.push(cb);return vanha.call(A,cb)};'
  + 'window.__popup=null;window.__redirect=null;window.__rr=[];window.__stor=[];'
  + 'A.signInWithPopup=function(p,res){window.__popup={prompt:p&&p.params&&p.params.prompt,resolveri:res};return Promise.reject(window.__popupVirhe?{code:window.__popupVirhe}:{code:"auth/popup-closed-by-user"})};'
  + 'A.signInWithRedirect=function(p,res){window.__redirect={resolveri:res,lippu:sessionStorage.getItem("tm_google_redirect")};return Promise.resolve()};'
  + 'A.getRedirectResult=function(res){window.__rr.push({resolveri:res});return new Promise(function(r){setTimeout(function(){if(window.__rrTulos==="user"){var u=A.currentUser;cbs.forEach(function(c){c(u)});r({user:u})}else r(null)},700)})};'
  + 'F.storage=function(){return{ref:function(p){return{put:async function(b,m){window.__stor.push(["put",p,m&&m.contentType]);return{}},getDownloadURL:async function(){return"https://tallennus.example.test/"+p},delete:async function(){window.__stor.push(["del",p])}}}}};})();';
async function stubSivu(selain, { kirjautunut, mobiili, init, vendorEsto } = {}) {
  const sk = await selain.newContext({ viewport: { width: 390, height: 800 }, ...(mobiili ? { userAgent: MOBIILI, isMobile: true, hasTouch: true } : {}) }), p = await sk.newPage(), virheet = [], pyynnot = [];
  p.on('pageerror', (e) => virheet.push(String(e && e.message))); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|integrity/.test(m.text()))   /* integrity = Sentry-CDN tynkätty tyhjäksi → SRI estää (harness, ei Masterin virhe) */ virheet.push('console: ' + m.text()); });
  p.on('request', (r) => pyynnot.push(r.url()));
  const runko = STUB(CFG(kirjautunut)) + LISA;
  await p.route('**/*', (r) => {
    const u = r.request().url();
    if (/gstatic\.com\/firebasejs\//.test(u) || /sentry-cdn\.com/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: '' });
    if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(u)) return r.fulfill({ contentType: 'text/css', body: '' });
    if (u.startsWith('file://') || u.startsWith('data:')) return r.continue();
    return r.abort();
  });
  await asennaEsmReitti(p, runko);
  if (vendorEsto) await p.route((u) => /\/vendor\/firebase\/[\d.]+\/firebase-storage\.js/.test(u.pathname), (r) => r.abort());   // Storage-SDK:n lataus epäonnistuu (verkko) — rekisteröity viimeisenä → voittaa tynkäreitin
  if (init) await p.addInitScript(init);
  let url = 'file://' + join(JUURI, 'TalentMaster_Master_v16.html');
  if (DEPLOY) { const f = join(os.tmpdir(), 'm2m_' + Math.random().toString(36).slice(2) + '.html'); writeFileSync(f, deployHtml(JUURI).replace('<head>', '<head><base href="file://' + JUURI + '/">')); url = 'file://' + f; }
  await p.goto(url, { waitUntil: 'load' });
  return { sk, p, virheet, pyynnot };
}
const SDK_VALMIS = (p) => p.waitForFunction(() => typeof _auth === 'object' && _auth !== null && typeof _db === 'object' && _db !== null, null, { timeout: 20000 });

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('Master M2m · muististubi: kirjautuminen, demo, kieli, Storage (selain' + (DEPLOY ? ', deploy-muoto' : '') + ')', () => {
  it('(a) kirjautunut kylmä avaus (mobiili-UA): Koti piirtyy, ei konsolivirheitä, 0 gapi-pyyntöä; _auth/_db/window.firebase asetettu _mAlustaFirebase():ssa (ei ylätasolla)', async () => {
    const selain = await kaynnistaFile();
    try {
      const { sk, p, virheet, pyynnot } = await stubSivu(selain, { mobiili: true });
      await SDK_VALMIS(p);
      await p.waitForFunction(() => { const d = document.getElementById('sDash'); return d && !d.classList.contains('hidden') && typeof _ws === 'string'; }, null, { timeout: 20000 }); await p.waitForTimeout(1500);
      expect(await p.evaluate(() => [_ws, _uid, typeof firebase.firestore.FieldValue.serverTimestamp, typeof firebase.firestore.Timestamp.fromMillis, typeof firebase.app().functions('europe-west1').httpsCallable])).toEqual(['koti', 'u1', 'function', 'function', 'function']);
      expect(pyynnot.filter((u) => /apis\.google\.com|\/__\/auth\/iframe/.test(u))).toEqual([]);
      expect(virheet, 'ei sivuvirheitä eikä konsolivirheitä').toEqual([]);
      await sk.close();
    } finally { await selain.close(); }
  }, 90000);

  it('(b) popup kutsuu resolverin (ja custom parameter select_account); popup-blocked → lippu + signInWithRedirect resolverilla; login-ruudun esilämmitys kutsuu getRedirectResult(resolveri)', async () => {
    const selain = await kaynnistaFile();
    try {
      const { sk, p } = await stubSivu(selain, { kirjautunut: false });
      await SDK_VALMIS(p);
      await p.waitForFunction(() => !document.getElementById('sLogin').classList.contains('hidden'), null, { timeout: 20000 });
      await p.waitForFunction(() => window.__rr.length >= 1, null, { timeout: 5000 });
      expect(await p.evaluate(() => window.__rr[0].resolveri === window.__tmFbSdk.browserPopupRedirectResolver && !!window.__rr[0].resolveri), 'esilämmitys: resolveri annetaan getRedirectResultille').toBe(true);
      await p.evaluate(() => kirjauduGooglella());   // popup suljettu → ei redirectiä
      expect(await p.evaluate(() => [window.__popup.resolveri === window.__tmFbSdk.browserPopupRedirectResolver, window.__popup.prompt, window.__redirect])).toEqual([true, 'select_account', null]);
      await p.evaluate(() => { window.__popupVirhe = 'auth/popup-blocked'; return kirjauduGooglella(); });
      const r = await p.evaluate(() => ({ red: window.__redirect && window.__redirect.resolveri === window.__tmFbSdk.browserPopupRedirectResolver, lippu: window.__redirect && window.__redirect.lippu }));
      expect(r, 'popup-blocked → signInWithRedirect(resolveri), lippu asetettu ENNEN siirtymää').toEqual({ red: true, lippu: '1' });
      await sk.close();
    } finally { await selain.close(); }
  }, 90000);

  it('(b) redirect-paluu: lippu + tulos → odotustila (login-ruutu ei välähdä), käyttäjä sisään, lippu pois; lippu ilman tulosta → login näkyviin, lippu pois', async () => {
    const selain = await kaynnistaFile();
    try {
      for (const tulos of ['user', 'null']) {
        const init = 'sessionStorage.setItem("tm_google_redirect","1");window.__rrTulos="' + tulos + '";window.__loginNakyi=false;setInterval(function(){var l=document.getElementById("sLogin");if(l&&!l.classList.contains("hidden")&&getComputedStyle(l).display!=="none"&&!document.documentElement.classList.contains("tm-auth-odottaa"))window.__loginNakyi=true},20);';
        const { sk, p } = await stubSivu(selain, { kirjautunut: false, init });
        await SDK_VALMIS(p);
        await p.waitForFunction(() => window.__rr && window.__rr.length >= 1, null, { timeout: 5000 });
        expect(await p.evaluate(() => window.__loginNakyi), tulos + ': paluun käsittelyn aikana login-ruutu ei näy').toBe(false);
        if (tulos === 'user') { await p.waitForFunction(() => _uid === 'u1', null, { timeout: 15000 }); await p.waitForTimeout(400); expect(await p.evaluate(() => window.__loginNakyi), 'ei välähdystä paluun jälkeenkään').toBe(false); }
        else { await p.waitForFunction(() => window.__loginNakyi === true, null, { timeout: 15000 }); }
        expect(await p.evaluate(() => sessionStorage.getItem('tm_google_redirect')), 'lippu pois aina').toBeNull();
        await sk.close();
      }
    } finally { await selain.close(); }
  }, 120000);

  it('(e) demo-tila toimii (ei kirjautumista); kielenvaihto sv (masterVaihdaKieli → masterT sv); Storage: laiska import vasta ensimmäisessä kutsussa, put/getDownloadURL/delete shimmin kautta', async () => {
    const selain = await kaynnistaFile();
    try {
      const { sk, p, virheet, pyynnot } = await stubSivu(selain, { kirjautunut: false });
      await SDK_VALMIS(p); await p.waitForFunction(() => !document.getElementById('sLogin').classList.contains('hidden'), null, { timeout: 20000 });
      /* sv */
      await p.evaluate(() => { masterVaihdaKieli('sv'); return window.tmKieliPaketit.valmiit(); });
      expect(await p.evaluate(() => masterT('Yhteys tai kirjautuminen epäonnistui')), 'sv-käännös käytössä').not.toBe('Yhteys tai kirjautuminen epäonnistui');
      await p.evaluate(() => { masterVaihdaKieli('fi'); return window.tmKieliPaketit.valmiit(); });
      /* Storage laiska */
      expect(pyynnot.filter((u) => /firebase-storage\.js/.test(u)), 'Storage ei lataudu käynnistyksessä').toEqual([]);
      const s = await p.evaluate(async () => { const r = firebase.storage().ref('seurat/demo/reflektiot/x.webm'); await r.put(new Blob(['a']), { contentType: 'audio/webm' }); const url = await r.getDownloadURL(); await r.delete(); return { url, loki: window.__stor }; });
      expect(s.url).toBe('https://tallennus.example.test/seurat/demo/reflektiot/x.webm');
      expect(s.loki).toEqual([['put', 'seurat/demo/reflektiot/x.webm', 'audio/webm'], ['del', 'seurat/demo/reflektiot/x.webm']]);
      expect(pyynnot.filter((u) => /firebase-storage\.js/.test(u)).length, 'Storage ladattu kerran, vasta kutsussa').toBe(1);
      /* demo */
      await p.evaluate(() => loginDemo()); await p.waitForFunction(() => _demo === true && typeof _ws === 'string', null, { timeout: 30000 }); await p.waitForTimeout(1200);
      expect(await p.evaluate(() => [_demo, document.getElementById('sbSeura').textContent.length > 0, typeof _db])).toEqual([true, true, 'object']);   // demo: tila päällä, sivupalkin seura-rivi täytetty, _db alustettu
      expect(virheet).toEqual([]);
      await sk.close();
    } finally { await selain.close(); }
  }, 120000);

  it('Storage-SDK:n lataus epäonnistuu (verkko) → put/delete heittää code tm/storage-lataus (ei hiljaista), seuraava yritys yrittää uudelleen', async () => {
    const selain = await kaynnistaFile();
    try {
      const { sk, p } = await stubSivu(selain, { vendorEsto: true });
      await SDK_VALMIS(p);
      const e = await p.evaluate(async () => { try { await firebase.storage().ref('x/y.webm').put(new Blob(['a']), {}); return null; } catch (x) { return { code: x.code, viesti: String(x.message) }; } });
      expect(e && e.code).toBe('tm/storage-lataus');
      const e2 = await p.evaluate(async () => { try { await firebase.storage().ref('x/y.webm')['delete'](); return null; } catch (x) { return x.code; } });
      expect(e2, 'poisto ei nielaise latausvirhettä').toBe('tm/storage-lataus');
      await sk.close();
    } finally { await selain.close(); }
  }, 90000);
});
