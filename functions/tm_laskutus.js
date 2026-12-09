/* ════════════════════════════════════════════════════════════════════════
   tm_laskutus.js — Laskutus L1 (PM 2.11.2026, .briefit/CODE_BRIEF_LASKUTUS_L1.md + vaihe 0 -päätökset).
   PUHDAS laskenta: ei Firebasea, ei verkkoa. Sama tiedosto selaimessa (Admin "Laskutus") ja Cloud Functionsissa
   (functions/tm_laskutus.js = tavu tavulta sama kopio, jaettu_lib.json). Rahat SENTTEINÄ kokonaislukuina.

   Säännöt (sopimus Sibbo 1.11.2026 + PM:n päätökset):
   · Vain sopimusseura: asetukset.laskutettava === true JA laskentakuukausi ≥ sopimus_alkaen. Muuten ei laskua.
   · Seuralisenssi joka kuukausi sopimuksen alusta, myös ilman aktiivisia joukkueita.
   · Joukkue lasketaan vain, jos laskutustila === 'aktiivinen' (puuttuva = passiivinen).
   · Laskutettava joukkue = vähintään yksi aktiivinen rooli 'valmentaja' -käyttäjä, jolla joukkue on kayttajat.joukkueet[]:ssä.
     Aktiivinen joukkue ilman valmentajaa → 0 € + varoitus (SA ratkaisee), PAITSI jos SA:n ohitus laskutus_vastuuvalmentaja_ok === true (vastuuvalmentaja_sa). Ryhmät (seurat/{sid}/ryhmat) eivät ole joukkueita.
   · Pelaaja lasketaan KERRAN: pääjoukkueessa, jos se on aktiivinen; muuten ensimmäisessä aktiivisessa joukkueessaan.
     Pääjoukkue = näyttönimen (joukkue/joukkueNimi) joukkue, jos se on jäsenyyksissä (tmPelaajanJoukkueet, §7.18); muuten jäsenyyksien järjestys.
   · Ikä = laskentakuukauden vuosi − syntymaVuosi (varalla syntymaaika:n vuosi). Ikä < maksuton_alle_ika (10) → 0 €. Ikä puuttuu → maksullinen + merkintä.
   · Suostumus = lib/tm_suostumus.js tmSuostumusAnnettu (kanoninen, B9): ei peruttu JA (suostumusTila === 'annettu' || suostumus.annettu). Peruttu putoaa kuun lopun tilan snapshotista.
   · Laskentaperuste 'suostumus' (vain suostumukselliset) | 'lista' (koko lista). Välimalli: lista_alkaen_kk_aktivoinnista = n (vain peruste 'lista'):
     joukkueen kuukaudet 1..n aktivoinnista (laskutus_aktivoitu.pvm, ensimmäinen aktivointi; aktivointikuukausi = 1) lasketaan 'suostumus'-säännöllä, sen jälkeen 'lista'.
   · Joukkueen summa = min(maksulliset × hinta, katto). Seuran summa = seuralisenssi + joukkueiden summat. alv kenttänä (0 %).
   Dual-export: module.exports || window.TM_LASKUTUS.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  function _PJ() { try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./tm_joukkue.js'); } catch (e) { /* ei */ } return root ? { tmPelaajanJoukkueet: root.tmPelaajanJoukkueet, tmKanonisoiJoukkue: root.tmKanonisoiJoukkue } : null; }

  var PERUSTEET = ['suostumus', 'lista'];
  var OLETUS = Object.freeze({ seuralisenssi_snt: 8000, hinta_pelaaja_snt: 100, joukkuekatto_snt: 2500, laskentaperuste: 'suostumus', lista_alkaen_kk_aktivoinnista: null,
    maksuton_alle_ika: 10, alv_prosentti: 0, voimassa_alkaen: '2026-11', laskutettava: false, sopimus_alkaen: null, viitteenne: '' });
  var SNT = ['seuralisenssi_snt', 'hinta_pelaaja_snt', 'joukkuekatto_snt'];
  var KK_RE = /^(\d{4})-(\d{2})$/;

  function _kokonais(x) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x; }
  /* 'YYYY-MM' → kuukausi-indeksi (vuosi*12 + kk-1); virheellinen → null */
  function tmLaskutusKkIndeksi(kk) { var m = KK_RE.exec(String(kk || '')); if (!m) return null; var k = Number(m[2]); return k >= 1 && k <= 12 ? Number(m[1]) * 12 + k - 1 : null; }
  /* KAIKKI laskutuksen päivät ja kuukaudet Suomen ajassa (Europe/Helsinki), ei UTC:ssä eikä ajoympäristön vyöhykkeessä
     (Cloud Functions = UTC; 1.12. klo 0–2 Suomessa on UTC:ssä vielä 30.11.). Ensisijaisesti Intl; jos Intl-vyöhyke puuttuu,
     EU:n kesäaikasääntö (EEST +3 h maaliskuun viim. sunnuntai 01 UTC → lokakuun viim. sunnuntai 01 UTC, muuten EET +2 h). */
  function _kaksi(n) { return (n < 10 ? '0' : '') + n; }
  function _viimSunnuntai01Utc(v, kk0) { var loppu = new Date(Date.UTC(v, kk0 + 1, 0)); return Date.UTC(v, kk0, loppu.getUTCDate() - loppu.getUTCDay(), 1); }
  function _helsinkiOsat(d) {
    try {
      var o = {}; new Intl.DateTimeFormat('fi-FI', { timeZone: 'Europe/Helsinki', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
      if (/^\d{4}$/.test(o.year) && /^\d{2}$/.test(o.month) && /^\d{2}$/.test(o.day)) return { v: o.year, kk: o.month, pv: o.day };
    } catch (e) { /* Intl-vyöhyke puuttuu → sääntö alla */ }
    var ms = d.getTime(), v = d.getUTCFullYear(), kesa = ms >= _viimSunnuntai01Utc(v, 2) && ms < _viimSunnuntai01Utc(v, 9), x = new Date(ms + (kesa ? 3 : 2) * 3600000);
    return { v: String(x.getUTCFullYear()), kk: _kaksi(x.getUTCMonth() + 1), pv: _kaksi(x.getUTCDate()) };
  }
  /* Date | Firestore Timestamp {toDate}|{seconds} | ISO-aikaleima → Date tai null */
  function _hetki(x) {
    if (typeof x === 'string') x = new Date(x);
    var d = (typeof x.toDate === 'function') ? x.toDate() : (x instanceof Date ? x : (typeof x.seconds === 'number' ? new Date(x.seconds * 1000) : null));
    return d && !isNaN(d.getTime()) ? d : null;
  }
  /* Päivämäärä ('YYYY-MM-DD' | ISO-aikaleima | Date | Firestore Timestamp {toDate}|{seconds}) → 'YYYY-MM' Helsingin ajassa; pelkkä päivä 'YYYY-MM-DD' otetaan sellaisenaan. */
  function tmLaskutusKk(x) {
    if (x == null) return null;
    if (typeof x === 'string' && !/T\d/.test(x)) { var m = /^(\d{4})-(\d{2})/.exec(x); return m ? m[1] + '-' + m[2] : null; }
    var d = _hetki(x); if (!d) return null;
    var o = _helsinkiOsat(d); return o.v + '-' + o.kk;
  }
  /* Helsingin päivä 'YYYY-MM-DD' (oletus: nyt). laskutus_aktivoitu.pvm ja laskutustila_muutettu.pvm kirjoitetaan tällä. */
  function tmLaskutusPaiva(x) {
    var d = _hetki(x == null ? new Date() : x); if (!d) return null;
    var o = _helsinkiOsat(d); return o.v + '-' + o.kk + '-' + o.pv;
  }

  /* Oletus + seurakohtainen ohitus → { ok, asetukset, virhe }. Vain tunnetut avaimet; virheellinen arvo = virhe (ei hiljaista oletusta — laskun peruste). */
  function tmLaskutusAsetukset(oletus, seura) {
    var a = Object.assign({}, OLETUS);
    [oletus, seura].forEach(function (lahde) { if (lahde && typeof lahde === 'object') Object.keys(OLETUS).forEach(function (k) { if (lahde[k] !== undefined) a[k] = lahde[k]; }); });
    for (var i = 0; i < SNT.length; i++) if (!_kokonais(a[SNT[i]]) || a[SNT[i]] < 0) return { ok: false, asetukset: a, virhe: SNT[i] + ' ei ole ei-negatiivinen kokonaisluku (sentit)' };
    if (PERUSTEET.indexOf(a.laskentaperuste) < 0) return { ok: false, asetukset: a, virhe: 'tuntematon laskentaperuste: ' + a.laskentaperuste };
    if (a.lista_alkaen_kk_aktivoinnista !== null) {
      if (!_kokonais(a.lista_alkaen_kk_aktivoinnista) || a.lista_alkaen_kk_aktivoinnista < 1) return { ok: false, asetukset: a, virhe: 'lista_alkaen_kk_aktivoinnista ei ole positiivinen kokonaisluku' };
      if (a.laskentaperuste !== 'lista') return { ok: false, asetukset: a, virhe: "lista_alkaen_kk_aktivoinnista vaatii laskentaperuste 'lista'" };
    }
    if (!_kokonais(a.maksuton_alle_ika) || a.maksuton_alle_ika < 0) return { ok: false, asetukset: a, virhe: 'maksuton_alle_ika ei ole kokonaisluku' };
    if (typeof a.alv_prosentti !== 'number' || a.alv_prosentti < 0) return { ok: false, asetukset: a, virhe: 'alv_prosentti virheellinen' };
    if (a.laskutettava !== true && a.laskutettava !== false) return { ok: false, asetukset: a, virhe: 'laskutettava ei ole true/false' };
    if (a.laskutettava && tmLaskutusKkIndeksi(a.sopimus_alkaen) === null) return { ok: false, asetukset: a, virhe: "sopimus_alkaen puuttuu tai ei ole muotoa 'YYYY-MM'" };
    var vt = tmLaskutusViitteenne(a.viitteenne); if (!vt.ok) return { ok: false, asetukset: a, virhe: vt.virhe }; a.viitteenne = vt.arvo;
    return { ok: true, asetukset: a, virhe: null };
  }
  /* viitteenne (Tilipäivä-vienti, PM 8.12.2026): valinnainen merkkijono laskulle, max 70 merkkiä; puuttuva/null = ''. Ei vaikuta laskentaan. */
  var VIITTEENNE_MAX = 70;
  function tmLaskutusViitteenne(x) {
    if (x == null) return { ok: true, arvo: '', virhe: null };
    if (typeof x !== 'string') return { ok: false, arvo: '', virhe: 'viitteenne ei ole merkkijono' };
    var v = x.trim(); return v.length > VIITTEENNE_MAX ? { ok: false, arvo: v, virhe: 'viitteenne yli ' + VIITTEENNE_MAX + ' merkkiä' } : { ok: true, arvo: v, virhe: null };
  }

  /* lib/tm_suostumus.js tmSuostumusAnnettu — sama ehto, peruttu voittaa (B9; pariteettitesti tests/suostumus_peruminen.test.js). */
  function tmLaskutusSuostumus(p) { var x = p || {}; return x.suostumusTila !== 'peruttu' && !(x.suostumus && x.suostumus.peruttu) && (x.suostumusTila === 'annettu' || !!(x.suostumus && x.suostumus.annettu)); }
  /* Ei mukana: demo, arkistoitu, poistettu, aktiivinen:false (functions/seuran_kooste.js pelaajaPoissa + tila-kenttä). */
  function tmLaskutusPoissa(p) { var x = p || {}; return x.isDemoUser === true || x.poistettu === true || x.arkistoitu === true || x.aktiivinen === false || x.tila === 'arkistoitu' || x.tila === 'poistettu'; }
  /* Ikä laskentavuonna (kalenterivuoden aikana täytettävä) tai null. */
  function tmLaskutusIka(p, vuosi) {
    var x = p || {}, sv = x.syntymaVuosi;
    if (typeof sv === 'string' && /^\d{4}$/.test(sv)) sv = Number(sv);
    if (!_kokonais(sv)) { var kk = tmLaskutusKk(x.syntymaaika); sv = kk ? Number(kk.slice(0, 4)) : null; }
    return _kokonais(sv) && sv > 1900 ? vuosi - sv : null;
  }

  function _haamu(k) { return !k.rooli || (!k.email && !k.etunimi && !k.sukunimi); }
  /* kayttajat-dokumentit → { joukkueId: aktiivisten valmentajien määrä }. Vain rooli 'valmentaja', aktiivinen !== false, ei demo, ei haamu. Nimimerkinnät kanonisoidaan, kuolleet id:t pois. */
  function tmLaskutusValmentajat(kayttajat, joukkueDocs) {
    var J = _PJ(), docs = Array.isArray(joukkueDocs) ? joukkueDocs : [], ulos = {}, idt = {};
    docs.forEach(function (d) { ulos[d.id] = 0; idt[String(d.id)] = true; });
    (Array.isArray(kayttajat) ? kayttajat : []).forEach(function (k) {
      if (!k || k.rooli !== 'valmentaja' || k.aktiivinen === false || k.demo === true || _haamu(k)) return;
      var omat = {};
      (Array.isArray(k.joukkueet) ? k.joukkueet : []).forEach(function (x) {
        if (x == null || x === '') return;
        if (idt[String(x)]) { omat[String(x)] = true; return; }
        var kn = J && J.tmKanonisoiJoukkue ? J.tmKanonisoiJoukkue(x, docs) : null; if (kn) omat[kn.id] = true;
      });
      Object.keys(omat).forEach(function (id) { ulos[id]++; });
    });
    return ulos;
  }

  /* Pelaajan laskutusjoukkue: pääjoukkue, jos aktiivinen; muuten ensimmäinen aktiivinen jäsenyyksistä. → { joukkueId|null, paajoukkue, siirretty } */
  function tmLaskutusJoukkue(p, joukkueDocs, onAktiivinen) {
    var J = _PJ(); if (!J || !J.tmPelaajanJoukkueet) throw new Error('tm_laskutus: tm_joukkue.js (tmPelaajanJoukkueet) puuttuu');
    var jj = J.tmPelaajanJoukkueet(p, joukkueDocs); if (!jj.length) return { joukkueId: null, paajoukkue: null, siirretty: false };
    var nimi = p.joukkue != null ? p.joukkue : p.joukkueNimi, kn = nimi ? J.tmKanonisoiJoukkue(nimi, joukkueDocs) : null;
    var paa = (kn && jj.indexOf(kn.id) >= 0) ? kn.id : jj[0];
    if (onAktiivinen(paa)) return { joukkueId: paa, paajoukkue: paa, siirretty: false };
    var jarj = [paa].concat(jj.filter(function (x) { return x !== paa; }));
    for (var i = 0; i < jarj.length; i++) if (onAktiivinen(jarj[i])) return { joukkueId: jarj[i], paajoukkue: paa, siirretty: true };
    return { joukkueId: null, paajoukkue: paa, siirretty: false };
  }

  /* Joukkueen käytetty peruste kuukaudelle → { peruste, kk_aktivoinnista|null, varoitus|null } */
  function tmLaskutusPeruste(asetukset, joukkue, kk) {
    var n = asetukset.lista_alkaen_kk_aktivoinnista;
    if (asetukset.laskentaperuste !== 'lista' || n === null || n === undefined) return { peruste: asetukset.laskentaperuste, kk_aktivoinnista: null, varoitus: null };
    var akk = tmLaskutusKk(joukkue && joukkue.laskutus_aktivoitu && joukkue.laskutus_aktivoitu.pvm);
    if (!akk) return { peruste: 'suostumus', kk_aktivoinnista: null, varoitus: 'aktivointi_puuttuu' };   // edullisempi seuralle + SA korjaa
    var nro = tmLaskutusKkIndeksi(kk) - tmLaskutusKkIndeksi(akk) + 1;
    return { peruste: nro <= n ? 'suostumus' : 'lista', kk_aktivoinnista: nro, varoitus: null };
  }

  function _kattoSumma(n, hinta, katto) { return Math.min(n * hinta, katto); }

  /* PÄÄLASKENTA: yhden seuran yksi kuukausi. syote: { kk:'YYYY-MM', seuraId, asetukset (tmLaskutusAsetukset(...).asetukset), joukkueet:[{id,…}], pelaajat:[{id,…}], kayttajat:[…] }
     → tulos (snapshotin sisältö; ei aikaleimaa, ei nimiä pelaajista — vain id-listat korjattaville). Heittää, jos kk virheellinen. */
  function tmLaskutusLaske(syote) {
    var kk = syote.kk, kki = tmLaskutusKkIndeksi(kk); if (kki === null) throw new Error("tm_laskutus: kk ei ole muotoa 'YYYY-MM': " + kk);
    var a = syote.asetukset, vuosi = Number(kk.slice(0, 4));
    var docs = (syote.joukkueet || []).filter(function (d) { return d && d.demo !== true; });
    var sopimus = a.laskutettava === true && tmLaskutusKkIndeksi(a.sopimus_alkaen) !== null && kki >= tmLaskutusKkIndeksi(a.sopimus_alkaen);
    var valm = tmLaskutusValmentajat(syote.kayttajat, docs), rivit = {}, aktiiviset = {};
    docs.forEach(function (d) {
      var akt = d.laskutustila === 'aktiivinen', pr = akt ? tmLaskutusPeruste(a, d, kk) : { peruste: null, kk_aktivoinnista: null, varoitus: null };
      if (akt) aktiiviset[d.id] = true;
      var ohitus = d.laskutus_vastuuvalmentaja_ok === true;   // SA:n ohitus (briiffi "2014 Blå"): vastuuhenkilö muussa kuin valmentajaroolissa
      rivit[d.id] = { id: d.id, nimi: d.nimi || d.id, laskutustila: akt ? 'aktiivinen' : 'passiivinen', valmentajia: valm[d.id] || 0, vastuuvalmentaja: (valm[d.id] || 0) > 0 || ohitus, vastuuvalmentaja_sa: ohitus && !(valm[d.id] > 0),
        peruste: pr.peruste, kk_aktivoinnista: pr.kk_aktivoinnista, laskutus_aktivoitu: (d.laskutus_aktivoitu && tmLaskutusKk(d.laskutus_aktivoitu.pvm)) || null,
        pelaajia: 0, maksulliset_suostumus: 0, maksulliset_lista: 0, maksulliset: 0, alle_ika: 0, ika_puuttuu: 0, ilman_suostumusta: 0, siirretty_muualta: 0,
        summa_snt: 0, katto_kaytossa: false, varoitukset: pr.varoitus ? [pr.varoitus] : [] };
    });
    var P = { yhteensa: 0, poissa: 0, ilman_aktiivista_joukkuetta: 0, laskussa: 0, ika_puuttuu_idt: [] };
    (syote.pelaajat || []).forEach(function (p) {
      if (!p) return; P.yhteensa++;
      if (tmLaskutusPoissa(p)) { P.poissa++; return; }
      var lj = tmLaskutusJoukkue(p, docs, function (id) { return !!aktiiviset[id]; });
      if (!lj.joukkueId) { P.ilman_aktiivista_joukkuetta++; return; }
      var r = rivit[lj.joukkueId]; r.pelaajia++; P.laskussa++; if (lj.siirretty) r.siirretty_muualta++;
      var ika = tmLaskutusIka(p, vuosi);
      if (ika !== null && ika < a.maksuton_alle_ika) { r.alle_ika++; return; }
      if (ika === null) { r.ika_puuttuu++; if (P.ika_puuttuu_idt.length < 500) P.ika_puuttuu_idt.push(p.id); }
      r.maksulliset_lista++;
      if (tmLaskutusSuostumus(p)) r.maksulliset_suostumus++; else r.ilman_suostumusta++;
    });
    var pelaajamaksut = 0, varoitukset = { ilman_valmentajaa: [], aktivointi_puuttuu: [] };
    var joukkueet = docs.map(function (d) { return rivit[d.id]; }).sort(function (x, y) { return String(x.nimi).localeCompare(String(y.nimi), 'fi'); });
    joukkueet.forEach(function (r) {
      if (r.laskutustila !== 'aktiivinen') return;
      r.maksulliset = r.peruste === 'lista' ? r.maksulliset_lista : r.maksulliset_suostumus;
      if (r.varoitukset.indexOf('aktivointi_puuttuu') >= 0) varoitukset.aktivointi_puuttuu.push(r.id);
      if (!r.vastuuvalmentaja) { r.varoitukset.push('ei_valmentajaa'); varoitukset.ilman_valmentajaa.push(r.id); return; }   // 0 €, SA ratkaisee
      if (!sopimus) return;
      r.summa_snt = _kattoSumma(r.maksulliset, a.hinta_pelaaja_snt, a.joukkuekatto_snt); r.katto_kaytossa = r.maksulliset * a.hinta_pelaaja_snt > a.joukkuekatto_snt;
      pelaajamaksut += r.summa_snt;
    });
    var lisenssi = sopimus ? a.seuralisenssi_snt : 0;
    return { kk: kk, seuraId: syote.seuraId, laskutettava: sopimus, sopimus_alkaen: a.sopimus_alkaen || null,
      hinnat: { seuralisenssi_snt: a.seuralisenssi_snt, hinta_pelaaja_snt: a.hinta_pelaaja_snt, joukkuekatto_snt: a.joukkuekatto_snt, maksuton_alle_ika: a.maksuton_alle_ika,
        laskentaperuste: a.laskentaperuste, lista_alkaen_kk_aktivoinnista: a.lista_alkaen_kk_aktivoinnista, alv_prosentti: a.alv_prosentti },
      seuralisenssi_snt: lisenssi, pelaajamaksut_snt: pelaajamaksut, yhteensa_snt: lisenssi + pelaajamaksut, alv_prosentti: a.alv_prosentti,
      joukkueet: joukkueet, pelaajat: P, varoitukset: varoitukset };
  }

  function _eur(snt) { return (snt / 100).toFixed(2).replace('.', ','); }
  function _csv(x) { var s = String(x == null ? '' : x); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  /* Laskun tunnistetiedot (CSV v2, PM 8.12.2026) jokaisen rivin loppuun omina sarakkeina (ei esirivejä → Excel ja koneluku pysyvät ehjinä; toimii myös usean seuran tiedostossa).
     t = tulos tai snapshot (ajettu, tapa, myohassa). o.esikatselu = { laskettu: Date|ISO } → "Tilanne nyt" -esikatselu, muuten tallennettu snapshot. */
  var TUNNISTE = ['lahde', 'laskettu', 'tapa', 'myohassa', 'sopimus_alkaen', 'laskentaperuste', 'syntymavuosi_puuttuu_n', 'ilman_valmentajaa_n'];
  function _iso(x) { var d = x == null ? null : _hetki(x); return d ? d.toISOString() : ''; }
  function _tunniste(t, o) {
    var esi = !!(o && o.esikatselu), ip = 0;
    t.joukkueet.forEach(function (r) { if (r.laskutustila === 'aktiivinen') ip += r.ika_puuttuu || 0; });
    return [esi ? 'esikatselu (Tilanne nyt)' : 'tallennettu snapshot', _iso(esi ? o.esikatselu.laskettu : t.ajettu), esi ? '' : (t.tapa || ''),
      esi || typeof t.myohassa !== 'boolean' ? '' : (t.myohassa ? 'kyllä' : 'ei'), t.sopimus_alkaen || '', (t.hinnat && t.hinnat.laskentaperuste) || '', ip, ((t.varoitukset && t.varoitukset.ilman_valmentajaa) || []).length];
  }
  function _alv(snt, pct) { return Math.round(snt * (Number(pct) || 0) / 100); }
  function _rivit(rivit) { return rivit.map(function (r) { return r.map(_csv).join(';'); }).join('\n') + '\n'; }
  /* LASKURIVIT (oletus, CSV v2): vain aktiiviset joukkueet + SEURALISENSSI + YHTEENSÄ, yksikköhinnat ja alv euroina — laskun rivitys.
     Aktiivinen joukkue ilman valmentajaa jää riviksi (0 €) huomion kanssa. Laskentaan ei muutoksia: summat suoraan tuloksesta, alv = pyöristetty sentteinä riveittäin.
     tulokset = [tmLaskutusLaske(...) | snapshot, …], seuraNimet = { sid: nimi }, opts = { kaikki: true → täysi rivitys (tmLaskutusCsvKaikki), esikatselu: { laskettu } } */
  function tmLaskutusCsv(tulokset, seuraNimet, opts) {
    var o = opts || {}; if (o.kaikki) return tmLaskutusCsvKaikki(tulokset, seuraNimet, o);
    var nimet = seuraNimet || {}, rivit = [['kuukausi', 'seura', 'rivi', 'maksulliset', 'a_hinta_eur', 'joukkuekatto_eur', 'katto_kaytossa', 'summa_eur', 'alv_pct', 'alv_eur', 'verollinen_eur', 'huomio'].concat(TUNNISTE)];
    (tulokset || []).forEach(function (t) {
      var sn = nimet[t.seuraId] || t.seuraId, h = t.hinnat || {}, pct = t.alv_prosentti, tn = _tunniste(t, o), alvYht = 0;
      var eiSop = t.laskutettava === false ? 'ei laskuteta (ei sopimusta tai ennen sopimuksen alkua)' : '';
      function rivi(nimi, maara, ahinta, katto, kattoKaytossa, snt, huomio) {
        var alv = _alv(snt, pct); alvYht += alv;
        rivit.push([t.kk, sn, nimi, maara, ahinta, katto, kattoKaytossa, _eur(snt), pct, _eur(alv), _eur(snt + alv), huomio].concat(tn));
      }
      t.joukkueet.forEach(function (r) {
        if (r.laskutustila !== 'aktiivinen') return;
        rivi(r.nimi, r.maksulliset, _eur(h.hinta_pelaaja_snt || 0), _eur(h.joukkuekatto_snt || 0), r.katto_kaytossa ? 'kyllä' : 'ei', r.summa_snt,
          r.vastuuvalmentaja ? eiSop : 'ei valmentajaa – 0 €, ratkaise');
      });
      rivi('SEURALISENSSI', 1, _eur(h.seuralisenssi_snt || 0), '', '', t.seuralisenssi_snt, eiSop);
      rivit.push([t.kk, sn, 'YHTEENSÄ', '', '', '', '', _eur(t.yhteensa_snt), pct, _eur(alvYht), _eur(t.yhteensa_snt + alvYht), eiSop].concat(tn));
    });
    return _rivit(rivit);
  }
  /* TÄYSI RIVITYS (tausta, nappi "⬇ CSV (kaikki joukkueet)"): yksi rivi per joukkue (myös passiiviset) + seuran summarivit + tunnistetiedot. */
  function tmLaskutusCsvKaikki(tulokset, seuraNimet, opts) {
    var o = opts || {}, nimet = seuraNimet || {}, rivit = [['kuukausi', 'seura', 'joukkue', 'tila', 'vastuuvalmentaja', 'peruste', 'maksulliset', 'suostumukselliset', 'koko_lista', 'alle_10v', 'ika_puuttuu', 'ilman_suostumusta', 'katto', 'summa_eur', 'alv_pct'].concat(TUNNISTE)];
    (tulokset || []).forEach(function (t) {
      var sn = nimet[t.seuraId] || t.seuraId, tn = _tunniste(t, o);
      t.joukkueet.forEach(function (r) { rivit.push([t.kk, sn, r.nimi, r.laskutustila, r.vastuuvalmentaja ? (r.vastuuvalmentaja_sa ? 'kyllä (SA)' : 'kyllä') : 'ei', r.peruste || '', r.maksulliset, r.maksulliset_suostumus, r.maksulliset_lista, r.alle_ika, r.ika_puuttuu, r.ilman_suostumusta, r.katto_kaytossa ? 'kyllä' : 'ei', _eur(r.summa_snt), t.alv_prosentti].concat(tn)); });
      rivit.push([t.kk, sn, 'SEURALISENSSI', '', '', '', '', '', '', '', '', '', '', _eur(t.seuralisenssi_snt), t.alv_prosentti].concat(tn));
      rivit.push([t.kk, sn, 'YHTEENSÄ', '', '', '', '', '', '', '', '', '', '', _eur(t.yhteensa_snt), t.alv_prosentti].concat(tn));
    });
    return _rivit(rivit);
  }

  /* TILIPÄIVÄ-VIENTI (PM 8.12.2026, .briefit/CODE_BRIEF_LASKUTUS_TILIPAIVA_JSON.md). Muoto 'talentmaster-laskut/1' on SOPIMUS Tilipäivän kanssa — kenttiä ei muuteta ilman PM:ää.
     Laskentaan ei muutoksia: rivit puretaan tuloksesta/snapshotista ja tarkistetaan Σ(maara × ahinta_snt) === summa_snt === yhteensa_snt; ero → ei tiedostoa.
     tulokset = [snapshot | tmLaskutusLaske(...)], seuraNimet = { sid: nimi }, opts = { esikatselu: bool (vain yksi seura), viitteet: { sid: viitteenne }, luotu: Date|ISO }
     → { ok, json (merkkijono, sisennys 2, ei BOM), tiedosto, virheet[], varoitukset[], yhteenveto: { laskuja, summa_snt, lahde } } */
  var TP_MUOTO = 'talentmaster-laskut/1';
  function _kkTeksti(kk) { return kk.slice(5, 7) + '/' + kk.slice(0, 4); }
  /* Kuukauden viimeinen päivä 'YYYY-MM-DD' (kalenteripäivä, ei kellonaikaa → sama Helsingissä ja UTC:ssä) */
  function tmLaskutusKkViimeinen(kk) {
    var i = tmLaskutusKkIndeksi(kk); if (i === null) return null;
    var v = Math.floor(i / 12), k0 = i % 12, pv = new Date(Date.UTC(v, k0 + 1, 0)).getUTCDate();
    return v + '-' + _kaksi(k0 + 1) + '-' + _kaksi(pv);
  }
  /* "Sibbo-Vargarna P10" → "P10"; vain kokonainen etuliite + väli/viiva, ei tyhjäksi */
  function tmLaskutusJoukkueNimi(nimi, seuraNimi) {
    var n = String(nimi == null ? '' : nimi).trim(), s = String(seuraNimi == null ? '' : seuraNimi).trim();
    if (!s || n.length <= s.length || n.slice(0, s.length).toLowerCase() !== s.toLowerCase()) return n;
    var loput = n.slice(s.length); if (!/^[\s\-–—:]/.test(loput)) return n;
    loput = loput.replace(/^[\s\-–—:]+/, ''); return loput || n;
  }
  function tmLaskutusTilipaivaJson(tulokset, seuraNimet, opts) {
    var o = opts || {}, nimet = seuraNimet || {}, viitteet = o.viitteet || {}, virheet = [], varoitukset = [], lista = tulokset || [];
    var esi = o.esikatselu === true, lahde = esi ? 'esikatselu' : 'snapshot';
    var tyhja = function () { return { ok: false, json: null, tiedosto: null, virheet: virheet, varoitukset: varoitukset, yhteenveto: null }; };
    if (!lista.length) { virheet.push('Ei vietäviä tuloksia — hae ensin tallennetut tai tilanne nyt'); return tyhja(); }
    if (esi && lista.length !== 1) { virheet.push('Esikatselusta voi viedä vain yhden seuran'); return tyhja(); }
    var kk = lista[0].kk;
    if (tmLaskutusKkIndeksi(kk) === null) { virheet.push('Virheellinen kuukausi: ' + kk); return tyhja(); }
    if (lista.some(function (t) { return t.kk !== kk; })) { virheet.push('Tuloksissa on useita kuukausia'); return tyhja(); }
    var kkt = _kkTeksti(kk), laskut = [];
    lista.forEach(function (t) {
      var sid = t.seuraId, sn = nimet[sid] || sid, h = t.hinnat || {};
      if (t.laskutettava !== true) return;
      var jnimi = {}; (t.joukkueet || []).forEach(function (r) { jnimi[r.id] = r.nimi; });
      var ilman = (t.varoitukset && t.varoitukset.ilman_valmentajaa) || [];
      if (ilman.length) { virheet.push(sn + ': aktiivinen joukkue ilman valmentajaa (SA ratkaisee ensin): ' + ilman.map(function (id) { return jnimi[id] || id; }).join(', ')); return; }
      if (!(t.yhteensa_snt > 0)) return;
      var ip = 0; (t.joukkueet || []).forEach(function (r) { if (r.laskutustila === 'aktiivinen') ip += r.ika_puuttuu || 0; });
      if (ip) varoitukset.push(sn + ': syntymävuosi puuttuu ' + ip + ' pelaajalta (laskutetaan)');
      var vt = tmLaskutusViitteenne(viitteet[sid]); if (!vt.ok) { virheet.push(sn + ': ' + vt.virhe); return; }
      var rivit = [{ kuvaus: 'TalentMaster seuralisenssi ' + kkt, maara: 1, yksikko: 'kk', ahinta_snt: t.seuralisenssi_snt }], vika = false;
      (t.joukkueet || []).filter(function (r) { return r.laskutustila === 'aktiivinen' && r.summa_snt > 0; })
        .sort(function (x, y) { return String(x.nimi).localeCompare(String(y.nimi), 'fi'); })
        .forEach(function (r) {
          var nm = tmLaskutusJoukkueNimi(r.nimi, sn), riv = r.katto_kaytossa
            ? { kuvaus: 'TalentMaster pelaajalisenssit ' + kkt + ', ' + nm + ' (' + r.maksulliset + ' pelaajaa, joukkuekatto)', maara: 1, yksikko: 'joukkue', ahinta_snt: h.joukkuekatto_snt }
            : { kuvaus: 'TalentMaster pelaajalisenssit ' + kkt + ', ' + nm, maara: r.maksulliset, yksikko: 'pelaaja', ahinta_snt: h.hinta_pelaaja_snt };
          if (!_kokonais(riv.maara) || !_kokonais(riv.ahinta_snt) || riv.maara * riv.ahinta_snt !== r.summa_snt) { virheet.push(sn + ' / ' + r.nimi + ': rivi ' + riv.maara + ' × ' + riv.ahinta_snt + ' snt ≠ joukkueen summa ' + r.summa_snt + ' snt'); vika = true; }
          rivit.push(riv);
        });
      if (!_kokonais(t.seuralisenssi_snt)) { virheet.push(sn + ': seuralisenssi puuttuu'); vika = true; }
      var summa = rivit.reduce(function (s, r) { return s + r.maara * r.ahinta_snt; }, 0);
      if (summa !== t.yhteensa_snt) { virheet.push(sn + ': rivien summa ' + summa + ' snt ≠ snapshotin yhteensä ' + t.yhteensa_snt + ' snt'); vika = true; }
      if (vika) return;
      laskut.push({ externalKey: 'talentmaster:' + kk + ':' + sid, seuraId: sid, seuraNimi: sn, suorituspaiva: tmLaskutusKkViimeinen(kk), viitteenne: vt.arvo, muistiinpano: '', rivit: rivit, summa_snt: summa });
    });
    if (!virheet.length && !laskut.length) virheet.push('Ei laskutettavia laskuja kuukaudelle ' + kk);
    if (virheet.length) return tyhja();
    var luotu = o.luotu != null ? _hetki(o.luotu) : new Date();
    var data = { muoto: TP_MUOTO, kuukausi: kk, luotu: (luotu || new Date()).toISOString(), lahde: lahde, laskut: laskut };
    return { ok: true, json: JSON.stringify(data, null, 2) + '\n', tiedosto: 'talentmaster_laskut_' + kk + (esi ? '_' + lista[0].seuraId + '_esikatselu' : '') + '.json', virheet: [], varoitukset: varoitukset,
      yhteenveto: { laskuja: laskut.length, summa_snt: laskut.reduce(function (s, l) { return s + l.summa_snt; }, 0), lahde: lahde } };
  }

  var API = { OLETUS: OLETUS, PERUSTEET: PERUSTEET, tmLaskutusAsetukset: tmLaskutusAsetukset, tmLaskutusKk: tmLaskutusKk, tmLaskutusPaiva: tmLaskutusPaiva, tmLaskutusKkIndeksi: tmLaskutusKkIndeksi,
    tmLaskutusSuostumus: tmLaskutusSuostumus, tmLaskutusPoissa: tmLaskutusPoissa, tmLaskutusIka: tmLaskutusIka, tmLaskutusValmentajat: tmLaskutusValmentajat,
    tmLaskutusJoukkue: tmLaskutusJoukkue, tmLaskutusPeruste: tmLaskutusPeruste, tmLaskutusLaske: tmLaskutusLaske, tmLaskutusCsv: tmLaskutusCsv, tmLaskutusCsvKaikki: tmLaskutusCsvKaikki,
    tmLaskutusViitteenne: tmLaskutusViitteenne, tmLaskutusKkViimeinen: tmLaskutusKkViimeinen, tmLaskutusJoukkueNimi: tmLaskutusJoukkueNimi, tmLaskutusTilipaivaJson: tmLaskutusTilipaivaJson, TP_MUOTO: TP_MUOTO };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) root.TM_LASKUTUS = API;
})(typeof window !== 'undefined' ? window : this);
