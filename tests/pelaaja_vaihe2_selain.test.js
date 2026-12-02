/* Pelaaja · kaksivaiheinen lataus OLETUKSENA (B2: ei preloadia) — scripts/pelaaja_vaihe2.js, ajetaan scripts/versiotiiviste.js:stä (TM_PELAAJA_VAIHE2=0 = A-muoto vain vertailuun).
   Ajaa Pelaajan DEPLOY-muodon (laske()-tulos muistista, oikea HTTP-palvelin): A = kaikki kirjastot ennen pääskriptiä (TM_PELAAJA_VAIHE2=0), B = oletus (vaihe 1 → auth heti; muut kirjastot taustalla).
   Kattaa: prototyypin §2:n löydökset (1 _kaynnistaAppUI-portti, 2 _laskeStage-nimitörmäys, 3 PIN-näkymän uudelleenpiirto, 4 load-viive, 5 ei preloadia, 6 §28-kypsyysvahti), M2-SDK:n (`type=module`
   lib/tm_pelaaja_sdk.js + lib/tm_firestore_kaare.js pysyvät vaiheessa 1 → window.__tmFbSdk / __tmFsKaareAlustettu valmiina ennen _initFirebasea) ja SW offline -avauksen oikealla service workerilla.
   Selaintesteissä SDK = gstatic-ESM CDN-välimuistista (tests/helpers/cdn_valimuisti.mjs, kuten pelaaja_m2_modulaarinen_selain). Ei kirjoituksia oikeaan backendiin. A/B-mittaus (auth-alku/interaktiivinen) on Teron ajo. */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import http from 'http';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { haeCdn } from './helpers/cdn_valimuisti.mjs';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIVU = 'TalentMaster_Pelaaja_v7.html';
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
const SDK_ESM = /^https:\/\/www\.gstatic\.com\/firebasejs\/10\.12\.0\/firebase-(app|app-check|auth|firestore|functions)\.js$/;
const VAIHE2_URL = /^http:\/\/127\.0\.0\.1:\d+\/(lib\/(?!tm_(appcheck|firestore_kaare|pelaaja_sdk|verkko|lang)\.js)|harjoitelogiikka_v4\.js|tm-bus\.js|tm_why_lauseet\.js|docs\/testit_indeksit\.js)/;

/** A = ilman vaiheistusta (diagnostiikkalippu), B = oletus. */
function laske(vaihe2) {
  const vanha = process.env.TM_PELAAJA_VAIHE2;
  if (vaihe2) delete process.env.TM_PELAAJA_VAIHE2; else process.env.TM_PELAAJA_VAIHE2 = '0';
  try { return require('../scripts/versiotiiviste.js').laske(JUURI); } finally { if (vanha === undefined) delete process.env.TM_PELAAJA_VAIHE2; else process.env.TM_PELAAJA_VAIHE2 = vanha; }
}
const sw = () => readFileSync(join(JUURI, 'sw_pelaaja.js'), 'utf8');
const onAllowlist = () => new Function(sw().slice(sw().indexOf('function onAllowlist'), sw().indexOf("self.addEventListener('fetch'")) + '; return onAllowlist;')();

describe('Pelaaja kaksivaiheinen lataus (staattinen)', () => {
  const A = laske(false), B = laske(true), a = A.tiedostot[SIVU], b = B.tiedostot[SIVU];
  /** Kaikki suoritettavat <script src> -tagit järjestyksessä (text/plain-kielipaketit pois; module mukana). */
  const srcit = (h) => [...h.matchAll(/<script\b([^>]*)\bsrc="([^"]+)"([^>]*)>/g)].filter((m) => !/type="text\/plain"/.test(m[1] + m[3])).map((m) => m[2].replace(/\?.*/, ''));
  const VAIHE1 = ['https://browser.sentry-cdn.com/10.58.0/bundle.min.js', 'tm_sentry.js', 'lib/tm_appcheck.js', 'lib/tm_firestore_kaare.js', 'lib/tm_pelaaja_sdk.js', 'lib/tm_verkko.js', 'lib/tm_lang.js', 'tm_pelaaja_main.js', 'tm_pelaaja_p6.js', 'tm_pelaaja_vaihe2.js'];

  it('OLETUS = vaiheistettu (lippu pois): ei muunnosvirheitä, vaihe 2 -tiedosto ja ?v-tiiviste raportissa; TM_PELAAJA_VAIHE2=0 palauttaa A-muodon (ei vaihe 2 -tiedostoa, kaikki lib-tagit paikoillaan)', () => {
    expect(B.virheet).toEqual([]); expect(A.virheet).toEqual([]);
    expect(B.tiedostot['tm_pelaaja_vaihe2.js']).toBeTruthy(); expect(B.raportti.sivut[SIVU]['tm_pelaaja_vaihe2.js']).toMatch(/^[0-9a-f]{8}$/); expect(b).toMatch(/tm_pelaaja_vaihe2\.js\?v=[0-9a-f]{8}" defer/);
    expect(A.tiedostot['tm_pelaaja_vaihe2.js']).toBeUndefined(); expect(a).not.toContain('tm_pelaaja_vaihe2'); expect(srcit(a).filter((s) => /^lib\//.test(s)).length).toBeGreaterThan(40);
    expect(require('../scripts/versiotiiviste.js').tarkistaJulkaisu).toBeTypeOf('function');
  });
  it('vaihe 1 = täsmälleen Sentry, tm_sentry, appcheck, firestore-kääre, SDK-moduuli, verkko, lang, pääskripti, P6, vaihe 2 -lataaja — tässä järjestyksessä; muut kirjastot eivät ole <script>-tageina', () => {
    expect(srcit(b)).toEqual(VAIHE1);
  });
  it('M2-SDK vaiheistuksen kanssa: <script type="module" lib/tm_pelaaja_sdk.js> ja tm_firestore_kaare.js pysyvät vaiheessa 1 (ennen pääskriptiä, ei vaiheen 2 listalla, ei dynaamisesti ladattuna); moduuli-tagi ennallaan A:han nähden', () => {
    const tagi = (h) => /<script type="module" src="lib\/tm_pelaaja_sdk\.js\?v=[0-9a-f]{8}"><\/script>/.exec(h);
    expect(tagi(b), 'module-tagi ennallaan').toBeTruthy(); expect(tagi(b)[0]).toBe(tagi(a)[0]);
    const i = (s) => b.indexOf(s);
    expect(i('lib/tm_firestore_kaare.js')).toBeGreaterThan(0); expect(i('lib/tm_firestore_kaare.js')).toBeLessThan(i('lib/tm_pelaaja_sdk.js')); expect(i('lib/tm_pelaaja_sdk.js')).toBeLessThan(i('tm_pelaaja_main.js'));
    const v2 = B.tiedostot['tm_pelaaja_vaihe2.js'], SRC = JSON.parse(/var SRC = (\[.*?\]), DEMO/.exec(v2)[1]);
    expect(SRC.filter((s) => /tm_pelaaja_sdk|tm_firestore_kaare/.test(s))).toEqual([]);
    expect(v2).not.toMatch(/gstatic|tm_pelaaja_sdk/);   // lataaja ei kosketa SDK:ta (ei toista ESM-latausta)
    expect(/<script type="module"/g[Symbol.match](b).length).toBe(1);   // yksi moduuli (SDK); vaiheistus ei lisää moduuleja
  });
  it('vaihe 2 -lista = täsmälleen A:n skriptit miinus vaihe 1 (ml. SDK/kääre) — samassa järjestyksessä; tm-demo.js vain ehdollisena', () => {
    const v2 = B.tiedostot['tm_pelaaja_vaihe2.js'], SRC = JSON.parse(/var SRC = (\[.*?\]), DEMO/.exec(v2)[1]).map((s) => s.replace(/\?.*/, ''));
    const odotus = srcit(a).filter((s) => !/^https?:/.test(s) && !/^tm_(sentry|pelaaja_main|pelaaja_p6)\.js$/.test(s) && !/^lib\/tm_(appcheck|firestore_kaare|pelaaja_sdk|verkko|lang)\.js$/.test(s) && s !== 'tm-demo.js' && !/^lib\/tm_(idp|piirros)\.js$/.test(s));   // K2: tm_idp + tm_piirros = laiska ryhmä (tmVaihe2Idp), ei vaihe 2 -listalla
    expect(SRC).toEqual(odotus); expect(SRC.length).toBeGreaterThan(50);
    expect(v2).toContain('DEMO = "tm-demo.js'); expect(SRC).not.toContain('tm-demo.js');
  });
  it('B2: EI preload-hintejä vaiheen 2 tiedostoille (54 hintiä kilpaili kaistasta kriittisen polun kanssa: B preloadilla = A, auth-alku 4,99 vs 5,04 s) — ei <link rel=preload|modulepreload as=script>, ei dynaamista preloadia lataajassa; A:n oma fonttipreload säilyy', () => {
    const preload = (h) => (h.match(/<link[^>]*rel="(?:module)?preload"[^>]*>/g) || []);
    expect(preload(b).filter((l) => /as="script"|modulepreload|\.js/.test(l))).toEqual([]); expect(preload(b)).toEqual(preload(a)); expect(preload(b).some((l) => /dm-sans.*woff2/.test(l))).toBe(true);
    expect(B.tiedostot['tm_pelaaja_vaihe2.js']).not.toMatch(/preload|prefetch/);
  });
  it('löydös 2 (nimitörmäys): pääskriptin ja vaiheen 2 kirjaston yhteiset globaalit (_laskeStage: harjoitelogiikka_v4 vs. pääskripti) palautetaan pääskriptin versioiksi — ennen kirjastot ajettiin ENNEN pääskriptiä (pääskripti voitti); uusi törmäys kaataa tämän (lista = täsmälleen tunnetut)', () => {
    const v2 = B.tiedostot['tm_pelaaja_vaihe2.js'], P = JSON.parse(/PALAUTA = (\[.*?\])/.exec(v2)[1]);
    expect(P).toEqual(['_laskeStage']); expect(v2).toContain('palauta();');
  });
  it('löydös 1 + 3: lataaja kääreee _kaynnistaAppUI:n (portti) ja piirtää PIN-näkymän uudelleen kun vaihe 2 valmis; draw()-portti ohittaa lataus-/PIN-näkymän', () => {
    const v2 = B.tiedostot['tm_pelaaja_vaihe2.js'];
    expect(v2).toContain('window._kaynnistaAppUI = function'); expect(v2).toMatch(/_sc === 'pin' && typeof window\.draw === 'function'\) window\.draw\(\)/); expect(v2).toMatch(/_sc !== 'lataa' && _sc !== 'pin'/);
  });
  it('löydös 4 (load-viive): vaiheen 2 skriptit lisätään dynaamisesti → `load` odottaa niitä; SW-rekisteröinti (load-kuuntelija) säilyy sivulla ja lataaja ei rekisteröi omaansa', () => {
    expect(b).toMatch(/addEventListener\('load'[^]*?register\('sw_pelaaja\.js'\)/); expect(B.tiedostot['tm_pelaaja_vaihe2.js']).not.toMatch(/serviceWorker/);
  });
  it('idempotentti: jo muunnettu sivu ei muutu', () => { const PV2 = require('../scripts/pelaaja_vaihe2.js'); expect(PV2.muunna(b).html).toBe(b); });
  it('SW offline (staattinen): allowlist osuu vaihe2-lataajaan, KAIKKIIN vaiheen 2 URL:eihin (?v:llä), SDK-moduuliin, kääreeseen ja gstatic-ESM-URL:eihin; SW-cachenimi riippuu shellistä (sisältää ?v → muuttuu kun vaihe 2 muuttuu)', () => {
    const f = onAllowlist(), v2 = B.tiedostot['tm_pelaaja_vaihe2.js'], SRC = JSON.parse(/var SRC = (\[.*?\]), DEMO/.exec(v2)[1]);
    for (const s of ['tm_pelaaja_vaihe2.js?v=abcd1234', 'lib/tm_pelaaja_sdk.js?v=abcd1234', 'lib/tm_firestore_kaare.js?v=abcd1234'].concat(SRC, 'tm-demo.js?v=abcd1234')) expect(f('https://x.github.io/talentmaster/' + s), s).toBe(true);
    for (const e of ['app', 'app-check', 'auth', 'firestore', 'functions']) expect(f('https://www.gstatic.com/firebasejs/10.12.0/firebase-' + e + '.js'), e).toBe(true);
    expect(f('https://x.github.io/talentmaster/lib/tm_ei_olemassa_vaihe2.js')).toBe(false);
    expect(A.raportti.sw['sw_pelaaja.js']).not.toBe(B.raportti.sw['sw_pelaaja.js']);   // eri shell → eri cache (vanha cache ei jää voimaan vaiheistuksen tullessa)
  });
});

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('Pelaaja kaksivaiheinen lataus (selain, HTTP, oikea SDK-ESM)', () => {
  const kaynnista = () => require('playwright-core').chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--hide-scrollbars'] });
  const VAIHE2_TAVUT = (tulos) => Object.keys(tulos.tiedostot);
  /** Palvelin: laskettu sivu + irrotetut tiedostot muistista (myös sw_*.js), muu JUURI:sta. */
  function palvelin(tulos) {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '') || SIVU, mem = tulos.tiedostot[u];
      if (mem != null) { res.writeHead(200, { 'content-type': /\.html$/.test(u) ? 'text/html; charset=utf-8' : 'application/javascript' }); return res.end(mem); }
      const p = join(JUURI, u);
      if (u.indexOf('..') < 0 && existsSync(p) && !/\/$/.test(u)) { res.writeHead(200, { 'content-type': /\.css$/.test(u) ? 'text/css' : /\.js$/.test(u) ? 'application/javascript' : /\.json$/.test(u) ? 'application/json' : 'application/octet-stream' }); return res.end(readFileSync(p)); }
      res.writeHead(404); res.end();
    });
    return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, url: 'http://127.0.0.1:' + srv.address().port + '/' + SIVU })));
  }
  /** Ulkoiset pyynnöt: SDK-ESM CDN-välimuistista (CORS), reCAPTCHA/App Check tynkät, backend pois. `tila.offline` → kaikki ulkoinen aborttiin. Rekisteröidään kontekstiin (näkyy myös SW:n omille fetcheille). */
  async function ulkoiset(sk, tila) {
    await sk.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (r) => {
      const u = r.request().url();
      if (tila.offline) return r.abort('internetdisconnected');
      if (SDK_ESM.test(u)) return haeCdn(u).then((body) => r.fulfill({ contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' }, body }));
      if (/google\.com\/recaptcha\/enterprise\.js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: 'window.grecaptcha={enterprise:{ready:function(f){f()},render:function(){return 1},execute:function(){return Promise.resolve("fake")}}};' });
      if (/\.css(\?|$)|fonts\.googleapis\.com/.test(u)) return r.fulfill({ contentType: 'text/css', body: '' });
      if (/\.js(\?|$)/.test(u)) return r.fulfill({ contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' }, body: '' });
      return r.abort();
    });
  }
  /* aikaleimat sivun sisältä: milloin window._auth (auth käynnistetty), vaihe 2 valmis, PIN piirretty, load; M2-SDK:n tila ensimmäisellä hetkellä kun _auth on olemassa */
  const AIKALEIMAT = () => {
    const t0 = performance.now(); window.__t = { auth: null, v2: null, lataa: null, load: null, sdk: null };
    window.addEventListener('load', () => { window.__t.load = performance.now() - t0; });
    (function k() {
      try {
        if (window.__t.auth === null && window._auth) { window.__t.auth = performance.now() - t0; window.__t.sdk = { fbSdk: typeof window.__tmFbSdk, kaare: typeof window.TM_FIRESTORE_KAARE, alustettu: window.__tmFsKaareAlustettu === true, v2valmis: typeof window.tmVaihe2Valmis === 'function' ? window.tmVaihe2Valmis() : null }; }
        if (window.__t.v2 === null && typeof window.tmVaihe2Valmis === 'function' && window.tmVaihe2Valmis()) window.__t.v2 = performance.now() - t0;
        if (window.__t.lataa === null && typeof _sc === 'string' && _sc !== 'lataa') window.__t.lataa = performance.now() - t0;
      } catch (e) {}
      setTimeout(k, 10);
    })();
  };
  async function aja(selain, tulos, { viive = 0, haku = '', demo = false } = {}) {
    const { srv, url } = await palvelin(tulos), sk = await selain.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' }), p = await sk.newPage(), virheet = [];
    p.on('pageerror', (e) => virheet.push(String(e && e.message)));
    if (viive) await p.route(VAIHE2_URL, (r) => setTimeout(() => r.continue().catch(() => {}), viive));
    await ulkoiset(sk, {}); await sk.addInitScript(AIKALEIMAT);
    try {
      await p.goto(url + haku, { waitUntil: 'domcontentloaded', timeout: 30000 });   // 'load' odottaa myös dynaamisesti lisätyt vaiheen 2 -skriptit
      await p.waitForFunction(() => typeof _sc === 'string' && _sc !== 'lataa', null, { timeout: 25000 });
      const teksti = () => p.evaluate(() => document.getElementById('phBody').innerText.replace(/\s+/g, ' ').trim());
      const pin = await p.evaluate(() => ({ sc: _sc, url: typeof _URL !== 'undefined' ? JSON.stringify(_URL) : null }));
      pin.teksti = await teksti();
      /* B: vaiheen 2 valmistuttua PIN-näkymä piirtyy uudelleen (Tällä viikolla = harjoitelogiikka) → lopullinen teksti verrataan A:han */
      if (!demo) { await p.waitForFunction(() => typeof window.tmVaihe2Valmis !== 'function' || window.tmVaihe2Valmis(), null, { timeout: 25000 }); await p.waitForFunction(() => window.__t.load !== null, null, { timeout: 25000 }); await p.waitForTimeout(300); }
      pin.lopputeksti = await teksti(); pin.t = await p.evaluate(() => window.__t);
      pin.m2 = await p.evaluate(() => ({ app: window._fbApp && window._fbApp.name, auth: typeof window._auth, db: typeof window._db, sdk: typeof window.__tmFbSdk, kaare: window.__tmFsKaareAlustettu === true, appcheck: !!(window.tmAppCheckTila && window.tmAppCheckTila().aktivoitu) }));
      let tanaan = null;
      if (demo) {
        /* demo-pelaaja → Tänään-render (ei Firestorea): kutsutaan heti PIN-näkymästä, vaihe 2 voi olla kesken */
        const ennen = await p.evaluate(() => ({ valmis: typeof window.tmVaihe2Valmis === 'function' ? window.tmVaihe2Valmis() : true, vahti: typeof idpKypsyysEstetty }));
        await p.evaluate(() => { window.demoKirjaudu('aleksi'); });
        await p.waitForFunction(() => typeof _sc === 'string' && _sc !== 'pin' && _sc !== 'lataa' && document.querySelector('#phBody .scene') && document.getElementById('phBody').innerText.length > 40, null, { timeout: 25000 });
        const heti = await p.evaluate(() => ({ valmis: typeof window.tmVaihe2Valmis === 'function' ? window.tmVaihe2Valmis() : true, vahti: typeof idpKypsyysEstetty, gated: typeof IDP_KYPSYYS_GATED, phv: typeof tmPhvTila, laskeStage: typeof _laskeStage, teksti: document.getElementById('phBody').innerText.replace(/\s+/g, ' ').trim() }));
        await p.waitForTimeout(2500); heti.lopputeksti = await teksti();   // asynkroniset täydennykset ehtineet
        heti.stage = await p.evaluate(() => { try { return String(_laskeStage.length) + ':' + String(_laskeStage).slice(0, 40); } catch (e) { return 'virhe'; } });
        await p.evaluate(() => { window._tab = 'mina'; window.draw(); });   // kylmä avaus → suoraan Polku/Minä-piirto
        await p.evaluate(() => (typeof window.tmVaihe2Idp === 'function' ? window.tmVaihe2Idp() : true)); await p.waitForTimeout(400);   // K2: tm_idp + tm_piirros laiskasti portin takaa → odota lataus + uudelleenpiirto
        const mina = await p.evaluate(() => ({ vahti: typeof idpKypsyysEstetty, teksti: document.getElementById('phBody').innerText.replace(/\s+/g, ' ').trim().slice(0, 400) }));
        tanaan = { ennen, heti, mina, virheV2: await p.evaluate(() => window.TM_VAIHE2_VIRHEET || []) };
      }
      return { virheet, pin, tanaan };
    } finally { await sk.close(); srv.close(); }
  }
  const A = laske(false), B = laske(true);

  it('PIN-näkymä (kylmä): B:n lopputeksti = A:n, samat sivuvirheet; auth käynnistyy ENNEN vaihetta 2 (viive 1500 ms vaiheen 2 tiedostoille); M2-SDK (type=module) + kääre valmiit auth-hetkellä vaikka vaihe 2 on kesken; `load` vasta vaiheen 2 jälkeen (löydös 4)', async () => {
    const selain = await kaynnista();
    try {
      const a = await aja(selain, A, { viive: 1500 }), b = await aja(selain, B, { viive: 1500 });
      expect(b.virheet).toEqual(a.virheet); expect(b.pin.sc).toBe(a.pin.sc); expect(b.pin.lopputeksti).toBe(a.pin.lopputeksti); expect(b.pin.teksti.length).toBeGreaterThan(10);   // ensipiirto (B) saa poiketa 'Tällä viikolla' -lohkossa; lopputulos sama
      expect(b.pin.t.auth, 'B: auth käynnistyy').not.toBeNull(); expect(b.pin.t.v2).not.toBeNull(); expect(b.pin.t.auth).toBeLessThan(b.pin.t.v2 - 800);
      expect(a.pin.t.auth, 'A: auth vasta kun kaikki kirjastot ladattu (viive näkyy)').toBeGreaterThan(1400); expect(b.pin.t.auth).toBeLessThan(a.pin.t.auth - 800);
      expect(b.pin.t.sdk, 'SDK-moduuli + kääre valmiit kun _auth syntyy, vaihe 2 kesken').toEqual({ fbSdk: 'object', kaare: 'object', alustettu: true, v2valmis: false });
      expect(b.pin.m2).toEqual(a.pin.m2); expect(b.pin.m2).toMatchObject({ app: 'tm-pelaaja', auth: 'object', db: 'object', sdk: 'object', kaare: true, appcheck: true });
      expect(b.pin.t.load, '`load` odottaa dynaamisesti lisättyjä vaiheen 2 skriptejä (v2 mitataan 10 ms:n pollauksella → 50 ms toleranssi)').toBeGreaterThanOrEqual(b.pin.t.v2 - 50); expect(b.pin.t.load).toBeGreaterThan(b.pin.t.auth + 800);
      console.log('[vaihe2] auth-alku A ' + Math.round(a.pin.t.auth) + ' ms · B ' + Math.round(b.pin.t.auth) + ' ms · vaihe 2 valmis B ' + Math.round(b.pin.t.v2) + ' ms · load A ' + Math.round(a.pin.t.load) + ' / B ' + Math.round(b.pin.t.load) + ' (paikallinen, viiveistetty — ei A/B-luku)');
    } finally { await selain.close(); }
  }, 180000);
  it('löydökset 1, 2, 6: demoKirjaudu KESKEN vaiheen 2 → ei piirtoa/virhettä ennen valmistumista (_kaynnistaAppUI-portti); jälkeen Tänään-teksti = A; _laskeStage = pääskriptin versio (A:n kanssa sama); K2: tm_phv_tila ladattu ENNEN ensimmäistä piirtoa, tm_idp (kypsyysvahti) laiskasti portin takaa ja ladattu Polku-piirrossa; ei uusia sivuvirheitä', async () => {
    const selain = await kaynnista();
    try {
      const a = await aja(selain, A, { demo: true }), b = await aja(selain, B, { viive: 1500, demo: true });
      expect(b.virheet).toEqual(a.virheet); expect(b.tanaan.virheV2).toEqual([]);
      expect(b.tanaan.ennen.valmis, 'demo kutsuttiin kesken vaiheen 2').toBe(false); expect(b.tanaan.ennen.vahti).toBe('undefined');
      expect(b.tanaan.heti).toMatchObject({ valmis: true, phv: 'function', laskeStage: 'function' });   // ensimmäinen Tänään-piirto vasta kun vaihe 2 ajettu; K2: tm_idp (kypsyysvahti) on laiska portin takana → ladataan Tänään-piirrosta, ei ennen sitä (tests/pelaaja_k2_idp_laiska.test.js)
      expect(b.tanaan.heti.stage, 'nimitörmäys: pääskriptin _laskeStage voitti (ei harjoitelogiikka_v4:n)').toBe(a.tanaan.heti.stage);
      expect(b.tanaan.heti.lopputeksti).toBe(a.tanaan.heti.lopputeksti); expect(b.tanaan.heti.teksti.length).toBeGreaterThan(40);
      expect(b.tanaan.mina.vahti).toBe('function'); expect(b.tanaan.mina.teksti).toBe(a.tanaan.mina.teksti);
    } finally { await selain.close(); }
  }, 180000);
  it('kutsulinkki (?seura=&p=): _URL ja PIN-näkymän teksti samat kuin A:ssa', async () => {
    const selain = await kaynnista();
    try {
      const a = await aja(selain, A, { haku: '?seura=kpv&p=testi1' }), b = await aja(selain, B, { haku: '?seura=kpv&p=testi1' });
      expect(b.virheet).toEqual(a.virheet); expect(JSON.parse(b.pin.url)).toMatchObject({ seuraId: 'kpv', pelaajaId: 'testi1' }); expect(b.pin.url).toBe(a.pin.url); expect(b.pin.lopputeksti).toBe(a.pin.lopputeksti);
    } finally { await selain.close(); }
  }, 180000);
  it('savutestin kirjoitusvartija (#1363/#1364) toimii vaiheistuksen kanssa: kääre alustuu vaiheessa 1 → window.__tmFsKaareAlustettu ja koukkulista ovat olemassa ennen vaihetta 2; ennen pääskriptiä asetettu koukku saa "alustus"-tapahtuman', async () => {
    const selain = await kaynnista(), { srv, url } = await palvelin(B);
    try {
      const sk = await selain.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' }), p = await sk.newPage(), virheet = [];
      p.on('pageerror', (e) => virheet.push(String(e && e.message)));
      await p.route(VAIHE2_URL, (r) => setTimeout(() => r.continue().catch(() => {}), 1500)); await ulkoiset(sk, {});
      await sk.addInitScript(() => { window.__koukkuTapahtumat = []; window.__tmFsKoukut = [function (e) { try { window.__koukkuTapahtumat.push(e && (e.vaihe + ':' + (e.op || ''))); window.__v2ValmisAlustuksessa = typeof window.tmVaihe2Valmis === 'function' ? window.tmVaihe2Valmis() : 'ei-lataajaa'; } catch (x) {} }]; });
      await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await p.waitForFunction(() => typeof _sc === 'string' && _sc !== 'lataa', null, { timeout: 25000 });
      const tila = await p.evaluate(() => ({ alustettu: window.__tmFsKaareAlustettu === true, tapahtumat: window.__koukkuTapahtumat.slice(), v2: window.__v2ValmisAlustuksessa, v2nyt: window.tmVaihe2Valmis() }));
      expect(tila.alustettu).toBe(true); expect(tila.tapahtumat).toContain('alustus:'); expect(tila.v2, 'alustus tapahtui ennen vaihetta 2').not.toBe(true); expect(virheet).toEqual([]);
    } finally { await selain.close(); srv.close(); }
  }, 120000);
  it('SW OFFLINE-avaus oikealla service workerilla: 1. avaus verkossa → SW aktiivinen → uudelleenlataus (cache täyttyy) → verkko poikki (palvelin kiinni, ulkoiset aborttiin) → avaus: PIN-näkymä piirtyy, vaihe 2 valmis KAIKKI 54 tiedostoa cachesta (ei lataus-virheitä), SDK-moduuli + kääre cachesta, ei sivuvirheitä', async () => {
    const selain = await kaynnista(), { srv, url } = await palvelin(B), tila = { offline: false };
    try {
      const sk = await selain.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'allow' }), p = await sk.newPage(), virheet = [];
      p.on('pageerror', (e) => virheet.push(String(e && e.message))); await ulkoiset(sk, tila); await sk.addInitScript(AIKALEIMAT);
      const valmis = async () => { await p.waitForFunction(() => typeof _sc === 'string' && _sc !== 'lataa' && window.__t && window.__t.v2 !== null && window.__t.load !== null, null, { timeout: 30000 }); };
      await p.goto(url, { waitUntil: 'load', timeout: 30000 }); await valmis();
      await p.evaluate(() => navigator.serviceWorker.ready.then(() => true)); await p.waitForTimeout(500);
      await p.reload({ waitUntil: 'load', timeout: 30000 }); await valmis();   // SW ohjaa sivua → allowlist-assetit (myös vaihe 2) kirjoittuvat cacheen
      const online = await p.evaluate(async () => ({ ohjattu: !!navigator.serviceWorker.controller, avaimet: (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat() }));
      expect(online.ohjattu, 'SW ohjaa sivua').toBe(true);
      const v2 = JSON.parse(/var SRC = (\[.*?\]), DEMO/.exec(B.tiedostot['tm_pelaaja_vaihe2.js'])[1]);
      for (const s of ['tm_pelaaja_vaihe2.js', 'lib/tm_pelaaja_sdk.js', 'lib/tm_firestore_kaare.js', 'tm_pelaaja_main.js'].concat(v2)) expect(online.avaimet.some((u) => u.indexOf('/' + s.replace(/\?.*/, '')) > 0), 'cachessa: ' + s).toBe(true);
      expect(online.avaimet.filter((u) => /\/vendor\/firebase\/10\.12\.0\/firebase-[\w-]+\.js/.test(u)).length, 'SDK-ESM (omalta originilta) cachessa').toBe(5); expect(online.avaimet.filter((u) => /gstatic\.com\/firebasejs/.test(u)), 'ei gstatic-SDK:ta').toEqual([]);
      tila.offline = true; srv.closeAllConnections(); await new Promise((r) => srv.close(r));   // verkko poikki: palvelin kiinni + ulkoiset aborttiin
      virheet.length = 0;
      await p.reload({ waitUntil: 'load', timeout: 30000 }); await valmis();
      const off = await p.evaluate(() => ({ sc: _sc, teksti: document.getElementById('phBody').innerText.trim().length, v2: window.tmVaihe2Valmis(), v2virheet: window.TM_VAIHE2_VIRHEET || [], app: window._fbApp && window._fbApp.name, db: typeof window._db, kaare: window.__tmFsKaareAlustettu === true, sdk: typeof window.__tmFbSdk }));
      expect(off).toMatchObject({ sc: 'pin', v2: true, v2virheet: [], app: 'tm-pelaaja', db: 'object', kaare: true, sdk: 'object' }); expect(off.teksti).toBeGreaterThan(10);
      expect(virheet).toEqual([]);
    } finally { await selain.close(); try { srv.close(); } catch (e) {} }
  }, 180000);
});
