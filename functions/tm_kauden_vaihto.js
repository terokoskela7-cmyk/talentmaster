/* ════════════════════════════════════════════════════════════════════════
   tm_kauden_vaihto.js — PR 1e-B2b: Kauden vaihto, PURE-logiikka (ei Firebasea, ei DOMia).
   Brief: docs/CODE_BRIEF_HARJOITEPANKKI_JA_HARJOITUKSEN_SUUNNITTELU.md "PR 1e: kauden vaihto" + "PR 1e-B2b: tarkennukset".
   Jaettu lib/-kopio functions/-kansioon (functions/jaettu_lib.json); Seura-sivu (UI) ja callable (functions/kauden_vaihto.js) käyttävät samoja sääntöjä.

   · tmKvIkaMerkit(teksti)                  → [{ alku, loppu, kirjain, valil, ika }]  tunnistetut "P13"/"T 18"/"U8"/"F12" (kirjain P/T/U/F + luku); vuosiluku ("2014 Blå") EI ole ikä
   · tmKvArvioiTeksti(teksti, vanha, uusi)  → { tila:'ehdotus'|'valmis'|'tarkista'|'ei_ikaa', uusi?, syy? }   KOLME TAPAUSTA:
        nimen ikä = vanha ikä → ehdotus (uusi teksti) · = uusi ikä → valmis (uusi ajo, ei muutosta) · muu → tarkista (ei ehdotusta); ei ikää → ei_ikaa (jää ennalleen);
        vanha puuttuu (ei `vuosi`a) ja tekstissä on ikä → tarkista. Kirjain säilyy, vain luku vaihtuu.
   · tmKvJoukkueRivi(j, kohdekausi)         → { id, nimi:{…}, ikaryhma:{…}, tila:'ehdotus'|'valmis'|'tarkista'|'ei_muutosta', vanhaIka, uusiIka }
        vanha ikä = kohdekausi − 1 − vuosi, uusi ikä = kohdekausi − vuosi; `vuosi` teksti ("2014") tai luku (2014); ei koskaan "+1" → toinen ajo ei nosta uudelleen.
   · tmKvLaskutusEsto(asetukset, raporttiOlemassa, kohdekausi) → { estetty, syy, kk }   vain jos laskutettava === true JA sopimus_alkaen ≤ kohdekautta edeltävä joulukuu JA raportti puuttuu.
   · tmKvRaporttiKk(kohdekausi)             → 'YYYY-12' (kohdekautta edeltävä joulukuu; raportti = laskutus/{kk}/seurat/{sid})
   · tmKvNimikopiot(henkilo, ctx)           → päivitysobjekti (vain muuttuvat kentät) pelaajalle / käyttäjälle; ctx = { vanhat:{id:nimi}, uudet:{id:nimi}, kausi }. Nimet asetetaan TUNNISTEEN mukaan.
   · tmKvPaa(henkilo, ctx)                  → pääjoukkue { paa, varma }: merkki `kauden_vaihto: { kausi, paa }` > ainoa jäsenyys > nimen osuma.
        Taulukot (joukkueetNimet, joukkueNimet) rakennetaan TUNNISTEEN mukaan (joukkueet[i] → uusi nimi), ei korvaamalla nimiä → ketju P12 → P13 → P14 ei nosta samaa nimeä kahdesti.
   · tmKvTuplat(joukkueet, uudetNimet)      → [nimi]  samannimiset lopputuloksessa (tmNormJoukkueAvain)
   · tmKvNimiTunnisteenPaikalla(arvot, joukkueDocs) → { nimia:[arvo], tuntemattomia:[arvo] }  joukkueet[]-arvo, joka ei ole tunniste mutta täsmää joukkueen nimeen
   · tmKvTuleva(ev, tanaanIso) / tmKvTanaan(nytMs) / tmKvTapahtumanJoukkueet(ev, docs) — tulevan tapahtuman tunnistus (Helsingin päivä) ja tunnisteiden/nimien erottelu.
   Dual-export: module.exports || window.TM_KAUDEN_VAIHTO.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  function _lib(f, g) { try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require(f); } catch (e) { /* selain */ } return (root && root[g]) || {}; }
  function _J() {
    var j = _lib('./tm_joukkue.js', '__ei__');
    if (!j.tmVuosiLuvuksi && root) j = { tmVuosiLuvuksi: root.tmVuosiLuvuksi, tmNormJoukkueAvain: root.tmNormJoukkueAvain, tmEtsiJoukkueDoc: root.tmEtsiJoukkueDoc };
    return j;
  }
  function _L() { var l = _lib('./tm_laskutus.js', 'TM_LASKUTUS'); return l; }

  var IKA_RE = /(^|[^A-Za-z0-9])([PTUF])(\s?)(\d{1,2})(?!\d)/gi;

  function tmKvIkaMerkit(teksti) {
    var s = String(teksti == null ? '' : teksti), out = [], m;
    IKA_RE.lastIndex = 0;
    while ((m = IKA_RE.exec(s)) !== null) {
      var alku = m.index + m[1].length;
      out.push({ alku: alku, loppu: m.index + m[0].length, kirjain: m[2], valil: m[3], ika: parseInt(m[4], 10) });
    }
    return out;
  }

  function tmKvArvioiTeksti(teksti, vanha, uusi) {
    var s = String(teksti == null ? '' : teksti), merkit = tmKvIkaMerkit(s);
    if (!merkit.length) return { tila: 'ei_ikaa' };
    var luvut = merkit.map(function (x) { return x.ika; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
    if (luvut.length > 1) return { tila: 'tarkista', syy: 'monta_ikaa' };
    var n = luvut[0];
    if (vanha == null || uusi == null) return { tila: 'tarkista', syy: 'vuosi_puuttuu' };
    if (n === vanha) {
      var ulos = '', edell = 0;
      merkit.forEach(function (x) { ulos += s.slice(edell, x.alku) + x.kirjain + x.valil + uusi; edell = x.loppu; });
      return { tila: 'ehdotus', uusi: ulos + s.slice(edell) };
    }
    if (n === uusi) return { tila: 'valmis' };
    return { tila: 'tarkista', syy: 'ika_ei_tasmaa' };
  }

  function tmKvJoukkueRivi(j, kohdekausi) {
    j = j || {};
    var J = _J(), kausi = Number(kohdekausi), vuosi = J.tmVuosiLuvuksi ? J.tmVuosiLuvuksi(j.vuosi) : null;
    var vanhaIka = vuosi != null ? kausi - 1 - vuosi : null, uusiIka = vuosi != null ? kausi - vuosi : null;
    var nimi = tmKvArvioiTeksti(j.nimi, vanhaIka, uusiIka), ikar = tmKvArvioiTeksti(j.ikaryhma, vanhaIka, uusiIka);
    var tila = 'ei_muutosta';
    if (nimi.tila === 'tarkista' || ikar.tila === 'tarkista') tila = 'tarkista';
    else if (nimi.tila === 'ehdotus' || ikar.tila === 'ehdotus') tila = 'ehdotus';
    else if (nimi.tila === 'valmis' || ikar.tila === 'valmis') tila = 'valmis';
    return { id: j.id, vuosi: vuosi, vanhaIka: vanhaIka, uusiIka: uusiIka, nimi: nimi, ikaryhma: ikar, tila: tila };
  }

  function tmKvRaporttiKk(kohdekausi) { return (Number(kohdekausi) - 1) + '-12'; }

  function tmKvLaskutusEsto(asetukset, raporttiOlemassa, kohdekausi) {
    var kk = tmKvRaporttiKk(kohdekausi);
    if (!asetukset || asetukset.laskutettava !== true) return { estetty: false, syy: null, kk: kk };
    var L = _L(), alku = L.tmLaskutusKkIndeksi ? L.tmLaskutusKkIndeksi(asetukset.sopimus_alkaen) : null, raja = L.tmLaskutusKkIndeksi ? L.tmLaskutusKkIndeksi(kk) : null;
    if (alku === null) return { estetty: true, syy: 'sopimus_alkaen_virheellinen', kk: kk };   // laskutus itse hylkää tämän asetuksen → ei vaihdeta sokkona
    if (alku <= raja && !raporttiOlemassa) return { estetty: true, syy: 'raportti_puuttuu', kk: kk };
    return { estetty: false, syy: null, kk: kk };
  }

  function _norm(x) { var J = _J(); return J.tmNormJoukkueAvain ? J.tmNormJoukkueAvain(x) : String(x == null ? '' : x).trim().toLowerCase(); }

  /* Henkilön pääjoukkue (tunniste): 1) tallennettu merkki `kauden_vaihto: { kausi, paa }` samalta kaudelta (keskeytys / korjausajo), 2) ainoa jäsenyys, 3) nykyisen nimen osuma
     jäsenyyden vanhaan nimeen, 4) ei varmaa (useita jäsenyyksiä, nimi ei vastaa mitään → nimikenttiä ei koskaan korvata arvaamalla). varma = nimi asetetaan tunnisteen mukaan nykyisestä arvosta riippumatta. */
  function tmKvPaa(h, ctx) {
    h = h || {}; ctx = ctx || {};
    var vanhat = ctx.vanhat || {}, ids = Array.isArray(h.joukkueet) ? h.joukkueet.filter(function (x) { return typeof x === 'string' && x; }) : [];
    if (!ids.length) return { paa: null, varma: false, ids: ids };
    var m = h.kauden_vaihto;
    if (m && typeof m === 'object' && ctx.kausi != null && Number(m.kausi) === Number(ctx.kausi) && typeof m.paa === 'string' && ids.indexOf(m.paa) >= 0) return { paa: m.paa, varma: true, ids: ids };
    if (ids.length === 1) return { paa: ids[0], varma: true, ids: ids };
    var nykyinen = [h.joukkue, h.joukkueNimi].filter(function (x) { return typeof x === 'string' && x; }).map(_norm);
    for (var i = 0; i < ids.length; i++) { if (nykyinen.length && vanhat[ids[i]] != null && nykyinen.indexOf(_norm(vanhat[ids[i]])) >= 0) return { paa: ids[i], varma: false, osuma: true, ids: ids }; }
    return { paa: null, varma: false, ids: ids };
  }

  function tmKvNimikopiot(h, ctx) {
    h = h || {}; ctx = ctx || {};
    var vanhat = ctx.vanhat || {}, uudet = ctx.uudet || {}, ulos = {}, p = tmKvPaa(h, ctx), ids = p.ids;
    if (!ids.length) return ulos;
    var uusiPrim = p.paa != null ? uudet[p.paa] : null;
    if (uusiPrim != null) ['joukkue', 'joukkueNimi'].forEach(function (k) {
      if (typeof h[k] !== 'string' || !h[k] || h[k] === uusiPrim) return;
      if (p.varma || (p.osuma && vanhat[p.paa] != null && _norm(h[k]) === _norm(vanhat[p.paa]))) ulos[k] = uusiPrim;
    });
    ['joukkueetNimet', 'joukkueNimet'].forEach(function (k) {
      if (!Array.isArray(h[k])) return;
      var sama = h[k].length === ids.length;
      var uusi = ids.map(function (id, i) { return uudet[id] != null ? uudet[id] : (sama ? h[k][i] : (vanhat[id] != null ? vanhat[id] : null)); }).filter(function (x) { return x != null; });
      if (uusi.length !== h[k].length || uusi.some(function (x, i) { return x !== h[k][i]; })) ulos[k] = uusi;
    });
    return ulos;
  }

  function tmKvTuplat(joukkueet, uudetNimet) {
    var nähty = {}, tuplat = [];
    (joukkueet || []).forEach(function (j) {
      var nimi = uudetNimet && uudetNimet[j.id] != null ? uudetNimet[j.id] : j.nimi, k = _norm(nimi);
      if (!k) return;
      if (nähty[k]) { if (tuplat.indexOf(nimi) < 0) tuplat.push(nimi); } else nähty[k] = true;
    });
    return tuplat;
  }

  function tmKvNimiTunnisteenPaikalla(arvot, docs) {
    var ids = {}, nimet = {}, nimia = [], tunt = [];
    (docs || []).forEach(function (d) { ids[String(d.id)] = true; if (_norm(d.nimi)) nimet[_norm(d.nimi)] = true; });
    (arvot || []).forEach(function (a) {
      if (typeof a !== 'string' || !a) return;
      if (ids[a]) return;
      if (nimet[_norm(a)]) { if (nimia.indexOf(a) < 0) nimia.push(a); } else if (tunt.indexOf(a) < 0) tunt.push(a);
    });
    return { nimia: nimia, tuntemattomia: tunt };
  }

  /* Tapahtuman päivä 'YYYY-MM-DD' (Helsingin kalenteripäivä): pvm-kenttä tai alkaa (Timestamp / Date / ISO). Tuleva = päivä ≥ tanaanIso (tämä päivä on tuleva). Päivätön → null → EI tuleva (ei kosketa). */
  function tmKvTapahtumaPvm(ev) {
    if (!ev) return null;
    if (typeof ev.pvm === 'string' && /^\d{4}-\d{2}-\d{2}/.test(ev.pvm)) return ev.pvm.slice(0, 10);
    var a = ev.alkaa, ms = a == null ? null : (typeof a.toMillis === 'function' ? a.toMillis() : (typeof a.seconds === 'number' ? a.seconds * 1000 : (a instanceof Date ? a.getTime() : Date.parse(a))));
    if (ms == null || !isFinite(ms)) return null;
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Helsinki', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch (e) { var d = new Date(ms), z = function (x) { return (x < 10 ? '0' : '') + x; }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
  }
  function tmKvTuleva(ev, tanaanIso) { var p = tmKvTapahtumaPvm(ev); return p != null && p >= String(tanaanIso).slice(0, 10); }
  function tmKvTanaan(nytMs) { return tmKvTapahtumaPvm({ alkaa: new Date(nytMs) }); }

  /* Tapahtuman joukkuetunnisteet: kunkin arvon tulkinta → { idt:[…joukkueen doc-id], nimia:[…nimi tunnisteen paikalla], pelkkaNimi: bool (ei yhtään tunnistetta, vain joukkue_nimi) }. */
  function tmKvTapahtumanJoukkueet(ev, docs) {
    var ids = {}, nimet = {}; (docs || []).forEach(function (d) { ids[String(d.id)] = true; if (_norm(d.nimi)) nimet[_norm(d.nimi)] = d.id; });
    var arvot = [ev && ev.joukkue].concat(ev && Array.isArray(ev.joukkueet) ? ev.joukkueet : []).filter(function (x) { return typeof x === 'string' && x; });
    var idt = [], nimia = [];
    arvot.forEach(function (a) { if (ids[a]) { if (idt.indexOf(a) < 0) idt.push(a); } else if (nimet[_norm(a)]) { if (nimia.indexOf(a) < 0) nimia.push(a); } });
    return { idt: idt, nimia: nimia, pelkkaNimi: !arvot.length && !!(ev && typeof ev.joukkue_nimi === 'string' && ev.joukkue_nimi.trim()) };
  }

  /* Excel-tuonti (seura/seura_tuonti.js): pelaajan syntymävuosi vs. joukkueen `vuosi`. rivit = [{ syntymaVuosi, _joukkueId, _rivi }], docs = seuran joukkueet.
     → { vertailtavia, eroja:[{ indeksi, rivi, ero, vuosi, syntymaVuosi, joukkueId, ehdotus:{id,nimi}|null }], yleinen:{ suunta:±1, maara, osuus }|null }
     Rivikohtainen varoitus (ero ≠ 0) EI estä: pelaaja voi pelata vanhemmissa. `yleinen` = suurin osa (> 50 %, ≥ 3 vertailtavaa) poikkeaa SAMAAN suuntaan yhden vuoden → yksi selvä varoitus + vahvistus.
     Suunta −1 = pelaaja on yhtä vuotta vanhempi kuin joukkue ("viime kauden joukkuenimet"); ehdotus = joukkue, jonka `vuosi` = pelaajan syntymävuosi (vain jos yksiselitteinen). */
  function tmKvTuontiVuosiTarkistus(rivit, docs) {
    var J = _J(), eroja = [], n = 0, suunnat = {}, vuosiDoc = function (d) { return J.tmVuosiLuvuksi ? J.tmVuosiLuvuksi(d && d.vuosi) : null; };
    (rivit || []).forEach(function (r, i) {
      var d = r && r._joukkueId != null ? (docs || []).filter(function (x) { return String(x.id) === String(r._joukkueId); })[0] : null, v = d ? vuosiDoc(d) : null, sv = r && r.syntymaVuosi != null ? Number(r.syntymaVuosi) : NaN;
      if (v == null || !isFinite(sv)) return;
      n++; var ero = sv - v; if (!ero) return;
      var osumat = (docs || []).filter(function (x) { return vuosiDoc(x) === sv; });
      eroja.push({ indeksi: i, rivi: r._rivi, ero: ero, vuosi: v, syntymaVuosi: sv, joukkueId: d.id, ehdotus: osumat.length === 1 ? { id: osumat[0].id, nimi: osumat[0].nimi } : null });
      suunnat[ero] = (suunnat[ero] || 0) + 1;
    });
    var johtava = null; [-1, 1].forEach(function (k) { if (suunnat[k] && (johtava === null || suunnat[k] > suunnat[johtava])) johtava = k; });
    var yleinen = johtava !== null && n >= 3 && suunnat[johtava] / n > 0.5 ? { suunta: johtava, maara: suunnat[johtava], osuus: suunnat[johtava] / n } : null;
    return { vertailtavia: n, eroja: eroja, yleinen: yleinen };
  }

  var API = { tmKvIkaMerkit: tmKvIkaMerkit, tmKvArvioiTeksti: tmKvArvioiTeksti, tmKvJoukkueRivi: tmKvJoukkueRivi, tmKvLaskutusEsto: tmKvLaskutusEsto, tmKvRaporttiKk: tmKvRaporttiKk,
    tmKvNimikopiot: tmKvNimikopiot, tmKvPaa: tmKvPaa, tmKvTuplat: tmKvTuplat, tmKvNimiTunnisteenPaikalla: tmKvNimiTunnisteenPaikalla,
    tmKvTapahtumaPvm: tmKvTapahtumaPvm, tmKvTuleva: tmKvTuleva, tmKvTanaan: tmKvTanaan, tmKvTapahtumanJoukkueet: tmKvTapahtumanJoukkueet, tmKvTuontiVuosiTarkistus: tmKvTuontiVuosiTarkistus };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) root.TM_KAUDEN_VAIHTO = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
