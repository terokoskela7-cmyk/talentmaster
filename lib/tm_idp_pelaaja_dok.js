/* ════════════════════════════════════════════════════════════════════════
   tm_idp_pelaaja_dok.js — Vaihe 1 · PR 1f-1: pelaajan IDP-dokumentti `idp_pelaaja/{vuosi}` (§7.22) + sitoumuksen kaksoiskirjoitus.
   Ongelma (inventaario, löydös 7): `idp_kausi/{vuosi}.tavoitteet[]` on pelaajan luettavissa ja sisältää A-sisältöä (perustelu.teksti, kypsyysvaroitus, ankkuri_7030, mittari, lahto, tavoitearvo, arviot[].arvo).
   Ratkaisu: pelaajalle oma dokumentti `seurat/{sid}/pelaajat/{pid}/idp_pelaaja/{vuosi}` = { tavoitteet: [puhdistettu tavoite], pelaaja_sitoumus, paivitetty }. Henkilökunta kirjoittaa kumpaankin samassa batchissa (dual-write); raaka pysyy idp_kausi:ssa.
   Puhdistettu tavoite: { status, fokus:{nimi}, kuvaus, pelaajan_tavoite, perustelu:{pelilause}, mitattava, arviot:[{ win, pelaajan_note }] } — ei lukuja. `win` ja `mitattava` lasketaan TÄSSÄ samalla säännöllä kuin tmPelaajaKaari
   (lib/tm_idp_pelaaja.js), joten §7.22-näkymä on identtinen raa'alla ja puhdistetulla tavoitteella (testi).
   LIPPU `LIPPU.kirjoitus` (oletus PÄÄLLÄ lipun käännön PR:stä alkaen; peruutus = false + ?v ylös) ohjaa kirjoituksen JA dual-readin (lukija: tmIdpPelaajaValitse). Lippu pois (peruutus) → kirjoitus täsmälleen kuten ennen. Kirjoittajat kytketään 1f-2:ssa (henkilökunta), 1f-3:ssa (pelaaja).
   · tmIdpTavoiteJaa(t)                     → puhdistettu tavoite | null (hylatty/vaihdettu → null)
   · tmIdpPelaajaTavoitteet(arr)            → puhdistettu taulukko (järjestys säilyy)
   · tmIdpPelaajaOsa(arr, deps)             → { tavoitteet, paivitetty } | null (lippu pois)
   · tmIdpPelaajaLisaa(kohde, db, sid, pid, vuosi, arr, deps) → true/false: lisää idp_pelaaja-kirjoituksen batchiin/transaktioon (mergeFields → pelaaja_sitoumus säilyy)
   · tmIdpPelaajaVarapolulla(deps, fn)      → fn(mukaan); permission-denied (Rules v3.71 ei käytössä) → uusi yritys ilman idp_pelaaja:a + console.warn
   · tmIdpSitoumusKirjoita(db, sid, pid, vuosi, sit, deps) → sitoumus idp_kausi:hin (kuten ennen) + idp_pelaaja:an (lippu päällä, yksi batch; permission-denied → vain idp_kausi)
   · tmIdpPelaajaValitse(pelaajaData, kausiData, deps) → dual-read: lippu päällä idp_pelaaja voittaa, muuten (tai puuttuessa) idp_kausi
   · tmIdpSitoumusLataa(db, sid, pid, vuosi, kausiData, deps) → Promise<{ sit, vuosi }>: VUODENVAIHDE-lukija (kuluva → edellinen vuosi; ks. alla) — kaikki lukijat käyttävät tätä, kirjoitus palautettuun vuoteen
   · tmIdpPelaajaLueSitoumus(db, sid, pid, vuosi, kausiData, deps) → Promise<sitoumus|null>: henkilökunnan lukija (lippu pois = ei lisäkyselyä; virhe → idp_kausi)
   Dual-export: module.exports || window.TM_IDP_PELAAJA_DOK.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var LIPPU = { kirjoitus: true };
  var KOKOELMA = 'idp_pelaaja', KAUSI = 'idp_kausi';
  function _olio(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function _paalla(deps) { if (deps && deps.idpPelaajaKirjoitus !== undefined && deps.idpPelaajaKirjoitus !== null) return !!deps.idpPelaajaKirjoitus; return !!LIPPU.kirjoitus; }
  function _txt(x) { return typeof x === 'string' ? x : ''; }

  /* Sama sääntö kuin tmPelaajaKaari: mitattava = yksikkö ei 'taso'/'vapaa'; win = mitattavalle abs-parannus > 0, muuten pelaajan oma fiilis (≥3 tai ei annettu). */
  function _absParannus(t, arvo) {
    var mit = (t && t.mittari) || {}, la = t && t.lahto ? t.lahto.arvo : null;
    if (arvo == null || la == null) return null;
    return (mit.suunta === 'pienempi') ? (la - arvo) : (arvo - la);
  }
  function tmIdpTavoiteJaa(t) {
    if (!_olio(t) || !_olio(t.fokus)) return null;
    var status = t.status || 'aktiivinen';
    if (status === 'hylatty' || status === 'vaihdettu') return null;
    var yks = (t.mittari && t.mittari.yksikko) || '', mitattava = (yks !== 'taso' && yks !== 'vapaa');
    var ulos = {
      status: status, fokus: { nimi: _txt(t.fokus.nimi) }, kuvaus: _txt(t.kuvaus), pelaajan_tavoite: _txt(t.pelaajan_tavoite),
      perustelu: { pelilause: _olio(t.perustelu) ? _txt(t.perustelu.pelilause) : '' }, mitattava: mitattava, arviot: []
    };
    (Array.isArray(t.arviot) ? t.arviot : []).forEach(function (a) {
      a = a || {};
      var abs = mitattava ? _absParannus(t, a.arvo) : null;
      var win = mitattava ? (abs != null && abs > 0) : (a.pelaajan_arvio == null || a.pelaajan_arvio >= 3);
      ulos.arviot.push({ win: win, pelaajan_note: _txt(a.pelaajan_note) });
    });
    return ulos;
  }
  function tmIdpPelaajaTavoitteet(arr) {
    var ulos = []; (Array.isArray(arr) ? arr : []).forEach(function (t) { var j = tmIdpTavoiteJaa(t); if (j) ulos.push(j); }); return ulos;
  }
  function tmIdpPelaajaOsa(arr, deps) {
    deps = deps || {}; if (!_paalla(deps) || !Array.isArray(arr)) return null;
    return { tavoitteet: tmIdpPelaajaTavoitteet(arr), paivitetty: deps.nytISO || new Date().toISOString() };
  }
  function _pelRef(db, sid, pid) { return db.collection('seurat').doc(sid).collection('pelaajat').doc(pid); }
  function tmIdpPelaajaLisaa(kohde, db, sid, pid, vuosi, arr, deps) {
    var o = tmIdpPelaajaOsa(arr, deps); if (!o || !vuosi) return false;
    kohde.set(_pelRef(db, sid, pid).collection(KOKOELMA).doc(String(vuosi)), o, { mergeFields: ['tavoitteet', 'paivitetty'] }); return true;
  }
  function tmIdpPelaajaVarapolulla(deps, fn) {
    var mukaan = _paalla(deps || {});
    return Promise.resolve().then(function () { return fn(mukaan); }).catch(function (e) {
      if (mukaan && e && e.code === 'permission-denied' && !(deps && deps.varapolku === false)) { console.warn('[tm_idp_pelaaja_dok] idp_pelaaja ei kirjoitettavissa (Rules v3.71 ei vielä käytössä?) — tallennettu vain idp_kausi:hin:', e.message); return fn(false); }
      throw e;
    });
  }
  /* sit = pelaaja_sitoumus-olio (nested merge kuten ennen: set({pelaaja_sitoumus}, {merge:true})). deps.kausiLisa = lisäkentät vain idp_kausi:hin (esim. paivitetty VP:n vahvistuksessa).
     Lippu pois → täsmälleen vanha yksittäinen idp_kausi-set. Päällä → YKSI batch; permission-denied → vain idp_kausi (vanha polku) + varoitus. */
  function tmIdpSitoumusKirjoita(db, sid, pid, vuosi, sit, deps) {
    deps = deps || {}; var p = _pelRef(db, sid, pid), kausiData = Object.assign({ pelaaja_sitoumus: sit }, _olio(deps.kausiLisa) ? deps.kausiLisa : {});
    function vanha() { return p.collection(KAUSI).doc(String(vuosi)).set(kausiData, { merge: true }); }
    if (!_paalla(deps)) return vanha();
    function kaksi() {
      var b = db.batch(); b.set(p.collection(KAUSI).doc(String(vuosi)), kausiData, { merge: true });
      b.set(p.collection(KOKOELMA).doc(String(vuosi)), { pelaaja_sitoumus: sit, paivitetty: deps.nytISO || new Date().toISOString() }, { merge: true }); return b.commit();
    }
    return kaksi().catch(function (e) {
      if (e && e.code === 'permission-denied' && deps.varapolku !== false) { console.warn('[tm_idp_pelaaja_dok] idp_pelaaja ei kirjoitettavissa (Rules v3.71 ei vielä käytössä?) — sitoumus vain idp_kausi:hin:', e.message); return vanha(); }
      throw e;
    });
  }
  /* DUAL-READ. pelaajaData = idp_pelaaja/{vuosi}.data() | null, kausiData = idp_kausi/{vuosi}.data() | null. → { tavoitteet, pelaaja_sitoumus, lahde:'pelaaja'|'kausi'|null }.
     Lippu päällä ja idp_pelaaja olemassa → sen tavoitteet (puhdistettu). Muuten idp_kausi sellaisenaan (kuten ennen); sitoumus samalla säännöllä, kumpikin puuttuessa varalle toiselta. */
  function tmIdpPelaajaValitse(pelaajaData, kausiData, deps) {
    var pd = _olio(pelaajaData) ? pelaajaData : null, kd = _olio(kausiData) ? kausiData : null;
    if (_paalla(deps || {}) && pd) {
      return { tavoitteet: Array.isArray(pd.tavoitteet) ? pd.tavoitteet : (kd && Array.isArray(kd.tavoitteet) ? kd.tavoitteet : null), pelaaja_sitoumus: pd.pelaaja_sitoumus || (kd && kd.pelaaja_sitoumus) || null, lahde: 'pelaaja' };
    }
    if (kd) return { tavoitteet: Array.isArray(kd.tavoitteet) ? kd.tavoitteet : null, pelaaja_sitoumus: kd.pelaaja_sitoumus || null, lahde: 'kausi' };
    return { tavoitteet: null, pelaaja_sitoumus: null, lahde: null };
  }

  /* Henkilökunnan sitoumuslukija: palauttaa pelaaja_sitoumus-olion. Lippu pois → idp_kausi:n arvo sellaisenaan (ei lisäkyselyä). Päällä → luetaan idp_pelaaja/{vuosi} ja valitaan tmIdpPelaajaValitse:lla (idp_pelaaja voittaa);
     lukuvirhe (Rules v3.71 puuttuu / verkko) ei kaada: palataan idp_kausi:n arvoon. kausiData = jo luettu idp_kausi/{vuosi}.data() | null. → Promise<sitoumus | null> */
  function tmIdpPelaajaLueSitoumus(db, sid, pid, vuosi, kausiData, deps) {
    var kd = _olio(kausiData) ? kausiData : null, vanha = (kd && kd.pelaaja_sitoumus) || null;
    if (!_paalla(deps || {}) || !db || !vuosi) return Promise.resolve(vanha);
    return Promise.resolve().then(function () { return _pelRef(db, sid, pid).collection(KOKOELMA).doc(String(vuosi)).get(); }).then(function (s) {
      return tmIdpPelaajaValitse(s && s.exists ? s.data() : null, kd, deps).pelaaja_sitoumus || null;
    }, function (e) { console.warn('[tm_idp_pelaaja_dok] idp_pelaaja-luku epäonnistui — käytetään idp_kausi:a:', e && (e.code || e.message)); return vanha; });
  }

  /* VUODENVAIHDE (PM 25.12.2026): sitoumus säilyy kalenterivuoden yli kuten kausitavoite (idpValitseKausidokista). YKSI lukija kaikille (Pelaaja, VP, Master, Kehitystyöpöytä, Seura).
     Sääntö: kuluvan vuoden sitoumus voittaa, jos siinä on sitoumus_pvm; muuten edellinen vuosi samalla ehdolla. Pelkkä vahvistus ilman sitoumus_pvm:ää EI ole sitoumus (→ ohitetaan).
     EI TURHIA LUKUJA: edellinen vuosi luetaan vain, kun pelaajadokumentin pikakenttä idp_sitoumus_pvm (deps.sitoumusPvm) on edelliseltä vuodelta (Helsingin vuosi); kenttä puuttuu tai on kuluvalta vuodelta → 0 lisälukua.
     deps.nytSit (valinnainen) = jo ratkaistu kuluvan vuoden sitoumus (esim. Pelaaja_v7:n oma dual-read) → kuluvaa vuotta ei lueta uudelleen.
     → Promise<{ sit: sitoumus | null, vuosi: 'YYYY' }>. KIRJOITUS menee AINA palautettuun vuoteen (ei koskaan automaattisesti kuluvaan: muuten syntyisi vajaa sitoumus uuteen vuoteen / Rules: pelaaja luo vain vahvistettu_pvm == null). */
  function _onSit(x) { return _olio(x) && !!x.sitoumus_pvm; }
  function _helsinkiVuosi(iso) {
    var d = new Date(iso); if (isNaN(d.getTime())) return null;
    try { return String(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Helsinki', year: 'numeric' }).format(d)); } catch (e) { return String(d.getUTCFullYear()); }
  }
  function tmIdpSitoumusLataa(db, sid, pid, vuosi, kausiData, deps) {
    deps = deps || {}; vuosi = String(vuosi); var ed = String(Number(vuosi) - 1), tyhja = { sit: null, vuosi: vuosi };
    var nyt = deps.nytSit !== undefined ? Promise.resolve(deps.nytSit || null) : tmIdpPelaajaLueSitoumus(db, sid, pid, vuosi, kausiData, deps);
    return nyt.then(function (s) {
      if (_onSit(s)) return { sit: s, vuosi: vuosi };
      if (!db || !deps.sitoumusPvm || _helsinkiVuosi(deps.sitoumusPvm) !== ed) return tyhja;   // pikakenttä ei osoita edelliseen vuoteen → ei lisälukua
      return Promise.resolve().then(function () { return _pelRef(db, sid, pid).collection(KAUSI).doc(ed).get(); })
        .then(function (sn) { return sn && sn.exists ? sn.data() : null; }, function () { return null; })   // idp_kausi-luku epäonnistuu (Rules) → idp_pelaaja hoitaa
        .then(function (kdEd) { return tmIdpPelaajaLueSitoumus(db, sid, pid, ed, kdEd, deps); })
        .then(function (se) { return _onSit(se) ? { sit: se, vuosi: ed } : tyhja; });
    });
  }

  /* KIRJOITUSKOHDE (pelaajan oma tallennus): sama jakso → SAMA vuosi josta sitoumus luettiin (vahvistus säilyy; Rules: update ei saa muuttaa vahvistettu_pvm:ää); uusi jakso → kuluva vuosi. Jos luettu vuosi on toinen kuin kohdevuosi,
     vahvistus EI kopioidu uuteen dokumenttiin (Rules: luonti vain kun vahvistettu_pvm == null) → vahvistettu_pvm / vahvistettu_jakso_alkoi / vahvistaja_rooli = null. Sama vuosi → sit sellaisenaan (vanha käytös). → { vuosi, sit } (sit = kopio). */
  function tmIdpSitoumusKohde(luettuVuosi, nytVuosi, samaJakso, sit) {
    var vuosi = (samaJakso && luettuVuosi) ? String(luettuVuosi) : (nytVuosi != null ? String(nytVuosi) : (luettuVuosi ? String(luettuVuosi) : null)), ulos = Object.assign({}, sit);
    if (luettuVuosi && vuosi !== String(luettuVuosi)) { ulos.vahvistettu_pvm = null; ulos.vahvistettu_jakso_alkoi = null; ulos.vahvistaja_rooli = null; }
    return { vuosi: vuosi, sit: ulos };
  }

  /* VUODENVAIHDE · SEURAN KEHITYSTILANNE (PM 25.12.2026): kuluvan vuoden idp_kausi-dokumentissa ei ole voimassa olevaa tavoitetta (IDP_VOIMASSA, tm_idp.js idpJaaVoimassaJaEhdotus — sama sääntö kuin idpValitseKausidokista) →
     edellisen vuoden VOIMASSA OLEVAT tavoitteet (status aktiivinen | jatkuu) lasketaan mukaan. Saavutettu/päätetty/vaihdettu/hylätty/ehdotettu EI siirry uuden vuoden lukuihin. Kuluvan vuoden oma voimassa oleva tavoite → edellistä ei oteta (ei kaksinkertaista).
     EI TURHIA LUKUJA: edellinen vuosi luetaan vain, kun pelaajadokumentin pikakenttä idp_tila (p.idp_tila) on aktiivinen/jatkuu; muuten 0 lisälukua. → Promise<{ tavoitteet: [...], edellinen: bool }> (tavoitteet = kuluva + siirtyneet). */
  var SIIRTYVAT = ['aktiivinen', 'jatkuu'];
  function _idpApu() { return (typeof idpJaaVoimassaJaEhdotus === 'function') ? { jaa: idpJaaVoimassaJaEhdotus } : (typeof require === 'function' ? { jaa: require('./tm_idp.js').idpJaaVoimassaJaEhdotus } : null); }
  function tmIdpKausiTavoitteetVuodenvaihde(db, sid, pelaaja, vuosi, nytDoc, deps) {
    var nyt = (_olio(nytDoc) && Array.isArray(nytDoc.tavoitteet)) ? nytDoc.tavoitteet : [], apu = _idpApu(), tulos = { tavoitteet: nyt, edellinen: false }, ed = String(Number(vuosi) - 1);
    if (!apu || !db || (deps && deps.vuodenvaihde === false)) return Promise.resolve(tulos);
    if (apu.jaa(nyt).tavoite) return Promise.resolve(tulos);
    if (!pelaaja || SIIRTYVAT.indexOf(pelaaja.idp_tila) < 0) return Promise.resolve(tulos);   // pikakenttä ei kerro voimassa olevaa tavoitetta → ei lukua
    return Promise.resolve().then(function () { return _pelRef(db, sid, pelaaja.id).collection(KAUSI).doc(ed).get(); }).then(function (sn) {
      var siirtyva = (sn && sn.exists && Array.isArray((sn.data() || {}).tavoitteet) ? sn.data().tavoitteet : []).filter(function (t) { return t && SIIRTYVAT.indexOf(t.status) >= 0; });
      return siirtyva.length ? { tavoitteet: nyt.concat(siirtyva), edellinen: true } : tulos;
    }, function () { return tulos; });   // lukuvirhe → kuten ennen
  }

  var API = { LIPPU: LIPPU, tmIdpKausiTavoitteetVuodenvaihde: tmIdpKausiTavoitteetVuodenvaihde, tmIdpSitoumusLataa: tmIdpSitoumusLataa, tmIdpSitoumusKohde: tmIdpSitoumusKohde, tmIdpPelaajaLueSitoumus: tmIdpPelaajaLueSitoumus, KOKOELMA: KOKOELMA, tmIdpPelaajaPaalla: _paalla, tmIdpTavoiteJaa: tmIdpTavoiteJaa, tmIdpPelaajaTavoitteet: tmIdpPelaajaTavoitteet, tmIdpPelaajaOsa: tmIdpPelaajaOsa,
    tmIdpPelaajaLisaa: tmIdpPelaajaLisaa, tmIdpPelaajaVarapolulla: tmIdpPelaajaVarapolulla, tmIdpSitoumusKirjoita: tmIdpSitoumusKirjoita, tmIdpPelaajaValitse: tmIdpPelaajaValitse };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TM_IDP_PELAAJA_DOK = API;
})(typeof window !== 'undefined' ? window : this);
