/* ════════════════════════════════════════════════════════════════════════
   tm_treeni_sivu.js — TÄNÄÄN C2 (CODE_BRIEF_ALOITUSSIVU_JA_VALINTA.md, "C2, treenin ohjesivu ja Tehty"; mallit .briefit/mallit_aloitus/Treeni, Tehty): päivän treeni
   kolmena näkymänä. PURE: ei Firebasea, ei DOM:ia — kirjaus ja päivän lukeminen annetaan funktioina (deps), joten logiikka ajetaan testeissä sellaisenaan.
   Vain Kenttä-lipun takana (rA1Kentta); lippu pois → tätä ei käytetä lainkaan (vanha sivu ennallaan).
   · Kortti (Tänään):   "Päivän treeni · {n} min" + nimi + yksi täytetty nappi "Aloita" → ohjesivu. Tehty tänään → "Treeni tehty" (napautus avaa Tehty-sivun: fiilis/raskaus voi täydentää myöhemmin).
   · Ohjesivu:          ← Tänään · {n} min · nimi · vaiheet (enintään 3, lauserajoilta, KAIKILLE ikäryhmille; tmOhjeVaiheet) · "Miksi?" vain jos harjoitteella on cue · nappi "Tein treenin" (aina näkyvissä).
   · Tehty:             "Treeni tehty" · fiilis (sanat; tallennetut arvot 1,2,4,5 / leikkijä 1,3,5) · raskaus (2,5,8) · "Valmis". Kumpikaan ei ole pakollinen.
   Kirjaus: treeni tallentuu HETI napista "Tein treenin" (tmTrTee). Fiilis ja raskaus täydentävät samaa päiväkirjausta (tmTrArvo) erillisillä kirjoituksilla; sivun sulkeminen ennen niitä ei poista treeniä.
   Kaksoisnapautus: S.tallentaa asetetaan synkronisesti ennen ensimmäistä await:ia → toinen kutsu palauttaa 'kesken' eikä kirjaa. Epäonnistunut tallennus EI aseta S.tehty:ä eikä avaa Tehty-sivua.
   Päivä vaihtuu sivun ollessa auki: S.paiva lukitaan avattaessa ja kirjaus (treeni, fiilis, raskaus) menee SIIHEN päivään, jonka treeni sivulla näytettiin.
   §7.22: ei lukuja pelaajalle (arvot vain tallennuksessa), ei vertailua. Ei tekstiä alle 12,5 px. Teksti c.t:n läpi (tm_lang pelaaja-avaimet tan_* / tanaan_*), fi-oletus tässä.
   Dual-export: module.exports || window.TM_TREENI_SIVU.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  /* Oletusteksti (fi) jos kutsuja ei anna c.t:tä. EI nimeltään FI: sv-reitti on tm_lang pelaaja-ryhmä (avaimet tan_ ja tanaan_ alkavat; erät 116 + 118) ja lib-sv-kartta (k1_-avaimet), ei tämä kartta. */
  var OLETUS = {
    tanaan_aloita: 'Aloita', tanaan_tein: 'Tein treenin', tanaan_tehty: 'Treeni tehty', tanaan_miksi: 'Miksi?',
    tan_treeni_min: 'Päivän treeni · {n} min', tan_ohje_min: '{n} min', tan_valmis: 'Valmis',
    tan_fiilis_1: 'Huono', tan_fiilis_2: 'Tahmea', tan_fiilis_4: 'Hyvä', tan_fiilis_5: 'Huippu', tan_fiilis_leikkija_1: 'Huono', tan_fiilis_leikkija_3: 'Ihan ok', tan_fiilis_leikkija_5: 'Hyvä',
    k1_paivan_treeni: 'Päivän treeni', k1_miltä_tuntui: 'Miltä treeni tuntui?', k1_kuinka_raskas: 'Kuinka raskas se oli?', k1_kevyt: 'Kevyt', k1_sopiva: 'Sopiva', k1_raskas: 'Raskas'
  };   // ilm_tanaan = olemassa oleva pelaaja-avain (sv: Idag) — ei omaa FI-riviä (fi-oletus _t:ssä)
  /* Tallennetut arvot ennallaan (C2): fiilis 1,2,4,5 (leikkijä 1,3,5), raskaus 2,5,8. */
  var FIILIT = [[1, 'tan_fiilis_1'], [2, 'tan_fiilis_2'], [4, 'tan_fiilis_4'], [5, 'tan_fiilis_5']];
  var FIILIT_LEIKKIJA = [[1, 'tan_fiilis_leikkija_1'], [3, 'tan_fiilis_leikkija_3'], [5, 'tan_fiilis_leikkija_5']];
  var RASKAUDET = [[2, 'k1_kevyt'], [5, 'k1_sopiva'], [8, 'k1_raskas']];
  var KENTTA = { fiilis: 'fiilinki', raskaus: 'rpe' };   // päiväkirjauksen kentät

  function _esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function _t(c, k, m) {
    var v = (c && typeof c.t === 'function') ? c.t(k) : k; v = (v && v !== k) ? v : (k === 'ilm_tanaan' ? 'Tänään' : OLETUS[k]);
    if (m) Object.keys(m).forEach(function (a) { v = String(v).split('{' + a + '}').join(m[a]); });
    return v;
  }
  function _req(g, f) { try { return (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(f) : (root && root[g]); } catch (e) { return root && root[g]; } }
  function _str(v) { return typeof v === 'string' && v.trim() ? v.trim() : null; }

  /* '15 min' | 15 | '15–20 min' → 15 (ensimmäinen kokonaisluku); ei tietoa → null. */
  function tmTreeniMin(kesto) { var m = /\d+/.exec(String(kesto == null ? '' : kesto)); var n = m ? parseInt(m[0], 10) : 0; return n > 0 ? n : null; }

  /* Ohjeen vaiheet: sama lauseraja kaikille ikäryhmille (enintään 3, sanat ennallaan) — lib/tm_pelaajatekstit.js tmOhjeVaiheet. Kirjasto puuttuu → koko ohje yhtenä vaiheena. */
  function tmTreeniVaiheet(ohje) {
    var PT = _req('TM_PELAAJATEKSTIT', './tm_pelaajatekstit.js'), t = _str(ohje); if (!t) return [];
    var v = PT && typeof PT.tmOhjeVaiheet === 'function' ? PT.tmOhjeVaiheet(t) : [t]; return v.filter(function (s) { return _str(s); });
  }

  /* Näytettävä treeni: vain tarvittavat kentät (kopio — sivu ei muutu kesken, vaikka taustalataus valitsisi myöhemmin toisen). Ei nimeä → null (ei korttia). */
  function tmTreeniNaytto(h) {
    if (!h || !_str(h.nimi)) return null;
    return { nimi: _str(h.nimi), ohje: _str(h.ohje) || '', kesto: tmTreeniMin(h.kesto), miksi: _str(h.cue) };   // "Miksi?" vain jos harjoitteella on jo miksi-teksti (cue); ei generoida
  }

  /* ── tila ───────────────────────────────────────────────────────────── */
  function tmTrUusi(paiva) { return { paiva: paiva || null, sivu: null, h: null, tehty: false, tallentaa: false, fiilis: null, raskaus: null, tallentaaArvo: { fiilis: false, raskaus: false }, ladattu: null, hist: false }; }

  /* Uusi päivä ja sivu kiinni → tila nollataan (eilinen "tehty" ei saa vuotaa); sivun ollessa auki päivä pysyy lukittuna siihen, jonka treeni näytettiin. Palauttaa true jos nollattiin. */
  function tmTrPaiva(S, nyt) {
    if (!S || S.sivu || S.tallentaa || S.paiva === nyt) return false;
    var u = tmTrUusi(nyt); S.paiva = nyt; S.tehty = false; S.fiilis = null; S.raskaus = null; S.h = null; S.ladattu = null; S.tallentaaArvo = u.tallentaaArvo; return true;
  }

  /* Avaa: ei tehty → ohjesivu; tehty → Tehty-sivu. Lukitsee päivän ja treenin. h = tmTreeniNaytto(...) tai raaka harjoite. */
  function tmTrAvaa(S, h, paiva) {
    if (!S) return null; var n = tmTreeniNaytto(h); if (!n && !S.tehty) return null;
    S.paiva = paiva || S.paiva; if (n) S.h = n; S.sivu = S.tehty ? 'tehty' : 'ohje'; return S.sivu;
  }

  /* Luettu päiväkirjaus (d = päivän dokumentti) → tila: tehty_D, fiilis, raskaus. Palauttaa true jos jokin muuttui. */
  function tmTrLueKirjaus(S, d) {
    if (!S || !d || typeof d !== 'object') return false; var muutos = false;
    if (d.tehty_D === true && !S.tehty) { S.tehty = true; muutos = true; }
    if (S.tehty && typeof d.fiilinki === 'number' && S.fiilis !== d.fiilinki) { S.fiilis = d.fiilinki; muutos = true; }
    if (S.tehty && typeof d.rpe === 'number' && S.raskaus !== d.rpe) { S.raskaus = d.rpe; muutos = true; }
    return muutos;
  }

  /* "Tein treenin": tallentuu heti. deps: { onJoKirjattu(paiva) → Promise<bool>, kirjaa(paiva, nimi) → Promise<bool> (heittää verkko-/oikeusvirheen) }.
     Palauttaa { tila: 'ok' | 'jo' | 'kesken' | 'virhe', virhe }. 'kesken' = kaksoisnapautus, EI uutta kirjausta. 'virhe' = ei kirjattu: S.tehty ja S.sivu ennallaan (sivu ei väitä treeniä tehdyksi). */
  async function tmTrTee(S, deps) {
    if (!S || !deps) return { tila: 'virhe', virhe: null };
    if (S.tallentaa) return { tila: 'kesken', virhe: null };
    S.tallentaa = true;   // synkronisesti ennen ensimmäistä await:ia
    try {
      if (S.tehty) { if (S.sivu === 'ohje') S.sivu = 'tehty'; return { tila: 'jo', virhe: null }; }
      var jo = false; try { jo = !!(await deps.onJoKirjattu(S.paiva)); } catch (e) { jo = false; }   // luku ei onnistu → ei estetä kirjausta
      if (jo) { S.tehty = true; if (S.sivu === 'ohje') S.sivu = 'tehty'; return { tila: 'jo', virhe: null }; }
      var ok = await deps.kirjaa(S.paiva, S.h ? S.h.nimi : null);
      if (!ok) return { tila: 'virhe', virhe: null };
      S.tehty = true; if (S.sivu === 'ohje') S.sivu = 'tehty';   // sivu on voinut sulkeutua kesken tallennuksen → ei avata uudelleen
      return { tila: 'ok', virhe: null };
    } catch (e) { return { tila: 'virhe', virhe: e }; }
    finally { S.tallentaa = false; }
  }

  /* Fiilis / raskaus täydentää samaa kirjausta. avain 'fiilis' | 'raskaus'; deps.kirjaaArvo(kentta('fiilinki'|'rpe'), arvo, paiva) → Promise<bool>. Vain kun treeni on tehty.
     Valinta merkitään VASTA onnistuneen tallennuksen jälkeen. Palauttaa { tila: 'ok' | 'sama' | 'kesken' | 'ei_tehty' | 'virhe' }. */
  async function tmTrArvo(S, avain, arvo, deps) {
    if (!S || !deps || !KENTTA[avain]) return { tila: 'virhe' };
    if (!S.tehty) return { tila: 'ei_tehty' };
    if (S.tallentaaArvo[avain]) return { tila: 'kesken' };
    if (S[avain] === arvo) return { tila: 'sama' };
    S.tallentaaArvo[avain] = true;
    try { var ok = await deps.kirjaaArvo(KENTTA[avain], arvo, S.paiva); if (!ok) return { tila: 'virhe' }; S[avain] = arvo; return { tila: 'ok' }; }
    catch (e) { return { tila: 'virhe', virhe: e }; }
    finally { S.tallentaaArvo[avain] = false; }
  }

  /* ── näkymät ────────────────────────────────────────────────────────── */
  var NAPPI = 'display:flex;align-items:center;justify-content:center;width:100%;box-sizing:border-box;min-height:56px;padding:0 20px;border:0;border-radius:4px;font-family:var(--font-k);font-weight:800;font-size:20px;cursor:pointer';
  var VIHREA = 'background:var(--teal);color:var(--text)';
  function _otsikko(esc, nimi) { return '<h1 data-tr-nimi style="margin:6px 0 0;font-family:var(--font-k);font-weight:800;font-size:34px;line-height:1.02;overflow-wrap:anywhere;hyphens:auto">' + esc(nimi) + '</h1>'; }

  /* Tänään-kortti. c: { esc, t, h (raaka tai tmTreeniNaytto), st (S), fn:{avaa}, } */
  function tmTrKorttiHTML(c) {
    c = c || {}; var esc = c.esc || _esc, n = tmTreeniNaytto(c.h); if (!n) return ''; var st = c.st || {}, fn = c.fn || {};
    var otsikko = n.kesto ? _t(c, 'tan_treeni_min', { n: n.kesto }) : _t(c, 'k1_paivan_treeni');
    if (st.tehty) {
      return '<section data-tr-kortti="tehty" role="button" tabindex="0" onclick="' + esc(fn.avaa) + '()" style="margin:12px 20px 0;padding:14px 16px;background:var(--card);border:.5px solid var(--teal-d);border-radius:12px;display:flex;align-items:center;gap:14px;cursor:pointer">'
        + '<svg aria-hidden="true" width="36" height="36" viewBox="0 0 72 72" style="flex-shrink:0"><circle cx="36" cy="36" r="35" fill="var(--teal)"></circle><path d="M21 37L32 48L52 25" fill="none" stroke="var(--text)" stroke-width="5"></path></svg>'
        + '<div style="min-width:0"><div style="font-family:var(--font-k);font-size:19px;font-weight:800;color:var(--text)">' + esc(_t(c, 'tanaan_tehty')) + '</div>'
        + '<div style="font-size:14px;color:var(--ink2);margin-top:2px;overflow-wrap:anywhere">' + esc(n.nimi) + '</div></div></section>';
    }
    return '<section data-tr-kortti="aloita" style="margin:12px 0 0;padding:16px 20px 18px;background:var(--teal);color:var(--text)">'
      + '<div style="font-size:14px;font-weight:600">' + esc(otsikko) + '</div>'
      + '<div style="margin-top:4px;font-family:var(--font-k);font-weight:800;font-size:28px;line-height:1.05;overflow-wrap:anywhere">' + esc(n.nimi) + '</div>'
      + '<button type="button" data-tr-aloita onclick="' + esc(fn.avaa) + '()" style="' + NAPPI + ';margin-top:14px;background:var(--text);color:var(--bg)">' + esc(_t(c, 'tanaan_aloita')) + '</button></section>';
  }

  /* Ohjesivu. c: { esc, t, st (S, st.h = näytettävä treeni), fn:{takaisin, tein} } */
  function tmTrOhjeHTML(c) {
    c = c || {}; var esc = c.esc || _esc, st = c.st || {}, fn = c.fn || {}, n = st.h || { nimi: '', ohje: '', kesto: null, miksi: null };
    var v = tmTreeniVaiheet(n.ohje), ohje = '';
    if (v.length >= 2) ohje = '<div data-tr-vaiheet style="padding:6px 20px 0">' + v.map(function (s, i) {
      return '<div data-tr-vaihe style="display:grid;grid-template-columns:36px minmax(0,1fr);gap:10px;padding:16px 0;border-bottom:1px solid var(--border2, var(--border))">'
        + '<span aria-hidden="true" style="font-family:var(--font-k);font-weight:800;font-size:34px;line-height:.95;color:var(--teal-d)">' + (i + 1) + '</span>'
        + '<div style="font-size:18px;font-weight:600;line-height:1.4;color:var(--text);overflow-wrap:anywhere">' + esc(s) + '</div></div>'; }).join('') + '</div>';
    else if (v.length === 1) ohje = '<div data-tr-vaiheet style="padding:16px 20px 0"><div data-tr-vaihe style="font-size:18px;font-weight:600;line-height:1.4;color:var(--text);overflow-wrap:anywhere">' + esc(v[0]) + '</div></div>';
    var miksi = n.miksi ? '<div data-tr-miksi style="padding:14px 20px 0;font-size:16px;line-height:1.45;color:var(--ink2);overflow-wrap:anywhere"><span style="color:var(--teal-d);font-weight:600">' + esc(_t(c, 'tanaan_miksi')) + '</span> ' + esc(n.miksi) + '</div>' : '';
    return '<div data-tr-ohje style="min-height:100%;display:flex;flex-direction:column;background:var(--bg);color:var(--text)">'
      + '<div style="' + VIHREA + ';padding:14px 20px 22px"><button type="button" data-tr-takaisin onclick="' + esc(fn.takaisin) + '()" style="display:inline-flex;align-items:center;min-height:44px;padding:0;background:none;border:0;color:inherit;font-size:15px;font-weight:600;cursor:pointer">← ' + esc(_t(c, 'ilm_tanaan')) + '</button>'
      + (n.kesto ? '<div style="margin-top:8px;font-size:14px;font-weight:600">' + esc(_t(c, 'tan_ohje_min', { n: n.kesto })) + '</div>' : '') + _otsikko(esc, n.nimi) + '</div>'
      + ohje + miksi
      + '<div style="position:sticky;bottom:0;margin-top:auto;padding:16px 20px calc(20px + env(safe-area-inset-bottom));background:var(--bg)"><button type="button" data-tr-tein onclick="' + esc(fn.tein) + '()"' + (st.tallentaa ? ' disabled aria-busy="true"' : '') + ' style="' + NAPPI + ';' + VIHREA + (st.tallentaa ? ';opacity:.55' : '') + '">' + esc(_t(c, 'tanaan_tein')) + '</button></div></div>';
  }

  function _valinnat(c, esc, nimi, lista, valittu, fn, kesken) {
    return '<div data-tr-ryhma="' + nimi + '" role="group" style="display:flex;gap:8px;margin-top:12px">' + lista.map(function (r) {
      var on = valittu === r[0];
      return '<button type="button" data-tr-arvo="' + r[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '" onclick="' + esc(fn + '(' + r[0] + ')') + '"' + (kesken ? ' aria-busy="true"' : '')
        + ' style="flex:1 1 0;min-width:0;min-height:48px;padding:0 6px;border-radius:4px;font-family:inherit;font-size:15px;font-weight:600;cursor:pointer;overflow-wrap:anywhere;'
        + (on ? 'background:rgba(40,176,144,.16);border:1px solid var(--teal-d);color:var(--text)' : 'background:transparent;border:1px solid var(--border3, var(--border2));color:var(--ink2)') + '">' + esc(_t(c, r[1])) + '</button>';
    }).join('') + '</div>';
  }

  /* Tehty-sivu. c: { esc, t, st (S), leikkija, ylaHTML (sovelluksen yläpalkki), fn:{fiilis, raskaus, valmis} } */
  function tmTrTehtyHTML(c) {
    c = c || {}; var esc = c.esc || _esc, st = c.st || {}, fn = c.fn || {}, n = st.h || null, ala = n ? [n.nimi, n.kesto ? _t(c, 'tan_ohje_min', { n: n.kesto }) : null].filter(Boolean).join(' · ') : '';
    return '<div data-tr-tehty style="min-height:100%;background:var(--bg);color:var(--text)">' + (c.ylaHTML || '')
      + '<div style="padding:22px 20px 0;display:flex;align-items:center;gap:16px"><svg aria-hidden="true" width="64" height="64" viewBox="0 0 72 72" style="flex-shrink:0"><circle cx="36" cy="36" r="35" fill="var(--teal)"></circle><path d="M21 37L32 48L52 25" fill="none" stroke="var(--text)" stroke-width="5"></path></svg>'
      + '<div style="min-width:0"><h1 style="margin:0;font-family:var(--font-k);font-weight:800;font-size:36px;line-height:1;overflow-wrap:anywhere">' + esc(_t(c, 'tanaan_tehty')) + '</h1>' + (ala ? '<div style="margin-top:6px;font-size:14px;color:var(--ink2);overflow-wrap:anywhere">' + esc(ala) + '</div>' : '') + '</div></div>'
      + '<div style="padding:28px 20px 0"><div style="font-size:19px;font-weight:600">' + esc(_t(c, 'k1_miltä_tuntui')) + '</div>' + _valinnat(c, esc, 'fiilis', c.leikkija ? FIILIT_LEIKKIJA : FIILIT, st.fiilis, fn.fiilis, st.tallentaaArvo && st.tallentaaArvo.fiilis) + '</div>'
      + '<div style="padding:22px 20px 0"><div style="font-size:19px;font-weight:600">' + esc(_t(c, 'k1_kuinka_raskas')) + '</div>' + _valinnat(c, esc, 'raskaus', RASKAUDET, st.raskaus, fn.raskaus, st.tallentaaArvo && st.tallentaaArvo.raskaus) + '</div>'
      + '<div style="padding:26px 20px 24px"><button type="button" data-tr-valmis onclick="' + esc(fn.valmis) + '()" style="' + NAPPI + ';' + VIHREA + '">' + esc(_t(c, 'tan_valmis')) + '</button></div></div>';
  }

  var API = { OLETUS: OLETUS, FIILIT: FIILIT, FIILIT_LEIKKIJA: FIILIT_LEIKKIJA, RASKAUDET: RASKAUDET, tmTreeniMin: tmTreeniMin, tmTreeniVaiheet: tmTreeniVaiheet, tmTreeniNaytto: tmTreeniNaytto, tmTrUusi: tmTrUusi, tmTrPaiva: tmTrPaiva, tmTrAvaa: tmTrAvaa, tmTrLueKirjaus: tmTrLueKirjaus, tmTrTee: tmTrTee, tmTrArvo: tmTrArvo,
    tmTrKorttiHTML: tmTrKorttiHTML, tmTrOhjeHTML: tmTrOhjeHTML, tmTrTehtyHTML: tmTrTehtyHTML };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TM_TREENI_SIVU = API;
})(typeof window !== 'undefined' ? window : this);
