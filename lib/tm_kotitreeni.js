/* ════════════════════════════════════════════════════════════════════════
   tm_kotitreeni.js — kehon treenit (kotiharjoitteet) pelaajan Tänään-sivulle: PURE-logiikka (ei Firebasea, ei DOM:ia, ei tallennusta).
   Lähde: .briefit/CODE_BRIEF_KEHON_TREENIT.md (PR A, luvut 1.2 ja 7 — luku 7 voittaa). Data: lib/tm_kotitreeni_data.js (generoitu docs/data/kotiharjoitteet_v1.json:sta).
   Ei näy pelaajalle vielä: Tänään-rivi, harjoitesivut ja kirjaus tulevat PR B:ssä lipun `kotitreeni_v1` takana; vastaukset ja Rules PR C:ssä.
   Kaikki funktiot ottavat ISO-päivän (YYYY-MM-DD, paikallinen päivä: lib/tm_pvm.js tmPaivaIso) — ei Date.now():ta, ei UTC-päivää → sama syöte, sama tulos.

   · tmKtIka(pvm, syntymaVuosi) / tmKtIkaryhma(...)     → ikä (vuosiluku, kuten _laskeStage) · '8-12' | '13-19' | null (alle 8 tai yli 19 = ei riviä)
   · tmKtKasvu(pelaaja, pvm)                              → { tila, rajoitettu, paluuViikko (1–6 | null), varovainen } — tila AINA tmPhvKuormaTila; luku 7 (b)
   · tmKtKertoja(c)                                       → { n, rivit } | null — kertaa viikossa (taulukko 1.2 a)
   · tmKtPaivat(c, n)                                     → [ISO-päivät] ma–su (1.2 b); tmKtViikko(c) → { ikaryhma, kertoja, paivat:[{pvm, tehty}] } | null
   · tmKtTeema(c) / tmKtHeikoin(c)                        → fy_* | 'fy_liikehallinta' (1.2 c)
   · tmKtTreeni(c)                                        → { viikko, tanaan: { pvm, tehty, kesto_min, lammittely, harjoitteet:[…] } | null } (1.2 d–g)
   · tmKtMuoto(h, kasvu, st)                              → näytettävä muoto ({n} täytettynä) | null (1.2 f–g)
   · tmKtVastaus(h, st, vastaus, kasvu) · tmKtKokeilen · tmKtJatkan → eteneminen (1.2 h; käyttöön vasta PR C:ssä)
   c (konteksti) = { pvm, pelaaja (pelaajadokumentti: syntymaVuosi, sukupuoli, biologinenIka_viimeisin), jaksot:[{fy, alku, kesto_vk}] (pelaajan joukkuejakso_viite-kopiot; luetaan vain jos alku <= pvm < alku + kesto_vk vk, vanha kopio ilman fy = ei teemaa),
     kalenteri: null | [{tyyppi:'harjoitus'|'ottelu', pvm}] (null = ei saatu → oletuspäivät), toinenLaji: null|bool (edellisen täyden viikon kirjaukset), lepo:[ISO] (pelaajan omat lepomerkinnät),
     tehdyt:[ISO] (kuluvan viikon + edellisen viikon sunnuntain tehdyt kehon treenit), joukkueenPakettiTanaan: bool, kausiAlku: ISO (pelikauden alku), fyysinen: tmFyysinenPelaaja-tulos, tila: { muodot: { <harjoiteId>: { muoto, porras, hall, kasvu } } } }
   Dual-export: module.exports || window.TM_KOTITREENI.
   ════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  function _req(nimi, polku) {
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') { try { return require(polku); } catch (e) { return null; } }
    return root[nimi] || null;
  }
  function _D() { return _req('TM_KOTITREENI_DATA', './tm_kotitreeni_data.js') || { parit: {}, harjoitteet: [] }; }
  function _PHV() { return _req('TM_PHV', './tm_phv_tila.js'); }
  function _LU() { var L = _req('TM_KOTI_LUVUT', './tm_koti_luvut.js'); return L && (L.kypsyysEstetty ? L : L.TM_KOTI_LUVUT) || null; }
  function _FY() { var F = _req('TM_FYSINEN', './tm_fyysinen.js'); return F && (F.TESTIT ? F : F.TM_FYSINEN) || null; }

  var TASOT = ['helpompi', 'perus', 'vaikeampi'];
  var KERTOJA = [[2, 3, 3], [2, 1, 2], [1, 1, 1]];                       // rivi: ei fyysistä teemaa · on fyysinen teema · yli 4 joukkueharjoitusta tai toinen laji; sarake: 8–12 · 13–15 · 16–19
  var OLETUS_PAIVAT = { 1: [2], 2: [1, 3], 3: [0, 2, 4] };               // ma = 0: 3 kertaa ma/ke/pe · 2 kertaa ti/to · 1 kerta ke
  var TEEMAT = ['fy_nopeus', 'fy_rajahtavyys', 'fy_ketteryys', 'fy_liikehallinta'];
  var OSA_TEEMA = { kiihdytys: 'fy_nopeus', maksinopeus: 'fy_nopeus', voima: 'fy_rajahtavyys', aerobinen: 'fy_kestavyys', ketteryys: 'fy_ketteryys', suunnanmuutos: 'fy_ketteryys' };   // peilaa lib/tm_fyysteemat.js OSAINDEKSI_TEEMA
  var SISALTO = { fy_nopeus: [1, 1], fy_rajahtavyys: [2, 1], fy_ketteryys: [1, 1], fy_liikehallinta: [2, 2] };   // [teeman harjoitteita, perustaa]; nopeus: seinädrillipäivänä perustaa 2

  /* ── päivät: päivänumero = päiviä 1.1.1970:stä; ma = 0 ── */
  function _pn(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso == null ? '' : iso)); if (!m) return null;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]); if (new Date(t).getUTCMonth() !== +m[2] - 1) return null;
    return Math.round(t / 864e5);
  }
  function _mpn(x) {   // mittauspäivä: ISO-merkkijono, Date tai Firestore Timestamp
    if (x && typeof x.toDate === 'function') x = x.toDate();
    if (x instanceof Date && !isNaN(x.getTime())) return Math.round(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5);
    return _pn(x);
  }
  function _iso(n) { var d = new Date(n * 864e5), p = function (v) { return v < 10 ? '0' + v : '' + v; }; return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()); }
  function _wd(n) { return (((n + 3) % 7) + 7) % 7; }
  function _vk(n) { return Math.floor((n + 3) / 7); }
  function _plusKk(n, k) { var d = new Date(n * 864e5), y = d.getUTCFullYear(), m = d.getUTCMonth() + k, viim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return Math.round(Date.UTC(y, m, Math.min(d.getUTCDate(), viim)) / 864e5); }
  function _mod(a, b) { return ((a % b) + b) % b; }
  function _num(x) { return typeof x === 'number' && isFinite(x); }

  /* ── ikä ── */
  function tmKtIka(pvm, sv) { var n = _pn(pvm), s = Number(sv); if (n == null || sv == null || sv === '' || !isFinite(s)) return null; return +_iso(n).slice(0, 4) - s; }
  function tmKtIkaryhma(pvm, sv) { var a = tmKtIka(pvm, sv); return a == null || a < 8 || a > 19 ? null : (a <= 12 ? '8-12' : '13-19'); }

  /* ── kasvupyrähdys ja paluu (1.2 f–g, luku 7 b) ── */
  function tmKtKasvu(p, pvm) {
    var tyhja = { tila: null, rajoitettu: true, paluuViikko: null, varovainen: false }, pn = _pn(pvm), PH = _PHV();
    if (pn == null || !PH || !p || typeof p !== 'object') return tyhja;   // ei voida päätellä → varovaisin
    var nyt = new Date(+_iso(pn).slice(0, 4), +_iso(pn).slice(5, 7) - 1, +_iso(pn).slice(8, 10), 12), bio = p.biologinenIka_viimeisin, mp = bio ? _mpn(bio.mittauspaiva) : null;
    var koodi = PH.tmPhvTila(p), doc = p;
    if (koodi === 'PRE' && (mp == null || mp > pn || pn > _plusKk(mp, 6))) { doc = Object.assign({}, p); delete doc.biologinenIka_viimeisin; koodi = 'tuntematon'; }   // vanha PRE ei riitä → kuin mittaamaton (vain tässä libissä)
    var tila = PH.tmPhvKuormaTila(doc, nyt), paluu = null, varov = false;
    if (koodi === 'POST' || koodi === 'AN') {
      if (mp == null || mp > pn) varov = true;
      else {
        var pv = pn - mp, ero = _num(bio.ika_mittaushetkella) && _num(bio.phv_ika) ? Math.round((bio.ika_mittaushetkella - bio.phv_ika) * 100) / 100 : null;
        if (pv < 42 && !(ero != null && ero > 1.5)) paluu = Math.floor(pv / 7) + 1;
      }
    } else if (koodi === 'tuntematon' && tila === null) {   // mittaamaton: ikäikkuna päättyi vuodenvaihteessa (tytöt 14, pojat 16) → 42 päivää 1.1.:stä
      var sv = Number(p.syntymaVuosi), sp = String(p.sukupuoli || '').toUpperCase();
      if (p.syntymaVuosi != null && isFinite(sv)) { var pv2 = pn - _pn((sv + (sp === 'N' || sp === 'T' ? 14 : 16)) + '-01-01'); if (pv2 >= 0 && pv2 < 42) paluu = Math.floor(pv2 / 7) + 1; }
    }
    return { tila: tila, rajoitettu: tila === 'PH' || tila === 'LAH' || tila === 'tuntematon', paluuViikko: paluu, varovainen: varov };
  }

  /* ── jakso on voimassa vain aikanaan (luku 8): alku <= päivä < alku + kesto_vk viikkoa; alku tai kesto_vk puuttuu → jaksoa ei käytetä ── */
  function _voimassa(c) {
    var pn = _pn(c && c.pvm);
    return (c && c.jaksot || []).filter(function (j) { var a = j ? _pn(j.alku) : null, k = j ? Number(j.kesto_vk) : NaN; return pn != null && a != null && isFinite(k) && k > 0 && a <= pn && pn < a + k * 7; });
  }

  /* ── kertaa viikossa (1.2 a) ── */
  function _viikonHarjoitukset(c) {
    if (!Array.isArray(c.kalenteri)) return null;
    var pn = _pn(c.pvm), ma = pn - _wd(pn), k = 0;
    c.kalenteri.forEach(function (ev) { var d = ev ? _pn(ev.pvm) : null; if (ev && ev.tyyppi === 'harjoitus' && d != null && d >= ma && d <= ma + 6) k++; });
    return k;
  }
  function tmKtKertoja(c) {
    var ika = tmKtIka(c && c.pvm, c && c.pelaaja && c.pelaaja.syntymaVuosi); if (ika == null || ika < 8 || ika > 19) return null;
    var col = ika <= 12 ? 0 : ika <= 15 ? 1 : 2, jaksot = _voimassa(c), rivit = [];
    if (!jaksot.length) rivit.push(0); jaksot.forEach(function (j) { rivit.push(j.fy ? 1 : 0); });   // ei voimassa olevaa jaksoa = ei fyysistä teemaa; kaksi joukkuetta → pienin luku
    var hk = _viikonHarjoitukset(c); if ((hk != null && hk > 4) || c.toinenLaji === true) rivit.push(2);   // tieto puuttuu (null) → riviä ei käytetä
    return { n: Math.min.apply(null, rivit.map(function (r) { return KERTOJA[r][col]; })), rivit: rivit.filter(function (r, i) { return rivit.indexOf(r) === i; }) };
  }

  /* ── päivät (1.2 b) ── */
  function tmKtPaivat(c, n) {
    var pn = _pn(c.pvm), ma = pn - _wd(pn), kal = Array.isArray(c.kalenteri) ? c.kalenteri : null;
    var kaikkiTehdyt = (c.tehdyt || []).map(_pn).filter(function (d) { return d != null && d >= ma - 1 && d <= ma + 6; });   // mukana edellisen viikon sunnuntai: su ja ma ovat peräkkäisiä päiviä
    var tehdyt = kaikkiTehdyt.filter(function (d) { return d >= ma; }).sort(function (a, b) { return a - b; });
    var viereinenTehty = function (d) { return kaikkiTehdyt.some(function (t) { return Math.abs(t - d) === 1; }); };
    var lepo = {}, ottelu = {}, harj = {}; (c.lepo || []).forEach(function (x) { var d = _pn(x); if (d != null) lepo[d] = 1; });
    (kal || []).forEach(function (ev) { var d = ev ? _pn(ev.pvm) : null; if (d == null) return; if (ev.tyyppi === 'ottelu') { ottelu[d] = 1; ottelu[d - 1] = 1; } else if (ev.tyyppi === 'harjoitus') harj[d] = 1; });
    var vapaa = function (d) { return !lepo[d] && !(d === pn && c.joukkueenPakettiTanaan && tehdyt.indexOf(d) < 0); };
    var suunnitelma = [];
    if (!kal) suunnitelma = (OLETUS_PAIVAT[n] || []).map(function (i) { return ma + i; }).filter(vapaa);   // kalenteri puuttuu → oletuspäivät
    else {
      var ehdokkaat = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return ma + i; }).filter(function (d) { return vapaa(d) && !ottelu[d] && !viereinenTehty(d); })
        .sort(function (a, b) { return (harj[a] ? 1 : 0) - (harj[b] ? 1 : 0) || a - b; });   // ensin päivät ilman joukkueen harjoitusta
      ehdokkaat.forEach(function (d) { if (suunnitelma.length < n && !suunnitelma.some(function (x) { return Math.abs(x - d) === 1; })) suunnitelma.push(d); });
    }
    suunnitelma = suunnitelma.filter(function (d) { return tehdyt.indexOf(d) < 0 && !viereinenTehty(d); }).sort(function (a, b) { return a - b; });
    while (tehdyt.length + suunnitelma.length > n && suunnitelma.length) suunnitelma.pop();   // tehty treeni pysyy tehtynä, myöhäisin tulevan päivän paikka väistyy
    return tehdyt.concat(suunnitelma).sort(function (a, b) { return a - b; }).map(function (d) { return { pvm: _iso(d), tehty: tehdyt.indexOf(d) >= 0 }; });
  }
  function tmKtViikko(c) {
    if (!c || _pn(c.pvm) == null) return null;
    var ry = tmKtIkaryhma(c.pvm, c.pelaaja && c.pelaaja.syntymaVuosi), k = ry ? tmKtKertoja(c) : null; if (!ry || !k) return null;
    return { ikaryhma: ry, kertoja: k.n, rivit: k.rivit, paivat: tmKtPaivat(c, k.n) };
  }

  /* ── teema (1.2 c) ── */
  function tmKtHeikoin(c) {
    var f = c && c.fyysinen, LU = _LU(), FY = _FY(); if (!f || f.tila !== 'kehityskohde' || !Array.isArray(f.osat) || !LU || !FY) return null;   // vahti puuttuu → ei valintaa (fail-closed)
    var tasoOsa = function (osa) { var m = 9; Object.keys(FY.TESTIT).forEach(function (t) { if (FY.TESTIT[t] === osa && f.tasot && f.tasot[t] < m) m = f.tasot[t]; }); return m; };
    var kelpo = f.osat.filter(function (o) { return !LU.kypsyysEstetty(o, c.pelaaja); });
    kelpo = kelpo.map(function (o, i) { return { o: o, t: tasoOsa(o), i: i }; }).sort(function (a, b) { return a.t - b.t || a.i - b.i; });
    return kelpo.length ? kelpo[0].o : null;
  }
  function tmKtTeema(c) {
    var j = _voimassa(c).filter(function (x) { return x.fy; })[0], fy = j ? j.fy : null;   // 1. seuran oma kotiharjoite: paikka jätetty, ei toteutettu
    if (fy === 'fy_kestavyys') return 'fy_liikehallinta';
    if (fy && TEEMAT.indexOf(fy) >= 0) return fy;
    var t = OSA_TEEMA[tmKtHeikoin(c)];
    return t && t !== 'fy_kestavyys' && TEEMAT.indexOf(t) >= 0 ? t : 'fy_liikehallinta';
  }

  /* ── muoto (1.2 f–g) ── */
  function _raja(h, g) {   // suurin sallittu muotoindeksi
    var ai = TASOT.indexOf(h.aloitus), r = 2, pal = g && g.paluuViikko;
    if (g && g.varovainen) r = Math.min(r, ai);
    if (pal && h.paluu === 'toistot') r = Math.min(r, 1);
    if (pal && h.paluu === 'muu') r = Math.min(r, pal <= 4 ? 0 : 1);
    return r;
  }
  function _taytaN(m, n) {
    var ulos = {}; ['fi', 'sv'].forEach(function (k) { ulos[k] = {}; Object.keys(m[k]).forEach(function (a) { ulos[k][a] = n == null ? m[k][a] : String(m[k][a]).replace(/\{n\}/g, String(n)); }); });
    return ulos;
  }
  function _ulos(h, id, m, n, extra) {
    return Object.assign({ id: h.id, nimi: h.nimi, muotoId: id, teksti: _taytaN(m, n), n: n == null ? null : n, hyppy: !!h.hyppy, lammittely: !!h.lammittely, jakson_loppu: h.jakson_loppu || null }, extra || {});
  }
  function tmKtMuoto(h, g, st) {
    if (!h || !Array.isArray(h.muodot)) return null; st = st || {}; g = g || { rajoitettu: true };
    var ai = TASOT.indexOf(h.aloitus), mu = function (t) { return h.muodot.filter(function (m) { return m.taso === t; })[0]; };
    if (g.rajoitettu) {   // vain kasvu 'k' -muodot; kevyt tai kasvu_muodot ensin; ei etenemistä (opittu muoto näkyy erillisellä rivillä)
      var opittu = st.muoto && TASOT.indexOf(st.muoto) >= 0 ? st.muoto : null, hall = { hallinta: true };
      if (h.kevyt) return _ulos(h, 'kevyt', h.kevyt, null, Object.assign({ opittu: opittu }, hall));
      if (h.kasvu_muodot) { var k = h.kasvu_muodot.filter(function (m) { return m.taso === st.kasvu; })[0] || h.kasvu_muodot[0]; return _ulos(h, k.taso, k, null, hall); }
      var sall = h.muodot.filter(function (m) { return m.kasvu === 'k'; }); if (!sall.length) return null;
      var alle = sall.filter(function (m) { return TASOT.indexOf(m.taso) <= ai; }), m = alle.length ? alle[alle.length - 1] : sall[0];
      return _ulos(h, m.taso, m, m.n_oletus != null ? m.n_oletus : null, Object.assign({ opittu: opittu && opittu !== m.taso ? opittu : null }, hall));
    }
    var raja = _raja(h, g), pal = g.paluuViikko, b = st.muoto && TASOT.indexOf(st.muoto) >= 0 ? TASOT.indexOf(st.muoto) : ai;
    if (pal && h.paluu === 'muu' && pal <= 2 && h.kevyt) return _ulos(h, 'kevyt', h.kevyt, null, { hallinta: !!h.hyppy });
    b = Math.min(b, raja); while (b > 0 && mu(TASOT[b]).vahvistus) b--;   // vahvistusta vaativaa muotoa ei tarjota ensimmäisessä versiossa
    var m2 = mu(TASOT[b]), n = null;
    if (pal && h.paluu === 'toistot' && m2.paluu_n) n = m2.paluu_n[Math.min(pal, m2.paluu_n.length) - 1];
    else if (m2.portaat) n = m2.portaat[Math.min(st.muoto === m2.taso && st.porras ? st.porras : 0, m2.portaat.length - 1)];
    else if (m2.n_oletus != null) n = m2.n_oletus;
    return _ulos(h, m2.taso, m2, n, { hallinta: !!h.hyppy });
  }

  /* ── sisältö (1.2 d–e) ── */
  function _valitse(lista, n, siemen) { var ulos = []; for (var i = 0; i < Math.min(n, lista.length); i++) ulos.push(lista[_mod(siemen + i, lista.length)]); return ulos; }
  function _pariIdx(c, ry, pituus) {
    var pn = _pn(c.pvm), kausi = _pn(c.kausiAlku) != null ? _vk(_pn(c.kausiAlku)) : 0;
    if (ry === '8-12') return _mod(Math.floor((_vk(pn) - kausi) / 4), pituus);   // 4 viikon välein, kolme paria kiertää
    var j = _voimassa(c)[0];
    if (j) return _mod(Math.floor((_vk(_pn(j.alku)) - kausi) / Math.max(1, Number(j.kesto_vk) || 6)), pituus);   // sama pari koko jakson
    return _mod(Math.floor((_vk(pn) - kausi) / 6), pituus);   // ei jaksoa → 6 viikon välein pelikauden alusta
  }
  function tmKtTreeni(c) {
    var v = tmKtViikko(c); if (!v) return { viikko: null, tanaan: null };
    var slot = -1; v.paivat.forEach(function (d, i) { if (d.pvm === c.pvm) slot = i; }); if (slot < 0) return { viikko: v, tanaan: null };
    var D = _D(), g = tmKtKasvu(c.pelaaja, c.pvm), tl = (c.tila && c.tila.muodot) || {}, siemen = _vk(_pn(c.pvm)) * 3 + slot, teema = tmKtTeema(c);
    var kaikki = D.harjoitteet.filter(function (h) { return h.ika === v.ikaryhma; });
    var sopii = function (h) { return !!tmKtMuoto(h, g, tl[h.id]); };
    var teemaLista = kaikki.filter(function (h) { return h.teema === teema && sopii(h); }), nT = SISALTO[teema][0], nP = SISALTO[teema][1], tH;
    if (teema === 'fy_nopeus') { var seina = _mod(siemen, 2) === 1; tH = teemaLista.filter(function (h) { return /seinadrilli$/.test(h.id) === seina; }).slice(0, 1); if (seina) nP = 2; }
    else tH = _valitse(teemaLista, nT, siemen);
    var pari = (D.parit[v.ikaryhma] || [])[0] ? D.parit[v.ikaryhma][_pariIdx(c, v.ikaryhma, D.parit[v.ikaryhma].length)] : [];
    var perusta = pari.map(function (id) { return kaikki.filter(function (h) { return h.id === id; })[0]; }).filter(function (h) { return h && sopii(h); });
    var pH = perusta.length > nP ? [perusta[_mod(siemen, perusta.length)]] : perusta.slice(0, nP);   // vain yksi mahtuu → parin liikkeet vuorottelevat
    var hs = tH.map(function (h) { return [h, 'teema']; }).concat(pH.map(function (h) { return [h, 'perusta']; })).map(function (x) { return Object.assign(tmKtMuoto(x[0], g, tl[x[0].id]), { rooli: x[1] }); });
    return { viikko: v, tanaan: { pvm: c.pvm, tehty: v.paivat[slot].tehty, teema: teema, kesto_min: 10, lammittely: hs.some(function (x) { return x.lammittely; }), harjoitteet: hs, kasvu: g } };
  }

  /* ── eteneminen (1.2 h) ── */
  function _tila(st) { var s = Object.assign({}, st || {}); if (s.hall != null) s.hall = Math.max(0, Math.min(2, Math.floor(Number(s.hall)) || 0)); return s; }   // hall = kokonaisluku 0–2 (luku 8)
  function tmKtVastaus(h, st, vastaus, g) {
    st = _tila(st); g = g || {};
    var lista = g.rajoitettu ? h.kasvu_muodot : h.muodot, avain = g.rajoitettu ? 'kasvu' : 'muoto';
    if (!lista || vastaus === 'ohita' || ['hallitusti', 'harjoittelen', 'vaikea'].indexOf(vastaus) < 0) return { tila: st, tarjoa: null, yksiKierros: false };   // rajoitettu tila ohittaa etenemisen (paitsi kasvu_muodot)
    var cur = lista.map(function (m) { return m.taso; }).indexOf(st[avain]); if (cur < 0) cur = g.rajoitettu ? 0 : TASOT.indexOf(h.aloitus);
    var s = _tila(st), m = lista[cur], tarjoa = null, kierros = false; s[avain] = m.taso;
    if (vastaus === 'harjoittelen') s.hall = 0;
    if (vastaus === 'vaikea') { s.hall = 0; if (m.portaat && s.porras > 0) s.porras--; else if (cur > 0) { s[avain] = lista[cur - 1].taso; s.porras = 0; } else kierros = true; }
    if (vastaus === 'hallitusti') {
      s.hall = Math.min(2, (s.hall || 0) + 1);
      if (s.hall >= 2) {
        var seur = lista[cur + 1], raja = g.rajoitettu ? 2 : _raja(h, g);
        if (m.portaat && (!seur || seur.vahvistus || cur + 1 > raja)) tarjoa = (s.porras || 0) < m.portaat.length - 1 ? { tyyppi: 'porras', porras: (s.porras || 0) + 1 } : { tyyppi: 'huippu' };
        else if (!seur) tarjoa = { tyyppi: 'huippu' };
        else if (seur.vahvistus) tarjoa = { tyyppi: 'vahvistus' };   // kt_p_hall2_hyppy, ei riviä "Seuraavaksi"
        else if (cur + 1 <= raja) tarjoa = { tyyppi: 'muoto', muoto: seur.taso };
      }
    }
    return { tila: s, tarjoa: tarjoa, yksiKierros: kierros };
  }
  function tmKtKokeilen(h, st, tarjous, g) {
    var s = _tila(st), avain = g && g.rajoitettu ? 'kasvu' : 'muoto';
    if (tarjous && tarjous.tyyppi === 'muoto') { s[avain] = tarjous.muoto; s.porras = 0; } else if (tarjous && tarjous.tyyppi === 'porras') s.porras = tarjous.porras;
    s.hall = 0; return s;
  }
  function tmKtJatkan(st) { return Object.assign(_tila(st), { hall: 0 }); }   // tarjotaan uudelleen aikaisintaan kahden uuden "Hallitusti"-vastauksen jälkeen

  var API = { TASOT: TASOT, KERTOJA: KERTOJA, tmKtIka: tmKtIka, tmKtIkaryhma: tmKtIkaryhma, tmKtKasvu: tmKtKasvu, tmKtKertoja: tmKtKertoja, tmKtPaivat: tmKtPaivat, tmKtViikko: tmKtViikko,
    tmKtHeikoin: tmKtHeikoin, tmKtTeema: tmKtTeema, tmKtMuoto: tmKtMuoto, tmKtTreeni: tmKtTreeni, tmKtVastaus: tmKtVastaus, tmKtKokeilen: tmKtKokeilen, tmKtJatkan: tmKtJatkan };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) root.TM_KOTITREENI = API;
})(typeof window !== 'undefined' ? window : this);
