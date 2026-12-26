/* PELAAJA ERÄ 1 · kohta 9 (PM 26.12.2026, CODE_BRIEF_PELAAJA_SEURAN_NIMI): seuran nimi Minä → profiilissa ja kortissa.
   Palvelin palauttaa `seuraNimi` (functions/pelaajakirjautuminen.js) → laite tallentaa avaimella tm_seura_nimi_<seuraId>. Puuttuu → rivi/kohta pois, tunnistetta ei näytetä. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
import { ALEX } from '../tools/i18n/sv_fixtuuri.mjs';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIVU = join(JUURI, 'TalentMaster_Pelaaja_v7.html');
const N = require('../lib/tm_p7_nakyma.js');

const muisti = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, _m: m }; };

describe('seuran nimi · lib', () => {
  it('tallennus avaimella tm_seura_nimi_<seuraId>; luku vain saman seuran avaimesta', () => {
    const s = muisti();
    expect(N.tallennaSeuraNimi(s, 'kpv', ' KPV ')).toBe(true);
    expect(Object.keys(s._m)).toEqual(['tm_seura_nimi_kpv']);
    expect(N.seuraNimi(s, 'kpv')).toBe('KPV');
    expect(N.seuraNimi(s, 'muu')).toBe('');   // toisen seuran nimi ei vuoda
  });
  it('nimi puuttuu → tyhjä (ei tunnistetta); null tyhjentää vanhan; HTML escapataan', () => {
    const s = muisti();
    expect(N.seuraNimi(s, 'kpv')).toBe('');
    N.tallennaSeuraNimi(s, 'kpv', 'Vanha'); N.tallennaSeuraNimi(s, 'kpv', null); expect(N.seuraNimi(s, 'kpv')).toBe('');
    
    N.tallennaSeuraNimi(s, 'kpv', '<b>"A&B"</b>'); expect(N.seuraNimi(s, 'kpv')).toBe('&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;');
    expect(N.seuraNimi(null, 'kpv')).toBe(''); expect(N.seuraNimi(s, null)).toBe('');
  });
  it('lyhyet oikeat nimet näkyvät sellaisenaan (KPV, EIF, GrIFK, VIFK) — ei vertailua tunnisteeseen', () => {
    for (const [id, nimi] of [['kpv', 'KPV'], ['eif', 'EIF'], ['grifk', 'GrIFK'], ['vifk', 'VIFK']]) {
      const s = muisti(); N.tallennaSeuraNimi(s, id, nimi); expect(N.seuraNimi(s, id)).toBe(nimi);
    }
  });
  it('uloskirjaus poistaa nimi-avaimen kuten muut pelaajan tiedot, säilyttää tunnuksen', () => {
    const p = N.ulosPoistettavat(['tm_seura_nimi_kpv', 'tm_pelaaja_tunnus', 'tm_kieli']);
    expect(p).toEqual(['tm_seura_nimi_kpv']);
  });
  it('vanha palvelin (ei seuraNimi-kenttää): undefined ei tallennu eikä riko', () => {
    const s = muisti(); expect(N.tallennaSeuraNimi(s, 'kpv', undefined)).toBe(false); expect(N.seuraNimi(s, 'kpv')).toBe('');
  });
});

describe('seuran nimi · kytkentä kirjautumiseen', () => {
  it('_kirjaudu tallentaa palvelimen seuraNimi-kentän (vanha palvelin: kenttä puuttuu → ei tallenneta)', async () => {
    const { readFileSync } = await import('fs');
    expect(readFileSync(SIVU, 'utf8')).toMatch(/_kirjaudu[\s\S]*TM_P7_NAKYMA\.tallennaSeuraNimi\(localStorage, d\.seuraId, d\.seuraNimi\)/);
  });
});

describe.skipIf(!CHROME_KAYTOSSA)('seuran nimi · selain', () => {
  let selain;
  beforeAll(async () => { selain = await kaynnistaSelain(); }, 60000);
  afterAll(async () => { if (selain) await selain.close(); });
  const avaa = async (pel) => {
    const a = await avaaSivu(selain, { tiedosto: SIVU }, { viewport: { width: 393, height: 852 }, odota: () => typeof draw === 'function' && typeof rMinaProfiili === 'function' && !!window.TM_P7_NAKYMA });
    await a.p.evaluate((x) => { localStorage.setItem('tm_pelaaja_tervetullut_' + x.id, '1'); _isDemoUser = false; _pelaaja = x; window._seuraId = x.seuraId; }, Object.assign({ id: 'x1' }, ALEX, pel || {}));
    return a;
  };
  const profiili = (p) => p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = rMinaProfiili(); return { teksti: d.textContent, seuraSolu: /SEURA/i.test(d.textContent) }; });

  it('nimi näkyy profiilissa (chip + Seura-solu); tunnusta (isoilla) ei näytetä', async () => {
    const { p, sulje } = await avaa();
    await p.evaluate((id) => localStorage.setItem('tm_seura_nimi_' + id, 'Testiseura Oy'), ALEX.seuraId);
    const m = await profiili(p);
    expect(m.teksti).toContain('Testiseura Oy'); expect(m.teksti).not.toContain(ALEX.seuraId.toUpperCase());
    await sulje();
  }, 60000);

  it('KPV / EIF / GrIFK / VIFK näkyvät profiilissa ja kortissa sellaisenaan', async () => {
    for (const [id, nimi] of [['kpv', 'KPV'], ['eif', 'EIF'], ['grifk', 'GrIFK'], ['vifk', 'VIFK']]) {
      const { p, sulje } = await avaa({ seuraId: id });
      await p.evaluate(([i, n]) => localStorage.setItem('tm_seura_nimi_' + i, n), [id, nimi]);
      const m = await p.evaluate(async () => { const d = document.createElement('div'); d.innerHTML = rMinaProfiili(); const sol = [...d.querySelectorAll('div')].filter((e) => /^seura$/i.test(e.textContent.trim())).length; naytaFcOverlay(); await new Promise((r) => setTimeout(r, 400)); return { prof: d.textContent, kortti: document.body.textContent, sol }; });
      expect(m.prof).toContain(nimi); expect(m.sol).toBeGreaterThan(0); expect(m.kortti).toContain(nimi);
      await sulje();
    }
  }, 120000);

  it('nimi puuttuu → profiilin 2×2-ruudukossa 3 solua, viimeinen koko leveydelle (ei aukkoa)', async () => {
    const { p, sulje } = await avaa();
    await p.evaluate(() => Object.keys(localStorage).filter((k) => /^tm_seura_nimi_/.test(k)).forEach((k) => localStorage.removeItem(k)));
    const m = await p.evaluate(() => { const d = document.createElement('div'); d.style.width = '393px'; d.innerHTML = rMinaProfiili(); document.body.appendChild(d); const g = [...d.querySelectorAll('div')].find((e) => e.style.display === 'grid' && e.style.gridTemplateColumns === '1fr 1fr'); const k = [...g.children]; const gr = g.getBoundingClientRect(), la = k[k.length - 1].getBoundingClientRect(); const r = { n: k.length, leveys: Math.round(la.width), koko: Math.round(gr.width) }; d.remove(); return r; });
    expect(m.n).toBe(3); expect(m.leveys).toBe(m.koko);
    await sulje();
  }, 60000);

  it('nimi puuttuu → Seura-solu ja chip jäävät pois, tunnistetta ei näytetä', async () => {
    const { p, sulje } = await avaa();
    await p.evaluate(() => Object.keys(localStorage).filter((k) => /^tm_seura_nimi_/.test(k)).forEach((k) => localStorage.removeItem(k)));
    const m = await profiili(p);
    expect(m.teksti).not.toContain(ALEX.seuraId.toUpperCase()); expect(m.teksti).not.toContain('undefined');
    expect(m.seuraSolu).toBe(false);
    await sulje();
  }, 60000);

  it('toinen pelaaja eri seurasta samalla laitteella: näkyy vain oman seuran nimi', async () => {
    const { p, sulje } = await avaa({ seuraId: 'toinenseura' });
    await p.evaluate((id) => localStorage.setItem('tm_seura_nimi_' + id, 'Ensimmäisen seuran nimi'), ALEX.seuraId);
    const m = await profiili(p);
    expect(m.teksti).not.toContain('Ensimmäisen seuran nimi'); expect(m.teksti).not.toContain('TOINENSEURA');
    await sulje();
  }, 60000);

  it('kortti (naytaFcOverlay): nimi näkyy; puuttuessa ei tunnistetta', async () => {
    const { p, sulje } = await avaa();
    const lue = () => p.evaluate(async () => { try { naytaFcOverlay(); } catch (e) { return 'VIRHE ' + e.message; } await new Promise((r) => setTimeout(r, 300)); const t = document.body.textContent; document.querySelectorAll('.fc-overlay,#fcOverlay,[id^="fcOv"]').forEach((e) => e.remove()); return t; });
    await p.evaluate((id) => localStorage.setItem('tm_seura_nimi_' + id, 'Testiseura Oy'), ALEX.seuraId);
    const a = await lue(); expect(a).not.toMatch(/^VIRHE/); expect(a).toContain('Testiseura Oy');
    await p.evaluate(() => Object.keys(localStorage).filter((k) => /^tm_seura_nimi_/.test(k)).forEach((k) => localStorage.removeItem(k)));
    const b = await lue(); expect(b).not.toMatch(/^VIRHE/); expect(b).not.toContain(ALEX.seuraId.toUpperCase());
    await sulje();
  }, 60000);

  it('kirjauduUlos poistaa nimi-avaimen, säilyttää tunnuksen', async () => {
    const { p, sulje } = await avaa();
    const r = await p.evaluate(async (id) => { localStorage.setItem('tm_seura_nimi_' + id, 'Testiseura Oy'); localStorage.setItem('tm_pelaaja_tunnus', '12345678'); await kirjauduUlos(); return { nimi: localStorage.getItem('tm_seura_nimi_' + id), tunnus: localStorage.getItem('tm_pelaaja_tunnus') }; }, ALEX.seuraId);
    expect(r.nimi).toBeNull(); expect(r.tunnus).toBe('12345678');
    await sulje();
  }, 60000);
});
