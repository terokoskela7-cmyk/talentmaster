/**
 * Tekniikkakilpailu-PDF: "+" (ei suoritusta) ei saa siirtää sarakkeita; rivin valinta + tuplanimen esto
 * — CODE_BRIEF_PDF_JASENNIN_PUUTTUVAT (1.12.2026). Fixture-rivit Sibbon PDF:stä (nimet vaihdettu).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import vm from 'vm';
import { createRequire } from 'module';
const TM_PDF_RIVI = createRequire(import.meta.url)('../lib/tm_pdf_rivi.js');
const HTML = readFileSync(new URL('../TalentMaster_Excel_Tuonti.html', import.meta.url), 'utf8');

function lohko(nimi) {
  const m = HTML.match(new RegExp('(?:async )?function ' + nimi + '\\([^)]*\\) \\{[\\s\\S]*?\\n\\}\\n'));
  if (!m) throw new Error('funktiota ei löydy: ' + nimi);
  return m[0];
}
const tk = HTML.match(/const TK_KOKONAISRAJAT = [\s\S]*?\n\};?\n/);
const ctx = { seuraNimi: '', pdfData: { rivit: [], ikaluokka: '', ika: null, sukupuoli: '' }, TM_PDF_RIVI, console };
vm.createContext(ctx);
vm.runInContext(
  (tk ? tk[0] : '') +
  lohko('tkLaskeMerkki') + lohko('tkLaskeTKI') +
  HTML.match(/const PDF_SEURANIMET = \[[\s\S]*?\];/)[0] +
  lohko('_pdfPoistaSeura') + lohko('_pdfParsiPelaajarivi') + lohko('_pdfRakennaPelaaja') +
  HTML.match(/const _pdfValittu = .*\n/)[0] + HTML.match(/const _pdfTuplarivit = .*\n/)[0] + lohko('_pdfTallennetaanko') +
  '\nthis.parsi=_pdfParsiPelaajarivi; this.valittu=_pdfValittu; this.tuplat=_pdfTuplarivit; this.tallennetaanko=_pdfTallennetaanko;', ctx);

const rivi = (teksti) => ({ cells: teksti.split(' ').map((s, i) => ({ str: s, x: i * 10 })) });
const P12 = { ikaluokka: 'P12', ika: 12, sukupuoli: 'P' };
const P10 = { ikaluokka: 'P10', ika: 10, sukupuoli: 'P' };
const T13 = { ikaluokka: 'T13', ika: 13, sukupuoli: 'T' };

describe('PDF-parseri: "+" = null-paikkamerkki, ei sarakesiirtoa', () => {
  it('lähteet löytyvät', () => { expect(typeof ctx.parsi).toBe('function'); expect(tk).toBeTruthy(); });

  it('P12 "33.0 9 24.0 50.0 29.0 + 40.0" → lopputulos null, ei TKI/merkkiä, puutteellinen', () => {
    const r = ctx.parsi(rivi('- Öhman Elliot Sibbo-Vargarna 33.0 9 24.0 50.0 29.0 + 40.0'), P12);
    expect(r).toMatchObject({ kl_aika: 33, kl_vah: 9, kuljetus_laukaus_s: 24, syotto_s: 50, pujottelu_s: 29, ponnauttelu_s: 40 });
    expect(r.pituuspotku_bonus_s).toBeNull();
    expect(r.kokonaistulos_s).toBeNull();
    expect(r.tki).toBeNull();
    expect(r.merkki).toBeNull();
    expect(r.puutteellinen).toBe(true);
    expect(ctx.valittu(r)).toBe(false);   // oletuksena ei tallenneta
  });

  it('T13 "34.0 8 26.0 60.0 39.3 + 40.0" → sama logiikka (ei pudoteta hiljaa)', () => {
    const r = ctx.parsi(rivi('2, Fraile Saga Sibbo-Vargarna 34.0 8 26.0 60.0 39.3 + 40.0'), T13);
    expect(r).toBeTruthy();
    expect(r).toMatchObject({ kuljetus_laukaus_s: 26, syotto_s: 60, pujottelu_s: 39.3, ponnauttelu_s: 40, kokonaistulos_s: null, tki: null, merkki: null, puutteellinen: true });
  });

  it('P12 täysi "32.6 13 19.6 41.1 27.1 15+31 -9.2 28.9 107.4" → ennallaan', () => {
    const r = ctx.parsi(rivi('1 Testi Pelaaja Sibbo-Vargarna 32.6 13 19.6 41.1 27.1 15+31 -9.2 28.9 107.4'), P12);
    expect(r).toMatchObject({ kl_aika: 32.6, kl_vah: 13, kuljetus_laukaus_s: 19.6, syotto_s: 41.1, pujottelu_s: 27.1, pituuspotku_bonus_s: -9.2, ponnauttelu_s: 28.9, kokonaistulos_s: 107.4, puutteellinen: false });
    expect(r.tki).not.toBeNull();
    expect(ctx.valittu(r)).toBe(true);
  });

  it('P10 täysi "28.3 11 17.3 42.0 28.4 16.5 104.2 hopea" → ennallaan (ei pituutta)', () => {
    const r = ctx.parsi(rivi('1 Testi Toinen Sibbo-Vargarna 28.3 11 17.3 42.0 28.4 16.5 104.2 hopea'), P10);
    expect(r).toMatchObject({ kuljetus_laukaus_s: 17.3, syotto_s: 42, pujottelu_s: 28.4, ponnauttelu_s: 16.5, kokonaistulos_s: 104.2, puutteellinen: false });
    expect(r.pituuspotku_bonus_s).toBeNull();
  });

  it('"+" ponnauttelun tilalla → ponnauttelu null, lopputulos silti oikein (ei siirtoa)', () => {
    const r = ctx.parsi(rivi('3 Testi Kolmas 30.0 5 25.0 40.0 30.0 15+31 -9.2 + 95.0'), P12);
    expect(r).toMatchObject({ ponnauttelu_s: null, kokonaistulos_s: 95, pituuspotku_bonus_s: -9.2 });
  });

  it('vain nimi + "+" → ei suoritusta (ei pelaajariviä)', () => {
    const r = ctx.parsi(rivi('9 Ei Suoritusta Sibbo-Vargarna +'), P12);
    expect(r && r._eiSuoritusta).toBe(true);
  });

  it('rajarivi/alatunniste ei muutu pelaajariviksi', () => {
    expect(ctx.parsi(rivi('Kulta 80 Hopea 90 Pronssi 105'), P12)).toBeNull();
    expect(ctx.parsi(rivi('ES = ei suoritusta'), P12)).toBeNull();
  });
});

describe('PDF-esikatselu: rivin valinta + tuplanimi', () => {
  const rk = (id, ik, extra) => Object.assign({ pelaajaId: id, ikaluokka: ik, puutteellinen: false }, extra || {});
  it('sama pelaaja + ikäluokka kahdesti (molemmat valittuja) → molemmat tuplia', () => {
    const a = rk('u1', 'P12'), b = rk('u1', 'P12'), c = rk('u2', 'P12');
    ctx.pdfData.rivit = [a, b, c];
    expect(ctx.tuplat()).toEqual([a, b]);
  });
  it('toinen jätetty pois → ei tuplaa, ja pois jätetty ei tallennu', () => {
    const a = rk('u1', 'P12'), b = rk('u1', 'P12', { _valittu: false });
    ctx.pdfData.rivit = [a, b];
    expect(ctx.tuplat()).toEqual([]);
    expect(ctx.tallennetaanko(a)).toBe(true);
    expect(ctx.tallennetaanko(b)).toBe(false);
  });
  it('eri ikäluokka = eri dokumentti → ei tupla', () => {
    ctx.pdfData.rivit = [rk('u1', 'P12'), rk('u1', 'P10')];
    expect(ctx.tuplat()).toEqual([]);
  });
  it('puutteellinen tallentuu vain jos käyttäjä valitsee sen', () => {
    const p = rk('u3', 'P12', { puutteellinen: true });
    expect(ctx.tallennetaanko(p)).toBe(false);
    p._valittu = true;
    expect(ctx.tallennetaanko(p)).toBe(true);
  });
  it('tallennus estetään tuplilla ja UI-tekstit löytyvät', () => {
    expect(HTML).toMatch(/if \(_pdfTuplarivit\(\)\.length\) \{ toast\(/);
    expect(HTML).toMatch(/if \(tuplia\) nappi\.disabled = true;/);
    for (const t of ['Sama pelaaja kahdesti – valitse kumpi tallennetaan', 'Puutteellinen – ei kokonaistulosta', 'Jätä pois', 'Tallennetaan']) expect(HTML).toContain(t);
  });
  it('puutteellisesta ei kirjoiteta TKI-pikakenttiä (vaatii r.tki != null)', () => {
    expect(HTML).toMatch(/\/\/ Pikakentät pelaajadokumenttiin\n\s+if \(r\.tki != null\)/);
  });
});
