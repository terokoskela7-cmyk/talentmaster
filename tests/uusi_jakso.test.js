/* PELAAJA · uusi jakso (CODE_BRIEF_PELAAJA_UUSI_JAKSO, PM 26.12.2026) — yksikkötestit libeille (kohdat 1–10 + 2b). Synteettiset pelaajat; päivät kiinteitä. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const J = require('../lib/tm_p7_jakso.js'), TK = require('../lib/tm_tanaan_kentta.js'), VK = require('../lib/tm_viikkokatsaus.js'), KP = require('../lib/tm_klippi_perhe.js'), RV = require('../lib/tm_reitin_valinta.js'), VO = require('../lib/tm_viikon_osa.js');
const SN = require('../lib/tm_sanasto.js'), LIB = require('../lib/tm_lib_i18n.js'), KEH = require('../lib/tm_kehityspolku.js'), HP = require('../lib/tm_harjoitepankki.js');
const DAY = 86400000, NYT = '2026-12-26';
const pv = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) + n * DAY).toISOString().slice(0, 10);
const JF = (alku, lisa) => Object.assign({ konsepti_avain: 'y_h1', konsepti_nimi: 'HALTUUNOTTO', alku, kesto_vk: 6 }, lisa || {});
const KAANON = () => ({ kpi: ['a', 'b', 'c', 'd', 'e'].map((k) => ({ koodi: k, teksti: 'Osa ' + k.toUpperCase() })) });

describe('kohta 1 · jakson väli ja sitoumuskortti', () => {
  it('väli = alku + kesto_vk × 7 pv ("26.12.–6.2."); oletuskesto 4 vk; ei päivää → tyhjä', () => {
    expect(J.tmJaksoVali(JF('2026-12-26'))).toBe('26.12.–6.2.'); expect(J.tmJaksoVali({ alku: '2026-12-26' })).toBe('26.12.–23.1.'); expect(J.tmJaksoVali({})).toBe('');
    expect(J.tmJaksoVali({ alkoi: new Date(2026, 11, 26, 14).toISOString(), kesto_vk: 6 })).toBe('26.12.–6.2.');
  });
  it('otsikko = JAKSON AIHE (sanasto); kauden tavoite vain aiheen alla; ilman aihetta kausi otsikkona; päättynyt/alkamaton jakso → ei lomaketta (kaynnissa false)', () => {
    const nf = (a, n) => J.tmSanastoNimi(a, n, 'fi');
    const k = J.tmSitoumusKortti({ jaksofokus: JF('2026-12-26') }, NYT, { kausi: 'Tasaisuus', nimiFn: nf });
    expect(k).toEqual({ aihe: '1. kosketus', kausi: 'Tasaisuus', vali: '26.12.–6.2.', kaynnissa: true, fokusNimi: '1. kosketus' });
    expect(J.tmSitoumusKortti({ jaksofokus: null }, NYT, { kausi: 'Tasaisuus', nimiFn: nf })).toMatchObject({ aihe: null, kaynnissa: false, fokusNimi: 'Tasaisuus' });   // ei jaksoa: kausi otsikkona
    expect(J.tmSitoumusKortti({ jaksofokus: JF('2026-10-01') }, NYT, { kausi: 'Tasaisuus', nimiFn: nf })).toMatchObject({ aihe: null, kaynnissa: false, fokusNimi: 'Tasaisuus' });   // tauko: jakso päättynyt
    expect(J.tmSitoumusKortti({ jaksofokus: JF('2026-12-30') }, NYT, { kausi: 'Tasaisuus', nimiFn: nf })).toMatchObject({ aihe: null, kaynnissa: false });   // ei vielä alkanut → ei sitoumusta
    expect(J.tmSitoumusKortti({ jaksofokus: JF('2026-12-26', { konsepti_avain: undefined, konsepti_nimi: 'Oma' }) }, NYT, { nimiFn: nf })).toMatchObject({ aihe: 'Oma', kausi: null });
  });
  it('tmSitoumusTanaan: ei sitoumusta ennen jakson alkua (alkamaton piilota)', () => {
    const p = { jaksofokus: JF('2026-12-30') };
    expect(RV.tmSitoumusTanaan(p, { tanaan: NYT, sitoumus: null, ladattu: true })).toBe(false);
    expect(RV.tmSitoumusTanaan({ jaksofokus: JF('2026-12-26') }, { tanaan: NYT, sitoumus: null, ladattu: true })).toBe(true);
  });
});

describe('kohta 2 · aiheen nimi sanastosta (fi/sv/en) + 2b y_h7', () => {
  it('fi sanasto; sv libT; en → fi-sanasto; avain isoilla/viivalla; tuntematon aihe → tallennettu nimi, ei kokonaan isoilla', () => {
    const libT = LIB.TM_LIB_I18N ? (k, kieli) => (LIB.TM_LIB_I18N[kieli] || {})[k] : () => undefined;
    expect(J.tmSanastoNimi('y_h1', 'HALTUUNOTTO', 'fi', libT)).toBe('1. kosketus'); expect(J.tmSanastoNimi('Y-H1', 'X', 'fi', libT)).toBe('1. kosketus');
    expect(J.tmSanastoNimi('y_h1', 'X', 'en', libT)).toBe('1. kosketus'); const sv = J.tmSanastoNimi('y_h1', 'X', 'sv', libT); expect(sv).toBe(LIB.TM_LIB_I18N.sv.sn_y_h1); expect(sv).not.toBe('X');
    expect(J.tmSanastoNimi('seuran_oma', 'OMA KONSEPTI', 'fi', libT)).toBe('Oma konsepti'); expect(J.tmSanastoNimi('seuran_oma', 'Oma Konsepti', 'fi', libT)).toBe('Oma Konsepti'); expect(J.tmSanastoNimi(null, 'Oma', 'fi', libT)).toBe('Oma'); expect(J.tmSanastoNimi('x', '', 'fi', libT)).toBe('');
  });
  it('2b: y_h7 = "Vartioinnista irtaantuminen" sanastossa, harjoitepankin aihelistassa ja polun varanimissä; sv ennallaan; vanhaa nimeä ei lähdekoodissa', () => {
    expect(SN.FI.sn_y_h7).toBe('Vartioinnista irtaantuminen'); expect(JSON.stringify(HP.KONSEPTIT || [])).toContain('Vartioinnista irtaantuminen'); expect(KEH.YOUTH_NIMI.y_h7).toBe('Vartioinnista irtaantuminen');
    expect(LIB.TM_LIB_I18N.sv.sn_y_h7).toBe('Frigörelse från markering');
    const { readFileSync, readdirSync } = require('fs'); const luettu = readdirSync(require('path').join(__dirname, '..', 'lib')).filter((f) => /\.js$/.test(f)).map((f) => readFileSync(require('path').join(__dirname, '..', 'lib', f), 'utf8'));
    expect(luettu.filter((s) => s.includes('Irtautuminen vartijasta'))).toEqual([]);
  });
  it('polun varanimet (YOUTH_NIMI) = sanaston nimet joka aiheelle', () => { for (const [k, n] of Object.entries(KEH.YOUTH_NIMI)) expect(n, k).toBe(SN.FI['sn_' + k]); });
});

describe('kohta 8 · jakso ei vielä alkanut', () => {
  it('tmTanaanTila + alkamaton piilota: ei jaksoa (ei viikkoa/osia), tuleva-merkki; ilman lippua ennallaan (viikko 1, ei tuleva-avainta)', () => {
    const p = { jaksofokus: JF('2026-12-29') };
    const a = TK.tmTanaanTila(p, { tanaan: NYT, alkamaton: 'piilota' }); expect(a.tila).not.toBe('jakso'); expect(a.viikko).toBeNull(); expect(a.tuleva).toBe(true);
    const b = TK.tmTanaanTila(p, { tanaan: NYT }); expect(b.tila).toBe('jakso'); expect(b.viikko).toEqual({ n: 1, k: 6 }); expect('tuleva' in b).toBe(false);
    expect(TK.tmTanaanTila(p, { tanaan: '2026-12-29', alkamaton: 'piilota' }).tila).toBe('jakso');   // alkamispäivänä käynnissä
  });
  it('tmTuleva: alkaa 3 päivän päästä → { pvm "29.12.", aihe }; käynnissä/päättynyt/ei jaksoa → null', () => {
    const nf = (a, n) => J.tmSanastoNimi(a, n, 'fi');
    expect(J.tmTuleva({ jaksofokus: JF('2026-12-29') }, NYT, nf)).toEqual({ alku: '2026-12-29', pvm: '29.12.', aihe: '1. kosketus' });
    expect(J.tmTuleva({ jaksofokus: JF('2026-12-26') }, NYT, nf)).toBeNull(); expect(J.tmTuleva({ jaksofokus: JF('2026-10-01') }, NYT, nf)).toBeNull(); expect(J.tmTuleva({ jaksofokus: null }, NYT, nf)).toBeNull();
  });
  it('Hyvä jakso -päätös ei näy ennen uuden jakson alkua väärin: edellisen jakson kortti säilyy (historia), uuden alkamaton jakso ei tuota "ei lausetta" -korttia', () => {
    const hist = [{ konsepti_nimi: 'Vanha', sulkutapa: 'suljettu', lause: 'Hyvin meni', paattyi: pv(NYT, -3) }];
    const r = VK.tmVkPaatos({ jaksofokus: JF('2026-12-29'), jaksofokus_historia: hist }, { tanaan: NYT });
    expect(r).toMatchObject({ tila: 'lause', lause: 'Hyvin meni' });
  });
});

describe('kohta 4 · Hyvä jakso 7 pv jakson päättymisestä', () => {
  const hist = (paattyi) => [{ konsepti_nimi: 'Kuljettaminen', sulkutapa: 'suljettu', lause: 'Hienoa', paattyi }];
  it('päättynyt 6 pv sitten → näkyy; 7 pv → näkyy; 8 pv → pois (vaikka uutta jaksoa ei ole)', () => {
    for (const [n, nakyy] of [[0, true], [6, true], [7, true], [8, false], [30, false]]) expect(!!VK.tmVkPaatos({ jaksofokus: null, jaksofokus_historia: hist(pv(NYT, -n)) }, { tanaan: NYT }), n + ' pv').toBe(nakyy);
  });
  it('umpeutunut sulkematta: sama 7 pv -raja jakson lasketusta lopusta', () => {
    const umpi = (n) => ({ jaksofokus: JF(pv(NYT, -42 - n)), jaksofokus_historia: [] });   // kesto 6 vk → loppu = alku + 42
    expect(VK.tmVkPaatos(umpi(6), { tanaan: NYT })).toMatchObject({ tila: 'ei_lausetta' }); expect(VK.tmVkPaatos(umpi(8), { tanaan: NYT })).toBeNull();
  });
  it('poikkeus: seuraavan reitin valinta tarjottu (K3 valittavana) → kortti pysyy vaikka yli 7 pv', () => {
    const valittavana = { jaksofokus: { konsepti_nimi: 'Valittavana', tila: 'valittavana', vaihtoehdot: [{ konsepti_avain: 'y_h2', nimi: 'Syöttäminen', vahvistettu: true }, { konsepti_avain: 'y_h3', nimi: 'Kuljettaminen', vahvistettu: true }] }, jaksofokus_historia: hist(pv(NYT, -30)) };
    const tila = RV.tmValintaTila(valittavana).tila; expect(tila).toBe('valittavana');
    expect(VK.tmVkPaatos(valittavana, { tanaan: NYT })).toMatchObject({ tila: 'lause' });
    const valittu = JSON.parse(JSON.stringify(valittavana)); valittu.ydinvahvuus_valinta = { vaihtoehto: 'y_h2', valittu_pvm: pv(NYT, -1) }; expect(RV.tmValintaTila(valittu).tila).toBe('valittu'); expect(VK.tmVkPaatos(valittu, { tanaan: NYT })).toBeNull();   // valittu → vanha 7 pv -raja
  });
  it('uusi jakso käynnissä → ei korttia (ennallaan)', () => { expect(VK.tmVkPaatos({ jaksofokus: JF(pv(NYT, -2)), jaksofokus_historia: hist(pv(NYT, -3)) }, { tanaan: NYT })).toBeNull(); });
});

describe('kohta 3 + 10 · klippi', () => {
  const nyt = new Date('2026-12-26T12:00:00Z'), ms = (n) => nyt.getTime() - n * DAY;
  const ketju = (lisa) => Object.assign({ id: 'k', t: ms(1), suljettu: false, vastaus: null }, lisa || {});
  const vast = (n) => ({ valinta: 'a', teksti: '', aika: ms(n), luettu: false });
  it('pelaajan Tänään: vastattu klippi näkyy 7 pv vastauksesta (6 pv kyllä, 8 pv ei); vastaamaton näkyy aina', () => {
    expect(KP.kpNakyvat([ketju({ vastaus: vast(6) })], { nyt, pelaaja: true })).toHaveLength(1); expect(KP.kpNakyvat([ketju({ vastaus: vast(8) })], { nyt, pelaaja: true })).toHaveLength(0);
    expect(KP.kpNakyvat([ketju({ t: ms(40) })], { nyt, pelaaja: true })).toHaveLength(1);
  });
  it('huoltaja/valmentaja (ilman pelaaja-lippua) ennallaan: suljettu 14 pv, vastattu ei vanhene', () => {
    expect(KP.kpNakyvat([ketju({ vastaus: vast(8), t: ms(9) })], { nyt })).toHaveLength(1); expect(KP.kpNakyvat([ketju({ suljettu: true, t: ms(20) })], { nyt })).toHaveLength(0);
  });
  it('kohta 10: yli 14 pv vanha vastaamaton = vanha (kpVanha); 6/8/15 pv; vastattu ei ole avoin', () => {
    expect([6, 8, 15].map((n) => KP.kpVanha(ketju({ t: ms(n) }), nyt))).toEqual([false, false, true]); expect(KP.kpAvoin(ketju())).toBe(true); expect(KP.kpAvoin(ketju({ vastaus: vast(1) }))).toBe(false);
  });
  it('UUSI-merkki vain 7 pv lähetyksestä (uusiPv): 6 pv kyllä, 8 pv ei; ilman uusiPv ennallaan (aina)', () => {
    const S = (k) => k, o = (n, uusiPv) => ({ nyt: nyt.getTime(), uusiPv, tila: 'valinta', t: S, esc: (x) => x });
    for (const [n, odotus] of [[6, true], [8, false]]) expect(KP.kpKetjuHTML(ketju({ t: ms(n) }), S, o(n, 7)).includes('data-kp-merkki'), n + ' pv').toBe(odotus);
    expect(KP.kpKetjuHTML(ketju({ t: ms(30) }), S, o(30, undefined)).includes('data-kp-merkki')).toBe(true);
  });
});

describe('kohta 6 · viikon osa aina mukana (enintään 3 osaa)', () => {
  const raaka = TK.tmTanaanOsat(JF('2026-12-14', { viikon_osa: { koodi: 'd', pvm: '2026-12-28' } }), { kaanon: KAANON, max: 26 });
  it('a→abc, b→abc, c→bcd, d→cde, e→cde, ei viikon osaa→abc; kirjaimet samat kuin valmentajalla', () => {
    expect(raaka.map((o) => o.k)).toEqual(['a', 'b', 'c', 'd', 'e']);
    for (const [vk, odotus] of [['a', 'abc'], ['b', 'abc'], ['c', 'bcd'], ['d', 'cde'], ['e', 'cde'], [null, 'abc']]) expect(TK.tmOsatPelaajalle(raaka, vk).map((o) => o.k).join(''), String(vk)).toBe(odotus);
    expect(TK.tmOsatPelaajalle(raaka.slice(0, 2), 'b').map((o) => o.k).join('')).toBe('ab'); expect(TK.tmOsatPelaajalle([], 'a')).toEqual([]);
  });
  it('kokonaisuus: viikon osa d (valittu) → pelaaja näkee c, d, e ja sunnuntain kysymykset koskevat samoja osia', () => {
    const jf = JF('2026-12-14', { viikon_osa: { koodi: 'd', pvm: '2026-12-28' } }), vo = VO.tmViikonOsaPelaajalle(jf, raaka, '2026-12-28'); expect(vo).toBe('d');
    expect(TK.tmOsatPelaajalle(raaka, vo).map((o) => o.k)).toEqual(['c', 'd', 'e']);
    expect(VK.tmVkKysymykset(jf, { kaanon: KAANON, tanaan: '2026-12-28' }).map((q) => q.osa)).toEqual(['C', 'D', 'E']);
    expect(VK.tmVkKysymykset(JF('2026-12-14'), { kaanon: KAANON, tanaan: '2026-12-28' }).map((q) => q.osa)).toEqual(['A', 'B', 'C']);   // ei valintaa → kuten ennen
  });
});

describe('kohta 7 · sunnuntain kysymykset pelaajan kielellä', () => {
  it('kysymysten teksti tulee annetusta (näyttö)kaanonista; tallennus käyttää raakaa', () => {
    const sv = () => ({ kpi: ['a', 'b', 'c'].map((k) => ({ koodi: k, teksti: 'SV ' + k })) }), fi = KAANON;
    const jf = JF('2026-12-14'); expect(VK.tmVkKysymykset(jf, { kaanon: sv, tanaan: '2026-12-28' }).map((q) => q.teksti)).toEqual(['SV a', 'SV b', 'SV c']);
    expect(VK.tmVkKysymykset(jf, { kaanon: fi, tanaan: '2026-12-28' }).map((q) => q.teksti)).toEqual(['Osa A', 'Osa B', 'Osa C']);
  });
});

describe('kohta 9 · tyhjää sitoumusta ei tallenneta', () => {
  it('nappi vain kun ≥ 1 kentässä tekstiä (välilyönnit eivät riitä)', () => {
    expect(J.tmAktiivinenSitoumusNappi(['', '', ''])).toBe(false); expect(J.tmAktiivinenSitoumusNappi(['  ', '\n', undefined])).toBe(false); expect(J.tmAktiivinenSitoumusNappi(['', 'x', ''])).toBe(true); expect(J.tmAktiivinenSitoumusNappi(null)).toBe(false);
  });
});
