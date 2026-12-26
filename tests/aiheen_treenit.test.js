/* PÄIVÄN TREENI JAKSON AIHEESTA (PM 25.12.2026, CODE_BRIEF_PELAAJA_AIHEEN_TREENIT): lib/tm_aiheen_treenit.js + harjoitelogiikka_v4.js valitsePaivanHarjoite kohta 2.
   1 aiheet × ikävaiheet · 2 28 päivän vaihtuvuus · 3 jakso ei käynnissä → nykyinen tulos · 4 seuran kotiharjoite voittaa · 5 aihe ilman kotitreeniä → testidata · 6 kaikki kutsupaikat sama · 7 kasvupyrähdys */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const H = require('../harjoitelogiikka_v4.js');
const A = require('../lib/tm_aiheen_treenit.js');
const TK = require('../lib/tm_tanaan_kentta.js');

const ALKU = '2026-12-14', paiva = (n) => { const d = new Date(Date.UTC(2026, 11, 14 + n)); return d.toISOString().slice(0, 10); };
const IKA = { leikkija: 2016, rakentaja: 2013, showcase: 2010 };
const pel = (avain, iv, lisa) => Object.assign({ syntymaVuosi: IKA[iv], seuraId: 'kpv', luotu: '2026-10-01', jaksofokus: avain ? { konsepti_avain: avain, konsepti_nimi: 'Aihe', alku: ALKU, kesto_vk: 4 } : undefined }, lisa || {});
const aiheet = ['y_h0', 'y_h1', 'y_h2', 'y_h3', 'y_h4', 'y_h5', 'y_h9', 'y_p1'];
const IVT = ['leikkija', 'rakentaja', 'showcase'];
const aja = (p, d, sp, opts) => H.valitsePaivanHarjoite(p, H.PANKKI, d, sp || null, opts);
/* aiheen treenien määrä ikävaiheelle (PM:n taulukko; S/D ilman ikävaiheen ohjetta pois): y_h0 showcase vain Skannausrutiini */
const N = { y_h0: { leikkija: 3, rakentaja: 3, showcase: 1 }, y_h1: 4, y_h2: 4, y_h3: 5, y_h4: 4, y_h5: 1, y_h9: 2, y_p1: 1 };
const nIv = (a, iv) => (typeof N[a] === 'object' ? N[a][iv] : N[a]);
const T4 = (k) => [1, 2, 3, 4].map((i) => H.PANKKI.T[k]['vk' + i].nimi);
const NIMET = {
  y_h0: { leikkija: ['Katso ennen — seinäpallo', 'Skannausrutiini — katso ensin', 'Katso & nimeä — seinäpallo'], rakentaja: ['Katso ennen — seinäpallo', 'Skannausrutiini — katso ensin', 'Katso & nimeä — seinäpallo'], showcase: ['Skannausrutiini — katso ensin'] },
  y_h1: T4('kaka'), y_h2: T4('beckham'), y_h3: T4('affelay').concat(['Kiihdytys pallon kanssa']), y_h4: T4('ronaldo'), y_h5: [H.PANKKI.T.kaka.vk3.nimi],
  y_h9: ['Reaktiolähtö + laukaus maaliin', 'Laukaus ja tarkkuus'], y_p1: ['1v1-peli']
};
const nimet = (a, iv) => (Array.isArray(NIMET[a]) ? NIMET[a] : NIMET[a][iv]);

describe('1 · kahdeksan aihetta × kolme ikävaihetta', () => {
  for (const a of aiheet) for (const iv of IVT) {
    it(a + ' · ' + iv + ': jakson 1. päivänä treeni on taulukosta, ohje ei ole tyhjä', () => {
      const r = aja(pel(a, iv), ALKU);
      expect(r.aiheesta, 'aiheesta').toBe(true);
      expect(nimet(a, iv), r.nimi).toContain(r.nimi);
      expect(typeof r.ohje === 'string' && r.ohje.trim().length > 10).toBe(true);
      expect(r.tyyppi).toBe('T'); expect(r.jaksosta).toBeUndefined(); expect(r.lahde).toBeUndefined();   // pelaajalle ei lähdettä ("jaksosta"-merkintä kuuluu seuran treenille)
    });
  }
  it('PM:n sanasta sanaan -tekstit: 1v1-peli (8–12 / 13–19), Laukaus ja tarkkuus, Reaktiolähtö 13–15', () => {
    expect(aja(pel('y_p1', 'leikkija'), ALKU).ohje).toBe('Kaveri yrittää päästä pallon kanssa ohitsesi. Pysy edessä 6 sekuntia, niin saat pisteen. Saitko pallon? Toinen piste! Vaihtakaa osia.');
    for (const iv of ['rakentaja', 'showcase']) expect(aja(pel('y_p1', iv), ALKU).ohje).toBe('Kaveri yrittää päästä pallon kanssa ohitsesi. Pysy edessä 6 sekuntia, niin saat pisteen. Riistosta saat toisen. Vaihtakaa osia ja pelatkaa 10 minuuttia.');
    expect(aja(pel('y_p1', 'rakentaja'), ALKU).kesto).toBe('10 min');
    const L = (iv) => aja(pel('y_h9', iv), paiva(2));   // 2. päivä = aiheen toinen treeni
    expect(L('leikkija')).toMatchObject({ nimi: 'Laukaus ja tarkkuus', kesto: '20 min', ohje: 'Kuljeta ja laukaise maaliin tai merkkiin. Tee 5 kertaa kummallakin jalalla. Montako osui?' });
    for (const iv of ['rakentaja', 'showcase']) expect(L(iv).ohje).toBe('Kuljeta 15 metriä ja laukaise maaliin tai merkkiin. Tee 5 kertaa kummallakin jalalla. Paina mieleen, mihin pallo osui. Syötä sitten, liiku ja ota pallo vastaan: 3 × 2 minuuttia.');
    expect(JSON.stringify(L('leikkija'))).not.toMatch(/Kiertoketju/);   // pankin sisäinen nimi ei näy pelaajalle
    expect(aja(pel('y_h9', 'rakentaja'), ALKU).ohje).toMatch(/^Pallo 5 metriä eteen\. Juokse palloon, kuljeta 15 metriä ja laukaise maaliin\. Tee 6 kertaa\./);
  });
  it('viittaus, ei kopio: pankin tekstit tulevat pankista (Haltuunotto = PANKKI.T.kaka vk1–vk4)', () => {
    const r = aja(pel('y_h1', 'rakentaja'), ALKU); const v = [1, 2, 3, 4].map((i) => H.PANKKI.T.kaka['vk' + i]).find((x) => x.nimi === r.nimi);
    expect(v).toBeTruthy(); expect(r.ohje).toBe(v.ohje_rakentaja); expect(r.yt).toBe(v.yt || null);
    expect(require('fs').readFileSync(require('path').join(__dirname, '../lib/tm_aiheen_treenit.js'), 'utf8')).not.toContain(v.ohje_rakentaja.slice(0, 30));
  });
  it('S/D-treeni ilman ikävaiheen ohjetta jää pois (Katso ennen / Katso & nimeä eivät ole 16–19-vuotiaalle)', () => {
    const nahdyt = new Set(); for (let i = 0; i < 28; i++) { const r = aja(pel('y_h0', 'showcase'), paiva(i)); if (r.aiheesta) nahdyt.add(r.nimi); }
    expect([...nahdyt]).toEqual(['Skannausrutiini — katso ensin']);
  });
});

describe('2 · 28 päivän ajo: vaihtuvuus sääntöjen mukaan', () => {
  for (const a of aiheet) for (const iv of IVT) {
    it(a + ' · ' + iv + ' (' + nIv(a, iv) + ' treeniä)', () => {
      const n = nIv(a, iv), nimetPv = [], aihePv = [];
      for (let i = 0; i < 28; i++) { const r = aja(pel(a, iv), paiva(i)); aihePv.push(!!r.aiheesta); nimetPv.push(r.nimi); }
      const aiheNimet = new Set(nimetPv.filter((_, i) => aihePv[i]));
      expect([...aiheNimet].sort()).toEqual(nimet(a, iv).slice().sort());   // kaikki aiheen treenit kiertävät, ei muita
      if (n >= 3) {
        expect(aihePv.every(Boolean), 'joka päivä aiheesta').toBe(true);
        expect(new Set(nimetPv).size).toBe(n);
        const vaihdot = nimetPv.filter((x, i) => i > 0 && x !== nimetPv[i - 1]).length; expect(iv === 'leikkija' ? vaihdot : vaihdot).toBeGreaterThan(5);
      } else {
        for (let i = 0; i < 28; i++) expect(aihePv[i], 'pv ' + i).toBe(i % 2 === 0);   // 1. päivä (0) on aiheen päivä, sitten joka toinen
        if (n === 2) { const parit = nimetPv.filter((_, i) => i % 2 === 0); parit.forEach((x, k) => expect(x).toBe(parit[k % 2])); expect(parit[0]).not.toBe(parit[1]); }   // kaksi treeniä vuorottelevat
      }
    });
  }
  it('leikkijä vaihtaa hitaammin kuin rakentaja (≥3 treeniä, nykyinen päiväindeksi)', () => {
    const v = (iv) => { const x = []; for (let i = 0; i < 28; i++) x.push(aja(pel('y_h1', iv), paiva(i)).nimi); return x.filter((y, i) => i > 0 && y !== x[i - 1]).length; };
    expect(v('leikkija')).toBeLessThan(v('rakentaja'));
  });
  it('deterministinen: sama pelaaja + päivä → sama treeni (toistettavasti)', () => { for (let i = 0; i < 28; i++) expect(aja(pel('y_h3', 'rakentaja'), paiva(i))).toEqual(aja(pel('y_h3', 'rakentaja'), paiva(i))); });
  it('pelaaja ilman luotu/tuotu-päivää: aihe vaihtuu silti (päiväindeksi jakson alusta)', () => {
    const x = new Set(); for (let i = 0; i < 28; i++) x.add(aja(pel('y_h1', 'rakentaja', { luotu: undefined }), paiva(i)).nimi); expect(x.size).toBe(4);
  });
});

describe('3 · jakso ei käynnissä / avain puuttuu → bitti bitiltä nykyinen tulos', () => {
  const ilman = (iv, d) => aja(pel(null, iv, { jaksofokus: undefined }), d);
  for (const iv of IVT) for (const [nimi, jf, d] of [
    ['jakso ei ole alkanut', { konsepti_avain: 'y_h1', alku: '2027-01-10', kesto_vk: 4 }, '2026-12-20'],
    ['jakso on päättynyt (28 pv jälkeen)', { konsepti_avain: 'y_h1', alku: '2026-11-01', kesto_vk: 4 }, '2026-12-20'],
    ['valittavana (ei vielä käynnissä)', { konsepti_avain: 'y_h1', alku: ALKU, kesto_vk: 4, tila: 'valittavana' }, '2026-12-20'],
    ['alku tai kesto puuttuu (ei todennettavissa)', { konsepti_avain: 'y_h1' }, '2026-12-20'],
    ['avain puuttuu', { konsepti_nimi: 'Jotain', alku: ALKU, kesto_vk: 4 }, '2026-12-20'],
    ['tuntematon avain', { konsepti_avain: 'y_x9', alku: ALKU, kesto_vk: 4 }, '2026-12-20']]) {
    it(iv + ' · ' + nimi, () => {
      const p = pel(null, iv, { jaksofokus: jf }), vertailu = ilman(iv, d);
      expect(aja(p, d)).toEqual(vertailu); expect(aja(p, d).aiheesta).toBeUndefined();
    });
  }
  it('jakson viimeinen päivä on vielä käynnissä, seuraava ei', () => {
    const p = pel('y_h1', 'rakentaja'); expect(aja(p, paiva(27)).aiheesta).toBe(true); expect(aja(p, paiva(28)).aiheesta).toBeUndefined();
    expect(aja(p, paiva(-1)).aiheesta).toBeUndefined();
  });
  it('sama voimassaolosääntö kuin Tänään-näkymä: jakso aiheen taulukossa + tmTanaanTila ⇒ sama käynnissä-tulos (paitsi tuleva jakso → kohta 3)', () => {
    for (let i = -3; i < 33; i++) {
      const p = pel('y_h2', 'rakentaja'), d = paiva(i), tila = TK.tmTanaanTila(p, { tanaan: d }).tila, kayn = tila === 'jakso' || tila === 'sunnuntai';
      expect(!!A.tmAiheenJakso(p.jaksofokus, d), d).toBe(kayn && i >= 0);
    }
  });
  it('opts.jaksoEnsin === false kytkee aiheen pois', () => { expect(aja(pel('y_h1', 'rakentaja'), ALKU, null, { jaksoEnsin: false }).aiheesta).toBeUndefined(); });
});

describe('4–5 · seuran kotiharjoite voittaa; aihe ilman kotitreeniä → testidata', () => {
  const H1 = { nimi: 'Seuran porttikuljetus', tyyppi: 'T', lahde: 'seura', tila: 'hyvaksytty', kaytto: 'koti', konsepti: 'y_h2', ohje: 'Kuljeta pallo porttien läpi.', kesto_min: 12, ika_min: 8, ika_max: 19 };
  const SP = { seuraId: 'kpv', harjoitteet: [H1] };
  it('seuran hyväksytty kotiharjoite samalla konseptilla voittaa aiheen treenin', () => {
    const r = aja(pel('y_h2', 'rakentaja'), ALKU, SP); expect(r).toMatchObject({ nimi: 'Seuran porttikuljetus', lahde: 'seura', jaksosta: true }); expect(r.aiheesta).toBeUndefined();
  });
  it('seuran rivi eri konseptille ei estä aihetta', () => { const r = aja(pel('y_h1', 'rakentaja'), ALKU, SP); expect(r.aiheesta).toBe(true); expect(r.lahde).toBeUndefined(); });
  for (const a of ['y_h6', 'y_h7', 'y_h8', 'y_p2', 'y_p3', 'y_p4']) for (const iv of IVT) {
    it(a + ' · ' + iv + ': ei kotitreeniä → testidata (= ilman jaksoa)', () => {
      expect(aja(pel(a, iv), ALKU)).toEqual(aja(pel(null, iv, { jaksofokus: undefined }), ALKU));
      expect(A.tmAiheenViitteet(a)).toEqual([]);
    });
  }
  it('testidata-polku: aiheen epäpäivinä (1–2 treeniä) valitaan testidatan treeni, ei aihetta', () => {
    const p = pel('y_h5', 'rakentaja', { tki_kehityskohde: 'syotto' }), pariton = aja(p, paiva(1)), ilman = aja(Object.assign({}, p, { jaksofokus: undefined }), paiva(1));
    expect(pariton).toEqual(ilman); expect(pariton.aiheesta).toBeUndefined();
  });
});

describe('6 · kaikki kutsupaikat antavat saman treenin samalla pelaajalla ja päivällä', () => {
  const KP = require('../lib/tm_kt_polku.js'), PH = require('../lib/tm_paivan_harjoite.js');
  for (const a of ['y_h1', 'y_h3', 'y_h9', 'y_p1']) for (const iv of IVT) for (const i of [0, 1, 2, 3, 7]) {
    it(a + ' · ' + iv + ' · pv ' + i, () => {
      const p = pel(a, iv), d = paiva(i);
      const kentta = aja(p, d, null, { jaksoEnsin: true });                    // Pelaaja_v7 Kenttä, vanha Tänään, muut kutsut (kaikki: PANKKI, pvm, seuraPankki|null, { jaksoEnsin: true })
      const master = H.valitsePaivanHarjoite(p, null, d);                      // Master Resepti (null pankki → moottorin PANKKI)
      const polku = KP.tmKtPolkuOmatoiminen(p, { valitse: H.valitsePaivanHarjoite, seuraPankki: null, tanaan: d });   // Kehitystyöpöytä Polku
      expect(master).toEqual(kentta);
      expect(polku && polku.nimi).toBe(kentta.nimi);
      expect(polku && polku.aiheesta).toBe(kentta.aiheesta === true);
    });
  }
  it('lähdetaso: kaikki neljä Pelaaja_v7:n kutsua antavat seuran pankin ja jaksoEnsin; Kehitystyöpöytä ja Master lataavat aiheen libin ennen moottoria', () => {
    const fs = require('fs'), path = require('path'), R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const P7 = R('TalentMaster_Pelaaja_v7.html'); expect(P7.match(/valitsePaivanHarjoite\(_pelaaja, window\.PANKKI, (?:tanaan|_paivaIso\(\)), window\._p7SeuraPankki \|\| null, \{ jaksoEnsin: true \}\)/g).length).toBe(4);
    for (const f of ['TalentMaster_Pelaaja_v7.html', 'TalentMaster_Master_v16.html', 'TalentMaster_Kehitystyopoyta.html']) { const s = R(f), i = s.indexOf('lib/tm_aiheen_treenit.js'), j = s.indexOf('harjoitelogiikka_v4.js'); expect(i, f).toBeGreaterThan(-1); expect(i, f).toBeLessThan(j); }
    expect(R('sw_pelaaja.js')).toContain('tm_aiheen_treenit.js');
  });
  it('valmentajalle lähde: tmPaivanHarjoiteNayta välittää aiheesta; pelaajan tulos ei sisällä lähdemerkintää', () => {
    const r = aja(pel('y_h1', 'rakentaja'), ALKU), n = PH.tmPaivanHarjoiteNayta(r, {});
    expect(n.aiheesta).toBe(true); expect(n.lahde).toBe('tm'); expect(PH.tmPaivanHarjoiteNayta(aja(pel('y_h6', 'rakentaja'), ALKU), {}).aiheesta).toBe(false);
  });
});

describe('7 · kasvupyrähdys (§25): Reaktiolähtö + laukaus maaliin', () => {
  const mitattu = (koodi) => ({ biologinenIka_viimeisin: { phv_tila_koodi: koodi } });
  const R = (iv, lisa) => aja(pel('y_h9', iv, lisa), ALKU);   // 1. päivä = Reaktiolähtö + laukaus maaliin
  const PERUS13 = 'Pallo 5 metriä eteen. Juokse palloon, kuljeta 15 metriä ja laukaise maaliin. Tee 6 kertaa.';
  const KEV = '4 toistoa 70% teholla.';
  it('PRE ja POST/AN: normaali ohje, ei kevennystä', () => { for (const k of ['PRE', 'POST', 'AN']) expect(R('rakentaja', mitattu(k)).ohje, k).toBe(PERUS13); });
  it('PH: kevennys ⚠️-merkillä (pankin phv-ohje, päätös tmKpPaatos n = v)', () => { expect(R('rakentaja', mitattu('PH')).ohje).toBe(PERUS13 + ' ⚠️ ' + KEV); });
  it('LAH (lähestyy): kevennys ilman ⚠️-merkkiä (taulun ankarampi ennen+nyt)', () => { expect(R('rakentaja', mitattu('LAH')).ohje).toBe(PERUS13 + ' ' + KEV); });
  it('tuntematon (ei mittausta, kasvuikäisten ikkunassa): varovaisin kuorma ilman kasvupyrähdystekstiä', () => {
    const o = R('rakentaja').ohje; expect(o).toBe(PERUS13 + ' ' + KEV); expect(o).not.toMatch(/⚠️|PHV|kasvupyrähd/i);
  });
  it('tuntematon ikkunan ulkopuolella (10-vuotias poika) ja 16–19-vuotias ilman mittausta: normaali ohje', () => {
    expect(R('leikkija', { sukupuoli: 'M' }).ohje).not.toContain(KEV); expect(R('showcase', { sukupuoli: 'M' }).ohje).not.toContain(KEV);   // pojat 12–15 v, tytöt 10–13 v (tm_phv_tila); sukupuoli puuttuu → varovaisin
  });
  it('päätös tulee tm_kasvupyrahdys.js:stä: treenin rivi taulussa (n=v) — jos taulu muuttuu, tämä testi kaatuu', () => {
    const KP = require('../lib/tm_kasvupyrahdys.js'), rivit = KP.tmKpEtsi('Reaktiolähtö + laukaus maaliin');
    expect(rivit.length).toBe(1); expect(['e', 'n', 'j'].map((v) => KP.tmKpPaatos(rivit[0], { e: 'PRE', n: 'PH', j: 'POST' }[v]))).toEqual(['k', 'v', 'k']);
  });
  it('muut aiheen treenit eivät saa kevennystä (kp vain Reaktiolähdöllä)', () => { for (const iv of IVT) expect(aja(pel('y_h9', iv, mitattu('PH')), paiva(2)).ohje).not.toContain(KEV); });
});
