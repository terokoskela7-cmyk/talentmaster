/* ════════════════════════════════════════════════════════════════════════
   tm_koti_luvut.js — VP_v25 Koti + Tilanne: P0-luvut YHDESTÄ paikasta (audit 24 §6, CODE_BRIEF_S2 "Tarkistus 9.10." kohta 1).
   PURE: ei Firebasea, ei DOM:ia, ei kelloa (nytMs annetaan sisään). Dual-export: module.exports || window.TM_KOTI_LUVUT.

   JUURISYY: sama asia laskettiin kahdessa-kolmessa paikassa eri säännöllä, joten VP näki "3 / 1 / 1 vaatii toimenpidettä",
   "14 vs 3 joukkuetta" ja "34 / 30 / 156" suostumusta. Tämä moduuli on SSOT; näkymät vain kutsuvat.

   1. toimenpideMaara    — YKSI toimenpidelaskuri: Kodin "Tarvitsee huomiota" -signaalien määrä (= _vpSignaaliKortit().kortit).
   2. kartoitus          — harjoitettavuuskartoitus (flei): joukkueet + pelaajat YHDELLÄ laskennalla.
   3. suostumus          — kutsuttu / odottaa / ilman eriteltynä (kanoninen ehto = functions/suostumus.js).
   4. kattavuus          — D125 kattavuusportti (≥ 2/3 joukkueista TAI ≥ 70 % pelaajista), D116-periaate: alle rajan ei lukua.
   5. aloitusopas        — YKSI opas, yksi tila (ensimmäinen testi kuittaa vaiheen).
   6. poikkeamaPortti    — §28-portti (kypsyysvahti = tm_idp.js idpKypsyysEstetty); D1 = 1,0 = asteikon alaraja.
   7. hiddenGemPortti    — §28-portti Hidden Gem -ehdokkaille (PHV-mittaus + D1-alarajan varmistus).
   8. rajaaEhdotukset / ehdotusVanhentunut — D134 (Koti ≤ 3, Tilanne ≤ 5, kuittaamaton vanhenee 14 pv:ssä).
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var KOTI_MAX_SIGNAALIT = 3;          // D134 / D115
  var TILANNE_MAX_EHDOTUKSET = 5;      // D134
  var EHDOTUS_VANHENEE_PV = 14;        // D134
  var KATTAVUUS_JOUKKUE_OSUUS = 2 / 3; // D125 (oletus)
  var D1_ALARAJA = 1;                  // eerikkilaTaso() palauttaa 1 kaikelle heikoimman rajan alittavalle mitatulle arvolle

  function _req(g, f) { try { return (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(f) : (root && root[g]); } catch (e) { return root && root[g]; } }
  /* D125-raja (70 %) tulee lib/tm_normisto.js:stä (LUKITUT.KATTAVUUS_PELAAJA_PROS) — sama kuin lib/tm_tasovari.js tmKattavuus; joukkue "katettu" = sama osuus jäsenistä mitattu */
  function _pelaajaOsuus() { var N = _req('TM_NORMISTO', './tm_normisto.js'); return (N && N.LUKITUT && typeof N.LUKITUT.KATTAVUUS_PELAAJA_PROS === 'number' ? N.LUKITUT.KATTAVUUS_PELAAJA_PROS : 70) / 100; }
  var KATTAVUUS_PELAAJA_OSUUS = _pelaajaOsuus(), JOUKKUE_KATETTU_OSUUS = KATTAVUUS_PELAAJA_OSUUS;
  function _PHV() { return _req('TM_PHV', './tm_phv_tila.js') || root || {}; }
  function _num(x) { return typeof x === 'number' && isFinite(x); }

  /* ── 1. YKSI TOIMENPIDELASKURI ─────────────────────────────────────────── */
  function toimenpideMaara(kortit) { return Array.isArray(kortit) ? kortit.length : 0; }

  /* ── 9. AVOIN TESTI — YKSI MÄÄRITELMÄ (audit 27 §3 P0, PR 0) ────────────────────────────────────────────────
     Juurisyy: Masterin Tänään näytti "Avoimet testit 1", Testit-sivu "Ei avoimia testitapahtumia" — badge/mittari laski koko seuran, sivu vain valitun joukkueen tapahtumat.
     Avoin = tila ≠ 'suljettu' JA kuuluu valittuun joukkueeseen (joukkueeton = seuratason tapahtuma, kuuluu kaikille; ei valintaa = kaikki). Kaikki Masterin laskurit ja listat kutsuvat tätä. */
  /* PR 1e-B1: joukkue = { id, nimi } | merkkijono. Tunniste ratkaisee; joukkue_nimi vain jos tapahtumassa ei ole tunnistetta (tm_joukkue.js tmTapahtumaOsuuJoukkueeseen). */
  function _JK() { try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./tm_joukkue.js'); } catch (e) { /* selain */ } return root || {}; }
  function testiKuuluuJoukkueelle(t, joukkue) { var j = joukkue && typeof joukkue === 'object' && !Array.isArray(joukkue) ? ((joukkue.id != null && joukkue.id !== '') || (joukkue.nimi != null && joukkue.nimi !== '') ? joukkue : null) : joukkue; return !j || (!t.joukkue && !t.joukkue_nimi && !(t.joukkueet && t.joukkueet.length)) || _JK().tmTapahtumaOsuuJoukkueeseen(t, j); }
  function avoimetTestit(testitapahtumat, joukkue) { return (Array.isArray(testitapahtumat) ? testitapahtumat : []).filter(function (t) { return !!t && t.tila !== 'suljettu' && testiKuuluuJoukkueelle(t, joukkue); }); }

  /* ── 8. D134 ───────────────────────────────────────────────────────────── */
  function rajaaEhdotukset(lista, max) {
    var a = Array.isArray(lista) ? lista : [];
    var m = max == null ? KOTI_MAX_SIGNAALIT : max;
    return { nakyvat: a.slice(0, m), lisaa: Math.max(0, a.length - m) };
  }
  function _ms(luotu) {
    if (luotu == null) return null;
    if (typeof luotu === 'number') return luotu;
    if (typeof luotu.toMillis === 'function') return luotu.toMillis();
    if (typeof luotu.toDate === 'function') return luotu.toDate().getTime();
    if (typeof luotu.seconds === 'number') return luotu.seconds * 1000;
    var t = new Date(luotu).getTime();
    return isFinite(t) ? t : null;
  }
  /* Tuntematon luontiaika → EI vanhentunut (ei piiloteta ehdotusta arvauksella). */
  function ehdotusVanhentunut(luotu, nytMs) {
    var t = _ms(luotu);
    if (t == null || nytMs == null) return false;
    return (nytMs - t) > EHDOTUS_VANHENEE_PV * 86400000;
  }
  /* "Samaa ehdotusta ei tuoteta uudelleen ennen kuin data muuttuu" (D134): vanhentunut ehdotus estää saman
     (signaali|joukkue|teksti) -yhdistelmän; teksti kantaa lukumäärät → datan muuttuessa teksti muuttuu → uusi ehdotus sallitaan.
     avoimet = KAIKKI haetut ehdotukset (myös vanhentuneet). Palauttaa avain→true -kartan. */
  /* PR 2d: joukkueen kirjoitusasu normalisoidaan (sama kuin lib/tm_valvonta.js normJoukkue / K1): "t12" ja "T12" ovat sama joukkue → eivät tuota uutta varianttia. */
  function _joukkueAvain(j) { return String(j == null ? '' : j).toLowerCase().replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function _perusAvain(r) { return (r.signaali || '') + '|' + _joukkueAvain(r.joukkue); }
  function ehdotusEste(avoimet, nytMs) {
    var o = {};
    (avoimet || []).forEach(function (t) {
      var perus = _perusAvain(t);
      if (ehdotusVanhentunut(t.luotu, nytMs)) o[perus + '|' + (t.teksti || '')] = true;   // vanhentunut: vain täsmälleen sama teksti estää
      else o[perus] = true;                                                              // tuore: signaali+joukkue estää (nykyinen dedup)
    });
    return o;
  }
  function ehdotusEstetty(este, r) {
    var perus = _perusAvain(r);
    return !!(este[perus] || este[perus + '|' + (r.teksti || '')]);
  }
  /* Merkitsee ehdotuksen estetyksi (saman kierroksen sisäiset tuplat; sama normalisoitu avain kuin ehdotusEste). */
  function ehdotusEsteLisaa(este, r) { este[_perusAvain(r)] = true; }

  /* ── 2. HARJOITETTAVUUSKARTOITUS ───────────────────────────────────────── */
  /* joukkueMap = { joukkueenNimi: [pelaajat] } (VP: _pRyhmiteltyJoukkueittain). Pelaaja voi olla usealla joukkueella (§7.18) →
     pelaajaluku lasketaan UNIIKEISTA pelaajista (id), joukkueluku joukkueista joissa KUKAAN jäsen ei ole kartoitettu. */
  function onKartoitettu(p) { return !!p && p.flei_viimeisin != null; }
  function _avain(p, i) { return p && p.id != null ? 'i:' + p.id : 'x:' + i; }
  function kartoitus(joukkueMap) {
    var nimet = Object.keys(joukkueMap || {}), uniikit = {}, joukkueYht = 0, joukkueIlman = 0, n = 0;
    nimet.forEach(function (nimi) {
      var jasenet = joukkueMap[nimi] || [];
      if (!jasenet.length) return;
      joukkueYht++;
      if (jasenet.every(function (p) { return !onKartoitettu(p); })) joukkueIlman++;
      jasenet.forEach(function (p, i) { var k = _avain(p, nimi + '#' + i); if (!uniikit[k]) { uniikit[k] = 1; n++; } });
    });
    var ilman = 0, seen = {};
    nimet.forEach(function (nimi) { (joukkueMap[nimi] || []).forEach(function (p, i) { var k = _avain(p, nimi + '#' + i); if (seen[k]) return; seen[k] = 1; if (!onKartoitettu(p)) ilman++; }); });
    return { joukkueYht: joukkueYht, joukkueIlman: joukkueIlman, pelaajaYht: n, pelaajaIlman: ilman };
  }

  /* ── 3. SUOSTUMUS ──────────────────────────────────────────────────────── */
  /* Kanoninen ehto = lib/tm_suostumus.js (B9): annettu = ei peruttu JA (suostumusTila==='annettu' TAI suostumus.annettu). peruttu = suostumus peruttu (myös jos uusi kutsu odottaa).
     pilotti = tuotu, odottaa = kutsu lähetetty (ei vastausta). Puuttuva tila = tuotu (EI kutsuttu).
       tuotu     = kaikki seuran pelaajat
       kutsuttu  = kutsu lähetetty (odottaa + annettu)
       odottaa   = kutsuttu, ei vielä suostumusta
       annettu   = suostumus annettu
       ilman     = tuotu − annettu (kaikki joilla ei ole suostumusta; sisältää kutsumattomat)
       eiKutsuttu = tuotu − kutsuttu */
  function suostumusAnnettu(p) { return !!p && (p.suostumusTila !== 'peruttu' && !(p.suostumus && p.suostumus.peruttu) && (p.suostumusTila === 'annettu' || !!(p.suostumus && p.suostumus.annettu))); }
  function suostumusPeruttu(p) { return !!p && (p.suostumusTila === 'peruttu' || !!(p.suostumus && p.suostumus.peruttu)); }
  function suostumus(pelaajat) {
    var P = Array.isArray(pelaajat) ? pelaajat : [], annettu = 0, odottaa = 0, peruttu = 0;
    P.forEach(function (p) { if (suostumusAnnettu(p)) annettu++; else if (suostumusPeruttu(p)) peruttu++; else if (p && p.suostumusTila === 'odottaa') odottaa++; });
    var kutsuttu = annettu + odottaa;
    return { tuotu: P.length, kutsuttu: kutsuttu, odottaa: odottaa, annettu: annettu, peruttu: peruttu, ilman: P.length - annettu, eiKutsuttu: P.length - kutsuttu - peruttu,
             konversio: kutsuttu > 0 ? Math.round(annettu / kutsuttu * 100) : null };
  }

  /* ── 4. KATTAVUUSPORTTI (D125) ─────────────────────────────────────────── */
  /* pelaajat = uniikit pelaajat, joukkueMap = {nimi:[pelaajat]}, mitattuFn(p) → bool.
     riittava = (mitattuja ≥ 70 % pelaajista) TAI (katettuja joukkueita ≥ 2/3). Kokonaislukuvertailu (ei liukulukua).
     Teksti "mitattu X/Y" (D125) — alle rajan seuratason lukua EI näytetä (D116:n periaate). */
  function kattavuus(pelaajat, joukkueMap, mitattuFn, opts) {
    opts = opts || {};
    var oJ = opts.joukkue != null ? opts.joukkue : KATTAVUUS_JOUKKUE_OSUUS, oP = opts.pelaaja != null ? opts.pelaaja : _pelaajaOsuus();
    var P = Array.isArray(pelaajat) ? pelaajat : [], n = 0;
    P.forEach(function (p) { if (mitattuFn(p)) n++; });
    var nimet = Object.keys(joukkueMap || {}).filter(function (j) { return (joukkueMap[j] || []).length > 0; }), jN = 0;
    nimet.forEach(function (j) {
      var js = joukkueMap[j], m = 0; js.forEach(function (p) { if (mitattuFn(p)) m++; });
      if (m >= _pelaajaOsuus() * js.length) jN++;
    });
    var EPS = 1e-9;
    var riittava = P.length > 0 && (n >= oP * P.length - EPS || (nimet.length > 0 && jN >= oJ * nimet.length - EPS));
    return { riittava: riittava, n: n, yht: P.length, joukkueN: jN, joukkueYht: nimet.length,
             pelaajaTeksti: 'mitattu ' + n + '/' + P.length, joukkueTeksti: 'mitattu ' + jN + '/' + nimet.length + ' joukkueelta' };
  }

  /* ── 5. YKSI ALOITUSOPAS ───────────────────────────────────────────────── */
  /* ctx = { pelaajat, tapahtumat, valmentajat, kayty:{koti,raportointi}, harjarvio, mentoriLahetetty }. Askeleiden järjestys ja
     sisältö ovat OPPAAN totuus: Koti ja Tilanne renderöivät saman tilan. "valmis" vasta kun kaikki askeleet tehty (4/5 ≠ valmis).
     Ensimmäinen testitapahtuma tai ensimmäinen mittaus kuittaa askeleen 1 → tila päivittyy testin luonnista. */
  function aloitusopas(ctx) {
    ctx = ctx || {};
    var P = ctx.pelaajat || [], V = ctx.valmentajat || [], T = ctx.tapahtumat || [], K = ctx.kayty || {};
    var mitattu = P.some(function (p) { return p.flei_viimeisin != null || p.tki_viimeisin != null || p.hh_taso != null || p.hh_viimeisin != null; });
    var askeleet = [
      { avain: 'testi',      ok: mitattu || T.length > 0 },
      { avain: 'pulssi',     ok: !!K.koti },
      { avain: 'arviointi',  ok: !!ctx.harjarvio },
      { avain: 'raportti',   ok: !!K.raportointi },
      { avain: 'mentorointi', ok: !!ctx.mentoriLahetetty || V.some(function (v) { return v.mentorointiPvt === 0; }) }
    ];
    var tehty = askeleet.filter(function (a) { return a.ok; }).length, seuraava = null;
    for (var i = 0; i < askeleet.length; i++) { if (!askeleet[i].ok) { seuraava = askeleet[i].avain; break; } }
    return { askeleet: askeleet, tehty: tehty, yht: askeleet.length, valmis: tehty === askeleet.length, seuraava: seuraava };
  }

  /* ── 6. §28-PORTTI POIKKEAMILLE + D1 = 1,0 ─────────────────────────────── */
  /* D1-ARVO 1,0 (selvitys): laskeD1Osaindeksit → eerikkilaTaso() palauttaa 1 KAIKELLE arvolle, joka on heikointa normirajaa huonompi
     (viimeinen `return 1`), mutta 0 kun arvoa ei ole. 1,0 on siis MITATUSTA arvosta laskettu asteikon ALARAJA (todellinen taso voi olla
     matalampi) — ei puuttuvan datan oletus. Raaka-arvot tarkistaa scripts/d1_alaraja_tarkistus.js.

     KYPSYYSVAHTI = YKSI LÄHDE: lib/tm_idp.js idpKypsyysEstetty(avain, tmPhvTila(p)) (§14 / §28). Se estää PRE/LAH-pelaajan heikon
     speed/acceleration/endurance/power-osa-alueen. Lisäys tässä: PHV 'tuntematon' käsitellään estettynä (Teron linjaus: kypsyyttä
     varmentamatta fyysistä heikkoutta ei tulkita) — vahdin oma lista ja osa-alue→avain-kartta (IDP_OSA_AVAIN) tulevat tm_idp.js:stä. */
  var FYSIKAALISET = { kiihdytys: 1, maksinopeus: 1, voima: 1, ketteryys: 1, aerobinen: 1 };
  var AVAINTESTIT = ['lin30m', 'cmj', 'mas'];

  function _IDP() {
    try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./tm_idp.js'); } catch (e) { /* selain */ }
    return root || {};
  }
  function _phvTila(p) { var f = _PHV().tmPhvTila || (root && root.tmPhvTila); return typeof f === 'function' ? f(p) : 'tuntematon'; }
  /* osaAlue = laskeD1Osaindeksit-avain (kiihdytys…). true = kypsyysvaihe ei salli tulkintaa. */
  function kypsyysEstetty(osaAlue, p) {
    var I = _IDP(), avain = I.IDP_OSA_AVAIN && I.IDP_OSA_AVAIN[osaAlue];
    if (typeof I.idpKypsyysEstetty !== 'function' || !I.IDP_OSA_AVAIN) return true;   // K2/§28 FAIL-CLOSED: kypsyysvahdin lib (tm_idp.js) ei ole ladattu → ESTETTY (ennen: false = ei estetty → laiska lataus olisi voinut näyttää PRE/LAH-pelaajalle gated-sisältöä)
    if (!avain) return false;   // osa-alue ei ole kypsyysrajattu
    var tila = _phvTila(p);
    if (I.idpKypsyysEstetty(avain, tila)) return true;                                  // mitattu PRE/LAH
    return tila === 'tuntematon' && !!(I.IDP_KYPSYYS_GATED && I.IDP_KYPSYYS_GATED[avain]);   // mittaamaton
  }

  /* poikkeamat = laskeJoukkuePoikkeamat()-tulos yhdelle joukkueelle, jasenet = joukkueen pelaajat. Palauttaa uuden listan.
     Lisäkentät: alaraja (bool) · kypsyysEstetty ({n,yht}|null). Jos osa-alueen heikkous on estetty ENEMMISTÖLLÄ jäsenistä → vakavuus 'info'. */
  function poikkeamaPortti(poikkeamat, jasenet) {
    var J = jasenet || [], yht = J.length;
    return (poikkeamat || []).map(function (x) {
      var o = {}; for (var k in x) o[k] = x[k];
      o.alaraja = false; o.kypsyysEstetty = null;
      if ((x.tyyppi === 'alle_normin' || x.tyyppi === 'profiilipoikkeama') && FYSIKAALISET[x.osaAlue]) {
        if (_num(x.arvo) && x.arvo <= D1_ALARAJA) { o.alaraja = true; if (o.vakavuus === 'punainen') o.vakavuus = 'amber'; }
        var n = 0; J.forEach(function (p) { if (kypsyysEstetty(x.osaAlue, p)) n++; });
        if (n * 2 > yht && !x.ikavaiheOdotettu) { o.kypsyysEstetty = { n: n, yht: yht }; o.vakavuus = 'info'; }
      }
      return o;
    });
  }

  /* ── 7. §28-PORTTI HIDDEN GEM -EHDOKKAILLE ─────────────────────────────── */
  /* PHV-ehto tmPhvTila():sta: 'tuntematon' PHV-ikkunassa → ei ehdokaslistaan. Lisäksi D1 ≤ 1,0 vaatii vähintään kaksi plausiibelia avaintestiä. */
  function avaintestejaMitattu(p) {
    var hh = (p && p.hh_viimeisin) || {}, n = 0;
    AVAINTESTIT.forEach(function (t) { if (_num(hh[t]) && hh[t] > 0) n++; });
    return n;
  }
  function hiddenGemPortti(p, d1) {
    var ikkunassa = _PHV().tmPhvIkkunassa || (root && root.tmPhvIkkunassa);
    if (_phvTila(p) === 'tuntematon' && (typeof ikkunassa !== 'function' || ikkunassa(p))) return { sallittu: false, syy: 'phv_puuttuu' };
    if (_num(d1) && d1 <= D1_ALARAJA && avaintestejaMitattu(p) < 2) return { sallittu: false, syy: 'alaraja' };
    return { sallittu: true, syy: null };
  }

  var API = {
    KOTI_MAX_SIGNAALIT: KOTI_MAX_SIGNAALIT, TILANNE_MAX_EHDOTUKSET: TILANNE_MAX_EHDOTUKSET, EHDOTUS_VANHENEE_PV: EHDOTUS_VANHENEE_PV,
    KATTAVUUS_JOUKKUE_OSUUS: KATTAVUUS_JOUKKUE_OSUUS, KATTAVUUS_PELAAJA_OSUUS: KATTAVUUS_PELAAJA_OSUUS, D1_ALARAJA: D1_ALARAJA,
    toimenpideMaara: toimenpideMaara, rajaaEhdotukset: rajaaEhdotukset, ehdotusVanhentunut: ehdotusVanhentunut, ehdotusEste: ehdotusEste, ehdotusEstetty: ehdotusEstetty, ehdotusEsteLisaa: ehdotusEsteLisaa,
    onKartoitettu: onKartoitettu, kartoitus: kartoitus, suostumusAnnettu: suostumusAnnettu, suostumus: suostumus, kattavuus: kattavuus, aloitusopas: aloitusopas,
    kypsyysEstetty: kypsyysEstetty, poikkeamaPortti: poikkeamaPortti, avaintestejaMitattu: avaintestejaMitattu, hiddenGemPortti: hiddenGemPortti,
    testiKuuluuJoukkueelle: testiKuuluuJoukkueelle, avoimetTestit: avoimetTestit
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.TM_KOTI_LUVUT = API;
})(typeof window !== 'undefined' ? window : null);
