/* tm_master_alusta.js — Masterin Firebase-alustus modulaarisen SDK:n päälle (M2m; docs/VAIHE0_MASTER_M2_PAATOSMUISTIO.md §2–§4). Ei tallenna globaaleja paitsi window.firebase-shimmin; pääskripti saa { auth, db } paluuarvona.
   tmMasterAlusta(cfg, opts?) — kutsutaan pääskriptin _mAlustaFirebase():sta kun window.__tmFbSdk (lib/tm_master_sdk.js) ja window.TM_FIRESTORE_KAARE ovat valmiit.
     1. initializeApp(cfg) ILMAN nimeä = [DEFAULT] → sama istuntoavain (firebase:authUser:<apiKey>:[DEFAULT]) kuin compat-sovelluksilla (VP, Seura, Admin) samalla originilla.
     2. tmAppCheckAktivoiMod ENNEN Auth/Firestore/Functions (§38).  3. initializeAuth ILMAN popupRedirectResolveria (ei gapia käynnistyksessä), persistenssi = compatin oletusjärjestys.
     4. Firestore + Functions (europe-west1) + laiska Storage kääreiden läpi; window.firebase = tmCompatShimmi → kutsupaikat ja libit ennallaan.
   Google: JAETTU resolveri (tmMasterJaettuResolveri: yksi instanssi) annetaan VAIN popup/redirect-kutsulle (auth-kääre opts.resolveri) ja esilämmitykselle tmMasterEsilammita (login-ruutu: gapi+iframe taustalla, redirect-paluu käsitellään, lippu pois).
   Dual-export: module.exports || window.TM_MASTER_ALUSTA. */
(function (root) {
  'use strict';
  /* YKSI jaettu resolveri-instanssi: SDK:n _getInstance(luokka) pitää OMAN välimuisti-instanssinsa luokkaa kohti, ja eventManagers/iframes ovat instanssikohtaisia → `new R()` (esilämmitys) ≠ popupin käyttämä instanssi → klikkauksessa __/auth/iframe avattaisiin uudelleen ennen window.openia (iOS Safari: käyttäjäele vanhenee).
     Aliluokka palauttaa aina saman instanssin (konstruktori palauttaa jaetun olion); se annetaan KAIKILLE kutsuille (esilämmitys, popup, redirect, getRedirectResult) → _getInstance(JaettuResolveri) = sama olio. Aliluokka tarvitaan, koska _getInstance varmistaa instanceof-ehdon.
     HUOM SDK-version noston yhteydessä: nojaa sisäisiin _getInstance/_initialize-API:hin (vendor 10.12.0) → tarkista tests/master_m2_modulaarinen_selain.test.js (e). */
  var _jaetut = [];
  function tmMasterJaettuResolveri(X) {
    var R = X && X.browserPopupRedirectResolver;
    if (typeof R !== 'function') return R;
    for (var i = 0; i < _jaetut.length; i++) if (_jaetut[i].R === R) return _jaetut[i].S;
    var jaettu = null;
    var S = class JaettuResolveri extends R { constructor() { super(); if (jaettu) return jaettu; jaettu = this; } };
    _jaetut.push({ R: R, S: S });
    return S;
  }
  function tmMasterAlusta(cfg, opts) {
    var o = opts || {}, w = o.win || root, X = o.sdk || w.__tmFbSdk, K = o.kaare || w.TM_FIRESTORE_KAARE;
    if (!X || !K) throw new Error('firebase sdk missing');
    var app = X.initializeApp(cfg);
    (o.appCheck || w.tmAppCheckAktivoiMod)(X, app);
    var auth = K.tmAuthKaare(X, X.initializeAuth(app, { persistence: X.persistence }), { resolveri: tmMasterJaettuResolveri(X) });
    var fsa = K.tmFirestoreKaare(X.firestore, X.firestore.getFirestore(app));
    var shimmi = K.tmCompatShimmi({ GoogleAuthProvider: X.GoogleAuthProvider, auth: auth, kaare: fsa, funktiot: K.tmFunktiotKaare(X, app), storage: K.tmStorageKaare(app, o.storage) });
    shimmi.apps = [app];   // compat-yhteensopivuus: kuorma-/mittaustyökalut odottavat firebase.apps.length > 0 (scripts/kuorma/mittaa_sivut.js)
    w.firebase = shimmi;
    return { auth: auth, db: fsa.db, firebase: shimmi };
  }
  // Login-ruutu (_naytaLogin): esilämmitä resolveri taustalla (gapi valmiiksi ennen klikkausta → popup ei vanhene) ja käsittele redirect-paluu. Kerran per sivulataus. Virhe ei kaada: palautus { virhe }.
  var _lammin = null;
  function tmMasterEsilammita(auth, opts) {
    var o = opts || {}, w = o.win || root, K = o.kaare || w.TM_FIRESTORE_KAARE, X = o.sdk || w.__tmFbSdk;
    if (_lammin || !K || !X || !auth) return _lammin || Promise.resolve({ ohitettu: true });
    /* getRedirectResult(resolveri) EI alusta resolveria ilman odottavaa redirectiä (SDK: _getAndClearPendingRedirectStatus → null ennen _initialize:a) → gapi + __/auth/iframe ladataan oikeasti vasta _initialize:lla. Esilämmitys = resolverin _initialize taustalla (virhe ei kaada: popup alustaa itse). */
    try { var R = tmMasterJaettuResolveri(X), raaka = auth._auth || auth; if (R && raaka) { var inst = typeof R === 'function' ? new R() : R; if (inst && typeof inst._initialize === 'function') Promise.resolve(inst._initialize(raaka)).catch(function () { /* popup alustaa uudelleen */ }); } } catch (e) { /* ei esilämmitystä; popup toimii silti */ }
    _lammin = K.tmRedirectPaluu(auth, tmMasterJaettuResolveri(X), o.storage).then(function (r) { return r; }, function (e) {
      try { console.warn('[Master] redirect-paluu / esilämmitys epäonnistui:', e && (e.code || e.message)); } catch (x) {}
      return { virhe: e };
    });
    return _lammin;
  }
  // onAuthStateChanged(null): normaalisti login heti (esilämmitys käynnistyy _naytaLogin:ssa). Redirect-paluussa (lippu) odotetaan paluun tulosta → ei login-ruudun välähdystä; onnistunut paluu → auth-kuuntelija saa käyttäjän.
  function tmMasterKirjautumaton(auth, naytaLogin, opts) {
    if (!tmMasterRedirectKesken(opts)) { naytaLogin(); return Promise.resolve(); }
    return tmMasterEsilammita(auth, opts).then(function (r) { if (!(r && r.tulos && r.tulos.user)) naytaLogin(); });
  }
  // Google-redirect: lippu ENNEN siirtymää (paluussa odotustila, ei login-välähdystä). Palauttaa true jos paluu on kesken.
  function tmMasterRedirectKesken(opts) { var o = opts || {}, K = o.kaare || root.TM_FIRESTORE_KAARE; return !!(K && K.tmGoogleRedirect(o.storage).kesken()); }
  function tmMasterRedirectAseta(opts) { var o = opts || {}, K = o.kaare || root.TM_FIRESTORE_KAARE; if (K) K.tmGoogleRedirect(o.storage).aseta(); }
  function _nollaaEsilammitys() { _lammin = null; }
  var API = { tmMasterAlusta: tmMasterAlusta, tmMasterEsilammita: tmMasterEsilammita, tmMasterRedirectKesken: tmMasterRedirectKesken, tmMasterRedirectAseta: tmMasterRedirectAseta, tmMasterKirjautumaton: tmMasterKirjautumaton, _nollaaEsilammitys: _nollaaEsilammitys, tmMasterJaettuResolveri: tmMasterJaettuResolveri };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.TM_MASTER_ALUSTA = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
