/* vitest setupFile: selaintestit eivät saa riippua ulkoverkon nopeudesta.
   JUURISYY (29.11.2026): sivuapurit (kalenteri_sivu.sivu, master-sivut) jättävät sivulle CDN-skriptit (Firebase, Sentry, Chart.js…) ja Google Fonts -linkin → JOKAINEN page.goto
   haki ne oikeasta verkosta ja Chromen `load` odotti niitä; CI:n verkon pätkiessä goto jäi roikkumaan 25–30 s (k1c_korjaukset, v_koti_b, k35_7b, pelaaja_deploy_muoto).
   Toistui myös --maxWorkers=1:llä → ei rinnakkaisuusvika. Korjaus keskitetysti: jokainen Playwright-konteksti saa OLETUSreitin:
     · CDN-skriptit palvellaan levyvälimuistista (tests/helpers/cdn_valimuisti.mjs; sama sisältö kuin ennen → sivun käytös ennallaan)
     · Firebase-backend ja paikalliset palvelimet (SALLITUT) ohitetaan reitityksellä (route.fallback) → eivät osu estoon
     · kaikki muu http(s) vastataan heti tyhjänä (CSS/fontit/kuvat) — ei odotusta
   Testin oma p.route/context.route ajetaan ENSIN (myöhemmin rekisteröity voittaa) → tynkäävät testit eivät muutu. Ei vaikutusta ilman TM_CHROME_TESTS=1. */
import { createRequire } from 'module';
import { CDN, FONTTI, haeCdn } from './cdn_valimuisti.mjs';
const require = createRequire(import.meta.url);
/* Eksplisiittinen sallittujen lista (backend/emulaattori/staging): ei estetä, vaan reititys jatkuu normaalisti. Lisää tähän jos testi puhuu oikean backendin kanssa. */
export const SALLITUT = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|[a-z0-9-]+\.(firebaseio\.com|cloudfunctions\.net|firebaseapp\.com)|(firestore|identitytoolkit|securetoken|firebasestorage|firebaseappcheck|content-firebaseappcheck|cloudfunctions|storage)\.googleapis\.com|[a-z0-9-]+-[a-z0-9-]+\.a\.run\.app|[a-z0-9-]+\.web\.app)(:\d+)?(\/|$)/;

export async function oletusReitti(kohde) {
  await kohde.route(/^https?:\/\//, async (r) => {
    const u = r.request().url();
    if (SALLITUT.test(u)) return r.fallback();
    if (CDN.test(u) || FONTTI.test(u)) {
      const tyyppi = CDN.test(u) ? 'application/javascript' : (/\/css2?\?/.test(u) ? 'text/css' : 'font/woff2');
      try { return await r.fulfill({ status: 200, contentType: tyyppi, body: await haeCdn(u) }); }
      catch (e) { console.error(e.message); return r.fulfill({ status: 599, contentType: 'application/javascript', body: '/* ' + e.message + ' */' }); }
    }
    if (/\.css(\?|$)|fonts\.googleapis\.com/.test(u)) return r.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (/\.js(\?|$)/.test(u)) return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    return r.fulfill({ status: 204, body: '' });
  });
}

if (process.env.TM_CHROME_TESTS === '1') {
  let pw = null; try { pw = require('playwright-core'); } catch (e) { /* ei asennettu → ei selaintestejä */ }
  const ch = pw && pw.chromium;
  if (ch && !ch.__tmEiVerkkoa) {
    const alku = ch.launch.bind(ch);
    ch.launch = async (opts = {}) => {
      const b = await alku({ ...opts, args: [...(opts.args || []), '--disable-dev-shm-usage'] });
      const nc = b.newContext.bind(b), np = b.newPage.bind(b);
      b.newContext = async (o) => { const c = await nc(o); await oletusReitti(c); return c; };
      b.newPage = async (o) => { const p = await np(o); await oletusReitti(p.context()); return p; };   // newPage luo oman kontekstin
      return b;
    };
    ch.__tmEiVerkkoa = true;
  }
}
