/* SITOUMUS VUODENVAIHTEEN YLI (PM 25.12.2026, takaraja 31.12.). Sitoumus tallentuu idp_kausi/{vuosi} + idp_pelaaja/{vuosi}.pelaaja_sitoumus; kausitavoitteella on varapolku edelliseen vuoteen, sitoumuksella ei ollut → 1.1. sitoumus katosi (pelaaja: pyydettiin sitoutumaan uudelleen; VP/Master/Kehitystyöpöytä: "Sitoumusta ei löytynyt").
   Korjaus: lib/tm_idp_pelaaja_dok.js tmIdpSitoumusLataa (yksi lukija) + kirjoitus samaan vuoteen josta luettiin. Tämä testi ajaa lukijan JA oikeat kirjoittajafunktiot (Pelaaja_v7 _tallennaSitoumus, Master/Kehitystyöpöytä _ktVahvistaSitoumus, VP _vpVahvistaSitoumus) HTML:stä muistitietokantaa vasten; kello on asetettu (ei ajopäivän varassa).
   Rules (pelaajan kirjoitukset): tests/rules/firestore.rules.test.js "Sitoumus vuodenvaihteessa". */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import vm from 'vm';
const require = createRequire(import.meta.url);
const lue = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const D = require('../lib/tm_idp_pelaaja_dok.js');
const SID = 's1', PID = 'p1', P = (v, k) => 'seurat/' + SID + '/pelaajat/' + PID + '/' + (k || 'idp_kausi') + '/' + v;
const SIT26 = { itsearvio: { q1: 'a', q2: 'b', q3: 'c' }, rekisteri: 'showcase', jakso_alkoi: '2026-11-02', sitoumus_pvm: '2026-12-15T10:00:00.000Z', vahvistettu_pvm: null, vahvistettu_jakso_alkoi: null, vahvistaja_rooli: null };
const SIT26_V = Object.assign({}, SIT26, { vahvistettu_pvm: '2026-12-20T10:00:00.000Z', vahvistettu_jakso_alkoi: '2026-11-02', vahvistaja_rooli: 'valmentaja' });

/* Muistitietokanta: doc get/set(merge = syvä yhdistäminen kuten Firestore), batch, lukulaskuri */
function syva(a, b) { const o = Object.assign({}, a); for (const k of Object.keys(b)) o[k] = (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) ? syva(a[k], b[k]) : b[k]; return o; }
function tietokanta(alku) {
  const store = new Map(Object.entries(alku || {}).map(([k, v]) => [k, JSON.parse(JSON.stringify(v))])), luvut = [], kirjoitukset = [];
  const asetus = (polku, data, opts) => { kirjoitukset.push(polku); store.set(polku, opts && opts.merge && store.has(polku) ? syva(store.get(polku), data) : (opts && opts.merge ? JSON.parse(JSON.stringify(data)) : data)); };
  const ref = (polku) => ({ polku, id: polku.split('/').pop(), get: async () => { luvut.push(polku); const d = store.get(polku); return { exists: d !== undefined, data: () => (d === undefined ? undefined : JSON.parse(JSON.stringify(d))) }; },
    set: async (data, opts) => asetus(polku, data, opts), collection: (c) => kol(polku + '/' + c) });
  const kol = (polku) => ({ doc: (id) => ref(polku + '/' + id) });
  const db = { collection: (c) => kol(c), batch: () => { const t = []; return { set: (r, data, opts) => t.push([r.polku, data, opts]), commit: async () => t.forEach(([p, d, o]) => asetus(p, d, o)) }; } };
  return { db, store, luvut, kirjoitukset, lukuja: (osa) => luvut.filter((p) => p.includes(osa)).length };
}
const tavoiteDoc = { tavoitteet: [{ status: 'aktiivinen', fokus: { nimi: 'Syöttö' } }], paivitetty: 'x' };

describe('lib · tmIdpSitoumusLataa (lukija)', () => {
  const PELAAJA_PVM = SIT26.sitoumus_pvm;
  it('1.1.2027 klo 0–2 (vuosi 2027): sama jakso → sitoumus 2026-dokumentista, vuosi 2026 (kausitavoite on samoin 2026:ssa)', async () => {
    for (const lippu of [true, false]) {
      const t = tietokanta({ [P('2026')]: Object.assign({ pelaaja_sitoumus: SIT26 }, tavoiteDoc), [P('2026', 'idp_pelaaja')]: { pelaaja_sitoumus: SIT26 } });
      const r = await D.tmIdpSitoumusLataa(t.db, SID, PID, '2027', null, { sitoumusPvm: PELAAJA_PVM, idpPelaajaKirjoitus: lippu });
      expect(r.vuosi, 'lippu ' + lippu).toBe('2026'); expect(r.sit.sitoumus_pvm).toBe(SIT26.sitoumus_pvm);
    }
  });
  it('31.12.2026 (vuosi 2026): kuluva vuosi, ei lisälukua', async () => {
    const t = tietokanta({ [P('2026')]: { pelaaja_sitoumus: SIT26 } });
    const r = await D.tmIdpSitoumusLataa(t.db, SID, PID, '2026', { pelaaja_sitoumus: SIT26 }, { sitoumusPvm: PELAAJA_PVM, idpPelaajaKirjoitus: false });
    expect(r.vuosi).toBe('2026'); expect(t.luvut).toEqual([]);
  });
  it('kuluva vuosi voittaa kun siinä on sitoumus_pvm', async () => {
    const uusi = Object.assign({}, SIT26, { sitoumus_pvm: '2027-01-12T10:00:00.000Z', jakso_alkoi: '2027-01-12' });
    const t = tietokanta({ [P('2026')]: { pelaaja_sitoumus: SIT26_V }, [P('2027')]: { pelaaja_sitoumus: uusi } });
    const r = await D.tmIdpSitoumusLataa(t.db, SID, PID, '2027', { pelaaja_sitoumus: uusi }, { sitoumusPvm: PELAAJA_PVM, idpPelaajaKirjoitus: false });
    expect(r.vuosi).toBe('2027'); expect(r.sit.vahvistettu_pvm).toBeNull();
  });
  it('2027-dokumentissa vain tavoite (valmentaja) → sitoumus silti 2026:sta', async () => {
    const t = tietokanta({ [P('2026')]: { pelaaja_sitoumus: SIT26_V }, [P('2027')]: tavoiteDoc });
    const r = await D.tmIdpSitoumusLataa(t.db, SID, PID, '2027', tavoiteDoc, { sitoumusPvm: PELAAJA_PVM, idpPelaajaKirjoitus: false });
    expect(r.vuosi).toBe('2026'); expect(r.sit.vahvistettu_pvm).toBe(SIT26_V.vahvistettu_pvm);
  });
  it('2027-dokumentissa vajaa sitoumus (vain vahvistus, ei sitoumus_pvm:ää) → ohitetaan, 2026:n sitoumus voittaa', async () => {
    const vajaa = { pelaaja_sitoumus: { vahvistettu_pvm: '2027-01-02T09:00:00.000Z', vahvistettu_jakso_alkoi: '2026-11-02', vahvistaja_rooli: 'vp' } };
    const t = tietokanta({ [P('2026')]: { pelaaja_sitoumus: SIT26 }, [P('2027')]: vajaa });
    const r = await D.tmIdpSitoumusLataa(t.db, SID, PID, '2027', vajaa, { sitoumusPvm: PELAAJA_PVM, idpPelaajaKirjoitus: false });
    expect(r.vuosi).toBe('2026'); expect(r.sit.sitoumus_pvm).toBe(SIT26.sitoumus_pvm);
    const ilmanPikakenttaa = await D.tmIdpSitoumusLataa(t.db, SID, PID, '2027', vajaa, { idpPelaajaKirjoitus: false });
    expect(ilmanPikakenttaa.sit, 'vajaa ei ole sitoumus').toBeNull();
  });
  it('lippu päällä: idp_pelaaja → idp_kausi -järjestys säilyy kummassakin vuodessa (idp_pelaaja voittaa)', async () => {
    const t = tietokanta({ [P('2026')]: { pelaaja_sitoumus: Object.assign({}, SIT26, { sitoumus_pvm: '2026-12-01T00:00:00.000Z' }) }, [P('2026', 'idp_pelaaja')]: { pelaaja_sitoumus: SIT26 } });
    const r = await D.tmIdpSitoumusLataa(t.db, SID, PID, '2027', null, { sitoumusPvm: PELAAJA_PVM, idpPelaajaKirjoitus: true });
    expect(r.sit.sitoumus_pvm).toBe(SIT26.sitoumus_pvm); expect(t.lukuja('/idp_pelaaja/')).toBe(2);   // 2027 + 2026
  });
  it('LUKUMÄÄRÄ: idp_sitoumus_pvm kuluvalta vuodelta tai puuttuu → 0 lisälukua edellisestä vuodesta', async () => {
    for (const pvm of ['2027-01-03T10:00:00.000Z', undefined, null, '']) {
      const t = tietokanta({ [P('2026')]: { pelaaja_sitoumus: SIT26 } });
      const r = await D.tmIdpSitoumusLataa(t.db, SID, PID, '2027', null, { sitoumusPvm: pvm, idpPelaajaKirjoitus: true });
      expect(r.sit, String(pvm)).toBeNull(); expect(t.luvut.filter((p) => p.includes('/2026')), String(pvm)).toEqual([]);
    }
  });
  it('Helsingin vuosi: sitoumus_pvm 31.12.2026 klo 23.30 Suomen aikaa (21.30Z) = 2026; 1.1.2027 klo 00.30 (22.30Z 31.12.) = 2027 → ei edellisen vuoden lukua', async () => {
    const t = tietokanta({ [P('2026')]: { pelaaja_sitoumus: SIT26 } });
    expect((await D.tmIdpSitoumusLataa(t.db, SID, PID, '2027', null, { sitoumusPvm: '2026-12-31T21:30:00.000Z', idpPelaajaKirjoitus: false })).vuosi).toBe('2026');
    const t2 = tietokanta({ [P('2026')]: { pelaaja_sitoumus: SIT26 } });
    expect((await D.tmIdpSitoumusLataa(t2.db, SID, PID, '2027', null, { sitoumusPvm: '2026-12-31T22:30:00.000Z', idpPelaajaKirjoitus: false })).sit).toBeNull(); expect(t2.luvut).toEqual([]);
  });
  it('deps.nytSit: kuluvaa vuotta ei lueta uudelleen (Pelaaja_v7 antaa jo ratkaistun)', async () => {
    const t = tietokanta({ [P('2026')]: { pelaaja_sitoumus: SIT26 } });
    const r = await D.tmIdpSitoumusLataa(t.db, SID, PID, '2027', null, { nytSit: null, sitoumusPvm: PELAAJA_PVM, idpPelaajaKirjoitus: false });
    expect(r.vuosi).toBe('2026'); expect(t.lukuja('/2027')).toBe(0);
  });
  it('edellisen vuoden idp_kausi-luku epäonnistuu (permission-denied) → idp_pelaaja hoitaa, ei kaadu', async () => {
    const t = tietokanta({ [P('2026', 'idp_pelaaja')]: { pelaaja_sitoumus: SIT26 } });
    const kol = t.db.collection;
    t.db.collection = (c) => { const k = kol(c); return { doc: (id) => { const d = k.doc(id); return { polku: d.polku, collection: (a) => { const x = d.collection(a); return { doc: (v) => { const y = x.doc(v); return a === 'pelaajat' || !/idp_kausi/.test(String(a)) ? y : y; } }; } }; } }; };
    const alkuperainen = t.db.collection;
    t.db.collection = (c) => ({ doc: (sid) => ({ collection: (a) => ({ doc: (pid) => ({ collection: (k) => ({ doc: (v) => (k === 'idp_kausi' ? { get: async () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }); }, polku: 'x' } : alkuperainen(c).doc(sid).collection(a).doc(pid).collection(k).doc(v)) }) }) }) }) });
    const r = await D.tmIdpSitoumusLataa(t.db, SID, PID, '2027', null, { sitoumusPvm: PELAAJA_PVM, idpPelaajaKirjoitus: true });
    expect(r.vuosi).toBe('2026'); expect(r.sit.sitoumus_pvm).toBe(SIT26.sitoumus_pvm);
  });
});

/* ── kirjoittajat: oikeat funktiot HTML:stä ─────────────────────────────────────────────────────────────────────────────────────────── */
const pura = (src, alku) => { const i = src.indexOf(alku); if (i < 0) throw new Error('ei löydy: ' + alku); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (d === 0) break; } } return src.slice(i, j + 1); };
const KELLO_2027 = () => '2027';   // idpKausivuosi(new Date()) kun kello on 2.1.2027 (Helsinki)
const nyt = '2027-01-02T10:00:00.000Z';
const alkuDokit = (vahvistettu) => ({ [P('2026')]: Object.assign({ pelaaja_sitoumus: vahvistettu ? SIT26_V : SIT26 }, tavoiteDoc), [P('2026', 'idp_pelaaja')]: { pelaaja_sitoumus: vahvistettu ? SIT26_V : SIT26, paivitetty: 'x' } });
const pelaajaDok = { id: PID, idp_sitoumus_pvm: SIT26.sitoumus_pvm, jaksofokus: { alkoi: '2026-11-02' } };

describe('Pelaaja_v7 · _p7JvKirjoita (jakson valinta ja lopun arvio vuodenvaihteessa)', () => {
  const src = lue('TalentMaster_Pelaaja_v7.html'), fn = pura(src, 'async function _p7JvKirjoita('), JV = require('../lib/tm_jakson_valinta.js');
  async function aja({ lippu, vanhentunut, vahvistettu, luettuVuosi, loppu }) {
    const t = tietokanta(alkuDokit(vahvistettu)); D.LIPPU.kirjoitus = lippu;
    try {
      const prev = vahvistettu ? SIT26_V : SIT26, alkoi = vanhentunut ? '2027-01-04' : '2026-11-02';
      const win = { _db: t.db, _auth: null, TM_P7_JAKSO: require('../lib/tm_p7_jakso.js'), TM_IDP_PELAAJA_DOK: D, _p7Sitoumus: prev, _p7SitoumusVuosi: luettuVuosi };
      const ctx = { window: win, _pelaaja: { id: PID, seuraId: SID, idp_sitoumus_pvm: SIT26.sitoumus_pvm }, _isDemoUser: false, console, Date, Promise, idpKausivuosi: KELLO_2027, _p7IdpVarmista: async () => true, _p7Verkossa: () => true, _p7Aikaraja: (x) => x, _p7EiYhteyttaVirhe: () => new Error('x') };
      vm.createContext(ctx); vm.runInContext(fn + '\nthis._f = _p7JvKirjoita;', ctx);
      const prev1 = loppu ? JV.tmJvKirjoitaValinta(prev, '2026-11-02', { valinta: { koodi: 'y_h1', oma: null, teksti: 'Haltuunotto' }, viikkoteko: '' }, { nyt: '2026-11-03T10:00:00.000Z' }) : prev; win._p7Sitoumus = prev1;
      const sit = loppu ? JV.tmJvKirjoitaLoppu(prev1, '2026-11-02', { arvio: 'usein', teksti: 'Onnistui' }, { nyt: '2027-01-10T10:00:00.000Z' })
        : JV.tmJvKirjoitaValinta(prev, alkoi, { valinta: { koodi: 'y_h1', oma: null, teksti: 'Haltuunotto' }, viikkoteko: '' }, { nyt: '2027-01-04T10:00:00.000Z', fokusNimi: 'Syöttö' });
      await ctx._f(sit, !!loppu || !vanhentunut);
      return { t, win };
    } finally { D.LIPPU.kirjoitus = true; }
  }
  for (const lippu of [true, false]) {
    it('valinta 2.1.2027 SAMALLA jaksolla (lippu ' + lippu + '): kirjoitus 2026-dokumentteihin, vahvistettu_* säilyy (Rules), 2027-dokumenttia ei synny', async () => {
      const { t } = await aja({ lippu, vanhentunut: false, vahvistettu: true, luettuVuosi: '2026' });
      const s = t.store.get(P('2026')).pelaaja_sitoumus; expect(s.vahvistettu_pvm).toBe(SIT26_V.vahvistettu_pvm); expect(s.jaksot['2026-11-02'].valinta.koodi).toBe('y_h1');
      expect(t.store.has(P('2027')), '2027 kausi').toBe(false); expect(t.store.has(P('2027', 'idp_pelaaja')), '2027 pelaaja').toBe(false);
      if (lippu) expect(t.store.get(P('2026', 'idp_pelaaja')).pelaaja_sitoumus.jaksot['2026-11-02'].valinta.koodi).toBe('y_h1'); else expect(t.kirjoitukset.some((p) => p.includes('idp_pelaaja'))).toBe(false);
    });
    it('UUSI jakso tammikuussa (lippu ' + lippu + '): kirjoitus 2027-dokumenttiin, vahvistettu_* = null; 2026 ennallaan', async () => {
      const { t } = await aja({ lippu, vanhentunut: true, vahvistettu: true, luettuVuosi: '2026' });
      const s27 = t.store.get(P('2027')).pelaaja_sitoumus;
      expect([s27.vahvistettu_pvm, s27.vahvistettu_jakso_alkoi, s27.vahvistaja_rooli]).toEqual([null, null, null]); expect(s27.jakso_alkoi).toBe('2027-01-04'); expect(s27.jaksot['2027-01-04'].valinta.koodi).toBe('y_h1');
      expect(t.store.get(P('2026')).pelaaja_sitoumus.vahvistettu_pvm, '2026 ennallaan').toBe(SIT26_V.vahvistettu_pvm); expect(t.store.get(P('2026')).pelaaja_sitoumus.itsearvio.q1).toBe('a');
      if (lippu) expect(t.store.get(P('2027', 'idp_pelaaja')).pelaaja_sitoumus.vahvistettu_pvm).toBeNull();
    });
    it('VUODENVAIHTEEN YLI MENEVÄ JAKSO (lippu ' + lippu + '): valinta marraskuussa ja lopun arvio tammikuussa päätyvät SAMAAN dokumenttiin (2026) ja samaan jaksoavaimeen', async () => {
      const { t } = await aja({ lippu, loppu: true, vanhentunut: false, vahvistettu: false, luettuVuosi: '2026' });
      const s = t.store.get(P('2026')).pelaaja_sitoumus; expect(s.jaksot['2026-11-02'].loppu.arvio).toBe('usein'); expect(s.jaksot['2026-11-02'].loppu.teksti).toBe('Onnistui');
      expect(t.store.has(P('2027')), 'ei 2027-dokumenttia').toBe(false); if (lippu) expect(t.store.get(P('2026', 'idp_pelaaja')).pelaaja_sitoumus.jaksot['2026-11-02'].loppu.arvio).toBe('usein');
    });
  }
  it('uusi jakso samassa vuodessa jossa vanha vahvistus (luettu = kuluva): vahvistettu_* säilyy (Rules: update ei muuta vahvistettu_pvm:ää)', async () => {
    const { t } = await aja({ lippu: false, vanhentunut: true, vahvistettu: true, luettuVuosi: '2027' }); expect(t.store.get(P('2026')).pelaaja_sitoumus.vahvistettu_pvm).toBe(SIT26_V.vahvistettu_pvm);
    expect(t.store.get(P('2027')).pelaaja_sitoumus.vahvistettu_pvm).toBe(SIT26_V.vahvistettu_pvm);
  });
});

describe('VP-lataus (vahvistusfunktiot poistettu ALOITUSSIVU B:ssä; kirjoittaja on vain pelaaja)', () => {
  it('VP-lataus asettaa _idpSitoumus + _idpSitoumusVuosi (aiempi // -kommentti nieli sijoituksen) — lähdekooditarkistus', () => {
    const src = lue('TalentMaster_VP_v25.html'); expect(src).toMatch(/\n\s*if \(_sitL\) tgt\._idpSitoumus = _sitL;/); expect(src).toContain('tgt._idpSitoumusVuosi = _sl.vuosi');
  });
});

describe('kaikki lukijat käyttävät yhteistä lukijaa', () => {
  it('HTML:issä ei suoria tmIdpPelaajaLueSitoumus-kutsuja (vain lib tmIdpSitoumusLataa); Vanhempi_v2 ei lue pelaaja_sitoumus:ta', () => {
    for (const f of ['TalentMaster_Pelaaja_v7.html', 'TalentMaster_VP_v25.html', 'TalentMaster_Master_v16.html', 'TalentMaster_Kehitystyopoyta.html', 'TalentMaster_Seura.html']) { expect(lue(f), f).not.toContain('tmIdpPelaajaLueSitoumus('); }
    for (const f of ['TalentMaster_VP_v25.html', 'TalentMaster_Pelaaja_v7.html']) expect(lue(f), f).toContain('tmIdpSitoumusLataa');   // lukijat; Master/Kehitystyöpöytä eivät enää kirjoita sitoumusta
    expect(lue('TalentMaster_Vanhempi_v2.html')).not.toContain('pelaaja_sitoumus');
  });
});
