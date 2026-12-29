/* ════════════════════════════════════════════════════════════════════════
   tm_kirjaus_tyypit.js — pelaajan omatoimisen kirjauksen tyyppi selkokielelle valmentajalle (Master Viestit/Inbox + Pulssi).
   YKSI TOTUUS: pelaaja kirjaa `kirjaukset/{pvm}.tyyppi` = 'D' | 'S' | 'T' | 'joukkue' | 'vapaa' (Pelaaja_v7 _tallennaKirjaus) — kirjain EI koskaan
   saa näkyä sellaisenaan. Vapaassa kirjauksessa laji on `konteksti` (pihapeli, kaveri, keho, pallo, muu); vanhoissa tapahtumissa laji oli `tyyppi`.
   · tmKirjausOtsikko(e, o) → kortin otsikko (tuntematon koodi → "Kirjasi treenin")
   · tmKirjausAlarivi(e, o) → harjoitteen nimi (`harjoite_nimi`, ≤ 80 merkkiä) tai vapaan liikkeen laji; null jos ei lisätietoa
   · tmKirjausRivi(e, o)    → "Otsikko · alarivi" yhteen riviin (Pulssi)
   Teksti kulkee o.t(fi):n läpi (masterT); ilman sitä fi. Palautetut merkkijonot EIVÄT ole HTML-escapattuja (kutsuja escapaa).
   Dual-export: module.exports || window.TM_KIRJAUS_TYYPIT.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var TYYPIT = { D: 'Päivän harjoitus', S: 'Kohdennettu kehitys', T: 'Pallo joka päivä', joukkue: 'Joukkueharjoitus', vapaa: 'Omatoiminen treeni', individual: 'Omatoimi', team: 'Joukkueharjoitus' };
  var LAJIT = { pihapeli: 'Pihapeli', uinti: 'Uintia', pyora: 'Pyöräily', pallo: 'Palloleikki', metsa: 'Metsässä', muu: 'Muu liike', kaveri: 'Kaverin kanssa', keho: 'Oma keho' };
  var OLETUS = 'Kirjasi treenin';
  var MAX_NIMI = 80;
  function _t(o, fi) { return (o && typeof o.t === 'function') ? o.t(fi) : fi; }
  function _has(m, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(m, k); }
  function _nimi(s) { return (typeof s === 'string' && s.trim()) ? s.trim().slice(0, MAX_NIMI) : null; }
  /* Harjoitteen nimi: saman päivän sessiot[]:sta kirjauksen tyyppiä vastaava (päivädokin ylätaso on viimeisin kirjaus), muuten ylätason kenttä. */
  function tmKirjausHarjoiteNimi(e) {
    if (!e) return null;
    var ss = Array.isArray(e.sessiot) ? e.sessiot : [];
    for (var i = 0; i < ss.length; i++) if (ss[i] && ss[i].tyyppi === e.tyyppi && _nimi(ss[i].harjoite_nimi)) return _nimi(ss[i].harjoite_nimi);
    return _nimi(e.harjoite_nimi);
  }
  /* E1: uusi päivädokumentti (ei ylätason merkintää, `sessiot`-lista) → muu liikunta lajin nimellä / lepopäivä. Vanhat dokumentit kulkevat ennallaan. */
  var MUU = { pallottelu: 'Pallottelu', pihapelit: 'Pihapelit', toinen_laji: 'Toinen laji', juoksu_pyora: 'Juoksu tai pyöräily', lihaskunto: 'Lihaskunto' };
  function _paiva(e) {   // päiväluokitus kaikille dokumenteille, joilla on sessiot-lista
    var H = (typeof require === 'function' && typeof module !== 'undefined' && module.exports) ? require('./tm_harjoituskertyma.js') : (root && root.TM_HARJOITUSKERTYMA);
    return H && H.tmKirjausPaiva && e && Array.isArray(e.sessiot) ? H.tmKirjausPaiva(e) : null;
  }
  function _muuNimet(p, o) { return p.muu.map(function (m) { return m.laji === 'toinen_laji' && m.laji_teksti ? m.laji_teksti : _t(o, _has(MUU, m.laji) ? MUU[m.laji] : 'Muu liikunta'); }).filter(function (x, i, a) { return a.indexOf(x) === i; }); }
  function tmKirjausOtsikko(e, o) {
    var p = _paiva(e);
    if (p && p.tila === 'lepo' && (p.uusi || p.onMuuSessio)) return _t(o, 'Lepopäivä');
    if (p && p.uusi && p.tila === 'treeni' && p.muu.length && p.vainMuuta) return _t(o, 'Muu liikunta');
    var k = e && e.tyyppi;
    if (_has(TYYPIT, k)) return _t(o, TYYPIT[k]);
    if (_has(LAJIT, k)) return _t(o, LAJIT[k]);   // vanha tapahtuma: laji tyyppinä
    return _t(o, OLETUS);
  }
  function tmKirjausAlarivi(e, o) {
    if (!e) return null;
    var p = _paiva(e);
    if (p && p.uusi && p.tila === 'treeni' && p.muu.length && p.vainMuuta) return _muuNimet(p, o).join(', ');
    var muut = p && p.muu.length ? _t(o, 'Muu liikunta') + ': ' + _muuNimet(p, o).join(', ') : null;   // treeni + muu liikunta samana päivänä: otsikko ennallaan, lajit alariville
    function _liita(x) { return muut ? (x ? x + ' · ' + muut : muut) : x; }
    var nimi = tmKirjausHarjoiteNimi(e);
    if (nimi) return _liita(nimi);
    var k = e.tyyppi;
    if ((k === 'vapaa' || k === 'T') && _has(LAJIT, e.konteksti)) return _liita(_t(o, LAJIT[e.konteksti]));
    return _liita(null);
  }
  function tmKirjausRivi(e, o) {
    var a = tmKirjausAlarivi(e, o), t = tmKirjausOtsikko(e, o);
    return a && a !== t ? t + ' · ' + a : t;
  }
  var API = { tmKirjausOtsikko: tmKirjausOtsikko, tmKirjausAlarivi: tmKirjausAlarivi, tmKirjausRivi: tmKirjausRivi, tmKirjausHarjoiteNimi: tmKirjausHarjoiteNimi, TYYPIT: TYYPIT, LAJIT: LAJIT, MAX_NIMI: MAX_NIMI };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TM_KIRJAUS_TYYPIT = API;
})(typeof window !== 'undefined' ? window : this);
