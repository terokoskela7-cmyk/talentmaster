/* ════════════════════════════════════════════════════════════════════════
   tm_pelikausi.js — K1 · pelikauden päivät (YKSI paikka). PURE, dual-export (Node + selain); identtinen kopio functions/-kansiossa.
   Suomessa pelikausi on 1.11.–31.10. Seuran oma `pelikausi_alku` ('MM-DD') voittaa; muuten kalenterikautta käyttävä maa → 11-01, `heina_kesa` → 07-01
   (tmKausimalli, lib/tm_arviointi_historia.js). Virheellinen arvo → oletus. Karkauspäivä (02-29) ja muu kuin kuun 1. päivä toimivat.
   API: tmPelikausi(seura, pvm) → { alku, loppu, avain }  (pvm = 'YYYY-MM-DD' | ms | Date | Timestamp; ilman seuraa Suomen oletus)
        tmPelikausiOtsikko(seura, pvm) → '2026/27'
   HUOM: kertymädokumentin avain `kertyma_2026-27` (elo–heinä) on pelkkä säilytyslokero, EI pelikausi. Sitä ei muuteta (lib/tm_harjoituskertyma.js).
   Ei koske: IDP (idpKausivuosi), arviointihistoria (tmKausi), mittaukset, RPE-kalibraatio (tmKausiAlkuMs).
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var DAY = 86400000, KK_PV = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];   // helmikuu 29: 02-29 sallittu alkupäivä
  function _z(n) { return (n < 10 ? '0' : '') + n; }
  function _iso(u) { var d = new Date(u); return d.getUTCFullYear() + '-' + _z(d.getUTCMonth() + 1) + '-' + _z(d.getUTCDate()); }
  var _fmt = null;
  function _paiva(x) {   // Helsingin kalenteripäivä
    if (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x)) return x.slice(0, 10);
    var ms = x == null ? null : (typeof x === 'number' ? x : (x instanceof Date ? x.getTime() : (typeof x.toDate === 'function' ? x.toDate().getTime() : Date.parse(x))));
    if (ms == null || isNaN(ms)) return null;
    try { _fmt = _fmt || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Helsinki', year: 'numeric', month: '2-digit', day: '2-digit' }); return _fmt.format(new Date(ms)); } catch (e) { return _iso(ms + 3 * 3600000); }
  }
  function _kausimalli(seura) {   // sama sääntö kuin tmKausimalli; jaettu lib käytössä, jos ladattu
    var AH = null; try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') AH = require('./tm_arviointi_historia.js'); } catch (e) { /* selain */ }
    AH = AH || (root && root.TM_ARVIOINTI_HISTORIA);
    if (AH && AH.tmKausimalli) return AH.tmKausimalli(seura);
    if (seura && seura.kausimalli) return String(seura.kausimalli);
    var maa = String((seura && seura.maa) || 'FI').toUpperCase(); return (maa === 'FI' || maa === 'FIN') ? 'kalenteri' : 'heina_kesa';
  }
  function _alkuMmdd(seura) {
    var v = seura && seura.pelikausi_alku, m = typeof v === 'string' ? /^(\d{2})-(\d{2})$/.exec(v) : null;
    if (m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= KK_PV[+m[1] - 1]) return v;
    return _kausimalli(seura) === 'heina_kesa' ? '07-01' : '11-01';
  }
  function _aloitus(y, mmdd) {   // kauden alkupäivä vuonna y; 02-29 ei-karkausvuonna → 28.2.
    var kk = +mmdd.slice(0, 2), pv = +mmdd.slice(3, 5), u = Date.UTC(y, kk - 1, pv, 12);
    return new Date(u).getUTCMonth() !== kk - 1 ? Date.UTC(y, kk - 1, pv - 1, 12) : u;
  }
  function tmPelikausi(seura, pvm) {
    var iso = _paiva(pvm); if (!iso) return null;
    var y = +iso.slice(0, 4), mmdd = _alkuMmdd(seura), ay = _iso(_aloitus(y, mmdd)) <= iso ? y : y - 1;
    return { alku: _iso(_aloitus(ay, mmdd)), loppu: _iso(_aloitus(ay + 1, mmdd) - DAY), avain: ay + '-' + _z((ay + 1) % 100) };
  }
  function tmPelikausiOtsikko(seura, pvm) { var k = tmPelikausi(seura, pvm); return k ? k.avain.slice(0, 4) + '/' + k.avain.slice(5) : null; }
  var API = { tmPelikausi: tmPelikausi, tmPelikausiOtsikko: tmPelikausiOtsikko };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) root.TM_PELIKAUSI = API;
})(typeof window !== 'undefined' ? window : null);
