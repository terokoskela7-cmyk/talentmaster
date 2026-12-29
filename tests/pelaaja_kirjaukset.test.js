/**
 * Pelaaja · kirjaukset (CODE_BRIEF_PELAAJA_KIRJAUKSET) kohdat 1–4. Oikeat funktiot vm:ssä, kello kiinnitetty.
 *  1) mennyt päivä: virhe näkyy (ei niellä), ikkuna jää auki, verkko tarkistetaan ennen kirjoitusta, onnistumisesta kuittaus
 *  2) mennyt päivä + olemassa oleva pelkkä fiilis → takautuva-kenttä lasketaan treeniksi (lepo kuten ennenkin: tyyppi lasketaan)
 *  3) yksi putkisääntö (_laskeStreak): _lataaCStreak ei nollaa kun tänään ei vielä kirjattu; ei 30 kirjauksen kattoa
 *  4) _haeStreak = vain laskettu putki (ei pelaajadokumentin vanhaa streak-kenttää)
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';
import vm from 'vm';

const HTML = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'TalentMaster_Pelaaja_v7.html'), 'utf8');
function pura(tunniste) {
  const i = HTML.indexOf(tunniste); expect(i, tunniste).toBeGreaterThan(-1);
  let syv = 0;
  for (let k = HTML.indexOf('{', i); k < HTML.length; k++) { if (HTML[k] === '{') syv++; else if (HTML[k] === '}') { syv--; if (!syv) return HTML.slice(i, k + 1); } }
  throw new Error('sulkeet');
}
const NYT = Date.UTC(2026, 11, 27, 10, 0);   // su 27.12.2026 klo 12 paikallista (UTC+2)
function kello(ms) {
  const OFF = 2 * 3600000;
  class FD extends Date {
    constructor(...a) { if (a.length === 0) super(ms); else super(...a); }
    getFullYear() { return new Date(this.getTime() + OFF).getUTCFullYear(); }
    getMonth() { return new Date(this.getTime() + OFF).getUTCMonth(); }
    getDate() { return new Date(this.getTime() + OFF).getUTCDate(); }
  }
  FD.UTC = Date.UTC; return FD;
}
const doc = (id, data) => ({ id, exists: true, data: () => data });
const snapDocs = (docs) => ({ docs, size: docs.length });
function db(docsOlemassa, kirjoitukset, opts = {}) {
  const hakuja = opts.hakuja || [];
  const kok = { orderBy(k, s) { hakuja.push(['orderBy', k, s]); return kok; }, limit(n) { hakuja.push(['limit', n]); return kok; }, get: async () => snapDocs(docsOlemassa),
    doc(id) { return { get: async () => { const d = docsOlemassa.find(x => x.id === id); return d || { exists: false, data: () => undefined }; },
      set: async (o, m) => { if (opts.virhe) throw opts.virhe; kirjoitukset.push({ id, o, m }); } }; } };
  return { collection() { return { doc() { return { collection() { return { doc() { return { collection() { return kok; } }; } }; } }; } }; } };
}
function ymp(extra = {}) {
  const sb = Object.assign({ TM_HARJOITUSKERTYMA: createRequire(import.meta.url)('../lib/tm_harjoituskertyma.js'), Date: kello(NYT), String, Array, Object, RegExp, Math, Promise, Error, Number, console: { warn() {}, log() {} },
    _streak: 0, _streakLastDate: null, _pelaaja: { id: 'p1', seuraId: 's1', streak: 12 }, _isDemoUser: false, draw() {}, setTimeout: (f) => { sb.ajastettu = f; },
    _p7Aikaraja: (p) => p, firebase: { firestore: { FieldPath: { documentId: () => '__name__' }, FieldValue: { serverTimestamp: () => 'TS' }, Timestamp: { fromDate: (d) => d } } },
    window: { _seuraId: 's1', _auth: null }, _p7Verkossa: () => true, _suljettu: 0, toastit: [], infot: [], ajaPiilo: 0,
    T: (k) => k, t: (k) => k, alert() {}, _suljeTakautuva() { sb._suljettu++; }, _naytaKirjausVirhe(m) { sb.toastit.push(m); }, _naytaInfoToast(m) { sb.infot.push(m); },
    _takautuvaTyyppi: 'jalkapallo', _takautuvaKesto: 60,
    document: { getElementById: () => ({ value: '2026-12-25' }) },
    _p7KirjausVirheTeksti: (e) => 'VIRHE:' + (e && e.code), _p7EiYhteyttaVirhe: () => Object.assign(new Error('x'), { code: 'tm/ei-yhteytta' }),
  }, extra);
  sb.window._db = extra.db || null; sb._db = sb.window._db;
  vm.createContext(sb);
  vm.runInContext(['function _laskeStreak(', 'function _kirjausOnTreeni(', 'function _treeniPaivaIdt(', 'function _kirjausOnLepo(', 'function _lepoPaivaIdt(', 'function _paivaIso(', 'function _hakuKirjaukset(', 'async function _lataaCStreak(', 'async function _kirjaaTakautuva(', 'async function _tallennaTakautuva(', 'function _haeStreak(']
    .map(x => pura(x)).join('\n') + '\nthis.laske=_laskeStreak;this.treeni=_kirjausOnTreeni;this.cstreak=_lataaCStreak;this.kirjaa=_kirjaaTakautuva;this.tallenna=_tallennaTakautuva;this.hae=_haeStreak;', sb);
  return sb;
}

describe('1 · mennyt päivä ei katoa hiljaa', () => {
  it('kirjoitusvirhe → virhetoast, ikkuna jää auki, ei kuittausta', async () => {
    const kirj = []; const sb = ymp({ db: db([], kirj, { virhe: Object.assign(new Error('x'), { code: 'permission-denied' }) }) });
    await sb.tallenna();
    expect(sb.toastit).toEqual(['VIRHE:permission-denied']); expect(sb._suljettu).toBe(0); expect(sb.infot).toEqual([]);
    expect(sb._takautuvaTyyppi).toBe('jalkapallo'); expect(sb._takautuvaKesto).toBe(60);   // valinnat säilyvät
  });
  it('ei verkkoa → ei kirjoitusta lainkaan, ei-yhteyttä-ilmoitus, ikkuna auki', async () => {
    const kirj = []; const sb = ymp({ db: db([], kirj), _p7Verkossa: () => false });
    await sb.tallenna();
    expect(kirj).toEqual([]); expect(sb.toastit).toEqual(['VIRHE:tm/ei-yhteytta']); expect(sb._suljettu).toBe(0);
  });
  it('onnistuu → kirjoitus, ikkuna kiinni, lyhyt kuittaus olemassa olevalla tekstillä, putki ladataan uudelleen', async () => {
    const kirj = []; const sb = ymp({ db: db([], kirj) });
    await sb.tallenna();
    expect(kirj.length).toBe(1); expect(kirj[0].o.tyyppi).toBe('jalkapallo'); expect(sb._suljettu).toBe(1);
    expect(sb.infot).toEqual(['kirjaus_tallennettu_nakyy_valmenta']); expect(sb.toastit).toEqual([]); expect(typeof sb.ajastettu).toBe('function');
  });
  it('istunto puuttuu (ei seuraa) → virheilmoitus, ikkuna auki', async () => {
    const sb = ymp({ db: db([], []), _pelaaja: { id: 'p1' }, window: { _auth: null } });
    sb.window._db = sb._db = db([], []);
    await sb.tallenna();
    expect(sb.toastit.length).toBe(1); expect(sb._suljettu).toBe(0);
  });
});

describe('2 · mennyt päivä kasvattaa putkea myös kun päivällä on jo pelkkä fiilis', () => {
  it('fiilis-dokumentti + takautuva-kenttä → treeni; pelkkä fiilis → ei', () => {
    const sb = ymp();
    expect(sb.treeni({ fiilinki: 4 })).toBe(false);
    expect(sb.treeni({ fiilinki: 4, takautuva: { tyyppi: 'jalkapallo', kesto_min: 60 } })).toBe(true);
  });
  it('olemassa oleva fiilisdoc: takautuva kirjoitetaan alikenttänä, ei ylikirjoiteta', async () => {
    const kirj = []; const sb = ymp({ db: db([doc('2026-12-25', { fiilinki: 4 })], kirj) });
    await sb.kirjaa('2026-12-25', 'jalkapallo', 60);
    expect(kirj[0].o.takautuva.tyyppi).toBe('jalkapallo'); expect(kirj[0].o.tyyppi).toBeUndefined(); expect(kirj[0].m).toEqual({ merge: true });
  });
  it('lepo (osa C · C1): lepopäivä ei ole treeni — ei kasvata eikä katkaise putkea (säännöt: tests/c1_korjaukset.test.js)', () => {
    const sb = ymp(); expect(sb.treeni({ tyyppi: 'lepo', tehty: true })).toBe(false);
    expect(sb.treeni({ fiilinki: 3, takautuva: { tyyppi: 'lepo', kesto_min: 0 } })).toBe(false);
  });
  it('putki: 25.12. fiilis + takautuva, 26.12. ja 27.12. treeni → 3', () => {
    const sb = ymp(); const d = [doc('2026-12-27', { tehty: true }), doc('2026-12-26', { tyyppi: 'T' }), doc('2026-12-25', { fiilinki: 4, takautuva: { tyyppi: 'jalkapallo' } })];
    expect(sb.laske(sb.cstreak ? ['2026-12-27', '2026-12-26', '2026-12-25'] : [])).toBe(3);
    expect(d.filter(x => sb.treeni(x.data())).length).toBe(3);
  });
});

describe('3 · yksi putkisääntö', () => {
  const kirj = [];
  it('tänään ei vielä kirjattu, eilinen + toissa päivä kirjattu → _lataaCStreak ei nollaa (2), kuten _laskeStreak', async () => {
    const sb = ymp({ db: db([doc('2026-12-26', { tehty: true }), doc('2026-12-25', { tehty: true })], kirj) });
    await sb.cstreak(); expect(sb._streak).toBe(2); expect(sb.hae()).toBe(2);
  });
  it('mennyt päivä lisätty (22.12.) ja tänään kirjattu → ei nollaudu', async () => {
    const sb = ymp({ db: db([doc('2026-12-27', { tehty: true }), doc('2026-12-26', { tehty: true }), doc('2026-12-25', { tehty: true })], kirj) });
    await sb.cstreak(); expect(sb._streak).toBe(3);
  });
  it('yli 30 päivän putki ei katkea hakukattoon: haku ei käytä limit(30):ta', async () => {
    const hakuja = []; const d = []; for (let i = 0; i < 45; i++) d.push(doc(new Date(Date.UTC(2026, 11, 27 - i)).toISOString().slice(0, 10), { tehty: true }));
    const sb = ymp({ db: db(d, kirj, { hakuja }) }); await sb.cstreak();
    expect(sb._streak).toBe(45); expect(hakuja.filter(h => h[0] === 'limit' && h[1] <= 30)).toEqual([]);
  });
  it('lähdekoodi: _lataaCStreak ei sisällä omaa päiväsilmukkaa (expected-muuttuja)', () => { expect(pura('async function _lataaCStreak(')).not.toMatch(/expected/); });
});

describe('4 · vain laskettu putki', () => {
  it('laskettu 0 + pelaajadokumentin vanha streak 12 → 0', () => { const sb = ymp(); sb._streak = 0; expect(sb.hae()).toBe(0); });
  it('laskettu 3 → 3', () => { const sb = ymp(); sb._streak = 3; expect(sb.hae()).toBe(3); });
});

describe('5 · Meistä-sivu ei ole tyhjä kun viestejä ei ole', () => {
  const aja = (win) => {
    const sb = { window: win, T: (k) => k, String, Object, Array, _p7TekijaNimi: (x) => x };
    vm.createContext(sb);
    vm.runInContext([pura('function _mEscP('), pura('function _valmentajaltaRivit('), pura('function rValmentajalta(')].join('\n') + '\nthis.r = rValmentajalta;', sb);
    return sb.r();
  };
  it('viestilista ladattu ja tyhjä → teksti pelaaja.meista_tyhja', () => { expect(aja({ _havKaikki: [] })).toContain('pelaaja.meista_tyhja'); });
  it('lista ei vielä ladattu → ei tyhjätekstiä (ei vilkahdusta)', () => { expect(aja({})).toBe(''); });
  it('viestejä → ei tyhjätekstiä', () => { expect(aja({ _havKaikki: [{ _id: 'a', teksti: 'Hei', pelaaja_lukenut: false }], _p7Pelaaja: {} })).not.toContain('meista_tyhja'); });
});

describe('8 · sunnuntain kysymykset vasta kun jakson alusta ≥ 4 päivää', () => {
  const K4 = require('../lib/tm_viikkokatsaus.js');
  const pel = (alku) => ({ jaksofokus: { konsepti_avain: 'y_h1', konsepti_nimi: 'Rytmi', alku, kesto_vk: 4, tila: 'kaynnissa' } });
  const nakyy = (alku, tanaan) => K4.tmVkNakyy(pel(alku), { tanaan, ikavaihe: 'muu', vastattu: false });
  it('la 26.12. alkanut jakso: su 27.12. EI kysy', () => { expect(nakyy('2026-12-26', '2026-12-27')).toBe(false); });
  it('rajat: pe/to/ke alkanut → ke 4 pv kysyy; to 3 pv ei', () => {
    expect(nakyy('2026-12-23', '2026-12-27')).toBe(true);    // ke
    expect(nakyy('2026-12-22', '2026-12-27')).toBe(true);    // ti
    expect(nakyy('2026-12-24', '2026-12-27')).toBe(false);   // to (3 pv)
    expect(nakyy('2026-12-25', '2026-12-27')).toBe(false);   // pe
  });
  it('seuraava sunnuntai (la alkanut) kysyy; muut viikot ennallaan', () => {
    expect(nakyy('2026-12-26', '2027-01-03')).toBe(true);
    expect(nakyy('2026-12-01', '2026-12-13')).toBe(true);
  });
  it('ei sunnuntai → ei kysy', () => { expect(nakyy('2026-12-01', '2026-12-16')).toBe(false); });
  it('tallennusolio: la alkanut jakso, su → null (ei tallenneta); ke alkanut → olio', () => {
    const v = { H: 'usein', Y: 'usein', R: 'usein' };
    const ctx = { tanaan: '2026-12-27' };
    const kys = K4.tmVkKysymykset(pel('2026-12-23').jaksofokus, ctx);
    const valinnat = {}; kys.forEach(q => { valinnat[q.osa] = 'usein'; });
    expect(K4.tmVkTallennusolio(pel('2026-12-26'), valinnat, '', ctx)).toBeNull();
    expect(K4.tmVkTallennusolio(pel('2026-12-23'), valinnat, '', ctx)).not.toBeNull();
    void v;
  });
  it('sivu: _p7VkHTML ei näytä korttia (eikä lataa vastausta) ennen kuin tmVkKysytaan', () => { expect(pura('function _p7VkHTML(')).toContain('tmVkKysytaan(jf, tanaan)'); });
  it('valmentajan Kehitystyöpöytä: la alkanut jakso, su → ei "Tulee tänään" (sunnuntai-lippu false)', () => {
    const KT = require('../lib/tm_kehitystyopoyta.js');
    const k = (alku) => KT.tmKtVkKooste(pel(alku), [], '2026-12-27', 6);
    expect(k('2026-12-26').sunnuntai).toBe(false); expect(k('2026-12-23').sunnuntai).toBe(true);
  });
});

describe('8b · Polun viikkorivin "odottaa" ei näy ennen kuin jakso kysyy', () => {
  it('_viikkoHTML: katsaus-solu vaatii _vkKysytaan (jakson alusta ≥ 4 pv)', () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'tm_kt_polku.js'), 'utf8');
    expect(src).toContain("i === 6 && kaynnissa && _vkKysytaan(p, pv[6])");
  });
});
