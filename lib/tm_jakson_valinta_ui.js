/* ════════════════════════════════════════════════════════════════════════
   tm_jakson_valinta_ui.js — pelaajan JAKSON VALINTA, näkymät (ALOITUSSIVU B; mallit .briefit/mallit_aloitus/Valinta-*.dc.html). PURE-HTML: ei Firebasea, ei DOM:ia.
   Alku: Tänään-kortti → koko näytön valinta (jakson KAIKKI osat pelaajan tekstillä + "Kirjoitan omin sanoin" ≤ 120). 16–19 v (showcase): valinnan jälkeen lista supistuu valittuun riviin
   ("Vaihda valintaa") + vapaaehtoinen "Mitä teet sen eteen joka viikko?" ≤ 200. Aikana: valinta viikon osan alla. Loppu: usein / joskus / ei vielä + vapaaehtoinen teksti.
   Tekstit: sv-erä 116 (avaimet valinta_*). c = { esc, t(k) }. Logiikka: lib/tm_jakson_valinta.js. Yksi täytetty nappi per näkymä (§7.22, D147); ei tekstiä alle 12,5 px.
   Dual-export: module.exports || window.TM_JAKSON_VALINTA_UI.
   ════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  /* Oletusteksti (fi) jos kutsuja ei anna c.t:tä. EI nimeltään FI/ei viedä: sv-reitti on tm_lang pelaaja-ryhmä (valinta_*; PM:n erä 116), ei lib-kartta. */
  var OLETUS = {
    valinta_talla_viikolla_sinun: 'Tällä viikolla · sinun valintasi', valinta_kortti_otsikko: 'Uusi jakso alkoi: {aihe}', valinta_kortti_nappi: 'Valitse, missä haluat onnistua', valinta_ylarivi: 'Uusi jakso · {aihe} · {n} viikkoa', valinta_otsikko: 'Missä haluat onnistua?',
    valinta_omin_sanoin: 'Kirjoitan omin sanoin', valinta_ohje: 'Valitse yksi. Valmentajasi näkee valintasi, ja palaamme siihen jakson lopussa.', valinta_nappi: 'Tämän minä valitsen', valinta_vaihda: 'Vaihda valintaa',
    valinta_teko: 'Mitä teet sen eteen joka viikko?', valinta_teko_vihje: 'Esimerkiksi kaksi treeniä viikossa', valinta_teko_ohje: 'Valmentajasi näkee nämä. Palaatte niihin jakson lopussa.', valinta_sinun_valintasi: 'Sinun valintasi tässä jaksossa',
    valinta_loppu_ylarivi: 'Jakso päättyi · {aihe}', valinta_loppu_otsikko: 'Miten valintasi sujui?', valinta_valitsit: 'Valitsit jakson alussa', valinta_kuinka_usein: 'Kuinka usein onnistuit?', valinta_usein: 'Usein', valinta_joskus: 'Joskus',
    valinta_ei_viela: 'Ei vielä', valinta_mika_auttoi: 'Mikä auttoi, tai mikä oli vaikeaa?', valinta_tyhjaksi: 'Voit jättää tämän tyhjäksi', valinta_loppu_ohje: 'Valmentajasi lukee tämän, kun suunnittelette seuraavaa jaksoa.', valinta_laheta: 'Lähetä'
  };
  function _esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function _t(c, k, m) { var v = (c && typeof c.t === 'function') ? c.t(k) : k; v = (v && v !== k) ? v : (k === 'ilm_tanaan' ? 'Tänään' : OLETUS[k]); /* ilm_tanaan = olemassa oleva pelaaja-avain (sv: Idag); ei omaa FI-riviä */ if (m) Object.keys(m).forEach(function (a) { v = String(v).replace('{' + a + '}', m[a]); }); return v; }
  var KORTTI = 'margin:12px 20px;padding:16px;background:var(--card);border:.5px solid var(--teal-brd, var(--border2, var(--border)));border-radius:12px';
  var NAPPI = 'display:block;width:100%;box-sizing:border-box;min-height:56px;padding:0 20px;border:0;border-radius:4px;background:var(--teal);color:var(--on-accent, #fff);font-family:var(--font-k);font-size:19px;font-weight:800;cursor:pointer';
  var KENTTA = 'width:100%;box-sizing:border-box;background:var(--surface2, var(--card));color:var(--text);border:.5px solid var(--border2, var(--border));border-radius:8px;padding:12px;font-family:inherit;font-size:16px;line-height:1.35';

  /* Tänään: kortti treenin alla (vain kun valinta puuttuu). c: { esc, t, aihe, avaaFn } */
  function tmJvKorttiHTML(c) {
    c = c || {}; var esc = c.esc || _esc;
    return '<section data-jv-kortti style="' + KORTTI + '"><div style="font-family:var(--font-k);font-size:18px;font-weight:700;color:var(--text);line-height:1.25">' + esc(_t(c, 'valinta_kortti_otsikko', { aihe: c.aihe || '' })) + '</div>'
      + '<button type="button" class="btn-p" data-jv-avaa style="margin-top:12px;min-height:48px" onclick="' + esc(c.avaaFn) + '">' + esc(_t(c, 'valinta_kortti_nappi')) + '</button></section>';
  }
  function _rivi(c, esc, o, on, fn) {
    var v = on ? 'var(--teal-d)' : 'var(--ink3, var(--border2))';
    return '<button type="button" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-jv-vaihtoehto="' + esc(o.koodi) + '" onclick="' + esc(fn) + '" style="display:flex;align-items:center;gap:14px;width:100%;box-sizing:border-box;min-height:58px;padding:9px 16px;text-align:left;margin-top:8px;border-radius:4px;cursor:pointer;color:var(--text);font:600 16px/1.3 var(--font-k, inherit);background:' + (on ? 'rgba(40,176,144,.16)' : 'var(--card)') + ';border:1px solid ' + (on ? 'var(--teal-d)' : 'var(--border2, var(--border))') + '">'
      + '<svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26" style="flex-shrink:0"><circle cx="13" cy="13" r="11.5" fill="none" stroke="' + v + '" stroke-width="2"></circle>' + (on ? '<circle cx="13" cy="13" r="6" fill="var(--teal-d)"></circle>' : '') + '</svg><span style="min-width:0;overflow-wrap:anywhere">' + esc(o.teksti) + '</span></button>';
  }
  /* Koko näytön valinta. c: { esc, t, aihe, n, osat:[{koodi,teksti}], showcase, st:{valittu(koodi|'__oma'|null), oma, teko, tallentaa, vaihda}, fn:{valitse, oma, omaTeksti, teko, tallenna, takaisin, vaihda} } */
  function tmJvNayttoHTML(c) {
    c = c || {}; var esc = c.esc || _esc, st = c.st || {}, fn = c.fn || {}, osat = Array.isArray(c.osat) ? c.osat : [], oma = st.valittu === '__oma', valittu = !!st.valittu && (!oma || !!String(st.oma || '').trim());
    var supistettu = !!c.showcase && !!st.valittu && !st.vaihda, h = '';
    h += '<div style="background:var(--teal);padding:14px 20px 22px;color:var(--on-accent, #fff)"><button type="button" onclick="' + esc(fn.takaisin) + '()" style="display:inline-flex;align-items:center;min-height:44px;background:none;border:0;color:inherit;font-size:14px;font-weight:600;cursor:pointer;padding:0">← ' + esc(_t(c, 'ilm_tanaan')) + '</button>'
      + '<div style="margin-top:8px;font-size:14px;font-weight:600;overflow-wrap:anywhere">' + esc(_t(c, 'valinta_ylarivi', { aihe: c.aihe || '', n: c.n || '' })) + '</div>'
      + '<h1 style="margin:6px 0 0;font-family:var(--font-k);font-weight:800;font-size:38px;line-height:1;overflow-wrap:anywhere">' + esc(_t(c, 'valinta_otsikko')) + '</h1></div>';
    h += '<div role="radiogroup" style="padding:12px 20px 0">';
    if (supistettu) {
      var s = oma ? { koodi: '__oma', teksti: _t(c, 'valinta_omin_sanoin') } : osat.filter(function (o) { return o.koodi === st.valittu; })[0] || { koodi: st.valittu, teksti: '' };
      h += _rivi(c, esc, s, true, '') + (oma ? '<input id="jvOma" type="text" maxlength="120" value="' + esc(st.oma || '') + '" oninput="' + esc(fn.omaTeksti) + '(this.value)" style="' + KENTTA + ';margin-top:8px" aria-label="' + esc(_t(c, 'valinta_omin_sanoin')) + '">' : '') + '<button type="button" data-jv-vaihda onclick="' + esc(fn.vaihda) + '()" style="margin-top:8px;min-height:44px;background:none;border:0;color:var(--teal-d);font-size:14px;font-weight:600;cursor:pointer;padding:0 4px">' + esc(_t(c, 'valinta_vaihda')) + '</button>';
    } else {
      osat.forEach(function (o) { h += _rivi(c, esc, o, st.valittu === o.koodi, fn.valitse + '(' + JSON.stringify(String(o.koodi)) + ')'); });
      h += _rivi(c, esc, { koodi: '__oma', teksti: _t(c, 'valinta_omin_sanoin') }, oma, fn.oma + '()');
      if (oma) h += '<input id="jvOma" type="text" maxlength="120" value="' + esc(st.oma || '') + '" oninput="' + esc(fn.omaTeksti) + '(this.value)" style="' + KENTTA + ';margin-top:8px" aria-label="' + esc(_t(c, 'valinta_omin_sanoin')) + '">';
    }
    h += '</div>';
    if (c.showcase && st.valittu) h += '<div style="padding:16px 20px 0"><label for="jvTeko" style="display:block;font-size:14px;font-weight:600;color:var(--text);margin-bottom:6px">' + esc(_t(c, 'valinta_teko')) + '</label>'
      + '<textarea id="jvTeko" rows="3" maxlength="200" placeholder="' + esc(_t(c, 'valinta_teko_vihje')) + '" oninput="' + esc(fn.teko) + '(this.value)" style="' + KENTTA + ';resize:vertical">' + esc(st.teko || '') + '</textarea>'
      + '<div style="margin-top:8px;font-size:14px;line-height:1.45;color:var(--ink2)">' + esc(_t(c, 'valinta_teko_ohje')) + '</div></div>';
    else h += '<div style="padding:14px 20px 0;font-size:14px;line-height:1.45;color:var(--ink2)">' + esc(_t(c, 'valinta_ohje')) + '</div>';
    h += '<div style="position:sticky;bottom:0;margin-top:16px;padding:12px 20px 20px;background:var(--bg)"><button type="button" id="jvTallenna" data-jv-tallenna onclick="' + esc(fn.tallenna) + '()" style="' + NAPPI + (valittu && !st.tallentaa ? '' : ';opacity:.45') + '"' + (valittu && !st.tallentaa ? '' : ' disabled') + '>' + esc(_t(c, 'valinta_nappi')) + '</button></div>';
    return '<div data-jv-naytto style="min-height:100%;background:var(--bg);color:var(--text)">' + h + '</div>';
  }
  /* Aikana: valinta viikon osan alla (Tänään). c: { esc, t, teksti, teko } */
  function tmJvViikollaHTML(c) {
    c = c || {}; var esc = c.esc || _esc; if (!c.teksti) return '';
    /* c.sama: valinta = viikon osa → YKSI rivi "Tällä viikolla · sinun valintasi" (osan lause ei toistu erikseen). c.sama === 'teko': osalista (Showcase) kantaa jo rivin → vain viikkoteko, ei otsikkoa eikä toistettua lausetta. */
    if (c.sama === 'teko') return c.teko ? '<div data-jv-viikolla data-jv-sama style="margin:10px 20px 0;padding:10px 14px;border-left:3px solid var(--teal-d);background:var(--card);border-radius:0 8px 8px 0"><div style="font-size:14px;color:var(--ink2);overflow-wrap:anywhere">' + esc(c.teko) + '</div></div>' : '';
    return '<div data-jv-viikolla' + (c.sama ? ' data-jv-sama' : '') + ' style="margin:10px 20px 0;padding:10px 14px;border-left:3px solid var(--teal-d);background:var(--card);border-radius:0 8px 8px 0"><div style="font-size:12.5px;color:var(--ink2)">' + esc(_t(c, c.sama ? 'valinta_talla_viikolla_sinun' : 'valinta_sinun_valintasi')) + '</div>'
      + '<div style="font-size:15px;font-weight:600;color:var(--text);line-height:1.35;margin-top:2px;overflow-wrap:anywhere">' + esc(c.teksti) + '</div>' + (c.teko ? '<div style="font-size:14px;color:var(--ink2);margin-top:4px;overflow-wrap:anywhere">' + esc(c.teko) + '</div>' : '') + '</div>';
  }
  /* Minä: valinta luettavana + vaihto 1. viikolla. c: { esc, t, teksti, teko, vaihdaFn } */
  function tmJvLukuHTML(c) {
    c = c || {}; var esc = c.esc || _esc; if (!c.teksti) return '';
    return '<div data-jv-luku style="background:var(--bg3, var(--card));padding:16px 20px;margin:14px 20px 0;border:.5px solid var(--border);border-radius:14px"><div style="font-size:12.5px;color:var(--ink2)">' + esc(_t(c, 'valinta_sinun_valintasi')) + '</div>'
      + '<div style="font-family:var(--font-k);font-size:18px;font-weight:700;color:var(--text);line-height:1.3;margin-top:4px;overflow-wrap:anywhere">' + esc(c.teksti) + '</div>' + (c.teko ? '<div style="font-size:14px;color:var(--ink2);margin-top:6px;overflow-wrap:anywhere">' + esc(c.teko) + '</div>' : '')
      + (c.vaihdaFn ? '<button type="button" data-jv-vaihda style="margin-top:8px;min-height:44px;background:none;border:0;color:var(--teal-d);font-size:14px;font-weight:600;cursor:pointer;padding:0" onclick="' + esc(c.vaihdaFn) + '">' + esc(_t(c, 'valinta_vaihda')) + '</button>' : '') + '</div>';
  }
  /* "Hyvä jakso" -kortin lisä: paluu valintaan (7 pv). c: { esc, t, avaaFn } */
  function tmJvLoppuNappiHTML(c) {
    c = c || {}; var esc = c.esc || _esc;
    return '<div data-jv-loppu-kortti style="margin-top:14px"><button type="button" class="btn-p" data-jv-loppu-avaa onclick="' + esc(c.avaaFn) + '">' + esc(_t(c, 'valinta_loppu_otsikko')) + '</button></div>';
  }
  /* Lopun arvio. c: { esc, t, aihe, valintaTeksti, st:{arvio, teksti, tallentaa}, fn:{arvio, teksti, laheta, takaisin} } */
  function tmJvLoppuNayttoHTML(c) {
    c = c || {}; var esc = c.esc || _esc, st = c.st || {}, fn = c.fn || {}, h = '', ok = !!st.arvio && !st.tallentaa;
    h += '<div style="background:var(--teal);padding:14px 20px 18px;color:var(--on-accent, #fff)"><button type="button" onclick="' + esc(fn.takaisin) + '()" style="display:inline-flex;align-items:center;min-height:44px;background:none;border:0;color:inherit;font-size:14px;font-weight:600;cursor:pointer;padding:0">← ' + esc(_t(c, 'ilm_tanaan')) + '</button>'
      + '<div style="margin-top:8px;font-size:14px;font-weight:600;overflow-wrap:anywhere">' + esc(_t(c, 'valinta_loppu_ylarivi', { aihe: c.aihe || '' })) + '</div>'
      + '<h1 style="margin:6px 0 0;font-family:var(--font-k);font-weight:800;font-size:34px;line-height:1.05;overflow-wrap:anywhere">' + esc(_t(c, 'valinta_loppu_otsikko')) + '</h1></div>';
    h += '<div style="margin:16px 20px 0;padding:12px 14px;background:var(--card);border-radius:8px;border:.5px solid var(--border)"><div style="font-size:12.5px;color:var(--ink2)">' + esc(_t(c, 'valinta_valitsit')) + '</div><div style="font-size:16px;font-weight:600;color:var(--text);margin-top:2px;overflow-wrap:anywhere">' + esc(c.valintaTeksti || '') + '</div></div>';
    h += '<div style="padding:16px 20px 0"><div style="font-size:14px;font-weight:600;color:var(--text);margin-bottom:8px">' + esc(_t(c, 'valinta_kuinka_usein')) + '</div><div role="radiogroup" style="display:flex;gap:8px">';
    ['usein', 'joskus', 'ei_viela'].forEach(function (a) {
      var on = st.arvio === a;
      h += '<button type="button" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-jv-arvio="' + a + '" onclick="' + esc(fn.arvio + "('" + a + "')") + '" style="flex:1;min-height:52px;padding:0 6px;border-radius:4px;cursor:pointer;font:600 15px/1.2 var(--font-k, inherit);color:var(--text);background:' + (on ? 'rgba(40,176,144,.16)' : 'var(--card)') + ';border:1px solid ' + (on ? 'var(--teal-d)' : 'var(--border2, var(--border))') + '">' + esc(_t(c, 'valinta_' + a)) + '</button>';
    });
    h += '</div></div><div style="padding:16px 20px 0"><label for="jvLoppuTeksti" style="display:block;font-size:14px;font-weight:600;color:var(--text);margin-bottom:6px">' + esc(_t(c, 'valinta_mika_auttoi')) + '</label>'
      + '<textarea id="jvLoppuTeksti" rows="3" maxlength="200" placeholder="' + esc(_t(c, 'valinta_tyhjaksi')) + '" oninput="' + esc(fn.teksti) + '(this.value)" style="' + KENTTA + ';resize:vertical">' + esc(st.teksti || '') + '</textarea>'
      + '<div style="margin-top:8px;font-size:14px;line-height:1.45;color:var(--ink2)">' + esc(_t(c, 'valinta_loppu_ohje')) + '</div></div>';
    h += '<div style="position:sticky;bottom:0;margin-top:16px;padding:12px 20px 20px;background:var(--bg)"><button type="button" id="jvLoppuLaheta" data-jv-laheta onclick="' + esc(fn.laheta) + '()" style="' + NAPPI + (ok ? '' : ';opacity:.45') + '"' + (ok ? '' : ' disabled') + '>' + esc(_t(c, 'valinta_laheta')) + '</button></div>';
    return '<div data-jv-loppu style="min-height:100%;background:var(--bg);color:var(--text)">' + h + '</div>';
  }

  var API = { tmJvKorttiHTML: tmJvKorttiHTML, tmJvNayttoHTML: tmJvNayttoHTML, tmJvViikollaHTML: tmJvViikollaHTML, tmJvLukuHTML: tmJvLukuHTML, tmJvLoppuNappiHTML: tmJvLoppuNappiHTML, tmJvLoppuNayttoHTML: tmJvLoppuNayttoHTML };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) { root.TM_JAKSON_VALINTA_UI = API; }
})(typeof window !== 'undefined' ? window : this);
