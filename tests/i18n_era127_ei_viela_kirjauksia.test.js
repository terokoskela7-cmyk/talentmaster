/* sv-erä 127 + kertymänäkymän kattavuusvartija (issue #1435, PM 31.12.2026).
   Aiempi erän 29 testi ohitti kielen, jos käännöstä ei löytynyt mistään kartasta (`if (sv(fi) !== fi)`), joten puuttuva 'Ei vielä kirjauksia' ei näkynyt.
   Tämä testi vaatii: jokainen teksti, jonka kertymänäkymä oikeasti pyytää (kaikki haarat, mukaan lukien tyhjä rivi kun jakso on tyhjä mutta kertymä ei),
   löytyy kartoista jotka Kehitystyöpöytä ja Master lataavat (tm_lib_i18n, tm_i18n_common, tm_master_i18n) — EI tm_henkilosto_i18n:stä. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const N = require('../lib/tm_harjoituskertyma_nakyma.js'), HK = require('../lib/tm_harjoituskertyma.js');
const LIB = require('../lib/tm_lib_i18n.js').TM_LIB_I18N.sv, COM = require('../lib/tm_i18n_common.js').TM_I18N_COMMON.sv, MA = require('../lib/tm_master_i18n.js').TM_MASTER_I18N.sv;
const V = require('../scripts/i18n_vie_sv_era127_ei_viela_kirjauksia.cjs');
const PAL = require('../docs/i18n/sv_kaannoserae_100_palautus.json');
describe('sv-erä 127 · Ei vielä kirjauksia', () => {
  it('lib-kartan sv = PM:n rivi (erä 100) merkki merkiltä, tasan yksi rivi', () => {
    const r = PAL.osiot[V.OSIO].rivit[V.AVAIN]; expect(r.fi).toBe(V.AVAIN); expect(r.sv).toBe('Inga registreringar ännu');
    expect(LIB[V.AVAIN]).toBe(r.sv);
    expect(require('fs').readFileSync(require('path').join(__dirname, '..', 'lib/tm_lib_i18n.js'), 'utf8').split("'" + V.AVAIN + "':").length - 1).toBe(1);
  });
  it('vientiskripti idempotentti', () => { const t = V.vie({ kirjoita: false }); expect(t.virheet).toEqual([]); expect(t.lisatty).toBe(0); });
  it('kertymänäkymän KAIKKI tekstit löytyvät Kehitystyöpöydän/Masterin latamista kartoista (kaikki haarat)', () => {
    const used = new Set(), t = (k) => { used.add(k); return k; };

const kat=o=>Object.assign({paik:0,myoh:0,poissa:{sairas:0,estynyt:0,muu:0},ei_kirjattu:0},o||{});
const nyt=new Date(2026,9,19,12).getTime(),VK=HK.tmKertymaVkAvain('2026-10-19'),VK0=HK.tmKertymaVkAvain('2026-09-01');
const kori=o=>Object.assign({treeni:kat(),aamu:kat(),ryhma:kat(),ottelu:kat(),omatoimi:{n:0,min:0},srpe:null},o);
const fx=[{},{[VK0]:kori({treeni:kat({paik:2})})},{[VK0]:kori({treeni:kat({ei_kirjattu:1})})},{[VK]:kori({treeni:kat({paik:2,poissa:{sairas:1,estynyt:1,muu:0},ei_kirjattu:1}),aamu:kat({paik:1}),ryhma:kat({paik:1}),ottelu:kat({paik:1}),omatoimi:{n:2,min:60}})},{[VK]:kori({ottelu:kat({ei_kirjattu:2})})},{[VK0]:kori({omatoimi:{n:3,min:30}})}].map(x=>HK.tmKertymaKoreista(x,nyt));
for(const k of fx){for(const o of [{},{vanhempi:true},{kirjaaLinkki:'x()'},{valmentaja:true,nimet:()=>'B'}]){const C=Object.assign({t},o);N.tmKertymaMasterHTML(k,C);N.tmKertymaKevytHTML(k,C);}}
N.tmKertymaPulssiHTML({pelaajia:3,ohjattuPros:60,alle70:[1]},{t,valmentaja:true,nimet:()=>'B'});N.tmKertymaPulssiHTML({pelaajia:0,ohjattuPros:0,alle70:[]},{t});
    expect(used.size).toBeGreaterThan(25);
    expect([...used].filter((k) => !(k in LIB || k in COM || k in MA))).toEqual([]);
    expect(used.has('Ei vielä kirjauksia')).toBe(true);   // tyhjä rivi todella tavoitettu
  });
});
