/* KEHITYSTILANNE VUODENVAIHTEEN YLI (PM 25.12.2026, takaraja 31.12.). Seura _ktLataa luki idp_kausi/{kuluva vuosi}; 1.1. voimassa olevat tavoitteet katosivat luvuista.
   Korjaus: lib tmIdpKausiTavoitteetVuodenvaihde (sääntö = tm_idp idpJaaVoimassaJaEhdotus; edellinen vuosi luetaan vain jos pikakenttä idp_tila = aktiivinen|jatkuu). Testit ajavat lib-latauksen + oikean rakennaMalli-laskennan kiinteällä kellolla. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { lueKuori } = require('../scripts/kuoren_lahde.js');
const D = require('../lib/tm_idp_pelaaja_dok.js'), KT = require('../lib/tm_kehitystilanne.js');
global.idpJaaVoimassaJaEhdotus = undefined;
const SID = 's1';
const T = (status, luotu) => ({ status, luotu: luotu || '2026-10-01T00:00:00.000Z', fokus: { nimi: 'Syöttö' } });
function kanta(alku) {
  const luvut = [];
  const db = { collection: (c) => ({ doc: (s) => ({ collection: (c2) => ({ doc: (pid) => ({ collection: (c3) => ({ doc: (v) => ({ get: async () => { const p = [c, s, c2, pid, c3, v].join('/'); luvut.push(p); const d = alku[p]; return { exists: d !== undefined, data: () => d }; } }) }) }) }) }) }) };
  return { db, luvut };
}
const KEY = (pid, v) => 'seurat/' + SID + '/pelaajat/' + pid + '/idp_kausi/' + v;
/* sama haku kuin Seura._ktLataa: kuluvan vuoden dokki (null jos puuttuu) + vuodenvaihde-lataus */
async function lataa(k, p, vuosi, kuluvaDokki) {
  const r = await D.tmIdpKausiTavoitteetVuodenvaihde(k.db, SID, p, String(vuosi), kuluvaDokki, {});
  return r.edellinen ? Object.assign({}, kuluvaDokki, { tavoitteet: r.tavoitteet }) : kuluvaDokki;
}
const malli = (idp, pelaajat, nyt) => KT.rakennaMalli({ seura: { nimi: 'x' }, joukkueet: [{ id: 'j', nimi: 'J' }], pelaajat, idp, harjoitusarvioinnit: [], mentoroinnit: [], kalenteri: [], kausikuvat: [] }, { nyt });
const PEL = (id, tila) => ({ id, joukkue: 'J', etunimi: id, sukupuoli: 'M', syntymaVuosi: 2014, idp_tila: tila });

describe('vuodenvaihde: kausitavoitteet seuran kehitystilanteessa', () => {
  it('31.12.2026 → 2.1.2027: voimassa oleva tavoite lasketaan mukaan; P4 (pysähtyneet) laskee oikein (luotu 2026-10-01 → yli 56 vrk)', async () => {
    const t = T('aktiivinen'), k = kanta({ [KEY('a', '2026')]: { tavoitteet: [t] } }), p = PEL('a', 'aktiivinen');
    const m1 = malli({ a: await lataa(k, p, 2026, { tavoitteet: [t] }) }, [p], '2026-12-31'), m2 = malli({ a: await lataa(k, p, 2027, undefined) }, [p], '2027-01-02');
    expect(m1.lohko3[0].idp).toEqual({ n: 1, N: 1 }); expect(m2.lohko3[0].idp).toEqual({ n: 1, N: 1 });
    expect(m1.lohko3[0].pysahtyneet).toBe(1); expect(m2.lohko3[0].pysahtyneet).toBe(1);
    const ilman = malli({}, [p], '2027-01-02'); expect(ilman.lohko3[0].idp.n).toBe(0);   // ilman korjausta (vanha käytös)
  });
  it('jatkuu-tila siirtyy myös; 2026 saavutettu + 2027 tyhjä → EI mukana vuoden 2027 luvuissa (eikä edellistä lueta, jos pikakenttä on saavutettu)', async () => {
    const j = kanta({ [KEY('a', '2026')]: { tavoitteet: [T('jatkuu')] } }), pj = PEL('a', 'jatkuu');
    expect((await lataa(j, pj, 2027, undefined)).tavoitteet.length).toBe(1);
    const s = kanta({ [KEY('b', '2026')]: { tavoitteet: [T('saavutettu')] } }), ps = PEL('b', 'saavutettu');
    expect(await lataa(s, ps, 2027, undefined)).toBeUndefined(); expect(s.luvut).toEqual([]);
    /* pikakenttä vanhentunut (aktiivinen) mutta dokki jo saavutettu → luetaan, mutta saavutettua EI siirretä */
    const s2 = kanta({ [KEY('c', '2026')]: { tavoitteet: [T('saavutettu')] } }), pc = PEL('c', 'aktiivinen');
    expect(await lataa(s2, pc, 2027, undefined)).toBeUndefined(); expect(s2.luvut.length).toBe(1);
    const m = malli({}, [ps], '2027-01-02'); expect(m.lohko3[0].idp.n).toBe(0);
  });
  it('saavutettu + uudempi aktiivinen samassa 2026-dokissa → vain voimassa oleva siirtyy (saavutettua ei lasketa mukaan)', async () => {
    const k = kanta({ [KEY('a', '2026')]: { tavoitteet: [T('saavutettu'), T('aktiivinen')] } }), p = PEL('a', 'aktiivinen');
    const d = await lataa(k, p, 2027, undefined); expect(d.tavoitteet.map((x) => x.status)).toEqual(['aktiivinen']);
  });
  it('2027 oma voimassa oleva tavoite → 2026 ei tule mukaan (ei kaksinkertaista, ei lisälukua)', async () => {
    const k = kanta({ [KEY('a', '2026')]: { tavoitteet: [T('aktiivinen')] } }), p = PEL('a', 'aktiivinen'), oma = { tavoitteet: [T('aktiivinen', '2027-01-02T00:00:00.000Z')] };
    const d = await lataa(k, p, 2027, oma); expect(d.tavoitteet.length).toBe(1); expect(d.tavoitteet[0].luotu).toBe('2027-01-02T00:00:00.000Z'); expect(k.luvut).toEqual([]);
    const m = malli({ a: d }, [p], '2027-01-03'); expect(m.lohko3[0].idp.n).toBe(1);
  });
  it('2027-dokissa vain ehdotus → edellisen vuoden voimassa oleva siirtyy ja ehdotus säilyy', async () => {
    const k = kanta({ [KEY('a', '2026')]: { tavoitteet: [T('aktiivinen')] } }), p = PEL('a', 'aktiivinen');
    const d = await lataa(k, p, 2027, { tavoitteet: [T('ehdotettu', '2027-01-02T00:00:00.000Z')] }); expect(d.tavoitteet.map((x) => x.status)).toEqual(['ehdotettu', 'aktiivinen']);
  });
  it('LUKUMÄÄRÄ: pelaaja ilman tavoitetta (idp_tila puuttuu/null/ehdotettu) → 0 lisälukua; kuluva vuosi voimassa → 0', async () => {
    for (const tila of [undefined, null, 'ehdotettu', 'hylatty', 'vaihdettu']) {
      const k = kanta({ [KEY('a', '2026')]: { tavoitteet: [T('aktiivinen')] } }); await lataa(k, PEL('a', tila), 2027, undefined); expect(k.luvut, String(tila)).toEqual([]);
    }
    /* 223 pelaajan seura: 200 ilman tavoitetta + 23 aktiivista → 23 lisälukua (ei 223) */
    const alku = {}, pel = []; for (let i = 0; i < 223; i++) { const id = 'p' + i; pel.push(PEL(id, i < 23 ? 'aktiivinen' : null)); alku[KEY(id, '2026')] = { tavoitteet: [T('aktiivinen')] }; }
    const k = kanta(alku); for (const p of pel) await lataa(k, p, 2027, undefined); expect(k.luvut.length).toBe(23);
  });
  it('lukuvirhe → kuten ennen (ei heitä)', async () => {
    const db = { collection: () => ({ doc: () => ({ collection: () => ({ doc: () => ({ collection: () => ({ doc: () => ({ get: async () => { throw new Error('x'); } }) }) }) }) }) }) };
    const r = await D.tmIdpKausiTavoitteetVuodenvaihde(db, SID, PEL('a', 'aktiivinen'), '2027', null, {}); expect(r.edellinen).toBe(false); expect(r.tavoitteet).toEqual([]);
  });
  it('kausikuva 2.1.2027: malli (josta kuva tallennetaan) sisältää samat voimassa olevat tavoitteet kuin 31.12.', async () => {
    const t = T('aktiivinen'), k = kanta({ [KEY('a', '2026')]: { tavoitteet: [t] } }), p = PEL('a', 'aktiivinen');
    const a = malli({ a: await lataa(k, p, 2026, { tavoitteet: [t] }) }, [p], '2026-12-31').lohko3[0], b = malli({ a: await lataa(k, p, 2027, undefined) }, [p], '2027-01-02').lohko3[0];
    expect(b.idp).toEqual(a.idp); expect(b.pelaajat[0].idp).toBe(a.pelaajat[0].idp);
  });
  it('Seura._ktLataa kutsuu lib-latausta (ei omaa logiikkaa HTML:ssä); vuosi pysyy kuluvana (aiemman vuoden valinnassa luvut eivät muutu)', () => {
    const s = lueKuori('TalentMaster_Seura.html');
    expect(s).toMatch(/tmIdpKausiTavoitteetVuodenvaihde\(db, sid, p, String\(vuosi\)/); expect(s).toMatch(/_vv\.edellinen/);
  });
});
