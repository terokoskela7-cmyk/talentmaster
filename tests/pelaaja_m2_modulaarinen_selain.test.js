/* Pelaaja M2 (suunta C) · SELAIN: modulaarinen Firebase compat-adapterin takana.
   1) EI gapia: mobiili-UA:lla Pelaaja ei tee yhtään pyyntöä apis.google.com:iin eikä __/auth/iframeen (compat 9.22.1 tekee — kontrollisivu todistaa ettei tunnistin ole vacuous).
   2) ISTUNNONPALAUTUS samalla originilla: VANHA build (compat 9.22.1, appi 'tm-pelaaja', oletuspersistenssi) kirjautuu → UUSI build (Pelaaja_v7, modulaarinen initializeAuth + sama persistenssijärjestys) avataan
      samassa selainkontekstissa → currentUser säilyy (sama uid) eikä sivu putoa PIN-näkymään. Backend (identitytoolkit/securetoken/Firestore) tynkätty; JWT:t allekirjoittamattomia (SDK ei tarkista allekirjoitusta).
   Lähteet: SDK-tiedostot CDN-välimuistista (tests/helpers/cdn_valimuisti.mjs). Ei kirjoituksia oikeaan backendiin. */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { join, dirname, extname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { haeCdn } from './helpers/cdn_valimuisti.mjs';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
const ORIGIN = 'https://tm-m2.test';
const MOBIILI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const API_KEY = 'AIzaSyAp471lOIntzP33p9bIW3y4KbeEyBt5kIo';
const SDK_URL = /^https:\/\/www\.gstatic\.com\/firebasejs\/(10\.12\.0\/firebase-(app|app-check|auth|firestore|functions)|9\.22\.1\/firebase-(app|auth)-compat)\.js$/;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(uid) {
  const nyt = Math.floor(Date.now() / 1000);
  return b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: 'https://securetoken.google.com/talentmaster-pilot', aud: 'talentmaster-pilot', auth_time: nyt, user_id: uid, sub: uid, iat: nyt, exp: nyt + 3600,
    rooli: 'pelaaja', pelaajaSeuraId: 'testiseura', pelaajaId: 'testipelaaja', firebase: { identities: {}, sign_in_provider: 'custom' } }) + '.sig';
}
/* Backend-tynkät: identitytoolkit (kirjautuminen/lookup), securetoken (refresh), Firestore (tyhjä/virhe — ei merkitystä), App Check/reCAPTCHA (hylätään heti) */
async function backend(p, uid, loki) {
  await p.route(/^https?:\/\//, async (r) => {
    const u = r.request().url();
    if (loki) loki.push(u);
    if (SDK_URL.test(u)) return haeCdn(u).then((body) => r.fulfill({ contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' }, body }));
    if (u.startsWith(ORIGIN + '/')) {
      const rel = decodeURIComponent(new URL(u).pathname.slice(1)) || 'index.html', f = join(JUURI, rel);
      if (!f.startsWith(JUURI) || !existsSync(f)) return r.fulfill({ status: 404, body: '' });
      return r.fulfill({ contentType: MIME[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
    }
    if (/identitytoolkit\.googleapis\.com\/v1\/accounts:signInWithCustomToken/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ idToken: jwt(uid), refreshToken: 'rt-' + uid, expiresIn: '3600', isNewUser: false }) });
    if (/identitytoolkit\.googleapis\.com\/v1\/accounts:lookup/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ users: [{ localId: uid, providerUserInfo: [], lastLoginAt: String(Date.now()), createdAt: String(Date.now()) }] }) });
    if (/securetoken\.googleapis\.com\/v1\/token/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ id_token: jwt(uid), access_token: jwt(uid), refresh_token: 'rt-' + uid, expires_in: '3600', user_id: uid }) });
    /* App Check: Auth liittää tokenin jokaiseen pyyntöön → reCAPTCHA + token-vaihto tynkätään nopeiksi (muuten hylätty haku → backoff → auth-tila viipyy) */
    if (/google\.com\/recaptcha\/enterprise\.js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: 'window.grecaptcha={enterprise:{ready:function(f){f()},render:function(){return 1},execute:function(){return Promise.resolve("fake")}}};' });
    if (/firebaseappcheck\.googleapis\.com.*exchangeRecaptchaEnterpriseToken/.test(u)) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ token: jwt('appcheck'), ttl: '3600s' }) });
    if (/google\.com\/recaptcha|firebaseappcheck\.googleapis\.com|firebaseinstallations/.test(u)) return r.abort();
    if (/firestore\.googleapis\.com|cloudfunctions\.net|identitytoolkit|securetoken/.test(u)) return r.abort();
    if (/\.css(\?|$)|fonts\.googleapis\.com/.test(u)) return r.fulfill({ contentType: 'text/css', body: '' });
    if (/\.js(\?|$)/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: '' });
    return r.fulfill({ status: 204, body: '' });
  });
}
/* VANHA build: compat 9.22.1, nimetty appi 'tm-pelaaja', oletuspersistenssi (kuten tuotannossa ennen M2:ta) */
const VANHA_SIVU = '<!doctype html><meta charset=utf-8><title>vanha</title>'
  + '<script src="https://www.gstatic.com/firebasejs/9.22.1/firebase-app-compat.js"></script><script src="https://www.gstatic.com/firebasejs/9.22.1/firebase-auth-compat.js"></script>'
  + '<script>window.__valmis=(async function(){var app=firebase.initializeApp({apiKey:"' + API_KEY + '",authDomain:"talentmaster-pilot.firebaseapp.com",projectId:"talentmaster-pilot",appId:"1:872561784446:web:05c4c7996dfd46ddd14a2f"},"tm-pelaaja");'
  + 'var a=app.auth();var c=await a.signInWithCustomToken("tok");await new Promise(function(r){setTimeout(r,500)});return {uid:c.user.uid,nyt:a.currentUser&&a.currentUser.uid};})().catch(function(e){return {virhe:String(e&&e.message)};});</script>';

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('Pelaaja M2 · modulaarinen Firebase (selain)', () => {
  const kaynnista = () => require('playwright-core').chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--hide-scrollbars'] });
  const konteksti = (selain, mobiili) => selain.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block', ...(mobiili ? { userAgent: MOBIILI, isMobile: true, hasTouch: true } : {}) });

  it('mobiili-UA: Pelaaja EI pyydä apis.google.com:ia eikä __/auth/iframea; auth selviää (PIN-näkymä) ja SDK tulee ESM-moduuleina', async () => {
    const selain = await kaynnista();
    try {
      const sk = await konteksti(selain, true), p = await sk.newPage(), pyynnot = [], virheet = [];
      p.on('request', (r) => pyynnot.push(r.url())); p.on('pageerror', (e) => virheet.push(String(e && e.message)));
      await backend(p, 'u-tyhja', null);
      await p.goto(ORIGIN + '/TalentMaster_Pelaaja_v7.html', { waitUntil: 'load', timeout: 30000 });
      await p.waitForFunction(() => typeof _sc === 'string' && _sc !== 'lataa', null, { timeout: 20000 });
      const tila = await p.evaluate(() => ({ auth: typeof window._auth, db: typeof window._db, fbApp: window._fbApp && window._fbApp.name, tila: window.tmAppCheckTila && window.tmAppCheckTila(), sc: _sc }));
      expect(tila.auth).toBe('object'); expect(tila.db).toBe('object'); expect(tila.fbApp).toBe('tm-pelaaja'); expect(tila.tila.aktivoitu, 'App Check aktivoitu').toBe(true);
      expect(tila.sc, 'ei kirjautunut → PIN-näkymä (onAuthStateChanged laukesi)').not.toBe('lataa');
      expect(pyynnot.filter((u) => /apis\.google\.com/.test(u))).toEqual([]);
      expect(pyynnot.filter((u) => /\/__\/auth\/iframe/.test(u))).toEqual([]);
      /* SDK omalta originilta (vendor/firebase/10.12.0/): EI yhtään gstatic-firebasejs-pyyntöä (ei compat, ei ESM); kaikki 5 pakettia haettu omasta originista */
      expect(pyynnot.filter((u) => /gstatic\.com\/firebasejs\//.test(u))).toEqual([]);
      expect(pyynnot.filter((u) => u.startsWith(ORIGIN + '/vendor/firebase/10.12.0/')).map((u) => /firebase-([\w-]+)\.js/.exec(u)[1]).sort()).toEqual(['app', 'app-check', 'auth', 'firestore', 'functions']);
      expect(virheet.filter((v) => /firebase|auth|firestore|SDK/i.test(v))).toEqual([]);
      await sk.close();
    } finally { await selain.close(); }
  }, 60000);

  it('KONTROLLI (ei vacuous): compat 9.22.1 -auth mobiili-UA:lla pyytää apis.google.com:ia — tunnistin toimii', async () => {
    const selain = await kaynnista();
    try {
      const sk = await konteksti(selain, true), p = await sk.newPage(), pyynnot = [];
      p.on('request', (r) => pyynnot.push(r.url()));
      await backend(p, 'u-kontrolli', null);
      await p.route(ORIGIN + '/vanha.html', (r) => r.fulfill({ contentType: 'text/html', body: VANHA_SIVU }));
      await p.goto(ORIGIN + '/vanha.html', { waitUntil: 'load', timeout: 30000 });
      await p.waitForTimeout(3000);   // sign-in voi jäädä odottamaan gapia (tyhjä tynkä) — se on juuri se riski; pyyntö riittää todisteeksi
      expect(pyynnot.some((u) => /apis\.google\.com/.test(u)), 'compat-auth hakee gapin mobiilissa').toBe(true);
      await sk.close();
    } finally { await selain.close(); }
  }, 60000);

  it('ISTUNNONPALAUTUS samalla originilla: vanha build (compat, tm-pelaaja) kirjautuu → uusi build (Pelaaja_v7 modulaarinen) avataan samassa kontekstissa → sama uid, ei PIN-näkymää', async () => {
    const selain = await kaynnista(), UID = 'u-istunto-1';
    try {
      const sk = await konteksti(selain, false);
      const a = await sk.newPage(); await backend(a, UID, null);
      await a.route(ORIGIN + '/vanha.html', (r) => r.fulfill({ contentType: 'text/html', body: VANHA_SIVU }));
      await a.goto(ORIGIN + '/vanha.html', { waitUntil: 'load', timeout: 30000 });
      const vanha = await a.evaluate(() => window.__valmis);
      expect(vanha.virhe, 'vanha build kirjautui').toBeUndefined(); expect(vanha.nyt).toBe(UID);
      const avain = await a.evaluate(async () => new Promise((res) => { const q = indexedDB.open('firebaseLocalStorageDb'); q.onsuccess = () => { const t = q.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAllKeys(); t.onsuccess = () => res(t.result); }; q.onerror = () => res(null); }));
      expect(avain, 'vanha build kirjoitti istunnon nimellä tm-pelaaja').toContain('firebase:authUser:' + API_KEY + ':tm-pelaaja');
      await a.close();

      const b = await sk.newPage(), viestit = [], reqs = [];
      b.on('request', (r) => reqs.push(r.url().slice(0, 110))); b.on('requestfailed', (r) => viestit.push('FAILED ' + r.url().slice(0, 90)));
      b.on('console', (m) => viestit.push(m.text()));
      await backend(b, UID, null);
      await b.goto(ORIGIN + '/TalentMaster_Pelaaja_v7.html', { waitUntil: 'load', timeout: 30000 });
      b.on('pageerror', (e) => viestit.push('PAGEERROR ' + e.message));
      await b.waitForFunction(() => window._auth && window._auth.currentUser, null, { timeout: 20000 }).catch(async (e) => {
        const d = await b.evaluate(async () => { let idb = null; try { idb = await new Promise((res, rej) => { const q = indexedDB.open('firebaseLocalStorageDb'); q.onsuccess = () => { const t = q.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAllKeys(); t.onsuccess = () => res(t.result); t.onerror = () => rej('t'); }; q.onerror = () => rej('q'); setTimeout(() => rej('aikakatkaisu'), 3000); }); } catch (x) { idb = String(x); } return { auth: typeof window._auth, sc: typeof _sc === 'string' ? _sc : null, idb }; }).catch((x) => String(x));
        throw new Error('EI PALAUTUNUT ' + JSON.stringify(d) + ' | ' + viestit.filter((t) => /auth|Auth|firebase|PIN|pin|uloskirj|FAILED/.test(t)).slice(-6).join(' // ') + ' | REQ ' + reqs.filter((u) => /google|gstatic|firebase|identity|securetoken/.test(u) && !/fonts/.test(u)).join(' ; '));
      });
      const uusi = await b.evaluate(() => ({ uid: window._auth.currentUser.uid, anon: window._auth.currentUser.isAnonymous }));
      expect(uusi.uid, 'istunto palautui uudella buildilla').toBe(UID); expect(uusi.anon).toBe(false);
      await b.waitForTimeout(1500);
      expect(await b.evaluate(() => window._auth.currentUser && window._auth.currentUser.uid), 'ei kirjattu ulos').toBe(UID);
      expect(viestit.filter((t) => /uloskirjautunut käsin|ei kirjautunutta käyttäjää/.test(t))).toEqual([]);
      await sk.close();
    } finally { await selain.close(); }
  }, 90000);
});

describe('Pelaaja M2 · SW-allowlist ja Hosting-CSP (staattinen)', () => {
  it('sw_pelaaja.js cachettaa vendoroidun ESM-SDK:n (vendor/firebase/<versio>/, offline-avaus); reCAPTCHA ei allowlistissa', () => {
    const sw = readFileSync(join(JUURI, 'sw_pelaaja.js'), 'utf8');
    const f = new Function(sw.slice(sw.indexOf('function onAllowlist'), sw.indexOf("self.addEventListener('fetch'")) + '; return onAllowlist;')();
    for (const m of ['app', 'app-check', 'auth', 'firestore', 'functions']) expect(f('https://x.github.io/talentmaster/vendor/firebase/10.12.0/firebase-' + m + '.js'), m).toBe(true);   // omalta originilta (vendor/); gstatic-SDK-allowlist säilyy compat-sivuille
    expect(f('https://www.google.com/recaptcha/enterprise.js?render=x')).toBe(false);
  });
  it('Hosting-CSP: script-src sallii gstaticin (reCAPTCHA + muut sivut; Pelaajan SDK tulee omalta originilta); connect-src sallii Auth/Firestore/Functions; ei tarvitse apis.google.com-riippuvuutta Pelaajalta', () => {
    const fb = JSON.parse(readFileSync(join(JUURI, 'firebase.json'), 'utf8')), h = Array.isArray(fb.hosting) ? fb.hosting[0] : fb.hosting;
    const csp = h.headers.flatMap((x) => x.headers).find((x) => x.key === 'Content-Security-Policy').value;
    const dir = (n) => new RegExp(n + ' ([^;]+)').exec(csp)[1];
    expect(dir('script-src')).toContain('https://www.gstatic.com');
    for (const o of ['https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com', 'https://firestore.googleapis.com', 'https://*.cloudfunctions.net', 'https://www.google.com']) expect(dir('connect-src'), o).toContain(o);
    const sivu = readFileSync(join(JUURI, 'TalentMaster_Pelaaja_v7.html'), 'utf8');
    expect((sivu + readFileSync(join(JUURI, 'lib/tm_pelaaja_sdk.js'), 'utf8')).replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/apis\.google\.com/);   // sivu ei itse lataa gapia (kommentit pois; CSP-sallinta jää muiden appien takia)
  });
});
