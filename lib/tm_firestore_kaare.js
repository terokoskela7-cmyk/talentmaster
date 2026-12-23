/* ════════════════════════════════════════════════════════════════════════
   tm_firestore_kaare.js — compat-muotoinen kääre modulaarisen Firebase-SDK:n päälle (M1, CODE_BRIEF_PELAAJA_B2_M2_TUOTANTOON).
   Miksi: Pelaaja_v7 + libit kutsuvat compat-API:a (db.collection().doc().get() …). Modulaarinen Auth ilman popupRedirectResolveria
   (ei gapia) vaatii modulaarisen Firestoren (compat-Firestore ei toimi modulaarisen Authin kanssa, docs/VAIHE0_PELAAJA_MODULAARINEN_AUTH.md §8.1).
   Tämä kääre pitää kutsupaikat ja libit ennallaan. M1: Pelaaja. M1m (Master M2-esityö, 16.12.2026): collectionGroup, runTransaction, startAfter, Storage, Auth-laajennus,
   tmCompatShimmi — EI kytketty Masteriin (kytkentä M2m:ssä); Pelaajan pinta ennallaan (vain lisäyksiä).

   KÄYTTÖ:  var k = TM_FIRESTORE_KAARE.tmFirestoreKaare(sdk, firestoreInstanssi)  → { db, FieldValue, Timestamp, FieldPath }
            var f = TM_FIRESTORE_KAARE.tmFunktiotKaare(sdk, app)                 → { functions(region).httpsCallable(nimi, opts) }
     sdk = modulaarisen SDK:n funktiot (firebase-firestore.js / firebase-functions.js -moduulien exportit; testissä tynkä).
   TUETTU PINTA (tarkoituksella suppea; kaikki muu → TypeError "… is not a function", EI hiljaista undefinediä):
     db.collection(polku) · db.doc(polku) · db.collectionGroup(id) · db.batch() · db.runTransaction(fn) (tx: get set update delete) ·
     CollectionRef/Query: doc(id?) add get({source}) where orderBy limit startAfter(kääre-snap | raakadokumentti | arvot) onSnapshot id path parent
     DocRef: collection set(data,{merge|mergeFields}) update(obj | kenttä,arvo,…) delete get({source}) onSnapshot id path parent
     DocSnapshot: exists(OMINAISUUS, kuten compat) id ref data() get(kenttä) metadata _snap(modulaarinen snapshot, startAfter)
     QuerySnapshot: docs size empty forEach metadata
     WriteBatch: set update delete commit · FieldValue: serverTimestamp arrayUnion arrayRemove increment delete · Timestamp · FieldPath (+ documentId())
   HAVAINNOINTIKOUKKU (yksi, kaikille työkaluille): window.__tmFsKoukut = [kuuntelija, …] (taulukko; työkalu lisää itse, myös ennen tämän tiedoston latausta).
     Ei kuuntelijoita → ei vaikutusta (tuotanto; yksi taulukkotarkistus per kutsu). kuuntelija(ev), ev = { id, vaihe, tyyppi, polku, dokumentti, t, ref, args, … }:
       tyyppi: get | getDocs | onSnapshot | set | update | delete | add | batch.set | batch.update | batch.delete | batch.commit | transaction (yksi tapahtuma koko transaktiolle; alussa heitto estää; uudelleenyritykset eivät tuota uusia)
       vaihe : alku (kutsuhetki; KIRJOITUKSEN alussa kuuntelijan heitto ESTÄÄ kirjoituksen → kutsu hylätään Promise.reject(heitetty virhe); lukujen alussa heitto ohitetaan)
               loppu (get/kirjoitus valmis, onSnapshot: 1. snapshot) · paivitys (onSnapshot: myöhemmät snapshotit) · virhe (operaatio/kuuntelija epäonnistui; ev.virhe)
               peruttu (onSnapshot perutaan ennen 1. snapshotia) · alustus (tmFirestoreKaare() kutsuttu; tyyppi 'kaare')
       t = performance.now() ms · polku = dokumentin/kokoelman polku (add: kokoelma + '/*'; kysely: kokoelman polku; collectionGroup: 'cg:<nimi>')
       args = kutsun argumentit sellaisenaan (set(data, opts) → [data, opts]; update(...) → argumentit; batch.* → ilman ref:iä) · ref = modulaarinen ref
       loppu/paivitys: n = luettujen dokumenttien määrä (get 1 · getDocs size · onSnapshot docChanges · onSnapshot-dokumentti 1), docs = nämä dokumentit (kääre-snapshotit), valimuistista = onSnapshot fromCache.
     TÄYDENNYKSET (M1m): tmStorageKaare(app, opts) → storage() → { ref(p) → { put(blob, meta) · getDownloadURL() · delete() } } — SDK ladataan import()illa vasta ensimmäisessä kutsussa (opts.lataa korvaa latauksen testissä);
       latausvirhe → Error(code 'tm/storage-lataus'), ei hiljaista epäonnistumista (kutsuja näyttää toimintaohje-toastin), seuraava kutsu yrittää uudelleen.
       tmAuthKaare(sdk, auth, opts?) + sendPasswordResetEmail · signInWithPopup(provider, resolveri?) · signInWithRedirect(provider, resolveri?) · getRedirectResult(resolveri?) (resolveri PARAMETRINA tai opts.resolveri; ei käynnistysresolveria) ·
       tmGoogleRedirect(storage?) → { aseta, kesken, tyhjenna } (sessionStorage.tm_google_redirect) · tmRedirectPaluu(authKaare, resolveri, storage?) → Promise<{ palasi, tulos }> (esilämmitys + paluun käsittely, lippu pois aina) ·
       tmCompatShimmi(osat) → window.firebase-yhteensopiva pinta (auth() + .GoogleAuthProvider, app().functions(region), firestore() + .FieldValue/.Timestamp/.FieldPath, storage()). EI asenneta mihinkään sivulle.
     window.__tmFsKaareAlustettu = true heti kun kääre on rakennettu (työkalu, joka rekisteröityy myöhään, tietää että koukku on käytössä).
   Dual-export: module.exports || window.TM_FIRESTORE_KAARE.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  function _pura(r) { return r && r._ref ? r._ref : r; }   // kääre → modulaarinen ref
  function _lahde(sdk, opts, doc) {   // compat get({source:'cache'|'server'})
    var s = opts && opts.source;
    if (s === 'cache') return doc ? sdk.getDocFromCache : sdk.getDocsFromCache;
    if (s === 'server') return doc ? sdk.getDocFromServer : sdk.getDocsFromServer;
    return doc ? sdk.getDoc : sdk.getDocs;
  }
  /* ── Havainnointikoukku (ks. otsikko). Ilman kuuntelijoita jokainen polku palaa heti ilman ylimääräistä työtä. ── */
  var _seq = 0;
  function _koukut() { var k = root && root.__tmFsKoukut; return k && k.length ? k : null; }
  function _nyt() { try { return root.performance.now(); } catch (e) { return Date.now(); } }
  function _polku(r) {
    try {
      if (r && r.path) return String(r.path);
      var q = r && r._query;
      if (q) { if (q.collectionGroup) return 'cg:' + q.collectionGroup; var p = q.path; return p && p.canonicalString ? p.canonicalString() : String(p); }
    } catch (e) { /* tuntematon polku → '' */ }
    return '';
  }
  /* Ilmoita kaikille kuuntelijoille. estaa=true: ensimmäinen heitto palautetaan kutsujalle (kirjoituksen esto), muuten heitot nielaistaan (havainnointi ei saa kaataa sovellusta). */
  function _ilmoita(ev, estaa) {
    var k = _koukut(), virhe = null; if (!k) return null;
    ev.t = _nyt();
    k = k.slice();
    for (var i = 0; i < k.length; i++) { try { k[i](ev); } catch (e) { if (estaa && !virhe) virhe = e; } }
    return virhe;
  }
  function _ev(tyyppi, ref, args, polku, dokumentti) {
    return { id: ++_seq, vaihe: 'alku', tyyppi: tyyppi, polku: polku !== undefined ? polku : _polku(ref), dokumentti: !!dokumentti, ref: ref, args: args || [], t: 0 };
  }
  function _loppuEv(ev, vaihe, lisa) { var e = { id: ev.id, vaihe: vaihe, tyyppi: ev.tyyppi, polku: ev.polku, dokumentti: ev.dokumentti, ref: ev.ref, args: ev.args, alku: ev.t, t: 0 }; for (var k in lisa) e[k] = lisa[k]; return e; }
  // Kirjoitus: alku-ilmoitus (voi estää) → toteutus → loppu/virhe. toteuta() palauttaa lupauksen.
  function _kirjoitus(tyyppi, ref, args, polku, toteuta) {
    if (!_koukut()) return toteuta();
    var ev = _ev(tyyppi, ref, args, polku, tyyppi !== 'add'), esto = _ilmoita(ev, true);
    if (esto) { _ilmoita(_loppuEv(ev, 'virhe', { virhe: esto, estetty: true })); return Promise.reject(esto); }
    var p; try { p = toteuta(); } catch (e) { _ilmoita(_loppuEv(ev, 'virhe', { virhe: e })); throw e; }
    return p.then(function (r) { _ilmoita(_loppuEv(ev, 'loppu', {})); return r; }, function (e) { _ilmoita(_loppuEv(ev, 'virhe', { virhe: e })); throw e; });
  }
  function _fn(f, nimi) { if (typeof f !== 'function') throw new Error('TM_FIRESTORE_KAARE: SDK:sta puuttuu ' + nimi); return f; }

  function tmFirestoreKaare(sdk, fs) {
    var kaareDoc, kaareKok, kaareKysely, kaareSnap, kaareKyselySnap;
    if (root) root.__tmFsKaareAlustettu = true;
    _ilmoita({ id: ++_seq, vaihe: 'alustus', tyyppi: 'kaare', polku: '', dokumentti: false, args: [], t: 0 });

    kaareSnap = function (s) {
      return {
        id: s.id, exists: s.exists(), metadata: s.metadata, _snap: s,   // compat: exists on OMINAISUUS (modulaarinen: metodi); _snap = startAfter-kursori
        ref: kaareDoc(s.ref),
        data: function () { return s.data(); },
        get: function (k) { return s.get(k); }
      };
    };
    kaareKyselySnap = function (s) {
      var docs = s.docs.map(kaareSnap);
      return { docs: docs, size: s.size, empty: s.empty, metadata: s.metadata, forEach: function (cb, th) { docs.forEach(cb, th); } };
    };
    // onSnapshot(next, err) | (opts, next, err) | ({next, error})
    function _kuuntele(ref, kaare, args, omaRef) {
      var a = Array.prototype.slice.call(args), opts = {}, next, error;
      if (typeof a[0] === 'function') { next = a[0]; error = a[1]; }
      else if (a[0] && typeof a[0].next === 'function') { next = a[0].next.bind(a[0]); error = a[0].error && a[0].error.bind(a[0]); }
      else { opts = a[0] || {}; next = a[1]; error = a[2]; }
      if (!_koukut()) return sdk.onSnapshot(ref, opts, function (s) { next(kaare(s)); }, error);
      var onDoc = kaare === kaareSnap, ev = _ev('onSnapshot', ref, a, undefined, onDoc), ensin = true;
      _ilmoita(ev);
      function tulos(s) {
        var vaihe = ensin ? 'loppu' : 'paivitys', docs = [], n = 0; ensin = false;
        try {
          if (onDoc) { n = 1; if (s.exists()) docs = [kaareSnap(s)]; }
          else { var m = typeof s.docChanges === 'function' ? s.docChanges() : []; n = m.length; docs = m.map(function (c) { return kaareSnap(c.doc); }); }
        } catch (e) { /* havainnointi ei kaada */ }
        _ilmoita(_loppuEv(ev, vaihe, { n: n, docs: docs, valimuistista: !!(s && s.metadata && s.metadata.fromCache) }));
      }
      var uns = sdk.onSnapshot(ref, opts, function (s) { tulos(s); next(kaare(s)); }, function (e) {
        if (ensin) { ensin = false; _ilmoita(_loppuEv(ev, 'virhe', { virhe: e })); }
        if (error) return error.apply(this, arguments);
      });
      if (typeof uns !== 'function') return uns;
      return function () { if (ensin) { ensin = false; _ilmoita(_loppuEv(ev, 'peruttu', {})); } return uns.apply(this, arguments); };
    }
    function _hae(ref, opts, onDoc) {
      var f = _lahde(sdk, opts, onDoc), p = _fn(f, onDoc ? 'getDoc' : 'getDocs')(ref);
      if (!_koukut()) return p.then(onDoc ? kaareSnap : kaareKyselySnap);
      var ev = _ev(onDoc ? 'get' : 'getDocs', ref, [opts], undefined, onDoc); _ilmoita(ev);
      return p.then(function (s) {
        var r = (onDoc ? kaareSnap : kaareKyselySnap)(s);
        _ilmoita(_loppuEv(ev, 'loppu', { n: onDoc ? 1 : s.size, docs: onDoc ? (r.exists ? [r] : []) : r.docs }));
        return r;
      }, function (e) { _ilmoita(_loppuEv(ev, 'virhe', { virhe: e })); throw e; });
    }

    kaareDoc = function (ref) {
      return {
        _ref: ref, id: ref.id, path: ref.path,
        get parent() { return kaareKok(ref.parent); },
        collection: function (n) { return kaareKok(sdk.collection(ref, n)); },
        get: function (opts) { return _hae(ref, opts, true); },
        set: function (data, opts) { return _kirjoitus('set', ref, opts === undefined ? [data] : [data, opts], undefined, function () { return opts === undefined ? sdk.setDoc(ref, data) : sdk.setDoc(ref, data, opts); }); },
        update: function () { var a = Array.prototype.slice.call(arguments); return _kirjoitus('update', ref, a, undefined, function () { return sdk.updateDoc.apply(null, [ref].concat(a.map(_pura))); }); },
        delete: function () { return _kirjoitus('delete', ref, [], undefined, function () { return sdk.deleteDoc(ref); }); },
        onSnapshot: function () { return _kuuntele(ref, kaareSnap, arguments); }
      };
    };
    kaareKysely = function (q) {
      return {
        _ref: q,
        where: function (f, op, v) { return kaareKysely(sdk.query(q, sdk.where(_pura(f), op, v))); },
        orderBy: function (f, suunta) { return kaareKysely(sdk.query(q, suunta === undefined ? sdk.orderBy(_pura(f)) : sdk.orderBy(_pura(f), suunta))); },
        limit: function (n) { return kaareKysely(sdk.query(q, sdk.limit(n))); },
        startAfter: function () { var a = Array.prototype.slice.call(arguments).map(function (x) { return x && x._snap ? x._snap : x; }); return kaareKysely(sdk.query(q, _fn(sdk.startAfter, 'startAfter').apply(null, a))); },
        get: function (opts) { return _hae(q, opts, false); },
        onSnapshot: function () { return _kuuntele(q, kaareKyselySnap, arguments); }
      };
    };
    kaareKok = function (ref) {
      if (!ref) return null;
      var k = kaareKysely(ref);
      k.id = ref.id; k.path = ref.path;
      Object.defineProperty(k, 'parent', { get: function () { return ref.parent ? kaareDoc(ref.parent) : null; } });
      k.doc = function (id) { return kaareDoc(id === undefined ? sdk.doc(ref) : sdk.doc(ref, String(id))); };
      k.add = function (data) { return _kirjoitus('add', ref, [data], _polku(ref) + '/*', function () { return sdk.addDoc(ref, data); }).then(kaareDoc); };
      return k;
    };

    var db = {
      collection: function (polku) { return kaareKok(sdk.collection(fs, polku)); },
      doc: function (polku) { return kaareDoc(sdk.doc(fs, polku)); },
      collectionGroup: function (id) { return kaareKysely(_fn(sdk.collectionGroup, 'collectionGroup')(fs, id)); },   // koukku: polku 'cg:<id>'
      runTransaction: function (fn, opts) {
        var f = _fn(sdk.runTransaction, 'runTransaction');
        return _kirjoitus('transaction', null, [], 'transaction', function () {   // yksi koukkutapahtuma; fn ajetaan uudelleen SDK:n uudelleenyrityksessä (uusi tx-kääre joka kerta)
          return f(fs, function (raw) {
            var tx = {
              get: function (ref) { return raw.get(_pura(ref)).then(kaareSnap); },
              set: function (ref, data, o) { if (o === undefined) raw.set(_pura(ref), data); else raw.set(_pura(ref), data, o); return tx; },
              update: function (ref) { var a = Array.prototype.slice.call(arguments, 1); raw.update.apply(raw, [_pura(ref)].concat(a.map(_pura))); return tx; },
              delete: function (ref) { raw.delete(_pura(ref)); return tx; }
            };
            return fn(tx);
          }, opts);
        });
      },
      batch: function () {
        var b = sdk.writeBatch(fs), jono = [], api = {   // jono = koukulle: batch-kirjoitukset ilmoitetaan (ja voidaan estää) commitissa, ei kutsuhetkellä (kuten compat-vartija)
          set: function (ref, data, opts) { jono.push(['batch.set', _pura(ref), opts === undefined ? [data] : [data, opts]]); if (opts === undefined) b.set(_pura(ref), data); else b.set(_pura(ref), data, opts); return api; },
          update: function (ref) { var a = Array.prototype.slice.call(arguments, 1); jono.push(['batch.update', _pura(ref), a]); b.update.apply(b, [_pura(ref)].concat(a.map(_pura))); return api; },
          delete: function (ref) { jono.push(['batch.delete', _pura(ref), []]); b.delete(_pura(ref)); return api; },
          commit: function () {
            if (!_koukut()) return b.commit();
            var esto = null, evs = jono.map(function (j) { var e = _ev(j[0], j[1], j[2], undefined, true), x = _ilmoita(e, true); if (x && !esto) esto = x; return e; });
            return _kirjoitus('batch.commit', null, [], jono.length + ' kirjoitusta', function () { return esto ? Promise.reject(esto) : b.commit(); }).then(function (r) { evs.forEach(function (e) { _ilmoita(_loppuEv(e, 'loppu', {})); }); return r; }, function (e) { evs.forEach(function (x) { _ilmoita(_loppuEv(x, 'virhe', { virhe: e })); }); throw e; });
          }
        };
        return api;
      }
    };

    function FieldPath() { var a = Array.prototype.slice.call(arguments); return new (Function.prototype.bind.apply(sdk.FieldPath, [null].concat(a)))(); }   // new FieldPath('a','b') kuten compat
    FieldPath.documentId = function () { return sdk.documentId(); };
    var FieldValue = {
      serverTimestamp: function () { return sdk.serverTimestamp(); },
      arrayUnion: function () { return sdk.arrayUnion.apply(null, arguments); },
      arrayRemove: function () { return sdk.arrayRemove.apply(null, arguments); },
      increment: function (n) { return sdk.increment(n); },
      delete: function () { return sdk.deleteField(); }
    };
    return { db: db, FieldValue: FieldValue, Timestamp: sdk.Timestamp, FieldPath: FieldPath };
  }

  // app.functions('europe-west1').httpsCallable('nimi', opts)(data) → { data } (sama muoto kuin compat)
  function tmFunktiotKaare(sdk, app) {
    return {
      functions: function (region) {
        var f = region === undefined ? sdk.getFunctions(app) : sdk.getFunctions(app, region);
        return { httpsCallable: function (nimi, opts) { return opts === undefined ? sdk.httpsCallable(f, nimi) : sdk.httpsCallable(f, nimi, opts); } };
      }
    };
  }

  // app.auth() compat-muoto modulaarisen Authin päällä. Pelaajan kutsut + (M1m) salasanan palautus, popup/redirect (resolveri PARAMETRINA, ei käynnistysresolveria), getRedirectResult. Tuntematon kutsu = TypeError.
  function tmAuthKaare(sdk, auth, opts) {
    var _res = function (r) { return r !== undefined ? r : (opts && opts.resolveri); };
    return {
      get currentUser() { return auth.currentUser; },
      onAuthStateChanged: function (next, err, valmis) { return sdk.onAuthStateChanged(auth, next, err, valmis); },
      signInWithCustomToken: function (token) { return sdk.signInWithCustomToken(auth, token); },
      signInWithEmailAndPassword: function (email, salasana) { return sdk.signInWithEmailAndPassword(auth, email, salasana); },
      sendPasswordResetEmail: function (email, asetukset) { return asetukset === undefined ? _fn(sdk.sendPasswordResetEmail, 'sendPasswordResetEmail')(auth, email) : sdk.sendPasswordResetEmail(auth, email, asetukset); },
      signInWithPopup: function (provider, resolveri) { return _fn(sdk.signInWithPopup, 'signInWithPopup')(auth, provider, _res(resolveri)); },
      signInWithRedirect: function (provider, resolveri) { return _fn(sdk.signInWithRedirect, 'signInWithRedirect')(auth, provider, _res(resolveri)); },
      getRedirectResult: function (resolveri) { return _fn(sdk.getRedirectResult, 'getRedirectResult')(auth, _res(resolveri)); },
      signOut: function () { return sdk.signOut(auth); },
      _auth: auth
    };
  }
  // Google-redirectin lippu (muistio §2.3): ennen signInWithRedirectiä aseta(); paluussa kesken() → odotustila (ei login-ruudun välähdystä) + tmRedirectPaluu → lippu pois.
  var REDIRECT_AVAIN = 'tm_google_redirect';
  function _ss(st) { try { return st || (root && root.sessionStorage) || null; } catch (e) { return null; } }
  function tmGoogleRedirect(storage) {
    return {
      aseta: function () { try { _ss(storage).setItem(REDIRECT_AVAIN, '1'); } catch (e) { /* ei sessionStoragea → ei lippua; redirect toimii silti */ } },
      kesken: function () { try { return _ss(storage).getItem(REDIRECT_AVAIN) === '1'; } catch (e) { return false; } },
      tyhjenna: function () { try { _ss(storage).removeItem(REDIRECT_AVAIN); } catch (e) { /* ei sessionStoragea */ } }
    };
  }
  // Kutsutaan kun login-ruutu näytetään (onAuthStateChanged(null)) ja paluussa lippu päällä: alustaa resolverin (gapi valmiiksi ennen klikkausta) ja käsittelee mahdollisen redirect-paluun. Lippu pois aina.
  function tmRedirectPaluu(authKaare, resolveri, storage) {
    var l = tmGoogleRedirect(storage), palasi = l.kesken();
    return Promise.resolve().then(function () { return authKaare.getRedirectResult(resolveri); }).then(function (tulos) { l.tyhjenna(); return { palasi: palasi, tulos: tulos || null }; }, function (e) { l.tyhjenna(); e = e || new Error('redirect-paluu epäonnistui'); e.palasi = palasi; throw e; });
  }

  // Storage (laiska): SDK import()illa vasta ensimmäisessä kutsussa; latausvirhe heitetään näkyvästi (ei hiljaista), eikä virhettä välimuistiteta.
  var STORAGE_SDK = '../vendor/firebase/10.12.0/firebase-storage.js';
  function tmStorageKaare(app, opts) {
    var lataa = (opts && opts.lataa) || function () { return import(STORAGE_SDK); }, lupaus = null;
    function sdk() {
      if (!lupaus) lupaus = Promise.resolve().then(lataa).then(function (m) { if (!m || typeof m.getStorage !== 'function') throw new Error('puuttuva getStorage'); return { m: m, st: m.getStorage(app) }; }).catch(function (e) {
        lupaus = null; var v = new Error('TM_FIRESTORE_KAARE: Storage-SDK:n lataus epäonnistui (' + ((e && e.message) || e) + ')'); v.code = 'tm/storage-lataus'; v.cause = e; throw v;
      });
      return lupaus;
    }
    return function storage() {
      return {
        ref: function (polku) {
          var r = function (f) { return sdk().then(function (x) { return f(x.m, x.m.ref(x.st, polku)); }); };
          return {
            fullPath: polku,
            put: function (blob, meta) { return r(function (m, ref) { return meta === undefined ? m.uploadBytes(ref, blob) : m.uploadBytes(ref, blob, meta); }); },
            getDownloadURL: function () { return r(function (m, ref) { return m.getDownloadURL(ref); }); },
            delete: function () { return r(function (m, ref) { return m.deleteObject(ref); }); }
          };
        }
      };
    };
  }

  // window.firebase-yhteensopiva pinta (EI asenneta: M2m). osat = { sdk: { auth: {GoogleAuthProvider}, … }, kaare: tmFirestoreKaare(), auth: tmAuthKaare(), funktiot: tmFunktiotKaare(), storage: tmStorageKaare() }
  function tmCompatShimmi(osat) {
    var G = osat.GoogleAuthProvider;
    function auth() { return osat.auth; }
    auth.GoogleAuthProvider = function GoogleAuthProvider() { return new G(); };   // new firebase.auth.GoogleAuthProvider() + setCustomParameters (sama API)
    function firestore() { return osat.kaare.db; }
    firestore.FieldValue = osat.kaare.FieldValue; firestore.Timestamp = osat.kaare.Timestamp; firestore.FieldPath = osat.kaare.FieldPath;
    function app() { return { functions: function (region) { return osat.funktiot.functions(region); }, auth: auth, firestore: firestore, storage: function () { return storage(); } }; }
    function storage() { if (!osat.storage) throw new Error('TM_FIRESTORE_KAARE: storage-kääre puuttuu'); return osat.storage(); }
    return { auth: auth, app: app, firestore: firestore, storage: storage };   // ei firebase.functions() (väärä region, CLAUDE.md §2) eikä initializeApp (M2m)
  }

  var API = { tmFirestoreKaare: tmFirestoreKaare, tmFunktiotKaare: tmFunktiotKaare, tmAuthKaare: tmAuthKaare, tmStorageKaare: tmStorageKaare, tmGoogleRedirect: tmGoogleRedirect, tmRedirectPaluu: tmRedirectPaluu, tmCompatShimmi: tmCompatShimmi };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.TM_FIRESTORE_KAARE = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
