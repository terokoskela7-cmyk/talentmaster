/**
 * PR 1e-B1 — (1) kalenterin tunnistesääntö, (2) korjaa_kalenterin_joukkue.js:n nimestä johdettu varahaku pois,
 *            (3) YKSI ikäfunktio (vuosi → ikaryhma → nimi), (4) samannimisen joukkueen luonti estetty.
 * Briiffi: "PR 1e / Katselmoinnin tulokset PR #1416". Fixturet keksittyjä (repo on julkinen). Roolit: valmentaja ja vp.
 * Tilanne nimenvaihdon jälkeen (kausi 2027): kpv_u13 (2013 syntyneet) P13 → P14; kpv_u12 (2014 syntyneet) P12 → P13.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import vm from 'vm';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const lue = (p) => readFileSync(join(JUURI, p), 'utf8');
const J = require('../lib/tm_joukkue.js');
const JF = require('../functions/tm_joukkue.js');
const KY = require('../lib/tm_kalenteri_kyselyt.js');
const KL = require('../lib/tm_koti_luvut.js');
const VP = require('../lib/tm_viikkopohja.js');
const JJ = require('../lib/tm_joukkuejakso.js');
const KA = require('../lib/tm_kayttoaste.js');
function pura(src, t) { const i = src.indexOf(t); expect(i, t).toBeGreaterThan(-1); let d = 0; for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && !--d) return src.slice(i, k + 1); } throw new Error('sulkeet'); }

const A = { id: 'kpv_u13', nimi: 'KPV P14', vuosi: 2013 };   // vaihdon jälkeen
const B = { id: 'kpv_u12', nimi: 'KPV P13', vuosi: '2014' };  // vaihdon jälkeen (vuosi tekstinä)
const DOCS = [A, B];
const EV = { id: 'e1', tyyppi: 'harjoitus', joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', joukkueet: ['kpv_u13'], pvm: '2027-01-12' };   // luotu ennen vaihtoa
const ROOLIT = ['valmentaja', 'vp'];

describe('Kalenteri: sama harjoitus nimenvaihdon jälkeen vain YHDELLE joukkueelle', () => {
  it('tmTapahtumaJoukkueelle: id ratkaisee, joukkue_nimi on vain näyttöä', () => {
    expect(KY.tmTapahtumaJoukkueelle(EV, { id: A.id, nimi: A.nimi })).toBe(true);
    expect(KY.tmTapahtumaJoukkueelle(EV, { id: B.id, nimi: B.nimi })).toBe(false);   // ennen korjausta: true (joukkue_nimi 'KPV P13' = B:n uusi nimi)
  });
  it('tapahtuma ilman tunnistetta (vain joukkue_nimi) toimii nimellä; usean joukkueen tapahtuma joukkueet[]:llä', () => {
    expect(KY.tmTapahtumaJoukkueelle({ joukkue_nimi: 'KPV P14' }, { id: A.id, nimi: A.nimi })).toBe(true);
    const moni = { joukkue: null, joukkueet: ['kpv_u13', 'kpv_u12'], joukkue_nimi: 'KPV P13 · KPV P14' };
    expect(KY.tmTapahtumaJoukkueelle(moni, { id: A.id, nimi: A.nimi })).toBe(true);
    expect(KY.tmTapahtumaJoukkueelle(moni, { id: 'x', nimi: 'KPV P13' })).toBe(false);
  });
  it('kohde ilman tunnistetta (docit lataamatta): vertailu nimellä, ei kaatumista', () => {
    expect(KY.tmTapahtumaJoukkueelle({ joukkue_nimi: 'KPV P14' }, 'KPV P14')).toBe(true);
    expect(KY.tmTapahtumaJoukkueelle(EV, 'kpv_u13')).toBe(true);
  });
  it('taukorivi joukkueelle rajattuna: vain oman joukkueen id osuu', () => {
    const tauko = { tyyppi: 'joukkueen_vapaa', joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', alkaa: '2027-02-01', paattyy: '2027-02-03', pvm: '2027-02-01' };
    expect(KY.tmKalTauot([tauko], 'kpv_u13').length).toBe(1);
    expect(KY.tmKalTauot([tauko], 'kpv_u12').length).toBe(0);
  });
  it('lib ja functions: tmTapahtumanJoukkueviitteet identtinen', () => {
    expect(J.tmTapahtumanJoukkueviitteet(EV)).toEqual(['kpv_u13']);
    expect(JF.tmTapahtumanJoukkueviitteet(EV)).toEqual(['kpv_u13']);
    expect(lue('functions/tm_joukkue.js')).toBe(lue('lib/tm_joukkue.js'));
  });
  it('Täytä viikko: _kohdeTasmaa-polku (tmTaytaViikko) — B:n joukkueella ei näy A:n harjoitusta "olemassa"-ohituksena', () => {
    const SRC = lue('lib/tm_viikkopohja.js');
    expect(SRC).not.toMatch(/\[e\.joukkue, e\.joukkue_nimi\]/);
  });
  it('koti_luvut.testiKuuluuJoukkueelle: testitapahtuma id:llä osuu vain omaan joukkueeseen', () => {
    const t = { joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13' };
    expect(KL.testiKuuluuJoukkueelle(t, { id: A.id, nimi: A.nimi })).toBe(true);
    expect(KL.testiKuuluuJoukkueelle(t, { id: B.id, nimi: B.nimi })).toBe(false);
    expect(KL.testiKuuluuJoukkueelle({}, { id: B.id, nimi: B.nimi })).toBe(true);   // joukkueeton = koko seura
    expect(KL.testiKuuluuJoukkueelle(t, null)).toBe(true);
    expect(KL.avoimetTestit([Object.assign({ tila: 'avoin' }, t)], { id: B.id, nimi: B.nimi }).length).toBe(0);
    expect(lue('functions/tm_koti_luvut.js')).toBe(lue('lib/tm_koti_luvut.js'));
  });
  it('VP-koti: kalenterin testitapahtuma id:llä varaa vain oman joukkueen päivän (joukkue_nimi ei lisää toista joukkuetta)', () => {
    const VK = require('../lib/tm_vp_koti.js'), nyt = Date.UTC(2027, 0, 12, 10);
    const m = { rivit: [{ n: 12, nimi: A.nimi, jid: A.id, jakso: { voimassa: false } }, { n: 12, nimi: B.nimi, jid: B.id, jakso: { voimassa: false } }, { n: 12, nimi: 'KPV T14', jid: 'kpv_t14', jakso: { voimassa: false } }] };
    const ev = { tyyppi: 'testitapahtuma', joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', alkaa: nyt + 86400000 };
    const km = VK.tmKotiKaynnistysMalli(m, { yhteensa: {}, koosteJ: {}, testit: [], nimet: { kpv_u13: A.nimi, kpv_u12: B.nimi }, kalenteri: [ev], nytMs: nyt });
    expect(km.askeleet.find((x) => x.id === 'testipaivat').a).toBe(1);   // ennen korjausta 2 (A id:llä + B nimellä "KPV P13")
    const km2 = VK.tmKotiKaynnistysMalli(m, { yhteensa: {}, koosteJ: {}, testit: [], nimet: {}, kalenteri: [{ tyyppi: 'testitapahtuma', joukkue_nimi: 'KPV P13', alkaa: nyt + 86400000 }], nytMs: nyt });
    expect(km2.askeleet.find((x) => x.id === 'testipaivat').a).toBe(1);   // vain nimi (ei tunnistetta) → nimellä
  });
  for (const rooli of ROOLIT) {
    it('Master _calSuodataJoukkue (' + rooli + '): oma joukkue näkee tapahtuman, toinen ei', () => {
      const MA = lue('TalentMaster_Master_v16.html');
      const teeSb = (joukkue, id) => { const sb = { _joukkue: joukkue, _calJoukkueId: () => id, window: { TM_KALENTERI_KYSELYT: KY }, _rooli: rooli }; vm.createContext(sb); vm.runInContext(pura(MA, 'const _calSuodataJoukkue = ').replace('const _calSuodataJoukkue =', 'var _f ='), sb); return sb; };
      const lause = MA.slice(MA.indexOf('const _calSuodataJoukkue = '), MA.indexOf('\n', MA.indexOf('const _calSuodataJoukkue = ')));
      const luo = (j, id) => { const sb = { _joukkue: j, _calJoukkueId: () => id, window: { TM_KALENTERI_KYSELYT: KY } }; vm.createContext(sb); vm.runInContext(lause.replace('const _calSuodataJoukkue', 'var _calSuodataJoukkue'), sb); return sb._calSuodataJoukkue; };
      expect(luo('KPV P14', 'kpv_u13')(EV)).toBe(true);
      expect(luo('KPV P13', 'kpv_u12')(EV)).toBe(false);
      void teeSb;
    });
  }
});

describe('korjaa_kalenterin_joukkue.js: nimestä tehty varahaku (normalisoiDocId) pois', () => {
  const S = require('../scripts/korjaa_kalenterin_joukkue.js');
  it('vaihdon jälkeen "Sibbovargarna P10" EI osu id:hen sibbovargarna_p10 (nyt nimeltään P11)', () => {
    const docs = [{ id: 'sibbovargarna_p10', nimi: 'Sibbovargarna P11' }];
    const r = S.laske([{ id: 'e1', joukkue: 'Sibbovargarna P10', joukkueet: [] }], docs);
    expect(r.muutokset.length).toBe(0);
    expect(r.tunnistamattomat.length).toBe(1);
  });
  it('nimi joka vastaa docin nykyistä nimeä muutetaan edelleen tunnisteeksi; id pysyy', () => {
    const docs = [{ id: 'sibbovargarna_p10', nimi: 'Sibbovargarna P11' }];
    const r = S.laske([{ id: 'e1', joukkue: 'Sibbovargarna P11' }, { id: 'e2', joukkue: 'sibbovargarna_p10', joukkue_nimi: 'Sibbovargarna P11', joukkueet: ['sibbovargarna_p10'] }], docs);
    expect(r.muutokset.map((m) => m.id)).toEqual(['e1']);
    expect(r.muutokset[0].data.joukkue).toBe('sibbovargarna_p10');
  });
  it('normalisoiDocId ei ole enää viedyssä API:ssa eikä lähteessä', () => {
    expect(Object.keys(S)).not.toContain('normalisoiDocId');
    expect(lue('scripts/korjaa_kalenterin_joukkue.js')).not.toMatch(/normalisoiDocId/);
  });
});

describe('YKSI ikäfunktio tmJoukkueenIka(j, kausi): vuosi → ikaryhma → nimi', () => {
  for (const [nimi, M] of [['lib', J], ['functions', JF]]) {
    it(nimi + ': vuosi numerona ja tekstinä, kausi parametrina', () => {
      expect(M.tmJoukkueenIka({ vuosi: 2014 }, 2027)).toBe(13);
      expect(M.tmJoukkueenIka({ vuosi: '2014' }, 2027)).toBe(13);
      expect(M.tmJoukkueenIka({ vuosi: ' 2014 ', nimi: 'Seura P99' }, 2026)).toBe(12);
    });
    it(nimi + ': vuosi voittaa vanhentuneen ikaryhma/nimen; sen puuttuessa ikaryhma, sitten nimi', () => {
      expect(M.tmJoukkueenIka({ vuosi: 2013, ikaryhma: 'P13', nimi: 'KPV P13' }, 2027)).toBe(14);
      expect(M.tmJoukkueenIka({ ikaryhma: 'U12', nimi: 'KPV P13' })).toBe(12);
      expect(M.tmJoukkueenIka({ nimi: 'KPV P13' })).toBe(13);
      expect(M.tmJoukkueenIka({ ikaryhma: 'Edustus', nimi: 'KPV T16' })).toBe(16);
      expect(M.tmJoukkueenIka('KPV T18')).toBe(18);
    });
    it(nimi + ': "Seura 2014 Blå" ei anna 20 (vuosiluku ei ole ikä); F ja kirjaimet tunnistetaan', () => {
      expect(M.tmJoukkueenIka({ nimi: 'Seura 2014 Blå' })).toBeNull();
      expect(M.tmJoukkueenIka({ nimi: 'Seura 2014 Blå', vuosi: 2014 }, 2027)).toBe(13);
      expect(M.tmJoukkueenIka({ nimi: 'Seura F14' })).toBe(14);
      expect(M.tmJoukkueenIka({ nimi: 'Edustus' })).toBeNull();
      expect(M.tmJoukkueenIka(null)).toBeNull();
    });
    it(nimi + ': vuosi järjettömän ikäinen (aikuisjoukkue) → putoaa tekstiin', () => {
      expect(M.tmJoukkueenIka({ vuosi: 1990, nimi: 'Seura Edustus' }, 2027)).toBeNull();
    });
  }
  it('kolme libiä käyttää samaa: joukkuejakso, viikkopohja, kayttoaste/kooste', () => {
    expect(JJ.tmJoukkueenIka({ nimi: 'Seura 2014 Blå' })).toBeNull();   // ennen: 20
    expect(JJ.tmJoukkueenIka({ nimi: 'Seura Blå', vuosi: '2014' })).toBe(new Date().getFullYear() - 2014);
    expect(VP.tmJoukkueenIka({ ika: 'U13' })).toBe(13);
    expect(VP.tmJoukkueenIka({ ikaluokka: 'Seura 2014 Blå' })).toBeNull();
    expect(VP.tmJoukkueenIka({ ika: 12 })).toBe(12);
    expect(lue('lib/tm_joukkuejakso.js')).not.toMatch(/\/\(\\d\{1,2\}\)\/\.exec/);
    expect(lue('lib/tm_viikkopohja.js')).not.toMatch(/\/\(\\d\{1,2\}\)\/\.exec/);
  });
  it('_joukkueLajiAvain / lajittelu: tekstimuotoinen vuosi lajittuu kuten numero; F tunnistetaan', () => {
    const l = J.lajitteleJoukkueetIkaluokittain([{ id: 'a', nimi: 'Blå', vuosi: '2012' }, { id: 'b', nimi: 'Röd', vuosi: 2014 }, { id: 'c', nimi: 'X P9' }]);
    expect(l.map((x) => x.id)).toEqual(['c', 'b', 'a']);   // P9, sitten nuorin vuosi (2014) ennen 2012
    const f = J.lajitteleJoukkueetIkaluokittain([{ id: 'u', nimi: 'S U12' }, { id: 'f', nimi: 'S F12' }, { id: 'p', nimi: 'S P12' }]);
    expect(f.map((x) => x.id)).toEqual(['p', 'u', 'f']);
  });
  it('käyttöaste: järjestys käyttää koosteen ika-kenttää (vuodesta), ei pelkkää nimeä', () => {
    const k = { joukkueet: { a: { nimi: 'Seura Blå', ika: 13 }, b: { nimi: 'Seura Röd', ika: 11 } } };
    const r = KA.tmKayttoasteJoukkueet([k]);
    void r;
    expect(lue('lib/tm_kayttoaste.js')).toMatch(/j\.ika/);
    expect(lue('lib/tm_seuran_kooste.js')).toMatch(/ika: /);
    expect(lue('functions/tm_seuran_kooste.js')).toBe(lue('lib/tm_seuran_kooste.js'));
  });
});

describe('Samannimisen joukkueen luonti estetty (VP ja Seura-sivu)', () => {
  const VPH = lue('TalentMaster_VP_v25.html'), SH = lue('seura/seura_hallinta.js'), TL = (k) => require('../lib/tm_lang.js').TM_LANG.fi.yleiset[k.split('.')[1]];
  function fakeDb(alku) {
    const store = new Map(Object.entries(alku));
    return { store, collection: () => ({ doc: () => ({ collection: () => ({ doc: (id) => ({ path: 'seurat/s/joukkueet/' + id }) }) }) }),
      async runTransaction(fn) { const kirj = []; const tx = { async get(r) { const v = store.get(r.path); return { exists: v !== undefined, data: () => v }; }, set(r, d) { kirj.push([r.path, d]); } }; const t = await fn(tx); kirj.forEach(([p, d]) => store.set(p, d)); return t; } };
  }
  const NIMET = { x_p10: 'X P11', x_p11: 'X P12' };
  const ALKU = () => ({ 'seurat/s/joukkueet/x_p10': { nimi: 'X P11' }, 'seurat/s/joukkueet/x_p11': { nimi: 'X P12' } });
  for (const syote of ['X P11', ' x  p11 ', 'X P12']) {
    it('VP: nimi "' + syote + '" on jo olemassa → ei kirjoitusta, ilmoitus', async () => {
      const db = fakeDb(ALKU()), toastit = [], sb = { t: TL, tmNormJoukkueAvain: J.tmNormJoukkueAvain, db, _seuraId: 's', _joukkueNimet: Object.assign({}, NIMET), toast: (m, t) => toastit.push([m, t]), vpT: (x) => x, prompt: () => syote, _vpPelTaytaKohdeValitsin() {}, document: { getElementById: () => ({}) }, firebase: { firestore: { FieldValue: { serverTimestamp: () => 'TS' } } } };
      vm.createContext(sb); vm.runInContext(pura(VPH, 'async function _vpPelUusiJoukkue('), sb); await vm.runInContext('_vpPelUusiJoukkue()', sb);
      expect(db.store.size).toBe(2); expect(toastit.some(([m, t]) => /Tämänniminen joukkue on jo olemassa/.test(m) && t === 'virhe')).toBe(true);
    });
  }
  it('VP: uusi nimi "X P10" (vapaa) luodaan — vaihdon jälkeen vanha nimi on vapaa', async () => {
    const db = fakeDb(ALKU()), sb = { t: TL, tmNormJoukkueAvain: J.tmNormJoukkueAvain, db, _seuraId: 's', _joukkueNimet: Object.assign({}, NIMET), toast() {}, vpT: (x) => x, prompt: () => 'X P10', _vpPelTaytaKohdeValitsin() {}, document: { getElementById: () => ({}) }, firebase: { firestore: { FieldValue: { serverTimestamp: () => 'TS' } } } };
    vm.createContext(sb); vm.runInContext(pura(VPH, 'async function _vpPelUusiJoukkue('), sb); await vm.runInContext('_vpPelUusiJoukkue()', sb);
    expect(db.store.get('seurat/s/joukkueet/x_p10_2').nimi).toBe('X P10');
  });
  it('Seura tallennaJoukkue: sama nimi → ei kirjoitusta, modaalivirhe', async () => {
    const db = fakeDb(ALKU()), arvot = { jouk_nimi: 'x p11', jouk_ika: 'P11', jouk_id: 'x_p99', jouk_vuosi: '2016' }, viestit = [];
    const sb = { t: TL, tmNormJoukkueAvain: J.tmNormJoukkueAvain, db, tila: { seuraId: 's', joukkueet: [{ id: 'x_p10', nimi: 'X P11' }, { id: 'x_p11', nimi: 'X P12' }] }, tmHT: (x) => x, naytaModalVirhe: (a, m) => viestit.push(m), naytaToast() {}, suljeModal() {}, document: { getElementById: (id) => (id in arvot ? { value: arvot[id] } : { disabled: false, textContent: '' }) }, firebase: { firestore: { FieldValue: { serverTimestamp: () => 'TS' } } } };
    vm.createContext(sb); vm.runInContext(pura(SH, 'async function tallennaJoukkue('), sb); await vm.runInContext('tallennaJoukkue()', sb);
    expect(db.store.size).toBe(2); expect(viestit.some((m) => /Tämänniminen joukkue on jo olemassa/.test(m))).toBe(true);
  });
});

/* ── Katselmointi #1418: Täytä viikko tietää joukkueen iän (vuosi/ikaryhma yhteisestä funktiosta, viikon vuodella) ── */
describe('Täytä viikko: joukkueen ikä yhteisestä ikäfunktiosta täytettävän viikon vuodella', () => {
  const TT = require('../lib/tm_kalenteri_taytto.js');
  const POHJAT = VP.tmPalloliitonPohjat(JSON.parse(lue('docs/data/spl_viikkopohjat_2023.json')));
  async function tilaViikolle(jd, ma) {
    const doc = { get: async () => ({ exists: true, data: () => ({ pohjat: POHJAT }) }), collection: () => ({ doc: () => doc }) };
    const env = { db: { collection: () => ({ doc: () => doc }) }, seuraId: () => 's', uid: () => 'u', demo: () => false, joukkue: () => jd.nimi, joukkueDocit: () => [jd], lataaJoukkueDocit: async () => [jd], tapahtumat: () => [], pelaajat: () => [],
      johto: () => true, saaKirjoittaa: () => true, maanantai: () => ma, rerender() {}, toast() {}, t: (x) => x, palvelinAika: () => 'TS', ts: () => ({}) };
    const c = TT.tmKalTayttoLuo(env); await c.lataa(); return c.tila(ma);
  }
  it('{ikaryhma:"U13", vuosi:2013, pelimuoto:"8v8"} → nuoruusvaiheen pohja (ennen: ika-kenttiä ei ollut → lapsuus)', async () => {
    const t = await tilaViikolle({ id: 'kpv_u13', nimi: 'KPV P13', ikaryhma: 'U13', vuosi: 2013, pelimuoto: '8v8' }, '2026-10-19');
    expect(t.tyyppi).toBe('tayta'); expect(t.pohjaNimi).toBe(POHJAT.filter((p) => p.avain === 'spl_8v8_nuoruus')[0].nimi);
  });
  it('viikon vuosi ratkaisee: sama joukkue vuonna 2027 on 14-vuotias → edelleen nuoruus; vuosi tekstinä ("2013") toimii samoin', async () => {
    const nuor = POHJAT.filter((p) => p.avain === 'spl_8v8_nuoruus')[0].nimi;
    expect((await tilaViikolle({ id: 'kpv_u13', nimi: 'KPV P14', vuosi: '2013', pelimuoto: '8v8' }, '2027-01-18')).pohjaNimi).toBe(nuor);
  });
  it('nuori joukkue (vuosi 2018, 8 v) saa lapsuusvaiheen pohjan', async () => {
    const lap = POHJAT.filter((p) => p.avain === 'spl_8v8_lapsuus')[0].nimi;
    expect((await tilaViikolle({ id: 'a_u8', nimi: 'A P8', vuosi: 2018, pelimuoto: '8v8' }, '2026-10-19')).pohjaNimi).toBe(lap);
  });
});

describe('Kehitystyöpöytä: tauko pelaajan joukkueen kautta vain tunnisteilla (nimi vain jos tunnisteita ei ole)', () => {
  const KT = require('../lib/tm_kehitystyopoyta.js'), H = (s) => Date.parse(s + '+03:00'), NYT = H('2026-10-14T12:00:00');
  const tauko = (o) => Object.assign({ tyyppi: 'seuran_tauko', nimi: 'Leiri', alkaa: H('2026-10-14T00:00:00'), paattyy: H('2026-10-14T23:59:00') }, o);
  it('nimenvaihdon jälkeen: kpv_u12:n pelaaja (nimi "KPV P13") EI saa kpv_u13:n taukoa, vaikka tapahtuman joukkue_nimi on "KPV P13"', () => {
    const p = { id: 'p', joukkue: 'KPV P13', joukkueet: ['kpv_u12'] };
    expect(KT.tmKtKalenteri(p, [tauko({ joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', joukkueet: ['kpv_u13'] })], NYT).tauko).toBeNull();
    expect(KT.tmKtKalenteri(Object.assign({}, p, { joukkueet: ['kpv_u13'] }), [tauko({ joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', joukkueet: ['kpv_u13'] })], NYT).tauko).toMatchObject({ nimi: 'Leiri' });
  });
  it('ilman tunnisteita pelaajalla nimi toimii edelleen (vanha data)', () => {
    expect(KT.tmKtKalenteri({ id: 'p', joukkue: 'KPV U13' }, [tauko({ joukkue_nimi: 'KPV U13' })], NYT).tauko).toMatchObject({ nimi: 'Leiri' });
  });
});
