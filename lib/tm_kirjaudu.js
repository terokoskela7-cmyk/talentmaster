/* ════════════════════════════════════════════════════════════════════════
   tm_kirjaudu.js — OSA D: pelaajan uusi kirjautumissivu (.briefit/CODE_BRIEF_ALOITUSSIVU_JA_VALINTA.md kohta D + "D: päätökset selvityksen jälkeen"; mallit Kirjaudu, Ensikerta, VaaraPIN).
   VAIN ULKOASU. Kirjautumiskutsu (_kirjaudu → pelaajaKirjaudu), istunnon käsittely, functions/ ja Rules ovat ennallaan: tämä lib piirtää näkymän ja kerää tunnuksen + PIN:n, ja kutsuu sivun omaa _kirjaudu(pin):iä.
   Käyttöönotto (Pelaaja_v7 kytkee): ?uusi_kirjautuminen=1 (virallinen tapa, myös ?p=&seura=-linkin kanssa; ei tallennu, ei kirjaa sisään) TAI laitemerkki tm_kentta_laite=1 (asetetaan/poistetaan kirjautumisen jälkeen Kenttä-lipun mukaan;
   säilyy uloskirjauksessa; lipun luku epäonnistuu → merkkiä ei muuteta). Muuten nykyinen sivu tavu tavulta. ?demo=1 → aina vanha sivu (demopainikkeet).
   Nimeä ei näytetä koskaan (_pelaaja ei ole tämän näkymän syöte). PIN on aina 6 numeroa: ei OK-nappia, ei 4-numeroisen vihjettä (vanhalla sivulla ennallaan).
   Tila (syötetty PalloID) vain tämän moduulin sulkeumassa; nollaa() kutsutaan uloskirjauksessa → seuraava pelaaja ei näe edellisen syötteitä. Ei tekstiä alle 12,5 px, kosketuskohteet ≥ 44 px. */
(function (root) {
  'use strict';
  var MERKKI = 'tm_kentta_laite', PARAM = 'uusi_kirjautuminen', TUNNUS_LS = 'tm_pelaaja_tunnus', PIN_PITUUS = 6;
  /* fi-oletukset (varapolku, kun tm_lang-avainta ei ole; sv/en tulevat tm_lang*:sta erien 116 + 124 viennistä) + jo koodissa olevat avaimet. */
  var OLETUS = {
    kirj_hei_taas: 'Hei taas!', kirj_anna_pin: 'Anna PIN-koodi', kirj_vaihda_pelaaja: 'Vaihda pelaaja', kirj_unohtuiko: 'Unohtuiko PIN?', kirj_unohtui_ohje: 'Pyydä valmentajalta tai huoltajalta uusi PIN-koodi.',
    kirj_vaara_pin: 'PIN ei täsmännyt.', kirj_vaara_ohje: 'Kokeile uudelleen tai pyydä valmentajalta uusi PIN.', kirj_eka_otsikko: 'Oma kenttäsi odottaa', kirj_eka_ohje: 'Treenit, tavoitteet ja valmentajan viestit.',
    kirj_palloid_ohje: 'Kysy numeroa tarvittaessa huoltajalta tai valmentajalta.', kirj_jatka: 'Jatka', kirj_mista_tunnukset: 'Mistä saan tunnukset?', kirj_tunnukset_ohje: 'Seurasi antaa PIN-koodin, kun huoltajasi on antanut suostumuksen.',
    kirj_pin_annettu: '{n} numeroa kuudesta annettu', kirj_pin_tyhja: 'Ei numeroita annettu', kirj_poista_numero: 'Poista viimeinen numero', kirj_sivu_nimi: 'Kirjautuminen', kirj_tarkista_palloid: 'Tarkista myös PalloID.',
    tunnus_tai_pin_on_vaarin: 'Tunnus tai PIN on väärin.', kirjoita_ensin_palloid: 'Kirjoita ensin PalloID.', kirjaudu_palloidlla: 'Kirjaudu PalloID:llä', kirjaudu_sahkopostilla: 'Kirjaudu sähköpostilla'
  };
  var KIELET = [['fi', 'Suomi'], ['sv', 'Svenska'], ['en', 'English']];

  function _esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function _t(c, k, m) {
    var v = (c && typeof c.t === 'function') ? c.t(k) : k; v = (v && v !== k && v !== 'pelaaja.' + k) ? v : OLETUS[k]; if (v == null) v = k;
    if (m) Object.keys(m).forEach(function (a) { v = String(v).split('{' + a + '}').join(m[a]); }); return v;
  }
  function _qs(search, nimi, arvo) { return new RegExp('(?:^|[?&])' + nimi + '=' + arvo + '(?:&|$)').test(String(search || '').replace(/^\?/, '')); }

  /* ── käyttöönotto ── */
  function tmKirjKaytossa(o) {
    o = o || {}; if (_qs(o.search, 'demo', '1')) return false;   // demopainikkeet vain vanhalla sivulla
    if (_qs(o.search, PARAM, '1')) return true;
    try { return !!o.storage && o.storage.getItem(MERKKI) === '1'; } catch (e) { return false; }   // paikallismuisti estetty → ei merkkiä → vanha sivu
  }
  function tmKirjMerkki(storage, kentta) {   // true → päälle, false → pois; muu (lukuvirhe/tuntematon) → ei muutu
    if (kentta !== true && kentta !== false) return false;
    try { if (!storage) return false; if (kentta) storage.setItem(MERKKI, '1'); else storage.removeItem(MERKKI); return true; } catch (e) { return false; }
  }
  function tmKirjMerkkiLS(kentta) { try { return tmKirjMerkki(root.localStorage, kentta); } catch (e) { return false; } }
  /* Kieli ennen kirjautumista: tm_kieli puuttuu + selaimen ensisijainen kieli sv → 'sv' (EI tallenneta; seuran kieli ratkaisee kirjautumisen jälkeen). Pelaajan oma valinta (tm_kieli) voittaa aina. */
  function tmKirjAlkuKieli(o) {
    o = o || {}; var tallennettu = null; try { tallennettu = o.storage ? o.storage.getItem('tm_kieli') : null; } catch (e) { tallennettu = null; }
    if (tallennettu) return null;
    var n = o.navigator || {}, k = String((n.languages && n.languages[0]) || n.language || '').toLowerCase();
    return /^sv(\b|-|_)/.test(k) || k === 'sv' ? 'sv' : null;
  }
  function tmKirjPuhdista(v) { return String(v == null ? '' : v).replace(/[^0-9A-Za-z]/g, '').slice(0, 32); }
  function tmKirjNayta(tunnus) { var s = tmKirjPuhdista(tunnus); return /^\d{8}$/.test(s) ? s.slice(0, 4) + ' ' + s.slice(4) : s; }   // 12345678 → 1234 5678 (kuten malli)

  /* ── HTML ── */
  var CSS = '.tmk{--amber:#E0A040;background:var(--bg);color:var(--text);font-family:var(--font-b,system-ui,sans-serif);min-height:100%;display:flex;flex-direction:column;box-sizing:border-box}'
    + '.tmk *{box-sizing:border-box}.tmk button{font-family:inherit;cursor:pointer}'
    + '.tmk-hero{position:relative;flex-shrink:0;overflow:hidden;background:var(--teal);display:flex;flex-direction:column;justify-content:space-between;padding:20px;height:clamp(150px,27dvh,330px)}'
    + '.tmk-hero.p{height:clamp(124px,19dvh,210px)}.tmk[data-kb="1"] .tmk-hero{height:auto;min-height:0;gap:10px;justify-content:flex-start;padding:14px 20px}.tmk[data-kb="1"] .tmk-hero p{display:none}.tmk[data-kb="1"] .tmk-h1{font-size:30px}'
    + '.tmk-hero svg{position:absolute;inset:0;width:100%;height:100%}.tmk-hero>*:not(svg){position:relative}'
    + '.tmk-h1{margin:0;font-family:var(--font-k,system-ui,sans-serif);font-stretch:72%;font-weight:800;font-size:clamp(40px,14vw,60px);line-height:.94;color:var(--text)}.tmk-hero.p .tmk-h1{font-size:clamp(36px,13vw,52px)}'
    + '.tmk-lk{min-height:44px;padding:0 12px;background:transparent;border:0;color:var(--teal-d);font:600 14px/1.2 var(--font-b,system-ui,sans-serif)}'
    + '.tmk-pist{display:flex;justify-content:space-between;margin-top:4px}.tmk-pist span{width:40px;height:46px;border-bottom:3px solid rgba(242,239,230,.3);display:flex;align-items:center;justify-content:center}'
    + '.tmk-pist span.on{border-bottom-color:var(--teal-d)}.tmk-pist span.on:after{content:"";width:14px;height:14px;border-radius:50%;background:var(--text)}.tmk-pist[data-v="1"] span{border-bottom-color:var(--amber)}'
    + '.tmk-kp{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:14px 20px 0}.tmk-kp button{height:clamp(46px,7.6dvh,58px);background:var(--bg3,#1C1C1A);border:1px solid rgba(242,239,230,.14);color:var(--text);border-radius:4px;font-family:var(--font-k,system-ui,sans-serif);font-stretch:80%;font-weight:800;font-size:26px}'
    + '.tmk-kp button.d{background:transparent;border:0}.tmk-kp button:active{background:rgba(40,176,144,.18)}.tmk button:focus-visible,.tmk input:focus-visible{outline:2px solid var(--teal-d);outline-offset:2px}'
    + '.tmk-in{width:100%;height:60px;background:var(--bg3,#1C1C1A);border:1px solid rgba(242,239,230,.55);border-radius:4px;color:var(--text);font:600 20px var(--font-b,system-ui,sans-serif);padding:0 16px}'
    + '.tmk-em{width:100%;min-height:48px;background:var(--bg3,#1C1C1A);border:1px solid rgba(242,239,230,.3);border-radius:4px;color:var(--text);font:400 16px var(--font-b,system-ui,sans-serif);padding:0 12px;margin-top:8px}';
  function _hero(c, otsikko, ala, pin) {
    return '<div class="tmk-hero' + (pin ? ' p' : '') + '"><svg aria-hidden="true" viewBox="0 0 390 330" preserveAspectRatio="xMaxYMax slice"><g fill="none" stroke="rgba(242,239,230,.28)" stroke-width="2.5"><circle cx="300" cy="330" r="92"></circle>' + (pin ? '<path d="M300 0V330"></path>' : '') + '</g><circle cx="300" cy="330" r="5" fill="rgba(242,239,230,.55)"></circle></svg>'
      + '<div style="font-size:16px;font-weight:600;color:var(--text)">TalentMaster™</div><div><h1 class="tmk-h1" id="kirjOtsikko">' + _esc(otsikko) + '</h1>' + (ala ? '<p style="margin:10px 0 0;font-size:16px;color:var(--text)">' + _esc(ala) + '</p>' : '') + '</div></div>';
  }
  function _pisteet(c, n, virhe) {
    var h = ''; for (var i = 0; i < PIN_PITUUS; i++) h += '<span' + (i < n ? ' class="on"' : '') + '></span>';
    return '<div class="tmk-pist" id="kirjPisteet" role="img" data-v="' + (virhe ? '1' : '0') + '" aria-label="' + _esc(n > 0 ? _t(c, 'kirj_pin_annettu', { n: n }) : _t(c, 'kirj_pin_tyhja')) + '">' + h + '</div>';
  }
  function _nappaimisto(c) {
    var h = '<div class="tmk-kp">'; for (var i = 1; i <= 9; i++) h += '<button type="button" onclick="_p7KirjA.num(' + i + ')">' + i + '</button>';
    return h + '<span></span><button type="button" onclick="_p7KirjA.num(0)">0</button><button type="button" class="d" aria-label="' + _esc(_t(c, 'kirj_poista_numero')) + '" onclick="_p7KirjA.poista()"><span aria-hidden="true">←</span></button></div>';
  }
  function _kielirivi(c) {
    return '<div style="margin-top:auto"><div style="display:flex;justify-content:center;gap:4px;padding:8px 0 calc(14px + env(safe-area-inset-bottom,0px))">' + KIELET.map(function (k) {
      var on = String(c.kieli) === k[0];
      return '<button type="button" lang="' + k[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '" onclick="setLoc(\'' + k[0] + '\')" style="min-height:44px;padding:0 14px;background:transparent;border:0;color:' + (on ? 'var(--text)' : 'var(--ink2)') + ';font:' + (on ? '700' : '400') + ' 14px var(--font-b,system-ui,sans-serif);' + (on ? 'text-decoration:underline;text-underline-offset:5px;text-decoration-color:var(--teal-d);text-decoration-thickness:2px' : '') + '">' + k[1] + '</button>';
    }).join('') + '</div></div>';
  }
  function _sahkoposti(c) {   // lomake ja toiminta ennallaan (ids + _toggleEmailLogin/_kirjauduEmaililla); vain uusi ulkoasu + linkki ≥ 44 px
    return '<div style="padding:0 20px;text-align:center"><button type="button" class="tmk-lk" onclick="_toggleEmailLogin()">' + _esc(_t(c, 'kirjaudu_sahkopostilla')) + '</button>'
      + '<div id="emailLoginForm" style="display:none;text-align:left;padding-top:6px"><input id="pinEmail" class="tmk-em" type="email" placeholder="sähköposti@osoite.fi" autocomplete="email"><input id="pinPassword" class="tmk-em" type="password" placeholder="Salasana" autocomplete="current-password">'
      + '<div id="emailLoginErr" style="color:var(--amber);font-size:14px;text-align:center;margin:8px 0;display:none"></div><button type="button" onclick="_kirjauduEmaililla()" style="width:100%;min-height:48px;margin-top:8px;border:0;border-radius:4px;background:var(--teal);color:var(--text);font:700 16px var(--font-b,system-ui,sans-serif)">' + _esc(_t(c, 'kirjaudu_sahkopostilla')) + '</button></div></div>';
  }
  function _ohjeNappi(c, id, avain, ohjeAvain) {
    return '<div style="padding:4px 20px 0;text-align:center"><button type="button" class="tmk-lk" aria-expanded="false" aria-controls="' + id + '" onclick="_p7KirjA.ohje(this,\'' + id + '\')">' + _esc(_t(c, avain)) + '</button>'
      + '<div id="' + id + '" hidden style="margin:2px 0 6px;font-size:14px;line-height:1.4;color:var(--ink2);text-align:left">' + _esc(_t(c, ohjeAvain)) + '</div></div>';
  }
  /* c: { t, kieli, vaihe: 'tunnus'|'pin', lahde: 'muistettu'|'syotetty'|'linkki', tunnus (näytettävä, ei linkillä), syote, pin (annettujen numeroiden lkm), muistettu (puhelin muistaa pelaajan), virhe (bool) } */
  function tmKirjHTML(c) {
    var h = '<style>' + CSS + '</style><main class="tmk" data-kirj="' + c.vaihe + '" data-lahde="' + c.lahde + '" aria-label="' + _esc(_t(c, 'kirj_sivu_nimi')) + '">';
    if (c.vaihe === 'tunnus') {
      h += _hero(c, _t(c, 'kirj_eka_otsikko'), _t(c, 'kirj_eka_ohje'), false)
        + '<div style="padding:24px 20px 0"><label for="kirjTunnus" style="font-size:16px;font-weight:600">PalloID</label><input id="kirjTunnus" class="tmk-in" style="margin-top:8px" type="text" inputmode="numeric" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="kirjTunnusOhje kirjTunnusVirhe" value="' + _esc(c.syote || '') + '" onfocus="_p7KirjA.fokus(true)" oninput="_p7KirjA.syote(this.value)" onkeydown="if(event.key===\'Enter\'){event.preventDefault();_p7KirjA.jatka()}">'
        + '<div id="kirjTunnusOhje" style="margin-top:8px;font-size:14px;line-height:1.4;color:var(--ink2)">' + _esc(_t(c, 'kirj_palloid_ohje')) + '</div><div id="kirjTunnusVirhe" role="alert" style="margin-top:8px;font-size:16px;line-height:1.4;color:var(--amber)"></div></div>'
        + '<div style="padding:16px 20px 0"><button type="button" onclick="_p7KirjA.jatka()" style="width:100%;height:60px;border:0;border-radius:4px;background:var(--teal);color:var(--text);font-family:var(--font-k,system-ui,sans-serif);font-stretch:80%;font-weight:800;font-size:21px">' + _esc(_t(c, 'kirj_jatka')) + '</button></div>'
        + _ohjeNappi(c, 'kirjTunnuksetOhje', 'kirj_mista_tunnukset', 'kirj_tunnukset_ohje')
        + (c.linkki ? '<div style="padding:0 20px;text-align:center"><button type="button" class="tmk-lk" onclick="_naytaPalloIdKentta()">' + _esc(_t(c, 'kirjaudu_palloidlla')) + '</button></div>' : '')
        + _sahkoposti(c) + _kielirivi(c) + '</main>';
      return h;
    }
    var hei = c.lahde === 'muistettu' || (c.lahde === 'linkki' && c.muistettu);   // "Hei taas!" vain kun puhelin muistaa pelaajan
    h += _hero(c, _t(c, hei ? 'kirj_hei_taas' : 'kirj_eka_otsikko'), '', true);
    if (c.lahde !== 'linkki') h += '<div style="padding:14px 20px 0;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:16px"><label for="pinTunnus" style="white-space:nowrap">PalloID</label>'
      + '<input id="pinTunnus" readonly tabindex="-1" inputmode="none" value="' + _esc(c.tunnus) + '" style="flex:1;min-width:0;background:transparent;border:0;color:var(--text);font:700 16px var(--font-b,system-ui,sans-serif);padding:0;margin-left:-4px"><button type="button" class="tmk-lk" style="padding:0" onclick="_p7KirjA.vaihda()">' + _esc(_t(c, 'kirj_vaihda_pelaaja')) + '</button></div>';
    else h += '<div style="padding:6px 20px 0;text-align:right"><button type="button" class="tmk-lk" style="padding:0" onclick="_naytaPalloIdKentta()">' + _esc(_t(c, 'kirjaudu_palloidlla')) + '</button></div>';
    h += '<div style="padding:8px 20px 0"><div id="kirjPinOtsikko" tabindex="-1" style="font-size:16px;font-weight:600;outline:0">' + _esc(_t(c, 'kirj_anna_pin')) + '</div>' + _pisteet(c, c.pin || 0, c.virhe)
      + '<div id="pinVirhe" data-kirj="virhe" role="alert" style="margin-top:10px;min-height:22px;font-size:16px;line-height:1.4;color:var(--text)"></div></div>'
      + _nappaimisto(c) + _ohjeNappi(c, 'kirjPinOhje', 'kirj_unohtuiko', 'kirj_unohtui_ohje') + _sahkoposti(c) + _kielirivi(c) + '</main>';
    return h;
  }

  /* ── ohjaus. env: { win, doc, t, kieli(), draw(), kirjaudu(pin), getPin(), setPin(s), muistettu(), poistaMuistettu(), linkki(), naytaPalloIdKentta() } ── */
  function tmKirjLiima(env) {
    var W = env.win, D = env.doc, S, last = { lahde: 'muistettu' };
    function uusi() { return { tunnus: '', syote: '', kesken: false, virhe: false }; }
    S = uusi();
    function el(id) { return D && D.getElementById ? D.getElementById(id) : null; }
    function ctx() {
      var linkki = env.linkki(), muistettu = tmKirjPuhdista(env.muistettu()), lahde = linkki ? 'linkki' : (S.tunnus ? 'syotetty' : 'muistettu'), tunnus = S.tunnus || muistettu;
      return { t: env.t, kieli: env.kieli(), vaihe: (linkki || tunnus) ? 'pin' : 'tunnus', lahde: lahde, tunnus: tmKirjNayta(tunnus), syote: S.syote, pin: Math.min(String(env.getPin() || '').length, PIN_PITUUS), muistettu: !!muistettu, virhe: S.virhe, linkki: !!linkki };
    }
    function html() { var c = ctx(); last.lahde = c.lahde; S.kesken = false; return tmKirjHTML(c); }
    function pisteet() { var e = el('kirjPisteet'); if (!e) return; var n = Math.min(String(env.getPin() || '').length, PIN_PITUUS), s = ''; for (var i = 0; i < PIN_PITUUS; i++) s += '<span' + (i < n ? ' class="on"' : '') + '></span>'; e.innerHTML = s; e.setAttribute('data-v', S.virhe ? '1' : '0'); e.setAttribute('aria-label', n > 0 ? _t({ t: env.t }, 'kirj_pin_annettu', { n: n }) : _t({ t: env.t }, 'kirj_pin_tyhja')); }
    function tyhjennaVirhe() { var e = el('pinVirhe'); if (e) e.textContent = ''; S.virhe = false; }
    var A = {
      num: function (d) {
        var p = String(env.getPin() || ''); if (p.length >= PIN_PITUUS || S.kesken || !/^[0-9]$/.test(String(d))) return;   // kaksoisnapautus viimeisellä numerolla ei tee toista kutsua
        tyhjennaVirhe(); p += String(d); env.setPin(p); pisteet();
        if (p.length === PIN_PITUUS) { S.kesken = true; W.setTimeout(function () { S.kesken = false; }, 35000); W.setTimeout(function () { env.kirjaudu(p); }, 280); }
      },
      poista: function () { var p = String(env.getPin() || ''); if (S.kesken || !p) return; tyhjennaVirhe(); env.setPin(p.slice(0, -1)); pisteet(); },
      syote: function (v) { S.syote = String(v == null ? '' : v); },
      jatka: function () {
        var i = el('kirjTunnus'), v = tmKirjPuhdista(i ? i.value : S.syote); S.syote = i ? i.value : S.syote;
        if (!v) { var e = el('kirjTunnusVirhe'); if (e) e.textContent = _t({ t: env.t }, 'kirjoita_ensin_palloid'); if (i && i.focus) i.focus(); return; }
        S.tunnus = v; env.setPin(''); env.draw(); var o = el('kirjPinOtsikko'); if (o && o.focus) o.focus();   // fokus PIN-alueelle (ruudunlukija)
      },
      vaihda: function () { S.tunnus = ''; S.syote = ''; try { env.poistaMuistettu(); } catch (e) { /* ei kriittinen */ } env.setPin(''); env.draw(); var i = el('kirjTunnus'); if (i && i.focus) i.focus(); },
      ohje: function (nappi, id) { var o = el(id); if (!o) return; var auki = o.hasAttribute('hidden'); if (auki) o.removeAttribute('hidden'); else o.setAttribute('hidden', ''); if (nappi && nappi.setAttribute) nappi.setAttribute('aria-expanded', auki ? 'true' : 'false'); },
      /* Näppäimistö auki: otsikkoalue supistuu kentän aktivoituessa. EI palauteta blurissa: Jatka-napin painallus blurraisi kentän ja asettelun hyppy veisi napin sormen alta (click ei laukeaisi). Palautuu uudelleenpiirrossa. */
      fokus: function (paalla) { var m = D && D.querySelector ? D.querySelector('.tmk') : null; if (!m || !paalla) return; m.setAttribute('data-kb', '1'); W.setTimeout(function () { var i = el('kirjTunnus'); if (i && i.scrollIntoView) i.scrollIntoView({ block: 'center' }); }, 250); },
      /* _pinVirhe-koukku: palvelimen/sivun virhe uuteen ulkoasuun. true = käsitelty. */
      virhe: function (e, teksti) {
        if (!e || !e.getAttribute || e.getAttribute('data-kirj') !== 'virhe') return false;
        var vaara = _t({ t: env.t }, 'tunnus_tai_pin_on_vaarin'), o, a = '';
        if (teksti === vaara) { if (last.lahde === 'syotetty') { o = vaara; a = _t({ t: env.t }, 'kirj_tarkista_palloid'); } else { o = _t({ t: env.t }, 'kirj_vaara_pin'); a = _t({ t: env.t }, 'kirj_vaara_ohje'); } } else o = teksti;
        e.innerHTML = '<span style="color:var(--amber);font-weight:600">' + _esc(o) + '</span>' + (a ? ' ' + _esc(a) : ''); S.virhe = true; S.kesken = false; pisteet(); return true;
      }
    };
    W._p7KirjA = A;
    return { html: html, A: A, nollaa: function () { S = uusi(); }, tila: function () { return { tunnus: S.tunnus, syote: S.syote }; } };
  }

  var API = { OLETUS: OLETUS, MERKKI: MERKKI, PARAM: PARAM, tmKirjKaytossa: tmKirjKaytossa, tmKirjMerkki: tmKirjMerkki, tmKirjMerkkiLS: tmKirjMerkkiLS, tmKirjAlkuKieli: tmKirjAlkuKieli, tmKirjPuhdista: tmKirjPuhdista, tmKirjNayta: tmKirjNayta, tmKirjHTML: tmKirjHTML, tmKirjLiima: tmKirjLiima };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TM_KIRJAUDU = API;
})(typeof window !== 'undefined' ? window : this);
