/* Edellisen jakson pelaajan loppuarvio valmentajalle (PR #1414, korjaus 3): tmKtPolkuSitoumus palautti null kun jaksofokus puuttui (jakso suljettu) tai alkoi oli eri (uusi jakso) → arvio katosi.
   tmJvEdellinen (yksi sääntö, lib/tm_jakson_valinta.js) + näkymät: Kehitystyöpöytä (tm_kt_polku), VP (_vpSitoumusHTML) ja Master (_ktJvEdellinenLataa/-Piirra) AJETAAN vm-hiekkalaatikossa (ei pelkkä syntaksitarkistus).
   Tilat: jakso päättynyt · suljettu · uusi jakso alkanut · yli 28 pv · vuodenvaihde · 8–12 v. Vain keksittyjä nimiä. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import vm from 'vm';
const require = createRequire(import.meta.url);
const JV = require('../lib/tm_jakson_valinta.js'), P = require('../lib/tm_kt_polku.js'), AJ = require('../lib/tm_aloita_jakso.js');
const lue = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const A = '2026-11-02', B = '2026-12-07', C = '2027-01-11';   // A, B vanhoja jaksoja; C uusi jakso
const SIT = () => ({ jakso_alkoi: C, sitoumus_pvm: '2027-01-11T10:00:00.000Z', jaksot: {
  [A]: { valinta: { koodi: '1', oma: null, teksti: 'Pallon suojaaminen' }, viikkoteko: 'Kaksi treeniä viikossa', valittu_pvm: '2026-11-03T10:00:00.000Z', loppu: { arvio: 'usein', teksti: 'Onnistui hyvin', pvm: '2026-12-14T12:00:00.000Z' } },
  [B]: { valinta: { koodi: null, oma: 'Haluan uskaltaa enemmän', teksti: 'Haluan uskaltaa enemmän' }, viikkoteko: '', valittu_pvm: '2026-12-08T10:00:00.000Z', loppu: { arvio: 'joskus', teksti: '', pvm: '2026-12-28T12:00:00.000Z' } },
  [C]: { valinta: { koodi: '2', oma: null, teksti: 'Katse ylös' }, viikkoteko: 'Katson olan yli', valittu_pvm: '2027-01-11T10:00:00.000Z' } } });
const HIST = [{ alkoi: A, konsepti_avain: 'y_h1', konsepti_nimi: 'Haltuunotto', paattyi: '2026-12-14' }, { alkoi: B, konsepti_avain: 'y_h2', konsepti_nimi: 'Rohkea peli', paattyi: '2026-12-28' }];
const JFC = { konsepti_avain: 'y_h3', konsepti_nimi: 'Katseen nosto', alkoi: C, kesto_vk: 4, domeeni: 'teknis_taktinen' };
const ed = (o) => JV.tmJvEdellinen(SIT(), Object.assign({ jf: JFC, historia: HIST, tanaan: '2027-01-11' }, o || {}));

describe('tmJvEdellinen · säännöt', () => {
  it('uusi jakso alkanut: A ja B näkyvät, uusin arvio ensin, aihe jaksohistoriasta, arvion päivä mukana; nykyinen jakso C ei', () => {
    const r = ed();
    expect(r.map((x) => x.alkoi)).toEqual([B, A]);
    expect(r.map((x) => x.nimi)).toEqual(['Rohkea peli', 'Haltuunotto']);
    expect(r[0].loppu.arvio).toBe('joskus'); expect(r[1].viikkoteko).toBe('Kaksi treeniä viikossa'); expect(r[1].pvm).toBe('2026-12-14T12:00:00.000Z');
  });
  it('jakso suljettu (jaksofokus puuttuu): kaikki ≤ 28 pv arviot näkyvät', () => { expect(ed({ jf: null }).map((x) => x.alkoi)).toEqual([B, A]); });
  it('jakso päättynyt (ei vielä suljettu, jf = A): A on NYKYINEN → ei edellisissä (näkyy nykyisen jakson lohkossa), B näkyy', () => {
    expect(ed({ jf: { alkoi: A }, tanaan: '2026-12-29' }).map((x) => x.alkoi)).toEqual([B]);
  });
  it('ei sekoitu: valinta ilman arviota (nykyinen C) ei tule mukaan; arvio ilman valintaa ei tule mukaan; nimi puuttuu historiasta → tyhjä (ei keksitä)', () => {
    expect(ed().some((x) => x.alkoi === C)).toBe(false);
    const s = SIT(); s.jaksot['2026-12-20'] = { valinta: null, viikkoteko: '', loppu: { arvio: 'usein', teksti: '', pvm: '2027-01-05T12:00:00.000Z' } }; s.jaksot['2026-12-21'] = { valinta: { koodi: '1', oma: null, teksti: 'X' }, loppu: null };
    expect(JV.tmJvEdellinen(s, { jf: JFC, historia: [], tanaan: '2027-01-11' }).map((x) => [x.alkoi, x.nimi])).toEqual([[B, ''], [A, '']]);
  });
  it('yli 28 pv: 28 pv sitten näkyy, 29 pv ei (kalenteripäiviä)', () => {
    expect(ed({ tanaan: '2027-01-11' }).map((x) => x.alkoi)).toEqual([B, A]);   // A (14.12.): 28 pv
    expect(ed({ tanaan: '2027-01-12' }).map((x) => x.alkoi)).toEqual([B]);      // A: 29 pv → pois
    expect(ed({ tanaan: '2027-01-25' }).map((x) => x.alkoi)).toEqual([B]);      // B (28.12.): 28 pv
    expect(ed({ tanaan: '2027-01-26' })).toEqual([]);                           // B: 29 pv
  });
  it('vuodenvaihde: joulukuun arvio näkyy tammikuussa (vuosiluku ei vaikuta), pois 29. päivänä; tuleva arvio-päivä (kellovirhe) ei näy', () => {
    expect(ed({ jf: null, tanaan: '2027-01-02' }).map((x) => x.alkoi)).toEqual([B, A]);
    expect(ed({ tanaan: '2026-12-20' }).map((x) => x.alkoi)).toEqual([A]);   // B:n arvio 28.12. on tulevaisuudessa → ei
  });
  it('8–12 v (leikkija): ei koskaan arviota eikä lohkoa; ei dataa → tyhjä', () => {
    expect(ed({ leikkija: true })).toEqual([]);
    expect(JV.tmJvEdellinen(null, { tanaan: '2027-01-11' })).toEqual([]); expect(JV.tmJvEdellinen({ jaksot: {} }, { tanaan: '2027-01-11' })).toEqual([]);
    expect(JV.tmJvEdellinenHTML({ rivit: [] }, { esc })).toBe('');
  });
});

describe('tmJvEdellinenHTML · otsikot jv_*, ei uusia tekstejä', () => {
  it('käyttää vain jv_*-avaimia; aihe · päivä otsikkona; valinnan teksti jakson OMASTA tallennetusta tekstistä (ei nykyisen jakson osakoodeista)', () => {
    const avaimet = []; const h = JV.tmJvEdellinenHTML({ rivit: ed() }, { esc, t: (k) => { avaimet.push(k); return k; }, pvm: (v) => v.slice(8, 10) + '.' + v.slice(5, 7) + '.' });
    expect([...new Set(avaimet)].sort()).toEqual(['jv_joskus', 'jv_loppu', 'jv_pelaajan_valinta', 'jv_teko', 'jv_usein']);
    expect(h).toContain('Haltuunotto · 14.12.'); expect(h).toContain('Rohkea peli · 28.12.'); expect(h.indexOf('Rohkea peli')).toBeLessThan(h.indexOf('Haltuunotto'));
    expect(h).toContain('”Pallon suojaaminen”'); expect(h).toContain('”Haluan uskaltaa enemmän”'); expect(h).toContain('”Onnistui hyvin”');
    expect(h).not.toContain('Katse ylös'); expect(h).not.toContain('Katson olan yli');
  });
});

describe('Kehitystyöpöytä (tmKtPolkuHTML)', () => {
  const pel = (o) => Object.assign({ id: 'p2', suostumusTila: 'annettu', joukkue: 'Demo U13', joukkueet: ['demo_u13'], jaksofokus: JFC, jaksofokus_historia: HIST }, o || {});
  const html = (p, o) => P.tmKtPolkuHTML(p, Object.assign({ esc, t: (k) => k, tila: AJ.tmJaksoTila(p, { nyt: new Date('2027-01-11T12:00:00') }), nyt: new Date('2027-01-11T12:00:00'), tanaan: '2027-01-11', nimi: 'Bertta Bergh', voiKirjoittaa: true,
    kausi: { tila: 'ok', tavoite: null }, klipit: { tila: 'ok', dokit: [] }, viikko: { tila: 'ok', docs: [] }, vk: { docs: [] }, joukkueDocs: [], historiaNimiFn: (a, n) => n, sitoumus: { tila: 'ok', sit: SIT() } }, o || {}));
  const ulko = (h, merkki) => { const i = h.indexOf(merkki); return i < 0 ? '' : h.slice(i); };
  it('uusi jakso alkanut: edellinen ja nykyinen omissa lohkoissaan, ei sekoitu', () => {
    const h = html(pel()), nyt = h.slice(h.indexOf('data-kt-jakson-valinta>'), h.indexOf('data-kt-jakson-valinta-edellinen')), edel = ulko(h, 'data-kt-jakson-valinta-edellinen');
    expect(nyt).toContain('Katse ylös'); expect(nyt).not.toContain('Pallon suojaaminen'); expect(nyt).not.toContain('Haluan uskaltaa');
    expect(edel).toContain('Haltuunotto'); expect(edel).toContain('Rohkea peli'); expect(edel).not.toContain('Katse ylös');
    expect(h).toContain('data-kt-jv-edellinen="' + A + '"'); expect(h).toContain('data-kt-jv-ed="loppu"');
  });
  it('jakso suljettu (jaksofokus puuttuu): arvio näkyy (ennen: ei lohkoa)', () => {
    const p = pel({ jaksofokus: null }), h = html(p, { tila: AJ.tmJaksoTila(p, { nyt: new Date('2027-01-11T12:00:00') }) });
    expect(h).toContain('data-kt-sitoumus-lohko'); expect(h).toContain('data-kt-jakson-valinta-edellinen'); expect(h).toContain('Rohkea peli'); expect(h).not.toContain('Katse ylös'); expect(h).not.toContain('data-kt-jv="puuttuu"');
  });
  it('jakso päättynyt (jf = A, arvio annettu): A nykyisen lohkossa kerran, B edellisissä; A ei tuplana', () => {
    const p = pel({ jaksofokus: Object.assign({}, JFC, { alkoi: A, konsepti_nimi: 'Haltuunotto' }) }), h = html(p, { tanaan: '2026-12-29', nyt: new Date('2026-12-29T12:00:00') });
    expect(h.split('Pallon suojaaminen').length - 1).toBe(1); expect(h).toContain('data-kt-jv-edellinen="' + B + '"'); expect(h).not.toContain('data-kt-jv-edellinen="' + A + '"');
  });
  it('yli 28 pv / ei lukua / lukuvirhe → ei edellisten lohkoa; 8–12 v ilman dataa → ei lohkoa', () => {
    expect(html(pel(), { tanaan: '2027-02-20', nyt: new Date('2027-02-20T12:00:00') })).not.toContain('data-kt-jakson-valinta-edellinen');
    expect(html(pel({ jaksofokus: null }), { sitoumus: { tila: 'virhe', sit: null } })).not.toContain('data-kt-jakson-valinta-edellinen');
    expect(html(pel({ jaksofokus: null, syntymaVuosi: 2016 }), { sitoumus: { tila: 'ok', sit: { jakso_alkoi: C, sitoumus_pvm: '2027-01-11T10:00:00.000Z' } } })).not.toContain('data-kt-aani');
  });
});

/* VP ja Master: oikea funktiokoodi ajetaan hiekkalaatikossa (ReferenceError nousee esiin; muistisääntö runtime-verifiointi) */
function funktio(src, nimi, async) {
  const a = src.indexOf((async ? 'async function ' : 'function ') + nimi + '('); if (a < 0) throw new Error(nimi + ' ei löydy');
  const b = src.indexOf('\n}\n', a); return src.slice(a, b + 2);
}
const kelloDate = (iso) => class extends Date { constructor(...a) { if (a.length) super(...a); else super(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), 12, 0, 0); } };   // "tänään" kiinteäksi (tmPaivaIso(new Date()) oikeana)
describe('VP (_vpSitoumusHTML)', () => {
  const vpSrc = lue('TalentMaster_VP_v25.html');
  const aja = (p, tanaan) => {
    const ctx = { window: {}, console }; vm.createContext(ctx); vm.runInContext(lue('lib/tm_pvm.js'), ctx);
    vm.runInContext('window.TM_JAKSON_VALINTA = ' + 'null', ctx); ctx.window.TM_JAKSON_VALINTA = JV;
    ctx._isDemoMode = false; ctx._jsvEsc = esc; ctx._vpKonseptiNimiAvaimella = (a, n) => n; ctx.tmLibT = () => undefined;
    ctx.Date = kelloDate(tanaan); vm.runInContext(funktio(vpSrc, '_vpSitoumusHTML') + '\nthis.f=_vpSitoumusHTML;', ctx); return ctx.f(p, 'p2');
  };
  const p = (o) => Object.assign({ id: 'p2', jaksofokus: JFC, jaksofokus_historia: HIST, _idpSitoumus: SIT() }, o || {});
  it('uusi jakso alkanut: edellisen jakson valinta, viikkoteko, loppuarvio, aihe ja päivä näkyvät; nykyinen ei sekoitu', () => {
    const h = aja(p(), '2027-01-11'); expect(h).toContain('Haltuunotto'); expect(h).toContain('Pallon suojaaminen'); expect(h).toContain('Kaksi treeniä viikossa'); expect(h).toContain('Onnistui hyvin'); expect(h).toContain('28.12.2026'); expect(h).toContain('Katse ylös');
    expect(h.indexOf('Rohkea peli')).toBeLessThan(h.indexOf('Haltuunotto'));
  });
  it('jakso suljettu: arvio näkyy; yli 28 pv: ei', () => {
    expect(aja(p({ jaksofokus: null }), '2027-01-11')).toContain('Rohkea peli'); expect(aja(p({ jaksofokus: null }), '2027-02-20')).not.toContain('Rohkea peli');
  });
});
describe('Master (_ktJvEdellinenLataa / _ktJvEdellinenPiirra)', () => {
  const src = lue('TalentMaster_Master_v16.html');
  const kone = (o) => {
    const el = { innerHTML: '' }, luvut = []; const ctx = { window: { TM_JAKSON_VALINTA: JV, TM_IDP_PELAAJA_DOK: o.dok }, console, _demo: !!o.demo, _seuraId: 's1', _mEsc: esc, masterT: (k) => k, idpKausivuosi: () => '2027', _mKonseptiNimiNayta: (a, n) => n, Date: kelloDate('2027-01-11'),
      document: { getElementById: (id) => (id === 'mvJvEdellinen' ? el : null) },
      _db: (() => { const n = (v) => ({ collection: () => ({ doc: (x) => n(x) }), get: async () => { luvut.push(v); if (o.virhe) throw new Error('permission-denied'); return { exists: true, data: () => ({}) }; } }); return { collection: () => ({ doc: (x) => n(x) }) }; })() };
    vm.createContext(ctx); vm.runInContext(lue('lib/tm_pvm.js'), ctx); vm.runInContext('const _ktJvEd = {};\n' + funktio(src, '_ktJvEdellinenPiirra') + funktio(src, '_ktJvEdellinenLataa', true) + '\nthis.lataa=_ktJvEdellinenLataa;', ctx); return { ctx, el, luvut };
  };
  const dok = { tmIdpSitoumusLataa: async () => ({ sit: SIT(), vuosi: '2027' }) };
  const p = (o) => Object.assign({ id: 'p2', jaksofokus: JFC, jaksofokus_historia: HIST }, o || {});
  it('lataa ja piirtää edellisen jakson arvion Polkuun; toinen avaus ei lue uudelleen', async () => {
    const k = kone({ dok }); await k.ctx.lataa(p()); expect(k.el.innerHTML).toContain('Haltuunotto'); expect(k.el.innerHTML).toContain('Onnistui hyvin'); expect(k.el.innerHTML).toContain('14.12.2026'); expect(k.el.innerHTML).not.toContain('Katse ylös');
    await k.ctx.lataa(p()); expect(k.luvut.length).toBe(1);
  });
  it('jakso suljettu: näkyy; demo: ei lue; lukuvirhe: lohko pois eikä kaadu', async () => {
    const k = kone({ dok }); await k.ctx.lataa(p({ jaksofokus: null })); expect(k.el.innerHTML).toContain('Rohkea peli');
    const d = kone({ dok, demo: true }); await d.ctx.lataa(p()); expect(d.luvut.length).toBe(0); expect(d.el.innerHTML).toBe('');
    const v = kone({ dok, virhe: true }); await v.ctx.lataa(p()); expect(v.el.innerHTML).toBe('');
  });
});
