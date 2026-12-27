/* sv-erä 114 (Pelaaja: uusi jakso; PM 26.12.2026) — 3 rivi. Code ei kirjoita ruotsia (§0): koodin sv = PM:n palautus (sha 0a9b847d…feb0) merkki merkiltä. fi/en/sv kaikki uusia ryhmässä pelaaja (lib/tm_lang*.js). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const teksti = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const P = JSON.parse(teksti('docs/i18n/sv_kaannoserae_114_palautus.json')).osiot, G = JSON.parse(teksti('docs/i18n/sv_kaannoserae_114_gemini.json')).osiot;
const V = require('../scripts/i18n_vie_sv_era114.cjs'), L = require('../lib/tm_lang.js').TM_LANG;
const AVAIMET = ['pelaaja.uusi_jakso_alkaa', 'pelaaja.meista_tyhja', 'pelaaja.sitoumus_uusi_jakso'], rivit = P.tm_lang.rivit;
const hae = (k, p) => p.split('.').reduce((o, x) => (o == null ? undefined : o[x]), L[k]);

describe('sv-erä 114 — vienti', () => {
  it('palautus = tarkistettu tiedosto (sha), identtinen PM:n tiedoston kanssa; 3 riviä = lähetetty erä; lähetetty sv tyhjä, palautettu täytetty', () => {
    expect(createHash('sha256').update(teksti('docs/i18n/sv_kaannoserae_114_palautus.json')).digest('hex')).toBe('0a9b847df36339a3b632f4b7f7341403992bf5b009baa8e72d0008636c50feb0');
    expect(Object.keys(P)).toEqual(['tm_lang']); expect(Object.keys(rivit)).toEqual(AVAIMET); expect(Object.keys(G.tm_lang.rivit)).toEqual(AVAIMET);
    for (const k of AVAIMET) { expect(G.tm_lang.rivit[k].sv, k).toBe(''); expect(rivit[k].fi).toBe(G.tm_lang.rivit[k].fi); expect(rivit[k].en).toBe(G.tm_lang.rivit[k].en); expect(rivit[k].sv.trim().length, k).toBeGreaterThan(0); }
    expect(rivit['pelaaja.sitoumus_uusi_jakso'].sv).toBe('En ny period har börjat. Svara nu för den här perioden.'); expect(rivit['pelaaja.uusi_jakso_alkaa'].sv).toBe('Ny period börjar {pvm}: {aihe}');
  });
  it('koodin fi, en ja sv = palautus merkki merkiltä', () => {
    for (const k of AVAIMET) for (const kieli of ['fi', 'en', 'sv']) expect(hae(kieli, k), kieli + ' ' + k).toBe(rivit[k][kieli]);
  });
  it('idempotentti: uusintakuiva-ajo ei lisää mitään eikä löydä virheitä', () => {
    const t = V.vie({ kirjoita: false }); expect(t.virheet).toEqual([]); expect(t.lisatty).toBe(0); expect(t.ohitettu).toEqual(AVAIMET);
  });
  it('avaimet eivät ole sv-odotuslistalla eikä erä 114 ODOTTAVAT_ERAT-listalla', () => {
    const lista = require('./tm_lang_sv_odotuslista.cjs'); for (const k of AVAIMET) expect(lista).not.toContain(k);
    const rivi = teksti('tools/i18n/sv_kattavuus.mjs').match(/const ODOTTAVAT_ERAT = \[([^\]]*)\];/); expect(rivi).toBeTruthy(); expect(rivi[1].split(',').map((x) => x.trim())).not.toContain('114');
  });
});
