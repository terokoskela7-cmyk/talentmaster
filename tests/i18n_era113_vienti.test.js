/* sv-erä 113 (päivän treeni jakson aiheesta, #1403) — vienti. Code ei kirjoita ruotsia (§0): koodin sv = PM:n palautus (sha 01d12247…1b00) merkki merkiltä. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const teksti = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const P = JSON.parse(teksti('docs/i18n/sv_kaannoserae_113_palautus.json')).osiot, G = JSON.parse(teksti('docs/i18n/sv_kaannoserae_113_gemini.json')).osiot;
const V = require('../scripts/i18n_vie_sv_era113.cjs'), H = require('../harjoitelogiikka_v4.js').HARJOITE_I18N.sv;
const LIB = require('../lib/tm_lib_i18n.js').TM_LIB_I18N.sv, MA = require('../lib/tm_master_i18n.js').TM_MASTER_I18N.sv;
const KORVATTU_118 = ['pankki.syottohaaste_13_15'];   // erä 118 (C1) korvasi tämän fi-tekstin (vk1/aiempaan viittaava vertailu pois) — sv elää uudella avaimella
describe('sv-erä 113 — vienti', () => {
  it('palautus = tarkistettu tiedosto (sha) = .sv_palautukset-kopio; 25 riviä = lähetetty erä; lähetetty sv tyhjä', () => {
    expect(createHash('sha256').update(teksti('docs/i18n/sv_kaannoserae_113_palautus.json')).digest('hex')).toBe('01d1224795d5b9000aa52942ca7118ed757f8d475b8d80fd9cc3a15f06f51b00');
    expect(Object.keys(P)).toEqual(['lib.tm_kt_polku', 'masterT', 'aiheen_treenit']);
    let n = 0; for (const o of Object.keys(P)) { expect(Object.keys(G[o].rivit)).toEqual(Object.keys(P[o].rivit)); for (const [k, r] of Object.entries(P[o].rivit)) { n++; expect(G[o].rivit[k].sv, k).toBe(''); expect(G[o].rivit[k].fi, k).toBe(r.fi); expect(r.sv.trim(), k).not.toBe(''); } }
    expect(n).toBe(25);
    try { expect(teksti('.sv_palautukset/sv_kaannoserae_113_palautus.json')).toBe(teksti('docs/i18n/sv_kaannoserae_113_palautus.json')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  });
  it('koodin sv = palautus merkki merkiltä (lib, Masterin kartta, harjoitesisältö)', () => {
    for (const [k, r] of Object.entries(P['lib.tm_kt_polku'].rivit)) expect(LIB[k], k).toBe(r.sv);
    for (const [k, r] of Object.entries(P.masterT.rivit)) expect(MA[k], k).toBe(r.sv);
    for (const [k, r] of Object.entries(P.aiheen_treenit.rivit)) if (!KORVATTU_118.includes(k)) expect((k.startsWith('pankki.') ? H.sisalto : H.aihe)[r.fi], k).toBe(r.sv);
  });
  it('idempotentti: uusintakuiva-ajo ei lisää mitään eikä löydä virheitä', () => { const t = V.vie({ kirjoita: false }); expect(t.virheet.filter((v) => !KORVATTU_118.some((k) => v.startsWith(k + ':')))).toEqual([]); expect(t.lisatty).toBe(0); expect(t.ohitettu).toHaveLength(25 - KORVATTU_118.length); });
  it('erä 113 ei ole odottavien listalla eikä lib-sv:n odotuslistalla; sv-läpiajon baselinessa ei erän rivejä', () => {
    const rivi = teksti('tools/i18n/sv_kattavuus.mjs').match(/const ODOTTAVAT_ERAT = \[([^\]]*)\];/); expect(rivi).toBeTruthy(); expect(rivi[1].split(',').map((x) => x.trim())).not.toContain('113');
    expect(teksti('tests/i18n_sv_era_lib.test.js')).not.toMatch(/ktp_omat_lahde_(aihe|testi)/);
    const b = JSON.parse(teksti('tools/i18n/sv_lapiajo_baseline.json')).tekstit; expect(b).not.toContain('jakson aiheesta'); expect(b).not.toContain('testituloksen mukaan');
  });
});
