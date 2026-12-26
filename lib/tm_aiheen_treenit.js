/* ════════════════════════════════════════════════════════════════════════
   tm_aiheen_treenit.js — PÄIVÄN TREENI JAKSON AIHEESTA (PM 25.12.2026, CODE_BRIEF_PELAAJA_AIHEEN_TREENIT; Teron päätökset: päivän treeni tulee jakson aiheesta, ei uusia harjoitteita, 1v1-puolustaminen = 1v1-peli kaverin kanssa).
   PURE (ei DOM:ia, ei Firebasea). Dual-export: module.exports || window.TM_AIHEEN_TREENIT.
   Valintajärjestys harjoitelogiikka_v4.js:n valitsePaivanHarjoite:ssa: (1) seuran kotiharjoite samalla konseptilla · (2) TÄMÄ: TalentMasterin treeni jakson aiheelle · (3) testidata (seuran kehityskohde → TKI → SM → H-H → oletus).
   Tämä lib VIITTAA pankin harjoitteisiin ({p: pankki, k/nimi}) eikä kopioi niiden tekstejä; harjoitelogiikka_v4 selvittää viitteet pankeistaan (PANKKI.T/D/S, T_KOHDE_PANKKI, HARJOITEPANKKI). Vain ne tekstit, joita pankissa ei ole pelaajan ikävaiheelle, ovat tässä (PM:n sanasta sanaan -tekstit).
   · tmAiheenViitteet(avain)            → viitelista | []  (aiheet: y_h0…y_h5, y_h9, y_p1)
   · tmAiheenJakso(jf, tanaanIso)       → { paiva } | null   jakso KÄYNNISSÄ tänään: sama sääntö kuin Tänään-näkymä (tm_tanaan_kentta tmTanaanTila: ei 'valittavana', ei umpeutunut) + ei tuleva (ennen alkua → null) + alku ja kesto tiedossa. paiva = päivää jakson alusta (0 = ensimmäinen päivä)
   · tmAiheenValinta(n, paiva, paivaInd) → indeksi | null   n = aiheen treenien määrä (ikävaiheen jälkeen): ≥3 → paivaInd (kutsujan nykyinen päiväindeksi); 1–2 → joka toinen päivä (jakson 1. päivä on aiheen päivä), 2 treeniä vuorottelevat; muina päivinä null (= kohta 3)
   §7.22: ei tasoja, ei vertailua; pelaajalle ei lähdettä.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var DAY = 86400000;
  /* Aihe → treeniviitteet. p: 'T' PANKKI.T[k] vk1–vk4 (vk: rajaus) · 'D'/'S' PANKKI.D[k] / PANKKI.S[k] (nimi) · 'TK' T_KOHDE_PANKKI[k] (nimi) · 'HP' HARJOITEPANKKI-ketjujen S-rivi (nimi) · 'OMA' tämän libin oma teksti (id).
     teksti (PM, erä 113): pelaajalle näkyvä ohje ikävaiheittain (leikkija | rakentaja | showcase) — VOITTAA aina pankin tekstin (pankin tekstejä ei muuteta). nayta: pelaajalle näkyvä nimi (pankin nimi ei näy). ei_cue: ei cue- eikä tarina-tekstiä (pankin nykyiset eivät sovi pelaajalle). kevyt: kuorman kevennys, käytetään ohjeen TILALLA kun tm_kasvupyrahdys päättää 'v'. kp: kasvupyrähdyspäätös tm_kasvupyrahdys.js:stä (nimi taulussa). */
  var AIHEET = {
    y_h0: [{ p: 'D', k: 'pig', nimi: 'Katso ennen — seinäpallo', nayta: 'Katso ennen: seinäpallo', ei_cue: true, teksti: { leikkija: 'Syötä pallo seinään. Katso ympärillesi ja sano yksi asia, jonka näet, ennen kuin pallo tulee takaisin. Ota sitten pallo. Tee 3 minuuttia.', rakentaja: 'Syötä seinään. Katso ylös ja sano yksi asia, jonka näet, ennen kuin otat pallon. Tee 3 × 2 minuuttia. Vaikeampi: sano kolme asiaa.', showcase: 'Syötä seinään. Katso ylös ja sano yksi asia, jonka näet, ennen kuin otat pallon. Tee 3 × 2 minuuttia. Vaikeampi: sano kolme asiaa.' } },
           { p: 'D', k: 'pig', nimi: 'Skannausrutiini — katso ensin', nayta: 'Katso ensin: seinäsyöttö', ei_cue: true, teksti: { leikkija: 'Syötä palloa seinään 2 minuuttia. Katso nopeasti taaksesi ennen jokaista vastaanottoa ja sano ääneen, mitä näit.', rakentaja: 'Syötä seinään 3 × 2 minuuttia. Katso ylös ja sano kolme asiaa, jotka näet, ennen kuin otat pallon. Nopeuta sarjan aikana.', showcase: 'Syötä seinään 3 × 2 minuuttia. Katso ylös ja sano kolme asiaa, jotka näet, ennen kuin otat pallon. Nopeuta sarjan aikana.' } },
           { p: 'S', k: 'diag', nimi: 'Katso & nimeä — seinäpallo', nayta: 'Katso ja nimeä: seinäpallo', ei_cue: true, teksti: { leikkija: 'Syötä pallo seinään. Sano kolme asiaa, jotka näet, ennen kuin pallo tulee takaisin. Tee 5 minuuttia.', rakentaja: 'Syötä seinään 5 minuuttia. Katso ylös ja sano kolme asiaa ennen jokaista vastaanottoa. Nopeuta vähitellen.', showcase: 'Syötä seinään 5 minuuttia. Katso ylös ja sano kolme asiaa ennen jokaista vastaanottoa. Nopeuta vähitellen.' } }],
    y_h1: [{ p: 'T', k: 'kaka' }],
    y_h2: [{ p: 'T', k: 'beckham' }],
    y_h3: [{ p: 'T', k: 'affelay' }, { p: 'TK', k: 'nopeus', nimi: 'Kiihdytys pallon kanssa' }],
    y_h4: [{ p: 'T', k: 'ronaldo' }],
    y_h5: [{ p: 'T', k: 'kaka', vk: [3] }],
    y_h9: [{ p: 'S', k: 'sbl', nimi: 'Reaktiolähtö + laukaus maaliin', nayta: 'Reaktiolähtö ja laukaus', kesto: '15 min', kp: true, ei_cue: true, teksti: { leikkija: 'Kaveri huutaa. Juokse pallolle, kuljeta ja laukaise maaliin! Tee 5 kertaa. Tähtää kulmiin!', rakentaja: 'Pallo 5 metriä eteen. Juokse pallolle, kuljeta 15 metriä ja laukaise maaliin. Tee 6 kertaa.', showcase: 'Pallo 5 metriä eteen. Juokse pallolle, kuljeta 15 metriä ja laukaise maaliin. Tee 6 kertaa.' },
             kevyt: { leikkija: 'Juokse pallolle rennosti, kuljeta ja laukaise maaliin. Tee 4 kertaa.', rakentaja: 'Pallo 5 metriä eteen. Juokse pallolle rennosti, kuljeta 15 metriä ja laukaise maaliin. Tee 4 kertaa.', showcase: 'Pallo 5 metriä eteen. Juokse pallolle rennosti, kuljeta 15 metriä ja laukaise maaliin. Tee 4 kertaa.' } },
           { p: 'HP', nimi: 'Kiertoketjun kehitys — laukaus + tarkkuusharjoite', nayta: 'Laukaus ja tarkkuus', kesto: '20 min', ei_cue: true, teksti: { leikkija: 'Kuljeta ja laukaise maaliin tai merkkiin. Tee 5 kertaa kummallakin jalalla. Montako osui?', rakentaja: 'Kuljeta 15 metriä ja laukaise maaliin tai merkkiin. Tee 5 kertaa kummallakin jalalla. Paina mieleen, mihin pallo osui. Syötä sitten, liiku ja ota pallo vastaan: 3 × 2 minuuttia.', showcase: 'Kuljeta 15 metriä ja laukaise maaliin tai merkkiin. Tee 5 kertaa kummallakin jalalla. Paina mieleen, mihin pallo osui. Syötä sitten, liiku ja ota pallo vastaan: 3 × 2 minuuttia.' } }],
    y_p1: [{ p: 'OMA', id: '1v1', nimi: '1v1-peli', nayta: '1v1-peli', kesto: '10 min', ei_cue: true, teksti: { leikkija: 'Kaveri yrittää päästä pallon kanssa ohitsesi. Pysy edessä 6 sekuntia, niin saat pisteen. Saitko pallon? Toinen piste! Vaihtakaa osia.', rakentaja: 'Kaveri yrittää päästä pallon kanssa ohitsesi. Pysy edessä 6 sekuntia, niin saat pisteen. Riistosta saat toisen. Vaihtakaa osia ja pelatkaa 10 minuuttia.', showcase: 'Kaveri yrittää päästä pallon kanssa ohitsesi. Pysy edessä 6 sekuntia, niin saat pisteen. Riistosta saat toisen. Vaihtakaa osia ja pelatkaa 10 minuuttia.' } }]
  };
  function tmAiheenViitteet(avain) { return Object.prototype.hasOwnProperty.call(AIHEET, avain) ? AIHEET[avain].map(function (v) { return Object.assign({}, v); }) : []; }

  function _num(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : null; }
  function _isoPaiva(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function _alku(jf) {   // sama kuin tm_tanaan_kentta _alkuIso: jakson alkupäivä paikallisena päivänä
    if (jf && typeof jf.alku === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(jf.alku)) return jf.alku;
    var d = jf && jf.alkoi ? new Date(jf.alkoi) : null; return d && !isNaN(d.getTime()) ? _isoPaiva(d) : null;
  }
  function tmAiheenJakso(jf, tanaan) {
    if (!jf || typeof jf !== 'object' || !jf.konsepti_avain || !AIHEET[jf.konsepti_avain] || jf.tila === 'valittavana' || !tanaan) return null;
    var t = _num(tanaan); if (t == null) return null;
    var kesto = Number(jf.kesto_vk) > 0 ? Number(jf.kesto_vk) : null, alku = _alku(jf), a = alku ? _num(alku) : null;
    if (a == null || !kesto) return null;                      // alku tai kesto puuttuu: "käynnissä tänään" ei ole todennettavissa → kohta 3 (nykyinen tulos)
    var ero = t - a;
    if (ero < 0) return null;                                  // tuleva jakso → kohta 3
    if (ero >= kesto * 7) return null;                         // päättynyt → kohta 3
    return { paiva: ero };
  }
  function tmAiheenValinta(n, paiva, paivaInd) {
    n = Number(n) || 0; if (n < 1) return null;
    if (n >= 3) return Math.max(0, Math.min(n - 1, Number(paivaInd) || 0));
    var p = Number(paiva) || 0; if (p % 2 !== 0) return null;  // joka toinen päivä; jakson ensimmäinen päivä (0) on aiheen päivä
    return n === 1 ? 0 : Math.floor(p / 2) % 2;
  }
  var API = { tmAiheenViitteet: tmAiheenViitteet, tmAiheenJakso: tmAiheenJakso, tmAiheenValinta: tmAiheenValinta, AIHEET_AVAIMET: Object.keys(AIHEET) };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) root.TM_AIHEEN_TREENIT = API;
})(typeof window !== 'undefined' ? window : this);
