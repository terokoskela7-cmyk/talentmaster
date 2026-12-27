/* Kehitystyöpöytä 22 · A1 (D97): sitoumus — YKSI sääntö lib/tm_sitoumus.js. Vanha sitoumus + uusi jakso ≠ "Mukana"/"odottaa"; vahvistus sidotaan nykyiseen jaksoon; Masterissa sama vahvistuspolku kuin VP:llä. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import vm from 'vm';
const require = createRequire(import.meta.url);
const lue = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const { tmSitoumus } = require('../lib/tm_sitoumus.js');
const { tmPolunTila } = require('../lib/tm_polun_tila.js');
const SA = require('../lib/tm_seuraava_askel.js');
const AJ = require('../lib/tm_aloita_jakso.js');
const TS = require('../lib/tm_tanaan_signaali.js');
const MASTER = lue('TalentMaster_Master_v16.html'), VP = lue('TalentMaster_VP_v25.html');
const PV = 86400000, NYT = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const JF = (alkoiPv) => ({ konsepti_avain: 'y_h1', konsepti_nimi: 'Kuljetus', domeeni: 'teknis_taktinen', alkoi: iso(NYT - alkoiPv * PV), kesto_vk: 4 });
const kys = (T, a) => T.kysymykset.find((k) => k.avain === a);

describe('tmSitoumus — yksi sääntö', () => {
  it('sitoutunut = sitoumus ≥ jakson alku − 1 pv; vanha sitoumus + uusi jakso → EI sitoutunut', () => {
    const jf = JF(10);
    expect(tmSitoumus({ jaksofokus: jf, idp_sitoumus_pvm: iso(NYT - 8 * PV) }).sitoutunut).toBe(true);
    expect(tmSitoumus({ jaksofokus: jf, idp_sitoumus_pvm: iso(NYT - 10 * PV - PV / 2) }).sitoutunut).toBe(true);   // ± 1 pv
    expect(tmSitoumus({ jaksofokus: jf, idp_sitoumus_pvm: iso(NYT - 20 * PV) }).sitoutunut).toBe(false);          // edellisen jakson sitoumus
    expect(tmSitoumus({ jaksofokus: jf }).sitoutunut).toBe(false); expect(tmSitoumus({ idp_sitoumus_pvm: iso(NYT) }).sitoutunut).toBe(false); expect(tmSitoumus(null).sitoutunut).toBe(false);
  });
  it('vahvistettu = sitoutunut JA idp_sitoumus_vahv_jakso === jaksofokus.alkoi (vanha vahvistus ei kelpaa uudelle jaksolle)', () => {
    const jf = JF(10), sit = iso(NYT - 8 * PV);
    expect(tmSitoumus({ jaksofokus: jf, idp_sitoumus_pvm: sit, idp_sitoumus_vahv_jakso: jf.alkoi })).toMatchObject({ sitoutunut: true, vahvistettu: true, annettu_pvm: sit });
    expect(tmSitoumus({ jaksofokus: jf, idp_sitoumus_pvm: sit, idp_sitoumus_vahv_jakso: iso(NYT - 40 * PV) }).vahvistettu).toBe(false);
    expect(tmSitoumus({ jaksofokus: jf, idp_sitoumus_pvm: sit }).vahvistettu).toBe(false);
    expect(tmSitoumus({ jaksofokus: jf, idp_sitoumus_pvm: iso(NYT - 20 * PV), idp_sitoumus_vahv_jakso: jf.alkoi }).vahvistettu).toBe(false);   // ei sitoutunut → ei vahvistettua
  });
});

describe('käyttäjät noudattavat samaa sääntöä', () => {
  const vanha = (jf) => ({ jaksofokus: jf, idp_sitoumus_pvm: iso(NYT - 40 * PV), idp_sitoumus_vahv_jakso: iso(NYT - 41 * PV) });
  it('Polun tila "Onko mukana?": vanha sitoumus + uusi jakso → ei tietoa; tuore sitoumus/valinta → valinta_tehty (ei vahvistusvaihetta; ALOITUSSIVU B)', () => {
    const jf = JF(5);
    expect(kys(tmPolunTila(vanha(jf), {}), 'onko_mukana')).toMatchObject({ tieto: false, vastaus: 'ei_tietoa' });
    expect(kys(tmPolunTila({ jaksofokus: jf, idp_sitoumus_pvm: iso(NYT - 3 * PV) }, {}), 'onko_mukana').vastaus).toBe('valinta_tehty');
    expect(kys(tmPolunTila({ jaksofokus: jf, idp_sitoumus_pvm: iso(NYT - 3 * PV), idp_sitoumus_vahv_jakso: jf.alkoi }, {}), 'onko_mukana').vastaus).toBe('valinta_tehty');
  });
  it('Seuraava askel: porrasta "sitoumus" ei ole enää (valinta tehty = valmis)', () => {
    const jf = JF(5);
    expect(SA.tmSeuraavaAskel(vanha(jf), { nyt: NYT }).avain).not.toBe('sitoumus');
    expect(SA.tmSeuraavaAskel({ jaksofokus: jf, idp_sitoumus_pvm: iso(NYT - 3 * PV) }, { nyt: NYT }).avain).not.toBe('sitoumus');
  });
  it('tmJaksoTila: tilaa "vahvistettu" ei ole enää — jakso on aina kaynnissa (sitoumus ei vaikuta tilaan)', () => {
    const jf = Object.assign(JF(2), { kesto_vk: 4 });
    for (const p of [{ jaksofokus: jf }, { jaksofokus: jf, idp_sitoumus_pvm: iso(NYT - PV) }, vanha(jf)]) expect(AJ.tmJaksoTila(p, { nyt: NYT }).tila).toBe('kaynnissa');
  });
  it('VP ja Master: ei enää omaa sitoumussääntöä (idp_sitoumus_vahv_jakso-vertailu pois kuoresta; kaikki lib/tm_sitoumus.js:stä); skripti ladataan ennen tm_aloita_jakso:a', () => {
    for (const [n, src] of [['VP', VP], ['Master', MASTER]]) {
      expect(src, n).not.toMatch(/idp_sitoumus_vahv_jakso \|\| null\) !==/);
      expect(src.indexOf('lib/tm_sitoumus.js'), n).toBeGreaterThan(0); expect(src.indexOf('lib/tm_sitoumus.js'), n).toBeLessThan(src.indexOf('lib/tm_aloita_jakso.js'));
    }
    expect(JSON.parse(lue('functions/jaettu_lib.json')).tiedostot).toContain('tm_sitoumus.js'); expect(lue('functions/tm_sitoumus.js')).toBe(lue('lib/tm_sitoumus.js'));
  });
});
