/**
 * Tuonnin erä ≤ 10 eri pelaajaa (Rules get()-raja) + hakuvirhe näkyviin — CODE_BRIEF_TUONTI_ERAKOKO_RULES_GET (1.12.2026).
 * REGRESSIOVARTIJA: kaikki testitulokset-batch-polut Excel_Tuonti.htmlssä käyttävät tmJaaPelaajaEriin-jakoa; vakio ≤ 10.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import vm from 'vm';
const require = createRequire(import.meta.url);
const ERA = require('../lib/tm_era_jako.js');
const HTML = readFileSync(new URL('../TalentMaster_Excel_Tuonti.html', import.meta.url), 'utf8');

describe('tmJaaPelaajaEriin', () => {
  const rivit = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i }));
  it('25 riviä → 3 erää (10, 10, 5), järjestys säilyy', () => {
    const erat = ERA.tmJaaPelaajaEriin(rivit(25), (r) => r.id);
    expect(erat.map((e) => e.length)).toEqual([10, 10, 5]);
    expect([].concat(...erat).map((r) => r.id)).toEqual(rivit(25).map((r) => r.id));
  });
  it('vakio on ≤ 10 (20:n rajasta jää marginaali onSuperAdmin-haulle)', () => { expect(ERA.TM_BATCH_PELAAJAT_RULES_GET).toBeLessThanOrEqual(10); });
  it('sama pelaaja useita rivejä: lasketaan kerran; erä ≤10 eri pelaajaa', () => {
    const r = []; for (let i = 0; i < 12; i++) { r.push({ id: 'p' + i }); r.push({ id: 'p' + i }); }
    const erat = ERA.tmJaaPelaajaEriin(r, (x) => x.id);
    for (const e of erat) expect(new Set(e.map((x) => x.id)).size).toBeLessThanOrEqual(10);
    expect(erat.length).toBe(2);
  });
  it('maxDokit rajaa myös rivimäärää (Firestoren 500 kirjoitusta)', () => {
    const erat = ERA.tmJaaPelaajaEriin(Array.from({ length: 30 }, () => ({ id: 'sama' })), (x) => x.id, { maxDokit: 8 });
    expect(erat.map((e) => e.length)).toEqual([8, 8, 8, 6]);
  });
  it('tyhjä → ei eriä', () => { expect(ERA.tmJaaPelaajaEriin([], (x) => x)).toEqual([]); });
  it('virheyhteenveto nimeää pelaajat; konsolihelperit antavat vain ID:t + koodin', () => {
    const era = [{ id: 'a', n: 'Matti M' }, { id: 'b', n: 'Maija M' }];
    expect(ERA.tmEraVirheYhteenveto([{ era, koodi: 'permission-denied', eraNro: 3 }], (r) => r.n)).toBe('Erä 3 (permission-denied): Matti M, Maija M');
    expect(ERA.tmEranPelaajaIdt(era, (r) => r.id)).toEqual(['a', 'b']);
    expect(ERA.tmEraVirheKoodi({ code: 'firestore/permission-denied' })).toBe('permission-denied');
  });
});

describe('Excel_Tuonti: testitulokset-batch-polut käyttävät erä-jakoa', () => {
  it('BATCH_PELAAJAT_RULES_GET tulee libistä (≤10) ja lib ladataan', () => {
    expect(HTML).toMatch(/<script src="lib\/tm_era_jako\.js"/);
    expect(HTML).toMatch(/const BATCH_PELAAJAT_RULES_GET = TM_ERA_JAKO\.TM_BATCH_PELAAJAT_RULES_GET;/);
  });
  it('jokainen erä, jonka lähdekoodissa luodaan pelaajan testitulokset-alikokoelman dokumentti, on jaettu tmJaaPelaajaEriin:llä (ei slice(BATCH_KOKO))', () => {
    const lohkot = HTML.split(/\n(?=(?:async )?function |window\.\w+ = (?:async )?function)/);
    const osuvat = lohkot.filter((l) => /\.collection\('testitulokset'\)\.doc\(/.test(l) && /\.batch\(\)/.test(l));
    expect(osuvat.length).toBeGreaterThanOrEqual(2);   // päätuonti + PDF
    for (const l of osuvat) {
      expect(l, l.slice(0, 70)).toMatch(/TM_ERA_JAKO\.tmJaaPelaajaEriin\(/);
      expect(l, l.slice(0, 70)).not.toMatch(/\.slice\([^)]*BATCH_KOKO/);
      expect(l, l.slice(0, 70)).toMatch(/maxPelaajat: BATCH_PELAAJAT_RULES_GET/);
    }
  });
});

describe('PDF-pelaajahaku: virhe ≠ ei_loydy', () => {
  const m = HTML.match(/async function pdfYhdistaPalloIDt\(\) \{[\s\S]*?\n\}\n/);
  const ajaa = async (getFn) => {
    const rivit = [{ sukunimi: 'Testi', etunimi: 'Pelaaja' }, { sukunimi: 'Toinen', etunimi: 'Testaaja' }];
    const q = { where: () => q, get: getFn };
    const ctx = { seuraId: 's', pdfData: { rivit }, db: { collection: () => ({ doc: () => ({ collection: () => q }) }) }, console: { error() {} } };
    vm.runInNewContext(m[0] + '\nthis.f = pdfYhdistaPalloIDt;', ctx);
    await ctx.f();
    return rivit;
  };
  it('lähde löytyy', () => { expect(m).toBeTruthy(); });
  it('heittävä haku → tila "virhe" + viesti, EI ei_loydy', async () => {
    const r = await ajaa(() => Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })));
    for (const x of r) { expect(x.tila).toBe('virhe'); expect(x._virhe).toMatch(/insufficient permissions/); expect(x.pelaajaId).toBeFalsy(); }
  });
  it('tyhjä tulos → ei_loydy; yksi osuma → loytyy', async () => {
    expect((await ajaa(() => Promise.resolve({ docs: [] }))).every((x) => x.tila === 'ei_loydy')).toBe(true);
    expect((await ajaa(() => Promise.resolve({ docs: [{ id: 'u1', data: () => ({}) }] }))).every((x) => x.tila === 'loytyy')).toBe(true);
  });
  it('esikatselu näyttää punaisen rivin ja yläyhteenvedon', () => {
    expect(HTML).toMatch(/Pelaajahaku epäonnistui: ' \+ escapeHtml\(r\._virhe/);
    expect(HTML).toMatch(/Pelaajahaku epäonnistui ' \+ hakuvirheet\.length/);
  });
});
