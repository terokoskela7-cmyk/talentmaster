/* CDN-välimuisti selaintesteille (ei riipu verkon nopeudesta). Käyttö: setup (chrome_ei_verkkoa.mjs) palvelee CDN-URL:t levyltä; CI esitäyttää välimuistin
   (node tests/helpers/cdn_valimuisti.mjs, lista .github/cdn_valimuisti.txt) ja kaatuu selkeästi "CDN-välimuisti: …" jos haku epäonnistuu 3 yrityksellä. */
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, appendFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
export const CDN = /^https:\/\/(www\.gstatic\.com\/firebasejs\/|browser\.sentry-cdn\.com\/|cdnjs\.cloudflare\.com\/ajax\/libs\/|unpkg\.com\/|cdn\.jsdelivr\.net\/npm\/)[^?#]+\.js(\?[^#]*)?$|^https:\/\/www\.google\.com\/recaptcha\/enterprise\.js(\?[^#]*)?$/;
/* Fontit: Google Fonts -CSS (palvellaan Chrome-UA:lla → woff2) + fonttitiedostot. Ilman niitä asettelu eroaa (v_koti_b "inbox") → palvellaan välimuistista, ei tyhjänä. */
export const FONTTI = /^https:\/\/(fonts\.googleapis\.com\/css2?\?|fonts\.gstatic\.com\/s\/)/;
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
export const HAKEMISTO = process.env.TM_CDN_VALIMUISTI || join(tmpdir(), 'tm-cdn-valimuisti');
export const polku = (url) => join(HAKEMISTO, url.replace(/[^a-zA-Z0-9.]/g, '_'));
const muistissa = new Map();
export function haeCdn(url) {
  if (muistissa.has(url)) return muistissa.get(url);
  const lupaus = (async () => {
    const t = polku(url);
    if (existsSync(t)) return readFileSync(t);
    if (process.env.TM_CDN_LOKI) appendFileSync(process.env.TM_CDN_LOKI, url + '\n');
    let virhe;
    for (let k = 1; k <= 3; k++) {
      try {
        const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const b = Buffer.from(await r.arrayBuffer()); if (!b.length) throw new Error('tyhjä vastaus');
        mkdirSync(HAKEMISTO, { recursive: true });
        const tmp = t + '.' + process.pid + '.tmp'; writeFileSync(tmp, b); renameSync(tmp, t);   // atominen (rinnakkaiset workerit)
        return b;
      } catch (e) { virhe = e; if (k < 3) await new Promise((r) => setTimeout(r, 1000 * k)); }
    }
    throw new Error('CDN-välimuisti: ' + url + ' ei haettavissa 3 yrityksellä (' + virhe + ')');
  })();
  muistissa.set(url, lupaus); lupaus.catch(() => muistissa.delete(url));
  return lupaus;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {   // esitäyttö: node tests/helpers/cdn_valimuisti.mjs
  const lista = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../.github/cdn_valimuisti.txt'), 'utf8').split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
  try {
    await Promise.all(lista.map(haeCdn));
    for (const u of lista.filter((x) => /fonts\.googleapis\.com/.test(x))) {   // fonttitiedostot CSS:n sisältä
      const fontit = [...(await haeCdn(u)).toString('utf8').matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map((m) => m[1]);
      await Promise.all(fontit.map(haeCdn));
    } console.log('CDN-välimuisti valmis: ' + lista.length + ' tiedostoa → ' + HAKEMISTO); }
  catch (e) { console.error(e.message); process.exit(1); }
}
