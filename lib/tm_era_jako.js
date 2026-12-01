/* ════════════════════════════════════════════════════════════════════════
   tm_era_jako.js — tuonnin batch-erien jako Rulesin get()-rajan mukaan.
   Ongelma (1.12.2026): Rules v3.80 (#1201) `eiUuttaPerutulle(seuraId, pelaajaId)` tekee
   get(seurat/{s}/pelaajat/{p}) JOKAISESTA luotavasta alikokoelmadokumentista. Firestore sallii
   batched writessa Rulesissa enintään 20 dokumenttihakua koko erässä → 400 pelaajan erä hylätään
   kokonaan PERMISSION_DENIED (myös SA:lta). onSuperAdmin() = exists(admins/uid) lisää yhden haun/erä.
   10 pelaajaa + 1 = 11 ≤ 20; marginaali tarkoituksella (ÄLÄ nosta 19:ään).
   · TM_BATCH_PELAAJAT_RULES_GET (10) — max ERI pelaajaa / erä kun erässä on alikokoelma-create
   · tmJaaPelaajaEriin(rivit, pelaajaIdFn, opts) → [[rivi,...], ...]  (järjestys säilyy; sama pelaaja ei jakaudu eri erille jos mahtuu)
        opts: { maxPelaajat (oletus 10), maxDokit (oletus 400 = rivejä/erä; Firestoren raja 500 kirjoitusta) }
   · tmEranPelaajaIdt(era, pelaajaIdFn) → uniikit doc-ID:t (konsoliin, EI nimiä §39)
   · tmEraVirheKoodi(e) → 'permission-denied' | … (konsoliin)
   · tmEraVirheYhteenveto(epaonnistuneet, nimiFn) → ruudulle (SA/henkilökunta): nimet nimeltä
        epaonnistuneet: [{ era:[rivi], koodi, viesti }]
   PURE (DOMia ei). Dual-export: module.exports || window.TM_ERA_JAKO.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var TM_BATCH_PELAAJAT_RULES_GET = 10;
  var OLETUS_MAX_DOKIT = 400;

  function tmJaaPelaajaEriin(rivit, pelaajaIdFn, opts) {
    opts = opts || {};
    var maxP = opts.maxPelaajat > 0 ? opts.maxPelaajat : TM_BATCH_PELAAJAT_RULES_GET;
    var maxD = opts.maxDokit > 0 ? opts.maxDokit : OLETUS_MAX_DOKIT;
    var erat = [], era = [], pelaajat = {}, pn = 0;
    (rivit || []).forEach(function (r) {
      var id = String(pelaajaIdFn(r));
      var uusi = !Object.prototype.hasOwnProperty.call(pelaajat, id);
      if (era.length && ((uusi && pn >= maxP) || era.length >= maxD)) { erat.push(era); era = []; pelaajat = {}; pn = 0; uusi = true; }
      if (uusi) { pelaajat[id] = true; pn++; }
      era.push(r);
    });
    if (era.length) erat.push(era);
    return erat;
  }

  function tmEranPelaajaIdt(era, pelaajaIdFn) {
    var nahty = {}, ulos = [];
    (era || []).forEach(function (r) { var id = String(pelaajaIdFn(r)); if (!nahty[id]) { nahty[id] = true; ulos.push(id); } });
    return ulos;
  }

  function tmEraVirheKoodi(e) {
    var c = e && typeof e.code === 'string' ? e.code : '';
    c = c.replace(/^(functions|firestore|auth|storage)\//, '').toLowerCase().replace(/[^a-z0-9\-_\/]/g, '').slice(0, 40);
    return c || 'tuntematon';
  }

  function tmEraVirheYhteenveto(epaonnistuneet, nimiFn) {
    var osat = [];
    (epaonnistuneet || []).forEach(function (x, i) {
      var nahty = {}, nimet = [];
      (x.era || []).forEach(function (r) { var n = String(nimiFn(r) || '?'); if (!nahty[n]) { nahty[n] = true; nimet.push(n); } });
      osat.push('Erä ' + (x.eraNro || (i + 1)) + ' (' + (x.koodi || 'virhe') + '): ' + nimet.join(', '));
    });
    return osat.join(' · ');
  }

  var API = { TM_BATCH_PELAAJAT_RULES_GET: TM_BATCH_PELAAJAT_RULES_GET, tmJaaPelaajaEriin: tmJaaPelaajaEriin, tmEranPelaajaIdt: tmEranPelaajaIdt, tmEraVirheKoodi: tmEraVirheKoodi, tmEraVirheYhteenveto: tmEraVirheYhteenveto };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.TM_ERA_JAKO = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
