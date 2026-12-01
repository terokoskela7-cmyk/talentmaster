/* Pelaaja B-PROTOTYYPPI · kaksivaiheinen lataus (yhteissuunnitelma §4 vaihe 2 / §7 portti; scripts/pelaaja_vaihe2.js, opt-in TM_PELAAJA_VAIHE2=1).
   Ajaa Pelaajan DEPLOY-muodon kahtena: A = nykyinen (kaikki kirjastot ennen pääskriptiä), B = vaihe 2 (SDK + appcheck + verkko + lang + pääskripti + P6 → auth heti; muut kirjastot taustalla, draw()-portti).
   Sivut tarjoillaan oikealla HTTP-palvelimella (laske()-tulos muistista), jotta vaiheen 2 tiedostoille voi asettaa viiveen (hidas verkko) — file:// ei mahdollista sitä.
   Portin testit (§7): deploy-muodon testit (PIN, kutsulinkki, ei uusia sivuvirheitä), kypsyysvahti aktiivinen ensimmäisessä Tänään-/Polku-piirrossa, SW offline (allowlist). A/B-mittaus (auth-alku ≥ −1,5 s JA interaktiivinen ≥ −1,0 s) on Teron ajo. */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import http from 'http';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIVU = 'TalentMaster_Pelaaja_v7.html';
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
const SDK = { 'firebase-app-compat.js': 1, 'firebase-app-check-compat.js': 1, 'firebase-auth-compat.js': 1, 'firebase-firestore-compat.js': 1, 'firebase-functions-compat.js': 1 };

function laske(vaihe2) {
  const vanha = process.env.TM_PELAAJA_VAIHE2;
  if (vaihe2) process.env.TM_PELAAJA_VAIHE2 = '1'; else delete process.env.TM_PELAAJA_VAIHE2;
  try { return require('../scripts/versiotiiviste.js').laske(JUURI); } finally { if (vanha === undefined) delete process.env.TM_PELAAJA_VAIHE2; else process.env.TM_PELAAJA_VAIHE2 = vanha; }
}

describe('Pelaaja B-prototyyppi (staattinen)', () => {
  const A = laske(false), B = laske(true), a = A.tiedostot[SIVU], b = B.tiedostot[SIVU];
  const srcit = (h) => [...h.matchAll(/<script\b([^>]*)\bsrc="([^"]+)"([^>]*)>/g)].filter((m) => !/\btype=/.test(m[1] + m[3])).map((m) => m[2].replace(/\?.*/, ''));
  it('oletuksena (ilman lippua) ei muutu mitään: ei vaihe 2 -tiedostoa, kaikki lib-tagit paikoillaan', () => {
    expect(A.tiedostot['tm_pelaaja_vaihe2.js']).toBeUndefined(); expect(a).not.toContain('tm_pelaaja_vaihe2'); expect(srcit(a).filter((s) => /^lib\//.test(s)).length).toBeGreaterThan(40);
  });
  it('lipulla: ei muunnosvirheitä; vaihe 1 = vain Sentry, SDK:t, appcheck, verkko, lang, pääskripti, P6, vaihe2-lataaja (tässä järjestyksessä); muut kirjastot ei <script>-tageina', () => {
    expect(B.virheet).toEqual([]);
    const j = srcit(b).map((s) => s.replace(/^https:\/\/www\.gstatic\.com\/firebasejs\/9\.22\.1\//, 'sdk:'));
    expect(j).toEqual(['https://browser.sentry-cdn.com/10.58.0/bundle.min.js', 'tm_sentry.js', 'sdk:firebase-app-compat.js', 'sdk:firebase-app-check-compat.js', 'sdk:firebase-auth-compat.js', 'sdk:firebase-firestore-compat.js', 'sdk:firebase-functions-compat.js', 'lib/tm_appcheck.js', 'lib/tm_verkko.js', 'lib/tm_lang.js', 'tm_pelaaja_main.js', 'tm_pelaaja_p6.js', 'tm_pelaaja_vaihe2.js']);
    expect(B.raportti.sivut[SIVU]['tm_pelaaja_vaihe2.js']).toMatch(/^[0-9a-f]{8}$/);
  });
  it('vaihe 2 -lista = täsmälleen A:n lib/-skriptit (paitsi vaihe 1) + harjoitelogiikka_v4/tm-bus/tm_why_lauseet/testit_indeksit, samassa järjestyksessä; tm-demo.js vain ehdollisena; EI preload-hintejä (B2)', () => {
    const v2 = B.tiedostot['tm_pelaaja_vaihe2.js'], SRC = JSON.parse(/var SRC = (\[.*?\]), DEMO/.exec(v2)[1]).map((s) => s.replace(/\?.*/, ''));
    const odotus = srcit(a).filter((s) => !/^https?:/.test(s) && !/^tm_(sentry|pelaaja_main|pelaaja_p6)\.js$/.test(s) && !/^lib\/tm_(appcheck|verkko|lang)\.js$/.test(s) && s !== 'tm-demo.js');
    expect(SRC).toEqual(odotus); expect(SRC.length).toBeGreaterThan(50);
    expect(v2).toContain('DEMO = "tm-demo.js'); expect(SRC).not.toContain('tm-demo.js');
    expect((b.match(/<link rel="preload" as="script"/g) || []).length).toBe((a.match(/<link rel="preload" as="script"/g) || []).length);   // B2: ei vaiheen 2 preload-hintejä (A:n omat säilyvät)
  });
  it('nimitörmäykset: pääskriptin ja vaiheen 2 kirjaston yhteiset globaalit (_laskeStage: harjoitelogiikka_v4 vs. pääskripti) palautetaan pääskriptin versioiksi — ennen kirjastot ajettiin ENNEN pääskriptiä (pääskripti voitti)', () => {
    const v2 = B.tiedostot['tm_pelaaja_vaihe2.js'], P = JSON.parse(/PALAUTA = (\[.*?\])/.exec(v2)[1]);
    expect(P).toContain('_laskeStage'); expect(v2).toContain('palauta();');
  });
  it('idempotentti: jo muunnettu sivu ei muutu', () => { const PV2 = require('../scripts/pelaaja_vaihe2.js'); expect(PV2.muunna(b).html).toBe(b); });
  it('SW offline: allowlist osuu vaihe2-lataajaan ja vaiheen 2 kirjastoihin (lib/, juuri-js, docs/) — URL:t ?v:llä', () => {
    const sw = readFileSync(join(JUURI, 'sw_pelaaja.js'), 'utf8'), f = new Function(sw.slice(sw.indexOf('function onAllowlist'), sw.indexOf("self.addEventListener('fetch'")) + '; return onAllowlist;')();
    const v2 = B.tiedostot['tm_pelaaja_vaihe2.js'], SRC = JSON.parse(/var SRC = (\[.*?\]), DEMO/.exec(v2)[1]);
    for (const s of ['tm_pelaaja_vaihe2.js?v=abcd1234'].concat(SRC)) expect(f('https://x.github.io/talentmaster/' + s), s).toBe(true);
  });
});

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('Pelaaja B-prototyyppi (selain, HTTP)', () => {
  const kaynnista = () => require('playwright-core').chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--hide-scrollbars'] });
  /** Palvelin: laskettu sivu + irrotetut tiedostot muistista, muu JUURI:sta; viive (ms) vaiheen 2 tiedostoille (lib/, harjoitelogiikka, tm-bus, why, testit_indeksit). */
  function palvelin(tulos) {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '') || SIVU, mem = tulos.tiedostot[u === 'p.html' ? SIVU : u];
      const laheta = () => {
        if (mem != null) { res.writeHead(200, { 'content-type': /\.html$/.test(u) ? 'text/html; charset=utf-8' : 'application/javascript' }); return res.end(mem); }
        if (/^sw_/.test(u)) { res.writeHead(404); return res.end(); }
        const p = join(JUURI, u); if (u.indexOf('..') < 0 && existsSync(p) && !/\/$/.test(u)) { res.writeHead(200, { 'content-type': /\.css$/.test(u) ? 'text/css' : /\.js$/.test(u) ? 'application/javascript' : /\.json$/.test(u) ? 'application/json' : 'application/octet-stream' }); return res.end(readFileSync(p)); }
        res.writeHead(404); res.end();
      };
      laheta();   // viive hoidetaan sivun page.route:lla (ei varaa socketteja → ei jonoa selaimen 6 yhteyden poolissa)
    });
    return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, url: 'http://127.0.0.1:' + srv.address().port + '/' + SIVU })));
  }
  async function aja(selain, tulos, { viive = 0, haku = '', demo = false } = {}) {
    const { srv, url } = await palvelin(tulos), sk = await selain.newContext({ viewport: { width: 390, height: 800 } }), p = await sk.newPage(), virheet = [];
    p.on('pageerror', (e) => virheet.push(String(e && e.message)));
    if (viive) await p.route(/^http:\/\/127\.0\.0\.1:\d+\/(lib\/(?!tm_(appcheck|verkko|lang)\.js)|harjoitelogiikka_v4\.js|tm-bus\.js|tm_why_lauseet\.js|docs\/testit_indeksit\.js)/, (r) => setTimeout(() => r.continue().catch(() => {}), viive));
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => {
      const u = r.request().url(), m = /gstatic\.com\/firebasejs\/[^/]+\/([^/?]+)/.exec(u);
      if (m && SDK[m[1]]) return r.fulfill({ contentType: 'application/javascript', body: readFileSync(join(JUURI, 'node_modules/firebase', m[1])) });
      if (/\.css(\?|$)|fonts\.googleapis\.com/.test(u)) return r.fulfill({ contentType: 'text/css', body: '' });
      if (/\.js(\?|$)/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: '' });
      return r.abort();
    });
    /* aikaleimat sivun sisältä: milloin window._auth (auth käynnistetty) ja milloin vaihe 2 valmis; polling 10 ms jäsennyksestä alkaen */
    await sk.addInitScript(() => { const t0 = performance.now(); window.__t = { auth: null, v2: null, lataa: null }; (function k() { try { if (window.__t.auth === null && window._auth) window.__t.auth = performance.now() - t0; if (window.__t.v2 === null && typeof window.tmVaihe2Valmis === 'function' && window.tmVaihe2Valmis()) window.__t.v2 = performance.now() - t0; if (window.__t.lataa === null && typeof _sc === 'string' && _sc !== 'lataa') window.__t.lataa = performance.now() - t0; } catch (e) {} setTimeout(k, 10); })(); });
    try {
      await p.goto(url + haku, { waitUntil: 'domcontentloaded', timeout: 30000 });   // 'load' odottaa myös dynaamisesti lisätyt vaiheen 2 -skriptit
      await p.waitForFunction(() => typeof _sc === 'string' && _sc !== 'lataa', null, { timeout: 25000 });
      const pin = await p.evaluate(() => ({ sc: _sc, teksti: document.getElementById('phBody').innerText.replace(/\s+/g, ' ').trim(), t: window.__t, v2: typeof window.tmVaihe2Valmis === 'function' ? window.tmVaihe2Valmis() : null, url: typeof _URL === 'object' ? JSON.stringify(_URL) : null }));
      /* B: vaiheen 2 valmistuttua PIN-näkymä piirtyy uudelleen (Tällä viikolla = harjoitelogiikka) → lopullinen teksti verrataan A:han */
      if (!demo) { await p.waitForFunction(() => typeof window.tmVaihe2Valmis !== 'function' || window.tmVaihe2Valmis(), null, { timeout: 25000 }); await p.waitForTimeout(300); }   // demo-ajossa vaihe 2 saa olla kesken
      pin.lopputeksti = await p.evaluate(() => document.getElementById('phBody').innerText.replace(/\s+/g, ' ').trim()); pin.t = await p.evaluate(() => window.__t);
      let tanaan = null;
      if (demo) {
        /* demo-pelaaja → Tänään-render (ei Firestorea): kutsutaan heti PIN-näkymästä, vaihe 2 voi olla kesken */
        const ennen = await p.evaluate(() => ({ valmis: typeof window.tmVaihe2Valmis === 'function' ? window.tmVaihe2Valmis() : true, vahti: typeof idpKypsyysEstetty }));
        await p.evaluate(() => { window.demoKirjaudu('aleksi'); });
        await p.waitForFunction(() => typeof _sc === 'string' && _sc !== 'pin' && _sc !== 'lataa' && document.querySelector('#phBody .scene') && document.getElementById('phBody').innerText.length > 40, null, { timeout: 25000 });
        const heti = await p.evaluate(() => ({ valmis: typeof window.tmVaihe2Valmis === 'function' ? window.tmVaihe2Valmis() : true, vahti: typeof idpKypsyysEstetty, gated: typeof IDP_KYPSYYS_GATED, phv: typeof tmPhvTila, kentta: typeof tmKenttaLippu, teksti: document.getElementById('phBody').innerText.replace(/\s+/g, ' ').trim(), sc: _sc }));
        await p.waitForTimeout(2500); heti.lopputeksti = await p.evaluate(() => document.getElementById('phBody').innerText.replace(/\s+/g, ' ').trim());   // asynkroniset täydennykset ehtineet
        await p.evaluate(() => { window._tab = 'mina'; window.draw(); });   // kylmä avaus → suoraan Polku/Minä-piirto
        const mina = await p.evaluate(() => ({ vahti: typeof idpKypsyysEstetty, teksti: document.getElementById('phBody').innerText.replace(/\s+/g, ' ').trim().slice(0, 400) }));
        tanaan = { ennen, heti, mina, virheV2: await p.evaluate(() => window.TM_VAIHE2_VIRHEET || []) };
      }
      return { virheet, pin, tanaan };
    } finally { await sk.close(); srv.close(); }
  }
  const A = laske(false), B = laske(true);
  it('PIN-näkymä (kylmä avaus): B:n teksti = A:n teksti, samat sivuvirheet; B ei odota vaihetta 2 — auth käynnistyy ennen kuin kirjastot ovat valmiit (viive 1500 ms vaiheen 2 tiedostoille)', async () => {
    const selain = await kaynnista();
    try {
      const a = await aja(selain, A, { viive: 1500 }), b = await aja(selain, B, { viive: 1500 });
      console.log('[B-proto] A t=' + JSON.stringify(a.pin.t) + ' B t=' + JSON.stringify(b.pin.t));
      expect(b.virheet).toEqual(a.virheet); expect(b.pin.sc).toBe(a.pin.sc); expect(b.pin.lopputeksti).toBe(a.pin.lopputeksti); expect(b.pin.teksti.length).toBeGreaterThan(10);   // ensipiirto (B) saa poiketa 'Tällä viikolla' -lohkossa; lopputulos sama
      expect(b.pin.t.auth, 'B: auth käynnistyy ennen vaihetta 2').not.toBeNull(); expect(b.pin.t.v2).not.toBeNull(); expect(b.pin.t.auth).toBeLessThan(b.pin.t.v2 - 800);
      expect(a.pin.t.auth, 'A: auth vasta kun kaikki kirjastot ladattu (viive näkyy)').toBeGreaterThan(1400);
      expect(b.pin.t.auth).toBeLessThan(a.pin.t.auth - 800);   // tämä on prototyypin hypoteesin ydin (paikallinen, viiveistetty — EI A/B-luku)
      console.log('[B-proto] auth-alku A ' + Math.round(a.pin.t.auth) + ' ms · B ' + Math.round(b.pin.t.auth) + ' ms · vaihe 2 valmis B ' + Math.round(b.pin.t.v2) + ' ms · PIN-näkymä A ' + Math.round(a.pin.t.lataa) + ' / B ' + Math.round(b.pin.t.lataa) + ' ms');
    } finally { await selain.close(); }
  }, 180000);
  it('Tänään kesken vaiheen 2: draw() odottaa (ei piirtoa ennen valmistumista), jälkeen sama Tänään-teksti kuin A:ssa; ei uusia sivuvirheitä; kypsyysvahti (tm_idp, tm_phv_tila) ladattu ENNEN ensimmäistä piirtoa ja Polku-piirrossa', async () => {
    const selain = await kaynnista();
    try {
      const a = await aja(selain, A, { demo: true }), b = await aja(selain, B, { viive: 1500, demo: true });
      expect(b.virheet).toEqual(a.virheet); expect(b.tanaan.virheV2).toEqual([]);
      expect(b.tanaan.ennen.valmis, 'demo kutsuttiin kesken vaiheen 2').toBe(false); expect(b.tanaan.ennen.vahti).toBe('undefined');
      expect(b.tanaan.heti).toMatchObject({ valmis: true, vahti: 'function', gated: 'object', phv: 'function' });   // ensimmäinen Tänään-piirto vasta kun vaihe 2 ajettu → vahti aktiivinen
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
});
