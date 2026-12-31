/* Pelaaja_v7 · erä 1 PR A (PM 25.12.2026, CODE_BRIEF_PELAAJA_ERA1 kohdat 1–4): näkymän vierityksen/kenttien säilytys, uloskirjauksen avaimet,
   pelaajakohtaisen ikkunatilan nollaus, vahvistusikkuna ja kielirivi. Puhdas lib (ei omaa tilaa): sivu välittää body-elementin, avaimet ja callbackit.
   Rivikatto: Pelaaja_v7 on täynnä → uusi logiikka täällä, sivulla vain kytkennät. */
(function (root, tehdas) {
  var api = tehdas(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.TM_P7_NAKYMA = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var TEKSTIKENTTA = /^(text|search|email|tel|url|number|date|)$/i;

  /* ── 1. Vierityksen ja kenttien säilytys draw():ssa ──
     Näkymän avain (_sc + '|' + _tab) sama kuin edellisellä piirrolla → vieritys, kesken oleva teksti ja kohdistus palautetaan.
     Näkymän vaihto → ei palauteta (alkaa ylhäältä). */
  function _polku(juuri, el) {
    var p = [];
    while (el && el !== juuri) { var v = el.parentNode; if (!v) return null; p.unshift(Array.prototype.indexOf.call(v.children, el)); el = v; }
    return el === juuri ? p : null;
  }
  function _elPolulla(juuri, p) {
    var el = juuri;
    for (var i = 0; i < p.length; i++) { el = el && el.children && el.children[p[i]]; if (!el) return null; }
    return el;
  }
  function _kentanAvain(el, laskuri) {
    if (el.id) return '#' + el.id;
    var a = el.attributes, d = '';
    for (var i = 0; i < a.length; i++) if (/^data-/.test(a[i].name)) { d = a[i].name; break; }
    if (!d) return null;
    laskuri[d] = (laskuri[d] || 0) + 1;
    return d + ':' + laskuri[d];
  }
  function tallenna(body) {
    var tila = { avain: body && body.getAttribute ? body.getAttribute('data-p7-nakyma') : null, vieritys: [], kentat: {}, fokus: null };   // edellisen piirron näkymä
    if (!body || !body.querySelectorAll) return tila;
    var kaikki = [body].concat(Array.prototype.slice.call(body.querySelectorAll('*')));
    kaikki.forEach(function (el) { if (el.scrollTop > 0) { var p = _polku(body, el); if (p) tila.vieritys.push({ p: p, top: el.scrollTop }); } });
    var laskuri = {}, aktiivinen = body.ownerDocument && body.ownerDocument.activeElement;
    Array.prototype.forEach.call(body.querySelectorAll('textarea,input'), function (el) {
      if (el.tagName === 'INPUT' && !TEKSTIKENTTA.test(el.type || '')) return;
      var k = _kentanAvain(el, laskuri); if (!k) return;
      tila.kentat[k] = { arvo: el.value, a: el.selectionStart, b: el.selectionEnd };
      if (el === aktiivinen) tila.fokus = k;
    });
    return tila;
  }
  /* Palauttaa vierityksen ja kentät, jos näkymän avain on sama kuin edellisellä piirrolla. Palauttaa true, jos palautettiin. */
  function palauta(body, tila, avain) {
    if (body && body.setAttribute) body.setAttribute('data-p7-nakyma', avain);   // seuraava tallenna() vertaa tähän
    if (!body || !tila || tila.avain !== avain) return false;
    var scene = body.querySelector && body.querySelector('.scene');
    if (scene && tila.vieritys.length) scene.style.animation = 'none';   // sama näkymä uudelleen: ei fadeUp-välähdystä
    tila.vieritys.forEach(function (v) { var el = _elPolulla(body, v.p); if (el) el.scrollTop = v.top; });
    var laskuri = {};
    Array.prototype.forEach.call(body.querySelectorAll('textarea,input'), function (el) {
      if (el.tagName === 'INPUT' && !TEKSTIKENTTA.test(el.type || '')) return;
      var k = _kentanAvain(el, laskuri), s = k && tila.kentat[k]; if (!s) return;
      if (s.arvo && !el.value && !el.disabled) el.value = s.arvo;   // vain kesken oleva teksti; tyhjennys tai uusi arvo sivulta voittaa
      if (k === tila.fokus && typeof el.focus === 'function') {
        try { el.focus({ preventScroll: true }); if (s.a != null && el.setSelectionRange) el.setSelectionRange(s.a, s.b); } catch (e) { /* kenttätyyppi ei tue valintaa */ }
      }
    });
    return true;
  }

  /* ── 3. Uloskirjaus: säilytettävät avaimet ── */
  var SAILYTA = /^(tm_pelaaja_tunnus|tm_kieli|tm_pelaaja_tervetullut_.*|tm_pwa_kehote_ohitettu|tm_kentta_laite)$/;
  function ulosPoistettavat(avaimet) {
    return (avaimet || []).filter(function (k) { return /^tm_|^tm-/.test(k) && !SAILYTA.test(k); });
  }

  /* ── 4. Pelaajakohtainen ikkunatila ──
     Sivun `let`-tilat nollataan sivun omassa _nollaaPelaajaTila():ssa; tämä hoitaa window-kentät ja kuuntelijat. */
  /* Oletukset = sivun alkuarvot (null / undefined / tyhjä rakenne); tehdas → uusi objekti joka kerta. */
  var IKKUNA_OLETUKSET = {
    _p7Notif: null, _p7Kalenteri: null, _p7Kertyma: undefined, _p7Liput: undefined, _p7Kaaviot: null, _p7Sitoumus: null, _p7SitoumusVuosi: null, _p7SeuraPankki: null,
    _p7Tilaus: null, _p7Tavoite: null, _p7IdpLuettu: false, _p7IdpPiirretty: false, _p7IdpTaustaToastattu: false, _p7KaavioValittu: null,
    _kompleksisuusTaso: undefined, _kirjauksiaYhteensa: undefined, _havData: function () { return []; }, _havPuskuri: null, _havEnnakko: null, _havLkm: 0, _minaD3: function () { return {}; },
    _p7Pelaaja: function () { return { seuraId: null, pelaajaId: null }; }, _p7K3: function () { return { valittu: null, omaAuki: false, oma: '', tallentaa: false }; },
    _p7Vk: function () { return { pvm: null, tila: null, valinnat: {}, lause: '', tallentaa: false, kysymykset: [] }; },
    _p7Kp: function () { return { ladattu: 0, ketjut: null, valittu: null, valinta: '', teksti: '', tallentaa: false }; },
    _p7Tr: null, _p7Ml: null, _p7TrH: null, _p7HarjoiteNimi: null,   // C2: treenisivun tila + päivän treeni; vanha pelaaja ei saa periä "Treeni tehty" -tilaa
    _p7Jv: function () { return { valittu: null, oma: '', teko: '', vaihda: false, tallentaa: false, arvio: null, lTeksti: '', loppuAlkoi: null }; },
    _ennakko: function () { return { id: null, p: Object.create(null) }; }, _ennakkoAlku: null, _ennTaustaAika: 0
  };
  var IKKUNA_KENTAT = Object.keys(IKKUNA_OLETUKSET);
  function nollaaIkkuna(win) {
    if (!win) return [];
    try { if (typeof win._havUnsub === 'function') win._havUnsub(); } catch (e) { /* kuuntelija jo suljettu */ }
    win._havUnsub = null;
    IKKUNA_KENTAT.forEach(function (k) { var o = IKKUNA_OLETUKSET[k]; win[k] = typeof o === 'function' ? o() : o; });
    return ['_havUnsub'].concat(IKKUNA_KENTAT);
  }

  /* ── 3. Vahvistusikkuna (oma, ei confirm()) ── tekstit sivulta (T-funktio) ── */
  function ulosVahvistus(doc, kirjaudu, T) {
    doc = doc || (typeof document !== 'undefined' ? document : null); if (!doc || doc.getElementById('p7UloOv')) return;
    var ov = doc.createElement('div');
    ov.id = 'p7UloOv'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.style.cssText = 'position:fixed;inset:0;z-index:400;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box';
    var nappi = 'flex:1;min-height:44px;border-radius:4px;font-size:13px;font-weight:600;cursor:pointer;font-family:var(--font-b);';
    ov.innerHTML = '<div style="width:100%;max-width:320px;background:var(--bg2);border:.5px solid var(--border2);padding:22px 20px;box-sizing:border-box">'
      + '<div style="font-family:var(--font-d);font-size:22px;color:var(--text);margin-bottom:18px;line-height:1.2">' + T('pelaaja.ulos_vahvistus_otsikko') + '</div>'
      + '<div style="display:flex;gap:10px"><button type="button" data-ulo="peruuta" style="' + nappi + 'background:transparent;border:.5px solid var(--border2);color:var(--ink2)">' + T('yleiset.peruuta') + '</button>'
      + '<button type="button" data-ulo="ulos" style="' + nappi + 'background:var(--teal);border:none;color:var(--text)">' + T('auth.kirjaudu_ulos') + '</button></div></div>';
    ov.addEventListener('click', function (e) {
      var k = e.target && e.target.getAttribute && e.target.getAttribute('data-ulo');
      if (k === 'ulos') { ov.remove(); kirjaudu(); } else if (k === 'peruuta' || e.target === ov) ov.remove();
    });
    doc.body.appendChild(ov);
    var p = ov.querySelector('[data-ulo="peruuta"]'); if (p && p.focus) p.focus();
  }

  /* ── 2. Kielirivi kirjautumissivun alareunaan (lokalisaatiopalkki on vain demossa) ── */
  var KIELET = [['fi', 'FI'], ['sv', 'SV'], ['en', 'EN']];
  function kieliRivi(nyt) {
    return '<div style="display:flex;justify-content:center;gap:4px;margin-top:14px">' + KIELET.map(function (k) {
      var on = String(nyt) === k[0];
      return '<button type="button" onclick="setLoc(\'' + k[0] + '\')" aria-pressed="' + on + '" style="min-width:44px;min-height:32px;background:' + (on ? 'var(--teal)' : 'transparent')
        + ';border:.5px solid var(--border2);color:' + (on ? 'var(--text)' : 'var(--ink3)') + ';font-size:10px;font-weight:600;letter-spacing:.16em;border-radius:3px;cursor:pointer">' + k[1] + '</button>';
    }).join('') + '</div>';
  }

  /* ── 5. Seuran nimi (PM 26.12.2026, kohta 9): palvelin palauttaa `seuraNimi` kirjautuessa → laitteelle avaimella, jossa on seuran tunniste
     (väärän seuran nimi ei voi näkyä). Puuttuu → '' (näkymä jättää rivin pois, tunnistetta ei näytetä). Palautus on HTML-escapattu. ── */
  function seuraNimiAvain(seuraId) { return seuraId ? 'tm_seura_nimi_' + String(seuraId) : null; }
  function tallennaSeuraNimi(storage, seuraId, nimi) {
    var a = seuraNimiAvain(seuraId); if (!storage || !a) return false;
    try { if (typeof nimi === 'string' && nimi.trim()) { storage.setItem(a, nimi.trim().slice(0, 120)); return true; } storage.removeItem(a); } catch (e) { /* tallennus estetty */ }
    return false;
  }
  function seuraNimi(storage, seuraId) {
    var a = seuraNimiAvain(seuraId); if (!storage || !a) return '';
    var n = ''; try { n = String(storage.getItem(a) || '').trim(); } catch (e) { return ''; }
    if (!n) return '';   // tunniste-nimen (palvelin palauttaa null, jos nimeä ei ole) hylkäys on palvelimella; KPV/EIF/GrIFK/VIFK ovat oikeita nimiä
    return n.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  return { seuraNimi: seuraNimi, tallennaSeuraNimi: tallennaSeuraNimi, seuraNimiAvain: seuraNimiAvain, tallenna: tallenna, palauta: palauta, ulosPoistettavat: ulosPoistettavat, SAILYTA: SAILYTA, IKKUNA_KENTAT: IKKUNA_KENTAT, nollaaIkkuna: nollaaIkkuna, ulosVahvistus: ulosVahvistus, kieliRivi: kieliRivi };
});
