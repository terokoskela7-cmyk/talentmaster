/* ════════════════════════════════════════════════════════════════════════
   tm_istunto.js — henkilökunnan sovellusten ISTUNTOTURVA (Seura, Admin, Master, VP, Valmennusapuri, Excel-tuonnit).
   Ongelma: kaikki henkilökunnan sovellukset jakavat yhden Firebase Auth -istunnon (oletusappi, LOCAL). Toisen tunnuksen kirjautuminen toisessa välilehdessä korvaa istunnon KAIKISSA välilehdissä;
   väärää roolia näkevä sovellus kutsui automaattisesti signOut() → katkaisi myös muiden välilehtien istunnon ja kesken jääneet kirjoitukset kaatuivat (KPV-rosterituonti 7.10.: 12/125, sitten permission-denied).
   Nyt: väärä rooli → VIESTI + "Kirjaudu ulos" -nappi (käyttäjä päättää), ei automaattista signOut():ia; jatkotoiminnot estetty. Tuonnit pysähtyvät ensimmäiseen istuntovirheeseen.
   · tmOnIstuntoVirhe(e)                → true kun virhe on permission-denied / unauthenticated (myös functions/-, firestore/-, auth/-etuliitteillä) tai "Missing or insufficient permissions"
   · tmIstuntoKoodi(e)                  → 'permission-denied' | 'unauthenticated' | muu koodi | 'tuntematon'
   · tmVaaraRooliHTML(teksti, opts)     → viesti + nappi. opts: { ulosFn:'kirjauduUlos()', nappi:'Kirjaudu ulos' }  (kaikki escapataan; ulosFn on sivun oma vakio, ei käyttäjän syötettä)
   · tmTuontiSeis(auth, e)              → null (jatka) | { syy:'ei_kirjautunut'|'permission-denied'|'unauthenticated' }  — kutsutaan jokaisella rivillä: currentUser null tai e = viimeisin virhe
   · tmTuontiYhteenveto(tuotu, yht, seis, opts) → "Tuonti pysäytetty: tuotiin 12 / 125 pelaajaa. Syy: …"
   · tmKirjauduUlos(auth) · tmIstuntoVanha(user) · tmIstuntoTarkista(auth,user) · tmIstuntoVartija(auth) — uloskirjaus pysyy voimassa kaikissa välilehdissä (auth_time-merkki tm_uloskirjattu, vaihe 2)
   PURE (DOMia ei, paitsi tmIstuntoVartija). Dual-export: module.exports || window.TM_ISTUNTO.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var KOODI = /^(?:functions\/|firestore\/|auth\/)?(permission-denied|unauthenticated)$/;
  function _esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function tmIstuntoKoodi(e) {
    var c = e && typeof e.code === 'string' ? e.code : '', m = KOODI.exec(c);
    if (m) return m[1];
    if (/missing or insufficient permissions/i.test(String(e && e.message || ''))) return 'permission-denied';
    c = c.replace(/^(functions|firestore|auth|storage)\//, '').toLowerCase().replace(/[^a-z0-9\-_\/]/g, '').slice(0, 40);
    return c || 'tuntematon';
  }
  function tmOnIstuntoVirhe(e) { var k = tmIstuntoKoodi(e); return k === 'permission-denied' || k === 'unauthenticated'; }
  function tmVaaraRooliHTML(teksti, opts) {
    opts = opts || {};
    return '<span data-tm-vaara-rooli>' + _esc(teksti) + '</span> <button type="button" data-tm-kirjaudu-ulos onclick="' + _esc(opts.ulosFn || 'kirjauduUlos()') + '" style="margin-left:6px;padding:4px 12px;border-radius:6px;border:.5px solid currentColor;background:transparent;color:inherit;font-size:12px;cursor:pointer">' + _esc(opts.nappi || 'Kirjaudu ulos') + '</button>';
  }
  function tmTuontiSeis(auth, e) {
    if (!auth || !auth.currentUser) return { syy: 'ei_kirjautunut' };
    if (e && tmOnIstuntoVirhe(e)) return { syy: tmIstuntoKoodi(e) };
    return null;
  }
  function tmTuontiYhteenveto(tuotu, yht, seis, opts) {
    opts = opts || {}; var syyt = { ei_kirjautunut: 'istunto päättyi (ei kirjautunutta käyttäjää)', 'permission-denied': 'ei oikeutta (permission-denied) — istunto on voinut vaihtua toisessa välilehdessä', unauthenticated: 'istunto vanheni tai vaihtui (unauthenticated)' };
    var rivit = (opts.yksikko || 'pelaajaa');
    if (!seis) return 'Tuotiin ' + tuotu + ' / ' + yht + ' ' + rivit + '.';
    return 'Tuonti pysäytetty: tuotiin ' + tuotu + ' / ' + yht + ' ' + rivit + '. Syy: ' + (syyt[seis.syy] || seis.syy) + '. Kirjaudu uudelleen ja aja tuonti uudelleen — jo tuodut ohitetaan.';
  }
  /* KÄYTTÄJÄN VAIHTO SAMASSA VÄLILEHDESSÄ (14.11.2026): SA ulos → VP sisään ilman latausta jätti edellisen käyttäjän tilan (superAdmin, rooli, seuraId, onSnapshot-kuuntelijat, välimuistit) muistiin → VP näki SA:n seuravalitsimen.
     Varmin korjaus = lataa sivu uudelleen kun kirjautunut uid vaihtuu (ei yritetä nollata kaikkea tilaa käsin). Kutsu onAuthStateChanged-callbackin ALUSSA kun käyttäjä on kirjautunut (ei anonyymi): jos true → älä jatka, sivu latautuu.
     Ensimmäinen uid sivulatauksella vain muistetaan; samalla uid:llä uudelleenkirjautuminen ei lataa; uloskirjautuminen (null) ei kutsu tätä → muistettu uid säilyy ja vertailu tehdään seuraavaa sisäänkirjautujaa vastaan. Lataus ei silmukkaa: uusi lataus alkaa tyhjällä muistilla.
     opts.lataaUudelleen = testattava korvike location.reload():lle. */
  var _nahtyUid = null;
  function tmKayttajaVaihtui(uid, opts) {
    if (!uid) return false;
    var vaihtui = !!_nahtyUid && _nahtyUid !== uid;
    _nahtyUid = uid;
    if (vaihtui) { try { ((opts && opts.lataaUudelleen) || function () { root.location.reload(); })(); } catch (e) { /* ei DOMia (testi) */ } }
    return vaihtui;
  }
  function _tmNollaaKayttajaMuisti() { _nahtyUid = null; }

  /* ULOSKIRJAUS PYSYY VOIMASSA KAIKISSA VÄLILEHDISSÄ (vaihe 2, docs/ULOSKIRJAUS_KISA.md): henkilökunnan sovellukset jakavat yhden [DEFAULT]-istunnon. Toisen välilehden kesken oleva tokenin uusinta voi kirjoittaa uloskirjatun käyttäjän takaisin.
     SÄÄNTÖ: uloskirjaus kirjoittaa localStorageen tm_uloskirjattu = { at: <päättyneen istunnon auth_time (s)>, id: <satunnainen> }. Istunto on VANHA, kun sen auth_time <= merkki.at → signOut(). Merkkiä ei tyhjennetä: uuden kirjautumisen auth_time on aina suurempi (myös eri käyttäjällä).
     auth_time tulee palvelimen myöntämästä ID-tokenista (pysyy samana uusinnoissa, muuttuu vain uudessa kirjautumisessa) → laitteen kellolla ei ole väliä. EI lastSignInTimea (voi päivittyä toisella laitteella). Merkissä ei uid:tä eikä sähköpostia.
     Virhe tai puuttuva tieto → EI uloskirjausta (ei virheellisiä uloskirjauksia). */
  var MERKKI = 'tm_uloskirjattu';
  function _b64j(x) { try { x = String(x).replace(/-/g, '+').replace(/_/g, '/'); while (x.length % 4) x += '='; var b = typeof atob === 'function' ? atob(x) : Buffer.from(x, 'base64').toString('binary'); return JSON.parse(decodeURIComponent(Array.prototype.map.call(b, function (c) { return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2); }).join(''))); } catch (e) { return null; } }
  function _authAika(tok) { var o = typeof tok === 'string' ? _b64j(tok.split('.')[1] || '') : null, t = o && Number(o.auth_time); return t > 0 && isFinite(t) ? t : null; }
  /* paikallinen, synkroninen luku jo olevasta tokenista (ei verkkoa, ei uusintaa): compat- ja modulaarinen käyttäjä */
  function tmAuthAika(user) {
    try {
      if (!user) return null;
      var tm = user.stsTokenManager || (user._delegate && user._delegate.stsTokenManager) || (typeof user.toJSON === 'function' && (user.toJSON() || {}).stsTokenManager) || null;
      return _authAika(tm && (tm.accessToken || tm.access_token));
    } catch (e) { return null; }
  }
  function _lue() { try { var m = JSON.parse(root.localStorage.getItem(MERKKI)); return m && typeof m.at === 'number' ? m : null; } catch (e) { return null; } }
  function _kirjoita(at) {
    try { var vanha = _lue(); if (vanha && vanha.at > at) at = vanha.at; root.localStorage.setItem(MERKKI, JSON.stringify({ at: at, id: Math.random().toString(36).slice(2) + Date.now().toString(36) })); return true; } catch (e) { return false; }
  }
  function tmIstuntoVanha(user) {
    try { var m = _lue(); if (!m || !user) return false; var t = tmAuthAika(user); return t != null && t <= m.at; } catch (e) { return false; }
  }
  /* kutsutaan jokaisen onAuthStateChanged-käsittelijän ALUSSA: true → istunto vanha, signOut tehty, käsittelijä palaa heti (ei datahakuja, ei näyttöä) */
  function tmIstuntoTarkista(auth, user) {
    if (!tmIstuntoVanha(user)) return false;
    try { Promise.resolve(auth.signOut()).catch(function () {}); } catch (e) { /* ei vaikutusta */ }
    return true;
  }
  /* uloskirjaus: auth_time paikallisesta tokenista → merkki → signOut(). Oman kesken olevan uusinnan ei odoteta. Tieto puuttuu tai localStorage heittää → uloskirjaus kuten ennen. Palauttaa signOut-lupauksen. */
  function tmKirjauduUlos(auth) {
    try { var t = tmAuthAika(auth && auth.currentUser); if (t != null) _kirjoita(t); } catch (e) { /* jatka uloskirjaukseen */ }
    return auth.signOut();
  }
  function tmIstuntoVartija(auth) {
    function tark() { try { tmIstuntoTarkista(auth, auth.currentUser); } catch (e) { /* ei vaikutusta */ } }
    var d = root.document, ok = [];
    function on(o, n, f) { try { o.addEventListener(n, f); ok.push([o, n, f]); } catch (e) { /* ei DOMia */ } }
    if (root.addEventListener) {
      on(root, 'storage', function (e) { if (!e || e.key === MERKKI || e.key === null) tark(); });
      on(root, 'pageshow', tark);
    }
    if (d && d.addEventListener) on(d, 'visibilitychange', function () { if (d.visibilityState !== 'hidden') tark(); });
    tark();
    return function () { ok.forEach(function (x) { try { x[0].removeEventListener(x[1], x[2]); } catch (e) { /* */ } }); };
  }
  var API = { tmAuthAika: tmAuthAika, tmIstuntoVanha: tmIstuntoVanha, tmIstuntoTarkista: tmIstuntoTarkista, tmKirjauduUlos: tmKirjauduUlos, tmIstuntoVartija: tmIstuntoVartija,  tmKayttajaVaihtui: tmKayttajaVaihtui, _tmNollaaKayttajaMuisti: _tmNollaaKayttajaMuisti, tmIstuntoKoodi: tmIstuntoKoodi, tmOnIstuntoVirhe: tmOnIstuntoVirhe, tmVaaraRooliHTML: tmVaaraRooliHTML, tmTuontiSeis: tmTuontiSeis, tmTuontiYhteenveto: tmTuontiYhteenveto };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TM_ISTUNTO = API;
})(typeof window !== 'undefined' ? window : this);
