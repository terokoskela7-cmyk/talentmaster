/* ════════════════════════════════════════════════════════════════════════
   tm_p7_jakso.js — Pelaaja_v7 · uusi jakso pelaajan sovelluksessa (CODE_BRIEF_PELAAJA_UUSI_JAKSO, Teron palaute 26.12.2026). PURE (ei DOMia, ei Firebasea).
   Pelaaja_v7 on täynnä (rivikatto) → päättelyt täällä, sivulla vain kytkennät. Dual-export: module.exports || window.TM_P7_JAKSO.
   · tmJaksoAjat(jf, tanaan)          → null | { tila:'ennen'|'kaynnissa'|'paattynyt', alku, loppu (alku + kesto_vk × 7 pv, kuten Polun tmKtKatselmusIso; oletus 4 vk), paivaaAlkuun, paivaaLoppuun }
   · tmJaksoPvm(iso) / tmJaksoVali(jf) → "26.12." / "26.12.–6.2."   (sama laskenta kuin Polussa)
   · tmSanastoNimi(avain, nimi, kieli, libT) → aiheen nimi SAMASTA sanastosta kuin valmentajalla (tm_sanasto sn_y_*): fi sanasto, sv tmLibT, en → fi-sanasto (en-nimiä ei ole); tuntematon avain → tallennettu nimi, ei kokonaan isoilla
   · tmJaksonAihe(p, tanaan, nimiFn)  → jakson aihe pelaajalle (vain kun jakso on käynnissä) | null
   · tmSitoumusKortti(p, tanaan, ctx) → { aihe, kausi, vali, kaynnissa, fokusNimi }: kortin otsikko = jakson aihe; kauden tavoite vain aiheen alla (tai otsikkona, jos jaksolla ei ole aihetta)
   · tmTuleva(p, tanaan, nimiFn)      → { alku, pvm, aihe } | null — jakso, joka ei ole vielä alkanut (yksi rivi: "Uusi jakso alkaa {pvm}: {aihe}")
   · tmAktiivinenSitoumusNappi(arvot) → true kun vähintään yhteen kohtaan on kirjoitettu (sama tapa kuin itsearviossa)
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var DAY = 86400000;
  function _req(g, f) { try { return (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(f) : (root && root[g]); } catch (e) { return root && root[g]; } }
  function _num(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : null; }
  function _iso(n) { var d = new Date(n * DAY); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); }
  function _alku(jf) {   // paikallinen alkupäivä (alku YYYY-MM-DD ensisijainen kuten tm_tanaan_kentta; muuten alkoi → paikalliset komponentit)
    if (jf && typeof jf.alku === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(jf.alku)) return jf.alku;
    var d = jf && jf.alkoi ? new Date(jf.alkoi) : null; if (!d || isNaN(d.getTime())) return null;
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function tmJaksoAjat(jf, tanaan) {
    var a = _alku(jf), n = _num(a), t = _num(tanaan); if (n == null || t == null) return null;
    var kesto = Number(jf.kesto_vk) > 0 ? Number(jf.kesto_vk) : 4, loppu = n + kesto * 7;
    return { tila: t < n ? 'ennen' : (t >= loppu ? 'paattynyt' : 'kaynnissa'), alku: a, loppu: _iso(loppu), paivaaAlkuun: n - t, paivaaLoppuun: t - loppu };
  }
  function tmJaksoPvm(iso) { var m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? (+m[2]) + '.' + (+m[1]) + '.' : ''; }
  function tmJaksoVali(jf) { var a = _alku(jf), n = _num(a); if (n == null) return ''; var kesto = Number(jf.kesto_vk) > 0 ? Number(jf.kesto_vk) : 4; return tmJaksoPvm(a) + '–' + tmJaksoPvm(_iso(n + kesto * 7)); }
  function _isoilla(s) { return /[A-ZÅÄÖ]/.test(s) && s === s.toUpperCase(); }
  function tmSanastoNimi(avain, nimi, kieli, libT) {
    var a = avain ? String(avain).toLowerCase().replace(/-/g, '_') : '', S = _req('TM_SANASTO', './tm_sanasto.js');
    if (/^y_[hp]\d$/.test(a)) {
      if (kieli === 'sv' && typeof libT === 'function') { var sv = libT('sn_' + a, 'sv'); if (typeof sv === 'string' && sv) return sv; }
      if (kieli === 'en' && typeof libT === 'function') { var en = libT('sn_' + a, 'en'); if (typeof en === 'string' && en) return en; }
      var fi = S && S.FI && S.FI['sn_' + a]; if (fi) return fi;
    }
    var n = typeof nimi === 'string' ? nimi.trim() : ''; return n && _isoilla(n) ? n.charAt(0) + n.slice(1).toLowerCase() : (n || nimi);   // tuntematon aihe: tallennettu nimi, ei kokonaan isoilla
  }
  function _jakso(p) { var jf = p && p.jaksofokus; return jf && typeof jf === 'object' && (jf.konsepti_avain || jf.konsepti_nimi) && jf.tila !== 'valittavana' ? jf : null; }
  function _nimi(jf, nimiFn) { var n = typeof nimiFn === 'function' ? nimiFn(jf.konsepti_avain || null, jf.konsepti_nimi) : jf.konsepti_nimi; return typeof n === 'string' && n.trim() ? n.trim() : null; }
  function tmJaksonAihe(p, tanaan, nimiFn) {
    var jf = _jakso(p); if (!jf) return null; var aj = tmJaksoAjat(jf, tanaan);
    return aj && aj.tila !== 'kaynnissa' ? null : _nimi(jf, nimiFn);   // ei päättynyttä eikä alkamatonta aihetta; ei päivämäärää (vanha data) → käynnissä
  }
  function tmSitoumusKortti(p, tanaan, ctx) {
    ctx = ctx || {}; var jf = _jakso(p), aj = jf ? tmJaksoAjat(jf, tanaan) : null, kaynnissa = !!jf && (!aj || aj.tila === 'kaynnissa');
    var aihe = kaynnissa ? _nimi(jf, ctx.nimiFn) : null, kausi = typeof ctx.kausi === 'string' && ctx.kausi.trim() ? ctx.kausi.trim() : null;
    return { aihe: aihe, kausi: aihe ? kausi : null, vali: kaynnissa && aj ? tmJaksoVali(jf) : '', kaynnissa: kaynnissa, fokusNimi: aihe || kausi };
  }
  function tmTuleva(p, tanaan, nimiFn) {
    var jf = _jakso(p), aj = jf ? tmJaksoAjat(jf, tanaan) : null; if (!aj || aj.tila !== 'ennen') return null;
    return { alku: aj.alku, pvm: tmJaksoPvm(aj.alku), aihe: _nimi(jf, nimiFn) };
  }
  function tmAktiivinenSitoumusNappi(arvot) { return (Array.isArray(arvot) ? arvot : []).some(function (v) { return typeof v === 'string' && v.trim().length > 0; }); }
  var API = { tmJaksoAjat: tmJaksoAjat, tmJaksoPvm: tmJaksoPvm, tmJaksoVali: tmJaksoVali, tmSanastoNimi: tmSanastoNimi, tmJaksonAihe: tmJaksonAihe, tmSitoumusKortti: tmSitoumusKortti, tmTuleva: tmTuleva, tmAktiivinenSitoumusNappi: tmAktiivinenSitoumusNappi };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) root.TM_P7_JAKSO = API;
})(typeof window !== 'undefined' ? window : this);
