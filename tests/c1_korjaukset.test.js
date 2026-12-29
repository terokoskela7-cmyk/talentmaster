/* Osa C · C1 (ei ulkoasumuutoksia): kertymäpalkit, perutut päivineen, putken lepopäiväsääntö, treeniohjeet (erä 118). Oikea koodi ajetaan (vm / require). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import vm from 'vm';
const require = createRequire(import.meta.url);
const lue = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const HTML = lue('TalentMaster_Pelaaja_v7.html');
const pura = (t) => { const i = HTML.indexOf(t); expect(i, t).toBeGreaterThan(-1); let d = 0; for (let k = HTML.indexOf('{', i); k < HTML.length; k++) { if (HTML[k] === '{') d++; else if (HTML[k] === '}') { d--; if (!d) return HTML.slice(i, k + 1); } } throw new Error('sulkeet'); };

describe('putki: lepopäivä ei kasvata eikä katkaise', () => {
  const kone = (tanaan) => {
    const FD = class extends Date { constructor(...a) { if (a.length) super(...a); else super(tanaan[0], tanaan[1] - 1, tanaan[2], 12); } };
    const sb = { TM_HARJOITUSKERTYMA: createRequire(import.meta.url)('../lib/tm_harjoituskertyma.js'), Date: FD, String, Array, Object, RegExp, Math, console };
    vm.createContext(sb);
    vm.runInContext([pura('function _laskeStreak('), pura('function _kirjausOnTreeni('), pura('function _kirjausOnLepo(')].join('\n') + '\nthis.laske=_laskeStreak; this.treeni=_kirjausOnTreeni; this.lepo=_kirjausOnLepo;', sb);
    return sb;
  };
  const K = kone([2026, 12, 28]);
  it('kaksi treeniä ja lepopäivä välissä = 2', () => { expect(K.laske(['2026-12-28', '2026-12-26'], ['2026-12-27'])).toBe(2); });
  it('lepopäivä ei katkaise: eilinen lepo, tänään kesken, sitä ennen kaksi treeniä = 2', () => { expect(K.laske(['2026-12-26', '2026-12-25'], ['2026-12-27'])).toBe(2); });
  it('pelkkä lepopäivä ei aloita putkea', () => { expect(K.laske([], ['2026-12-28', '2026-12-27'])).toBe(0); });
  it('ilman lepoa käytös ennallaan: tyhjä päivä katkaisee; tänään kesken säilyttää', () => {
    expect(K.laske(['2026-12-28', '2026-12-26'])).toBe(1); expect(K.laske(['2026-12-27', '2026-12-26'])).toBe(2); expect(K.laske(['2026-12-20'])).toBe(0);
  });
  it('lepo + tyhjä päivä: tyhjä katkaisee', () => { expect(K.laske(['2026-12-28', '2026-12-25'], ['2026-12-27'])).toBe(1); });
  it('päiväluokitus: lepo-dokumentti ei ole treeni; lepo + oikea treeni samana päivänä on treeni; fiilis ei kumpikaan', () => {
    expect(K.treeni({ tyyppi: 'lepo', tehty: true })).toBe(false); expect(K.lepo({ tyyppi: 'lepo', tehty: true })).toBe(true);
    expect(K.treeni({ tyyppi: 'T', tehty: true, takautuva: { tyyppi: 'lepo' } })).toBe(true); expect(K.lepo({ tyyppi: 'T', tehty: true, takautuva: { tyyppi: 'lepo' } })).toBe(false);
    expect(K.treeni({ tyyppi: 'lepo', takautuva: { tyyppi: 'T' } })).toBe(true);
    expect(K.treeni({ fiilinki: 3 })).toBe(false); expect(K.lepo({ fiilinki: 3 })).toBe(false);
    expect(K.treeni({ tyyppi: 'T' })).toBe(true); expect(K.treeni({ takautuva: { tyyppi: 'lepo' } })).toBe(false); expect(K.lepo({ takautuva: { tyyppi: 'lepo' } })).toBe(true);
  });
  it('putkea ei lasketa palvelimella (functions/ lukee vain pikakenttää)', () => {
    for (const f of ['functions/seuran_kooste.js', 'functions/tm_lista_yhteenveto.js', 'functions/harjoituskertyma.js']) expect(lue(f)).not.toMatch(/_laskeStreak|laskeStreak/);
  });
});

describe('kertymäkortti: Viimeiset 8 viikkoa', () => {
  const H = require('../lib/tm_harjoituskertyma.js'), N = require('../lib/tm_harjoituskertyma_nakyma.js'), nyt = Date.UTC(2026, 11, 28);
  const kortti = (pvmt) => N.tmKertymaKevytHTML(H.tmKertymaKoreista(H.tmKertymaKorit({ tapahtumat: [], lasnaolot: {}, kirjaukset: pvmt.map((p) => ({ pvm: p, tehty: true, tyyppi: 'T' })), nyt }), nyt), { t: (x) => x });
  it('kaikki 8 viikkoa tyhjiä (kirjaukset syys–lokakuussa): teksti ennallaan, ei palkkeja, selitettä eikä otsikkoa', () => {
    const h = kortti(['2026-09-08', '2026-09-15', '2026-10-01']);
    expect(h).toContain('Tällä kaudella: 3 omatoimista'); expect(h).not.toContain('hk-palkit'); expect(h).not.toContain('hk-selite'); expect(h).not.toContain('Viimeiset 8 viikkoa');
  });
  it('vähintään yksi viikko ei tyhjä: otsikko palkkien yläpuolella, palkit ja selite näkyvät', () => {
    const h = kortti(['2026-09-08', '2026-12-20']);
    expect(h).toContain('Viimeiset 8 viikkoa'); expect(h.indexOf('Viimeiset 8 viikkoa')).toBeLessThan(h.indexOf('hk-palkit')); expect(h).toContain('hk-selite'); expect(h).toContain('font-size:12.5px');
  });
  it('Masterin 12 viikon palkit ennallaan (tyhjätkin piirretään); sv-käännös olemassa', () => {
    const k = H.tmKertymaKoreista({}, nyt); expect(N.tmKertymaMasterHTML(Object.assign({}, k), { t: (x) => x })).toBeTruthy();
    expect(require('../lib/tm_lib_i18n.js').TM_LIB_I18N.sv['Viimeiset 8 viikkoa']).toBe('Senaste 8 veckorna');
  });
});

describe('perutut: ryhmä näyttää päivät', () => {
  const L = require('../lib/tm_ilmoitus_lista.js');
  const NYT = new Date(2026, 11, 28, 12, 0);
  const rivi = (id, d) => ({ n: { id, tyyppi: 'peruttu', luettu: false, teksti: 'Peruttu: Harjoitukset' }, r: { nakyvissa: true, runko: 'Peruttu: Harjoitukset', paiva: null, pvm: d } });
  const ryhma = (ds) => ({ ryhma: true, nimi: 'Harjoitukset', jasenet: ds.map((d, i) => rivi('n' + i, d)), id: 'g0' });
  const o = { esc: (s) => s, nyt: NYT, t: (k) => k, peruttuTeksti: (n) => 'Peruttu: ' + n, tapFn: 'x', kuittaaFn: 'x', kuittaaRyhmaFn: 'x', teksti: (x) => x.r.runko };
  const ots = (g, oo) => { const h = L.tmIlmoitusRyhmaHTML(g, Object.assign({}, o, oo || {})); return /data-ilm-ryhma-otsikko[^>]*>[\s\S]*?<span style="flex:1[^>]*>([^<]*)</.exec(h)[1]; };
  const d = (pv, kk = 12) => new Date(2026, kk - 1, pv, 17, 30);
  it('enintään kolme seuraavaa päivää + "ja n muuta"; lähin ensin; vain tämä päivä ja tulevat', () => {
    const g = ryhma([d(30), d(26), d(28), d(29), d(31), d(27)]);   // 26. ja 27. menneitä
    expect(ots(g)).toBe('Peruttu: Harjoitukset · 28.12., 29.12., 30.12. ja 1 muuta');
  });
  it('sama päivä kerran; tämän päivän peruttu mukana; paivaTeksti-koukku', () => {
    expect(ots(ryhma([d(28), d(28), d(29)]), { paivaTeksti: (x) => 'pv' + x.getDate() })).toBe('Peruttu: Harjoitukset · pv28, pv29');
  });
  it('ei päivää tiedossa → ei "-"-merkkiä, entinen lukumääräotsikko', () => {
    const t = ots(ryhma([null, undefined, null]));
    expect(t).toBe('Peruttu: Harjoitukset · ilm_kertaa'.replace('ilm_kertaa', '3 kertaa')); expect(t).not.toMatch(/ - | -$/);
  });
  it('sv: avaimet lib-kartassa', () => { const S = require('../lib/tm_lib_i18n.js').TM_LIB_I18N.sv; expect(S.ilm_peruttu_paivat).toBe('Inställt: {nimi} · {paivat}'); expect(S.ilm_ja_muuta).toBe('och {n} till'); });
});

describe('treeniohjeet (erä 118): ei viittauksia viikkoon 1 / aiempaan tulokseen', () => {
  const src = lue('harjoitelogiikka_v4.js');
  const VANHAT = ['Vertaa vk1:n tulokseen', 'lokakuun alussa', 'palaa vk 1:een', 'edellisellä kerralla', 'Vertaa viikon 1', 'viikon 1 alusta', 'viikon 1 tulokseen', 'viikon 1 mittaukseen', 'Vertaa viikkoon 1', 'viikolla 1', 'Vertaa viikkoon 6', 'Osumaprosentin pitää nousta', 'Tavoite: +10s', 'Tavoite: -0.2s'];
  it('vanhat tekstit poissa (L652, L860, L1676 ja L609/L620 ennallaan)', () => {
    VANHAT.forEach((v) => expect(src, v).not.toContain(v));
    expect(src).toContain('vertaa pallottomaan'); expect(src).toContain('Vertaa omaa videoon'); expect(src).toContain('vertaa edelliseen kertaan'); expect(src).toContain('vertaa kauden alkuun');
  });
  it('uudet fi-tekstit paikallaan ja sv samassa kartassa (HARJOITE_I18N.sv)', () => {
    const G = { window: {}, console, tmNykyinenKieli: () => 'fi' }; vm.createContext(G); try { vm.runInContext(src, G); } catch (e) { /* selain-API:t */ }
    const sv = (vm.runInContext('typeof HARJOITE_I18N!=="undefined"?HARJOITE_I18N.sv.sisalto:null', G));
    expect(sv).toBeTruthy();
    [['20 vastaanottoa. Laske, kuinka monta kertaa pallo jää alle metrin päähän ja olet heti menossa oikeaan suuntaan. Kirjoita tulos muistiin.', '20 mottagningar.'], ['Pujottele 5 kartiota 10 metrin matkalla. Tee 5 suoritusta ja ota aika. Kirjoita paras aikasi muistiin.', 'Dribbla mellan 5 koner'], ['Kokeile liikettä pelissä. Jos se ei vielä onnistu, tee se ensin hitaammin.', 'Prova rörelsen i spel.'], ['Ota 20 metrin aika ja kirjoita se muistiin.', 'Ta tid på 20 meter']]
      .forEach(([fi, svAlku]) => { expect(src).toContain(fi); expect(sv[fi], fi).toMatch(new RegExp('^' + svAlku)); });
  });
});
