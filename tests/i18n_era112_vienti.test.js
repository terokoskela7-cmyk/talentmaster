/* sv-erä 112 (Pelaaja erä 1 PR A: uloskirjauksen vahvistusikkuna; PM 25.12.2026) — 1 rivi. Code ei kirjoita ruotsia (§0): koodin sv = PM:n palautus (sha 9a90e512…2f78) merkki merkiltä.
   Kohde lib/tm_lang_sv.js (pelaaja-ryhmä). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const teksti = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const P = JSON.parse(teksti('docs/i18n/sv_kaannoserae_112_palautus.json')).osiot, G = JSON.parse(teksti('docs/i18n/sv_kaannoserae_112_gemini.json')).osiot;
const V = require('../scripts/i18n_vie_sv_era112.cjs'), L = require('../lib/tm_lang.js').TM_LANG;
const AVAIN = 'pelaaja.ulos_vahvistus_otsikko', rivit = P.tm_lang.rivit;
const hae = (k, p) => p.split('.').reduce((o, x) => (o == null ? undefined : o[x]), L[k]);

describe('sv-erä 112 — vienti', () => {
  it('palautus = tarkistettu tiedosto (sha); 1 rivi = lähetetty erä; lähetetty sv tyhjä, palautettu täytetty', () => {
    expect(createHash('sha256').update(teksti('docs/i18n/sv_kaannoserae_112_palautus.json')).digest('hex')).toBe('9a90e5122116ca4e9b55eb76d7212cd0533bcedef229c4f4fb89c5e58c362f78');
    expect(Object.keys(P)).toEqual(['tm_lang']); expect(Object.keys(rivit)).toEqual([AVAIN]); expect(Object.keys(G.tm_lang.rivit)).toEqual([AVAIN]);
    expect(G.tm_lang.rivit[AVAIN].sv).toBe(''); expect(rivit[AVAIN].fi).toBe(G.tm_lang.rivit[AVAIN].fi); expect(rivit[AVAIN].sv).toBe('Vill du logga ut?');
  });
  it('koodin sv = palautus merkki merkiltä; fi vastaa tm_lang.fi:tä', () => {
    expect(hae('sv', AVAIN)).toBe(rivit[AVAIN].sv); expect(hae('fi', AVAIN)).toBe(rivit[AVAIN].fi);
  });
  it('idempotentti: uusintakuiva-ajo ei lisää mitään eikä löydä virheitä', () => {
    const t = V.vie({ kirjoita: false }); expect(t.virheet).toEqual([]); expect(t.lisatty).toBe(0); expect(t.ohitettu).toEqual([AVAIN]);
  });
  it('avain ei ole sv-odotuslistalla eikä erä 112 ODOTTAVAT_ERAT-listalla', () => {
    expect(require('./tm_lang_sv_odotuslista.cjs')).not.toContain(AVAIN);
    const rivi = teksti('tools/i18n/sv_kattavuus.mjs').match(/const ODOTTAVAT_ERAT = \[([^\]]*)\];/); expect(rivi).toBeTruthy(); expect(rivi[1].split(',').map((x) => x.trim())).not.toContain('112');
  });
});
