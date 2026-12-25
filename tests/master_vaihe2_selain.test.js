/* Master · kaksivaiheinen lataus, selain (Playwright + Chrome; chrome-tests-job). Oikea DEPLOY-muoto vaiheistettuna (deployHtml(JUURI, sivu, { vaihe2: true }) = versiotiiviste.laske, oletus) file://-osoitteesta.
   Vaihe 2 -kirjastot pidätetään (route-portti) → todistaa: (1) pääskripti + vaihe 1 latautuvat ja ajavat ILMAN yhtään vaiheen 2 kirjastoa (ei pageerroria; kirjautumisfunktiot elossa) — staattinen analyysi ei seuraa kutsuja kirjastojen sisään
   (tmReflektio.mount → tmAani löytyi vasta tästä); (2) demo-käynnistys (portti `_kaynnistaDemoTila`) odottaa vaihetta 2: ei demoa ennen, vapautuksen jälkeen koko demo-ensirender (_alusta + kaikki näkymät) menee läpi ilman pageerroria
   ja ilman laiskojen ryhmien turhaa latausta ("ReferenceError ennen latausta → varmistaKaikki"). Ei verkko-/Firebase-riippuvuutta (SDK gstatic-verkosta; auth null → kirjautumisnäkymä). */
import { describe, it, expect } from 'vitest';
import { existsSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { deployHtml } from './helpers/deploy_muoto.mjs';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..'), MV2 = require('../scripts/master_vaihe2.js');
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
const onVaihe2 = (u) => { const url = String(u.href || u), m = /\/(lib\/[A-Za-z0-9_.-]+\.js|tm-bus\.js)(\?|$)/.exec(url); return !!m && m[1] !== 'lib/tm_master_sdk.js' && (m[1] === 'tm-bus.js' || MV2.VAIHE1_LIB.indexOf(m[1]) < 0) && url.indexOf(JUURI) >= 0; };   // M2m: SDK-moduuli (type=module) kuuluu vaiheeseen 1
const kaynnista = () => require('playwright-core').chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--allow-file-access-from-files', '--hide-scrollbars'] });
const HYVANLAATUINEN = (e) => /cancelled/.test(e);   // app-check/auth: "Uncaught (in promise) cancelled" = vanha kohina (myös A-muodossa)

async function avaa(selain) {
  const html = deployHtml(JUURI, 'TalentMaster_Master_v16.html', { vaihe2: true }).replace('<head>', '<head><base href="file://' + JUURI + '/">'), polku = join(os.tmpdir(), 'mv2_' + Math.random().toString(36).slice(2) + '.html');
  writeFileSync(polku, html);
  const sk = await selain.newContext({ viewport: { width: 390, height: 800 } }), p = await sk.newPage(), virheet = [], pyynnot = [];
  let vapauta; const portti = new Promise((r) => { vapauta = r; });
  await p.route(onVaihe2, async (r) => { pyynnot.push(r.request().url().replace(/.*\//, '').replace(/\?.*/, '')); await portti; await r.continue(); });
  p.on('pageerror', (e) => { if (!HYVANLAATUINEN(String(e && e.message))) virheet.push(String(e && e.message)); });
  await p.goto('file://' + polku, { waitUntil: 'domcontentloaded' });   // load-tapahtuma odottaisi pidätettyjä dynaamisia skriptejä
  return { sk, p, virheet, pyynnot, vapauta };
}

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('Master kaksivaiheinen lataus (selain, deploy-muoto)', () => {
  it('vaihe 2 pidätetty: pääskripti + vaihe 1 ajavat ilman pageerroria, kirjautumisfunktiot elossa, kirjastoja ei ole; vapautus → tmVaihe2Valmis, kirjastot paikoillaan, ei virheitä', async () => {
    const selain = await kaynnista();
    try {
      const { sk, p, virheet, pyynnot, vapauta } = await avaa(selain); await p.waitForTimeout(2500);
      expect(virheet, 'pääskripti/vaihe 1 ei saa tarvita vaiheen 2 kirjastoja latauksessa (lisää VAIHE1_LIB:iin)').toEqual([]);
      expect(await p.evaluate(() => [typeof setWs, typeof login, typeof loginDemo, typeof kirjauduGooglella, typeof tmVaihe2Lataa, tmVaihe2Valmis(), typeof TM_VIIKKO, typeof TM_KALENTERI_NAKYMA, typeof TM_KOTI_LUVUT, typeof TM_KEHITYSTYOPOYTA, typeof tmReflektio, typeof tmAani])).toEqual(['function', 'function', 'function', 'function', 'function', false, 'undefined', 'undefined', 'undefined', 'object', 'object', 'object']);
      expect(pyynnot.length).toBeGreaterThan(100);   // lataaja hakee vaiheen 2 listan heti pääskriptin jälkeen
      vapauta(); await p.waitForFunction(() => tmVaihe2Valmis(), null, { timeout: 20000 });
      expect(await p.evaluate(() => [typeof TM_VIIKKO, typeof TM_KALENTERI_NAKYMA, typeof TM_KOTI_LUVUT, typeof tmPaivaIso, typeof TMBus, window.TM_VAIHE2_VIRHEET])).toEqual(['object', 'object', 'object', 'function', 'object', []]);
      await p.waitForTimeout(500); expect(virheet).toEqual([]);
      await sk.close();
    } finally { await selain.close(); }
  }, 120000);
  it('demo-käynnistyksen portti: _kaynnistaDemoTila odottaa vaihetta 2 (ei demotilaa ennen), vapautuksen jälkeen demo piirtyy kokonaan ilman pageerroria; laiskoja ryhmiä ei ladata turhaan', async () => {
    const selain = await kaynnista();
    try {
      const { sk, p, virheet, vapauta } = await avaa(selain); await p.waitForTimeout(1500);
      const laiskat = []; p.on('request', (r) => { const m = /\/(lib\/tm_(?:eerikkila_normit|teknistaktiset|kehityskaari)\.js|harjoitelogiikka_v4\.js)/.exec(r.url()); if (m) laiskat.push(m[1]); });
      await p.evaluate(() => { _kaynnistaDemoTila(); });   // sama kutsu kuin auth-kuuntelijan anonyymi-haara / loginDemo
      await p.waitForTimeout(800);
      expect(await p.evaluate(() => [_demo, tmVaihe2Valmis()])).toEqual([false, false]);   // portti pitää: demotila ei käynnisty (_demo asetetaan vasta vartijan jälkeen)
      vapauta(); await p.waitForFunction(() => _demo === true && typeof _ws === 'string', null, { timeout: 30000 }); await p.waitForTimeout(1500);
      expect(virheet, 'demo-ensirender vaiheistetussa muodossa').toEqual([]);
      expect(await p.evaluate(() => document.getElementById('sDash') && !document.getElementById('sDash').classList.contains('hidden'))).toBe(true);
      expect(laiskat, 'avaus (Koti) ei saa ladata laiskoja ryhmiä (ReferenceError-itseparannus = puuttuva vaiheen 2 lib)').toEqual([]);
      await sk.close();
    } finally { await selain.close(); }
  }, 120000);
});
