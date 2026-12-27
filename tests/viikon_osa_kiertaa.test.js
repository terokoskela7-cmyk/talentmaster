/* A (CODE_BRIEF_VIIKON_OSA_JA_KUORMA): viikon osa vaihtuu viikoittain — a, b, c … ja alusta; arvioitu itsenäisesti ohitetaan; valmentajan valinta voittaa; ei aloituspäivää → vanha sääntö. Yksi sääntö lib/tm_viikon_osa.js. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const VO = require('../lib/tm_viikon_osa.js'), KT = require('../lib/tm_kehitystyopoyta.js');
const KOODIT = ['K1', 'K2', 'K3', 'K4', 'K5'], raaka = KOODIT.map((koodi, i) => ({ k: 'abcde'[i], koodi, teksti: 'Osa ' + i }));
const jf = (extra = {}) => Object.assign({ konsepti_avain: 'y_h1', konsepti_nimi: 'X', alku: '2026-12-01', kesto_vk: 6, osa_arviot: {} }, extra);   // ti 1.12. = viikko 1
const PVM = { 1: '2026-12-01', 2: '2026-12-08', 3: '2026-12-15', 4: '2026-12-22', 5: '2026-12-29', 6: '2027-01-05' };
const arvio = (m) => ({ osa_arviot: { y_h1: m } });
describe('A · viikon osa kiertää', () => {
  it('viisi osaa, kuusi viikkoa: a b c d e a', () => {
    expect([1, 2, 3, 4, 5, 6].map((v) => VO.tmViikonOsaPelaajalle(jf(), raaka, PVM[v]))).toEqual(['a', 'b', 'c', 'd', 'e', 'a']);
  });
  it('viikon sisällä sama osa (ma–su)', () => {
    expect(['2026-12-08', '2026-12-10', '2026-12-14'].map((p) => VO.tmViikonOsaPelaajalle(jf(), raaka, p))).toEqual(['b', 'b', 'b']);
  });
  it('vuorossa oleva itsenäisesti → seuraava joka ei ole (kiertää alkuun)', () => {
    expect(VO.tmViikonOsaPelaajalle(jf(arvio({ K2: 3 })), raaka, PVM[2])).toBe('c');
    expect(VO.tmViikonOsaPelaajalle(jf(arvio({ K5: 3, K1: 3 })), raaka, PVM[5])).toBe('b');
  });
  it('kaikki itsenäisesti → null', () => { expect(VO.tmViikonOsaPelaajalle(jf(arvio({ K1: 3, K2: 3, K3: 3, K4: 3, K5: 3 })), raaka, PVM[3])).toBeNull(); });
  it('valmentajan valinta tälle viikolle voittaa kierron', () => {
    const j = jf({ viikon_osa: { koodi: 'K4', pvm: PVM[2] } });
    expect(VO.tmViikonOsaPelaajalle(j, raaka, '2026-12-10')).toBe('d'); expect(VO.tmViikonOsaPelaajalle(j, raaka, PVM[3])).toBe('c');   // seuraavalla viikolla takaisin kiertoon
  });
  it('ei aloituspäivää → vanha sääntö (ensimmäinen ei-itsenäisesti)', () => {
    const j = jf(arvio({ K1: 3 })); delete j.alku; expect(VO.tmViikonOsaPelaajalle(j, raaka, PVM[4])).toBe('b');
  });
  it('viikkonumero = sama luku kuin pelaajalle näkyvä "Viikko n" (tmTanaanTila)', () => {
    const TK = require('../lib/tm_tanaan_kentta.js');
    for (const v of [1, 2, 3, 4, 5, 6]) expect(VO.tmViikonOsaViikko(jf(), PVM[v])).toBe(TK.tmTanaanTila({ jaksofokus: jf() }, { tanaan: PVM[v] }).viikko.n);
  });
  it('henkilökunnan näkymät: tmKtViikonOsaJakso antaa saman osan kuin pelaaja', () => {
    for (const v of [1, 2, 3, 4, 5, 6]) {
      const j = jf(arvio({ K3: 3 })), osat = KT.tmKtOsat(j, {}).length ? KT.tmKtOsat(j, {}) : raaka.map((o) => ({ k: o.k, koodi: o.koodi, tila: o.koodi === 'K3' ? 'itsenaisesti' : null }));
      const o = KT.tmKtViikonOsaJakso(osat.map((x) => ({ k: x.k, koodi: x.koodi, tila: x.koodi === 'K3' ? 'itsenaisesti' : null })), j, PVM[v]);
      expect(o.k).toBe(VO.tmViikonOsaPelaajalle(j, raaka, PVM[v]));
    }
  });
  it('tm_kehitystyopoyta ei sisällä viikon osan varasääntöä (yksi paikka)', () => {
    const s = readFileSync(new URL('../lib/tm_kehitystyopoyta.js', import.meta.url), 'utf8');
    expect(s).not.toMatch(/function tmKtViikonOsa\(osat, valittuKoodi\) \{[^}]*for \(var i/);
  });
});
