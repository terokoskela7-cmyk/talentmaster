import { describe, test, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const KV = require('../functions/kauden_vaihto.js');
const { luo } = require('./helpers/muisti_firestore.js');

/* PR #1423 katselmointi 29.12.2026, kohdat 1–5 (testi ensin: kaatuu ennen korjausta). Valmentajan ja vp:n roolilla. */
class HttpsError extends Error { constructor(code, msg, details) { super(msg); this.code = code; this.details = details; } }
const S = 'seurat/x';
const ROOLIT = { 'uid-vp': 'vp', 'uid-valm': 'valmentaja' };
function ymp(a, nyt) {
  const f = luo(a), n = nyt || Date.parse('2026-12-29T12:00:00Z');
  const deps = { db: f.db, FieldValue: f.FieldValue, HttpsError, nyt: () => n, loki: { error: () => {} }, tarkistaOikeus: async (uid) => (ROOLIT[uid] ? { sallittu: true, rooli: ROOLIT[uid] } : { sallittu: false }) };
  const kutsu = (uid, data) => KV.kasittelija(deps)(Object.assign({ seuraId: 'x', kohdekausi: 2027 }, data), { auth: { uid, token: {} } });
  return { f, kutsu };
}
const odota = async (p) => { try { await p; return null; } catch (e) { return e; } };
const alku = () => ({
  [S]: { nimi: 'X' },
  [S + '/joukkueet/x_p12']: { nimi: 'X P12', ikaryhma: 'P12', vuosi: 2014 },
  [S + '/joukkueet/x_p13']: { nimi: 'X P13', ikaryhma: 'P13', vuosi: 2013 },
  [S + '/pelaajat/pa']: { joukkue: 'X P13', joukkueNimi: 'X P13', joukkueet: ['x_p13'], joukkueetNimet: ['X P13'] },
  [S + '/pelaajat/pb']: { joukkue: 'X P12', joukkueNimi: 'X P12', joukkueet: ['x_p12'], joukkueetNimet: ['X P12'] },
  [S + '/kayttajat/c1']: { rooli: 'valmentaja', joukkueet: ['x_p12', 'x_p13'], joukkueNimi: 'X P12', joukkueetNimet: ['X P12', 'X P13'] },
});

describe('1 · osittainen vaihto: ensin x_p13, sitten x_p12', () => {
  test('kahden joukkueen valmentaja saa molemmat uudet nimet (vp ajaa)', async () => {
    const { f, kutsu } = ymp(alku());
    await kutsu('uid-vp', { toiminto: 'suorita', rivit: [{ id: 'x_p13' }] });
    await kutsu('uid-vp', { toiminto: 'suorita', rivit: [{ id: 'x_p12' }] });
    expect(f.lue(S + '/joukkueet/x_p12').nimi).toBe('X P13'); expect(f.lue(S + '/joukkueet/x_p13').nimi).toBe('X P14');
    expect(f.lue(S + '/kayttajat/c1')).toMatchObject({ joukkueetNimet: ['X P13', 'X P14'], joukkueNimi: 'X P13', joukkueet: ['x_p12', 'x_p13'], rooli: 'valmentaja' });
    expect(f.lue(S + '/pelaajat/pa')).toMatchObject({ joukkue: 'X P14', joukkueetNimet: ['X P14'] });
    expect(f.lue(S + '/pelaajat/pb')).toMatchObject({ joukkue: 'X P13', joukkueetNimet: ['X P13'] });
  });
  test('väärä järjestys (x_p12 ensin) estyy tuplana (X P13 olisi kahdesti) eikä kirjoita mitään', async () => {
    const { f, kutsu } = ymp(alku());
    const e = await odota(kutsu('uid-vp', { toiminto: 'suorita', rivit: [{ id: 'x_p12' }] }));
    expect(e.code).toBe('failed-precondition'); expect(e.details.esteet[0].koodi).toBe('tuplat'); expect(f.kirjoitukset).toEqual([]);
  });
});

describe('2 · kirjoitusvirheen korjaus', () => {
  test('"X P41" → "X P14" korjautuu joukkueelle ja pelaajille; merkki tallentaa pääjoukkueen tunnisteen', async () => {
    const { f, kutsu } = ymp(alku());
    await kutsu('uid-vp', { toiminto: 'suorita', rivit: [{ id: 'x_p13', nimi: 'X P41' }] });
    expect(f.lue(S + '/pelaajat/pa')).toMatchObject({ joukkue: 'X P41', joukkueetNimet: ['X P41'] });
    expect(f.lue(S + '/pelaajat/pa').kauden_vaihto).toEqual({ kausi: 2027, paa: 'x_p13' });
    await kutsu('uid-vp', { toiminto: 'suorita', rivit: [{ id: 'x_p13', nimi: 'X P14' }] });
    expect(f.lue(S + '/joukkueet/x_p13').nimi).toBe('X P14');
    expect(f.lue(S + '/pelaajat/pa')).toMatchObject({ joukkue: 'X P14', joukkueNimi: 'X P14', joukkueetNimet: ['X P14'] });
    expect(f.lue(S + '/kayttajat/c1').joukkueetNimet).toEqual(['X P12', 'X P14']);
  });
  test('sama ajo kahdesti antaa saman tuloksen (ei kirjoituksia toisella kerralla)', async () => {
    const { f, kutsu } = ymp(alku());
    await kutsu('uid-vp', { toiminto: 'suorita' }); const tila = JSON.stringify([...f.data].filter(([k]) => !k.startsWith('audit/'))); const n = f.kirjoitukset.length;
    await kutsu('uid-vp', { toiminto: 'suorita' });
    expect(JSON.stringify([...f.data].filter(([k]) => !k.startsWith('audit/')))).toBe(tila); expect(f.kirjoitukset.length).toBe(n);
  });
});

describe('3 · yhden joukkueen pelaajan nimi asetetaan tunnisteen mukaan', () => {
  test('vanha nimi "X U13" → uusi nimi, vaikka vanha ei vastaa joukkueen nimeä', async () => {
    const a = alku(); a[S + '/pelaajat/pa'] = { joukkue: 'X U13', joukkueNimi: 'X U13', joukkueet: ['x_p13'], joukkueetNimet: ['X P13'] };
    const { f, kutsu } = ymp(a);
    await kutsu('uid-vp', { toiminto: 'suorita' });
    expect(f.lue(S + '/pelaajat/pa')).toMatchObject({ joukkue: 'X P14', joukkueNimi: 'X P14', joukkueetNimet: ['X P14'] });
  });
});

describe('4 · kohdekausi: kuluva vuosi, 1.11. alkaen myös seuraava', () => {
  const kausi = async (nyt, k) => { const { kutsu } = ymp(alku(), Date.parse(nyt)); const e = await odota(kutsu('uid-vp', { toiminto: 'esikatselu', kohdekausi: k })); return e ? e.code : 'ok'; };
  test('tammikuu 2027: 2027 käy, 2028 ja 2026 eivät', async () => {
    expect(await kausi('2027-01-15T10:00:00Z', 2027)).toBe('ok'); expect(await kausi('2027-01-15T10:00:00Z', 2028)).toBe('invalid-argument'); expect(await kausi('2027-01-15T10:00:00Z', 2026)).toBe('invalid-argument');
  });
  test('31.10.2026 vain 2026; 1.11.2026 myös 2027 (Helsingin päivä)', async () => {
    expect(await kausi('2026-10-31T12:00:00Z', 2027)).toBe('invalid-argument'); expect(await kausi('2026-10-31T12:00:00Z', 2026)).toBe('ok');
    expect(await kausi('2026-11-01T12:00:00Z', 2027)).toBe('ok'); expect(await kausi('2026-10-31T22:30:00Z', 2027)).toBe('ok');   // klo 00.30 Suomessa = 1.11.
  });
  test('suorita noudattaa samaa rajaa; mitään ei kirjoiteta', async () => {
    const { f, kutsu } = ymp(alku(), Date.parse('2027-01-15T10:00:00Z'));
    expect((await odota(kutsu('uid-vp', { toiminto: 'suorita', kohdekausi: 2028 }))).code).toBe('invalid-argument'); expect(f.kirjoitukset).toEqual([]);
  });
});

describe('5 · audit-merkintä ennen muutoksia', () => {
  test('suorita: joukkueittain vanha ja uusi nimi, ei henkilöiden nimiä; ensimmäinen kirjoitus', async () => {
    const a = alku(); a[S + '/pelaajat/pa'].etunimi = 'Matti'; a[S + '/pelaajat/pa'].sukunimi = 'Meikäläinen';
    const { f, kutsu } = ymp(a);
    await kutsu('uid-vp', { toiminto: 'suorita' });
    expect(f.kirjoitukset[0].startsWith('audit/')).toBe(true);
    const rivi = f.lue(f.kirjoitukset[0]);
    expect(rivi).toMatchObject({ toiminto: 'kauden_vaihto', seuraId: 'x', tekija_uid: 'uid-vp', kohdekausi: 2027 });
    expect(rivi.joukkueet).toEqual(expect.arrayContaining([{ id: 'x_p12', vanha: 'X P12', uusi: 'X P13' }, { id: 'x_p13', vanha: 'X P13', uusi: 'X P14' }]));
    expect(rivi.maarat).toMatchObject({ joukkueita: 2, pelaajia: 2, henkiloita: 1 });
    expect(JSON.stringify(rivi)).not.toMatch(/Matti|Meikäläinen/);
  });
  test('korjaa_nimet kirjaa myös; estetty ajo ja tyhjä ajo eivät kirjaa', async () => {
    const a = alku(); a[S + '/pelaajat/pa'].joukkueet = ['X P13'];
    const { f, kutsu } = ymp(a);
    expect((await odota(kutsu('uid-vp', { toiminto: 'suorita' }))).code).toBe('failed-precondition'); expect(f.kirjoitukset).toEqual([]);
    await kutsu('uid-vp', { toiminto: 'korjaa_nimet' });
    const rivi = f.lue(f.kirjoitukset[0]); expect(rivi).toMatchObject({ toiminto: 'kauden_vaihto_korjaa_nimet', tekija_uid: 'uid-vp', maarat: { pelaajia: 1, henkiloita: 0 } });
    expect(rivi.joukkueet).toEqual([{ id: 'x_p13', vanha: 'X P13', uusi: 'x_p13' }]);
    const n = f.kirjoitukset.length; await kutsu('uid-vp', { toiminto: 'korjaa_nimet' }); expect(f.kirjoitukset.length).toBe(n);
  });
  test('valmentaja ei pääse kirjaamaan (hylätään ennen audit-riviä)', async () => {
    const { f, kutsu } = ymp(alku()); expect((await odota(kutsu('uid-valm', { toiminto: 'suorita' }))).code).toBe('permission-denied'); expect(f.kirjoitukset).toEqual([]);
  });
});
