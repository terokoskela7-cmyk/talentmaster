/* Suostumuslomake + tietosuoja.html · SELAIN 390 px (brief SUOSTUMUS_SELOSTE 25.12.2026; chrome-tests-job).
   (1) tietosuoja.html aukeaa lomakkeelta UUTEEN välilehteen (rel=noopener) → täytetyt lomakekentät säilyvät alkuperäisessä välilehdessä; linkki on sekä c2-kohdassa että tietosuojaikkunan "Koko tietosuojaseloste" -rivillä.
   (2) linkki seuraa kieltä (sv → #sv, fi/en → #fi); sivu näyttää vain valitun kielen; ei skriptejä, ei evästeitä, ei verkkopyyntöjä muualle kuin omiin tiedostoihin.
   (3) kolmella kielellä uusi sijaintiteksti, "europe-west1" ei näy perheelle (ikkuna), rekisterinpitäjä TalentMasterID Oy.
   Firebase/Sentry/CDN tynkätty tyhjäksi (lomake ei tarvitse backendia näihin väitteisiin). Ei kirjoituksia. */
import { describe, it, expect } from 'vitest';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
const FORM = pathToFileURL(join(JUURI, 'TalentMaster_Rekisterointi_Suostumus.html')).href;
const kaynnista = () => require('playwright-core').chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--hide-scrollbars', '--allow-file-access-from-files'] });

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('Suostumuslomake → tietosuoja.html (390 px)', () => {
  it('täytetyt kentät säilyvät kun seloste avataan; seloste uudessa välilehdessä oikealla kielellä; ei skriptejä/evästeitä; teksti 3 kielellä', async () => {
    const selain = await kaynnista();
    try {
      const sk = await selain.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' }), ulkoiset = [];
      await sk.route(/^https?:\/\//, (r) => { ulkoiset.push(r.request().url()); return /\.css|fonts\./.test(r.request().url()) ? r.fulfill({ contentType: 'text/css', body: '' }) : r.fulfill({ contentType: 'application/javascript', body: '' }); });
      const p = await sk.newPage();
      await p.goto(FORM + '?seura=kpv', { waitUntil: 'load' });
      await p.waitForFunction(() => typeof showPrivacy === 'function' && typeof tmAsetaKieli === 'function');
      /* täytä kentät */
      await p.evaluate(() => { document.getElementById('i_etu').value = 'Testi'; document.getElementById('i_suku').value = 'Lapsi'; });
      const arvot = () => p.evaluate(() => [document.getElementById('i_etu').value, document.getElementById('i_suku').value]);
      /* c2-linkki + ikkuna: kaksi linkkiä, molemmat tietosuoja.html */
      await p.evaluate(() => showPrivacy());
      expect(await p.evaluate(() => [...document.querySelectorAll('a.tslinkki')].map((a) => a.getAttribute('href') + '|' + a.target + '|' + a.rel)), 'c2 + ikkuna').toEqual(['tietosuoja.html#fi|_blank|noopener', 'tietosuoja.html#fi|_blank|noopener']);
      const ikkuna = await p.evaluate(() => document.getElementById('pmodal').innerText);
      expect(ikkuna).toContain('TalentMasterID Oy, Y-tunnus 3616734-7'); expect(ikkuna).not.toContain('europe-west1'); expect(ikkuna).not.toContain('Tero Koskela');
      expect(ikkuna).toContain('Yhdysvalloissa (Google Firebase Authentication)');
      /* klikkaa ikkunan riviltä → uusi välilehti, lomake ennallaan */
      const [uusi] = await Promise.all([sk.waitForEvent('page'), p.locator('#pmodal a.tslinkki').click()]);
      await uusi.waitForLoadState('load');
      expect(new URL(uusi.url()).pathname.endsWith('/tietosuoja.html') && new URL(uusi.url()).hash).toBe('#fi');
      expect(await arvot(), 'täytetyt kentät säilyvät').toEqual(['Testi', 'Lapsi']);
      expect(await p.url(), 'alkuperäinen välilehti ei navigoinut').toContain('TalentMaster_Rekisterointi_Suostumus.html');
      expect(await uusi.evaluate(() => [document.querySelectorAll('script').length, document.cookie, document.querySelector('#fi h1').innerText, getComputedStyle(document.getElementById('sv')).display])).toEqual([0, '', 'Liite 1 – Tietosuojaseloste', 'none']);
      expect(await uusi.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'ei vaakavieritystä 390 px').toBe(true);
      await uusi.close();
      /* sv: linkki seuraa kieltä, sivu näyttää ruotsin */
      await p.evaluate(() => _rekVaihdaKieli('sv'));
      expect(await p.evaluate(() => [...document.querySelectorAll('a.tslinkki')].map((a) => a.getAttribute('href')))).toEqual(['tietosuoja.html#sv', 'tietosuoja.html#sv']);
      const svIkkuna = await p.evaluate(() => document.getElementById('pmodal').innerText);
      expect(svIkkuna).toContain('TalentMasterID Oy, FO-nummer 3616734-7'); expect(svIkkuna).toContain('behandlas i USA (Google Firebase Authentication)'); expect(svIkkuna).not.toContain('europe-west1');
      const [sv] = await Promise.all([sk.waitForEvent('page'), p.locator('#pmodal a.tslinkki').click()]);
      await sv.waitForLoadState('load');
      expect(await sv.evaluate(() => [location.hash, getComputedStyle(document.getElementById('fi')).display, getComputedStyle(document.getElementById('sv')).display, document.querySelector('#sv h1').innerText])).toEqual(['#sv', 'none', 'block', 'Bilaga 1 – Dataskyddsbeskrivning']);
      expect(await arvot()).toEqual(['Testi', 'Lapsi']);
      await sv.close();
      /* en: seloste on fi + sv → linkki #fi; ikkuna englanniksi */
      await p.evaluate(() => _rekVaihdaKieli('en'));
      expect(await p.evaluate(() => document.querySelector('a.tslinkki').getAttribute('href'))).toBe('tietosuoja.html#fi');
      const enIkkuna = await p.evaluate(() => document.getElementById('pmodal').innerText);
      expect(enIkkuna).toContain('TalentMasterID Oy, Business ID 3616734-7'); expect(enIkkuna).toContain('processed in the United States (Google Firebase Authentication)'); expect(enIkkuna).not.toContain('europe-west1');
      expect(ulkoiset.filter((u) => /tietosuoja\.html/.test(u)), 'tietosuoja.html ladataan omana tiedostona (file://), ei verkosta').toEqual([]);
      await sk.close();
    } finally { await selain.close(); }
  }, 90000);
});
