/* sv-erä 119 (Seura: Kauden vaihto, PR 1e-B2b; PM 29.12.2026) — 43 riviä (39 uutta, 4 jo kartassa). Code ei kirjoita ruotsia (§0): koodin sv = PM:n palautus (sha c6e6e8d7…3c1da) merkki merkiltä.
   Kohde lib/tm_henkilosto_i18n.js (tmHT); avaimet seura/seura_kauden_vaihto.js:ssä, seura_tuonti.js:ssä ja seura_hallinta.js:ssä lainausmerkeissä. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const teksti = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const P = JSON.parse(teksti('docs/i18n/sv_kaannoserae_119_palautus.json')).osiot, G = JSON.parse(teksti('docs/i18n/sv_kaannoserae_119_gemini.json')).osiot;
const V = require('../scripts/i18n_vie_sv_era119.cjs'), H = require('../lib/tm_henkilosto_i18n.js').TM_HENKILOSTO_I18N.sv;
const C = (() => { const m = require('../lib/tm_i18n_common.js'); return (m.TM_I18N_COMMON || global.TM_I18N_COMMON).sv; })();
const rivit = P.henkilosto_kartta.rivit;
const pm = (s) => (s.match(/\{\w+\}/g) || []).sort().join();

describe('sv-erä 119 — vienti', () => {
  it('palautus = tarkistettu tiedosto (sha); 43 riviä = lähetetty erä; lähetetty sv tyhjä, palautettu täytetty, samat paikkamerkit', () => {
    expect(createHash('sha256').update(teksti('docs/i18n/sv_kaannoserae_119_palautus.json')).digest('hex')).toBe('c6e6e8d735cfb1482de2fa6a2db85ddb7a277a57515b0fdf9ebd47d8d0d3c1da');
    expect(Object.keys(P)).toEqual(['henkilosto_kartta']); expect(Object.keys(rivit)).toHaveLength(43);
    expect(Object.keys(rivit).sort()).toEqual(Object.keys(G.henkilosto_kartta.rivit).sort());
    for (const [k, r] of Object.entries(rivit)) { expect(G.henkilosto_kartta.rivit[k].sv, k).toBe(''); expect(r.fi, k).toBe(k); expect(r.sv.trim(), k).not.toBe(''); expect(pm(r.sv), k).toBe(pm(k)); }
  });
  it('koodin sv = palautus merkki merkiltä (henkilöstökartta), paitsi PM:n ristiriitarivi; yhteinen kartta ei peitä riviä', () => {
    for (const [k, r] of Object.entries(rivit)) { if (V.RISTIRIITA_PM[k]) continue; expect(H[k] === r.sv || C[k] === r.sv, k).toBe(true); }
    for (const k of Object.keys(V.RISTIRIITA_PM)) { expect(H[k], k).toBe('Föreningens lag'); expect(rivit[k].sv).toBe('Klubbens lag'); }   // AVOIN PM:lle: kumpi sv; kartan arvo pysyy kunnes PM päättää
  });
  it('idempotentti: uusintakuiva-ajo ei lisää mitään eikä löydä virheitä; jokainen avain koodissa lainausmerkeissä', () => {
    const t = V.vie({ kirjoita: false });
    expect(t.virheet).toEqual([]); expect(t.lisatty).toBe(0); expect(t.ohitettu).toHaveLength(43); expect(V.KOODISSA).toEqual({});
  });
  it('erä 119 ei ole enää odottavien listalla', () => {
    const rivi = teksti('tools/i18n/sv_kattavuus.mjs').match(/const ODOTTAVAT_ERAT = \[([^\]]*)\];/); expect(rivi).toBeTruthy();
    expect(rivi[1].split(',').map((x) => x.trim())).not.toContain('119');
  });
});
