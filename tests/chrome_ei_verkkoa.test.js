/* Vartija: selaintestien setup estää ulkoverkon (ks. tests/helpers/chrome_ei_verkkoa.mjs). Ajetaan vain TM_CHROME_TESTS=1 (kuten muut selaintestit). */
import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createRequire } from 'module';
import { CHROME_KAYTOSSA } from './helpers/chrome_ajo.mjs';
import { CDN, FONTTI } from './helpers/cdn_valimuisti.mjs';
const require = createRequire(import.meta.url);
describe('selainten ulkoverkkoesto', () => {
  it('vitest.config.js lataa setup-tiedoston', () => {
    expect(readFileSync(join(__dirname, '../vitest.config.js'), 'utf8')).toContain('tests/helpers/chrome_ei_verkkoa.mjs');
  });
  it('CDN-esitäyttölista: vain tunnistettuja CDN/fontti-URL:eja, ei tuplia; Masterin kiinteät CDN-skriptit ovat listalla', () => {
    const lista = readFileSync(join(__dirname, '../.github/cdn_valimuisti.txt'), 'utf8').split('\n').map((r) => r.trim()).filter((r) => r && !r.startsWith('#'));
    expect(lista.filter((u) => !CDN.test(u) && !FONTTI.test(u))).toEqual([]);
    expect(new Set(lista).size).toBe(lista.length);
    const master = readFileSync(join(__dirname, '../TalentMaster_Master_v16.html'), 'utf8');
    const kiinteat = [...master.matchAll(/<(?:script|link)[^>]+(?:src|href)="(https:[^"]+)"/g)].map((m) => m[1]).filter((u) => CDN.test(u) || FONTTI.test(u));
    expect(kiinteat.length).toBeGreaterThanOrEqual(2);   // M2m (23.12.2026): Firebase-SDK ei enää gstaticista (6 compat-tagia pois) → Sentry + fonttiCSS jäljellä
    expect(kiinteat.filter((u) => !lista.includes(u.replace(/&amp;/g, '&')))).toEqual([]);
  });
  it.skipIf(!CHROME_KAYTOSSA)('ulkoinen (reitittymätön) tyylitiedosto ei pidä load-tapahtumaa auki', async () => {
    const { chromium } = require('playwright-core');
    const { CHROME } = await import('./helpers/chrome_ajo.mjs');
    const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--allow-file-access-from-files'] });
    try {
      const f = join(mkdtempSync(join(tmpdir(), 'tm-ev-')), 's.html');
      writeFileSync(f, '<html><head><link rel="stylesheet" href="http://10.255.255.1/x.css"><script src="http://10.255.255.1/y.js"></script><link rel="stylesheet" href="https://ei-ole.example/y.css"></head><body>ok</body></html>');
      const p = await (await b.newContext()).newPage(), t = Date.now();
      await p.goto('file://' + f, { timeout: 8000 });
      expect(Date.now() - t).toBeLessThan(6000);
    } finally { await b.close(); }
  }, 20000);
});
