/* Pelaaja · VIPU 1 (docs/VAIHE0_PELAAJA_B_PROTOTYYPPI.md §6.12): _kaynnistaAppUI:n datahaut + callablet käynnistetään lupauksina heti pelaajadokumentin jälkeen (_ennakkoKaynnista),
   kuluttajat käyttävät SAMOJA lupauksia (_ennakkoOta). Vartioi: (1) hakujen joukko on täsmälleen sama kuin ilman ennakkoa (ei tuplahakuja; 2 callablea, 1 kuuntelija), (2) haut lähtevät heti ennen kuluttajia,
   (3) harjoitepankki rinnakkain muiden kanssa ketjutettuna lippuun, lippu pois → ei pankkilukua, (4) virhepolku kuluttajassa kuten ennen, (5) kuuntelija ennen vaihetta 2: snapshot puskuriin eikä toista tilausta,
   (6) mitään ei käynnistetä ilman pelaajaa/authia, (7) _lataaOmaPelaaja kutsuu ennakon ennen _kaynnistaAppUI:ta, (8) lippusääntö = lib/tm_liput.js. Ei verkkoa: vm-hiekkalaatikko + tynkä-db. Absoluuttinen luku (14) = Teron A/B --erittely. */
import { describe, it, expect } from 'vitest';
import vm from 'vm';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(JUURI, 'TalentMaster_Pelaaja_v7.html'), 'utf8');
const LIPUT = require('../lib/tm_liput.js'), KERTYMA = require('../lib/tm_harjoituskertyma.js');
const odota = (ms = 2) => new Promise((r) => setTimeout(r, ms));

/** Funktion lähdekoodi: ylätason `function NAME(` (tai async) → yksirivinen tai seuraavaan "}"-riviin sarakkeessa 0. */
function funktio(nimi) {
  const m = new RegExp('^(?:async )?function ' + nimi + '\\(', 'm').exec(SRC); if (!m) throw new Error('funktiota ei löydy: ' + nimi);
  const alku = m.index, rivit = SRC.slice(alku).split('\n'), eka = rivit[0];
  if ((eka.match(/\{/g) || []).length === (eka.match(/\}/g) || []).length && /\}\s*(\/\/.*|\/\*.*\*\/)?\s*$/.test(eka)) return eka;
  const ulos = [eka]; for (let i = 1; i < rivit.length; i++) { ulos.push(rivit[i]); if (rivit[i] === '}') break; } return ulos.join('\n');
}
const NIMET = ['_ennakkoId', '_ennakkoVaihe2Valmis', '_ennakkoOta', '_ennakkoKenttaLippu', '_ennakkoKaynnista', '_hakuNotif', '_hakuKalenteri', '_hakuKertyma', '_kertymaKutsu', '_hakuKehut', '_hakuKirjaukset', '_hakuLiput', '_hakuPankki', '_paivaIso', '_hakuKirjausPaiva', '_ennakkoAloita',
  '_p7LataaNotif', '_p7LataaKalenteri', '_p7KertymaHTML', '_p7SailioPaivita', '_p7NotifSisalto', '_p7AikSisalto', '_haePerhekehu', '_alustaOmatoimi', '_p7LataaLiput', '_p7LataaSeuranPankki', '_p6KaynnistakuuntelIja', '_p6Tilaa'];
const KOODI = 'var _ennakko = { id: null, p: Object.create(null) }; var _ennakkoAlku = null;\n' + NIMET.map(funktio).join('\n');

/** Hiekkalaatikko: tynkä-db kirjaa jokaisen haun allekirjoituksen. opts: vaihe2 (alussa valmis?), epaonnistu (nimi → hylkää), lippu (julkiset.kentta). */
function luo(opts = {}) {
  const haut = [], kuuntelijat = []; let vaihe2 = opts.vaihe2 !== false;
  const snap = (docs) => ({ docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false }, forEach(f) { docs.forEach(f); } });
  function ketju(polku, kysely) {
    const k = { collection: (x) => ketju(polku.concat(x), kysely), doc: (x) => ketju(polku.concat(x), kysely), orderBy: (f) => ketju(polku, kysely.concat('ob:' + f)), where: (f, o, v) => ketju(polku, kysely.concat('w:' + f)), limit: (n) => ketju(polku, kysely.concat('l:' + n)),
      get() {
        const a = polku.map((x, i) => (i === 1 || i === 3 ? '*' : x)).join('/') + (kysely.length ? ' ' + kysely.join(',') : ''); haut.push('get ' + a);
        const nimi = polku[polku.length - 1], rej = Object.keys(opts.epaonnistu || {}).find((n) => a.indexOf(n) >= 0);
        if (rej) return Promise.reject(new Error('verkko ' + rej));
        if (polku.indexOf('liput') >= 0) return Promise.resolve({ exists: true, data: () => ({ kentta: opts.lippu !== false }) });
        return Promise.resolve(snap([]));
      },
      onSnapshot(cb) { haut.push('onSnapshot ' + polku.join('/')); kuuntelijat.push(cb); return function () { haut.push('unsub'); }; } };
    return k;
  }
  const db = { collection: (x) => ketju([x], []) };
  const kutsut = []; const fbApp = { functions: (r) => ({ httpsCallable: (n) => (d) => { kutsut.push(r + '/' + n); if (opts.epaonnistu && opts.epaonnistu[n]) return Promise.reject(new Error('cf ' + n)); return Promise.resolve({ data: n === 'haePelaajanKertyma' ? { kertyma: { a: 1 } } : { tapahtumat: [] } }); } }) };
  const ctx = { console: { warn() {}, log() {}, error() {} }, Promise, setTimeout, Object, Date, Array, JSON, document: { visibilityState: 'hidden' }, navigator: {},
    _isDemoUser: false, _ladattu: {}, _tab: 'tanaan', _sc: 'main', _user: null, _streak: 0, draw() {}, _treeniPaivaIdt: () => [], _laskeStreak: () => 0, _p6NakyyPelaajalle: () => true, _p6PaivitaMerkki() {}, _p7DemoNotif: () => [], _p7DemoKalenteri: () => [],
    T: (k) => k, _p7Aikaraja: (p) => p, tmSentryContext() {},
    window: null };
  ctx.window = ctx; ctx._db = db; ctx._fbApp = fbApp; ctx._auth = { currentUser: { getIdToken: () => Promise.resolve('t') } }; ctx._seuraId = 's1'; ctx._p7Pelaaja = { seuraId: 's1', pelaajaId: 'p1' }; ctx._pelaaja = { id: 'p1', seuraId: 's1', syntymaVuosi: 2012 };
  ctx.tmVaihe2Valmis = () => vaihe2; ctx._asetaVaihe2 = (v) => { vaihe2 = v; };
  ctx.TM_KALENTERI_ILM = { tmKalenteriTalleta() {}, tmKalenteriKoosta: (d) => d.tapahtumat || [], tmKalenteriMuistista: () => null };
  ctx.TM_HARJOITUSKERTYMA = KERTYMA; ctx.TM_HARJOITUSKERTYMA_NAKYMA = { tmKertymaCSS: () => '', tmKertymaKevytHTML: () => '' }; ctx.TM_LIPUT = LIPUT; ctx.localStorage = {}; ctx._p7K1T = (x) => x;
  ctx.document.getElementById = () => null;   // ei DOM-säiliöitä → _p7SailioPaivita käyttää draw()-varapolkua (stub); aiemmin {} olisi näyttänyt säiliöt löytyneiksi ctx.document.head = { appendChild() {} }; ctx.document.createElement = () => ({});
  vm.createContext(ctx); vm.runInContext(KOODI, ctx);
  return { ctx, haut, kutsut, kuuntelijat, aja: (s) => vm.runInContext(s, ctx) };
}
/** Kaikki kuluttajat kuten _kaynnistaAppUI + draw ne käynnistää. */
async function kuluttajat(t) {
  t.aja("_ladattu.kalenteri = false; _ladattu.notif = false; _ladattu.kertyma = false; window._p7Kalenteri = null; window._p7Notif = null; window._p7Kertyma = undefined;");
  await Promise.all([t.aja('_p7LataaKalenteri()'), t.aja('_p7LataaNotif()'), t.aja('_alustaOmatoimi()'), t.aja('_haePerhekehu()')]);
  t.aja("window._p7Pelaaja = { seuraId: 's1', pelaajaId: 'p1' }; _p6KaynnistakuuntelIja('s1', 'p1')");
  t.aja('_p7KertymaHTML()'); t.aja('_p7LataaLiput()'); await odota(); if (t.aja('window._p7Liput') === true) t.aja('_p7LataaSeuranPankki()');   // kuten rA1Kentta: vain lipun ollessa päällä
  await odota(10);
}
const PAIVA = /kirjaukset\/\d{4}-\d\d-\d\d$/;   // päivän dokumentti: ennakkohaku (piirron _paivitaTehtyNapit kuluttaa; ei mukana kuluttajat()-apurissa, joka ei piirrä)
const kokonaan = (t) => t.haut.concat(t.kutsut.map((k) => 'callable ' + k)).filter((x) => x !== 'unsub').sort();

describe('Vipu 1 · datahaut lupauksina', () => {
  it('hakujen joukko on TÄSMÄLLEEN sama kuin ilman ennakkoa (ei tuplahakuja): 2 callablea, 1 kuuntelija, jokainen luku kerran', async () => {
    const A = luo(); A.aja("window._p7Pelaaja = { seuraId: 's1', pelaajaId: 'p1' }"); await kuluttajat(A);   // ilman ennakkoa (nykyinen käytös)
    const B = luo(); B.aja('_ennakkoKaynnista()'); await odota(); await kuluttajat(B);
    expect(kokonaan(B).filter((x) => !PAIVA.test(x))).toEqual(kokonaan(A)); expect(B.haut.filter((x) => PAIVA.test(x)).length).toBe(1);
    expect(B.kutsut.sort()).toEqual(['europe-west1/haePelaajanKalenteri', 'europe-west1/haePelaajanKertyma']);
    expect(B.haut.filter((x) => x.indexOf('onSnapshot') === 0).length).toBe(1);
    const gets = B.haut.filter((x) => x.indexOf('get ') === 0 && !PAIVA.test(x)); expect(new Set(gets).size).toBe(gets.length);   // ei samaa hakua kahdesti
    expect(gets.length).toBe(5); expect(gets.some((g) => /harjoitepankki/.test(g))).toBe(true);   // notif, kirjaukset, kehut, liput, pankki
  });
  it('haut lähtevät HETI (ennen kuluttajia): luvut, callablet ja kuuntelija käynnissä heti ennakon jälkeen; pankki lipun jälkeen ilman piirtoa', async () => {
    const t = luo({ vaihe2: false }); t.aja('_ennakkoKaynnista()');
    expect(t.kutsut.length).toBe(2); expect(t.haut.filter((x) => x.indexOf('get ') === 0).length).toBe(5); await odota();   // + päivän dokumentti
    expect(t.haut.filter((x) => /harjoitepankki/.test(x)).length).toBe(1);   // lippu → pankki ketjussa, ei odota draw():ta eikä vaihetta 2
    expect(t.haut.filter((x) => x.indexOf('onSnapshot') === 0).length).toBe(1);
  });
  it('lippu pois → harjoitepankkia EI lueta (lukukustannus), muut haut kuten ennen', async () => {
    const t = luo({ lippu: false }); t.aja('_ennakkoKaynnista()'); await odota(); await kuluttajat(t);
    expect(t.haut.filter((x) => /harjoitepankki/.test(x)).length).toBe(0); expect(t.haut.filter((x) => x.indexOf('get ') === 0).length).toBe(5);
  });
  it('virhepolku kuten ennen: hylätty ennakkolupaus → kuluttajan catch (notif [] / kalenteri [] / kertyma null); ei unhandled rejectionia', async () => {
    const e = { notifikaatiot: 1, haePelaajanKalenteri: 1, haePelaajanKertyma: 1, kehut: 1, kirjaukset: 1 };
    const kasittelemattomat = []; const k = (r) => kasittelemattomat.push(r); process.on('unhandledRejection', k);
    try {
      const A = luo({ epaonnistu: e }); A.aja("window._p7Pelaaja = { seuraId: 's1', pelaajaId: 'p1' }"); await kuluttajat(A);
      const B = luo({ epaonnistu: e }); B.aja('_ennakkoKaynnista()'); await odota(); await kuluttajat(B); await odota(20);
      for (const v of ['_p7Notif', '_p7Kalenteri', '_p7Kertyma']) expect(JSON.stringify(B.aja('window.' + v)), v).toBe(JSON.stringify(A.aja('window.' + v)));
      expect(B.aja('window._p7Notif')).toEqual([]); expect(kokonaan(B).filter((x) => !PAIVA.test(x))).toEqual(kokonaan(A)); expect(kasittelemattomat).toEqual([]);
    } finally { process.off('unhandledRejection', k); }
  });
  it('kuuntelija ennen vaihetta 2: snapshot puskuriin (ei libejä), _kaynnistaAppUI-kutsu EI tilaa uudelleen vaan käsittelee puskurin kerran', async () => {
    const t = luo({ vaihe2: false }); t.aja('_ennakkoKaynnista()'); await odota(); expect(t.kuuntelijat.length).toBe(1);
    const doc = { id: 'h1', data: () => ({ pelaaja_lukenut: false }) };
    t.kuuntelijat[0]({ docs: [doc], size: 1, metadata: { fromCache: false } }); expect(t.aja('window._havKaikki')).toBeUndefined(); expect(t.aja('window._havPuskuri') !== undefined).toBe(true);
    t.ctx._asetaVaihe2(true);
    t.aja("window._p7Pelaaja = { seuraId: 's1', pelaajaId: 'p1' }; _p6KaynnistakuuntelIja('s1', 'p1')");
    expect(t.haut.filter((x) => x.indexOf('onSnapshot') === 0).length).toBe(1); expect(t.aja('window._havLkm')).toBe(1); expect(t.aja('window._havPuskuri')).toBeNull();
    t.aja("_p6KaynnistakuuntelIja('s1', 'p1')"); await odota();   // toinen kutsu (uudelleenkirjautuminen) = vanha käytös: tilaa uudelleen
    expect(t.haut.filter((x) => x.indexOf('onSnapshot') === 0).length).toBe(2);
  });
  it('vaihe 2 valmis kun snapshot tulee → käsitellään suoraan (ei puskuria)', async () => {
    const t = luo({ vaihe2: true }); t.aja('_ennakkoKaynnista()'); await odota();
    t.kuuntelijat[0]({ docs: [{ id: 'h', data: () => ({ pelaaja_lukenut: false }) }], size: 1, metadata: { fromCache: false } }); expect(t.aja('window._havLkm')).toBe(1);
  });
  it('mitään ei käynnistetä ilman pelaajaa / auth-käyttäjää / demossa; kaksoiskutsu ei tuplaa; eri pelaajan lupausta ei käytetä', async () => {
    for (const asetus of ['_pelaaja = null', '_auth.currentUser = null', '_isDemoUser = true', '_db = null']) { const t = luo(); t.aja(asetus); t.aja('_ennakkoKaynnista()'); await odota(); expect(t.haut.length + t.kutsut.length, asetus).toBe(0); }
    const t = luo(); t.aja('_ennakkoKaynnista()'); t.aja('_ennakkoKaynnista()'); await odota(); expect(t.kutsut.length).toBe(2); expect(t.haut.filter((x) => x.indexOf('onSnapshot') === 0).length).toBe(1);
    t.aja("_pelaaja = { id: 'p2', seuraId: 's1' }"); const ennen = t.kutsut.length; await t.aja('_p7LataaKalenteri()'); expect(t.kutsut.length).toBe(ennen + 1);   // toisen pelaajan lupaus ei kelpaa → oma haku
  });
});

describe('Vipu 1 · staattiset vartijat', () => {
  it('_lataaOmaPelaaja kutsuu _ennakkoKaynnista ENNEN _kaynnistaAppUI:ta, eikä ennakkoa käynnistetä ennen pelaajadokumentin lukua', () => {
    const f = funktio('_lataaOmaPelaaja'); expect(f.indexOf('.get()')).toBeGreaterThan(0); expect(f.indexOf('_ennakkoKaynnista()')).toBeGreaterThan(f.indexOf('.get()')); expect(f.indexOf('_ennakkoKaynnista()')).toBeLessThan(f.indexOf('_kaynnistaAppUI()'));
    expect((SRC.match(/_ennakkoKaynnista\(\)/g) || []).length).toBe(3);   // määrittely + _lataaOmaPelaaja + (kommentti)
  });
  it('jokainen raakahaku on lähdekoodissa täsmälleen kerran (kuluttajat käyttävät vain _ennakkoOta-polkua): ei kopiohakuja', () => {
    const n = (re) => (SRC.match(re) || []).length;
    expect(n(/collection\('notifikaatiot'\)\.orderBy/g)).toBe(1); expect(n(/httpsCallable\('haePelaajanKalenteri'\)/g)).toBe(1); expect(n(/httpsCallable\('haePelaajanKertyma'\)/g)).toBe(1);
    expect(n(/\.collection\('harjoitepankki'\)/g)).toBe(1); expect(n(/collection\('liput'\)/g)).toBe(1); expect(n(/\.collection\('havainnot'\)\s*\.where/g)).toBe(1); expect(n(/\.collection\('kehut'\)\.orderBy/g)).toBe(1);
    ['notif', 'kalenteri', 'kertyma', 'kehut', 'kirjaukset', 'liput', 'pankki'].forEach((x) => expect(n(new RegExp("_ennakkoOta\\('" + x + "'", 'g')), x).toBe(1));
  });
  it('DEPLOY-muoto: ennakko-funktiot ovat vaiheen 1 skripteissä (pääskripti + P6), ei vaiheessa 2 (muuten _lataaOmaPelaaja ei löytäisi niitä ennen vaihetta 2)', () => {
    const R = require('../scripts/versiotiiviste.js').laske(JUURI), paa = R.tiedostot['tm_pelaaja_main.js'], p6 = R.tiedostot['tm_pelaaja_p6.js'];
    expect(R.virheet).toEqual([]); ['function _ennakkoKaynnista(', 'function _ennakkoOta(', 'function _ennakkoVaihe2Valmis(', 'function _hakuNotif('].forEach((x) => expect(paa, x).toContain(x));
    ['function _p6Tilaa(', 'function _p6KaynnistakuuntelIja('].forEach((x) => expect(p6, x).toContain(x));
    expect(R.tiedostot['tm_pelaaja_vaihe2.js']).not.toMatch(/_ennakko/);
  });
  it('lippusääntö (_ennakkoKenttaLippu) = lib/tm_liput.js tmKenttaLippu(julkiset, null) kaikilla syötteillä', () => {
    const t = luo();
    for (const s of [null, undefined, {}, { kentta: true }, { kentta: false }, { kentta: 'true' }, { kentta: 1 }, { liput: { kentta: true } }, 'x']) expect(t.aja('_ennakkoKenttaLippu(' + JSON.stringify(s === undefined ? null : s) + ')'), JSON.stringify(s)).toBe(LIPUT.tmKenttaLippu(s === undefined ? null : s, null));
  });
});
