/* ════════════════════════════════════════════════════════════════════════
   tm_pelaajatekstit.js — PELAAJAN SOVELLUKSEN OMAT tekstit jakson aiheille (CODE_BRIEF_ALOITUSSIVU_JA_VALINTA, osa A). PURE. Dual-export: module.exports || window.TM_PELAAJATEKSTIT.
   Data: lib/tm_pelaajatekstit_data.js (generoitu sv-erästä 115). Vain pelaajan sovellus: valmentaja, VP ja huoltaja näkevät ydinasioiden nykyiset tekstit (kutsuja ei anna pelaajaTeksti-funktiota).
   · tmPelaajaTeksti(aihe, osa, ikaryhma, kieli) → teksti | null   aihe = konseptin avain ('y_h1'), osa = ydinasian koodi ('a'…), ikaryhma '8_12' (leikkijä) | '13_19' (muut), kieli 'fi' | 'sv'
   · tmPelaajaMiksi(aihe, kieli)                 → "miksi tämä auttaa" -teksti | null
   · tmPelaajaIkaryhma(stage)                    → '8_12' kun ikävaihe on '1_leikkija' (_laskeStage), muuten '13_19'
   · tmPelaajaTekstiFn({ ikaryhma | stage, kieli }) → function (aihe, osa) → teksti | null   (tmTanaanOsat-kontekstin ctx.pelaajaTeksti)
   · tmOhjeVaiheet(ohje)                         → [teksti] 1–3 — treeniohje enintään kolmeen vaiheeseen LAUSERAJOILTA (13–19 v). Sisältö ja sanat ennallaan: vaiheet yhdistettynä = alkuperäinen ohje; ei jakokohtaa → yksi vaihe.
   Tuntematon aihe/osa tai kieli ilman tekstiä (en: puuttuu tarkoituksella) → null → kutsuja käyttää nykyistä tekstiä. Tallennus ei muutu: osa tunnistetaan koodilla, ei tekstillä.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  function _data() { try { return (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./tm_pelaajatekstit_data.js') : (root && root.TM_PELAAJATEKSTIT_DATA); } catch (e) { return root && root.TM_PELAAJATEKSTIT_DATA; } }
  function _avain(s) { return String(s == null ? '' : s).toLowerCase().replace(/-/g, '_'); }
  function _kieli(k) { return k === 'sv' ? 'sv' : (k === 'fi' || k == null ? 'fi' : null); }
  function _arvo(r, kieli) { var l = _kieli(kieli), t = r && l ? r[l] : null; return typeof t === 'string' && t.trim() ? t : null; }
  function tmPelaajaIkaryhma(stage) { return stage === '1_leikkija' ? '8_12' : '13_19'; }
  function tmPelaajaTeksti(aihe, osa, ikaryhma, kieli) {
    var D = _data(), a = D && D[_avain(aihe)], o = a && a[_avain(osa)]; if (!o || _avain(osa) === 'miksi') return null;
    return _arvo(o[ikaryhma === '8_12' ? '8_12' : '13_19'], kieli);
  }
  function tmPelaajaMiksi(aihe, kieli) { var D = _data(), a = D && D[_avain(aihe)]; return a ? _arvo(a.miksi, kieli) : null; }
  function tmPelaajaTekstiFn(o) {
    o = o || {}; var ika = o.ikaryhma || tmPelaajaIkaryhma(o.stage), kieli = o.kieli;
    return function (aihe, osa) { return tmPelaajaTeksti(aihe, osa, ika, kieli); };
  }
  var LYHENTEET = { n: 1, ks: 1, esim: 1, jne: 1, ym: 1, yms: 1, mm: 1, vrt: 1, klo: 1, noin: 1, ca: 1, vk: 1, s: 1, min: 1, max: 1, tms: 1, eli: 1, ts: 1, yl: 1, nk: 1, vs: 1 };
  function tmOhjeVaiheet(ohje) {
    var t = typeof ohje === 'string' ? ohje.replace(/\s+/g, ' ').trim() : ''; if (!t) return [];
    var lauseet = [], alku = 0, re = /[.!?]\s+(?=[A-ZÅÄÖ0-9])/g, m;
    while ((m = re.exec(t))) {
      var sana = /([A-Za-zÅÄÖåäö]+)$/.exec(t.slice(0, m.index)); if (t.charAt(m.index) === '.' && sana && LYHENTEET[sana[1].toLowerCase()]) continue;   // "n. 5 min", "esim. …" ei ole lauseen loppu
      lauseet.push(t.slice(alku, m.index + 1)); alku = m.index + m[0].length;
    }
    lauseet.push(t.slice(alku)); if (lauseet.length <= 3) return lauseet;
    var kok = t.length, ulos = [], nyt = '', i, raja;   // yli kolme lausetta → kolme ryhmää peräkkäin, pituuden mukaan tasattuna
    for (i = 0; i < lauseet.length; i++) {
      nyt = nyt ? nyt + ' ' + lauseet[i] : lauseet[i]; raja = kok * (ulos.length + 1) / 3;
      var jaljella = lauseet.length - i - 1, tarvitaan = 3 - ulos.length - 1;
      if (ulos.length < 2 && (jaljella <= tarvitaan || (nyt.length >= raja - 1 && jaljella >= tarvitaan))) { ulos.push(nyt); nyt = ''; }
    }
    if (nyt) ulos.push(nyt); return ulos;
  }
  var API = { tmOhjeVaiheet: tmOhjeVaiheet, tmPelaajaTeksti: tmPelaajaTeksti, tmPelaajaMiksi: tmPelaajaMiksi, tmPelaajaIkaryhma: tmPelaajaIkaryhma, tmPelaajaTekstiFn: tmPelaajaTekstiFn };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) root.TM_PELAAJATEKSTIT = API;
})(typeof window !== 'undefined' ? window : this);
