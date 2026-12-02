/* sv-erä 109 (Pelaaja K2: taustalatauksen virhetoast, #1369; PM 2.12.2026) — 1 rivi. Code ei kirjoita ruotsia (§0): koodin sv = PM:n palautus (sha 795bc8b4…ce6b) merkki merkiltä.
   Kohde lib/tm_lang_sv.js (pelaaja-ryhmä). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const teksti = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const P = JSON.parse(teksti('docs/i18n/sv_kaannoserae_109_palautus.json')).osiot, G = JSON.parse(teksti('docs/i18n/sv_kaannoserae_109_gemini.json')).osiot;
const V = require('../scripts/i18n_vie_sv_era109.cjs'), L = require('../lib/tm_lang.js').TM_LANG;
const AVAIN = 'pelaaja.idp_moduuli_lataus_epaonnistui', rivit = P.tm_lang.rivit;
const hae = (k, p) => p.split('.').reduce((o, x) => (o == null ? undefined : o[x]), L[k]);

describe('sv-erä 109 — vienti', () => {
  it('palautus = tarkistettu tiedosto (sha); 1 rivi = lähetetty erä; lähetetty sv tyhjä, palautettu täytetty', () => {
    expect(createHash('sha256').update(teksti('docs/i18n/sv_kaannoserae_109_palautus.json')).digest('hex')).toBe('795bc8b4da602510352e4648edeb89196e467f55e674223b0d6071069ae5ce6b');
    expect(Object.keys(P)).toEqual(['tm_lang']); expect(Object.keys(rivit)).toEqual([AVAIN]); expect(Object.keys(G.tm_lang.rivit)).toEqual([AVAIN]);
    expect(G.tm_lang.rivit[AVAIN].sv).toBe(''); expect(rivit[AVAIN].fi).toBe(G.tm_lang.rivit[AVAIN].fi); expect(rivit[AVAIN].sv).toBe('Det gick inte att ladda – kontrollera nätverksanslutningen och försök igen.');
  });
  it('koodin sv = palautus merkki merkiltä; fi vastaa tm_lang.fi:tä', () => {
    expect(hae('sv', AVAIN)).toBe(rivit[AVAIN].sv); expect(hae('fi', AVAIN)).toBe(rivit[AVAIN].fi);
  });
  it('idempotentti: uusintakuiva-ajo ei lisää mitään eikä löydä virheitä', () => {
    const t = V.vie({ kirjoita: false }); expect(t.virheet).toEqual([]); expect(t.lisatty).toBe(0); expect(t.ohitettu).toEqual([AVAIN]);
  });
  it('avain ei ole sv-odotuslistalla eikä erä 109 ODOTTAVAT_ERAT-listalla', () => {
    expect(require('./tm_lang_sv_odotuslista.cjs')).not.toContain(AVAIN);
    const rivi = teksti('tools/i18n/sv_kattavuus.mjs').match(/const ODOTTAVAT_ERAT = \[([^\]]*)\];/); expect(rivi).toBeTruthy(); expect(rivi[1].split(',').map((x) => x.trim())).not.toContain('109');
  });
});
