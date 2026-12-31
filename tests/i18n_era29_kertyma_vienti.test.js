/* sv-erä 29 + puuttuvat kertymätekstit (K1-2; PM 31.12.2026) — 17 riviä. Code ei kirjoita ruotsia (§0): koodin sv = PM:n palautus merkki merkiltä.
   Kohde lib/tm_lib_i18n.js TM_LIB_I18N.sv (avain = fi-teksti). Lisäksi: kertymän KAIKKI renderöintihaarat sv-tilassa datalla → yhtään fi-kertymätekstiä ei jää näkyviin. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const teksti = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const PALAUTUS = 'docs/i18n/sv_kaannoserae_29_palautus.json', OSIO = 'master_ja_kertyma';
const R = JSON.parse(teksti(PALAUTUS)).osiot[OSIO].rivit;
const V = require('../scripts/i18n_vie_sv_era29_kertyma.cjs'), LIB = require('../lib/tm_lib_i18n.js').TM_LIB_I18N.sv;
const N = require('../lib/tm_harjoituskertyma_nakyma.js'), HK = require('../lib/tm_harjoituskertyma.js');
const COMMON = require('../lib/tm_i18n_common.js').TM_I18N_COMMON.sv, MASTER = require('../lib/tm_master_i18n.js').TM_MASTER_I18N.sv;
describe('sv-erä 29 + kertymätekstit — vienti', () => {
  it('palautus = tarkistettu tiedosto (sha); 17 riviä; fi = avain; sv täytetty', () => {
    expect(createHash('sha256').update(teksti(PALAUTUS)).digest('hex')).toBe('5f7e10d07534580f443c8140e1b9068c8b130afe9a40607d8d94f6442f6c862d');
    expect(Object.keys(R)).toHaveLength(17);
    for (const [k, x] of Object.entries(R)) { expect(x.fi, k).toBe(k); expect(x.sv.trim(), k).not.toBe(''); }
  });
  it('koodin sv = PM:n rivi merkki merkiltä (jokainen avain kartassa tasan kerran)', () => {
    const src = teksti('lib/tm_lib_i18n.js');
    for (const [k, x] of Object.entries(R)) { expect(LIB[k], k).toBe(x.sv); expect(src.split("'" + k + "':").length - 1, 'yksi rivi: ' + k).toBe(1); }
  });
  it("'ei kirjattu' → 'ej registrerad' Masterin kartassa; VP:n 'ej noterat' ja lib ennallaan", () => { expect(MASTER['ei kirjattu']).toBe('ej registrerad'); expect(require('../lib/tm_vp_i18n.js').TM_VP_I18N.sv['ei kirjattu']).toBe('ej noterat'); expect(LIB['ei kirjattu']).toBeUndefined(); });
  it('erän 29 aiemmin viedyt rivit ennallaan', () => {
    const vanhat = { 'Viikoittainen harjoittelu': 'Träning per vecka', 'Ohjattu': 'Ledd träning', 'Omatoiminen': 'Egen träning', 'treeniä': 'träningar', 'aamutreeniä': 'morgonträningar', 'ottelua': 'matcher', 'omatoimista': 'egna träningar', 'Tällä kaudella': 'Den här säsongen' };
    for (const [k, sv] of Object.entries(vanhat)) expect(LIB[k], k).toBe(sv);
  });
  it('idempotentti: uusintakuiva-ajo ei löydä virheitä eikä lisää mitään', () => {
    const t = V.vie({ kirjoita: false }); expect(t.virheet).toEqual([]); expect(t.lisatty).toBe(0); expect(t.ohitettu).toHaveLength(17); expect(t.erot).toEqual([]);
  });
});
/* Kertymän näkymä sv-tilassa: C.t = masterT-ketju (lib → common → master), kuten Masterissa ja Polussa (hkT: masterT). Fixtuurissa on DATAA joka haarassa: tyhjä fixtuuri löysi vain kaksi tekstiä. */
const sv = (fi) => (fi in LIB ? LIB[fi] : fi in COMMON ? COMMON[fi] : fi in MASTER ? MASTER[fi] : fi);
const kat = (o) => Object.assign({ paik: 0, myoh: 0, poissa: { sairas: 0, estynyt: 0, muu: 0 }, ei_kirjattu: 0 }, o || {});
const nyt = new Date(2026, 9, 19, 12, 0).getTime(), VK = HK.tmKertymaVkAvain('2026-10-19');
const kori = (o) => Object.assign({ treeni: kat(), aamu: kat(), ryhma: kat(), ottelu: kat(), omatoimi: { n: 0, min: 0 }, srpe: null }, o);
const rikas = HK.tmKertymaKoreista({ [VK]: kori({ treeni: kat({ paik: 2, poissa: { sairas: 1, estynyt: 1, muu: 0 }, ei_kirjattu: 1 }), aamu: kat({ paik: 1 }), ryhma: kat({ paik: 1 }), ottelu: kat({ paik: 1 }), omatoimi: { n: 2, min: 60 } }) }, nyt);
const vainKirjaamatta = HK.tmKertymaKoreista({ [VK]: kori({ treeni: kat({ ei_kirjattu: 1 }), ottelu: kat({ ei_kirjattu: 2 }) }) }, nyt);
const vainKirjaamatta1 = HK.tmKertymaKoreista({ [VK]: kori({ treeni: kat({ ei_kirjattu: 1 }), ottelu: kat({ ei_kirjattu: 1 }) }) }, nyt);
const tyhja = HK.tmKertymaKoreista({}, nyt);
const FI_KERTYMA = Object.keys(R).concat(['Ohjattu', 'Omatoiminen', 'Viikoittainen harjoittelu', 'Ei vielä kirjauksia', 'Kausi', 'estynyt', 'ei kirjattu', 'treeniä', 'aamutreeniä', 'ottelua', 'omatoimista', 'Tällä kaudella', 'Tällä kaudella lapsella', 'Viimeiset 8 viikkoa', 'Kausi on vasta alussa — jokainen treeni ja omatoiminen kirjaus kertyy tähän.']);
const PUUTTUU = [];   // ei aukkoja: 'ei kirjattu' → 'ej registrerad' (PM 31.12.2026) on Masterin kartassa (lib ylikirjoittaisi VP:n 'ej noterat')
const teksti_ = (html) => html.replace(/<[^>]*>/g, '|').replace(/&amp;/g, '&');
describe('kertymä sv-tilassa — ei suomenkielistä kertymätekstiä (data mukana)', () => {
  const haarat = {
    'Master, rikas data (4 vk + Kausi + palkit)': N.tmKertymaMasterHTML(rikas, { t: sv }),
    'Master, tyhjä tila': N.tmKertymaMasterHTML(tyhja, { t: sv }),
    'Master, vain kirjaamattomia (harjoitusta/ottelua) + Kirjaa läsnäolot': N.tmKertymaMasterHTML(vainKirjaamatta, { t: sv, kirjaaLinkki: 'x()' }),
    'Master, vain kirjaamattomia (1 harjoitus + 1 ottelu)': N.tmKertymaMasterHTML(vainKirjaamatta1, { t: sv }),
    'Pelaajan silmin (Kevyt), rikas data': N.tmKertymaKevytHTML(rikas, { t: sv }),
    'Kevyt, vanhempi': N.tmKertymaKevytHTML(rikas, { t: sv, vanhempi: true }),
    'Kevyt, kausi alussa': N.tmKertymaKevytHTML(tyhja, { t: sv }),
    'Pulssi + Seurataan': N.tmKertymaPulssiHTML({ pelaajia: 3, ohjattuPros: 60, alle70: [1] }, { t: sv, valmentaja: true, nimet: () => 'Bertta' }),
  };
  for (const [nimi, html] of Object.entries(haarat)) {
    it(nimi + ': teksti ruotsiksi', () => {
      expect(html.length).toBeGreaterThan(20);
      const nakyva = teksti_(html);
      for (const fi of FI_KERTYMA) { const sana = new RegExp('(^|[^A-Za-zÅÄÖåäö])' + fi.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-zÅÄÖåäö]|$)'); if (sv(fi) !== fi) expect(nakyva, fi).not.toMatch(sana); }
      expect(nakyva, 'suomenkielinen kertymäsana').not.toMatch(/(treen|harjoitus|läsnäol|kirjattu|ottelu|omatoimi|kaudella|viikko|kertymä)/i);
    });
  }
  it('jokainen kertymän t()-avain kääntyy: ei yhtään avainta jää fi-muotoon (kaikki haarat)', () => {
    const kaytetyt = new Set(); const t = (fi) => { kaytetyt.add(fi); return sv(fi); };
    [N.tmKertymaMasterHTML(rikas, { t }), N.tmKertymaMasterHTML(tyhja, { t }), N.tmKertymaMasterHTML(vainKirjaamatta, { t, kirjaaLinkki: 'x()' }), N.tmKertymaMasterHTML(vainKirjaamatta1, { t }), N.tmKertymaKevytHTML(rikas, { t }), N.tmKertymaKevytHTML(rikas, { t, vanhempi: true }), N.tmKertymaKevytHTML(tyhja, { t }), N.tmKertymaPulssiHTML({ pelaajia: 3, ohjattuPros: 60, alle70: [1] }, { t, valmentaja: true, nimet: () => 'B' })];
    expect([...kaytetyt].filter((k) => sv(k) === k)).toEqual(PUUTTUU);   // kun PM palauttaa 'ei kirjattu', PUUTTUU → [] (testi vaatii poistamaan aukon)
    expect(kaytetyt.size).toBeGreaterThanOrEqual(25);
  });
});
