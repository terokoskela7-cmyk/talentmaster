/* PR 1d-0 · j_p7 (Boksin puolustaminen ja maalin suojaaminen): PM:n sv-palautus (docs/sv_j_p7_palautus.json, 30.12.2026) on viety merkki merkiltä
   sidecariin (lib/tm_teknistaktiset_sv.js) ja MASTER-tiedostoon; fi-sisältö = OMA_VERSIO-md → generoitu lib. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const require = createRequire(import.meta.url);
const PAL = JSON.parse(readFileSync(new URL('../docs/sv_j_p7_palautus.json', import.meta.url), 'utf8')).rivit;
const { TM_TT_SV } = require('../lib/tm_teknistaktiset_sv.js');
const MASTER = JSON.parse(readFileSync(new URL('../docs/i18n/curriculum_kaannettava.sv.MASTER.json', import.meta.url), 'utf8'));
const TT = require('../lib/tm_teknistaktiset.js');
describe('PR 1d-0 · j_p7', () => {
  it('sv: 9 PM:n riviä täsmälleen sidecarissa ja MASTERissa', () => {
    expect(Object.keys(PAL)).toHaveLength(9);
    for (const [k, v] of Object.entries(PAL)) { expect(TM_TT_SV[k], k).toBe(v); expect(MASTER[k], k).toBe(v); }
  });
  it('joukkueaihe: J-P7 puolustus, 8v8 + 11v11, yksilö Y-P1/Y-P2/Y-P4, ei pelipaikkoja; 3 KPI + 3 kysymystä; kytkentä molempiin suuntiin', () => {
    const j = TT.TM_TT_JOUKKUE.find((x) => x.avain === 'j_p7');
    expect(j.koodi).toBe('J-P7'); expect(j.ryhma).toBe('puolustus'); expect(j.pelimuoto).toEqual(['8v8', '11v11']); expect(j.yksilo).toEqual(['Y-P1', 'Y-P2', 'Y-P4']); expect(j.pelipaikat).toEqual([]);
    expect(j.nimi).toBe('BOKSIN PUOLUSTAMINEN JA MAALIN SUOJAAMINEN'); expect(j.kpi.map((k) => k.koodi)).toEqual(['a', 'b', 'c']); expect(j.kysymykset).toHaveLength(3);
    for (const y of ['Y-P1', 'Y-P2', 'Y-P4']) expect(TT.TM_TT_KYTKENTA._kaanteinen[y]).toContain('J-P7');
    expect(TT.TM_TT_KYTKENTA['J-P7']).toEqual({ yksilo: ['Y-P1', 'Y-P2', 'Y-P4'], pelipaikat: [] });
  });
  it('olemassa oleviin aiheisiin ei kosketa: 16 vanhaa avainta ennallaan', () => {
    expect(TT.TM_TT_JOUKKUE.filter((x) => x.avain !== 'j_p7').map((x) => x.avain)).toEqual(['j_h1', 'j_h2', 'j_h3', 'j_h4', 'j_h5', 'j_h6', 'j_p1', 'j_p2', 'j_p3', 'j_p4', 'j_p5', 'j_p6', 'j_s1', 'j_s2', 'j_e1', 'j_e2']);
  });
});
