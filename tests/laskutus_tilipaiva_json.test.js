/* Laskutus → Tilipäivä JSON-vienti (.briefit/CODE_BRIEF_LASKUTUS_TILIPAIVA_JSON.md, PM 8.12.2026).
   Muoto 'talentmaster-laskut/1' = sopimus Tilipäivän kanssa. Laskentaan ei muutoksia: rivit puretaan tuloksesta ja summat tarkistetaan. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const require = createRequire(import.meta.url);
const L = require('../lib/tm_laskutus.js'), A = require('../lib/tm_laskutus_admin.js');

const AS = (o) => L.tmLaskutusAsetukset(null, Object.assign({ laskutettava: true, sopimus_alkaen: '2026-11' }, o)).asetukset;
const valm = (...jid) => ({ rooli: 'valmentaja', email: 'v@x.fi', aktiivinen: true, joukkueet: jid });
let _n = 0;
const pelaajia = (jid, n, o) => Array.from({ length: n }, () => Object.assign({ id: 'p' + (++_n), syntymaVuosi: 2013, suostumusTila: 'annettu', joukkueet: [jid] }, o));
const NIMET = { sibbovargarna: 'Sibbo-Vargarna', fcl: 'FC Lahti Juniorit' };
const LUOTU = '2026-12-01T04:00:05.000Z';
const vie = (t, o) => L.tmLaskutusTilipaivaJson(Array.isArray(t) ? t : [t], NIMET, Object.assign({ luotu: LUOTU }, o));
const snapshot = (t) => JSON.parse(JSON.stringify(t));   // kuten Firestoresta luettu

/* Sibbon marraskuu 2026 (briiffi): lisenssi 8000 + 2014 Blå 7×100 + P10 1×2500 (katto) + P12 15×100 + T12 4×100 = 13100 */
const sibboMarras = () => snapshot(L.tmLaskutusLaske({ kk: '2026-11', seuraId: 'sibbovargarna', asetukset: AS(),
  joukkueet: [{ id: 'blå', nimi: '2014 Blå', laskutustila: 'aktiivinen' }, { id: 'p10', nimi: 'Sibbo-Vargarna P10', laskutustila: 'aktiivinen' },
    { id: 'p12', nimi: 'Sibbo-Vargarna P12', laskutustila: 'aktiivinen' }, { id: 't12', nimi: 'Sibbo-Vargarna T12', laskutustila: 'aktiivinen' },
    { id: 'p9', nimi: 'Sibbo-Vargarna P9', laskutustila: 'aktiivinen' }, { id: 'pas', nimi: 'Sibbo-Vargarna P15', laskutustila: 'passiivinen' }],
  kayttajat: [valm('blå', 'p10', 'p12', 't12', 'p9', 'pas')],
  pelaajat: [...pelaajia('blå', 7), ...pelaajia('p10', 30, { syntymaVuosi: 2016 }), ...pelaajia('p12', 15, { syntymaVuosi: 2014 }), ...pelaajia('t12', 4, { syntymaVuosi: 2014 }),
    ...pelaajia('p9', 6, { syntymaVuosi: 2017 }), ...pelaajia('pas', 10)] }));

describe('Sibbon marraskuun snapshot (131 €)', () => {
  it('lisenssi + 2014 Blå + P10 (katto) + P12 + T12 = 13100; 0 € joukkue ja passiivinen pois', () => {
    const t = sibboMarras(); expect(t.yhteensa_snt).toBe(13100);
    const r = vie(t); expect(r.virheet).toEqual([]); expect(r.ok).toBe(true);
    const d = JSON.parse(r.json);
    expect(d).toMatchObject({ muoto: 'talentmaster-laskut/1', kuukausi: '2026-11', luotu: LUOTU, lahde: 'snapshot' });
    expect(Object.keys(d)).toEqual(['muoto', 'kuukausi', 'luotu', 'lahde', 'laskut']);
    expect(d.laskut).toHaveLength(1);
    const l = d.laskut[0];
    expect(Object.keys(l)).toEqual(['externalKey', 'seuraId', 'seuraNimi', 'suorituspaiva', 'viitteenne', 'muistiinpano', 'rivit', 'summa_snt']);
    expect(l).toMatchObject({ externalKey: 'talentmaster:2026-11:sibbovargarna', seuraId: 'sibbovargarna', seuraNimi: 'Sibbo-Vargarna', suorituspaiva: '2026-11-30', viitteenne: '', muistiinpano: '', summa_snt: 13100 });
    expect(l.rivit).toEqual([
      { kuvaus: 'TalentMaster seuralisenssi 11/2026', maara: 1, yksikko: 'kk', ahinta_snt: 8000 },
      { kuvaus: 'TalentMaster pelaajalisenssit 11/2026, 2014 Blå', maara: 7, yksikko: 'pelaaja', ahinta_snt: 100 },
      { kuvaus: 'TalentMaster pelaajalisenssit 11/2026, P10 (30 pelaajaa, joukkuekatto)', maara: 1, yksikko: 'joukkue', ahinta_snt: 2500 },
      { kuvaus: 'TalentMaster pelaajalisenssit 11/2026, P12', maara: 15, yksikko: 'pelaaja', ahinta_snt: 100 },
      { kuvaus: 'TalentMaster pelaajalisenssit 11/2026, T12', maara: 4, yksikko: 'pelaaja', ahinta_snt: 100 },
    ]);
    expect(r.yhteenveto).toEqual({ laskuja: 1, summa_snt: 13100, lahde: 'snapshot' });
    expect(r.tiedosto).toBe('talentmaster_laskut_2026-11.json');
  });
  it('tiedosto: UTF-8 ilman BOM:ia, sisennys 2, ei asiakas-, alv-, laskunumero- eikä viitenumerotietoja', () => {
    const r = vie(sibboMarras());
    expect(r.json.charCodeAt(0)).toBe(0x7B); expect(r.json).toContain('\n  "muoto": "talentmaster-laskut/1"');
    expect(r.json).not.toMatch(/alv|asiakas|laskunumero|viitenumero|ytunnus/i);
  });
  it('esikatselu: yksi seura, lahde esikatselu, tiedostonimi _{seuraId}_esikatselu', () => {
    const r = vie(sibboMarras(), { esikatselu: true });
    expect(JSON.parse(r.json).lahde).toBe('esikatselu'); expect(r.tiedosto).toBe('talentmaster_laskut_2026-11_sibbovargarna_esikatselu.json');
    const kaksi = vie([sibboMarras(), Object.assign(sibboMarras(), { seuraId: 'fcl' })], { esikatselu: true });
    expect(kaksi.ok).toBe(false); expect(kaksi.virheet[0]).toMatch(/vain yhden seuran/);
  });
});

describe('säännöt', () => {
  const perus = (o) => snapshot(L.tmLaskutusLaske(Object.assign({ kk: '2026-12', seuraId: 'sibbovargarna', asetukset: AS(),
    joukkueet: [{ id: 'a', nimi: 'Sibbo-Vargarna P13', laskutustila: 'aktiivinen' }], kayttajat: [valm('a')], pelaajat: pelaajia('a', 5) }, o)));
  it('ei sopimusta → ei laskua; vain sopimukseton seura → virhe "ei laskutettavia"', () => {
    const t = perus({ asetukset: AS({ laskutettava: false }) });
    const r = vie(t); expect(r.ok).toBe(false); expect(r.virheet[0]).toMatch(/Ei laskutettavia/);
    const r2 = vie([t, Object.assign(perus(), { seuraId: 'fcl' })]); expect(r2.ok).toBe(true); expect(JSON.parse(r2.json).laskut.map((l) => l.seuraId)).toEqual(['fcl']);
  });
  it('yhteensa 0 € (sopimus, lisenssi 0) → ei laskua', () => {
    const r = vie(perus({ asetukset: AS({ seuralisenssi_snt: 0, hinta_pelaaja_snt: 0 }) })); expect(r.ok).toBe(false);
  });
  it('ei katto → maara = maksulliset, yksikko pelaaja; nimen etuliite pois', () => {
    const l = JSON.parse(vie(perus()).json).laskut[0];
    expect(l.rivit[1]).toEqual({ kuvaus: 'TalentMaster pelaajalisenssit 12/2026, P13', maara: 5, yksikko: 'pelaaja', ahinta_snt: 100 });
    expect(l.suorituspaiva).toBe('2026-12-31');
  });
  it('ilman valmentajaa → esto ja joukkueen nimi; ika_puuttuu → vain varoitus', () => {
    const t = perus({ joukkueet: [{ id: 'a', nimi: 'Sibbo-Vargarna P13', laskutustila: 'aktiivinen' }, { id: 'b', nimi: 'Sibbo-Vargarna T11', laskutustila: 'aktiivinen' }], pelaajat: [...pelaajia('a', 5), ...pelaajia('b', 3)] });
    const r = vie(t); expect(r.ok).toBe(false); expect(r.json).toBe(null); expect(r.virheet[0]).toMatch(/ilman valmentajaa.*Sibbo-Vargarna T11/);
    const ip = vie(perus({ pelaajat: [...pelaajia('a', 4), ...pelaajia('a', 1, { syntymaVuosi: undefined })] }));
    expect(ip.ok).toBe(true); expect(ip.varoitukset[0]).toMatch(/syntymävuosi puuttuu 1/); expect(JSON.parse(ip.json).laskut[0].rivit[1].maara).toBe(5);
  });
  it('summan tarkistus: peukaloitu yhteensa tai joukkueen summa → ei tiedostoa', () => {
    const t = perus(); t.yhteensa_snt += 1;
    const r = vie(t); expect(r.ok).toBe(false); expect(r.virheet[0]).toMatch(/rivien summa 8500 snt ≠ snapshotin yhteensä 8501/);
    const t2 = perus(); t2.joukkueet[0].summa_snt = 600; t2.yhteensa_snt = 8600;
    expect(vie(t2).virheet[0]).toMatch(/5 × 100 snt ≠ joukkueen summa 600/);
  });
  it('useita kuukausia → virhe; tyhjä → virhe', () => {
    expect(vie([perus(), sibboMarras()]).virheet[0]).toMatch(/useita kuukausia/); expect(L.tmLaskutusTilipaivaJson([], NIMET).ok).toBe(false);
  });
  it('viitteenne opts.viitteet:stä (trim); yli 70 merkkiä → virhe', () => {
    expect(JSON.parse(vie(perus(), { viitteet: { sibbovargarna: '  Kustannuspaikka 42 ' } }).json).laskut[0].viitteenne).toBe('Kustannuspaikka 42');
    expect(vie(perus(), { viitteet: { sibbovargarna: 'x'.repeat(71) } }).virheet[0]).toMatch(/viitteenne yli 70/);
  });
});

describe('apurit', () => {
  it('suorituspäivä: kuukauden viimeinen, helmikuu + karkausvuosi', () => {
    expect(L.tmLaskutusKkViimeinen('2027-02')).toBe('2027-02-28'); expect(L.tmLaskutusKkViimeinen('2028-02')).toBe('2028-02-29');
    expect(L.tmLaskutusKkViimeinen('2026-12')).toBe('2026-12-31'); expect(L.tmLaskutusKkViimeinen('2026-04')).toBe('2026-04-30'); expect(L.tmLaskutusKkViimeinen('2026-13')).toBe(null);
  });
  it('joukkueen nimen etuliite: vain kokonainen seuran nimi + erotin, ei tyhjäksi', () => {
    const f = L.tmLaskutusJoukkueNimi;
    expect(f('Sibbo-Vargarna P10', 'Sibbo-Vargarna')).toBe('P10'); expect(f('2014 Blå', 'Sibbo-Vargarna')).toBe('2014 Blå');
    expect(f('Sibbo-VargarnaX', 'Sibbo-Vargarna')).toBe('Sibbo-VargarnaX'); expect(f('Sibbo-Vargarna', 'Sibbo-Vargarna')).toBe('Sibbo-Vargarna');
    expect(f('sibbo-vargarna – T12', 'Sibbo-Vargarna')).toBe('T12'); expect(f('P10', '')).toBe('P10');
  });
  it('viitteenne-validointi tmLaskutusAsetukset:ssa (valinnainen, max 70, laskentaan ei vaikutusta)', () => {
    expect(L.tmLaskutusAsetukset(null, {}).asetukset.viitteenne).toBe('');
    expect(L.tmLaskutusAsetukset(null, { viitteenne: null }).ok).toBe(true);
    expect(L.tmLaskutusAsetukset(null, { viitteenne: 'x'.repeat(70) }).ok).toBe(true);
    expect(L.tmLaskutusAsetukset(null, { viitteenne: 'x'.repeat(71) })).toMatchObject({ ok: false, virhe: 'viitteenne yli 70 merkkiä' });
    expect(L.tmLaskutusAsetukset(null, { viitteenne: 42 }).ok).toBe(false);
    const t = L.tmLaskutusLaske({ kk: '2026-11', seuraId: 's', asetukset: AS({ viitteenne: 'abc' }), joukkueet: [], kayttajat: [], pelaajat: [] });
    expect(JSON.stringify(t)).not.toContain('viitteenne');   // ei snapshotiin
  });
});

/* Admin: nappi, yhteenveto confirmiin, esto ei lataa */
function snap(docs) { return { docs: docs.map(([id, d]) => ({ id, data: () => d })) }; }
function mockDb(data) {
  const kok = (polku) => ({
    get: async () => snap(Object.keys(data).filter((k) => k.startsWith(polku + '/') && !k.slice(polku.length + 1).includes('/')).map((k) => [k.slice(polku.length + 1), data[k]])),
    doc: (id) => { const p = polku + '/' + id; return { get: async () => ({ exists: p in data, data: () => data[p] }), collection: (c) => kok(p + '/' + c) }; },
  });
  return { collection: (c) => kok(c) };
}
const dom = () => { const el = { innerHTML: '', _s: { innerHTML: '' }, querySelector: (q) => (q === '#laskutusSisalto' ? el._s : q === '#laskutusSeura' ? { value: 'sibbovargarna' } : q === '#laskutusKk' ? { value: '2026-11' } : null) }; return el; };

describe('Admin "⬇ Tilipäivä (JSON)"', () => {
  const env = (data, o) => { const d = dom(); return Object.assign({ db: mockDb(data), FieldValue: {}, alue: () => d, seurat: () => [{ id: 'sibbovargarna', nimi: 'Sibbo-Vargarna' }], uid: () => 'sa', tuoreToken: async () => {}, toast: () => {}, vahvista: () => true, lataaTiedosto: () => {} }, o); };
  it('Tallennetut → confirm-yhteenveto → lataus application/json; viitteenne asetuksista', async () => {
    const data = { 'laskutus/2026-11/seurat/sibbovargarna': sibboMarras(), 'laskutus_asetukset/sibbovargarna': { laskutettava: true, sopimus_alkaen: '2026-11', viitteenne: 'Kansli' } };
    let tiedosto = null, kysytty = null;
    const e = env(data, { vahvista: (t) => { kysytty = t; return true; }, lataaTiedosto: (n, s, ty) => { tiedosto = { n, s, ty }; } }), v = A.tmLaskutusAdmin(e);
    v.render(); expect(e.alue().innerHTML).toContain('onclick="laskutusTilipaiva()"'); expect(e.alue().innerHTML).toContain('⬇ Tilipäivä (JSON)');
    await v.tallennetut(); const r = await v.tilipaiva();
    expect(r.ok).toBe(true); expect(kysytty).toMatch(/1 laskua, yhteensä 131,00 €, lähde snapshot/);
    expect(tiedosto.n).toBe('talentmaster_laskut_2026-11.json'); expect(tiedosto.ty).toBe('application/json;charset=utf-8'); expect(tiedosto.s.charCodeAt(0)).toBe(0x7B);
    expect(JSON.parse(tiedosto.s).laskut[0].viitteenne).toBe('Kansli');
  });
  it('esto (ilman valmentajaa) → virhe-toast, ei confirmia eikä latausta; peruttu confirm → ei latausta', async () => {
    const t = sibboMarras(); t.varoitukset.ilman_valmentajaa = ['t12'];
    const toastit = []; let ladattu = 0, kysytty = 0;
    const e = env({ 'laskutus/2026-11/seurat/sibbovargarna': t }, { toast: (x, ty) => toastit.push([x, ty]), vahvista: () => { kysytty++; return true; }, lataaTiedosto: () => { ladattu++; } }), v = A.tmLaskutusAdmin(e);
    v.render(); await v.tallennetut(); await v.tilipaiva();
    expect(ladattu).toBe(0); expect(kysytty).toBe(0); expect(toastit[0][1]).toBe('virhe'); expect(toastit[0][0]).toMatch(/ilman valmentajaa.*T12/);
    const e2 = env({ 'laskutus/2026-11/seurat/sibbovargarna': sibboMarras() }, { vahvista: () => false, lataaTiedosto: () => { ladattu++; } }), v2 = A.tmLaskutusAdmin(e2);
    v2.render(); await v2.tallennetut(); await v2.tilipaiva(); expect(ladattu).toBe(0);
  });
  it('Admin.html: globaali + lataaTiedosto välittää tyypin', () => {
    const H = readFileSync('TalentMaster_Admin.html', 'utf8');
    expect(H).toContain('window.laskutusTilipaiva = () => _lask().tilipaiva();'); expect(H).toContain("type: tyyppi || 'text/csv;charset=utf-8'");
  });
});
