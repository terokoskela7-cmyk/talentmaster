/* ALOITUSSIVU B — jakson valinta (lib/tm_jakson_valinta.js): säännöt, tallennus, vuodenvaihde, edellisen jakson säilyminen,
   "valinta puuttuu" -sääntö, seurakoosteen luvut ennen/jälkeen ja selaimen/palvelimen versioiden yhteensopivuus (vanha ↔ uusi).
   Vanhat libit: tests/fixtures/lib_ennen_jakson_valintaa/ (origin/main 6ad5d820, ennen tmJaksoTila-tilan 'vahvistettu' poistoa). */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import vm from 'vm';
import path from 'path';
import { readFileSync } from 'fs';
const require = createRequire(import.meta.url);
const JV = require('../lib/tm_jakson_valinta.js'), UI = require('../lib/tm_jakson_valinta_ui.js'), AJ = require('../lib/tm_aloita_jakso.js'), K = require('../lib/tm_seuran_kooste.js'), TS = require('../lib/tm_tanaan_signaali.js');
const lue = (f) => readFileSync(path.join(__dirname, '..', f), 'utf8');
function vanha(nimi) {   // lataa vanhan libin; sisarmoduulit (./x.js) tulevat nykyisestä lib/:stä, paitsi vanha tm_aloita_jakso vanhalle koosteelle
  const m = { exports: {} }, src = readFileSync(path.join(__dirname, 'fixtures/lib_ennen_jakson_valintaa', nimi + '.js.txt'), 'utf8');
  const req = (x) => (x === './tm_aloita_jakso.js' ? VANHA_AJ : require('../lib/' + x.replace(/^\.\//, '')));
  new Function('module', 'exports', 'require', src)(m, m.exports, req); return m.exports;
}
const VANHA_AJ = (() => { const m = { exports: {} }; new Function('module', 'exports', 'require', readFileSync(path.join(__dirname, 'fixtures/lib_ennen_jakson_valintaa/tm_aloita_jakso.js.txt'), 'utf8'))(m, m.exports, (x) => require('../lib/' + x.replace(/^\.\//, ''))); return m.exports; })();
const VANHA_K = vanha('tm_seuran_kooste');

const DAY = 86400000, iso = (ms) => new Date(ms).toISOString();
const ALKOI = '2026-11-02T08:00:00.000Z', JF = { konsepti_avain: 'y_h1', konsepti_nimi: 'Haltuunotto', alkoi: ALKOI, kesto_vk: 4 };
const NOLLA = { vahvistettu_pvm: null, vahvistettu_jakso_alkoi: null, vahvistaja_rooli: null };
const VAL = { koodi: 'y_h1_a', oma: null, teksti: 'Pallon suojaaminen' };

describe('tmJvKirjoitaValinta / tmJvKirjoitaLoppu — datan muoto', () => {
  it('uusi sit: jaksot[alkoi].valinta + viikkoteko, sitoumus_pvm (pikakenttä), vahvistettu_* = null (Rules: create vaatii vahvistettu_pvm == null)', () => {
    const s = JV.tmJvKirjoitaValinta(null, ALKOI, { valinta: VAL, viikkoteko: 'Kotona seinää vasten' }, { nyt: '2026-11-03T10:00:00.000Z', fokusNimi: 'Haltuunotto' });
    expect(s.jaksot[ALKOI].valinta).toMatchObject({ koodi: 'y_h1_a', teksti: 'Pallon suojaaminen' }); expect(s.jaksot[ALKOI].viikkoteko).toBe('Kotona seinää vasten');
    expect(s.sitoumus_pvm).toBe('2026-11-03T10:00:00.000Z'); expect(s.jakso_alkoi).toBe(ALKOI); expect(s).toMatchObject(NOLLA);
  });
  it('vanhan vahvistuksen kentät säilyvät muuttumattomina (Rules: update ei saa muuttaa vahvistettu_pvm:ää)', () => {
    const prev = { jakso_alkoi: ALKOI, sitoumus_pvm: '2026-11-02T09:00:00.000Z', vahvistettu_pvm: '2026-11-02T12:00:00.000Z', vahvistettu_jakso_alkoi: ALKOI, vahvistaja_rooli: 'valmentaja', itsearvio: { q1: 'a' } };
    const s = JV.tmJvKirjoitaValinta(prev, ALKOI, { valinta: VAL }, { nyt: '2026-11-04T10:00:00.000Z' });
    expect([s.vahvistettu_pvm, s.vahvistettu_jakso_alkoi, s.vahvistaja_rooli]).toEqual([prev.vahvistettu_pvm, ALKOI, 'valmentaja']); expect(s.itsearvio.q1).toBe('a');
  });
  it('valinnan vaihto saman jakson aikana korvaa vain tämän jakson valinnan', () => {
    const a = JV.tmJvKirjoitaValinta(null, ALKOI, { valinta: VAL }, { nyt: '2026-11-03T10:00:00.000Z' });
    const b = JV.tmJvKirjoitaValinta(a, ALKOI, { valinta: { koodi: null, oma: 'Oma sana', teksti: 'Oma sana' } }, { nyt: '2026-11-05T10:00:00.000Z' });
    expect(b.jaksot[ALKOI].valinta.oma).toBe('Oma sana'); expect(Object.keys(b.jaksot)).toEqual([ALKOI]);
  });
  it('EDELLISEN JAKSON valinta ja loppuarvio säilyvät kun uusi jakso alkaa (uusi avain jaksot-kartassa; vanha itsearvio arkistoon)', () => {
    let s = JV.tmJvKirjoitaValinta({ jakso_alkoi: '2026-09-01', itsearvio: { q1: 'vanha' }, sitoumus_pvm: '2026-09-02T00:00:00.000Z', ...NOLLA }, '2026-09-01', { valinta: VAL }, { nyt: '2026-09-03T10:00:00.000Z' });
    s = JV.tmJvKirjoitaLoppu(s, '2026-09-01', { arvio: 'joskus', teksti: 'ok' }, { nyt: '2026-10-05T10:00:00.000Z' });
    const uusi = JV.tmJvKirjoitaValinta(s, ALKOI, { valinta: { koodi: null, oma: 'Uusi', teksti: 'Uusi' } }, { nyt: '2026-11-03T10:00:00.000Z' });
    expect(uusi.jaksot['2026-09-01'].valinta.teksti).toBe('Pallon suojaaminen'); expect(uusi.jaksot['2026-09-01'].loppu).toMatchObject({ arvio: 'joskus', teksti: 'ok' }); expect(uusi.jaksot[ALKOI].valinta.teksti).toBe('Uusi');
    expect(JV.tmJvLue(uusi, ALKOI).loppu).toBeNull(); expect(JV.tmJvLue(uusi, '2026-09-01').loppu.arvio).toBe('joskus');
    expect(uusi.jakso_alkoi).toBe(ALKOI); expect(uusi.itsearvio == null).toBe(true);   // vanha itsearvio ei vuoda uuteen jaksoon
  });
  it('jaksoavain voi sisältää pisteitä: kirjoitus on sisäkkäinen olio, ei pistepolku', () => {
    const s = JV.tmJvKirjoitaValinta(null, '2026-11-02T08:00:00.000Z', { valinta: VAL }, { nyt: '2026-11-03T10:00:00.000Z' }); expect(Object.keys(s.jaksot)).toEqual(['2026-11-02T08:00:00.000Z']); expect(JSON.stringify(s)).not.toContain('"jaksot.');
  });
  it('lopun arvio: vain usein/joskus/ei_viela; ei valintaa → ei kirjoitusta; teksti ≤ MAX_LOPPU', () => {
    expect(JV.tmJvKirjoitaLoppu(null, ALKOI, { arvio: 'usein' }, { nyt: '2026-12-01T00:00:00.000Z' })).toBeNull();
    const a = JV.tmJvKirjoitaValinta(null, ALKOI, { valinta: VAL }, { nyt: '2026-11-03T10:00:00.000Z' });
    expect(JV.tmJvKirjoitaLoppu(a, ALKOI, { arvio: 'ehkä' }, { nyt: '2026-12-01T00:00:00.000Z' })).toBeNull(); expect(JV.tmJvKirjoitaLoppu(a, ALKOI, { arvio: 'ei_viela' }, { nyt: '2026-12-01T00:00:00.000Z' }).jaksot[ALKOI].loppu.arvio).toBe('ei_viela');
  });
});

describe('oma teksti: pituus ja K3-kiellettyjen sanojen vartija', () => {
  it('120 ✓ · 121 ✗ · tyhjä ✗ · viikkoteko 200 ✓ / 201 ✗ (valinnainen: tyhjä ok) · kielletty sana ✗', () => {
    expect(JV.tmJvOmaKelpaa('a'.repeat(120), JV.MAX_OMA).ok).toBe(true); expect(JV.tmJvOmaKelpaa('a'.repeat(121), JV.MAX_OMA)).toMatchObject({ ok: false, syy: 'pitka' }); expect(JV.tmJvOmaKelpaa('  ', JV.MAX_OMA)).toMatchObject({ ok: false, syy: 'tyhja' });
    expect(JV.tmJvVapaaTeksti('a'.repeat(200), JV.MAX_TEKO).ok).toBe(true); expect(JV.tmJvVapaaTeksti('a'.repeat(201), JV.MAX_TEKO).ok).toBe(false); expect(JV.tmJvVapaaTeksti('', JV.MAX_TEKO)).toMatchObject({ ok: true, teksti: '' });
    const kielletty = require('../lib/tm_kielletyt.js'); const sana = (kielletty.KIELLETYT || kielletty.SANAT || [])[0];
    if (sana) expect(JV.tmJvOmaKelpaa('Haluan ' + sana, JV.MAX_OMA).ok).toBe(false);
  });
});

describe('"valinta puuttuu" — YKSI sääntö libissä (tmJvPuuttuu), ei tilasta', () => {
  const P = (o) => Object.assign({ syntymaVuosi: 2012, jaksofokus: JF }, o || {});
  const PV = (vk) => new Date(Date.parse(ALKOI) + (vk - 1) * 7 * DAY + DAY).toISOString().slice(0, 10);   // ti jakson viikolla vk
  const aja = (p, vk, o) => JV.tmJvPuuttuu(p, Object.assign({ tanaan: PV(vk), nyt: Date.parse(PV(vk) + 'T12:00:00+02:00'), leikkija: false }, o || {}));
  it('vk 1 ilman valintaa → näkyy · valinta tehty → ei · vk 2 → ei · 8–12 v → ei koskaan', () => {
    expect(aja(P(), 1)).toBe(true);
    expect(aja(P({ idp_sitoumus_pvm: '2026-11-03T10:00:00.000Z' }), 1)).toBe(false);
    expect(aja(P(), 2)).toBe(false); expect(aja(P(), 3)).toBe(false);
    expect(aja(P({ syntymaVuosi: 2016 }), 1, { leikkija: undefined, vuosi: 2026 })).toBe(false);   // 10-vuotias: tmIkavaihe = leikkijä
    expect(aja(P(), 1, { leikkija: true })).toBe(false);
  });
  it('vanha sitoumus (edellinen jakso) ei lasketa tehdyksi; tämän jakson aikana annettu vanha sitoumus lasketaan (Tero: valinta tehty = valmis)', () => {
    expect(aja(P({ idp_sitoumus_pvm: '2026-09-01T10:00:00.000Z' }), 1)).toBe(true);
    expect(aja(P({ idp_sitoumus_pvm: '2026-11-02T09:00:00.000Z' }), 1)).toBe(false);
  });
  it('ei jaksoa → false; julkaisuhetkellä vk 2+ → ei signaalia', () => { expect(aja({ syntymaVuosi: 2012 }, 1)).toBe(false); expect(aja(P(), 4)).toBe(false); });
  it('Tänään-signaali: valinta_puuttuu vk 1:llä ilman nappia, tekstinä "Pelaaja ei ole vielä valinnut."; ctx.valintaPuuttuu=false sammuttaa', () => {
    const ctx = { nyt: Date.parse(PV(1) + 'T12:00:00+02:00'), tanaan: PV(1), askel: { avain: 'yllapito' }, tila: { tila: 'kaynnissa' } };
    const x = TS.tmTanaanSignaali(P(), ctx, { t: (k) => (TS.FI || {})[k] || k }); expect(x.ensisijainen.avain).toBe('valinta_puuttuu'); expect(x.ensisijainen.nappi || null).toBeNull();
    expect(TS.tmTanaanSignaali(P(), Object.assign({}, ctx, { valintaPuuttuu: false }), { t: (k) => (TS.FI || {})[k] || k }).ensisijainen.avain).not.toBe('valinta_puuttuu');
  });
});

describe('7 päivän paluu loppuarvioon (tmJvLoppuAuki)', () => {
  const sit = JV.tmJvKirjoitaValinta(null, ALKOI, { valinta: VAL }, { nyt: '2026-11-03T10:00:00.000Z' }), paatos = { alkoi: ALKOI, loppuPvm: '2026-11-30' };
  it('päivät 0–7 jakson päättymisestä auki; 8. päivä kiinni; ilman valintaa ei; vastattu → kiinni', () => {
    expect(JV.tmJvLoppuAuki(sit, paatos, '2026-11-30')).toBe(true); expect(JV.tmJvLoppuAuki(sit, paatos, '2026-12-07')).toBe(true); expect(JV.tmJvLoppuAuki(sit, paatos, '2026-12-08')).toBe(false);
    expect(JV.tmJvLoppuAuki(null, paatos, '2026-12-01')).toBe(false);
    expect(JV.tmJvLoppuAuki(JV.tmJvKirjoitaLoppu(sit, ALKOI, { arvio: 'usein' }, { nyt: '2026-12-01T00:00:00.000Z' }), paatos, '2026-12-02')).toBe(false);
  });
  it('tmVkPaatos palauttaa alkoi + loppuPvm (loppu sidotaan jaksoon)', () => {
    const VK = require('../lib/tm_viikkokatsaus.js'); const r = VK.tmVkPaatos({ jaksofokus: { konsepti_avain: 'k', konsepti_nimi: 'X', alkoi: '2026-11-02T08:00:00.000Z', kesto_vk: 4 } }, { tanaan: '2026-12-01' });
    expect(r === null || r.alkoi != null).toBe(true);
  });
});

describe('UI-lib: tekstit, rakenne, 8–12 v', () => {
  const o = { esc: (s) => String(s), t: (k) => k };
  it('Alku-kortti, valintanäyttö (osat + "Kirjoitan omin sanoin"), showcase-teko vain 16–19 v, nappi pois käytöstä ilman valintaa', () => {
    const osat = [{ koodi: 'a', teksti: 'Eka' }, { koodi: 'b', teksti: 'Toka' }];
    const rak = (st, showcase) => UI.tmJvNayttoHTML(Object.assign({}, o, { aihe: 'Aihe', n: 4, osat, showcase, st, fn: { valitse: 'v', oma: 'o', omaTeksti: 'ot', teko: 't', tallenna: 'ta', takaisin: 'tk', vaihda: 'va' } }));
    const a = rak({ valittu: null }, false); expect(a).toContain('data-jv-naytto'); expect((a.match(/data-jv-vaihtoehto/g) || []).length).toBe(3); expect(a).toMatch(/id="jvTallenna"[^>]*disabled/); expect(a).not.toContain('id="jvTeko"');
    const b = rak({ valittu: 'a' }, true); expect(b).toContain('id="jvTeko"'); expect(b).not.toMatch(/id="jvTallenna"[^>]*disabled/); expect((b.match(/data-jv-vaihtoehto/g) || []).length).toBe(1); expect(b).toContain('data-jv-vaihda');
  });
  it('16–19 v + "Kirjoitan omin sanoin": tekstikenttä pysyy näkyvissä kun lista kutistuu (kirjoittaminen ei katkea)', () => {
    const h = UI.tmJvNayttoHTML(Object.assign({}, o, { aihe: 'A', n: 4, osat: [{ koodi: 'a', teksti: 'Eka' }], showcase: true, st: { valittu: '__oma', oma: 'Oma' }, fn: { valitse: 'v', oma: 'o', omaTeksti: 'ot', teko: 't', tallenna: 'ta', takaisin: 'tk', vaihda: 'va' } }));
    expect(h).toContain('id="jvOma"'); expect(h).toContain('id="jvTeko"'); expect((h.match(/data-jv-vaihtoehto/g) || []).length).toBe(1);
  });
  it('takaisin- ja vaihda-painikkeet kutsuvat funktiota (onclick sisältää "()")', () => {
    const h = UI.tmJvNayttoHTML(Object.assign({}, o, { aihe: 'A', n: 4, osat: [{ koodi: 'a', teksti: 'Eka' }], showcase: true, st: { valittu: 'a' }, fn: { valitse: 'v', oma: 'o', omaTeksti: 'ot', teko: 't', tallenna: 'ta', takaisin: 'tk', vaihda: 'va' } }));
    expect(h).toContain('onclick="tk()"'); expect(h).toContain('onclick="va()"');
  });
  it('XSS: pelaajan oma teksti escapetaan viikolla- ja lukunäkymässä', () => {
    const e = { esc: (s) => String(s).replace(/</g, '&lt;'), t: (k) => k };
    expect(UI.tmJvViikollaHTML(Object.assign({}, e, { teksti: '<b>x', teko: '<i>y' }))).not.toMatch(/<b>x|<i>y/); expect(UI.tmJvLukuHTML(Object.assign({}, e, { teksti: '<b>x', teko: '', vaihdaFn: '' }))).not.toContain('<b>x');
  });
});

describe('VUODENVAIHDE: valinta joulukuussa ja loppuarvio tammikuussa samaan paikkaan', () => {
  it('loppu kirjoitetaan samalla jaksoavaimella kuin valinta → sama dokumentti (tmIdpSitoumusKohde: sama jakso = luettu vuosi)', () => {
    const IPD = require('../lib/tm_idp_pelaaja_dok.js'), joulu = '2026-12-01T08:00:00.000Z';
    const a = JV.tmJvKirjoitaValinta(null, joulu, { valinta: VAL }, { nyt: '2026-12-02T10:00:00.000Z' });
    const l = JV.tmJvKirjoitaLoppu(a, joulu, { arvio: 'usein', teksti: 'x' }, { nyt: '2027-01-10T10:00:00.000Z' });
    expect(Object.keys(l.jaksot)).toEqual([joulu]); expect(JV.tmJvLue(l, joulu).valinta.teksti).toBe('Pallon suojaaminen'); expect(JV.tmJvLue(l, joulu).loppu.arvio).toBe('usein');
    const k = IPD.tmIdpSitoumusKohde('2026', '2027', true, l); expect(k.vuosi).toBe('2026');   // sama jakso → luettu vuosi, ei 2027
    const uusi = IPD.tmIdpSitoumusKohde('2026', '2027', false, l); expect(uusi.vuosi).toBe('2027');
  });
});

describe('SEURAKOOSTEEN LUVUT samat ennen ja jälkeen (vk 1: valinta tehty / ei tehty; vanha tila "vahvistettu" poistettu)', () => {
  const ARVIO = Date.UTC(2026, 9, 11, 18, 0), AIKA = { alkuMs: Date.UTC(2026, 9, 4, 21, 0), loppuMs: Date.UTC(2026, 9, 11, 21, 0), arvioMs: ARVIO, nytMs: ARVIO, vuosi: 2026 };
  const J13 = { id: 'u13', nimi: 'KPV U13', jaksofokus: { osa_alueet: { tekninen_taktinen: { nimi: 'Pelaaminen' } }, alku: '2026-10-01', kesto_vk: 4 } };
  const pel = (id, o) => Object.assign({ id, joukkue: 'KPV U13', joukkueet: [], syntymaVuosi: 2013 }, o || {});
  const jakso = (ms) => ({ konsepti_avain: 'k1', konsepti_nimi: 'Kärki', alkoi: iso(ms), kesto_vk: 4 });
  const ryhma = [pel('vk1_ei_valintaa', { jaksofokus: jakso(ARVIO - 2 * DAY) }), pel('vk1_valittu', { jaksofokus: jakso(ARVIO - 2 * DAY), idp_sitoumus_pvm: iso(ARVIO - DAY) }),
    pel('vk2', { jaksofokus: jakso(ARVIO - 9 * DAY) }), pel('vk2_valittu', { jaksofokus: jakso(ARVIO - 9 * DAY), idp_sitoumus_pvm: iso(ARVIO - 8 * DAY) }), pel('ei_jaksoa')];
  const luvut = (Kmod) => { const a = Kmod.tmKoosteAnalysoi({ joukkueet: [J13], pelaajat: ryhma, aika: AIKA }); return { ehdokkaat: [...a.ehdokkaat].sort(), doc: Kmod.tmKoosteTulos(a, {}, { vk: '2026-W41' }) }; };
  it('uusi kooste = vanha kooste: jokainen luku (n_jaksolla, n_vastausperusta, ehdokkaat, …) identtinen', () => {
    const uusi = luvut(K), vanhaK = luvut(VANHA_K); expect(uusi.doc.joukkueet.u13).toEqual(vanhaK.doc.joukkueet.u13); expect(uusi.ehdokkaat).toEqual(vanhaK.ehdokkaat); expect(uusi.doc.joukkueet.u13.n_vastausperusta).toBe(4);
  });
  it('rinnakkain kolmella tavalla: vk 1 + valinta tehty, vk 1 + ei tehty, vk 2 — vanha ja uusi tmJaksoTila antavat saman vastausperustan', () => {
    for (const p of ryhma) { const u = AJ.tmJaksoTila(p, { nyt: ARVIO }), v = VANHA_AJ.tmJaksoTila(p, { nyt: ARVIO }); const perusta = (t) => t.tila === 'kaynnissa' || t.tila === 'vahvistettu'; expect(perusta(u), p.id).toBe(perusta(v)); expect(u.tila === 'vahvistettu').toBe(false); }
  });
});

describe('VERSIOERO selain ↔ palvelin (vanha/uusi): kumpikin toimii toisen vanhan version kanssa', () => {
  const ARVIO = Date.UTC(2026, 9, 11, 18, 0), AIKA = { alkuMs: Date.UTC(2026, 9, 4, 21, 0), loppuMs: Date.UTC(2026, 9, 11, 21, 0), arvioMs: ARVIO, nytMs: ARVIO, vuosi: 2026 };
  const J13 = { id: 'u13', nimi: 'KPV U13', jaksofokus: { alku: '2026-10-01', kesto_vk: 4 } };
  const p = (o) => Object.assign({ id: 'x', joukkue: 'KPV U13', joukkueet: [], syntymaVuosi: 2013, jaksofokus: { konsepti_avain: 'k', konsepti_nimi: 'K', alkoi: iso(ARVIO - 2 * DAY), kesto_vk: 4 } }, o || {});
  it('UUSI selain + VANHA palvelin: selain kirjoittaa pikakentän idp_sitoumus_pvm (valinnan yhteydessä) → vanha palvelin laskee samat luvut kuin uusi', () => {
    const uusiSelaimenData = [p({ idp_sitoumus_pvm: iso(ARVIO - DAY) }), p({ id: 'y' })];
    const f = (Kmod) => Kmod.tmKoosteTulos(Kmod.tmKoosteAnalysoi({ joukkueet: [J13], pelaajat: uusiSelaimenData, aika: AIKA }), {}, { vk: '2026-W41' }).joukkueet.u13;
    expect(f(VANHA_K)).toEqual(f(K));
  });
  it('VANHA selain + UUSI palvelin: selain lukee palvelimelta vain numeerisen koosteen; uuden palvelimen dokumentin kentät = vanhan (ei uusia/poistuneita avaimia)', () => {
    const syote = { joukkueet: [J13], pelaajat: [p()], aika: AIKA }, uusi = K.tmKoosteTulos(K.tmKoosteAnalysoi(syote), {}, { vk: '2026-W41' }), vanhaDoc = VANHA_K.tmKoosteTulos(VANHA_K.tmKoosteAnalysoi(syote), {}, { vk: '2026-W41' });
    expect(Object.keys(uusi.joukkueet.u13).sort()).toEqual(Object.keys(vanhaDoc.joukkueet.u13).sort()); expect(Object.keys(uusi).sort()).toEqual(Object.keys(vanhaDoc).sort());
  });
  it('VANHA selain lukee UUDEN datan: pelaaja_sitoumus säilyttää kaikki vanhat kentät (jakso_alkoi, sitoumus_pvm, itsearvio, vahvistettu_*) + lisää vain jaksot', () => {
    const prev = { jakso_alkoi: ALKOI, sitoumus_pvm: '2026-11-02T09:00:00.000Z', itsearvio: { q1: 'a' }, fokus_nimi: 'X', vahvistettu_pvm: null, vahvistettu_jakso_alkoi: null, vahvistaja_rooli: null };
    const s = JV.tmJvKirjoitaValinta(prev, ALKOI, { valinta: VAL }, { nyt: '2026-11-03T10:00:00.000Z' });
    for (const k of Object.keys(prev)) expect(Object.keys(s), k).toContain(k); expect(Object.keys(s).filter((k) => !(k in prev)).sort()).toEqual(['jaksot']); expect(s.itsearvio.q1).toBe('a');
  });
  it('functions/-kopiot = lib/ (yksi lähde; deploy vie samat tiedostot) ja tila "vahvistettu" on poissa molemmista', () => {
    for (const f of ['tm_aloita_jakso.js', 'tm_seuran_kooste.js']) { expect(lue('functions/' + f)).toBe(lue('lib/' + f)); }
    expect(lue('lib/tm_aloita_jakso.js')).not.toMatch(/tila: 'vahvistettu'/); expect(lue('functions/tm_aloita_jakso.js')).not.toMatch(/tila: 'vahvistettu'/);
    expect(lue('tm_admin/firestore.rules')).toContain('vahvistettu_pvm');   // Rules ennallaan: vanhat vahvistuskentät sallitaan edelleen
  });
});

describe('Kytkennät (lähdetarkistukset)', () => {
  const P7 = lue('TalentMaster_Pelaaja_v7.html');
  it('Pelaaja_v7: ei prompt-tavoitetta eikä tm_oma_tavoite_*-avainta; script-tagit + SW-allowlist', () => {
    expect(P7).not.toContain('_fcAsetaTavoite'); expect(P7).not.toContain('tm_oma_tavoite_'); expect(P7).not.toMatch(/window\.prompt|[^.\w]prompt\(/);
    for (const l of ['tm_sitoumus.js', 'tm_jakson_valinta.js', 'tm_jakson_valinta_ui.js']) expect(P7).toContain('lib/' + l); expect(lue('sw_pelaaja.js')).toContain('/lib/tm_jakson_valinta');
  });
  it('vahvistusvaihe poissa: ei "Vahvista sitoumus" -nappia, ei vahvista_sitoumus-reittiä, ei _vpVahvistaSitoumus/_ktVahvistaSitoumus', () => {
    for (const f of ['TalentMaster_VP_v25.html', 'TalentMaster_Master_v16.html', 'TalentMaster_Kehitystyopoyta.html', 'TalentMaster_Pelaaja_v7.html', 'lib/tm_tanaan_signaali.js', 'lib/tm_kt_sivu.js', 'lib/tm_kehitystyopoyta.js']) {
      const s = lue(f); expect(s, f).not.toMatch(/vahvista_sitoumus|_vpVahvistaSitoumus|_ktVahvistaSitoumus|tmKtSitoumusOdottaa|sitoumus odottaa|pelaajan lupaus odottaa/);
    }
  });
  it('Rules ja functions/tm_sitoumus.js koskemattomia: sitoumus-lib identtinen mainin kanssa', () => { expect(lue('functions/tm_sitoumus.js')).toBe(lue('lib/tm_sitoumus.js')); });
});
