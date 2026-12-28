/* TÄNÄÄN C2 — treenin ohjesivu + Tehty: logiikka (lib/tm_treeni_sivu.js) ajetaan sellaisenaan; HTML-kytkentä lähdetekstistä; tekstit = PM:n erät 116 + 118 merkki merkiltä. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const lue = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TR = require('../lib/tm_treeni_sivu.js'), L = require('../lib/tm_lang.js').TM_LANG, V = require('../scripts/i18n_vie_sv_era118_c2.cjs');
const HTML = lue('TalentMaster_Pelaaja_v7.html');
const pura = (t) => { const i = HTML.indexOf(t); expect(i, t).toBeGreaterThan(-1); let d = 0; for (let k = HTML.indexOf('{', i); k < HTML.length; k++) { if (HTML[k] === '{') d++; else if (HTML[k] === '}') { d--; if (!d) return HTML.slice(i, k + 1); } } };
const H = { nimi: 'Maestro — Vastaanota ja käännä', ohje: 'Syötä seinään. Käännä pallo uuteen suuntaan. Vaihda jalkaa.', kesto: '15 min', cue: 'Vastaanotto on jo hyökkäys.' };
const viive = (ms) => new Promise((r) => setTimeout(r, ms));
const avattu = (h = H) => { const S = TR.tmTrUusi('2026-12-28'); TR.tmTrAvaa(S, h, '2026-12-28'); return S; };

describe('C2 · ohjeen vaiheet ja kesto', () => {
  it('minuutit: "15 min" → 15; "15–20 min" → 15; ei tietoa → null', () => { expect(TR.tmTreeniMin('15 min')).toBe(15); expect(TR.tmTreeniMin('15–20 min')).toBe(15); expect(TR.tmTreeniMin(null)).toBeNull(); expect(TR.tmTreeniMin('')).toBeNull(); });
  it('sama lauseraja kaikille ikäryhmille: enintään 3 vaihetta, sanat ennallaan; yksi lause = yksi vaihe', () => {
    const pitka = 'Yksi lause. Kaksi lausetta. Kolme lausetta. Neljä lausetta. Viisi lausetta.';
    const v = TR.tmTreeniVaiheet(pitka); expect(v.length).toBeLessThanOrEqual(3); expect(v.join(' ')).toBe(pitka);
    expect(TR.tmTreeniVaiheet('Vain yksi lause.')).toEqual(['Vain yksi lause.']); expect(TR.tmTreeniVaiheet('')).toEqual([]);
  });
  it('"Miksi?" vain jos harjoitteella on jo miksi-teksti; ei generoida', () => {
    const c = (h) => TR.tmTrOhjeHTML({ st: { h: TR.tmTreeniNaytto(h) }, fn: {} });
    expect(c(H)).toContain('data-tr-miksi'); expect(c(Object.assign({}, H, { cue: null }))).not.toContain('data-tr-miksi');
  });
  it('otsikkorivillä vain minuutit (ei välineitä); ei minuutteja → ei riviä', () => {
    const o = TR.tmTrOhjeHTML({ st: { h: TR.tmTreeniNaytto(H) }, fn: {} }); expect(o).toContain('15 min'); expect(o).not.toMatch(/pallo ja seinä/);
    expect(TR.tmTrOhjeHTML({ st: { h: TR.tmTreeniNaytto(Object.assign({}, H, { kesto: null })) }, fn: {} })).not.toMatch(/\d+ min</);
  });
});

describe('C2 · tallennus heti napista', () => {
  it('kaksoisnapautus: yksi kirjaus; toinen kutsu → kesken', async () => {
    const S = avattu(); let kirjauksia = 0; const d = { onJoKirjattu: async () => false, kirjaa: async () => { kirjauksia++; await viive(20); return true; } };
    const [a, b] = await Promise.all([TR.tmTrTee(S, d), TR.tmTrTee(S, d)]); expect([a.tila, b.tila].sort()).toEqual(['kesken', 'ok']); expect(kirjauksia).toBe(1); expect(S.tehty).toBe(true); expect(S.sivu).toBe('tehty');
    expect((await TR.tmTrTee(S, d)).tila).toBe('jo'); expect(kirjauksia).toBe(1);
  });
  it('verkkovirhe: ei tehty, sivu jää ohjeeseen, nappi taas käytössä, virhe palautuu näytettäväksi', async () => {
    const S = avattu(); const e = new Error('ei yhteyttä'); const r = await TR.tmTrTee(S, { onJoKirjattu: async () => false, kirjaa: async () => { throw e; } });
    expect(r.tila).toBe('virhe'); expect(r.virhe).toBe(e); expect(S.tehty).toBe(false); expect(S.sivu).toBe('ohje'); expect(S.tallentaa).toBe(false);
    expect((await TR.tmTrTee(S, { onJoKirjattu: async () => false, kirjaa: async () => false })).tila).toBe('virhe'); expect(S.tehty).toBe(false);
    expect((await TR.tmTrTee(S, { onJoKirjattu: async () => false, kirjaa: async () => true })).tila).toBe('ok'); expect(S.tehty).toBe(true);
  });
  it('päiväkirjauksen luku epäonnistuu → kirjataan silti; löytyy jo → ei uutta kirjausta', async () => {
    let k = 0; const S = avattu(); expect((await TR.tmTrTee(S, { onJoKirjattu: async () => { throw new Error('x'); }, kirjaa: async () => { k++; return true; } })).tila).toBe('ok'); expect(k).toBe(1);
    const S2 = avattu(); expect((await TR.tmTrTee(S2, { onJoKirjattu: async () => true, kirjaa: async () => { k++; return true; } })).tila).toBe('jo'); expect(k).toBe(1); expect(S2.tehty).toBe(true);
  });
  it('sivu suljettu kesken tallennuksen: treeni säilyy kirjattuna, Tehty-sivu ei aukea itsestään', async () => {
    const S = avattu(); const p = TR.tmTrTee(S, { onJoKirjattu: async () => false, kirjaa: async () => { await viive(10); return true; } }); S.sivu = null; const r = await p;
    expect(r.tila).toBe('ok'); expect(S.tehty).toBe(true); expect(S.sivu).toBeNull();
  });
  it('päivä vaihtuu sivun ollessa auki: kirjaus menee avattuun päivään; sivun sulkemisen jälkeen tila nollataan uudelle päivälle', async () => {
    const S = avattu(); let pvm = null; await TR.tmTrTee(S, { onJoKirjattu: async (p) => { pvm = p; return false; }, kirjaa: async (p, nimi) => { expect(p).toBe('2026-12-28'); expect(nimi).toBe(H.nimi); return true; } }); expect(pvm).toBe('2026-12-28');
    expect(TR.tmTrPaiva(S, '2026-12-29')).toBe(false);   // sivu auki → ei nollata
    S.sivu = null; expect(TR.tmTrPaiva(S, '2026-12-29')).toBe(true); expect(S.tehty).toBe(false); expect(S.paiva).toBe('2026-12-29');
  });
  it('treeni jo tehty tänään: luettu kirjaus asettaa tehty + aiemmat valinnat; avaus menee Tehty-sivulle', () => {
    const S = TR.tmTrUusi('2026-12-28'); expect(TR.tmTrLueKirjaus(S, { tehty_D: true, fiilinki: 4, rpe: 5 })).toBe(true); expect([S.tehty, S.fiilis, S.raskaus]).toEqual([true, 4, 5]);
    expect(TR.tmTrLueKirjaus(S, { tehty_D: true, fiilinki: 4, rpe: 5 })).toBe(false); expect(TR.tmTrAvaa(S, H, '2026-12-28')).toBe('tehty');
    const T2 = TR.tmTrUusi('2026-12-28'); expect(TR.tmTrLueKirjaus(T2, { tehty_T: true, fiilinki: 4 })).toBe(false); expect(T2.tehty).toBe(false);   // pelkkä pallo ei ole päivän treeni
  });
});

describe('C2 · fiilis ja raskaus täydentävät samaa kirjausta', () => {
  it('ei pakollisia; ei ennen tehtyä; arvot ennallaan; valinta merkitään vasta onnistuneen tallennuksen jälkeen; virhe ei merkitse', async () => {
    const S = avattu(), kirj = []; const d = { kirjaaArvo: async (k, v, p) => { kirj.push([k, v, p]); return true; } };
    expect((await TR.tmTrArvo(S, 'fiilis', 4, d)).tila).toBe('ei_tehty'); S.tehty = true; S.sivu = 'tehty';
    expect((await TR.tmTrArvo(S, 'fiilis', 4, d)).tila).toBe('ok'); expect((await TR.tmTrArvo(S, 'raskaus', 8, d)).tila).toBe('ok'); expect((await TR.tmTrArvo(S, 'fiilis', 4, d)).tila).toBe('sama');
    expect(kirj).toEqual([['fiilinki', 4, '2026-12-28'], ['rpe', 8, '2026-12-28']]);
    expect((await TR.tmTrArvo(S, 'fiilis', 5, { kirjaaArvo: async () => false })).tila).toBe('virhe'); expect(S.fiilis).toBe(4); expect((await TR.tmTrArvo(S, 'raskaus', 2, { kirjaaArvo: async () => { throw new Error('x'); } })).tila).toBe('virhe'); expect(S.raskaus).toBe(8);
  });
  it('tallennetut arvot: fiilis 1,2,4,5 · leikkijä 1,3,5 · raskaus 2,5,8', () => {
    expect(TR.FIILIT.map((x) => x[0])).toEqual([1, 2, 4, 5]); expect(TR.FIILIT_LEIKKIJA.map((x) => x[0])).toEqual([1, 3, 5]); expect(TR.RASKAUDET.map((x) => x[0])).toEqual([2, 5, 8]);
    const S = avattu(); S.tehty = true; const h = (leik) => TR.tmTrTehtyHTML({ st: S, leikkija: leik, fn: { fiilis: 'f', raskaus: 'r', valmis: 'v' } });
    expect((h(false).match(/data-tr-arvo/g) || []).length).toBe(7); expect((h(true).match(/data-tr-arvo/g) || []).length).toBe(6);
  });
});

describe('C2 · näkymät: yksi täytetty nappi, tilat', () => {
  const ctx = (S) => ({ st: S, fn: { avaa: 'a', takaisin: 'b', tein: 'c', fiilis: 'd', raskaus: 'e', valmis: 'f' } });
  it('kortti: Aloita ennen, "Treeni tehty" jälkeen (ei Aloita-nappia); ei kuvausta → ei korttia', () => {
    const S = TR.tmTrUusi('x'); expect(TR.tmTrKorttiHTML(Object.assign(ctx(S), { h: H }))).toContain('data-tr-aloita'); S.tehty = true; const k = TR.tmTrKorttiHTML(Object.assign(ctx(S), { h: H })); expect(k).not.toContain('data-tr-aloita'); expect(k).toContain('Treeni tehty');
    expect(TR.tmTrKorttiHTML(Object.assign(ctx(S), { h: null }))).toBe('');
  });
  it('ohjesivulla yksi nappi ("Tein treenin"), tallennuksen aikana pois käytöstä', () => {
    const S = avattu(); const o = TR.tmTrOhjeHTML(ctx(S)); expect((o.match(/data-tr-tein/g) || []).length).toBe(1); expect(o).not.toContain('disabled'); S.tallentaa = true; expect(TR.tmTrOhjeHTML(ctx(S))).toContain('disabled');
  });
  it('ei tekstiä alle 12,5 px', () => { const S = avattu(); S.tehty = true; for (const h of [TR.tmTrOhjeHTML(ctx(S)), TR.tmTrTehtyHTML(ctx(S)), TR.tmTrKorttiHTML(Object.assign(ctx(S), { h: H }))]) for (const m of h.matchAll(/font-size:(\d+(?:\.\d+)?)px/g)) expect(+m[1]).toBeGreaterThanOrEqual(12.5); });
});

describe('C2 · kytkentä: lippu pois = vanha sivu ennallaan', () => {
  it('rA1() ei tunne uutta: ei C2-tunnisteita; uusi sivu vain Kenttä-haarassa; rTreeniSivu/avaus vartioitu lipulla', () => {
    const rA1 = pura('function rA1()'); expect(rA1).not.toMatch(/TM_TREENI_SIVU|_p7Tr|rTreeniSivu/); expect(rA1).toContain("_kirjaaHarjoite('D')");
    const draw = pura('function draw()'); expect(draw).toContain("_p7KenttaKaytossa()) ? (_trs ? rTreeniSivu() : rA1Kentta()) : rA1()");
    expect(pura('function _p7TrSivu()')).toContain('_p7KenttaKaytossa()'); expect(pura('async function _p7TrLataa()')).toContain('_p7KenttaKaytossa()');
  });
  it('vanha kirjausreitti ennallaan oletuksilla; eiNollaa vain pallo-rivillä', () => {
    expect(pura('async function _kirjaaHarjoite(')).toContain('eiNollaa: !!(valinnat && valinnat.eiNollaa)');
    expect(HTML.match(/_kirjaaHarjoite\('T',\{eiNollaa:true\}\)/g).length).toBe(1);
  });
});

describe('C2 · tekstit: PM:n erät 116 + 118 merkki merkiltä (fi + sv); en Codelta', () => {
  it('jokainen rivi: fi + sv = palautus; en olemassa', () => {
    const e = (n) => JSON.parse(lue('docs/i18n/sv_kaannoserae_' + n + '_palautus.json')).osiot.tekstit.rivit;
    const P = { '116': e('116'), '118': e('118') }; expect(V.RIVIT.length).toBe(14);
    for (const [era, k] of V.RIVIT) { const a = V.avain(k); expect(L.fi.pelaaja[a], a).toBe(P[era][k].fi); expect(L.sv.pelaaja[a], a).toBe(P[era][k].sv); expect(L.en.pelaaja[a], a).toBeTruthy(); expect(TR.OLETUS[a], a).toBe(P[era][k].fi); }
  });
  it('vienti idempotentti', () => { const t = V.vie({ kirjoita: false }); expect(t.virheet).toEqual([]); expect(t.lisatty).toBe(0); expect(t.ohitettu.length).toBe(14); });
});
