/* ════════════════════════════════════════════════════════════════════════
   tm_jaksokooste.js — Vaihe 6: jakson sulku (meso-sykli) PURE-ydin.
   GENEERINEN jaksosyklimoottori (§8): teknis_taktinen ensimmäisenä ilmentymänä,
   domeeniagnostinen (fyysinen/psyykkinen myöhemmin). Laskee jakson PROSESSIN (§0):
   teemaharjoitukset (4d treeniteema) + läsnäolo (K2) + kalibraation (itse vs aikuis).
   Vaikutus = PEHMEÄ (§28: hidas kehitys = normaali); delta VAIN aidosta mittauksesta (§29).
   PURE (EI Firestore/DOM). Dual-export: module.exports (Vitest) || window.TM_JAKSOKOOSTE.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var DOMEENI_OLETUS = 'teknis_taktinen';   // §8: geneerinen moottori; muut domeenit → sama koodi, eri tagi

  function _valilla(pvm, alku, loppu) {
    if (!pvm) return false;
    var p = String(pvm).slice(0, 10);
    if (alku && p < String(alku).slice(0, 10)) return false;
    if (loppu && p > String(loppu).slice(0, 10)) return false;
    return true;
  }

  /* YKSI yhteinen osumafunktio (PR 1b): kuuluuko harjoituksen treeniteema pelaajan jaksoon `avain`?
     Joukkuejakson avain (esim. p13_tammi) ja pelaajan jakson avain (y_h2) ovat eri avaimia, joten osuma on joko
     · treeniteema.avain === avain (vanhat tapahtumat, ennallaan) TAI
     · treeniteema.konseptit sisältää avaimen (Täytä viikko kirjoittaa teemarivin konseptit).
     Käytössä: tmJaksonHarjoitukset, tmTtKate (VP teemakate), Masterin _msSessiot, VP:n _vpSulkuSessiot, Kehitystyöpöydän _ktSessiot. */
  function tmTreeniteemaOsuu(tt, avain) {
    if (!tt || avain == null || avain === '') return false;
    if (tt.avain != null && tt.avain === avain) return true;
    return Array.isArray(tt.konseptit) && tt.konseptit.indexOf(avain) >= 0;
  }

  /* SISÄLTÖAVAIN (PR 1b): minkä KONSEPTIN sisältö (pelitilanne, cue, harjoite) harjoituksen teemasta haetaan.
     Täytä viikko kirjoittaa avain = teemarivin tunniste (esim. p13_tammi), joka ei ole konsepti → konseptit[0].
     Ilman konsepteja ja lähde 'jakso' → null (ei arvausta, tunnistetta ei koskaan käytetä konseptiavaimena).
     Vanha tapahtuma (avain = konsepti, ei konseptit-kenttää) → avain ennallaan. Käyttäjät: Masterin ja VP:n harjoituskortti, VP:n viikon esitäyttö. */
  function tmTreeniteemaSisaltoAvain(tt) {
    if (!tt) return null;
    if (Array.isArray(tt.konseptit) && tt.konseptit.length) return tt.konseptit[0];
    return tt.lahde === 'jakso' ? null : (tt.avain || null);
  }
  /* VP:n pelaajan viikon esitäyttö: mikä pelaajan tavoite (jaksofokus A/B/C) vastaa harjoituksen teemaa → { tavoite|null, konsepti_avain }.
     Osuma = tmTreeniteemaOsuu (avain TAI konseptit). konsepti_avain on aina konsepti tai null — ei teemarivin tunnistetta. */
  function tmTeemaTavoitteelle(tt, tavoitteet) {
    var m = null; (tavoitteet || []).some(function (t) { if (t && tmTreeniteemaOsuu(tt, t.avain)) { m = t; return true; } return false; });
    return { tavoite: m, konsepti_avain: m ? m.avain : tmTreeniteemaSisaltoAvain(tt) };
  }

  // Jakson prosessi: montako teemaharjoitusta (tmTreeniteemaOsuu: avain tai konseptit) osui jaksoväliin
  // JA oliko pelaaja läsnä. tapahtumat: [{treeniteema:{avain,pelaajat_id}, pvm, pelaajat_id, lasnaolo:{pid:tila}}].
  // pelaajaId annettu → tapahtuman on koskettava pelaajaa (tyhjä pelaajat_id = koko joukkue). läsnä = paikalla|myohassa.
  // → { harjoituksia, lasnaolo: { paikalla, yhteensa, tiedossa } }. 0-harjoitusta = jakso ei toteutunut treeneissä (§0).
  function tmJaksonHarjoitukset(tapahtumat, konseptiAvain, alkoi, loppu, pelaajaId) {
    var harjoituksia = 0, paikalla = 0, tiedossa = 0;
    (tapahtumat || []).forEach(function (t) {
      var tt = t && t.treeniteema;
      var osuu = tt ? tmTreeniteemaOsuu(tt, konseptiAvain) : (t && t.avain != null && t.avain === konseptiAvain);   // vanha litteä muoto {avain} säilyy
      if (!osuu) return;
      if (!_valilla(t.pvm, alkoi, loppu)) return;
      if (pelaajaId) {
        var pid = t.pelaajat_id || (tt && tt.pelaajat_id) || [];
        if (pid.length && pid.indexOf(pelaajaId) < 0) return;   // kohdistettu muille → ei tälle pelaajalle
      }
      harjoituksia++;
      if (pelaajaId && t.lasnaolo && Object.prototype.hasOwnProperty.call(t.lasnaolo, pelaajaId)) {
        tiedossa++;
        var s = t.lasnaolo[pelaajaId];
        if (s === 'paikalla' || s === 'myohassa') paikalla++;
      }
    });
    return { harjoituksia: harjoituksia, lasnaolo: { paikalla: paikalla, yhteensa: harjoituksia, tiedossa: tiedossa } };
  }

  // Kalibraatio = |itsearvio − aikuisarvio| (itsetuntemussignaali §37). null jos jompikumpi puuttuu.
  function tmKalibraatio(itse, aikuis) {
    if (typeof itse !== 'number' || typeof aikuis !== 'number') return null;
    return Math.abs(itse - aikuis);
  }

  // Delta VAIN aidosta mittauksesta (§29): ennen+jalkeen numeroita JA onMittaus tosi → {ennen,jalkeen,muutos}. Muuten null.
  // Käänteinen (pienempi=parempi, esim. TKI-aika) → muutos negatiivinen = parani.
  function tmJaksoDelta(ennen, jalkeen, onMittaus) {
    if (!onMittaus || typeof ennen !== 'number' || typeof jalkeen !== 'number') return null;
    return { ennen: ennen, jalkeen: jalkeen, muutos: Math.round((jalkeen - ennen) * 100) / 100 };
  }

  // Rakenna historia-entry (append jaksofokus_historia[], §26 pikakenttä-array). aikaISO pakollinen (ei serverTimestamp arrayssa).
  function tmHistoriaEntry(o) {
    o = o || {};
    var rivi = {
      domeeni: o.domeeni || DOMEENI_OLETUS,
      konsepti_avain: o.konsepti_avain || null,
      konsepti_nimi: o.konsepti_nimi || null,
      alkoi: o.alkoi || null,
      paattyi: o.paattyi || null,
      harjoituksia: o.harjoituksia || 0,
      lasnaolo: o.lasnaolo || null,
      arvio_ennen: (o.arvio_ennen != null ? o.arvio_ennen : null),
      arvio_jalkeen: (o.arvio_jalkeen != null ? o.arvio_jalkeen : null),
      arvio_itse: (o.arvio_itse != null ? o.arvio_itse : null),
      arvio_valmentaja: (o.arvio_valmentaja != null ? o.arvio_valmentaja : null),
      arvio_vp: (o.arvio_vp != null ? o.arvio_vp : null),
      arvioija_rooli: o.arvioija_rooli || null,   // Vaihe 7 (§4): 'vp'|'valmentaja'|'talenttivalmentaja'|'fysiikkavalmentaja'|'fysioterapeutti' — analytiikkaa varten
      kalibraatio_ero: (o.kalibraatio_ero != null ? o.kalibraatio_ero : null),
      delta_mitattu: o.delta_mitattu || null,
      ohjelma: o.ohjelma || null,   // Vaihe 7 (§2c): kopioi fyysisen jakson ohjelma-objekti → annos–vaste-rivi (AI-analyysin datasetti)
      media: Array.isArray(o.media) ? o.media : [],
      tulos: o.tulos || null,
      lahde_seuraava: o.lahde_seuraava || null,
      suljettu: o.suljettu || null   // ISO
    };
    /* B2c: viikkohavaintojen historia (jaksofokus.osa_havainnot_vk.<konsepti>.<koodi>.<vvvv-Www>.<uid> = {arvo, pvm, rooli, lause?}) kopioidaan jakson historiariville; kenttä vain kun dataa on (vanhat rivit ennallaan) */
    if (o.havainnot_vk && typeof o.havainnot_vk === 'object' && Object.keys(o.havainnot_vk).length) rivi.havainnot_vk = o.havainnot_vk;
    return rivi;
  }

  // ── R6.0b: jaksofokuksen VAIHTO — arkistoi edellinen jakso ENNEN ylikirjoitusta, säilytä alkupäivä jos jakso on sama ───────────────
  // "Onko jakso": jaksofokus-objektissa on jokin tunniste (konsepti_avain | konsepti_nimi | ohjelma).
  function _onJakso(jf) { return !!(jf && typeof jf === 'object' && (jf.konsepti_avain || jf.konsepti_nimi || jf.ohjelma)); }
  // Jakson identiteetti: konsepti_avain; PUUTTUESSA (fyysinen polku) ohjelman tunniste: ohjelma_id (kirjasto) tai ohjelma.tyyppi.
  function tmJaksonAvain(jf) {
    if (!_onJakso(jf)) return null;
    if (jf.konsepti_avain) return String(jf.konsepti_avain);
    var o = jf.ohjelma;
    if (o && typeof o === 'object') { if (o.ohjelma_id) return 'ohjelma:' + o.ohjelma_id; if (o.tyyppi) return 'ohjelma:' + o.tyyppi; }
    return null;
  }
  // SAMA JAKSO ⇔ molemmat jaksoja, sama domeeni (oletus teknis_taktinen) JA sama jakson avain (ei-null). Avain puuttuu → EI sama
  // (turvallinen: edellinen arkistoidaan, mitään ei katoa).
  function tmSamaJakso(vanha, uusi) {
    if (!_onJakso(vanha) || !_onJakso(uusi)) return false;
    if ((vanha.domeeni || DOMEENI_OLETUS) !== (uusi.domeeni || DOMEENI_OLETUS)) return false;
    var a = tmJaksonAvain(vanha), b = tmJaksonAvain(uusi);
    return a != null && a === b;
  }
  /**
   * tmJaksonVaihto(vanhaJf, uusiJf, nytISO) → { jaksofokus, arkisto, sama }
   *  · sama jakso → jaksofokus = vanha ⊕ uusi (uusi voittaa kentissä, kuten aiempi merge-kirjoitus), alkoi = VANHA alkoi (säilyy); arkisto = null
   *  · eri jakso  → jaksofokus = uusi (korvaa kokonaan; edellisen jakson jäänteet eivät vuoda); arkisto = rivi edellisestä jaksosta
   *    (alkoi = vanha alkoi, paattyi/suljettu = nytISO, ohjelma kopioidaan, tulos null, sulkutapa 'korvattu' — ei arvioita → erottuu oikeasta sulusta)
   *  · ei edellistä jaksoa → arkisto = null
   * Aikaleimat ISO-merkkijonoja (EI serverTimestamp() taulukossa, §7.6). PURE.
   */
  function tmJaksonVaihto(vanha, uusi, nytISO) {
    uusi = uusi || {};
    if (tmSamaJakso(vanha, uusi)) {
      var yhdistetty = Object.assign({}, vanha, uusi);
      if (vanha.alkoi) yhdistetty.alkoi = vanha.alkoi;
      return { jaksofokus: yhdistetty, arkisto: null, sama: true };
    }
    var arkisto = null;
    if (_onJakso(vanha)) {
      arkisto = tmHistoriaEntry({
        domeeni: vanha.domeeni || DOMEENI_OLETUS, konsepti_avain: vanha.konsepti_avain, konsepti_nimi: vanha.konsepti_nimi,
        alkoi: vanha.alkoi, paattyi: nytISO, ohjelma: vanha.ohjelma || null, tulos: null, havainnot_vk: vanha.osa_havainnot_vk,
        lahde_seuraava: uusi.lahde || null, suljettu: nytISO
      });
      arkisto.sulkutapa = 'korvattu';
    }
    return { jaksofokus: uusi, arkisto: arkisto, sama: false };
  }

  var API = {
    DOMEENI_OLETUS: DOMEENI_OLETUS,
    tmTreeniteemaOsuu: tmTreeniteemaOsuu, tmTreeniteemaSisaltoAvain: tmTreeniteemaSisaltoAvain, tmTeemaTavoitteelle: tmTeemaTavoitteelle,
    tmJaksonHarjoitukset: tmJaksonHarjoitukset,
    tmKalibraatio: tmKalibraatio,
    tmJaksoDelta: tmJaksoDelta,
    tmHistoriaEntry: tmHistoriaEntry,
    tmJaksonAvain: tmJaksonAvain,
    tmSamaJakso: tmSamaJakso,
    tmJaksonVaihto: tmJaksonVaihto
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.TM_JAKSOKOOSTE = API;
})(typeof window !== 'undefined' ? window : this);
