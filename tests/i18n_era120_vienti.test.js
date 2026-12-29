/* sv-erä 120 (PR 1f, #1425: muokkausoikeuden selite + Viimeksi muutti) — vienti. Code ei kirjoita ruotsia (§0): koodin sv = PM:n palautus (sha c478f1f4…efad9) merkki merkiltä. master_kalenteri → lib/tm_master_i18n.js (Masterin masterT). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const teksti = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const OSIO = 'master_kalenteri';
const P = JSON.parse(teksti('docs/i18n/sv_kaannoserae_120_palautus.json')).osiot, G = JSON.parse(teksti('docs/i18n/sv_kaannoserae_120_gemini.json')).osiot;
const V = require('../scripts/i18n_vie_sv_era120.cjs'), M = require('../lib/tm_master_i18n.js').TM_MASTER_I18N.sv;
describe('sv-erä 120 — vienti', () => {
  it('palautus = tarkistettu tiedosto (sha) , 2 riviä = lähetetty erä; lähetetty sv tyhjä', () => {
    const sha = createHash('sha256').update(teksti('docs/i18n/sv_kaannoserae_120_palautus.json')).digest('hex');
    expect(sha).toBe('c478f1f43e8e0e47a976c1695110933c9ca250107fca82e08fe5be6979aefad9');
    expect(Object.keys(P)).toEqual([OSIO]); expect(Object.keys(G)).toEqual([OSIO]);
    const ks = Object.keys(P[OSIO].rivit); expect(ks).toHaveLength(2);
    for (const k of ks) { expect(G[OSIO].rivit[k].sv, k).toBe(''); expect(P[OSIO].rivit[k].fi, k).toBe(G[OSIO].rivit[k].fi); expect(P[OSIO].rivit[k].sv.trim(), k).not.toBe(''); }
  });
  it('koodin sv = palautus merkki merkiltä (Masterin kartta)', () => { for (const [k, r] of Object.entries(P[OSIO].rivit)) expect(M[k], k).toBe(r.sv); });
  it('idempotentti: uusintakuiva-ajo ei lisää mitään eikä löydä virheitä', () => { const t = V.vie({ kirjoita: false }); expect(t.virheet).toEqual([]); expect(t.lisatty).toBe(0); expect(t.ohitettu).toHaveLength(2); });
  it('erä 120 ei ole odottavien listalla', () => {
    const rivi = teksti('tools/i18n/sv_kattavuus.mjs').match(/const ODOTTAVAT_ERAT = \[([^\]]*)\];/); expect(rivi).toBeTruthy(); expect(rivi[1].split(',').map((x) => x.trim())).not.toContain('120');
  });
});
