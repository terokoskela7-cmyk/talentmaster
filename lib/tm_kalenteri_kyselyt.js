/* ════════════════════════════════════════════════════════════════════════
   tm_kalenteri_kyselyt.js — K35-1 · jaetut kalenterikyselyt (D192–D194; docs/KOKONAISKUVA_KAUSI_JAKSO_VIIKKO.md §2).
   PURE, toimii selaimessa JA Nodessa. Kopio functions/-kansioon tehdään siinä PR:ssä, joka ensimmäisenä käyttää tätä palvelimella (kaista Tero; pidetään identtisenä kuten tm_ryhmat.js). Riippuvuudet: tm_kalenteri_tyypit.js, tm_ryhmat.js.
   · TAUKO (D193, K35-6d D240): ainoa lähde on kalenteritapahtuma tyyppiä `seuran_tauko` TAI `joukkueen_vapaa` (rekisterin TAUKO_TYYPIT; aliakset tauko/loma kunnes data on tarkistettu). joukkueen_vapaa on aina joukkueeseen rajattu → koskee vain sitä joukkuetta.
     Ei env.tauot-syötettä, ei kausisuunnitelma.tauot-kenttää, ei kalenteri/tauot-kokoelmaa.
     tmKalTauot(tapahtumat, joukkueId?) → [{ nimi, a, b, alku, loppu }] · tmOnTauko(tapahtumat, pvm, joukkueId?) → { tauko, nimi?, alku?, loppu? }
     tmTaukopaivat(alku, loppu, tapahtumat, joukkueId?) → taukopäivien määrä välillä (molemmat päät mukana) — ikkunoiden pidennys, eskaloinnin 7 pv (D131).
     Tauko ilman joukkuetta koskee koko seuraa; joukkueelle rajattu tauko vain sitä joukkuetta.
   · SEURAAVA TAPAHTUMA: tmSeuraavaTapahtuma(tapahtumat, { joukkue?, ryhma?, pelaaja?, tyyppi?, nyt }) → { id, nimi, tyyppi, alkaa, paattyy, paikka, koko_paiva } | null
     käynnissä oleva lasketaan (paattyy ≥ nyt). Ei poistettuja, ei perutteja, ei taukoja. pelaaja → TM_RYHMAT.tmTapahtumaKuuluuPelaajalle (ryhmät ja poimitut mukana,
     henkilökunnan tapahtumat pois). tyyppi: avain tai lista (aliakset ratkaistaan). Käyttäjät: kehitystyöpöydän "Treenattiinko?", valmentajan Tänään (D142), pelaajan Viikko.
   Päivät Helsingin ajassa. Dual-export: module.exports || window.TM_KALENTERI_KYSELYT.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  function _lib(f, g) { try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require(f); } catch (e) { /* selain */ } return (root && root[g]) || {}; }
  function _TY() { return _lib('./tm_kalenteri_tyypit.js', 'TM_KALENTERI_TYYPIT'); }
  function _RY() { return _lib('./tm_ryhmat.js', 'TM_RYHMAT'); }
  function _JK() { try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./tm_joukkue.js'); } catch (e) { /* selain */ } return root || {}; }   // PR 1e-B1: tmTapahtumanJoukkueviitteet / tmTapahtumaOsuuJoukkueeseen / tmJoukkueenIka (lib/tm_joukkue.js)

  function _ms(x) {
    if (x == null || x === '') return null;
    if (typeof x === 'number') return isFinite(x) ? x : null;
    if (x instanceof Date) return isNaN(x.getTime()) ? null : x.getTime();
    if (typeof x.toMillis === 'function') { try { return x.toMillis(); } catch (e) { return null; } }
    if (typeof x.seconds === 'number') return x.seconds * 1000;
    if (typeof x === 'string') { var t = Date.parse(x.length === 10 ? x + 'T12:00:00' : x); return isNaN(t) ? null : t; }
    return null;
  }
  /* Tapahtuman alku/loppu: VP:n Timestamp TAI Masterin muoto (pvm 'YYYY-MM-DD' + alkaa/paattyy 'HH:MM', paikallista aikaa).
     Master antaa lisäksi _alkaaMs/_paattyyMs (alkuperäiset ajat) — ne voittavat, koska HH:MM-muodosta puuttuu monipäiväisen tapahtuman loppupäivä. */
  function _aika(e, kentta) {
    var tarkka = kentta === 'alkaa' ? e._alkaaMs : e._paattyyMs; if (typeof tarkka === 'number' && isFinite(tarkka)) return tarkka;
    var x = e[kentta];
    if (typeof x === 'string' && /^\d{1,2}:\d{2}$/.test(x) && typeof e.pvm === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.pvm)) { var t = Date.parse(e.pvm + 'T' + (x.length === 4 ? '0' + x : x) + ':00'); return isNaN(t) ? null : t; }
    if (kentta === 'alkaa' && (x == null || x === '')) return _ms(e.pvm);
    return _ms(x);
  }
  var _fmt = null;
  function _paiva(ms) { try { _fmt = _fmt || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Helsinki', year: 'numeric', month: '2-digit', day: '2-digit' }); return _fmt.format(new Date(ms)); } catch (e) { var d = new Date(ms), z = function (x) { return (x < 10 ? '0' : '') + x; }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); } }
  function _norm(x) { return String(x == null ? '' : x).trim().toLowerCase(); }
  function _avain(t) { var T = _TY(); return T.tmKalTyyppiAvain ? T.tmKalTyyppiAvain(t) : _norm(t); }
  function _onTauko(t) { var T = _TY(); return T.tmKalOnTauko ? T.tmKalOnTauko(t) : _avain(t) === 'seuran_tauko'; }
  function _joukkueet(ev) { return _JK().tmTapahtumanJoukkueviitteet(ev); }   // PR 1e-B1: tunniste (joukkue + joukkueet[]) ratkaisee; joukkue_nimi vain jos tunnistetta ei ole
  /* YKSI joukkueehto (Koti, Seuraava, Kalenteri): kuuluuko tapahtuma joukkueelle? joukkue = {id,nimi} | merkkijono | taulukko; ev.joukkue/joukkue_nimi/joukkueet[] voivat olla id tai nimi sekaisin. */
  /* PR 1f (Rules v3.86): YKSI muokkaus-/siirto-/poisto-oikeusfunktio (Master, siirto, poisto, tmPoistoEste). k = { uid, rooli (claim), johto, sa, joukkueet: kayttajat.joukkueet[] (tunnisteet) }.
     Valmentaja (rooli 'valmentaja') saa muokata oman joukkueensa harjoitusta/peliä luojasta riippumatta: tapahtuman `joukkue` on TUNNISTE ∈ k.joukkueet, ei usean joukkueen eikä ryhmätapahtuma. Nimeen ei nojata (nimi vaihtuu kauden vaihdossa). Peilaa Rules kalJoukkueMuokkaus. */
  var JOUKKUE_MUOKKAUS_TYYPIT = ['harjoitus', 'ottelu'];
  var POISTO_SYY = 'Et voi muokata tätä tapahtumaa. Pyydä muutosta tapahtuman luojalta tai seuran johdolta.';
  /* Master normalisoi tapahtuman (`joukkue` = NIMI, `_joukkueId` = tunniste). Tunniste: _joukkueId jos mukana, muuten joukkue-kenttä (tietokannan muoto). */
  function _jId(ev) { return ev._joukkueId !== undefined ? ev._joukkueId : ev.joukkue; }
  function _omat(k) { return Array.isArray(k.joukkueet) ? k.joukkueet : []; }
  /* PR 1f-2: aamutreeni = harjoitus poimituille pelaajille (kohde.tyyppi 'pelaajat', joukkue tyhjä); oikeus kentällä `vastuujoukkue` (tunniste). Vanhat ilman kenttää: vain luoja ja johto. Peilaa Rules kalAamuMuokkaus. */
  function _aamu(ev, k) { return _tyyppi(ev) === 'harjoitus' && !!ev.kohde && ev.kohde.tyyppi === 'pelaajat' && typeof ev.vastuujoukkue === 'string' && ev.vastuujoukkue !== '' && _omat(k).indexOf(ev.vastuujoukkue) >= 0; }
  function _tyyppi(ev) { return String(ev.tyyppi == null ? '' : ev.tyyppi).trim().toLowerCase(); }
  function _joukkueOikeus(ev, k) {
    if (JOUKKUE_MUOKKAUS_TYYPIT.indexOf(_tyyppi(ev)) < 0) return false;
    if ((Array.isArray(ev.joukkueet) ? ev.joukkueet.length : 0) > 1 || (ev.kohde && ev.kohde.tyyppi === 'ryhma')) return false;
    var id = _jId(ev); return typeof id === 'string' && id !== '' && _omat(k).indexOf(id) >= 0;
  }
  /* true = oikeus tulee VAIN joukkueen kautta (ei SA/johto/luoja) */
  function tmKalMuokkausJoukkueenKautta(ev, k) {
    k = k || {}; if (!ev || k.sa || k.johto || (ev.luoja_uid && k.uid && ev.luoja_uid === k.uid) || k.rooli !== 'valmentaja') return false;
    return _joukkueOikeus(ev, k) || _aamu(ev, k);
  }
  /* Tyypit joita muokkausikkunan valinnassa saa tarjota kun oikeus tulee vain joukkueen kautta (Rules hylkää muut): harjoitus/ottelu; aamutreeni vain harjoitus (tyyppi ei saa muuttua). null = ei rajausta. */
  function tmKalMuokkausTyypit(ev, k) { return !tmKalMuokkausJoukkueenKautta(ev, k) ? null : (_aamu(ev, k || {}) && !_joukkueOikeus(ev, k || {}) ? ['harjoitus'] : JOUKKUE_MUOKKAUS_TYYPIT.slice()); }
  function tmKalSaaMuokataTapahtumaa(ev, k) {
    k = k || {}; if (!ev) return false; if (k.sa || k.johto) return true;
    if (ev.luoja_uid && k.uid && ev.luoja_uid === k.uid) return true;
    return tmKalMuokkausJoukkueenKautta(ev, k);
  }
  /* K35-12 #4: poisto-oikeus → null = saa poistaa; muuten { syy } näytettäväksi (nappi piilotetaan etukäteen). */
  function tmPoistoEste(ev, k) { return tmKalSaaMuokataTapahtumaa(ev, k) ? null : { syy: POISTO_SYY }; }
  /* PR 1f: "Viimeksi muutti: Nimi · 4.1.2027". muokkaaja_nimi ja muokattu_pvm kirjoitetaan AINA yhdessä (Master + VP_v25: muokkaus, siirto, peruminen). Päivä vain muokattu_pvm:stä — `paivitetty` vaihtuu myös läsnäolosta, RPE:stä ja muista tallennuksista. Tyhjä jos nimeä ei ole. */
  function tmKalMuokkaajaRivi(ev, t) {
    if (!ev || !ev.muokkaaja_nimi) return ''; var p = ev.muokattu_pvm, d = p && typeof p.toDate === 'function' ? p.toDate() : (p ? new Date(p) : null);
    return t('Viimeksi muutti') + ': ' + ev.muokkaaja_nimi + (d && !isNaN(d.getTime()) ? ' · ' + d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear() : '');
  }
  function tmTapahtumaJoukkueelle(ev, joukkue) { return _JK().tmTapahtumaOsuuJoukkueeseen(ev, joukkue); }

  function tmKalTauot(tapahtumat, joukkueId) {
    var j = joukkueId != null ? _norm(joukkueId) : null;
    return (Array.isArray(tapahtumat) ? tapahtumat : []).filter(function (e) {
      if (!e || e.poistettu === true || !_onTauko(e.tyyppi)) return false;
      var jj = _joukkueet(e); return !jj.length || (j != null && tmTapahtumaJoukkueelle(e, joukkueId));
    }).map(function (e) {
      var a = _aika(e, 'alkaa'), b = e.paattyy != null && e.paattyy !== '' ? _aika(e, 'paattyy') : a;
      if (a == null) return null; if (b == null || b < a) b = a;
      return { nimi: e.nimi || null, a: a, b: b, alku: _paiva(a), loppu: _paiva(b) };
    }).filter(Boolean).sort(function (x, y) { return x.a - y.a; });
  }
  function tmOnTauko(tapahtumat, pvm, joukkueId) {
    var ms = _ms(pvm); if (ms == null) return { tauko: false };
    var p = _paiva(ms), L = tmKalTauot(tapahtumat, joukkueId);
    for (var i = 0; i < L.length; i++) if (L[i].alku <= p && p <= L[i].loppu) return { tauko: true, nimi: L[i].nimi, alku: L[i].alku, loppu: L[i].loppu };
    return { tauko: false };
  }
  function tmTaukopaivat(alku, loppu, tapahtumat, joukkueId) {
    var a = _ms(alku), b = _ms(loppu); if (a == null || b == null || b < a) return 0;
    var L = tmKalTauot(tapahtumat, joukkueId); if (!L.length) return 0;
    var n = 0, nahty = {}, DAY = 86400000;
    for (var t = a, k = 0; k < 800; t += DAY, k++) {
      var p = _paiva(t); if (p > _paiva(b)) break;
      if (nahty[p]) continue; nahty[p] = 1;
      for (var i = 0; i < L.length; i++) if (L[i].alku <= p && p <= L[i].loppu) { n++; break; }
    }
    return n;
  }

  function tmSeuraavaTapahtuma(tapahtumat, opts) {
    opts = opts || {};
    var nyt = _ms(opts.nyt); if (nyt == null) nyt = Date.now();
    var tyypit = opts.tyyppi == null ? null : (Array.isArray(opts.tyyppi) ? opts.tyyppi : [opts.tyyppi]).map(_avain);
    var j = opts.joukkue != null ? opts.joukkue : null, r = opts.ryhma != null ? String(opts.ryhma) : null, pel = opts.pelaaja || null, RY = _RY();
    var paras = null;
    (Array.isArray(tapahtumat) ? tapahtumat : []).forEach(function (e) {
      if (!e || e.poistettu === true || e.tila === 'peruttu') return;
      var t = _avain(e.tyyppi); if (_onTauko(t)) return;
      if (tyypit && tyypit.indexOf(t) < 0) return;
      var a = _aika(e, 'alkaa'); if (a == null) return;
      var b = _aika(e, 'paattyy'); if (b == null || b < a) b = a;
      if (b < nyt) return;
      if (pel) { if (!RY.tmTapahtumaKuuluuPelaajalle || !RY.tmTapahtumaKuuluuPelaajalle(e, pel)) return; }
      if (j != null && !tmTapahtumaJoukkueelle(e, j)) return;
      if (r != null && !(e.kohde && String(e.kohde.ryhma_id) === r)) return;
      if (!paras || a < paras.alkaa) paras = { id: e.id != null ? e.id : null, nimi: e.nimi || '', tyyppi: t, alkaa: a, paattyy: b, paikka: e.paikka || null, koko_paiva: !!e.koko_paiva };
    });
    return paras;
  }

  var API = { tmKalTauot: tmKalTauot, tmOnTauko: tmOnTauko, tmTaukopaivat: tmTaukopaivat, tmSeuraavaTapahtuma: tmSeuraavaTapahtuma, tmTapahtumaJoukkueelle: tmTapahtumaJoukkueelle, tmPoistoEste: tmPoistoEste, tmKalSaaMuokataTapahtumaa: tmKalSaaMuokataTapahtumaa, tmKalMuokkausJoukkueenKautta: tmKalMuokkausJoukkueenKautta, tmKalMuokkausTyypit: tmKalMuokkausTyypit, tmKalMuokkaajaRivi: tmKalMuokkaajaRivi, JOUKKUE_MUOKKAUS_TYYPIT: JOUKKUE_MUOKKAUS_TYYPIT, POISTO_SYY: POISTO_SYY };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) root.TM_KALENTERI_KYSELYT = API;
})(typeof window !== 'undefined' ? window : null);
