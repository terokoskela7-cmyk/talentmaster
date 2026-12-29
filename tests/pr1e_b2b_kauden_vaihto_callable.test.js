import { describe, test, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const KV = require('../functions/kauden_vaihto.js');
const { luo } = require('./helpers/muisti_firestore.js');

class HttpsError extends Error { constructor(code, msg, details) { super(msg); this.code = code; this.details = details; } }
const NYT = Date.parse('2026-12-29T12:00:00Z');
const ROOLIT = { 'uid-vp': 'vp', 'uid-utj': 'urheilutoimenjohtaja', 'uid-sa': 'superadmin', 'uid-valm': 'valmentaja', 'uid-sih': 'seurasihteeri', 'uid-muu': null };
const S = 'seurat/kpv';

function alku(laskutus) {
  return {
    [S]: { nimi: 'KPV' },
    [S + '/joukkueet/kpv_u12']: { nimi: 'KPV P12', ikaryhma: 'P12', vuosi: 2014, laskutustila: 'aktiivinen', demo: false },
    [S + '/joukkueet/kpv_u13']: { nimi: 'KPV P13', ikaryhma: 'P13', vuosi: '2013', laskutustila: 'aktiivinen', laskutustila_muutettu: 'x', laskutus_aktivoitu: 'y', laskutus_vastuuvalmentaja_ok: true },
    [S + '/joukkueet/kpv_t18']: { nimi: 'KPV T18', vuosi: 2010 },
    [S + '/joukkueet/edustus']: { nimi: 'Edustus' },
    [S + '/joukkueet/sib_bl']: { nimi: 'Sibbo 2014 Blå', ikaryhma: 'P12', vuosi: 2014 },
    [S + '/pelaajat/p1']: { joukkue: 'KPV P13', joukkueNimi: 'KPV P13', joukkueet: ['kpv_u12', 'kpv_u13'], joukkueetNimet: ['KPV P12', 'KPV P13'] },
    [S + '/pelaajat/p2']: { joukkue: 'KPV P12', joukkueNimi: 'KPV P12', joukkueet: ['kpv_u12'], joukkueetNimet: ['KPV P12'] },
    [S + '/pelaajat/p3']: { joukkue: 'KPV P13', joukkueNimi: 'KPV P13', joukkueet: ['kpv_u13'], joukkueetNimet: ['KPV P13'] },
    [S + '/pelaajat/p4']: { joukkue: 'KPV P12', joukkueNimi: 'KPV P12', joukkueet: ['kpv_u12', 'kpv_u13'], joukkueetNimet: ['KPV P12', 'KPV P13'] },   // ensisijainen = vanhempi → uusi nimi on toisen joukkueen vanha nimi (ketjuvaara)
    [S + '/kayttajat/c1']: { rooli: 'valmentaja', joukkueet: ['kpv_u13'], joukkueNimi: 'KPV P13', joukkueetNimet: ['KPV P13'] },
    [S + '/kalenteri/e1']: { joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', pvm: '2027-01-10' },
    [S + '/kalenteri/e2']: { joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', pvm: '2026-12-01' },
    [S + '/kalenteri/e3']: { joukkue: null, joukkueet: ['kpv_u12', 'kpv_u13'], joukkue_nimi: 'KPV P12 · KPV P13', pvm: '2027-02-01' },
    'laskutus_asetukset/kpv': laskutus === undefined ? { laskutettava: true, sopimus_alkaen: '2027-01' } : laskutus,
  };
}
function ymp(a) {
  const f = luo(a || alku());
  const deps = { db: f.db, FieldValue: f.FieldValue, HttpsError, nyt: () => NYT, loki: { error: () => {} },
    tarkistaOikeus: async (uid) => (ROOLIT[uid] ? { sallittu: true, rooli: ROOLIT[uid] } : { sallittu: false }) };
  const kutsu = (uid, data) => KV.kasittelija(deps)(Object.assign({ seuraId: 'kpv', kohdekausi: 2027 }, data), uid ? { auth: { uid, token: {} } } : null);
  return { f, deps, kutsu };
}
const KOKO = (f) => { const o = {}; f.data.forEach((v, k) => { if (k.startsWith('audit/')) return; o[k] = JSON.parse(JSON.stringify(v, (a, b) => (b && b.__ts ? 'TS' : b))); delete o[k].muokattu; }); return o; };
const odota = async (p) => { try { await p; return null; } catch (e) { return e; } };

describe('1 · callable: oikeudet (valmentajan ja vp:n roolilla)', () => {
  test('valmentaja, seurasihteeri, ei-oikeutettu ja kirjautumaton hylätään; mitään ei kirjoiteta', async () => {
    const { f, kutsu } = ymp();
    for (const uid of ['uid-valm', 'uid-sih', 'uid-muu']) { const e = await odota(kutsu(uid, { toiminto: 'suorita' })); expect(e && e.code).toBe('permission-denied'); }
    expect((await odota(kutsu(null, { toiminto: 'suorita' }))).code).toBe('unauthenticated');
    expect(f.kirjoitukset).toEqual([]);
  });
  test('vp, urheilutoimenjohtaja ja SA pääsevät esikatseluun', async () => {
    const { kutsu } = ymp();
    for (const uid of ['uid-vp', 'uid-utj', 'uid-sa']) expect((await kutsu(uid, { toiminto: 'esikatselu' })).rivit.length).toBe(5);
  });
  test('virheellinen kohdekausi ja toiminto', async () => {
    const { kutsu } = ymp();
    expect((await odota(kutsu('uid-vp', { toiminto: 'suorita', kohdekausi: 'x' }))).code).toBe('invalid-argument');
    expect((await odota(kutsu('uid-vp', { toiminto: 'poista' }))).code).toBe('invalid-argument');
  });
});

describe('esikatselu', () => {
  test('tilat, ehdotukset ja määrät (pelaajat, henkilöt, tulevat tapahtumat)', async () => {
    const { kutsu } = ymp(); const r = await kutsu('uid-vp', { toiminto: 'esikatselu' });
    const t = (id) => r.rivit.find((x) => x.id === id);
    expect(t('kpv_u12')).toMatchObject({ tila: 'ehdotus', ehdotus: 'KPV P13', ikaryhmaEhdotus: 'P13' });
    expect(t('kpv_u13')).toMatchObject({ tila: 'ehdotus', ehdotus: 'KPV P14' });
    expect(t('kpv_t18').tila).toBe('tarkista'); expect(t('edustus').tila).toBe('ei_muutosta');
    expect(t('sib_bl')).toMatchObject({ nimiTila: 'ei_ikaa', ikaryhmaEhdotus: 'P13', tila: 'ehdotus' });
    expect(r.maarat).toEqual({ joukkueita: 3, pelaajia: 4, henkiloita: 1, tapahtumia: 2 });
    expect(r.esteet).toEqual([]);
  });
});

describe('suoritus', () => {
  test('nimet ja ikaryhmä vaihtuvat, tunnisteet ja laskutus eivät; nimikopiot tunnisteen mukaan; menneet tapahtumat säilyttävät nimen', async () => {
    const { f, kutsu } = ymp(); const ennen = KOKO(f);
    await kutsu('uid-vp', { toiminto: 'suorita' });
    const j = (id) => f.lue(S + '/joukkueet/' + id);
    expect(j('kpv_u12')).toMatchObject({ nimi: 'KPV P13', ikaryhma: 'P13' }); expect(j('kpv_u13')).toMatchObject({ nimi: 'KPV P14', ikaryhma: 'P14' });
    expect(j('sib_bl')).toMatchObject({ nimi: 'Sibbo 2014 Blå', ikaryhma: 'P13' });
    expect(j('kpv_t18').nimi).toBe('KPV T18'); expect(j('edustus').nimi).toBe('Edustus');
    expect(Object.keys(KOKO(f)).sort()).toEqual(Object.keys(ennen).sort());   // ei uusia eikä poistuneita dokumentteja → tunnisteet ennallaan
    const p1 = f.lue(S + '/pelaajat/p1');
    expect(p1.joukkueetNimet).toEqual(['KPV P13', 'KPV P14']); expect(p1.joukkue).toBe('KPV P14'); expect(p1.joukkueet).toEqual(['kpv_u12', 'kpv_u13']);
    expect(f.lue(S + '/pelaajat/p2')).toMatchObject({ joukkue: 'KPV P13', joukkueetNimet: ['KPV P13'] });
    expect(f.lue(S + '/pelaajat/p4')).toMatchObject({ joukkue: 'KPV P13', joukkueNimi: 'KPV P13', joukkueetNimet: ['KPV P13', 'KPV P14'] });   // ensisijainen P12 → P13 (ei P14)
    expect(f.lue(S + '/kayttajat/c1')).toMatchObject({ joukkueNimi: 'KPV P14', joukkueetNimet: ['KPV P14'], joukkueet: ['kpv_u13'], rooli: 'valmentaja' });
    expect(f.lue(S + '/kalenteri/e1').joukkue_nimi).toBe('KPV P14'); expect(f.lue(S + '/kalenteri/e2').joukkue_nimi).toBe('KPV P13');
    expect(f.lue(S + '/kalenteri/e3').joukkue_nimi).toBe('KPV P13 · KPV P14');
    // laskutus: kentät ja dokumentit koskemattomia
    expect(j('kpv_u13')).toMatchObject({ laskutustila: 'aktiivinen', laskutustila_muutettu: 'x', laskutus_aktivoitu: 'y', laskutus_vastuuvalmentaja_ok: true });
    expect(j('kpv_u12')).toMatchObject({ laskutustila: 'aktiivinen', demo: false });
    expect(f.kirjoitukset.filter((p) => p.startsWith('laskutus'))).toEqual([]);
    expect(f.lue('laskutus_asetukset/kpv')).toEqual(ennen['laskutus_asetukset/kpv']);
  });
  test('uusi ajo ei nosta ikää toista kertaa (P14 ei muutu P15:ksi)', async () => {
    const { f, kutsu } = ymp(); await kutsu('uid-vp', { toiminto: 'suorita' }); const valissa = KOKO(f); const n = f.kirjoitukset.length;
    const r = await kutsu('uid-vp', { toiminto: 'suorita' });
    expect(KOKO(f)).toEqual(valissa); expect(f.kirjoitukset.length).toBe(n); expect(r).toEqual({ joukkueita: 0, pelaajia: 0, henkiloita: 0, tapahtumia: 0 });
    const es = await kutsu('uid-vp', { toiminto: 'esikatselu' }); expect(es.rivit.find((x) => x.id === 'kpv_u13')).toMatchObject({ tila: 'valmis', nimi: 'KPV P14' });
  });
  test('keskeytys erien välissä: uusi ajo jatkaa ja lopputulos = keskeytyksetön (myös pelaajien nimikopiot)', async () => {
    const puhdas = ymp(); await puhdas.kutsu('uid-vp', { toiminto: 'suorita' }); const odotettu = KOKO(puhdas.f);
    for (let n = 1; n <= 14; n++) {
      const { f, deps, kutsu } = ymp();
      const nytMs = NYT, valinta = undefined;
      const e = await odota(KV.suorita(deps, 'kpv', 2027, valinta, nytMs, { eraKoko: 1, keskeytaEraN: n }));
      if (e) expect(e.message).toBe('KESKEYTYS_TESTI');
      await kutsu('uid-vp', { toiminto: 'suorita' });
      expect(KOKO(f), 'keskeytys erässä ' + n).toEqual(odotettu);
    }
  });
});

describe('3 · esteet', () => {
  test('laskutus: sopimus alkanut, joulukuun raportti puuttuu → estetty, ei kirjoituksia', async () => {
    const { f, kutsu } = ymp(alku({ laskutettava: true, sopimus_alkaen: '2026-11' }));
    const e = await odota(kutsu('uid-vp', { toiminto: 'suorita' }));
    expect(e.code).toBe('failed-precondition'); expect(e.details.esteet[0]).toMatchObject({ koodi: 'laskutus', syy: 'raportti_puuttuu', kk: '2026-12' }); expect(f.kirjoitukset).toEqual([]);
    expect((await kutsu('uid-vp', { toiminto: 'esikatselu' })).esteet[0].koodi).toBe('laskutus');
  });
  test('laskutus: raportti tallennettu → sallittu; sopimus alkaa 2027-01 → sallittu ilman raporttia', async () => {
    const a = alku({ laskutettava: true, sopimus_alkaen: '2026-11' }); a['laskutus/2026-12/seurat/kpv'] = { yhteensa_snt: 1 };
    const ok = ymp(a); expect((await ok.kutsu('uid-vp', { toiminto: 'suorita' })).joukkueita).toBe(3);
    const tammi = ymp(alku({ laskutettava: true, sopimus_alkaen: '2027-01' })); expect((await tammi.kutsu('uid-vp', { toiminto: 'suorita' })).joukkueita).toBe(3);
    const pilotti = ymp(alku(null)); expect((await pilotti.kutsu('uid-vp', { toiminto: 'suorita' })).joukkueita).toBe(3);
  });
  test('nimi tunnisteen paikalla (pelaajat/kayttajat joukkueet[]) estää; korjaa_nimet muuttaa tunnisteiksi; sen jälkeen vaihto onnistuu', async () => {
    const a = alku(); a[S + '/pelaajat/p2'].joukkueet = ['KPV P12']; a[S + '/kayttajat/c1'].joukkueet = ['KPV P13'];
    const { f, kutsu } = ymp(a);
    const e = await odota(kutsu('uid-vp', { toiminto: 'suorita' }));
    expect(e.details.esteet.find((x) => x.koodi === 'nimi_tunnisteen_paikalla')).toMatchObject({ pelaajia: 1, henkiloita: 1 }); expect(f.kirjoitukset).toEqual([]);
    expect(await kutsu('uid-vp', { toiminto: 'korjaa_nimet' })).toEqual({ pelaajia: 1, henkiloita: 1 });
    expect(f.lue(S + '/pelaajat/p2').joukkueet).toEqual(['kpv_u12']); expect(f.lue(S + '/kayttajat/c1').joukkueet).toEqual(['kpv_u13']);
    expect((await kutsu('uid-vp', { toiminto: 'suorita' })).joukkueita).toBe(3);
  });
  test('tuleva tapahtuma pelkällä nimellä tai nimellä tunnisteen paikalla estää; menneet eivät', async () => {
    const a = alku(); a[S + '/kalenteri/e4'] = { joukkue_nimi: 'KPV P13', pvm: '2027-03-01' };
    expect((await odota(ymp(a).kutsu('uid-vp', { toiminto: 'suorita' }))).details.esteet.find((x) => x.koodi === 'tapahtuma_nimi_tunnisteen_paikalla').tapahtumia).toBe(1);
    const b = alku(); b[S + '/kalenteri/e5'] = { joukkue: 'KPV P13', pvm: '2027-03-01' };
    expect((await odota(ymp(b).kutsu('uid-vp', { toiminto: 'suorita' }))).details.esteet[0].koodi).toBe('tapahtuma_nimi_tunnisteen_paikalla');
    const c = alku(); c[S + '/kalenteri/e6'] = { joukkue_nimi: 'KPV P13', pvm: '2026-11-01' };
    expect((await ymp(c).kutsu('uid-vp', { toiminto: 'suorita' })).joukkueita).toBe(3);
  });
  test('kaksi samannimistä joukkuetta lopputuloksessa estää', async () => {
    const { f, kutsu } = ymp();
    const e = await odota(kutsu('uid-vp', { toiminto: 'suorita', rivit: [{ id: 'kpv_u12' }] }));   // vain P12 → P13, P13 jää → tupla
    expect(e.details.esteet).toEqual([{ koodi: 'tuplat', nimet: ['KPV P13'] }]); expect(f.kirjoitukset).toEqual([]);
  });
});

describe('rivien valinta', () => {
  test('"Tarkista käsin" jää pois; mukaan vain jos käyttäjä kirjoittaa nimen itse (ikaryhmää ei kosketa)', async () => {
    const { f, kutsu } = ymp();
    await kutsu('uid-vp', { toiminto: 'suorita', rivit: [{ id: 'kpv_t18' }, { id: 'kpv_u12' }, { id: 'kpv_u13' }] });
    expect(f.lue(S + '/joukkueet/kpv_t18').nimi).toBe('KPV T18');
    await kutsu('uid-vp', { toiminto: 'suorita', rivit: [{ id: 'kpv_t18', nimi: 'KPV T17' }] });
    expect(f.lue(S + '/joukkueet/kpv_t18')).toMatchObject({ nimi: 'KPV T17' }); expect(f.lue(S + '/joukkueet/kpv_t18').ikaryhma).toBeUndefined();
  });
  test('muokattu ehdotus voittaa; tyhjä tai liian pitkä nimi hylätään; vieras tunniste ei kirjoita mitään', async () => {
    const { f, kutsu } = ymp();
    await kutsu('uid-vp', { toiminto: 'suorita', rivit: [{ id: 'kpv_u12', nimi: 'KPV P13 Valkoinen' }, { id: 'kpv_u13' }, { id: 'ei_ole', nimi: 'X' }, { id: 'edustus', nimi: '' }] });
    expect(f.lue(S + '/joukkueet/kpv_u12').nimi).toBe('KPV P13 Valkoinen'); expect(f.lue(S + '/joukkueet/edustus').nimi).toBe('Edustus');
    expect(f.kirjoitukset.some((p) => p.includes('ei_ole'))).toBe(false);
  });
});
