/* Kehon treenit PR A — logiikka lib/tm_kotitreeni.js (CODE_BRIEF_KEHON_TREENIT.md 1.2, 1.3 ja luku 7). Kaikki taulukkoruudut, viikon/vuoden vaihde, kaksi joukkuetta, determinismi, kasvu 'e' ei koskaan näy. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const K = require('../lib/tm_kotitreeni.js'), D = require('../lib/tm_kotitreeni_data.js');
const H = (id) => D.harjoitteet.find((h) => h.id === id);
const muotoDokki = (h, id) => (id === 'kevyt' ? h.kevyt : (h.kasvu_muodot || []).concat(h.muodot).find((m) => m.taso === id));
const bio = (koodi, pvm, lisa) => ({ biologinenIka_viimeisin: Object.assign({ phv_tila_koodi: koodi, mittauspaiva: pvm }, lisa || {}) });
const P = (sv, sp, lisa) => Object.assign({ syntymaVuosi: sv, sukupuoli: sp || 'M' }, lisa || {});
// 2027-01-06 on keskiviikko; viikko 2027-01-04 (ma) … 2027-01-10 (su)
const JJ = (fy, lisa) => Object.assign({ fy: fy, alku: '2026-12-07', kesto_vk: 40 }, lisa);   // voimassa 2026-12-07 … 2027-09-12
const C = (lisa) => Object.assign({ pvm: '2027-01-06', pelaaja: P(2013), jaksot: [], kalenteri: null, toinenLaji: null, lepo: [], tehdyt: [], kausiAlku: '2026-08-03' }, lisa || {});

describe('ikäryhmä', () => {
  it('vuosiluku kuten _laskeStage: alle 8 ei riviä, 8–12 · 13–19, yli 19 ei riviä; syntymävuosi puuttuu → null', () => {
    const r = (sv) => K.tmKtIkaryhma('2027-01-06', sv);
    expect([r(2020), r(2019), r(2015), r(2014), r(2013), r(2008), r(2007)]).toEqual([null, '8-12', '8-12', '13-19', '13-19', '13-19', null]);
    expect(r(null)).toBeNull(); expect(r('x')).toBeNull(); expect(K.tmKtViikko(C({ pelaaja: P(2020) }))).toBeNull();
  });
  it('vuoden vaihde 1.1. vaihtaa ikäryhmän ja kertojan', () => {
    expect(K.tmKtIkaryhma('2026-12-31', 2014)).toBe('8-12'); expect(K.tmKtIkaryhma('2027-01-01', 2014)).toBe('13-19');
    expect(K.tmKtKertoja(C({ pvm: '2026-12-31', pelaaja: P(2014) })).n).toBe(2); expect(K.tmKtKertoja(C({ pvm: '2027-01-01', pelaaja: P(2014) })).n).toBe(3);
  });
});

describe('kertaa viikossa — taulukon kaikki yhdeksän ruutua (1.2 a)', () => {
  const sv = { '8-12': 2015, '13-15': 2013, '16-19': 2010 };   // vuonna 2027: 12, 14, 17
  const harj = (n) => Array.from({ length: n }, (_, i) => ({ tyyppi: 'harjoitus', pvm: '2027-01-0' + (4 + (i % 7)) }));
  const odotus = { 'ei teemaa': { '8-12': 2, '13-15': 3, '16-19': 3 }, 'fyysinen teema': { '8-12': 2, '13-15': 1, '16-19': 2 }, 'yli 4 harjoitusta': { '8-12': 1, '13-15': 1, '16-19': 1 }, 'toinen laji': { '8-12': 1, '13-15': 1, '16-19': 1 } };
  const tilanteet = { 'ei teemaa': {}, 'fyysinen teema': { jaksot: [JJ('fy_ketteryys')] }, 'yli 4 harjoitusta': { kalenteri: harj(5) }, 'toinen laji': { toinenLaji: true } };
  Object.keys(odotus).forEach((t) => Object.keys(sv).forEach((r) => it(t + ' · ' + r, () => { expect(K.tmKtKertoja(C(Object.assign({ pelaaja: P(sv[r]) }, tilanteet[t]))).n).toBe(odotus[t][r]); })));
  it('tasan 4 harjoitusta ei vielä täytä kolmatta riviä; tieto puuttuu (kalenteri null, toinenLaji null) → riviä ei käytetä', () => {
    expect(K.tmKtKertoja(C({ pelaaja: P(2013), kalenteri: harj(4) })).n).toBe(3); expect(K.tmKtKertoja(C({ pelaaja: P(2013), kalenteri: null, toinenLaji: null })).rivit).toEqual([0]);
  });
  it('vain kuluvan viikon harjoitukset lasketaan, ottelut eivät kuulu määrään', () => {
    const kal = harj(3).concat([{ tyyppi: 'ottelu', pvm: '2027-01-09' }, { tyyppi: 'ottelu', pvm: '2027-01-08' }, { tyyppi: 'harjoitus', pvm: '2027-01-11' }, { tyyppi: 'harjoitus', pvm: '2027-01-03' }]);
    expect(K.tmKtKertoja(C({ pelaaja: P(2013), kalenteri: kal })).rivit).toEqual([0]);
  });
  it('usea rivi täyttyy tai kaksi joukkuetta → pienin luku', () => {
    expect(K.tmKtKertoja(C({ pelaaja: P(2013), jaksot: [JJ(null), JJ('fy_nopeus')] })).n).toBe(1);
    expect(K.tmKtKertoja(C({ pelaaja: P(2013), jaksot: [JJ('fy_nopeus')], toinenLaji: true })).n).toBe(1);
    expect(K.tmKtKertoja(C({ pelaaja: P(2010), jaksot: [JJ(null), JJ('fy_nopeus')] })).n).toBe(2);
  });
  it('vanha jaksokopio ilman fy-avainta = ei teemaa', () => { expect(K.tmKtKertoja(C({ pelaaja: P(2013), jaksot: [{ jid: 'j', alku: '2026-12-01', kesto_vk: 40 }] })).n).toBe(3); });
});

describe('päivät (1.2 b)', () => {
  const pv = (c, n) => K.tmKtPaivat(c, n).map((d) => d.pvm);
  it('kalenteri puuttuu: 3 kertaa ma/ke/pe · 2 kertaa ti/to · 1 kerta ke', () => {
    expect(pv(C(), 3)).toEqual(['2027-01-04', '2027-01-06', '2027-01-08']); expect(pv(C(), 2)).toEqual(['2027-01-05', '2027-01-07']); expect(pv(C(), 1)).toEqual(['2027-01-06']);
  });
  it('ei ottelupäivänä, ei ottelua edeltävänä päivänä, ei lepopäivänä, ei peräkkäisinä', () => {
    const kal = [{ tyyppi: 'ottelu', pvm: '2027-01-09' }]; const p = pv(C({ kalenteri: kal, lepo: ['2027-01-04'] }), 3);
    expect(p).not.toContain('2027-01-09'); expect(p).not.toContain('2027-01-08'); expect(p).not.toContain('2027-01-04');
    for (let i = 1; i < p.length; i++) expect(Math.abs(Date.parse(p[i]) - Date.parse(p[i - 1])) / 864e5).toBeGreaterThan(1);
    expect(p).toEqual(['2027-01-05', '2027-01-07', '2027-01-10']);   // ti, to, su (ma lepo, pe edeltää lauantain ottelua, la ottelu)
  });
  it('ensin päivät, joilla ei ole joukkueen harjoitusta', () => {
    const kal = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'].map((pvm) => ({ tyyppi: 'harjoitus', pvm }));
    expect(pv(C({ kalenteri: kal }), 1)).toEqual(['2027-01-08']); expect(pv(C({ kalenteri: kal }), 2)).toEqual(['2027-01-08', '2027-01-10']);
  });
  it('joukkueenPakettiTanaan: tosi → ei treeniä tänään (ellei jo tehty)', () => {
    expect(pv(C({ joukkueenPakettiTanaan: true }), 3)).not.toContain('2027-01-06');
    expect(pv(C({ joukkueenPakettiTanaan: true, tehdyt: ['2027-01-06'] }), 3)).toContain('2027-01-06');
  });
  it('sama viikko antaa saman tuloksen joka avauksella (ma…su, vaikka tänään vaihtuu)', () => {
    const kal = [{ tyyppi: 'harjoitus', pvm: '2027-01-05' }, { tyyppi: 'ottelu', pvm: '2027-01-10' }];
    const a = ['2027-01-04', '2027-01-06', '2027-01-08', '2027-01-10'].map((pvm) => JSON.stringify(K.tmKtPaivat(C({ pvm, kalenteri: kal }), 3)));
    expect(new Set(a).size).toBe(1);
  });
  it('tehty treeni pysyy tehtynä, vaikka kalenteri muuttuu; kokonaismäärä ei ylitä kertojaa', () => {
    const t = K.tmKtPaivat(C({ tehdyt: ['2027-01-05'], kalenteri: [{ tyyppi: 'ottelu', pvm: '2027-01-05' }] }), 3);
    expect(t.find((d) => d.pvm === '2027-01-05').tehty).toBe(true); expect(t.length).toBeLessThanOrEqual(3);
    expect(t.map((d) => d.pvm)).not.toContain('2027-01-04'); expect(t.map((d) => d.pvm)).not.toContain('2027-01-06');   // ei peräkkäin tehdyn kanssa
  });
});

describe('kasvupyrähdys ja paluu (luku 7 b)', () => {
  const nyt = '2027-02-10';
  const k = (p) => K.tmKtKasvu(p, nyt);
  const POST = (pvm, ero) => P(2012, 'M', bio('POST', pvm, ero == null ? {} : { phv_ika: 13, ika_mittaushetkella: 13 + ero }));
  it('ero 0,6 · 1,0 · 1,5 → paluujakso; 1,51 → ei', () => {
    [0.6, 1.0, 1.5].forEach((e) => expect(k(POST('2027-02-04', e)).paluuViikko, 'ero ' + e).toBe(1));
    expect(k(POST('2027-02-04', 1.51)).paluuViikko).toBeNull();
  });
  it('mittauspäivästä 0, 41 ja 42 päivää: viikko 1 · 6 · ei paluujaksoa', () => {
    expect(k(POST('2027-02-10', 1.0)).paluuViikko).toBe(1); expect(k(POST('2027-02-10', 1.0)).paluuViikko).toBe(1);
    expect(k(POST('2026-12-31', 1.0)).paluuViikko).toBe(6); expect(k(POST('2026-12-30', 1.0)).paluuViikko).toBeNull();
    expect(K.tmKtKasvu(POST('2027-01-01', 1.0), '2027-02-11').paluuViikko).toBe(6); expect(K.tmKtKasvu(POST('2027-01-01', 1.0), '2027-02-12').paluuViikko).toBeNull();
  });
  it('viikot 1…6 lasketaan mittauspäivästä (7 pv välein)', () => { [0, 6, 7, 13, 14, 41].forEach((d, i) => { const v = K.tmKtKasvu(POST('2027-01-01', 1.0), '2027-01-' + String(1 + d).padStart(2, '0')); if (d <= 30) expect(v.paluuViikko).toBe(Math.floor(d / 7) + 1); }); expect(K.tmKtKasvu(POST('2027-01-01', 1.0), '2027-02-11').paluuViikko).toBe(6); });
  it('phv_ika tai ika_mittaushetkella puuttuu → paluujakso, jos alle 42 päivää', () => {
    expect(k(POST('2027-02-04')).paluuViikko).toBe(1); expect(k(P(2012, 'M', bio('AN', '2027-02-04', { phv_ika: 13 }))).paluuViikko).toBe(1);
    expect(k(P(2012, 'M', bio('POST', '2026-11-01'))).paluuViikko).toBeNull();
  });
  it('mittauspäivä puuttuu / virheellinen / tulevaisuudessa + POST/AN → varovainen (ei paluuviikkoa, ei rajoitettu)', () => {
    ['', 'huomenna', '2027-03-01', undefined].forEach((pvm) => { const v = k(P(2012, 'M', bio('POST', pvm))); expect(v.varovainen, String(pvm)).toBe(true); expect(v.paluuViikko).toBeNull(); expect(v.rajoitettu).toBe(false); });
  });
  it('PH ja LAH ja tuntematon (mittaamaton ikkunassa) → rajoitettu; PRE, POST, AN, mittaamaton ikkunan ulkopuolella → ei', () => {
    expect(k(P(2012, 'M', bio('PH', '2026-12-01'))).rajoitettu).toBe(true); expect(k(P(2012, 'M', bio('LAH', '2026-12-01'))).rajoitettu).toBe(true);
    expect(k(P(2012, 'M')).rajoitettu).toBe(true); expect(k(P(2012, 'M', bio('PRE', '2026-12-01'))).rajoitettu).toBe(false);
    expect(k(P(2012, 'M', bio('AN', '2026-01-01'))).rajoitettu).toBe(false); expect(k(P(2005, 'M')).rajoitettu).toBe(false);
    expect(K.tmKtKasvu(null, nyt).rajoitettu).toBe(true);   // ei voida päätellä → varovaisin
  });
  it('vanha PRE: 6 kk molemmin puolin; yli 6 kk tai päivä puuttuu → kuin mittaamaton (ikkunan sisällä rajoitettu)', () => {
    expect(K.tmKtKasvu(P(2012, 'M', bio('PRE', '2026-08-10')), '2027-02-10').rajoitettu).toBe(false);   // täsmälleen 6 kk
    expect(K.tmKtKasvu(P(2012, 'M', bio('PRE', '2026-08-10')), '2027-02-11').rajoitettu).toBe(true);    // yli 6 kk
    expect(K.tmKtKasvu(P(2012, 'M', bio('PRE', undefined)), nyt).rajoitettu).toBe(true);
    expect(K.tmKtKasvu(P(2005, 'M', bio('PRE', '2025-01-01')), nyt).rajoitettu).toBe(false);   // ikkunan ulkopuolella pysyy normaalina
    expect(K.tmKtKasvu(P(2012, 'M', bio('LAH', '2025-01-01')), nyt).rajoitettu).toBe(true);    // vanha LAH ei muutu (vain PRE)
  });
  it('mittaamaton: ikäikkunan päättyminen vuodenvaihteessa (tytöt 14, pojat 16 v) → 42 päivää 1.1.:stä', () => {
    expect(K.tmKtKasvu(P(2012, 'N'), '2025-12-31')).toMatchObject({ rajoitettu: true, paluuViikko: null });   // 13 v: vielä ikkunassa
    expect(K.tmKtKasvu(P(2012, 'N'), '2026-12-31')).toMatchObject({ rajoitettu: false, paluuViikko: null });   // 14 v 1.1.2026 alkaen; 42 päivää umpeutunut
    expect(K.tmKtKasvu(P(2012, 'N'), '2026-02-10')).toMatchObject({ rajoitettu: false, paluuViikko: 6 });
    expect(K.tmKtKasvu(P(2012, 'N'), '2026-02-12').paluuViikko).toBeNull(); expect(K.tmKtKasvu(P(2012, 'N'), '2026-01-01').paluuViikko).toBe(1);
    expect(K.tmKtKasvu(P(2010, 'M'), '2026-01-01').paluuViikko).toBe(1); expect(K.tmKtKasvu(P(2010, 'M'), '2025-12-31')).toMatchObject({ rajoitettu: true, paluuViikko: null });
  });
});

describe('kasvupyrähdys: muoto jossa kasvu on e ei näy YHDESSÄKÄÄN rajoitetussa tilassa', () => {
  const tilat = { PH: bio('PH', '2027-01-20'), LAH: bio('LAH', '2027-01-20'), mittaamaton: {} };
  it('kaikki harjoitteet × tilat × sukupuolet × iät 8–19: rajoitetussa tilassa vain kasvu k (tai kevyt / kasvu_muodot)', () => {
    let n = 0;
    Object.keys(tilat).forEach((t) => ['M', 'N'].forEach((sp) => { for (let ika = 8; ika <= 19; ika++) {
      const p = Object.assign(P(2027 - ika, sp), tilat[t]), g = K.tmKtKasvu(p, '2027-02-03'); if (!g.rajoitettu) continue;
      D.harjoitteet.forEach((h) => { const m = K.tmKtMuoto(h, g, {}); if (!m) return; n++;
        const d = muotoDokki(h, m.muotoId); expect(d, h.id + m.muotoId).toBeTruthy();
        if (m.muotoId !== 'kevyt') expect(d.kasvu, [h.id, m.muotoId, t, sp, ika].join(' ')).toBe('k'); });
      const tr = K.tmKtTreeni(C({ pvm: '2027-02-03', pelaaja: p, tehdyt: [] })); const tt = tr.tanaan; if (!tt) return;
      tt.harjoitteet.forEach((x) => { const d = muotoDokki(H(x.id), x.muotoId); if (x.muotoId !== 'kevyt') expect(d.kasvu).toBe('k'); expect(x.hallinta).toBe(true); });
    } }));
    expect(n).toBeGreaterThan(100);
  });
  it('tilan tulos ei riipu tilasta lukuun ottamatta kasvun rajoitusta: myös state-muodot (opittu vaikeampi) eivät vuoda rajoitettuun tilaan', () => {
    const g = { rajoitettu: true };
    D.harjoitteet.forEach((h) => { const m = K.tmKtMuoto(h, g, { muoto: 'vaikeampi', porras: 2, kasvu: 'kasvu3' }); if (m && m.muotoId !== 'kevyt') expect(muotoDokki(h, m.muotoId).kasvu).toBe('k'); });
  });
  it('harjoite kevyt-versiolla näyttää vain kevyen; kyykkyhyppy → kolme pysähdystä 1 → 2 → 3, ei vahvistusta', () => {
    const g = { rajoitettu: true };
    expect(K.tmKtMuoto(H('k8_hyppynaru'), g, {}).muotoId).toBe('kevyt');
    expect(['kasvu1', 'kasvu2', 'kasvu3'].map((k) => K.tmKtMuoto(H('k13_kyykkyhyppy'), g, { kasvu: k }).muotoId)).toEqual(['kasvu1', 'kasvu2', 'kasvu3']);
    H('k13_kyykkyhyppy').kasvu_muodot.forEach((m) => { expect(m.vahvistus).toBe(false); expect(m.fi.tee + m.fi.huomaa).toMatch(/3 sekuntia|pysy/); });
  });
  it('harjoite, jolla ei ole yhtään kasvu k -muotoa eikä kevyttä, jää kokonaan pois rajoitetussa tilassa — ei korvaavaa arvausta (datassa ei ole sellaista, joten tarkistetaan synteettisellä)', () => {
    const kaikkiE = JSON.parse(JSON.stringify(H('k13_laskeutuminen'))); kaikkiE.muodot.forEach((m) => { m.kasvu = 'e'; });
    expect(K.tmKtMuoto(kaikkiE, { rajoitettu: true }, {})).toBeNull();
    expect(D.harjoitteet.filter((h) => !h.kevyt && !h.kasvu_muodot && !h.muodot.some((m) => m.kasvu === 'k'))).toEqual([]);
  });
});

describe('paluu 6 viikkoa (1.2 g)', () => {
  const g = (v) => ({ rajoitettu: false, paluuViikko: v, varovainen: false });
  it('toistot (kyykkyhyppy): paluu_n 3,3,4,4,5,5 viikoittain; toistohypyt (vaikeampi) eivät avaudu ennen kuin 6 viikkoa on täynnä', () => {
    const h = H('k13_kyykkyhyppy');
    [1, 2, 3, 4, 5, 6].forEach((v, i) => { const m = K.tmKtMuoto(h, g(v), { muoto: 'vaikeampi' }); expect(m.muotoId).toBe('perus'); expect(m.n).toBe([3, 3, 4, 4, 5, 5][i]); expect(m.teksti.fi.tee).toContain(String([3, 3, 4, 4, 5, 5][i]) + ' kertaa'); });
    expect(K.tmKtMuoto(h, g(null), {}).n).toBe(5);   // n_oletus paluun jälkeen
  });
  it('muu: viikot 1–2 kevyt (tai helpompi), 3–4 helpompi, 5–6 perus; ei yli', () => {
    const h = H('k8_hyppynaru'), s = H('k13_laskeutuminen');
    expect([1, 2, 3, 4, 5, 6].map((v) => K.tmKtMuoto(h, g(v), { muoto: 'vaikeampi' }).muotoId)).toEqual(['kevyt', 'kevyt', 'helpompi', 'helpompi', 'perus', 'perus']);
    expect([1, 2, 3, 4, 5, 6].map((v) => K.tmKtMuoto(s, g(v), { muoto: 'vaikeampi' }).muotoId)).toEqual(['helpompi', 'helpompi', 'helpompi', 'helpompi', 'helpompi', 'helpompi']);   // ei kevyttä → helpompi; perus vaatii vahvistuksen → ei v1:ssä
    expect(K.tmKtMuoto(h, g(null), { muoto: 'vaikeampi' }).muotoId).toBe('vaikeampi');
  });
  it('varovainen (päivä puuttuu): ei toistohyppyjä eikä aloitusta vaikeampaa', () => {
    const v = { rajoitettu: false, paluuViikko: null, varovainen: true };
    D.harjoitteet.forEach((h) => { const m = K.tmKtMuoto(h, v, { muoto: 'vaikeampi' }); if (m && m.muotoId !== 'kevyt') expect(K.TASOT.indexOf(m.muotoId), h.id).toBeLessThanOrEqual(K.TASOT.indexOf(h.aloitus)); });
  });
  it('vahvistusta vaativaa muotoa ei näytetä ensimmäisessä versiossa: laskeutuminen näyttää vain askelen sivulle ja pysähdyksen', () => {
    const m = K.tmKtMuoto(H('k13_laskeutuminen'), g(null), { muoto: 'perus' }); expect(m.muotoId).toBe('helpompi');
    D.harjoitteet.forEach((h) => { const x = K.tmKtMuoto(h, g(null), { muoto: 'vaikeampi' }); if (x && x.muotoId !== 'kevyt') expect(muotoDokki(h, x.muotoId).vahvistus, h.id).toBe(false); });
  });
});

describe('teema (1.2 c)', () => {
  const heikko = (osat, tasot) => ({ tila: 'kehityskohde', osat, tasot: tasot || {} });
  it('jakson fyysinen teema ensin; fy_kestavyys → liikehallinta (kohta 4, ohittaa testatun)', () => {
    expect(K.tmKtTeema(C({ jaksot: [JJ('fy_ketteryys')] }))).toBe('fy_ketteryys');
    expect(K.tmKtTeema(C({ jaksot: [JJ('fy_kestavyys')], fyysinen: heikko(['voima']), pelaaja: P(2010, 'M', bio('POST', '2026-01-01')) }))).toBe('fy_liikehallinta');
  });
  it('ei jakson teemaa → heikoin testattu (jos §28-vahti ei estä); muuten liikehallinta', () => {
    const post = P(2010, 'M', bio('POST', '2026-06-01')), pre = P(2014, 'M', bio('PRE', '2026-12-01'));
    expect(K.tmKtTeema(C({ pelaaja: post, fyysinen: heikko(['voima', 'ketteryys'], { cmj: 1, kasirata: 2 }) }))).toBe('fy_rajahtavyys');
    expect(K.tmKtTeema(C({ pelaaja: post, fyysinen: heikko(['voima', 'ketteryys'], { cmj: 2, kasirata: 1 }) }))).toBe('fy_ketteryys');
    expect(K.tmKtTeema(C({ pelaaja: pre, fyysinen: heikko(['voima']) }))).toBe('fy_liikehallinta');   // §28: pre-PHV ei kehityskohteeksi
    expect(K.tmKtTeema(C({ pelaaja: post, fyysinen: heikko(['aerobinen']) }))).toBe('fy_liikehallinta');
    expect(K.tmKtTeema(C({ pelaaja: post, fyysinen: { tila: 'ok', osat: [] } }))).toBe('fy_liikehallinta'); expect(K.tmKtTeema(C())).toBe('fy_liikehallinta');
  });
});

describe('treenin sisältö (1.2 d–e)', () => {
  const POSTP = P(2013, 'M', bio('POST', '2025-06-01'));   // 14 v: fyysinen teema → 1 kerta viikossa = keskiviikko (ke 6.1., 13.1., 20.1. …)
  const treeni = (lisa) => K.tmKtTreeni(C(Object.assign({ pelaaja: POSTP, pvm: '2027-01-06', kalenteri: null }, lisa))).tanaan;
  const KE = ['2027-01-06', '2027-01-13', '2027-01-20', '2027-01-27', '2027-02-03', '2027-02-10'];
  const rakenne = (t) => t.harjoitteet.map((x) => D.harjoitteet.find((h) => h.id === x.id).teema === 'perusta' ? 'P' : 'T').join('');
  it('rajahtavyys 2 + 1 · ketteryys 1 + 1 · liikehallinta 2 + 2 · nopeus 1 + 1 (reaktiolähtö) tai 1 + 2 (seinädrilli); teema ensin, perusta lopuksi', () => {
    expect(rakenne(treeni({ jaksot: [JJ('fy_rajahtavyys')] }))).toBe('TTP');
    expect(rakenne(treeni({ jaksot: [JJ('fy_ketteryys')] }))).toBe('TP');
    expect(rakenne(treeni({ jaksot: [JJ('fy_liikehallinta')] }))).toBe('TTPP');
    const nop = KE.slice(0, 3).map((pvm) => treeni({ pvm, jaksot: [JJ('fy_nopeus')] }));
    nop.forEach((t) => expect(['TP', 'TPP']).toContain(rakenne(t)));
    expect(new Set(nop.map((t) => t.harjoitteet[0].id)).size).toBe(2);   // vuorottelee reaktiolähdön ja seinädrillin välillä
    nop.forEach((t) => { const reakt = /reaktiolahto$/.test(t.harjoitteet[0].id); expect(rakenne(t)).toBe(reakt ? 'TP' : 'TPP'); });
  });
  it('ketteryys 13–19: sivuhyppely ja laskeutuminen eivät koskaan samana päivänä ja vuorottelevat; 8–12: yksi', () => {
    const ids = KE.map((pvm) => treeni({ pvm, jaksot: [JJ('fy_ketteryys')] }).harjoitteet.filter((x) => x.rooli === 'teema').map((x) => x.id));
    ids.forEach((a) => expect(a).toHaveLength(1)); expect(new Set(ids.map((a) => a[0]))).toEqual(new Set(['k13_sivuhyppely', 'k13_laskeutuminen']));
    const lapsi = K.tmKtTreeni(C({ pelaaja: P(2015), pvm: '2027-01-05', jaksot: [JJ('fy_ketteryys')] })).tanaan; expect(lapsi.harjoitteet.filter((x) => x.rooli === 'teema').map((x) => x.id)).toEqual(['k8_sivuhyppely']);
  });
  it('kesto 10 min; lämmittely mukana, jos jossain harjoitteessa lammittely true', () => {
    const t = treeni({ jaksot: [JJ('fy_rajahtavyys')] }); expect(t.kesto_min).toBe(10); expect(t.lammittely).toBe(t.harjoitteet.some((x) => H(x.id).lammittely));
    expect(treeni({ jaksot: [JJ('fy_liikehallinta')] }).lammittely).toBe(false);
  });
  it('perustan parit: 8–12 v vaihtuu 4 viikon välein, kolme paria kiertää; 13–19 sama pari koko jakson, vaihtuu jaksoittain; ei jaksoa → 6 viikon välein kauden alusta', () => {
    const peruste = (c) => K.tmKtTreeni(C(Object.assign({ pelaaja: POSTP, jaksot: [JJ('fy_liikehallinta')] }, c))).tanaan.harjoitteet.filter((x) => x.rooli === 'perusta').map((x) => x.id).sort().join('+');
    const lapsi = (pvm) => peruste({ pvm, pelaaja: P(2015), kalenteri: null, tehdyt: [] });   // 11 v: 2 kertaa viikossa (ti/to) → tiistait
    // keskiviikot 4 vk välein: kolme eri paria, sama pari 4 vk
    const viikot = Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(2026, 7, 4 + 7 * i)); return d.toISOString().slice(0, 10); });
    const parit = viikot.map(lapsi); expect(new Set(parit).size).toBe(3); for (let b = 0; b < 12; b += 4) expect(new Set(parit.slice(b, b + 4)).size).toBe(1);
    const jakso = (alku) => peruste({ jaksot: [{ fy: 'fy_liikehallinta', alku, kesto_vk: 6 }] });
    expect(jakso('2026-12-07')).toBe(jakso('2026-12-07')); expect(jakso('2026-12-07')).not.toBe(jakso('2026-11-30'));   // kaksi voimassa olevaa jaksoa, eri pari
    const ilmanJaksoa = (pvm) => peruste({ pvm, jaksot: [] }); expect(ilmanJaksoa('2026-09-09')).toBe(ilmanJaksoa('2026-09-02')); expect(ilmanJaksoa('2026-09-09')).not.toBe(ilmanJaksoa('2026-10-14'));
  });
  it('vain yksi perusta mahtuu → parin liikkeet vuorottelevat kerrasta toiseen', () => {
    const p = (pvm) => K.tmKtTreeni(C({ pvm, pelaaja: POSTP, jaksot: [JJ('fy_ketteryys')] })).tanaan.harjoitteet.filter((x) => x.rooli === 'perusta').map((x) => x.id);
    const a = KE.map((pvm) => p(pvm)); a.forEach((x) => expect(x).toHaveLength(1)); expect(new Set(a.map((x) => x[0])).size).toBe(2);
  });
  it('ei treenipäivä → ei riviä; tehty-lippu näkyy; pelaaja alle 8 v → ei riviä', () => {
    expect(K.tmKtTreeni(C({ pvm: '2027-01-05', pelaaja: P(2010) })).tanaan).toBeNull(); expect(K.tmKtTreeni(C({ tehdyt: ['2027-01-06'], pelaaja: P(2010) })).tanaan.tehty).toBe(true);
    expect(K.tmKtTreeni(C({ pelaaja: P(2021) }))).toEqual({ viikko: null, tanaan: null });
  });
  it('determinismi: sama syöte → sama tulos; syötettä ei muuteta', () => {
    const c = C({ pelaaja: P(2013, 'M', bio('PH', '2027-01-01')), jaksot: [JJ('fy_nopeus')], kalenteri: [{ tyyppi: 'harjoitus', pvm: '2027-01-05' }] }), kopio = JSON.stringify(c);
    expect(JSON.stringify(K.tmKtTreeni(c))).toBe(JSON.stringify(K.tmKtTreeni(c))); expect(JSON.stringify(c)).toBe(kopio);
  });
  it('kaksi joukkuetta: teema ensimmäisestä fyysisestä jaksosta, määrä pienin; kaikki teksit sekä fi että sv mukana', () => {
    const t = K.tmKtTreeni(C({ pelaaja: POSTP, jaksot: [JJ(null), JJ('fy_rajahtavyys')] })); expect(t.viikko.kertoja).toBe(1);
    t.tanaan.harjoitteet.forEach((x) => { expect(Object.keys(x.teksti)).toEqual(['fi', 'sv']); expect(x.teksti.fi.nimi).toBeTruthy(); expect(x.teksti.sv.nimi).toBeTruthy(); expect(JSON.stringify(x.teksti)).not.toMatch(/\{n\}/); });
  });
});

describe('eteneminen (1.2 h)', () => {
  const g = { rajoitettu: false, paluuViikko: null, varovainen: false };
  const lanti = H('k13_lantionnosto'), pysahdys = H('k8_pysahdys');
  it('Hallitusti 1. kerta: sama muoto; 2. peräkkäin samassa muodossa: tarjotaan seuraavaa, pelaaja valitsee Kokeilen tai Jatkan tällä', () => {
    const a = K.tmKtVastaus(lanti, { muoto: 'helpompi' }, 'hallitusti', g); expect(a.tarjoa).toBeNull(); expect(a.tila.muoto).toBe('helpompi');
    const b = K.tmKtVastaus(lanti, a.tila, 'hallitusti', g); expect(b.tarjoa).toEqual({ tyyppi: 'muoto', muoto: 'perus' });
    expect(K.tmKtKokeilen(lanti, b.tila, b.tarjoa, g)).toMatchObject({ muoto: 'perus', hall: 0 });
    const j = K.tmKtJatkan(b.tila); expect(j.muoto).toBe('helpompi');
    const c1 = K.tmKtVastaus(lanti, j, 'hallitusti', g); expect(c1.tarjoa).toBeNull(); expect(K.tmKtVastaus(lanti, c1.tila, 'hallitusti', g).tarjoa).toEqual({ tyyppi: 'muoto', muoto: 'perus' });   // aikaisintaan kahden uuden Hallitusti-vastauksen jälkeen
  });
  it('Vielä harjoittelen: sama muoto, laskuri nollautuu; Ohita ei muuta mitään', () => {
    const a = K.tmKtVastaus(lanti, { muoto: 'perus', hall: 1 }, 'harjoittelen', g); expect(a.tila).toMatchObject({ muoto: 'perus', hall: 0 }); expect(a.tarjoa).toBeNull();
    const s = { muoto: 'perus', hall: 1 }; const o = K.tmKtVastaus(lanti, s, 'ohita', g); expect(o.tila).toEqual(s); expect(o.tarjoa).toBeNull();
    expect(K.tmKtVastaus(lanti, { muoto: 'perus', hall: 1 }, 'hallitusti', g).tarjoa).not.toBeNull();   // ohitus ei katkaise
  });
  it('Liian vaikea: seuraavalla kerralla helpompi muoto; helpoimmassa yksi kierros', () => {
    expect(K.tmKtVastaus(lanti, { muoto: 'vaikeampi', porras: 0, hall: 1 }, 'vaikea', g).tila).toMatchObject({ muoto: 'perus', hall: 0 });
    const h = K.tmKtVastaus(lanti, { muoto: 'helpompi' }, 'vaikea', g); expect(h.yksiKierros).toBe(true); expect(h.tila.muoto).toBe('helpompi');
    expect(K.tmKtVastaus(lanti, { muoto: 'vaikeampi', porras: 2, hall: 0 }, 'vaikea', g).tila).toMatchObject({ muoto: 'vaikeampi', porras: 1 });
  });
  it('takareisisilta (lantionnosto, vaikeampi): portaat 20 → 25 → 30 s, sen jälkeen huippu', () => {
    let st = { muoto: 'vaikeampi', porras: 0, hall: 0 };
    const askel = () => { st = K.tmKtVastaus(lanti, st, 'hallitusti', g).tila; return K.tmKtVastaus(lanti, st, 'hallitusti', g); };
    let r = askel(); expect(r.tarjoa).toEqual({ tyyppi: 'porras', porras: 1 }); st = K.tmKtKokeilen(lanti, r.tila, r.tarjoa, g);
    r = askel(); expect(r.tarjoa).toEqual({ tyyppi: 'porras', porras: 2 }); st = K.tmKtKokeilen(lanti, r.tila, r.tarjoa, g);
    r = askel(); expect(r.tarjoa).toEqual({ tyyppi: 'huippu' });
    expect([0, 1, 2].map((p) => K.tmKtMuoto(lanti, g, { muoto: 'vaikeampi', porras: p }).n)).toEqual([20, 25, 30]);
  });
  it('vahvistus: true → muotoa ei tarjota; toisella Hallitusti-kerralla vahvistus-viesti (kt_p_hall2_hyppy), ei riviä Seuraavaksi', () => {
    const kh = H('k13_kyykkyhyppy'), a = K.tmKtVastaus(kh, { muoto: 'perus', hall: 1 }, 'hallitusti', g); expect(a.tarjoa).toEqual({ tyyppi: 'vahvistus' });
    expect(K.tmKtVastaus(H('k13_laskeutuminen'), { muoto: 'helpompi', hall: 1 }, 'hallitusti', g).tarjoa).toEqual({ tyyppi: 'vahvistus' });
  });
  it('rajoitettu tila ohittaa etenemisen (paitsi kyykkyhypyn kolme pysähdystä 1 → 2 → 3); paluujakso rajaa tarjouksen', () => {
    const r = { rajoitettu: true }; expect(K.tmKtVastaus(pysahdys, { muoto: 'helpompi', hall: 1 }, 'hallitusti', r)).toMatchObject({ tarjoa: null, tila: { muoto: 'helpompi', hall: 1 } });
    const kh = H('k13_kyykkyhyppy'); let a = K.tmKtVastaus(kh, { kasvu: 'kasvu1', hall: 1 }, 'hallitusti', r); expect(a.tarjoa).toEqual({ tyyppi: 'muoto', muoto: 'kasvu2' });
    a = K.tmKtVastaus(kh, { kasvu: 'kasvu3', hall: 1 }, 'hallitusti', r); expect(a.tarjoa).toEqual({ tyyppi: 'huippu' });
    expect(K.tmKtVastaus(H('k8_hyppynaru'), { muoto: 'helpompi', hall: 1 }, 'hallitusti', { rajoitettu: false, paluuViikko: 1 }).tarjoa).toBeNull();   // viikot 1–2 → rajattu helpompaan
  });
  it('hall rajataan 0–2: yli menevä, negatiivinen ja epäluku normalisoidaan; laskuri ei kasva kahta suuremmaksi', () => {
    expect(K.tmKtVastaus(lanti, { muoto: 'perus', hall: 7 }, 'ohita', g).tila.hall).toBe(2); expect(K.tmKtVastaus(lanti, { muoto: 'perus', hall: -3 }, 'ohita', g).tila.hall).toBe(0); expect(K.tmKtVastaus(lanti, { muoto: 'perus', hall: 'x' }, 'ohita', g).tila.hall).toBe(0);
    let st = { muoto: 'perus', hall: 0 }; for (let i = 0; i < 6; i++) { st = K.tmKtVastaus(lanti, st, 'hallitusti', g).tila; expect(st.hall).toBeLessThanOrEqual(2); } expect(st.hall).toBe(2);
    expect(K.tmKtKokeilen(lanti, { hall: 9 }, { tyyppi: 'muoto', muoto: 'vaikeampi' }, g).hall).toBe(0); expect(K.tmKtJatkan({ hall: 9 }).hall).toBe(0);
  });
  it('tmKtVastaus ei muuta annettua tilaa; tuntematon vastaus ei tee mitään', () => {
    const s = Object.freeze({ muoto: 'perus', hall: 1 }); expect(() => K.tmKtVastaus(lanti, s, 'hallitusti', g)).not.toThrow(); expect(K.tmKtVastaus(lanti, s, 'xyz', g).tila).toEqual(s);
  });
});

describe('jakso on voimassa vain aikanaan (luku 8): alku <= päivä < alku + kesto_vk viikkoa', () => {
  // jakso alkaa ma 2026-12-07, kesto 2 vk → viimeinen voimassa oleva päivä su 2026-12-20; 2026-12-21 ei enää
  const J2 = (fy, lisa) => Object.assign({ fy: fy, alku: '2026-12-07', kesto_vk: 2 }, lisa);
  const POSTP = P(2013, 'M', bio('POST', '2025-06-01'));
  const kerr = (pvm, jaksot) => K.tmKtKertoja(C({ pvm, pelaaja: POSTP, jaksot })).n;   // teema → 1 (13–15 v), ei teemaa → 3
  it('ensimmäinen päivä, viimeinen päivä, päivä ennen ja päivä jälkeen — kertamäärä', () => {
    expect([kerr('2026-12-06', [J2('fy_nopeus')]), kerr('2026-12-07', [J2('fy_nopeus')]), kerr('2026-12-20', [J2('fy_nopeus')]), kerr('2026-12-21', [J2('fy_nopeus')])]).toEqual([3, 1, 1, 3]);
  });
  it('ensimmäinen päivä, viimeinen päivä, päivä ennen ja päivä jälkeen — teema', () => {
    const teema = (pvm) => K.tmKtTeema(C({ pvm, pelaaja: POSTP, jaksot: [J2('fy_ketteryys')] }));
    expect([teema('2026-12-06'), teema('2026-12-07'), teema('2026-12-20'), teema('2026-12-21')]).toEqual(['fy_liikehallinta', 'fy_ketteryys', 'fy_ketteryys', 'fy_liikehallinta']);
  });
  it('ensimmäinen päivä, viimeinen päivä, päivä ennen ja päivä jälkeen — pari (13–19 v: jakson mukaan; ilman voimassa olevaa jaksoa 6 vk kauden alusta)', () => {
    const pari = (pvm, jaksot) => { const t = K.tmKtTreeni(C({ pvm, pelaaja: POSTP, jaksot, kausiAlku: '2026-08-03', tehdyt: [] })).tanaan; return t.harjoitteet.filter((x) => x.rooli === 'perusta').map((x) => x.id).sort().join('+'); };
    const jakso = (alku, kesto) => [{ fy: 'fy_liikehallinta', alku, kesto_vk: kesto }], ilman = (pvm) => pari(pvm, []);   // kaikki pvm ovat keskiviikkoja
    // jakso 2026-12-09 (ke) kesto 3 vk → voimassa 12-09 … 12-29 (viimeinen päivä = tiistai); pari = jakson mukaan (idx 0), ilman jaksoa idx 1
    expect(ilman('2026-12-09')).not.toBe(pari('2026-12-09', jakso('2026-12-09', 3)));   // ensimmäinen päivä: jakso voimassa
    // jakso 2026-12-03 (to) kesto 2 vk → voimassa 12-03 … 12-16 (ke) → viimeinen päivä
    expect(ilman('2026-12-16')).not.toBe(pari('2026-12-16', jakso('2026-12-03', 2)));  // viimeinen päivä: jakso voimassa
    expect(pari('2026-12-23', jakso('2026-12-03', 2))).toBe(ilman('2026-12-23'));       // päivä jälkeen: päättynyt = ei jaksoa
    expect(pari('2026-12-09', jakso('2026-12-10', 3))).toBe(ilman('2026-12-09'));       // päivä ennen: tuleva = ei jaksoa
  });
  it('kaksi joukkuetta, joista toisen jakso on päättynyt: päättynyt ei vaikuta teemaan eikä kertamäärään', () => {
    const paattynyt = { fy: 'fy_nopeus', alku: '2026-10-05', kesto_vk: 6 }, voimassa = J2('fy_ketteryys');   // päättynyt 2026-11-15
    expect(K.tmKtTeema(C({ pvm: '2026-12-09', pelaaja: POSTP, jaksot: [paattynyt, voimassa] }))).toBe('fy_ketteryys');
    expect(K.tmKtTeema(C({ pvm: '2026-12-09', pelaaja: POSTP, jaksot: [voimassa, paattynyt] }))).toBe('fy_ketteryys');
    expect(kerr('2026-12-09', [paattynyt, J2(null)])).toBe(3);   // päättyneellä oli teema, voimassa olevalla ei → rivi 1
    expect(kerr('2026-12-09', [paattynyt])).toBe(3); expect(K.tmKtTeema(C({ pvm: '2026-12-09', pelaaja: POSTP, jaksot: [paattynyt] }))).toBe('fy_liikehallinta');
    expect(kerr('2026-12-09', [paattynyt, voimassa])).toBe(1);
  });
  it('vasta tuleva jakso ei vaikuta; vajaa jakso (alku tai kesto_vk puuttuu, virheellinen, 0) = ei käytetä', () => {
    expect(kerr('2026-12-06', [J2('fy_nopeus')])).toBe(3);
    [{ fy: 'fy_nopeus', kesto_vk: 6 }, { fy: 'fy_nopeus', alku: '2026-12-07' }, { fy: 'fy_nopeus', alku: 'huomenna', kesto_vk: 6 }, { fy: 'fy_nopeus', alku: '2026-12-07', kesto_vk: 0 }, { fy: 'fy_nopeus', alku: '2026-12-07', kesto_vk: 'x' }, null].forEach((j) => {
      expect(kerr('2026-12-09', [j]), JSON.stringify(j)).toBe(3); expect(K.tmKtTeema(C({ pvm: '2026-12-09', pelaaja: POSTP, jaksot: [j] }))).toBe('fy_liikehallinta');
    });
  });
});

describe('sunnuntai ja maanantai ovat peräkkäisiä päiviä (luku 8)', () => {
  const pv = (c, n) => K.tmKtPaivat(c, n).map((d) => d.pvm);
  it('sunnuntaina tehty kehon treeni estää maanantain (oletuspäivät: ma pois, ke ja pe jäävät)', () => {
    // viikko 2027-01-04 (ma) … 2027-01-10 (su); edellinen su = 2027-01-03
    expect(pv(C({ pvm: '2027-01-06', tehdyt: [] }), 3)).toEqual(['2027-01-04', '2027-01-06', '2027-01-08']);
    expect(pv(C({ pvm: '2027-01-06', tehdyt: ['2027-01-03'] }), 3)).toEqual(['2027-01-06', '2027-01-08']);
  });
  it('kalenterin kanssa: maanantai pois ja seuraava vapaa päivä valitaan; su ei lasketa tämän viikon tehdyiksi', () => {
    const p = K.tmKtPaivat(C({ pvm: '2027-01-06', tehdyt: ['2027-01-03'], kalenteri: [] }), 3);
    expect(p.map((d) => d.pvm)).not.toContain('2027-01-04'); expect(p.every((d) => !d.tehty)).toBe(true); expect(p.length).toBe(3);
  });
  it('vuoden vaihde: su 31.12.2028 → ma 1.1.2029 ei treeniä; ilman sunnuntaitreeniä on', () => {
    const c = (tehdyt) => C({ pvm: '2029-01-03', pelaaja: P(2015), tehdyt, kausiAlku: '2028-08-07' });   // 14 v 2029, 13 v 2028
    expect(pv(c(['2028-12-31']), 3)).not.toContain('2029-01-01'); expect(pv(c([]), 3)).toContain('2029-01-01');
    expect(K.tmKtTreeni(c(['2028-12-31'])).tanaan.pvm).toBe('2029-01-03');   // ke edelleen treenipäivä
  });
  it('kaksi sunnuntaita peräkkäin: tehty sunnuntai estää vain seuraavan maanantain, ei ti–la', () => {
    const p = pv(C({ pvm: '2027-01-06', tehdyt: ['2027-01-03'] }), 2); expect(p).toEqual(['2027-01-05', '2027-01-07']);   // 2 kertaa: ti, to — su ei vaikuta
  });
  it('maanantaina tehty treeni ei estä edellistä sunnuntaita eikä muuta tämän viikon suunnitelmaa taaksepäin', () => {
    const t = K.tmKtPaivat(C({ pvm: '2027-01-06', tehdyt: ['2027-01-04'] }), 3); expect(t.find((d) => d.pvm === '2027-01-04').tehty).toBe(true); expect(t.map((d) => d.pvm)).not.toContain('2027-01-05');
  });
});
