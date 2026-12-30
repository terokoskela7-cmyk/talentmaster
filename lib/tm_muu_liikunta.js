/* ════════════════════════════════════════════════════════════════════════
   tm_muu_liikunta.js — OSA E2: muun liikunnan merkintä + "Minun viikkoni" (.briefit/CODE_BRIEF_ALOITUSSIVU_JA_VALINTA.md "E: päätökset" + "E2: tarkennukset ja testit"; mallit Liikunta, Liikunta-Viikko, AB-Tanaan-muu-liikunta).
   Merkintä = päivän kirjaukset/{pvm}.sessiot-listaan { sk:'muu:'+id, id, lahde:'muu_liikunta', laji, laji_teksti?, kesto_min?, raskaus?, lisatty }. EI ylätason tyyppi/tehty/lahde/kesto_min/takautuva, EI rpe:tä. Ylätasolle vain pvm, paivitetty, luonnissa luotu.
   Lisäys ja poisto TRANSAKTIOLLA (luku + kirjoitus yhdessä → valmentajan samanaikainen tallennus säilyy). Poisto = vain tämän merkinnän poisto listasta (dokumenttia ei poisteta; Rules ei sallisi). Rules ei muutu.
   Näkymät vain Kenttä-lipun takana (Pelaaja_v7 kytkee). §7.22: ei summia, tavoitteita, vertailua eikä kuormalukua. Ei tekstiä alle 12,5 px, kosketuskohteet ≥ 44 px, tokenit, yksi täytetty nappi per näkymä.
   Pure: tmMlVirhe · tmMlValmis · tmMlSessio · tmMlLisaa/tmMlPoista (transaktio, env-injektoitu db) · tmMlViikko · tmMlRiviHTML · tmMlLomakeHTML · tmMlViikkoHTML · tmMlLajiNimi (Master/VP) · tmMlLiima (sivun ohjaus, tila window._p7Ml).
   Dual-export: module.exports || window.TM_MUU_LIIKUNTA.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var LAJIT = ['pallottelu', 'pihapelit', 'toinen_laji', 'juoksu_pyora', 'lihaskunto', 'lepo'], KESTOT = [15, 30, 60, 90], RASKAUDET = ['kevyt', 'sopiva', 'raskas'], MAX_PV = 14, MAX_LAJI = 30;
  var LAJI_FI = { pallottelu: 'Pallottelu', pihapelit: 'Pihapelit', toinen_laji: 'Toinen laji', juoksu_pyora: 'Juoksu tai pyöräily', lihaskunto: 'Lihaskunto', lepo: 'Lepopäivä' };
  var LAJI_AVAIN = { pallottelu: 'liik_pallottelu', pihapelit: 'liik_pihapelit', toinen_laji: 'liik_toinen_laji', juoksu_pyora: 'liik_juoksu', lihaskunto: 'liik_lihaskunto', lepo: 'liik_lepo' };
  var OLETUS = {
    liik_rivi: 'Liikuitko muuten?', liik_merkitse: 'Merkitse', liik_otsikko: 'Mitä muuta liikuit?', liik_ohje: 'Kaikki liike lasketaan, ei vain jalkapallo.', liik_milloin: 'Milloin?', liik_tanaan: 'Tänään', liik_eilen: 'Eilen', liik_muu_paiva: 'Muu päivä', liik_mita: 'Mitä teit?',
    liik_pallottelu: 'Pallottelu', liik_pihapelit: 'Pihapelit', liik_toinen_laji: 'Toinen laji', liik_mika_laji: 'Mikä laji?', liik_juoksu: 'Juoksu tai pyöräily', liik_lihaskunto: 'Lihaskunto', liik_lepo: 'Lepopäivä', liik_kauan: 'Kuinka kauan?', liik_raskas: 'Kuinka raskasta se oli?', liik_tallenna: 'Tallenna',
    viikko_otsikko: 'Minun viikkoni', viikko_ala: 'Viikko {n} · valmentajasi näkee saman', viikko_joukkue: 'Joukkue', viikko_oma: 'Oma treeni', viikko_muu: 'Muu liikunta', viikko_tulossa: 'tulossa', viikko_lisaa: 'Merkitse liikunta', viikko_tyhja: 'Merkitse, mitä olet tehnyt, niin näet viikkosi tässä.',
    liik_virhe_tuleva: 'Et voi merkitä tulevaa päivää.', liik_virhe_vanha: 'Voit merkitä enintään 14 päivää taaksepäin.', liik_virhe_pitka: 'Lajin nimi voi olla enintään 30 merkkiä.', liik_virhe_verkko: 'Tallennus ei onnistunut. Tarkista verkkoyhteys ja yritä uudelleen.', liik_virhe_poisto: 'Poisto ei onnistunut. Tarkista verkkoyhteys ja yritä uudelleen.',
    liik_valitse_paiva: 'Valitse päivä', liik_laji_vihje: 'Esimerkiksi uinti', liik_tallennettu: 'Merkitty.', liik_poista: 'Poista merkintä', liik_poista_varma: 'Poistetaanko tämä merkintä?', liik_poista_kylla: 'Poista', liik_peru: 'Peru', viikko_joukkueharjoitus: 'Joukkueharjoitus', viikko_ottelu: 'Ottelu',
    viikko_edellinen: 'Edellinen viikko', viikko_seuraava: 'Seuraava viikko', viikko_kal_osittain: 'Joukkueen tapahtumat näkyvät tältä viikolta vain osittain.', viikko_takaisin_tanaan: '← Tänään', viikko_takaisin_mina: '← Minä', liik_kesto_15: '15 min', liik_kesto_30: '30 min', liik_kesto_60: '60 min', liik_kesto_90: '90+ min', liik_kevyt: 'Kevyt', liik_sopiva: 'Sopiva', liik_raskas_v: 'Raskas'
  };
  function _esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function _t(c, k, m) {
    var v = (c && typeof c.t === 'function') ? c.t(k) : k; v = (v && v !== k && v !== 'pelaaja.' + k) ? v : OLETUS[k]; if (v == null) v = k;
    if (m) Object.keys(m).forEach(function (a) { v = String(v).split('{' + a + '}').join(m[a]); }); return v;
  }
  function _z(n) { return (n < 10 ? '0' : '') + n; }
  function _utc(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], 12) : null; }
  function _iso(u) { var d = new Date(u); return d.getUTCFullYear() + '-' + _z(d.getUTCMonth() + 1) + '-' + _z(d.getUTCDate()); }
  function tmMlSiirra(iso, n) { var u = _utc(iso); return u == null ? null : _iso(u + n * 86400000); }
  function _req(g, f) { try { return (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(f) : (root && root[g]); } catch (e) { return root && root[g]; } }

  /* ── tarkistus ja merkinnän muoto ── v: { pvm, laji, teksti, kesto, raskaus } · tanaan: sovelluksen "tänään" (paikallinen päivä) */
  function tmMlVirhe(v, tanaan) {   // → null | 'tuleva' | 'vanha' | 'pitka' | 'puutteellinen'
    if (!v || _utc(v.pvm) == null || _utc(tanaan) == null) return 'puutteellinen';
    if (v.pvm > tanaan) return 'tuleva'; if (v.pvm < tmMlSiirra(tanaan, -MAX_PV)) return 'vanha';
    if (v.laji === 'toinen_laji' && String(v.teksti || '').trim().length > MAX_LAJI) return 'pitka';
    return null;
  }
  function tmMlValmis(v, leikkija) {   // Tallenna käytössä vasta kun pakolliset valinnat on tehty (esivalintoja ei ole)
    if (!v || !v.pvm || LAJIT.indexOf(v.laji) < 0) return false; if (v.laji === 'toinen_laji' && !String(v.teksti || '').trim()) return false;
    if (v.laji === 'lepo') return true; return KESTOT.indexOf(v.kesto) >= 0 && (leikkija || RASKAUDET.indexOf(v.raskaus) >= 0);
  }
  function tmMlSessio(v, id, lisatty, leikkija) {
    var s = { sk: 'muu:' + id, id: id, lahde: 'muu_liikunta', laji: v.laji };
    if (v.laji === 'toinen_laji') s.laji_teksti = String(v.teksti || '').trim().slice(0, MAX_LAJI);
    if (v.laji !== 'lepo') { s.kesto_min = v.kesto; if (!leikkija) s.raskaus = v.raskaus; }
    s.lisatty = lisatty; return s;
  }
  function tmMlId(satunnainen) { return 'm' + Date.now().toString(36) + (satunnainen != null ? satunnainen : Math.random().toString(36).slice(2, 8)); }

  /* ── tallennus: transaktio (luku + kirjoitus yhdessä). env: { db, ref(pvm), fv, ts } ── */
  function tmMlLisaa(env, pvm, sessio) {   // → 'lisatty' | 'jo' (sama id tai toinen lepopäivä samalle päivälle = ei tuplaa)
    var ref = env.ref(pvm);
    return env.db.runTransaction(function (tx) {
      return tx.get(ref).then(function (snap) {
        var d = snap.exists ? (snap.data() || {}) : {}, ss = Array.isArray(d.sessiot) ? d.sessiot.slice() : [];
        if (ss.some(function (s) { return s && s.id === sessio.id; })) return 'jo';
        if (sessio.laji === 'lepo' && ss.some(function (s) { return s && s.lahde === 'muu_liikunta' && s.laji === 'lepo'; })) return 'jo';
        ss.push(sessio);
        if (snap.exists) tx.update(ref, { sessiot: ss, paivitetty: env.fv.serverTimestamp() });
        else tx.set(ref, { pvm: pvm, sessiot: ss, paivitetty: env.fv.serverTimestamp(), luotu: env.ts.fromDate(new Date(pvm)) });   // luotu = kirjattava päivä (kuten takautuva ennen)
        return 'lisatty';
      });
    });
  }
  function tmMlPoista(env, pvm, id) {   // vain lahde:'muu_liikunta' voi poistua; muut sessiot ja ylätaso koskemattomia
    var ref = env.ref(pvm);
    return env.db.runTransaction(function (tx) {
      return tx.get(ref).then(function (snap) {
        if (!snap.exists) return 'ei'; var ss = Array.isArray((snap.data() || {}).sessiot) ? snap.data().sessiot : [];
        var jaa = ss.filter(function (s) { return !(s && s.id === id && s.lahde === 'muu_liikunta'); }); if (jaa.length === ss.length) return 'ei';
        tx.update(ref, { sessiot: jaa, paivitetty: env.fv.serverTimestamp() }); return 'poistettu';
      });
    });
  }

  /* ── Master/VP: lajin nimi (fi-merkkijono tf:n läpi) ── */
  function tmMlLajiNimi(s, tf) { if (!s) return ''; if (s.laji === 'toinen_laji' && s.laji_teksti) return String(s.laji_teksti).slice(0, MAX_LAJI); var fi = LAJI_FI[s.laji] || 'Muu liikunta'; return typeof tf === 'function' ? tf(fi) : fi; }

  /* ── viikko ── c: { paiva (tänään), siirto (viikkoa taaksepäin, ≤ 0), docs {iso: data}, kal [raaka tai koostettu tapahtuma], nyt (Date) } → { ma, su, vk, siirto, paivat: [{ iso, rivit }], kalOsittain }
     Rivityypit: joukkue (kalenterin tapahtuma TAI valmentajan/'joukkue'-kirjaus, jos kalenterissa ei ole sinä päivänä tapahtumaa) · oma (pelaajan oma treeni) · muu · lepo. Joukkueen tapahtumia on palvelimelta −7 pv alkaen (B4-ikkuna): sitä vanhemmat viikot → kalOsittain. */
  var OMA_TYYPIT = { D: 1, S: 1, T: 1, P: 1, vapaa: 1, jalkapallo: 1, treeni: 1 }, KAL_PV = 7, VALMENTAJA_LAHTEET = { valmentaja: 1, vp: 1, talenttivalmentaja: 1, urheilutoimenjohtaja: 1 };
  function _ma(iso) { var u = _utc(iso), ero = (new Date(u).getUTCDay() + 6) % 7; return _iso(u - ero * 86400000); }
  function tmMlMinSiirto(tanaan) { var a = _utc(_ma(tanaan)), b = _utc(_ma(tmMlSiirra(tanaan, -MAX_PV))); return -Math.round((a - b) / (7 * 86400000)); }   // vanhin viikko, jolla on vielä merkittävissä päiviä
  function tmMlSiirtoPaivalle(tanaan, pvm) { return 0 - Math.round((_utc(_ma(tanaan)) - _utc(_ma(pvm))) / (7 * 86400000)) || 0; }
  function _joukkueSessio(s) { return !!s && s.tyyppi !== 'lepo' && (VALMENTAJA_LAHTEET[s.lahde] === 1 || s.tyyppi === 'joukkue'); }   // valmentajan lepo ei ole joukkueharjoitus
  function _valmentajaLepo(s) { return !!s && s.tyyppi === 'lepo' && VALMENTAJA_LAHTEET[s.lahde] === 1; }
  function tmMlViikko(c) {
    if (_utc(c.paiva) == null) return null; var siirto = Math.min(0, c.siirto || 0) || 0, ma = _ma(tmMlSiirra(c.paiva, siirto * 7)), p = _utc(ma);
    var su = _iso(p + 6 * 86400000), V = _req('TM_VIIKKO', './tm_viikko.js'), ILM = _req('TM_KALENTERI_ILM', './tm_kalenteri_ilmoitus.js'), TY = _req('TM_KALENTERI_TYYPIT', './tm_kalenteri_tyypit.js'), nyt = c.nyt || new Date(), paivat = [];
    var kal = {}, nahty = {}; (Array.isArray(c.kal) ? c.kal : []).forEach(function (ev) {
      if (!ev || !ILM) return; if (ev.id) { if (nahty[ev.id]) return; nahty[ev.id] = 1; }   // id nähdyksi ENNEN peruttu/poistettu-tarkistusta: c.kal tuorein versio ensin → vanhempi versio samalla id:llä ei nouse takaisin
      if (ev.poistettu === true || ev.tila === 'peruttu' || ev.tila === 'peruutettu') return;
      var a = ILM.tmEvAlku(ev) || (ev._d instanceof Date ? ev._d : null); if (!a) return;   // _d = tmKalenteriKoosta:n laskema alku
      var tyyppi = TY && TY.tmKalTyyppiAvain ? TY.tmKalTyyppiAvain(ev.tyyppi) : ev.tyyppi; if (tyyppi !== 'harjoitus' && tyyppi !== 'ottelu') return;
      if (ev._omaSaatavuus === 'estynyt' || ev.omaSaatavuus === 'estynyt') return;
      var iso = a.getFullYear() + '-' + _z(a.getMonth() + 1) + '-' + _z(a.getDate()), e = ILM.tmEvPaattyy(ev) || a, pit = ILM.tmEvOnKellonaika(ev) && e > a ? Math.round((e - a) / 60000) : 0;
      (kal[iso] = kal[iso] || []).push({ tyyppi: 'joukkue', nimi: tyyppi === 'ottelu' ? 'ottelu' : 'joukkueharjoitus', min: pit, tulossa: iso >= c.paiva && nyt.getTime() <= e.getTime(), t: a.getTime() });
    });
    for (var i = 0; i < 7; i++) {
      var iso2 = _iso(p + i * 86400000), d = (c.docs && c.docs[iso2]) || null, rivit = (kal[iso2] || []).sort(function (x, y) { return x.t - y.t; }), ss = d && Array.isArray(d.sessiot) ? d.sessiot : [], oma = [], muut = [], jk = [], vlepo = false;
      var min = function (x) { return +x.kesto_min > 0 ? +x.kesto_min : 0; };
      ss.forEach(function (s) {
        if (!s || typeof s !== 'object') return;
        if (s.lahde === 'muu_liikunta') muut.push({ tyyppi: s.laji === 'lepo' ? 'lepo' : 'muu', laji: s.laji, laji_teksti: s.laji === 'toinen_laji' ? s.laji_teksti : null, min: min(s), id: s.id, poistettava: true });
        else if (_valmentajaLepo(s)) vlepo = true;
        else if (_joukkueSessio(s)) jk.push({ tyyppi: 'joukkue', nimi: 'joukkueharjoitus', min: min(s), tulossa: false });
        else if (s.lahde === 'pelaaja') oma.push({ tyyppi: 'oma', nimi: s.harjoite_nimi || null, min: min(s) });
      });
      if (d && !oma.length && !jk.length && d.tehty !== false) {   // vanha ylätason kirjaus (tehty/tyyppi) ja takautuva
        var ty = d.tyyppi; if (ty === 'lepo' && VALMENTAJA_LAHTEET[d.lahde] === 1) vlepo = true;
        else if (ty === 'lepo') muut.push({ tyyppi: 'lepo', laji: 'lepo', min: 0 });
        else if (ty === 'muu_urheilu') muut.push({ tyyppi: 'muu', laji: null, min: min(d) });
        else if (VALMENTAJA_LAHTEET[d.lahde] === 1 || ty === 'joukkue') jk.push({ tyyppi: 'joukkue', nimi: 'joukkueharjoitus', min: min(d), tulossa: false });
        else if (OMA_TYYPIT[ty] || d.tehty === true) oma.push({ tyyppi: 'oma', nimi: d.harjoite_nimi || null, min: min(d) });
      }
      if (d && d.takautuva && d.takautuva.tyyppi) { var tk = d.takautuva, km = min(tk); if (tk.tyyppi === 'lepo') muut.push({ tyyppi: 'lepo', laji: 'lepo', min: 0 }); else if (tk.tyyppi === 'muu_urheilu') muut.push({ tyyppi: 'muu', laji: null, min: km }); else oma.push({ tyyppi: 'oma', nimi: null, min: km }); }
      if (vlepo && !rivit.length && !jk.length && !oma.length && !muut.length) muut.push({ tyyppi: 'lepo', laji: 'lepo', min: 0 });   // valmentajan lepo: vain jos päivällä ei mitään muuta (treeni/muu liikunta/tapahtuma/pelaajan oma lepo voittaa); ei id/poistettava → ei poistonappia
      paivat.push({ iso: iso2, rivit: rivit.concat(rivit.length ? [] : jk.slice(0, 1), oma, muut) });   // kalenterin tapahtuma korvaa valmentajan kirjauksen (ei toistoa); ilman sitä yksi Joukkue-rivi
    }
    return { ma: ma, su: su, siirto: siirto, vk: V && V.tmIsoViikkoYMD ? V.tmIsoViikkoYMD(+ma.slice(0, 4), +ma.slice(5, 7), +ma.slice(8, 10)).viikko : null, paivat: paivat, kalOsittain: ma < tmMlSiirra(c.paiva, -KAL_PV) };
  }

  /* ── HTML ── */
  var VALI = 'font-family:var(--font-k);font-weight:800;', CHIP = 'min-height:44px;padding:0 8px;border-radius:4px;font:600 14px/1.2 var(--font-b,inherit);cursor:pointer;flex:1 1 0;min-width:0;';
  function _chip(c, on, onclick, teksti, extra) {
    return '<button type="button" aria-pressed="' + (on ? 'true' : 'false') + '" onclick="' + _esc(onclick) + '" style="' + CHIP + (on ? 'background:rgba(40,176,144,.16);border:1px solid var(--teal-d);color:var(--text);' : 'background:transparent;border:1px solid var(--border2,var(--border));color:var(--ink2);') + (extra || '') + '">' + _esc(teksti) + '</button>';
  }
  function tmMlRiviHTML(c) {   // Tänään-sivun alarivi "Liikuitko muuten? + Merkitse" (kaikki ikäryhmät)
    return '<button type="button" data-ml-rivi onclick="' + _esc((c.fn && c.fn.avaa) || "_p7MlA.avaa('lomake','tanaan')") + '" style="margin:10px 20px 0;width:calc(100% - 40px);box-sizing:border-box;border:0;border-top:.5px solid var(--border);background:none;min-height:46px;display:flex;align-items:center;justify-content:space-between;color:var(--text);font:600 16px/1.2 var(--font-b,inherit);cursor:pointer;padding:0"><span>'
      + _esc(_t(c, 'liik_rivi')) + '</span><span style="color:var(--teal-d)">+ ' + _esc(_t(c, 'liik_merkitse')) + '</span></button>';
  }
  function tmMlMinaRiviHTML(c) {   // Minä-sivun "Harjoittelu tällä kaudella" -rivin alle
    return '<div style="padding:0 20px 8px"><button type="button" data-ml-mina onclick="' + _esc((c.fn && c.fn.avaa) || "_p7MlA.avaa('viikko','mina')") + '" style="min-height:44px;width:100%;display:flex;align-items:center;justify-content:space-between;border:0;border-top:.5px solid var(--border);background:none;color:var(--text);font:600 16px/1.2 var(--font-b,inherit);cursor:pointer;padding:0"><span>' + _esc(_t(c, 'viikko_otsikko')) + '</span><span aria-hidden="true" style="color:var(--teal-d)">→</span></button></div>';
  }
  function _otsikko(c, h1, ala) {
    return '<div style="padding:4px 20px 0"><h1 data-ml-otsikko style="margin:0;' + VALI + 'font-size:44px;line-height:.95;letter-spacing:-.01em;overflow-wrap:anywhere">' + _esc(h1) + '</h1>' + (ala ? '<div style="margin-top:8px;font-size:14px;line-height:1.4;color:var(--ink2)">' + _esc(ala) + '</div>' : '') + '</div>';
  }
  function _taakse(c, teksti, fn) { return '<div style="padding:8px 20px 0"><button type="button" data-ml-takaisin onclick="' + _esc(fn) + '" style="display:inline-flex;align-items:center;min-height:44px;padding:0;border:0;background:none;color:var(--text);font:600 14px/1.2 var(--font-b,inherit);cursor:pointer">' + _esc(teksti) + '</button></div>'; }

  /* c: { t, S (lomaketila), tanaan, leikkija, palaa } */
  function tmMlLomakeHTML(c) {
    var S = c.S, v = { pvm: S.pvm, laji: S.laji, teksti: S.teksti, kesto: S.kesto, raskaus: S.raskaus }, A = c.fn || {}, lepo = S.laji === 'lepo', eilen = tmMlSiirra(c.tanaan, -1), muu = S.milloin === 'muu' || (S.pvm && S.pvm !== c.tanaan && S.pvm !== eilen);
    var h = _taakse(c, S.palaa === 'viikko' ? _t(c, 'viikko_otsikko') : _t(c, S.tab === 'mina' ? 'viikko_takaisin_mina' : 'viikko_takaisin_tanaan'), "_p7MlA.takaisin()") + _otsikko(c, _t(c, 'liik_otsikko'), _t(c, 'liik_ohje'));
    var ryh = function (otsikko, sisalto) { return '<div style="padding:20px 20px 0"><div style="font-size:16px;font-weight:600;margin-bottom:10px">' + _esc(otsikko) + '</div>' + sisalto + '</div>'; };
    h += ryh(_t(c, 'liik_milloin'), '<div style="display:flex;gap:8px">' + _chip(c, !muu && S.pvm === c.tanaan, "_p7MlA.milloin('tanaan')", _t(c, 'liik_tanaan')) + _chip(c, !muu && S.pvm === eilen, "_p7MlA.milloin('eilen')", _t(c, 'liik_eilen')) + _chip(c, !!muu, "_p7MlA.milloin('muu')", _t(c, 'liik_muu_paiva')) + '</div>'
      + (S.milloin === 'muu' || muu ? '<label style="display:block;margin-top:10px;font-size:14px;color:var(--ink2)">' + _esc(_t(c, 'liik_valitse_paiva')) + '<input type="date" data-ml-pvm value="' + _esc(S.pvm || '') + '" min="' + tmMlSiirra(c.tanaan, -MAX_PV) + '" max="' + c.tanaan + '" onchange="_p7MlA.pvm(this.value)" style="display:block;margin-top:6px;width:100%;box-sizing:border-box;min-height:44px;padding:0 10px;border-radius:4px;border:1px solid var(--border2,var(--border));background:var(--card);color:var(--text);font:16px var(--font-b,inherit)"></label>' : ''));
    h += ryh(_t(c, 'liik_mita'), '<div role="radiogroup" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">' + LAJIT.map(function (l) { var on = S.laji === l; return '<button type="button" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-ml-laji="' + l + '" onclick="_p7MlA.laji(\'' + l + '\')" style="min-height:56px;padding:8px 12px;text-align:left;border-radius:4px;font:600 16px/1.25 var(--font-b,inherit);cursor:pointer;color:var(--text);overflow-wrap:anywhere;' + (on ? 'background:rgba(40,176,144,.16);border:1px solid var(--teal-d)' : 'background:var(--card);border:1px solid var(--border)') + '">' + _esc(_t(c, LAJI_AVAIN[l])) + '</button>'; }).join('') + '</div>'
      + (S.laji === 'toinen_laji' ? '<label style="display:block;margin-top:10px;font-size:14px;color:var(--ink2)">' + _esc(_t(c, 'liik_mika_laji')) + '<input type="text" data-ml-teksti maxlength="40" autocomplete="off" value="' + _esc(S.teksti || '') + '" placeholder="' + _esc(_t(c, 'liik_laji_vihje')) + '" oninput="_p7MlA.teksti(this.value)" style="display:block;margin-top:6px;width:100%;box-sizing:border-box;min-height:48px;padding:0 12px;border-radius:4px;border:1px solid var(--border2,var(--border));background:var(--card);color:var(--text);font:16px var(--font-b,inherit)"></label>' : ''));
    if (!lepo) h += ryh(_t(c, 'liik_kauan'), '<div style="display:flex;gap:8px">' + KESTOT.map(function (k) { return _chip(c, S.kesto === k, "_p7MlA.kesto(" + k + ")", _t(c, 'liik_kesto_' + k)); }).join('') + '</div>');
    if (!lepo && !c.leikkija) h += ryh(_t(c, 'liik_raskas'), '<div style="display:flex;gap:8px">' + RASKAUDET.map(function (r) { return _chip(c, S.raskaus === r, "_p7MlA.raskaus('" + r + "')", _t(c, r === 'raskas' ? 'liik_raskas_v' : 'liik_' + r)); }).join('') + '</div>');
    var virhe = S.virhe ? '<div role="alert" data-ml-virhe style="padding:14px 20px 0;font-size:14px;line-height:1.4;color:var(--amber,var(--text))">' + _esc(_t(c, S.virhe === 'verkko' ? 'liik_virhe_verkko' : 'liik_virhe_' + S.virhe)) + '</div>' : '';
    var valmis = tmMlValmis(v, c.leikkija) && !S.tallentaa;
    return '<div class="scroll" data-ml="lomake" style="background:var(--bg);display:flex;flex-direction:column;padding-bottom:0"><div id="p7MlRoot" style="flex:1 0 auto">' + h + virhe + '</div><div style="position:sticky;bottom:0;padding:14px 20px calc(18px + env(safe-area-inset-bottom,0px));background:var(--bg)"><button type="button" id="p7MlTallenna" data-ml-tallenna ' + (valmis ? '' : 'disabled ') + 'onclick="_p7MlA.tallenna()" style="width:100%;min-height:60px;border:0;border-radius:4px;background:var(--teal);color:var(--on-accent,var(--text));' + VALI + 'font-size:21px;cursor:pointer;opacity:' + (valmis ? 1 : .45) + '">' + _esc(_t(c, 'liik_tallenna')) + '</button></div></div>';
  }

  function _min(c, n) { return n > 0 ? _t(c, 'liik_kesto_' + (KESTOT.indexOf(n) >= 0 ? n : 0)).replace(/^liik_kesto_0$/, '') || n + ' min' : ''; }
  function _minTeksti(c, r) { var n = r.min; if (!(n > 0)) return ''; return (r.tyyppi === 'muu' && KESTOT.indexOf(n) >= 0) ? _t(c, 'liik_kesto_' + n) : n + ' min'; }   // muun liikunnan kesto samoin kuin lomakkeessa (90 → "90+ min")
  var PISTE = { joukkue: 'var(--text)', oma: 'var(--teal-d)', muu: 'var(--amber,var(--ink2))', lepo: 'var(--amber,var(--ink2))' };
  function _piste(tyyppi, ontto) { return '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" style="flex-shrink:0"><circle cx="6" cy="6" r="5" fill="' + (ontto ? 'none' : PISTE[tyyppi]) + '" stroke="' + (ontto ? 'var(--ink2)' : PISTE[tyyppi]) + '" stroke-width="1.5"></circle></svg>'; }
  function _nimi(c, r) {
    if (r.tyyppi === 'joukkue') return _t(c, r.nimi === 'ottelu' ? 'viikko_ottelu' : 'viikko_joukkueharjoitus');
    if (r.tyyppi === 'oma') return r.nimi || _t(c, 'viikko_oma'); if (r.tyyppi === 'lepo') return _t(c, 'liik_lepo');
    return r.laji === 'toinen_laji' && r.laji_teksti ? r.laji_teksti : (LAJI_AVAIN[r.laji] ? _t(c, LAJI_AVAIN[r.laji]) : _t(c, 'viikko_muu'));
  }
  /* c: { t, tanaan, vk (tmMlViikko), vkopv(n), S, tab } */
  function tmMlViikkoHTML(c) {
    var V = c.vk, S = c.S, esc = _esc, d0 = new Date(0), tyhja = !V.paivat.some(function (p) { return p.rivit.some(function (r) { return r.tyyppi !== 'joukkue'; }); });   // tyhjä = ei omia merkintöjä (tulevat joukkueen tapahtumat eivät täytä)
    var min = c.minSiirto == null ? 0 : c.minSiirto, nuoli = function (suunta, teksti, merkki, pois) { return '<button type="button" data-ml-vk="' + suunta + '"' + (pois ? ' disabled' : '') + ' aria-label="' + esc(teksti) + '" onclick="_p7MlA.vk(' + suunta + ')" style="width:44px;height:44px;flex:0 0 44px;border:1px solid var(--border2,var(--border));border-radius:4px;background:transparent;color:var(--text);font:600 20px/1 var(--font-b,inherit);cursor:pointer;opacity:' + (pois ? '.35' : '1') + '">' + merkki + '</button>'; };
    var h = _taakse(c, _t(c, 'viikko_takaisin_mina'), "_p7MlA.takaisin()") + '<div style="display:flex;align-items:flex-start;gap:8px"><div style="flex:1 1 0;min-width:0">' + _otsikko(c, _t(c, 'viikko_otsikko'), _t(c, 'viikko_ala', { n: V.vk || '' })) + '</div><div style="display:flex;gap:6px;padding:8px 20px 0 0;flex:0 0 auto">' + nuoli(-1, _t(c, 'viikko_edellinen'), '←', V.siirto <= min) + nuoli(1, _t(c, 'viikko_seuraava'), '→', V.siirto >= 0) + '</div></div>';
    if (V.kalOsittain) h += '<div data-ml-kal-osittain style="padding:12px 20px 0;font-size:14px;line-height:1.4;color:var(--ink2)">' + esc(_t(c, 'viikko_kal_osittain')) + '</div>';
    h += '<div style="padding:18px 20px 16px;display:flex;gap:18px;flex-wrap:wrap;font-size:14px;color:var(--ink2)">' + ['joukkue', 'oma', 'muu'].map(function (k) { return '<span style="display:flex;align-items:center;gap:7px">' + _piste(k) + esc(_t(c, 'viikko_' + k)) + '</span>'; }).join('') + '</div>';
    V.paivat.forEach(function (p) {
      var wd = (new Date(_utc(p.iso)).getUTCDay()), tanaan = p.iso === c.tanaan;
      h += '<div data-ml-paiva="' + p.iso + '" style="margin:0 20px;border-top:1px solid var(--border);padding:11px 0;display:grid;grid-template-columns:40px minmax(0,1fr);gap:10px"><span style="' + VALI + 'font-size:20px;line-height:1.2;color:' + (tanaan ? 'var(--teal-d)' : 'var(--text)') + '">' + esc(typeof c.vkopv === 'function' ? c.vkopv(wd) : '') + '</span><div style="display:grid;gap:6px;min-width:0">';
      p.rivit.forEach(function (r) {
        var ontto = r.tyyppi === 'joukkue' && r.tulossa, oik = ontto ? _t(c, 'viikko_tulossa') : _minTeksti(c, r), vahv = S && S.poistaa && S.poistaa === r.id && r.id;
        h += '<div data-ml-rivi-tyyppi="' + r.tyyppi + '"' + (r.id ? ' data-ml-id="' + esc(r.id) + '"' : '') + ' style="display:grid;gap:4px"><div style="display:flex;justify-content:space-between;gap:10px;font-size:16px"><span style="display:flex;align-items:center;gap:9px;min-width:0">' + _piste(r.tyyppi, ontto) + '<span style="overflow-wrap:anywhere">' + esc(_nimi(c, r)) + '</span></span><span style="color:var(--ink2);white-space:nowrap">' + esc(oik) + '</span></div>';
        if (r.poistettava) h += vahv
          ? '<div data-ml-vahvista style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px;color:var(--ink2)"><span style="flex:1 1 100%">' + esc(_t(c, 'liik_poista_varma')) + '</span>' + _chip(c, false, "_p7MlA.poista('" + esc(r.id) + "','" + p.iso + "')", _t(c, 'liik_poista_kylla'), 'flex:0 0 auto;padding:0 14px;border-color:var(--amber,var(--border2));color:var(--text);') + _chip(c, false, "_p7MlA.peruPoisto()", _t(c, 'liik_peru'), 'flex:0 0 auto;padding:0 14px;') + '</div>'
          : '<button type="button" data-ml-poista onclick="' + esc("_p7MlA.kysy('" + r.id + "')") + '" style="justify-self:start;min-height:44px;padding:0;border:0;background:none;color:var(--ink2);font:14px var(--font-b,inherit);text-decoration:underline;cursor:pointer">' + esc(_t(c, 'liik_poista')) + '</button>';
        h += '</div>';
      });
      h += '</div></div>';
    });
    if (tyhja) h += '<div data-ml-tyhja style="margin:0 20px;border-top:1px solid var(--border);padding-top:16px;font-size:16px;line-height:1.45">' + esc(_t(c, 'viikko_tyhja')) + '</div>';
    if (S && S.poistoVirhe) h += '<div role="alert" data-ml-virhe style="padding:12px 20px 0;font-size:14px;line-height:1.4;color:var(--amber,var(--text))">' + esc(_t(c, 'liik_virhe_poisto')) + '</div>';
    h += '<div style="padding:18px 20px 22px"><button type="button" data-ml-lisaa onclick="_p7MlA.avaa(\'lomake\',\'mina\')" style="width:100%;min-height:52px;border:1px solid var(--teal-d);border-radius:4px;background:transparent;color:var(--text);font:600 16px var(--font-b,inherit);cursor:pointer">+ ' + esc(_t(c, 'viikko_lisaa')) + '</button></div>';
    return '<div class="scroll" data-ml="viikko" style="background:var(--bg);padding-bottom:env(safe-area-inset-bottom,0px)">' + h + '</div>';
  }

  /* ── sivun ohjaus (kuten tmTrLiima): tila window._p7Ml (nollaus IKKUNA_OLETUKSET + pelaajakohtainen pid). env: { win, hist, doc, paiva(), pelaaja(), db(), sid(), fv(), ts(), fp(), leikkija(), demo(), verkossa(), aikaraja(p), token(), t, esc, vkopv, kalenteri() (raaka lista), piirra(), paivita(), toast(teksti) } ── */
  function tmMlLiima(env) {
    var W = env.win;
    function pid() { var p = env.pelaaja(); return p && p.id; }
    function uusi() { return { pid: pid(), sivu: null, pino: [], hist: 0, tab: 'tanaan', pvm: null, milloin: null, laji: null, teksti: '', kesto: null, raskaus: null, id: tmMlId(), tallentaa: false, virhe: null, poistaa: null, poistoVirhe: false, docs: null, avattu: null, vkSiirto: 0 }; }
    function S() { var x = W._p7Ml; if (!x || x.pid !== pid()) x = W._p7Ml = uusi(); return x; }
    function oma() { var x = W._p7Ml; return x && x.pid === pid() ? x : null; }
    function ctx(x) { return { t: env.t, S: x, tanaan: env.paiva(), leikkija: env.leikkija(), vkopv: env.vkopv, tab: x.tab }; }
    function ref(pvm) { return env.db().collection('seurat').doc(env.sid()).collection('pelaajat').doc(pid()).collection('kirjaukset').doc(pvm); }
    function tx() { return { db: env.db(), ref: ref, fv: env.fv(), ts: env.ts() }; }
    function sivu() { var x = oma(); return x && x.sivu || null; }
    function juuri() { return env.doc.getElementById('p7MlRoot'); }
    function piirraLomake() { var x = S(), r = juuri(); if (!r || x.sivu !== 'lomake') return env.piirra(); var a = env.doc.activeElement, tekstiAktiivinen = a && a.getAttribute && a.getAttribute('data-ml-teksti') !== null, y = env.doc.querySelector('[data-ml="lomake"]'), sy = y ? y.scrollTop : 0, pos = tekstiAktiivinen ? a.selectionStart : 0;
      var uusiHtml = env.doc.createElement('div'); uusiHtml.innerHTML = tmMlLomakeHTML(ctx(x)); r.parentNode.parentNode.replaceChild(uusiHtml.firstChild, r.parentNode);
      var y2 = env.doc.querySelector('[data-ml="lomake"]'); if (y2) y2.scrollTop = sy; if (tekstiAktiivinen) { var t = env.doc.querySelector('[data-ml-teksti]'); if (t) { t.focus(); try { t.setSelectionRange(pos, pos); } catch (e) { /* ei vaikuta */ } } } }
    function sivuHTML() {
      var x = S(), tanaan = env.paiva();
      if (x.sivu === 'viikko') return tmMlViikkoHTML({ t: env.t, S: x, tanaan: tanaan, vkopv: env.vkopv, minSiirto: tmMlMinSiirto(tanaan), vk: tmMlViikko({ paiva: tanaan, siirto: x.vkSiirto, docs: x.docs || {}, kal: env.kalenteri(), nyt: new Date() }) });
      if (x.sivu === 'lomake') { x.avattu = tanaan; return tmMlLomakeHTML(ctx(x)); } return '';
    }
    function lataaViikko() {
      var x = S(); if (env.demo() || !env.db()) { x.docs = x.docs || {}; return Promise.resolve(); } var p = pid(), siirto = x.vkSiirto, V = tmMlViikko({ paiva: env.paiva(), siirto: siirto, docs: {}, kal: [] });
      return env.aikaraja(env.db().collection('seurat').doc(env.sid()).collection('pelaajat').doc(p).collection('kirjaukset').where(env.fp().documentId(), '>=', V.ma).where(env.fp().documentId(), '<=', V.su).get()).then(function (snap) {
        if (pid() !== p) return; var d = x.docs || {}; Object.keys(d).forEach(function (k) { if (k >= V.ma && k <= V.su) delete d[k]; }); (snap.docs || []).forEach(function (s) { d[s.id] = s.data() || {}; }); x.docs = d; if (sivu() === 'viikko' && x.vkSiirto === siirto) env.piirra();
      }).catch(function () { if (!x.docs) x.docs = {}; });
    }
    function vk(suunta) { var x = S(), uusi = Math.max(tmMlMinSiirto(env.paiva()), Math.min(0, x.vkSiirto + suunta)); if (uusi === x.vkSiirto) return; x.vkSiirto = uusi; x.poistaa = null; x.poistoVirhe = false; env.piirra(); lataaViikko(); }
    function avaa(s, tab) {
      var x = S(); if (s === 'lomake') { x.pvm = null; x.milloin = null; x.laji = null; x.teksti = ''; x.kesto = null; x.raskaus = null; x.virhe = null; x.tallentaa = false; x.id = tmMlId(); } else { x.poistaa = null; x.poistoVirhe = false; if (!x.sivu) x.vkSiirto = 0; }   // viikkonäkymä avataan aina kuluvasta viikosta (lomakkeelta palatessa viikko säilyy)
      if (x.sivu) x.pino.push(x.sivu); else x.tab = tab || x.tab; x.sivu = s; try { env.hist.pushState({ tmMl: 1 }, ''); x.hist++; } catch (_) { /* ei historiaa */ }
      if (s === 'viikko') lataaViikko(); env.piirra();
    }
    function sulje(ui) { var x = oma(); if (!x) return; var n = x.hist; x.sivu = null; x.pino = []; x.hist = 0; if (ui && n) { try { env.hist.go(-n); } catch (_) { /* ei vaikuta */ } } }
    function takaisin() { var x = oma(); if (!x || !x.sivu) return; if (x.hist > 0) { try { env.hist.back(); return; } catch (_) { /* ei historiaa */ } } x.sivu = x.pino.pop() || null; x.hist = 0; env.piirra(); }
    W.addEventListener('popstate', function () { var x = oma(); if (x && x.sivu) { x.hist = Math.max(0, x.hist - 1); x.sivu = x.pino.pop() || null; if (x.sivu === 'viikko') lataaViikko(); env.piirra(); } });
    function milloin(k) { var x = S(), t = env.paiva(); x.milloin = k; if (k === 'tanaan') x.pvm = t; else if (k === 'eilen') x.pvm = tmMlSiirra(t, -1); x.virhe = null; piirraLomake(); }
    function valitse(kentta, arvo) { var x = S(); x[kentta] = (x[kentta] === arvo && kentta !== 'laji') ? null : arvo; if (kentta === 'laji' && arvo === 'lepo') { x.kesto = null; x.raskaus = null; } x.virhe = null; piirraLomake(); }
    function pvm(v) { var x = S(); x.pvm = v || null; x.milloin = 'muu'; x.virhe = null; piirraLomake(); }
    function teksti(v) { var x = S(); x.teksti = String(v || ''); x.virhe = null; var b = env.doc.getElementById('p7MlTallenna'); if (b) { var ok = tmMlValmis({ pvm: x.pvm, laji: x.laji, teksti: x.teksti, kesto: x.kesto, raskaus: x.raskaus }, env.leikkija()) && !x.tallentaa; b.disabled = !ok; b.style.opacity = ok ? 1 : .45; } var e = env.doc.querySelector('[data-ml-virhe]'); if (e) e.remove(); }
    function tallenna() {
      var x = S(); if (x.tallentaa || x.sivu !== 'lomake') return Promise.resolve(); var v = { pvm: x.pvm, laji: x.laji, teksti: x.teksti, kesto: x.kesto, raskaus: x.raskaus }, lk = env.leikkija();
      if (!tmMlValmis(v, lk)) return Promise.resolve(); var vir = tmMlVirhe(v, env.paiva()); if (vir) { x.virhe = vir; piirraLomake(); return Promise.resolve(); }
      x.tallentaa = true; x.virhe = null; var p = x.pid, s = tmMlSessio(v, x.id, new Date().toISOString(), lk);   // x.id on lomakkeen oma: kaksoisnapautus ei voi tehdä kahta merkintää
      var ok = env.demo() ? Promise.resolve('lisatty') : Promise.resolve().then(function () { if (!env.verkossa()) throw Object.assign(new Error('ei yhteyttä'), { code: 'tm/ei-yhteytta' }); return env.token(); }).then(function () { return env.aikaraja(tmMlLisaa(tx(), v.pvm, s)); });
      piirraLomake();
      return ok.then(function () {
        if (W._p7Ml !== x) return; x.tallentaa = false; var pal = x.pino.length ? x.pino[x.pino.length - 1] : null; if (pal === 'viikko') x.vkSiirto = tmMlSiirtoPaivalle(env.paiva(), v.pvm); x.id = tmMlId(); x.laji = null; x.teksti = ''; x.kesto = null; x.raskaus = null; x.pvm = null; x.milloin = null;
        takaisin(); env.toast(_t({ t: env.t }, 'liik_tallennettu')); env.paivita(); if (pal === 'viikko' || x.tab === 'mina') lataaViikko();
      }, function () { if (W._p7Ml !== x) return; x.tallentaa = false; x.virhe = 'verkko'; piirraLomake(); });
    }
    function kysy(id) { var x = S(); x.poistaa = id; x.poistoVirhe = false; env.piirra(); }
    function peruPoisto() { var x = S(); x.poistaa = null; env.piirra(); }
    function poista(id, pv) {
      var x = S(); if (x.tallentaa) return Promise.resolve(); x.tallentaa = true; x.poistoVirhe = false;
      var ok = env.demo() ? Promise.resolve('poistettu') : Promise.resolve().then(function () { if (!env.verkossa()) throw Object.assign(new Error('ei yhteyttä'), { code: 'tm/ei-yhteytta' }); return env.token(); }).then(function () { return env.aikaraja(tmMlPoista(tx(), pv, id)); });
      return ok.then(function () { x.tallentaa = false; x.poistaa = null; if (x.docs && x.docs[pv] && Array.isArray(x.docs[pv].sessiot)) x.docs[pv].sessiot = x.docs[pv].sessiot.filter(function (s) { return !(s && s.id === id && s.lahde === 'muu_liikunta'); }); env.piirra(); env.paivita(); return lataaViikko(); },
        function () { x.tallentaa = false; x.poistoVirhe = true; env.piirra(); });
    }
    var api = { S: S, sivu: sivu, sivuHTML: sivuHTML, avaa: avaa, sulje: sulje, takaisin: takaisin, milloin: milloin, laji: function (a) { valitse('laji', a); }, kesto: function (a) { valitse('kesto', a); }, raskaus: function (a) { valitse('raskaus', a); }, pvm: pvm, teksti: teksti, tallenna: tallenna, kysy: kysy, peruPoisto: peruPoisto, poista: poista, lataaViikko: lataaViikko, vk: vk, rivi: function (c) { return tmMlRiviHTML(Object.assign({ t: env.t }, c || {})); }, mina: function (c) { return tmMlMinaRiviHTML(Object.assign({ t: env.t }, c || {})); } };
    W._p7MlA = api; return api;
  }

  var API = { OLETUS: OLETUS, LAJIT: LAJIT, LAJI_FI: LAJI_FI, KESTOT: KESTOT, MAX_PV: MAX_PV, MAX_LAJI: MAX_LAJI, tmMlSiirra: tmMlSiirra, tmMlVirhe: tmMlVirhe, tmMlValmis: tmMlValmis, tmMlSessio: tmMlSessio, tmMlId: tmMlId, tmMlLisaa: tmMlLisaa, tmMlPoista: tmMlPoista, tmMlLajiNimi: tmMlLajiNimi, tmMlViikko: tmMlViikko, tmMlMinSiirto: tmMlMinSiirto, tmMlSiirtoPaivalle: tmMlSiirtoPaivalle,
    tmMlRiviHTML: tmMlRiviHTML, tmMlMinaRiviHTML: tmMlMinaRiviHTML, tmMlLomakeHTML: tmMlLomakeHTML, tmMlViikkoHTML: tmMlViikkoHTML, tmMlLiima: tmMlLiima };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TM_MUU_LIIKUNTA = API;
})(typeof window !== 'undefined' ? window : this);
