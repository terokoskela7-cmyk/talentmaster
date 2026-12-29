/* ════════════════════════════════════════════════════════════════════════
   tm_treeni_sivu.js — TÄNÄÄN C2 (CODE_BRIEF_ALOITUSSIVU_JA_VALINTA.md, "C2, treenin ohjesivu ja Tehty"; mallit .briefit/mallit_aloitus/Treeni, Tehty): päivän treeni
   kolmena näkymänä. PURE: ei Firebasea, ei DOM:ia — kirjaus ja päivän lukeminen annetaan funktioina (deps), joten logiikka ajetaan testeissä sellaisenaan.
   Vain Kenttä-lipun takana (rA1Kentta); lippu pois → tätä ei käytetä lainkaan (vanha sivu ennallaan).
   · Kortti (Tänään):   "Päivän treeni · {n} min" + nimi + yksi täytetty nappi "Aloita" → ohjesivu. Tehty tänään → "Treeni tehty" (napautus avaa Tehty-sivun: fiilis/raskaus voi täydentää myöhemmin).
   · Ohjesivu:          ← Tänään · {n} min · nimi · vaiheet (enintään 3, lauserajoilta, KAIKILLE ikäryhmille; tmOhjeVaiheet) · "Miksi?" vain kun treeni tulee jakson aiheesta: tmPelaajaMiksi(aihe, kieli), EI harjoitteen cue-kenttää (valmentajan kieltä, viitteitä) · nappi "Tein treenin" (aina näkyvissä).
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
    tan_treeni_min: 'Päivän treeni · {n} min', tan_ohje_min: '{n} min', tan_valmis: 'Valmis', tan_tein_sen: 'Tein sen!', tan_nayta_ohje: 'Näytä ohje', tan_tehty_kerran: 'Tehty kerran', tan_tehty_n: 'Tehty {n} kertaa',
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

  /* Näytettävä treeni: vain tarvittavat kentät (kopio — sivu ei muutu kesken, vaikka taustalataus valitsisi myöhemmin toisen). Ei nimeä → null (ei korttia).
     aihe = jakson aihe (konseptin avain), vain kun treeni tulee jaksosta (h.jaksosta); cue-kenttää ei kopioida lainkaan. */
  function tmTreeniNaytto(h, aihe) {
    if (!h || !_str(h.nimi)) return null;
    return { nimi: _str(h.nimi), ohje: _str(h.ohje) || '', kesto: tmTreeniMin(h.kesto), aihe: h.jaksosta === true ? _str(aihe) : null };
  }
  /* "Miksi?"-teksti pelaajan kielellä jakson aiheesta (lib/tm_pelaajatekstit.js, erä 115); ei aihetta tai ei tekstiä (esim. en) → null → kohtaa ei näytetä. */
  function tmTreeniMiksi(n, kieli) {
    var PT = _req('TM_PELAAJATEKSTIT', './tm_pelaajatekstit.js'); return n && n.aihe && PT && typeof PT.tmPelaajaMiksi === 'function' ? PT.tmPelaajaMiksi(n.aihe, kieli) : null;
  }

  /* ── tila ───────────────────────────────────────────────────────────── */
  function tmTrUusi(paiva, pid) { return { pid: pid || null, paiva: paiva || null, sivu: null, h: null, tehty: false, tallentaa: false, fiilis: null, raskaus: null, tallentaaArvo: { fiilis: false, raskaus: false }, ladattu: null, hist: false }; }

  /* Uusi päivä ja sivu kiinni → tila nollataan (eilinen "tehty" ei saa vuotaa); sivun ollessa auki päivä pysyy lukittuna siihen, jonka treeni näytettiin. Palauttaa true jos nollattiin. */
  function tmTrPaiva(S, nyt) {
    if (!S || S.sivu || S.tallentaa || S.paiva === nyt) return false;
    var u = tmTrUusi(nyt); S.paiva = nyt; S.tehty = false; S.fiilis = null; S.raskaus = null; S.h = null; S.ladattu = null; S.tallentaaArvo = u.tallentaaArvo; return true;
  }

  /* Avaa: ei tehty → ohjesivu; tehty → Tehty-sivu. Lukitsee päivän ja treenin. h = tmTreeniNaytto(...) tai raaka harjoite. */
  function tmTrAvaa(S, h, paiva, aihe) {
    if (!S) return null; var n = tmTreeniNaytto(h, aihe); if (!n && !S.tehty) return null;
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
    if (c.leikkija && !c.kevyt) {   // C4 Leikkija (8–12 v): yksi iso tehtävä · "Tehty kerran / Tehty n kertaa" (tämän viikon päivät, ei tavoitelukua) · "Tein sen!" tallentaa kuten ohjesivun "Tein treenin"; tehtävästä pääsee ohjeeseen
      var ohje = tmTreeniVaiheet(n.ohje).join(' '), lkm = Math.max(0, Number(c.tehtyLkm) || 0), avaa = esc(fn.avaa + '()'), key = esc("if(event.key==='Enter'||event.key===' '){event.preventDefault();" + fn.avaa + '()}');
      var rivi = lkm > 0 ? '<div data-tr-tehty-lkm style="padding:16px 20px 0;display:flex;align-items:center;gap:12px"><svg aria-hidden="true" width="36" height="36" viewBox="0 0 72 72" style="flex-shrink:0"><circle cx="36" cy="36" r="35" fill="var(--teal)"></circle><path d="M21 37L32 48L52 25" fill="none" stroke="var(--text)" stroke-width="5"></path></svg><span style="font-size:16px;font-weight:600">' + esc(lkm === 1 ? _t(c, 'tan_tehty_kerran') : _t(c, 'tan_tehty_n', { n: lkm })) + '</span></div>' : '';
      var ala = st.tehty ? tmTrKorttiHTML(Object.assign({}, c, { leikkija: false })) : '<div style="padding:18px 20px 0"><button type="button" data-tr-tein-sen onclick="' + esc(fn.tein + '()') + '"' + (st.tallentaa ? ' disabled aria-busy="true"' : '') + ' style="display:flex;align-items:center;justify-content:center;width:100%;box-sizing:border-box;height:68px;padding:0 20px;border:0;border-radius:4px;background:var(--teal);color:var(--text);font-family:var(--font-k);font-weight:800;font-size:26px;cursor:pointer' + (st.tallentaa ? ';opacity:.55' : '') + '">' + esc(_t(c, 'tan_tein_sen')) + '</button></div>';
      return '<section data-tr-kortti="tehtava" style="margin:0"><div data-tr-tehtava role="button" tabindex="0" onclick="' + avaa + '" onkeydown="' + key + '" style="padding:18px 20px 0;cursor:pointer"><div style="font-size:14px;font-weight:600;color:var(--ink2)">' + esc(otsikko) + '</div><div style="margin-top:4px;font-family:var(--font-k);font-weight:800;font-size:30px;line-height:1.05;overflow-wrap:anywhere">' + esc(n.nimi) + '</div>'
        + (ohje ? '<div style="margin-top:6px;font-size:18px;line-height:1.35;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">' + esc(ohje) + '</div>' : '') + '</div><div style="padding:0 20px"><button type="button" data-tr-nayta-ohje onclick="' + avaa + '" style="min-height:44px;min-width:44px;display:inline-flex;align-items:center;padding:0;background:none;border:0;color:var(--teal-d);font-family:inherit;font-size:16px;font-weight:600;text-decoration:underline;cursor:pointer">' + esc(_t(c, 'tan_nayta_ohje')) + '</button></div>' + rivi + ala + '</section>';
    }
    if (st.tehty) {
      return '<section data-tr-kortti="tehty" role="button" tabindex="0" onclick="' + esc(fn.avaa) + '()" style="margin:12px 20px 0;padding:14px 16px;background:var(--card);border:.5px solid var(--teal-d);border-radius:12px;display:flex;align-items:center;gap:14px;cursor:pointer">'
        + '<svg aria-hidden="true" width="36" height="36" viewBox="0 0 72 72" style="flex-shrink:0"><circle cx="36" cy="36" r="35" fill="var(--teal)"></circle><path d="M21 37L32 48L52 25" fill="none" stroke="var(--text)" stroke-width="5"></path></svg>'
        + '<div style="min-width:0"><div style="font-family:var(--font-k);font-size:19px;font-weight:800;color:var(--text)">' + esc(_t(c, 'tanaan_tehty')) + '</div>'
        + '<div style="font-size:14px;color:var(--ink2);margin-top:2px;overflow-wrap:anywhere">' + esc(n.nimi) + '</div></div></section>';
    }
    if (c.kevyt) return '<section data-tr-kortti="aloita" data-tr-kevyt style="margin:12px 20px 0;padding:14px 16px;background:var(--card);border:.5px solid var(--border);border-radius:12px;color:var(--text)">'   // sunnuntai (C3): ei täytettyä nappia — "Valmis" on ainoa
      + '<div style="font-size:14px;font-weight:600;color:var(--ink2)">' + esc(otsikko) + '</div><div style="margin-top:3px;font-family:var(--font-k);font-weight:800;font-size:22px;line-height:1.1;overflow-wrap:anywhere">' + esc(n.nimi) + '</div>'
      + '<button type="button" data-tr-aloita onclick="' + esc(fn.avaa) + '()" style="' + NAPPI + ';margin-top:12px;background:transparent;color:var(--text);border:1px solid var(--teal-d)">' + esc(_t(c, 'tanaan_aloita')) + '</button></section>';
    return '<section data-tr-kortti="aloita" style="margin:12px 0 0;padding:16px 20px 18px;background:var(--teal);color:var(--text)">'
      + '<div style="font-size:14px;font-weight:600">' + esc(otsikko) + '</div>'
      + '<div style="margin-top:4px;font-family:var(--font-k);font-weight:800;font-size:28px;line-height:1.05;overflow-wrap:anywhere">' + esc(n.nimi) + '</div>'
      + '<button type="button" data-tr-aloita onclick="' + esc(fn.avaa) + '()" style="' + NAPPI + ';margin-top:14px;background:var(--text);color:var(--bg)">' + esc(_t(c, 'tanaan_aloita')) + '</button></section>';
  }

  /* Ohjesivu. c: { esc, t, kieli, st (S, st.h = näytettävä treeni), fn:{takaisin, tein} } */
  function tmTrOhjeHTML(c) {
    c = c || {}; var esc = c.esc || _esc, st = c.st || {}, fn = c.fn || {}, n = st.h || { nimi: '', ohje: '', kesto: null, aihe: null };
    var v = tmTreeniVaiheet(n.ohje), ohje = '';
    if (v.length >= 2) ohje = '<div data-tr-vaiheet style="padding:6px 20px 0">' + v.map(function (s, i) {
      return '<div data-tr-vaihe style="display:grid;grid-template-columns:36px minmax(0,1fr);gap:10px;padding:16px 0;border-bottom:1px solid var(--border2, var(--border))">'
        + '<span aria-hidden="true" style="font-family:var(--font-k);font-weight:800;font-size:34px;line-height:.95;color:var(--teal-d)">' + (i + 1) + '</span>'
        + '<div style="font-size:18px;font-weight:600;line-height:1.4;color:var(--text);overflow-wrap:anywhere">' + esc(s) + '</div></div>'; }).join('') + '</div>';
    else if (v.length === 1) ohje = '<div data-tr-vaiheet style="padding:16px 20px 0"><div data-tr-vaihe style="font-size:18px;font-weight:600;line-height:1.4;color:var(--text);overflow-wrap:anywhere">' + esc(v[0]) + '</div></div>';
    var mt = tmTreeniMiksi(n, c.kieli), miksi = mt ? '<div data-tr-miksi style="padding:14px 20px 0;font-size:16px;line-height:1.45;color:var(--ink2);overflow-wrap:anywhere"><span style="color:var(--teal-d);font-weight:600">' + esc(_t(c, 'tanaan_miksi')) + '</span> ' + esc(mt) + '</div>' : '';
    return '<div data-tr-ohje style="min-height:100%;display:flex;flex-direction:column;background:var(--bg);color:var(--text)">' + (c.ylaHTML || '')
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

  /* ── LIIMA: sivun ja tämän libin välinen ohjaus (tila window._p7Tr; nollaus lib/tm_p7_nakyma.js IKKUNA_OLETUKSET) ─────────────────────────────────────────
     env: { win, hist, doc, paiva(), pelaaja(), kaytossa() (Tänään-välilehti + Kenttä-lippu), lataaSaa() (lukuehdot), aihe() (jakson aihe), ctx() ({esc,t,leikkija,kieli}), yla() (HTML),
            piirra(), onJoKirjattu(pvm), kirjaaTehty(pvm, nimi), kirjaaArvo(kentta, arvo, pvm), lueKirjaus(pvm) → data | null, virhe(avain, err), jo(), onnistui(), varoita(e) }.
     PELAAJAN VAIHTO: tila kuuluu yhdelle pelaajalle (S.pid); toisen pelaajan tilaa ei peritä, vaikka nollaus jäisi tekemättä. Kesken oleva tallennus tai luku, jonka aikana pelaaja vaihtuu,
     ei kirjoita eikä piirrä uudelle pelaajalle (tarkistus pelaajaobjektin identiteetillä ennen kirjausta ja sen jälkeen). */
  function tmTrLiima(env) {
    var W = env.win, WRAP = '<div class="scroll" style="background:var(--bg);padding-bottom:0;scroll-padding-bottom:0">';
    function pid() { var p = env.pelaaja(); return p && p.id ? String(p.seuraId || '') + '/' + p.id : null; }
    function S() { var x = W._p7Tr; if (!x || x.pid !== pid()) { x = W._p7Tr = tmTrUusi(env.paiva(), pid()); } tmTrPaiva(x, env.paiva()); return x; }
    function oma() { var x = W._p7Tr; return x && x.pid === pid() ? x : null; }
    function sivu() { var x = oma(); return x && x.sivu && env.kaytossa() ? x.sivu : null; }
    function ctx() { return Object.assign(env.ctx(), { st: oma(), fn: { takaisin: '_p7TrTakaisin', tein: '_p7TrTein', fiilis: '_p7TrFiilis', raskaus: '_p7TrRaskaus', valmis: '_p7TrTakaisin' } }); }
    function sivuHTML() {
      var c = ctx(); if (!c.st) c.st = S();
      c.ylaHTML = env.yla(); if (c.st.sivu === 'ohje') return WRAP + tmTrOhjeHTML(c) + '</div>';
      return '<div class="scroll" style="background:var(--bg)">' + tmTrTehtyHTML(c) + '</div>';
    }
    function avaa() {
      var x = S(); if (x.sivu || !tmTrAvaa(x, W._p7TrH, env.paiva(), env.aihe())) return;
      try { env.hist.pushState({ tmTreeni: 1 }, ''); x.hist = true; } catch (_) { x.hist = false; }
      env.piirra(); var sc = env.doc.querySelector('#phBody .scroll'); if (sc) sc.scrollTop = 0;
    }
    /* ui = true: suljetaan koodista (poistetaan oma historiamerkintä, popstate ei tee enää mitään); false: popstate on jo poistanut sen */
    function sulje(ui) { var x = oma(); if (!x) return; x.sivu = null; var oli = x.hist; x.hist = false; if (ui && oli) { try { env.hist.back(); } catch (_) { /* ei vaikuta */ } } }
    function takaisin() { sulje(true); env.piirra(); }
    W.addEventListener('popstate', function () { var x = oma(); if (x && x.sivu) { x.hist = false; x.sivu = null; env.piirra(); } });
    async function tein(suoraan) {
      var x = oma(), P = env.pelaaja(); if (!x || x.tallentaa) return;
      var p = tmTrTee(x, { onJoKirjattu: env.onJoKirjattu, kirjaa: function (pvm, nimi) { return env.pelaaja() === P ? env.kirjaaTehty(pvm, nimi) : Promise.resolve(false); } });   // heittää verkko-/oikeusvirheen → tila 'virhe'
      env.piirra();   // nappi pois käytöstä heti (tallentaa asetettu synkronisesti)
      var r = await p; if (r.tila === 'kesken' || env.pelaaja() !== P) return;
      if (r.tila === 'virhe') { env.virhe('tein', r.virhe); env.piirra(); return; }   // sivu ei väitä treeniä tehdyksi
      if (r.tila === 'jo') env.jo(); else env.onnistui();
      if (suoraan === true && x.tehty && !x.sivu && W._p7Tr === x && env.kaytossa()) { x.sivu = 'tehty'; try { env.hist.pushState({ tmTreeni: 1 }, ''); x.hist = true; } catch (_) { x.hist = false; } }   // C4 "Tein sen!" Tänään-sivulta: tallennuksen jälkeen Tehty-sivu (fiilis, raskaus) kuten ohjesivulta
      env.piirra();
    }
    /* C4 Leikkija: "Tein sen!" suoraan Tänään-sivulta — sama tallennus (kaksoisnapautus, verkkovirhe, päivän kaksoiskirjauksen esto) kuin ohjesivun napissa; treeni lukitaan napautushetkellä */
    function teinTanaanSuoraan() {
      var x = S(); if (!x || x.tallentaa || x.sivu) return; var n = tmTreeniNaytto(W._p7TrH, env.aihe()); if (!n) return; x.h = n; return tein(true);
    }
    async function arvo(avain, v) {
      var x = oma(), P = env.pelaaja(); if (!x) return;
      var p = tmTrArvo(x, avain, v, { kirjaaArvo: function (k, a, pvm) { return env.pelaaja() === P ? env.kirjaaArvo(k, a, pvm) : Promise.resolve(false); } });
      env.piirra(); var r = await p; if (env.pelaaja() !== P) return;
      if (r.tila === 'virhe') env.virhe(avain); env.piirra();
    }
    /* Tänään jo tehty (toinen laite / sivun uudelleenlataus): luetaan päivän kirjaus kerran per päivä → kortti "Treeni tehty" + aiemmat fiilis/raskaus */
    async function lataa() {
      if (!env.lataaSaa()) return; var P = env.pelaaja(), x = S(); if (x.ladattu === x.paiva) return; x.ladattu = x.paiva; var pvm = x.paiva;
      try { var d = await env.lueKirjaus(pvm); if (W._p7Tr === x && env.pelaaja() === P && x.paiva === pvm && tmTrLueKirjaus(x, d) && env.pelaaja() === P) env.piirra(); }
      catch (e) { if (W._p7Tr === x) x.ladattu = null; env.varoita(e); }
    }
    return { S: S, sivu: sivu, sivuHTML: sivuHTML, avaa: avaa, sulje: sulje, takaisin: takaisin, tein: tein, teinTanaan: teinTanaanSuoraan, arvo: arvo, lataa: lataa };
  }

  var API = { tmTrLiima: tmTrLiima, tmTreeniMiksi: tmTreeniMiksi, OLETUS: OLETUS, FIILIT: FIILIT, FIILIT_LEIKKIJA: FIILIT_LEIKKIJA, RASKAUDET: RASKAUDET, tmTreeniMin: tmTreeniMin, tmTreeniVaiheet: tmTreeniVaiheet, tmTreeniNaytto: tmTreeniNaytto, tmTrUusi: tmTrUusi, tmTrPaiva: tmTrPaiva, tmTrAvaa: tmTrAvaa, tmTrLueKirjaus: tmTrLueKirjaus, tmTrTee: tmTrTee, tmTrArvo: tmTrArvo,
    tmTrKorttiHTML: tmTrKorttiHTML, tmTrOhjeHTML: tmTrOhjeHTML, tmTrTehtyHTML: tmTrTehtyHTML };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TM_TREENI_SIVU = API;
})(typeof window !== 'undefined' ? window : this);
