/* sv-erä 111 (Master M2m: kirjautumisen alustus ei latautunut, #1392) — vienti. Code ei kirjoita ruotsia (§0): koodin sv = PM:n palautus (sha 2fc827a2…bf1ff14) merkki merkiltä. master_kartta → lib/tm_master_i18n.js (Masterin masterT). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const teksti = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const OSIO = 'master_kartta';
const P = JSON.parse(teksti('docs/i18n/sv_kaannoserae_111_palautus.json')).osiot, G = JSON.parse(teksti('docs/i18n/sv_kaannoserae_111_gemini.json')).osiot;
const V = require('../scripts/i18n_vie_sv_era111.cjs'), M = require('../lib/tm_master_i18n.js').TM_MASTER_I18N.sv;
describe('sv-erä 111 — vienti', () => {
  it('palautus = tarkistettu tiedosto (sha) = .sv_palautukset-kopio, 1 rivi = lähetetty erä; lähetetty sv tyhjä', () => {
    const sha = createHash('sha256').update(teksti('docs/i18n/sv_kaannoserae_111_palautus.json')).digest('hex');
    expect(sha).toBe('2fc827a287cfef047c2d081022634b0f3f79ee038bb078337495c4a5cbf1ff14');
    expect(Object.keys(P)).toEqual([OSIO]); expect(Object.keys(G)).toEqual([OSIO]);
    const ks = Object.keys(P[OSIO].rivit); expect(ks).toHaveLength(1);
    for (const k of ks) { expect(G[OSIO].rivit[k].sv, k).toBe(''); expect(P[OSIO].rivit[k].fi, k).toBe(G[OSIO].rivit[k].fi); expect(P[OSIO].rivit[k].sv.trim(), k).not.toBe(''); }
  });
  it('koodin sv = palautus merkki merkiltä (Masterin kartta)', () => { for (const [k, r] of Object.entries(P[OSIO].rivit)) expect(M[k], k).toBe(r.sv); });
  it('idempotentti: uusintakuiva-ajo ei lisää mitään eikä löydä virheitä', () => { const t = V.vie({ kirjoita: false }); expect(t.virheet).toEqual([]); expect(t.lisatty).toBe(0); expect(t.ohitettu).toHaveLength(1); });
  it('erä 111 ei ole odottavien listalla', () => {
    const rivi = teksti('tools/i18n/sv_kattavuus.mjs').match(/const ODOTTAVAT_ERAT = \[([^\]]*)\];/); expect(rivi).toBeTruthy(); expect(rivi[1].split(',').map((x) => x.trim())).not.toContain('111');
  });
});
