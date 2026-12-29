/* TÄNÄÄN C4 — lib/tm_tanaan_c3.js + tm_treeni_sivu.js (puhdas logiikka): viikon päivän treenit (ma–su), Showcase-osien tilat, Leikkija-kortti, 13–15 v -sivu ennallaan. Selainpuoli: c4_tanaan_selain.test.js */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const C = require('../lib/tm_tanaan_c3.js'), K = require('../lib/tm_tanaan_kentta.js'), TS = require('../lib/tm_treeni_sivu.js');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

describe('C4 · tmC3ViikonTehdyt: kalenteriviikko ma–su', () => {
  it('vain saman viikon päivät; viikon vaihde (su → ma) ja vuodenvaihde', () => {
    const n = (paiva, pvmt, tanaanTehty) => C.tmC3ViikonTehdyt({ paiva, pvmt, tanaanTehty });
    expect(n('2026-12-30', [], false)).toBe(0); expect(n('2026-12-30', undefined, false)).toBe(0);
    expect(n('2026-12-30', ['2026-12-27', '2026-12-28'], false), 'su 27.12. viime viikkoa').toBe(1);
    expect(n('2026-12-27', ['2026-12-21', '2026-12-27', '2026-12-28'], false), 'sunnuntai kuuluu viikkoon, jonka maanantai 21.12.').toBe(2);
    expect(n('2027-01-01', ['2026-12-28', '2027-01-03', '2027-01-04'], false), 'viikko ma 28.12. – su 3.1.').toBe(2);
    expect(n('2026-12-30', ['2026-12-30'], true), 'tänään ei tuplaudu').toBe(1); expect(n('2026-12-30', [], true)).toBe(1);
  });
});
describe('C4 · Showcase-osat: tila sanoin', () => {
  const kaanon = () => ({ kpi: [{ koodi: 'a', teksti: 'Eka' }, { koodi: 'b', teksti: 'Toka' }, { koodi: 'c', teksti: 'Kolmas' }, { koodi: 'd', teksti: 'Neljäs' }] });
  it('viikon osa → nyt, valmentajan itsenäisesti (3) → nakyy, muut → harjoittelet; kaikki osat mukana', () => {
    const jf = { konsepti_avain: 'k', konsepti_nimi: 'Aihe', alkoi: '2026-12-14', kesto_vk: 6, tila: 'kaynnissa', osa_arviot: { k: { a: 3, b: 2 } } };
    const x = C.tmC3Tila({ jaksofokus: jf }, { K, tanaan: '2026-12-29', konseptiNimi: null, taitoNimi: null, kaanon, pelaajaTeksti: null, viikonOsa: require('../lib/tm_viikon_osa.js') });
    expect(x.kaikki.length).toBe(4); expect(x.kaikki.filter((o) => o.tila === 'nyt').length).toBe(1); expect(x.kaikki.find((o) => o.k === 'a').tila).toBe('nakyy'); expect(x.kaikki.find((o) => o.k === 'b').tila).not.toBe('nakyy');
    expect(x.kaikki.every((o) => ['nyt', 'nakyy', 'harjoittelet'].includes(o.tila))).toBe(true);
  });
  it('lista: kolme sanaa, ei numeroita; pitkä lista → treeni ensin (arvio)', () => {
    const lyhyt = { kaikki: [{ k: 'a', teksti: 'Eka', tila: 'nyt' }, { k: 'b', teksti: 'Toka', tila: 'nakyy' }, { k: 'c', teksti: 'Kolmas', tila: 'harjoittelet' }] };
    const h = C.tmC4OsalistaHTML(lyhyt, { esc, t: (k) => k }); expect(h).toContain('tällä viikolla'); expect(h).toContain('näkyy pelissä'); expect(h).toContain('harjoittelet'); expect(h.replace(/<[^>]+>/g, '')).not.toMatch(/\d/);
    expect(C.tmC4OsalistaKorkeus(lyhyt)).toBeLessThan(270); expect(C.tmC4OsalistaKorkeus({ kaikki: Array.from({ length: 7 }, () => ({ teksti: 'x'.repeat(60) })) })).toBeGreaterThan(270);
  });
});
describe('C4 · Leikkija-kortti', () => {
  const h = { nimi: 'Seinäsyöttö', ohje: 'Syötä seinään. Ota vastaan.', kesto: '10 min' }, base = { esc, t: (k) => k, h, st: {}, fn: { avaa: '_a', tein: '_t' }, leikkija: true };
  it('nolla → ei riviä; yksi → "Tehty kerran"; n → "Tehty n kertaa"; Tein sen! tallentaa, tehtävä avaa ohjeen', () => {
    expect(TS.tmTrKorttiHTML(Object.assign({ tehtyLkm: 0 }, base))).not.toContain('data-tr-tehty-lkm');
    expect(TS.tmTrKorttiHTML(Object.assign({ tehtyLkm: 1 }, base))).toContain('Tehty kerran'); expect(TS.tmTrKorttiHTML(Object.assign({ tehtyLkm: 4 }, base))).toContain('Tehty 4 kertaa');
    const k = TS.tmTrKorttiHTML(Object.assign({ tehtyLkm: 1 }, base)); for (const s of ['data-tr-tein-sen', '_t()', 'data-tr-tehtava', '_a()', 'Seinäsyöttö']) expect(k).toContain(s);
  });
  it('tehty tänään: nappi korvautuu tehty-kortilla; tallennus kesken: nappi pois käytöstä', () => {
    const t = TS.tmTrKorttiHTML(Object.assign({ tehtyLkm: 2 }, base, { st: { tehty: true } })); expect(t).not.toContain('data-tr-tein-sen'); expect(t).toContain('data-tr-kortti="tehty"');
    expect(TS.tmTrKorttiHTML(Object.assign({}, base, { st: { tallentaa: true } }))).toMatch(/data-tr-tein-sen[^>]*disabled/);
  });
});
describe('C4 · sivun kokoonpano ikäryhmittäin', () => {
  it('ilman ika-kenttää = rakentaja (kenttä, Tällä viikolla); Showcase: osalista, ei kenttää, valinta säilyy; Leikkija: "Moi", ei valintaa eikä kenttää', () => {
    const x = { tila: 'jakso', viikko: { n: 3, k: 6 }, kesto_vk: 6, nimi: 'Aihe', vahvuus: 'Vahva', osat: [{ k: 'a', teksti: 'Eka' }], viikonOsa: 'a', kaikki: [{ k: 'a', teksti: 'Eka', tila: 'nyt' }] };
    const c = { t: (k) => k, esc, x, nimi: 'Aino', paiva: '2026-12-29', kentta: () => '<div class="kt"></div>', frag: { treeni: '<section data-tr-kortti></section>', jvViikolla: '<i>jv</i>' } };
    const a = C.tmC3HTML(c), r = C.tmC3HTML(Object.assign({ ika: 'rakentaja' }, c)), z = C.tmC3HTML(Object.assign({ ika: 'outo' }, c));
    expect(r).toBe(a); expect(z).toBe(a); expect(a).toContain('data-c3-kentta'); expect(a).toContain('data-c3-viikolla'); expect(a).not.toMatch(/data-c4-osalista|Moi,/);
    const s = C.tmC3HTML(Object.assign({}, c, { ika: 'showcase' })); expect(s).toContain('data-c4-osalista'); expect(s).not.toContain('data-c3-kentta'); expect(s).not.toContain('data-c3-viikolla'); expect(s).toContain('<i>jv</i>');
    const l = C.tmC3HTML(Object.assign({}, c, { ika: 'leikkija' })); expect(l).toContain('Moi, Aino!'); expect(l).not.toContain('<i>jv</i>'); expect(l).not.toContain('data-c3-kentta');
  });
});
