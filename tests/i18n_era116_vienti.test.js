/* sv-erä 116 osa B (ALOITUSSIVU B: jakson valinta; PM 26.12.2026). Code ei kirjoita ruotsia (§0): koodin sv = PM:n palautus (sha 702d573e…) merkki merkiltä. Rivit kirj.* (D) ja tanaan.* (C) viedään omissa PR:issään. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const teksti = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const rivit = JSON.parse(teksti('docs/i18n/sv_kaannoserae_116_palautus.json')).osiot.tekstit.rivit;
const V = require('../scripts/i18n_vie_sv_era116.cjs'), L = require('../lib/tm_lang.js').TM_LANG, LIB = require('../lib/tm_lib_i18n.js').TM_LIB_I18N;
const VALINTA = Object.keys(rivit).filter((k) => /^valinta\./.test(k)), HENK = Object.keys(rivit).filter((k) => /^henk\./.test(k));

describe('sv-erä 116 osa B — vienti', () => {
  it('palautus = PM:n tiedosto sellaisenaan (sha); osa B: valinta.* 23 riviä + henk.* 4 riviä; kaikilla fi ja sv', () => {
    expect(createHash('sha256').update(teksti('docs/i18n/sv_kaannoserae_116_palautus.json')).digest('hex')).toBe('702d573ee2c31d7c0b9b74378b77278148e6cdb1fb01e97aa1322881b4f83819');
    expect(VALINTA.length).toBe(23); expect(HENK.length).toBe(4); for (const k of [...VALINTA, ...HENK]) { expect(rivit[k].fi.trim().length, k).toBeGreaterThan(0); expect(rivit[k].sv.trim().length, k).toBeGreaterThan(0); }
  });
  it('valinta.x → pelaaja.valinta_x (fi + sv) merkki merkiltä; en putoaa fi:hin t():n varapolulla (ei en-riviä palautuksessa)', () => {
    for (const k of VALINTA) { const a = k.replace('valinta.', 'valinta_'); expect(L.fi.pelaaja[a], a).toBe(rivit[k].fi); expect(L.sv.pelaaja[a], a).toBe(rivit[k].sv); }
  });
  it('henk.* ja valinta.usein/joskus/ei_viela → lib-sv (jv_*), ei_valintaa myös ts_valinta_puuttuu; fi-teksti = lib-FI', () => {
    const FI = require('../lib/tm_jakson_valinta.js').FI;
    for (const [k, a] of Object.entries(V.LIB)) for (const x of [].concat(a)) { expect(LIB.sv[x], x).toBe(rivit[k].sv); }
    expect(FI.jv_pelaajan_valinta).toBe(rivit['henk.pelaajan_valinta'].fi); expect(FI.jv_teko).toBe(rivit['henk.teko'].fi); expect(FI.jv_loppu).toBe(rivit['henk.loppu'].fi); expect(FI.jv_ei_valintaa).toBe(rivit['henk.ei_valintaa'].fi);
    expect(require('../lib/tm_tanaan_signaali.js').FI.ts_valinta_puuttuu).toBe(rivit['henk.ei_valintaa'].fi);
  });
  it('idempotentti: uusintakuiva-ajo ei lisää mitään eikä löydä virheitä', () => {
    const t = V.vie({ kirjoita: false }); expect(t.virheet).toEqual([]); expect(t.lisatty).toBe(0); expect(t.ohitettu.length).toBe(31);
  });
});
