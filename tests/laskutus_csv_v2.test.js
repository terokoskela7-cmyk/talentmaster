/* Laskutus-CSV v2 (.briefit/CODE_BRIEF_LASKUTUS_CSV_V2.md, PM 8.12.2026): oletus = laskurivit (vain aktiiviset + lisenssi + yhteensä,
   yksikköhinnat ja alv euroina), täysi rivitys erikseen, laskun tunnistetiedot molempiin. Laskentaan ei muutoksia. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const require = createRequire(import.meta.url);
const L = require('../lib/tm_laskutus.js');

const AS = (o) => L.tmLaskutusAsetukset(null, Object.assign({ laskutettava: true, sopimus_alkaen: '2026-11' }, o)).asetukset;
const valm = (jid) => ({ rooli: 'valmentaja', email: 'v@x.fi', aktiivinen: true, joukkueet: [jid] });
let _n = 0;
const pelaajia = (jid, n, o) => Array.from({ length: n }, () => Object.assign({ id: 'p' + (++_n), syntymaVuosi: 2012, suostumusTila: 'annettu', joukkueet: [jid] }, o));
/* Fixture: 1 aktiivinen (A, 30 → katto), 1 passiivinen (P), 1 aktiivinen ilman valmentajaa (V, 4 pelaajaa, 1 ilman syntymävuotta) */
const fixture = (o) => L.tmLaskutusLaske(Object.assign({ kk: '2026-11', seuraId: 's', asetukset: AS(),
  joukkueet: [{ id: 'a', nimi: 'P13; "Blå"', laskutustila: 'aktiivinen' }, { id: 'p', nimi: 'P10', laskutustila: 'passiivinen' }, { id: 'v', nimi: 'T12', laskutustila: 'aktiivinen' }],
  kayttajat: [valm('a'), valm('p')], pelaajat: [...pelaajia('a', 30), ...pelaajia('p', 5), ...pelaajia('v', 3), ...pelaajia('v', 1, { syntymaVuosi: undefined })] }, o));
const rivit = (csv) => csv.trim().split('\n');
const NIMET = { s: 'Sibbo-Vargarna' };

describe('laskurivit (oletus)', () => {
  it('vain aktiiviset joukkueet + SEURALISENSSI + YHTEENSÄ; passiivinen pois, ilman valmentajaa jää huomion kanssa', () => {
    const c = rivit(L.tmLaskutusCsv([fixture()], NIMET));
    expect(c).toHaveLength(5);   // otsikko + 2 joukkuetta + lisenssi + yhteensä
    expect(c[0]).toBe('kuukausi;seura;rivi;maksulliset;a_hinta_eur;joukkuekatto_eur;katto_kaytossa;summa_eur;alv_pct;alv_eur;verollinen_eur;huomio;lahde;laskettu;tapa;myohassa;sopimus_alkaen;laskentaperuste;syntymavuosi_puuttuu_n;ilman_valmentajaa_n');
    const tn = ';tallennettu snapshot;;;;2026-11;suostumus;1;1';
    expect(c[1]).toBe('2026-11;Sibbo-Vargarna;"P13; ""Blå""";30;1,00;25,00;kyllä;25,00;0;0,00;25,00;' + tn);
    expect(c[2]).toBe('2026-11;Sibbo-Vargarna;T12;4;1,00;25,00;ei;0,00;0;0,00;0,00;ei valmentajaa – 0 €, ratkaise' + tn);
    expect(c[3]).toBe('2026-11;Sibbo-Vargarna;SEURALISENSSI;1;80,00;;;80,00;0;0,00;80,00;' + tn);
    expect(c[4]).toBe('2026-11;Sibbo-Vargarna;YHTEENSÄ;;;;;105,00;0;0,00;105,00;' + tn);
    expect(c.join('\n')).not.toContain('P10');
  });
  it('alv euroina: 24 % → rivikohtainen alv ja verollinen; YHTEENSÄ = rivien summa (laskentaan ei muutoksia)', () => {
    const t = fixture({ asetukset: AS({ alv_prosentti: 24 }) });
    expect(t.yhteensa_snt).toBe(10500);
    const c = rivit(L.tmLaskutusCsv([t], NIMET));
    expect(c[1]).toContain(';25,00;24;6,00;31,00;'); expect(c[3]).toContain(';80,00;24;19,20;99,20;'); expect(c[4]).toContain('YHTEENSÄ;;;;;105,00;24;25,20;130,20;');
  });
  it('ei sopimusta → rivit 0 € ja huomio', () => {
    const c = rivit(L.tmLaskutusCsv([fixture({ asetukset: AS({ laskutettava: false }) })], NIMET));
    expect(c[1]).toMatch(/;0,00;0;0,00;0,00;ei laskuteta/); expect(c[4]).toMatch(/YHTEENSÄ;;;;;0,00;0;0,00;0,00;ei laskuteta/);
  });
});

describe('täysi rivitys (kaikki joukkueet)', () => {
  it('kaikki 3 joukkuetta + lisenssi + yhteensä, sama kuin tmLaskutusCsvKaikki', () => {
    const t = fixture(), c = rivit(L.tmLaskutusCsv([t], NIMET, { kaikki: true }));
    expect(c).toHaveLength(6); expect(c.filter((r) => r.includes(';passiivinen;'))).toHaveLength(1);
    expect(L.tmLaskutusCsvKaikki([t], NIMET)).toBe(c.join('\n') + '\n');
  });
});

describe('laskun tunnistetiedot', () => {
  it('snapshot: ajettu (Firestore Timestamp | {seconds} | ISO) → ISO, tapa, myohassa', () => {
    const iso = '2026-12-01T04:00:05.000Z', d = new Date(iso);
    for (const ajettu of [{ toDate: () => d }, { seconds: d.getTime() / 1000 }, iso]) {
      const t = Object.assign(fixture(), { ajettu, tapa: 'varapolku', myohassa: true });
      expect(rivit(L.tmLaskutusCsv([t], NIMET))[1]).toMatch(new RegExp(';tallennettu snapshot;' + iso.replace(/\./g, '\\.') + ';varapolku;kyllä;2026-11;suostumus;1;1$'));
    }
    const t = Object.assign(fixture(), { ajettu: iso, tapa: 'ajastettu', myohassa: false });
    expect(rivit(L.tmLaskutusCsv([t], NIMET, { kaikki: true }))[1]).toMatch(/;ajastettu;ei;2026-11;suostumus;1;1$/);
  });
  it('esikatselu: lahde + laskentahetki, ei tapaa eikä myöhässä-tietoa', () => {
    const c = rivit(L.tmLaskutusCsv([fixture()], NIMET, { esikatselu: { laskettu: new Date('2026-12-08T10:00:00Z') } }));
    expect(c[1]).toMatch(/;esikatselu \(Tilanne nyt\);2026-12-08T10:00:00\.000Z;;;2026-11;suostumus;1;1$/);
  });
});

describe('muoto ja pariteetti', () => {
  it('€ desimaalipilkulla, ; ja " escapetaan, rivinvaihto lopussa', () => {
    const csv = L.tmLaskutusCsv([fixture()], { s: 'Seura; "X"' });
    expect(csv.endsWith('\n')).toBe(true); expect(rivit(csv)[1]).toMatch(/^2026-11;"Seura; ""X""";"P13; ""Blå""";/);
    expect(csv).not.toMatch(/\d\.\d{2}(;|$)/m);
  });
  it('functions/tm_laskutus.js tavu tavulta sama (jaettu_lib.json)', () => {
    expect(readFileSync('functions/tm_laskutus.js', 'utf8')).toBe(readFileSync('lib/tm_laskutus.js', 'utf8'));
  });
});
