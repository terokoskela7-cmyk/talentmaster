/* ════════════════════════════════════════════════════════════════════════
   tm_pdf_rivi.js — Palloliiton tekniikkakilpailu-PDF:n pelaajarivin sarakekartoitus + esikatselun rivivalinta.
   Ongelma (1.12.2026): "+" (ei suoritusta) katkaisi numeroketjun → loppuankkurointi luki väärät sarakkeet.
   · tmPdfKohteet(toks, i) → [{tyyppi:'luku',v} | {tyyppi:'ei'} (yksinäinen "+" / "ES") | {tyyppi:'ov',o,v} ("18+26")]
        Tekstiarvo (kulta/hopea/pronssi) lopettaa; ylimääräinen vuosi ohitetaan.
   · tmPdfKartoita(kohteet, ika) → arvot | null — SARAKESKEEMA ikäluokan mukaan, EI loppuankkurointia:
        KL aika · KL väh · KL tulos · syöttö · pujottelu · [ika ≥ 12: pituus (O+V + väh. TAI yksi "+" koko ryhmälle)] · ponnauttelu · lopputulos
        puuttuva arvo = null (lopputulos null → rivi puutteellinen, kokonaistulosta ei arvata osista)
   · tmPdfValittu(r) — "Tallennetaan / Jätä pois": oletus päällä, puutteellisille pois
   · tmPdfTuplarivit(rivit) — valitut rivit joilla sama pelaajaId + ikäluokka (= sama tallennusdokumentti)
   PURE (DOMia ei). Dual-export: module.exports || window.TM_PDF_RIVI.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var onLuku = function (t) { return /^-?\d+([.,]\d+)?$/.test(t); };
  var onVuosi = function (t) { return /^(19|20)\d{2}$/.test(t); };
  var onES = function (t) { return /^es$/i.test(t); };
  var f = function (s) { return parseFloat(String(s).replace(',', '.')); };

  function tmPdfKohteet(toks, i) {
    var k = [];
    while (i < toks.length) {
      var t = toks[i];
      if (onES(t) || t === '+') { k.push({ tyyppi: 'ei' }); i++; continue; }
      if (onVuosi(t)) { i++; continue; }
      if (onLuku(t)) { k.push({ tyyppi: 'luku', v: f(t) }); i++; continue; }
      var p = t.match(/^(\d+(?:[.,]\d+)?)\+(\d+(?:[.,]\d+)?)$/);
      if (p) { k.push({ tyyppi: 'ov', o: f(p[1]), v: f(p[2]) }); i++; continue; }
      break;
    }
    return k;
  }

  function tmPdfKartoita(kohteet, ika) {
    if (kohteet.length < 5) return null;                         // KL (3) + syöttö + pujottelu vähintään
    if (kohteet.slice(0, 5).some(function (x) { return x.tyyppi === 'ov'; })) return null;
    var k = 0, a = {};
    var luku = function (x) { return (x && x.tyyppi === 'luku') ? x.v : null; };
    var ota = function () { return luku(kohteet[k++]); };
    a.kl_aika = ota(); a.kl_vahennys = ota(); a.kuljetus_laukaus_s = ota(); a.syotto_s = ota(); a.pujottelu_s = ota();
    if (ika >= 12) {
      var x = kohteet[k], jaljella = kohteet.length - k;
      if (x && x.tyyppi === 'ei') k++;                           // yksi "+" korvaa koko pituuspotkuryhmän
      else if (x && x.tyyppi === 'ov') { k++; a.pituuspotku_o = x.o; a.pituuspotku_v = x.v; a.pituuspotku_bonus_s = ota(); }
      else if (x) {                                              // erilliset O, V, väh. (ryhmän pituus = jäljellä − 2, max 3)
        var pit = Math.max(0, Math.min(3, jaljella - 2));
        if (pit === 3) { a.pituuspotku_o = ota(); a.pituuspotku_v = ota(); a.pituuspotku_bonus_s = ota(); }
        else if (pit === 2) { a.pituuspotku_o = ota(); a.pituuspotku_bonus_s = ota(); }
        else if (pit === 1) { a.pituuspotku_bonus_s = ota(); }
      }
    }
    a.ponnauttelu_s = ota();
    a.lopputulos = ota();
    return a;
  }

  function tmPdfValittu(r) { return r._valittu === undefined ? !r.puutteellinen : !!r._valittu; }

  function tmPdfTuplarivit(rivit) {
    var ryhmat = {}, ulos = [];
    rivit.forEach(function (r) {
      if (!r.pelaajaId || !tmPdfValittu(r)) return;
      var k = r.pelaajaId + '|' + (r.ikaluokka || '');
      (ryhmat[k] = ryhmat[k] || []).push(r);
    });
    Object.keys(ryhmat).forEach(function (k) { if (ryhmat[k].length > 1) ryhmat[k].forEach(function (r) { ulos.push(r); }); });
    return ulos;
  }

  var API = { tmPdfKohteet: tmPdfKohteet, tmPdfKartoita: tmPdfKartoita, tmPdfValittu: tmPdfValittu, tmPdfTuplarivit: tmPdfTuplarivit };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.TM_PDF_RIVI = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
