/* PR 1d · Jakson teemat: valitse, mitä jakson teemassa harjoitellaan (lib/tm_teemavalinta.js) + Excel-tuonnin säilytys (scripts/tuo_valmennuslinja.js). Ei oikeita seuroja eikä pelaajia. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
const require = createRequire(import.meta.url);
const V = require('../lib/tm_teemavalinta.js'), HP = require('../lib/tm_harjoitepankki.js'), TT = require('../lib/tm_teknistaktiset.js');
const T = require('../scripts/tuo_valmennuslinja.js'), { lueXlsx } = require('../scripts/xlsx_luku.js');
const juuri = join(dirname(fileURLToPath(import.meta.url)), '..'), FX = (n) => join(juuri, 'tests/fixtures/valmennuslinja', n);
const rivi = (id, o) => Object.assign({ id, joukkue: 'Demo U13', joukkue_id: 'demo_u13', teema: 'Syöttäminen', alkaa: '2026-11-02', paattyy: '2026-12-13', tila: 'hyvaksytty' }, o || {});
const kerros = (jaksot) => ({ hyvaksytty: { jaksot }, luonnos: { jaksot: [] } });
const J = { id: 'demo_u13', nimi: 'Demo U13' };

describe('rivit ja tila', () => {
  it('vain hyväksytyt rivit ja vain valitun joukkueen (1b-2: joukkue_id ratkaisee, muuten nimi); järjestys alkupäivän mukaan', () => {
    const k = kerros([rivi('a', { alkaa: '2026-12-14' }), rivi('b'), rivi('c', { joukkue_id: 'muu_id' }), rivi('d', { joukkue_id: undefined, joukkue: 'Demo U13' }), rivi('e', { joukkue_id: undefined, joukkue: 'Demo U15' })]);
    expect(V.tmTvRivit(k, J).map((r) => r.id)).toEqual(['b', 'd', 'a']);
    expect(V.tmTvRivit({ hyvaksytty: { jaksot: [] } }, J)).toEqual([]);
  });
  it('"3/7 valittu": avain, "Ei pelitilanteen aihetta" ja vanha nimimuoto lasketaan valituiksi; tyhjä ja tuntematon ei', () => {
    const rs = [rivi('1', { konsepti: ['y_h2'] }), rivi('2', { konsepti: [HP.EI_KONSEPTIA] }), rivi('3', { konsepti: 'Syöttäminen' }), rivi('4', { konsepti: null }), rivi('5', { konsepti: 'ei tunnettu' }), rivi('6'), rivi('7', { konsepti: [] })];
    expect(V.tmTvYhteenveto(rs).teksti).toBe('3/7 valittu'); expect(V.tmTvYhteenveto([]).teksti).toBe('');
  });
  it('ehdotus: teeman nimi täsmää valintaan → ehdotus; ei täsmää → ei; ehdotusta ei tallenneta (lib ei kirjoita)', () => {
    expect(V.tmTvEhdotus(rivi('x', { teema: 'Syöttäminen' }))).toEqual({ avain: 'y_h2', nimi: 'Syöttäminen' }); expect(V.tmTvEhdotus(rivi('x', { teema: 'Kestävyys ja pelikestävyys' }))).toBeNull();
  });
});

describe('joukkueen pelaaminen (K1/K2-brief 7.3)', () => {
  it('jokainen joukkueaihe on päävaiheessa täsmälleen kerran; kaikki 17 aihetta mukana (J-P7 mukaan lukien)', () => {
    const koodit = TT.TM_TT_JOUKKUE.map((x) => x.koodi.toLowerCase().replace('-', '_')), paa = {};
    V.VAIHEET.forEach((v) => v.aiheet.forEach((a) => { paa[a] = (paa[a] || 0) + 1; }));
    expect(koodit).toHaveLength(17); expect(Object.keys(paa).sort()).toEqual(koodit.slice().sort()); expect(Object.values(paa).every((n) => n === 1)).toBe(true);
    expect(V.VAIHEET.map((v) => v.avain)).toEqual(['avaaminen', 'rakentelu', 'murtautuminen', 'viimeistely', 'avaamisen_esto', 'rakentelun_esto', 'murtautumisen_esto', 'viimeistelyn_esto', 'tilanteenvaihdot', 'erikoistilanteet']);
  });
  it('vastateema tulee parista; "löytyy myös täältä" vain haussa (aihe tallentuu kerran)', () => {
    expect(V.tmTvVastateema('avaaminen')).toBe('avaamisen_esto'); expect(V.tmTvVastateema('viimeistelyn_esto')).toBe('viimeistely'); expect(V.tmTvVastateema('tilanteenvaihdot')).toBeNull(); expect(V.tmTvVastateema('tiiviys')).toBe('tilan_laajentaminen');
    expect(V.tmTvAiheet('murtautuminen', '11v11').map((a) => [a.avain, a.paa])).toEqual([['j_h4', true]]); expect(V.tmTvAiheet('rakentelu', '11v11').map((a) => a.avain)).toEqual(['j_h2', 'j_h3', 'j_h6', 'j_h4']);
  });
  it('5v5 ja 3v3: vain Tilan laajentaminen + Tiiviys; muuten kymmenen vaihetta; pelimuotoon sopimattomat aiheet piilossa', () => {
    expect(V.tmTvVaiheet('5v5').map((v) => v.avain)).toEqual(['tilan_laajentaminen', 'tiiviys']); expect(V.tmTvVaiheet('3v3')).toBe(V.tmTvVaiheet('5v5')); expect(V.tmTvVaiheet('8v8')).toHaveLength(10); expect(V.tmTvVaiheet(null)).toHaveLength(10);
    expect(V.tmTvAiheet('viimeistelyn_esto', '5v5')).toEqual([]); expect(V.tmTvAiheet('viimeistelyn_esto', '8v8').map((a) => a.avain)).toEqual(['j_p7']); expect(V.tmTvAiheet('tilan_laajentaminen', '5v5').map((a) => a.avain)).toEqual(['j_h2']);
  });
  it('lyhyt nimi tavallisin kirjaimin; lista PM:lle kattaa kaikki aiheet', () => {
    expect(V.tmTvLyhytNimi('BOKSIN PUOLUSTAMINEN JA MAALIN SUOJAAMINEN')).toBe('Boksin puolustaminen ja maalin suojaaminen'); expect(V.tmTvNimiLista()).toHaveLength(17);
    expect(V.tmTvNimiLista().every((x) => x.lyhyt && x.lyhyt !== x.lyhyt.toUpperCase() || x.lyhyt.length < 3)).toBe(true);
  });
});

describe('tallennus', () => {
  const doc = () => ({ jaksot: [rivi('a', { konsepti: null, extra: 'säilyy' }), rivi('b', { konsepti: ['y_h1'] }), rivi('c', { joukkue_id: 'muu' })], muu_kentta: 1 });
  it('muuttaa vain valitun rivin konsepti ja joukkuekonsepti; muut rivit ja kentät säilyvät; ei muokkaajan nimeä eikä uid:tä', () => {
    const d = doc(), u = V.tmTvMuokkaus(d, 'a', { konsepti: ['y_h2', 'y_h3'], joukkuekonsepti: [{ vaihe: 'rakentelu', aihe: 'j_h2' }, { vaihe: 'tiiviys' }] });
    expect(u[0]).toEqual(Object.assign({}, d.jaksot[0], { konsepti: ['y_h2', 'y_h3'], joukkuekonsepti: [{ vaihe: 'rakentelu', aihe: 'j_h2' }, { vaihe: 'tiiviys', aihe: null }] })); expect(u[1]).toBe(d.jaksot[1]); expect(u[2]).toBe(d.jaksot[2]);
    expect(JSON.stringify(u)).not.toMatch(/uid|muokkaaja|muokannut/i);
  });
  it('väärä id → virhe, ei uutta riviä; tuntematon aihe/vaihe, liian monta valintaa ja aihe + "Ei pelitilanteen aihetta" hylätään', () => {
    expect(() => V.tmTvMuokkaus(doc(), 'puuttuu', { konsepti: ['y_h2'] })).toThrow(/ei enää ole/);
    expect(() => V.tmTvMuokkaus(doc(), 'a', { konsepti: ['y_xx'] })).toThrow(/tuntematon aihe/); expect(() => V.tmTvMuokkaus(doc(), 'a', { konsepti: ['y_h1', 'y_h2', 'y_h3'] })).toThrow(/enintään 2/);
    expect(() => V.tmTvMuokkaus(doc(), 'a', { konsepti: [V.EI_AIHETTA, 'y_h2'] })).toThrow(/ei yhdisty/); expect(() => V.tmTvMuokkaus(doc(), 'a', { joukkuekonsepti: [{ vaihe: 'ei_ole' }] })).toThrow(/tuntematon vaihe/);
    expect(() => V.tmTvMuokkaus(doc(), 'a', { joukkuekonsepti: [{ vaihe: 'avaaminen', aihe: 'j_zz' }] })).toThrow(/tuntematon joukkueaihe/); expect(V.tmTvMuokkaus(doc(), 'a', { konsepti: [V.EI_AIHETTA] })[0].konsepti).toEqual([HP.EI_KONSEPTIA]);
  });
  /* Firestore-transaktion malli: tx.get lukee tuoreen dokumentin; commit tapahtuu vasta kun versio ei ole muuttunut (muuten yritys uudelleen). */
  const fake = (alku) => {
    let data = JSON.parse(JSON.stringify(alku)), ver = 0, kirj = 0;
    const ref = { id: 'teemat' };
    const db = { collection: () => ({ doc: () => ({ collection: () => ({ doc: () => ref }) }) }),
      runTransaction: async (fn) => { for (let i = 0; i < 5; i++) { const v0 = ver; let ulos = null; const tx = { get: async () => ({ exists: data != null, data: () => JSON.parse(JSON.stringify(data)) }), update: (r, p) => { ulos = p; } }; const t = await fn(tx); if (ver === v0) { Object.assign(data, ulos); ver++; kirj++; return t; } } throw new Error('transaktio'); } };
    return { db, tila: () => data, kirj: () => kirj, muuta: () => { ver++; } };
  };
  it('kaksi samanaikaista tallennusta eri riveille säilyvät molemmat', async () => {
    const f = fake(doc()), env = { db: f.db, seuraId: 'demo' };
    await Promise.all([V.tmTvTallenna(env, 'a', { konsepti: ['y_h2'] }), V.tmTvTallenna(env, 'b', { konsepti: ['y_h3'], joukkuekonsepti: [{ vaihe: 'avaaminen' }] })]);
    const r = f.tila().jaksot; expect(r.find((x) => x.id === 'a').konsepti).toEqual(['y_h2']); expect(r.find((x) => x.id === 'b').konsepti).toEqual(['y_h3']); expect(f.tila().muu_kentta).toBe(1); expect(f.kirj()).toBe(2);
  });
  it('väärä id → virhe eikä kirjoitusta; puuttuva dokumentti → virhe', async () => {
    const f = fake(doc()); await expect(V.tmTvTallenna({ db: f.db, seuraId: 'demo' }, 'puuttuu', { konsepti: ['y_h2'] })).rejects.toThrow(/ei enää ole/); expect(f.kirj()).toBe(0);
    const g = fake(doc()); g.db.runTransaction = async (fn) => fn({ get: async () => ({ exists: false }), update: () => { throw new Error('ei saa kirjoittaa'); } }); await expect(V.tmTvTallenna({ db: g.db, seuraId: 'demo' }, 'a', {})).rejects.toThrow(/teemadokumenttia ei ole/);
  });
});

describe('käyttöoikeus ja näkymä', () => {
  const tiedot = (o) => Object.assign({ rivit: [rivi('a', { konsepti: ['y_h2'] }), rivi('b', { teema: 'Syöttäminen' }), rivi('c', { teema: 'Nopeus', jakso: 'Jakso 2' })], omat: [], pelimuoto: '11v11', muokkaus: true, tallennaFn: '_tvT', kayta: '_tvK', id: 'tv',
    linja: [{ joukkue: 'Demo U13', jakso: 'Jakso 2', teema: 'Nopeus', taito_avainasiat: ['Nopea ensikosketus'], taktiikka_avainasiat: ['2 pelaajan yhteistyö'] }] }, o || {});
  it('vp, urheilutoimenjohtaja ja SA saavat muokata; valmentaja, seurasihteeri ja muut eivät', () => {
    for (const r of ['vp', 'urheilutoimenjohtaja']) expect(V.tmTvVoiMuokata(r, false), r).toBe(true); expect(V.tmTvVoiMuokata('valmentaja', false)).toBe(false); expect(V.tmTvVoiMuokata('seurasihteeri', false)).toBe(false); expect(V.tmTvVoiMuokata('', false)).toBe(false); expect(V.tmTvVoiMuokata('valmentaja', true)).toBe(true);
  });
  it('VP: otsikko, "1/3 valittu", tallennusnappi riveillä, ehdotus + Käytä; Seuran linjassa -teksti; valmentaja: valinnat poissa käytöstä, ei tallennusnappia, ei ehdotuksen nappia', () => {
    const h = V.tmTvHTML(tiedot(), {});
    expect(h).toContain('Jakson teemat'); expect(h).toContain('1/3 valittu'); expect((h.match(/data-tv-tallenna/g) || []).length).toBe(3); expect(h).toContain('Ehdotus: Syöttäminen'); expect(h).toContain('Seuran linjassa: Nopea ensikosketus · 2 pelaajan yhteistyö'); expect(h).toContain('Ei pelitilanteen aihetta');
    const v = V.tmTvHTML(tiedot({ muokkaus: false }), {}); expect(v).not.toContain('data-tv-tallenna'); expect(v).toContain('disabled'); expect(v).toContain('Valinnan tekee valmennuspäällikkö'); expect(v).not.toMatch(/<button[^>]*onclick="_tvK/);
    expect(V.tmTvHTML(tiedot({ rivit: [] }), {})).toBe('');
  });
  it('5v5-joukkueen valitsimessa vain kaksi vaihetta; muuten kymmenen (vaihelista näkyy valinnassa)', () => {
    const vaiheet = (pm) => { const h = V.tmTvHTML(tiedot({ pelimuoto: pm }), {}), m = /data-tv-kentta="j1v"[^>]*>(.*?)<\/select>/.exec(h); return (m[1].match(/<option/g) || []).length - 1; };
    expect(vaiheet('5v5')).toBe(2); expect(vaiheet('11v11')).toBe(10);
  });
  it('aiheen nimi seuraa kieltä: nimiFn antaa sv-nimen, muuten fi; vain näyttöön (tallennus avaimella)', () => {
    expect(V.tmTvAiheet('viimeistelyn_esto', '8v8', (a) => (a === 'j_p7' ? 'FÖRSVARA BOXEN' : null))[0]).toEqual({ avain: 'j_p7', nimi: 'Försvara boxen', paa: true }); expect(V.tmTvAiheet('viimeistelyn_esto', '8v8')[0].nimi).toBe('Boksin puolustaminen');
    const h = V.tmTvHTML(tiedot({ rivit: [rivi('a', { joukkuekonsepti: [{ vaihe: 'viimeistelyn_esto', aihe: null }] })], aiheNimi: (a) => (a === 'j_p7' ? 'FÖRSVARA BOXEN' : null) }), {}); expect(h).toContain('Försvara boxen'); expect(h).toContain('value="j_p7"');
  });
  it('tmTvLue: lomake → valinta (Ei pelitilanteen aihetta yksin; tyhjät pois)', () => {
    const m = { t1: 'y_h2', t2: 'y_h3', j1v: 'rakentelu', j1a: 'j_h2', j2v: '', j2a: '' }; expect(V.tmTvLue((n) => m[n])).toEqual({ konsepti: ['y_h2', 'y_h3'], joukkuekonsepti: [{ vaihe: 'rakentelu', aihe: 'j_h2' }] });
    expect(V.tmTvLue((n) => ({ t1: V.EI_AIHETTA, t2: 'y_h3' }[n])).konsepti).toEqual([V.EI_AIHETTA]);
  });
});

describe('Excel-tuonti ei pyyhi valintaa (kohta 7)', () => {
  const POHJA = lueXlsx(readFileSync(FX('ajo1_pohja.xlsx'))), KUIT = lueXlsx(readFileSync(FX('ajo2_kuitattu.xlsx'))), MASTER = lueXlsx(readFileSync(FX('master_v2.xlsx')));
  const ajo = (pohja, nyk) => T.muunna({ pohja, master: MASTER, nykyinen: nyk || {}, pvm: '2026-10-17', tarkistaja: 'Sini SJK' });
  const tila = (r) => r.docs.reduce((m, d) => { if (d.data) m[d.polku] = d.data; return m; }, {});
  const kopio = (w) => JSON.parse(JSON.stringify(w));
  it('tyhjä solu: UI:ssa tehty konsepti ja joukkuekonsepti säilyvät kaikissa tiloissa; täytetty solu voittaa; tyhjä solu ilman vanhaa → null', () => {
    const a1 = ajo(KUIT), d1 = tila(a1), kaikki = (d) => (d['valmennuslinja/teemat'].jaksot).concat(d['valmennuslinja/teemat_luonnos'].jaksot);
    const rivi0 = kaikki(d1)[0]; expect(rivi0.konsepti).toBeNull();
    const nyk = kopio(d1); const hyv = nyk['valmennuslinja/teemat'].jaksot, luo = nyk['valmennuslinja/teemat_luonnos'].jaksot, kohde = (hyv[0] || luo[0]);
    kohde.konsepti = ['y_h2']; kohde.joukkuekonsepti = [{ vaihe: 'avaaminen', aihe: 'j_h1' }];
    const a2 = ajo(KUIT, nyk), r2 = kaikki(tila(a2)).find((j) => j.id === kohde.id); expect(r2.konsepti).toEqual(['y_h2']); expect(r2.joukkuekonsepti).toEqual([{ vaihe: 'avaaminen', aihe: 'j_h1' }]);
    const w = kopio(KUIT); w.sheets.Teemat[0].push('konsepti'); w.sheets.Teemat.slice(1).forEach((x) => x.push(''));
    const eka = w.sheets.Teemat[1]; eka[eka.length - 1] = 'y_h3'; const a3 = ajo(w, nyk); const r3 = kaikki(tila(a3)).find((j) => j.id === kohde.id);
    expect(r3.konsepti).toBe('y_h3');   // täytetty solu voittaa (Excelin arvo)
  });
});
describe('PR 1d katselmointi 31.12.', () => {
  const doc = () => ({ jaksot: [{ id: 'a', joukkue: 'X', teema: 'T' }] });
  it('aihe, joka ei kuulu vaiheeseen, hylätään tallennuksessa (ei {vaihe:viimeistely, aihe:j_h2})', () => {
    expect(() => V.tmTvMuokkaus(doc(), 'a', { joukkuekonsepti: [{ vaihe: 'viimeistely', aihe: 'j_h2' }] })).toThrow(/ei kuulu vaiheeseen/);
    expect(V.tmTvMuokkaus(doc(), 'a', { joukkuekonsepti: [{ vaihe: 'rakentelu', aihe: 'j_h2' }] })[0].joukkuekonsepti).toEqual([{ vaihe: 'rakentelu', aihe: 'j_h2' }]);
  });
  it('PM:n lyhyet nimet: 17 aihetta täsmälleen briiffin mukaan; sv käyttää kirjaston nimeä tavallisin kirjaimin; kirjaston nimiä ei muuteta', () => {
    const odotus = 'j_h1 Pelin avaus paineessa · j_h2 Ryhmitys ja tilan tasapaino · j_h3 Yhdessä eteneminen · j_h4 Ylivoiman luominen · j_h5 Viimeistely ja maalintekopaikat · j_h6 Valppaus hyökätessä · j_p1 Yhdessä puolustaminen · j_p2 Pelikeskustan tasapaino · j_p3 Varmistuslinja · j_p4 Alivoiman tasaaminen · j_p5 Paitsiolinjalla puolustaminen · j_p6 Joukkueprässi · j_p7 Boksin puolustaminen · j_s1 Hyökkäyksestä puolustukseen · j_s2 Puolustuksesta hyökkäykseen · j_e1 Hyökkäävät erikoistilanteet · j_e2 Puolustavat erikoistilanteet';
    expect(Object.keys(V.LYHYT).map((k) => k + ' ' + V.LYHYT[k]).join(' · ')).toBe(odotus);
    const L = V.tmTvNimiLista(); expect(L).toHaveLength(17); L.forEach((x) => expect(x.lyhyt).toBe(V.LYHYT[x.avain])); expect(L.find((x) => x.avain === 'j_p7').nimi).toMatch(/MAALIN SUOJAAMINEN/i);
    expect(V.tmTvAiheNimi('j_p7', () => 'FÖRSVARA BOXEN', 'x')).toBe('Försvara boxen');
  });
  it('pelaajan taidot (14 aihetta) näkyvät ruotsiksi kirjaston ruotsinnoksilla, fi ilman nimiFn:ää', () => {
    const SV = require('../lib/tm_teknistaktiset_sv.js'), sv = SV.TM_TT_SV || SV;
    const rivit = [{ id: 'a', joukkue: 'X', teema: 'T', alkaa: '2026-11-02', paattyy: '2026-12-01' }], nf = (k) => sv[k + '.nimi'] || null;
    const h = V.tmTvHTML({ rivit, omat: [], muokkaus: true, aiheNimi: nf, tallennaFn: 'x', kayta: 'x' }, { t: (x) => x });
    expect(h).toContain('>Passningsspel<'); expect(h).toContain('>Mottagning<'); expect(h).not.toContain('>Syöttäminen<');
    expect(V.tmTvHTML({ rivit, omat: [], muokkaus: true, tallennaFn: 'x', kayta: 'x' }, { t: (x) => x })).toContain('>Syöttäminen<');
  });
});
