/* K1 — pelikausi 1.11.–31.10. + kertymän luku kahdesta dokumentista.
   Elokuun virhe (28.12.2026): kertymädokumentti `kertyma_{kausi}` on säilytyslokero elo–heinä. Elokuun alussa heinäkuun viikot ovat edellisessä
   dokumentissa, mutta luku haki vain yhden → viikoilla 28–30 kolme harjoitusta ja viikolla 31 yksi, katsotaan 5.8.2027: näytti 1, oikea 10.
   Testi käyttää samaa dataa ja samoja lukijoita kuin sivut: valmentaja (tmKertymaLueKooste, suora luku), pelaaja ja huoltaja (callable haePelaajanKertyma). */
const fs = require('fs'), path = require('path');
const HK = require('../lib/tm_harjoituskertyma.js');
const FHK = require('../functions/harjoituskertyma.js');

const SID = 'demo', PID = 'p1';
const NYT = Date.parse('2027-08-05T09:00:00+03:00');   // torstai, ISO-viikko 31
const kori = (n) => ({ treeni: { paik: n, myoh: 0, poissa: { sairas: 0, estynyt: 0, muu: 0 }, ei_kirjattu: 0 }, omatoimi: { n: 0, min: 0 }, srpe: null });
const vk = (n) => HK.tmKertymaVkAvain('2027-' + n);   // apu: viikon avain päivästä

/* Viikko 27 (ma 5.7.) ei kuulu 4 viikon ikkunaan; 28–30 kolme kukin; viikko 31 (ma 2.8.) yksi. Heinäkuu → vanha dokumentti, elokuu → uusi. */
const VANHA = { kausi: '2026-27', viikot: { '2027-W27': kori(3), '2027-W28': kori(3), '2027-W29': kori(3), '2027-W30': kori(3) } };
const UUSI = { kausi: '2027-28', viikot: { '2027-W31': kori(1) } };

function fakeDb(dokit) {   // seurat/{sid}/pelaajat/{pid}/kooste/{id} + seurat/{sid}
  const lue = { n: 0, polut: [] };
  const doc = (polku, data) => ({ get: async () => { lue.n++; lue.polut.push(polku); const d = data[polku]; return { exists: d !== undefined, data: () => d }; }, collection: (c) => ({ doc: (id) => doc(polku + '/' + c + '/' + id, data) }) });
  const store = {}; Object.keys(dokit).forEach((id) => { store['seurat/' + SID + '/pelaajat/' + PID + '/kooste/' + id] = { kausi: dokit[id].kausi, viikot: dokit[id].viikot }; });
  store['seurat/' + SID + '/pelaajat/' + PID] = { etunimi: 'Testi', huoltajaEmail: 'huoltaja@example.com', suostumusTila: 'annettu' };
  store['seurat/' + SID] = { nimi: 'Demo' };
  const db = { collection: (c) => ({ doc: (id) => doc(c + '/' + id, store) }) };
  return { db, lue };
}
class HttpsError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

describe('K1 — elokuun virhe: heinäkuun viikot edellisessä dokumentissa', () => {
  const dokit = { 'kertyma_2026-27': VANHA, 'kertyma_2027-28': UUSI };

  it('valmentaja: 4 viikon yhteenveto 5.8.2027 = 10 (ei 1)', async () => {
    const { db } = fakeDb(dokit);
    const k = await HK.tmKertymaLueKooste(db, SID, PID, NYT);
    expect(k.vk4.treeni.paik).toBe(10);
    expect(k.vk4.treeni.lasna).toBe(10);
  });

  it('pelaaja ja huoltaja (callable) näkevät saman luvun kuin valmentaja', async () => {
    const { db } = fakeDb(dokit);
    const suoraan = await HK.tmKertymaLueKooste(db, SID, PID, NYT);
    const kas = FHK.luoKertymaKasittelija({ db, HttpsError, nyt: () => NYT });
    const pelaaja = await kas({ seuraId: SID, pelaajaId: PID }, { auth: { uid: 'x', token: { rooli: 'pelaaja', pelaajaSeuraId: SID, pelaajaId: PID } } });
    const huoltaja = await kas({ seuraId: SID, pelaajaId: PID }, { auth: { uid: 'h', token: { email: 'huoltaja@example.com', email_verified: true } } });
    expect(pelaaja.kertyma.vk4.treeni.paik).toBe(10);
    expect(huoltaja.kertyma.vk4.treeni.paik).toBe(10);
    expect(pelaaja.kertyma.vk4).toEqual(suoraan.vk4);
    expect(huoltaja.kertyma.kausi).toEqual(suoraan.kausi);
    expect(pelaaja.kertyma.viikot).toEqual(suoraan.viikot);
  });

  it('puuttuva toinen dokumentti ei kaada: luetaan se mitä on', async () => {
    const { db } = fakeDb({ 'kertyma_2027-28': UUSI });
    const k = await HK.tmKertymaLueKooste(db, SID, PID, NYT);
    expect(k.vk4.treeni.paik).toBe(1);
    const { db: db2 } = fakeDb({ 'kertyma_2026-27': VANHA });
    expect((await HK.tmKertymaLueKooste(db2, SID, PID, NYT)).vk4.treeni.paik).toBe(9);
  });

  it('rajaviikko kahdessa dokumentissa lasketaan kerran: voittaa dokumentti, johon maanantai kuuluu', async () => {
    // Viikko 31 (ma 2.8.2027) → uusi dokumentti. Täyttöskripti aloittaa 1.8. → vanhassa dokumentissa ei viikkoa; uudessa osittainen.
    // Päinvastoin viikko 30 (ma 26.7.): vanhassa täysi (3), uudessa ei. Tässä sama viikko molemmissa: voittaa maanantain dokumentti.
    const kaksi = { 'kertyma_2026-27': { kausi: '2026-27', viikot: { '2027-W30': kori(3), '2027-W31': kori(7) } }, 'kertyma_2027-28': { kausi: '2027-28', viikot: { '2027-W30': kori(1), '2027-W31': kori(1) } } };
    const { db } = fakeDb(kaksi);
    const k = await HK.tmKertymaLueKooste(db, SID, PID, NYT);
    expect(k.viikot.find((v) => v.vk === '2027-W31').ohjattu).toBe(1);   // maanantai 2.8. kuuluu kauteen 2027-28
    expect(k.viikot.find((v) => v.vk === '2027-W30').ohjattu).toBe(3);   // maanantai 26.7. kuuluu kauteen 2026-27
    expect(k.vk4.treeni.paik).toBe(3 + 1);                                  // viikot 30 ja 31 (28–29 puuttuvat tästä fixturesta)
  });
});

describe('K1 — lukumäärät (Firestore-luvut)', () => {
  const dokit = { 'kertyma_2026-27': VANHA, 'kertyma_2027-28': UUSI };
  const kerroin = async (nyt, vain) => { const { db, lue } = fakeDb(dokit); await HK.tmKertymaLueKooste(db, SID, PID, nyt); return lue.polut.filter((p) => /kooste/.test(p)).length; };
  it('marras–heinäkuussa 1 dokumentti, elo–lokakuussa 2', async () => {
    expect(await kerroin(Date.parse('2026-11-10T12:00:00+02:00'))).toBe(1);
    expect(await kerroin(Date.parse('2027-03-10T12:00:00+02:00'))).toBe(1);
    expect(await kerroin(Date.parse('2027-07-20T12:00:00+03:00'))).toBe(1);
    expect(await kerroin(Date.parse('2027-08-05T12:00:00+03:00'))).toBe(2);
    expect(await kerroin(Date.parse('2027-10-31T12:00:00+02:00'))).toBe(2);
  });
  it('callable: seuran dokumentti + 1–2 koostetta', async () => {
    const { db, lue } = fakeDb(dokit);
    const kas = FHK.luoKertymaKasittelija({ db, HttpsError, nyt: () => NYT });
    await kas({ seuraId: SID, pelaajaId: PID }, { auth: { uid: 'x', token: { rooli: 'pelaaja', pelaajaSeuraId: SID, pelaajaId: PID } } });
    expect(lue.polut.filter((p) => /kooste/.test(p)).length).toBe(2);
    expect(lue.polut).toContain('seurat/' + SID);
  });
  it('joukkue (Pulssi) tarvitsee vain 4 viikkoa: toinen dokumentti vain elokuun ensimmäisinä viikkoina', async () => {
    const lukuja = async (nyt) => { const { db, lue } = fakeDb(dokit); await HK.tmKertymaLueJoukkue(db, SID, [PID], nyt); return lue.polut.filter((p) => /kooste/.test(p)).length; };
    expect(await lukuja(Date.parse('2027-08-05T12:00:00+03:00'))).toBe(2);   // ikkuna alkaa 12.7.
    expect(await lukuja(Date.parse('2027-08-26T12:00:00+03:00'))).toBe(1);   // ikkuna alkaa 2.8. → vain uusi
    expect(await lukuja(Date.parse('2027-03-10T12:00:00+02:00'))).toBe(1);
  });
  it('joukkue: Pulssin vk4 on sama luku kuin yksittäisen pelaajan', async () => {
    const { db } = fakeDb(dokit);
    const j = await HK.tmKertymaLueJoukkue(db, SID, [PID], NYT);
    expect(j.pelaajia).toBe(1); expect(j.ohjattuPros).toBe(100);
  });
});

describe('K1 — kausi (tmPelikausi)', () => {
  const P = () => require('../lib/tm_pelikausi.js');
  it('Suomi: 1.11.–31.10., avain 2027-28', () => {
    expect(P().tmPelikausi({ maa: 'FI' }, '2027-11-01')).toEqual({ alku: '2027-11-01', loppu: '2028-10-31', avain: '2027-28' });
    expect(P().tmPelikausi(null, '2027-12-31')).toEqual({ alku: '2027-11-01', loppu: '2028-10-31', avain: '2027-28' });
  });
  it('31.10. ja 1.11. ovat eri kautta', () => {
    expect(P().tmPelikausi(null, '2027-10-31').avain).toBe('2026-27');
    expect(P().tmPelikausi(null, '2027-11-01').avain).toBe('2027-28');
  });
  it('kauden otsikko: 29.12.2026 ja 5.1.2027 → 2026/27, 1.11.2027 → 2027/28', () => {
    const o = (pvm) => P().tmPelikausiOtsikko(null, pvm);
    expect(o('2026-12-29')).toBe('2026/27'); expect(o('2027-01-05')).toBe('2026/27'); expect(o('2027-11-01')).toBe('2027/28');
  });
  it('seuran pelikausi_alku voittaa; virheellinen → oletus', () => {
    expect(P().tmPelikausi({ pelikausi_alku: '08-01' }, '2027-08-05')).toEqual({ alku: '2027-08-01', loppu: '2028-07-31', avain: '2027-28' });
    expect(P().tmPelikausi({ pelikausi_alku: '08-01' }, '2027-07-31').alku).toBe('2026-08-01');
    expect(P().tmPelikausi({ pelikausi_alku: '13-45' }, '2027-11-01').alku).toBe('2027-11-01');
    expect(P().tmPelikausi({ pelikausi_alku: 'abc' }, '2027-11-01').alku).toBe('2027-11-01');
    expect(P().tmPelikausi({ pelikausi_alku: '02-30' }, '2027-11-01').alku).toBe('2027-11-01');
  });
  it('muu kuin kuun 1. päivä ja karkauspäivä toimivat', () => {
    expect(P().tmPelikausi({ pelikausi_alku: '03-15' }, '2028-03-14')).toEqual({ alku: '2027-03-15', loppu: '2028-03-14', avain: '2027-28' });
    expect(P().tmPelikausi({ pelikausi_alku: '02-29' }, '2028-03-01')).toEqual({ alku: '2028-02-29', loppu: '2029-02-27', avain: '2028-29' });   // ei karkausvuosi 2029 → 28.2.
    expect(P().tmPelikausi(null, '2028-02-29').avain).toBe('2027-28');
  });
  it('kalenterikautta käyttävä maa → 1.11. (vuosi alkaa, ei kalenterivuosi); heina_kesa → 1.7.', () => {
    expect(P().tmPelikausi({ kausimalli: 'kalenteri' }, '2027-05-01').alku).toBe('2026-11-01');
    expect(P().tmPelikausi({ kausimalli: 'heina_kesa' }, '2027-05-01').alku).toBe('2026-07-01');
    expect(P().tmPelikausi({ maa: 'SE' }, '2027-05-01').alku).toBe('2026-07-01');
  });
  it('functions-kopio identtinen', () => {
    const lue = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
    expect(lue('functions/tm_pelikausi.js')).toBe(lue('lib/tm_pelikausi.js'));
    expect(lue('functions/tm_harjoituskertyma.js')).toBe(lue('lib/tm_harjoituskertyma.js'));
  });
});

describe('K1 — kertymän apurit', () => {
  it('tmKertymaDokumentit: alaraja aikaisempi pelikauden alusta ja viikkoikkunasta', () => {
    expect(HK.tmKertymaDokumentit(Date.parse('2027-03-10T12:00:00+02:00'), '2026-11-01')).toEqual(['kertyma_2026-27']);
    expect(HK.tmKertymaDokumentit(Date.parse('2027-08-05T12:00:00+03:00'), '2026-11-01')).toEqual(['kertyma_2026-27', 'kertyma_2027-28']);
    expect(HK.tmKertymaDokumentit(Date.parse('2027-08-26T12:00:00+03:00'), '2027-08-02')).toEqual(['kertyma_2027-28']);
  });
  it('tmKertymaYhdistaViikot: yksi viikkokartta', () => {
    const v = HK.tmKertymaYhdistaViikot([{ kausi: '2026-27', viikot: { '2027-W30': kori(3) } }, { kausi: '2027-28', viikot: { '2027-W31': kori(1) } }]);
    expect(Object.keys(v).sort()).toEqual(['2027-W30', '2027-W31']);
  });
});
