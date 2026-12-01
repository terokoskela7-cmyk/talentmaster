/* ════════════════════════════════════════════════════════════════════════
   tm_firestore_kaare.js — compat-muotoinen kääre modulaarisen Firebase-SDK:n päälle (M1, CODE_BRIEF_PELAAJA_B2_M2_TUOTANTOON).
   Miksi: Pelaaja_v7 + libit kutsuvat compat-API:a (db.collection().doc().get() …). Modulaarinen Auth ilman popupRedirectResolveria
   (ei gapia) vaatii modulaarisen Firestoren (compat-Firestore ei toimi modulaarisen Authin kanssa, docs/VAIHE0_PELAAJA_MODULAARINEN_AUTH.md §8.1).
   Tämä kääre pitää kutsupaikat ja libit ennallaan. EI kytketty mihinkään (M1); kytkentä M2:ssa.

   KÄYTTÖ:  var k = TM_FIRESTORE_KAARE.tmFirestoreKaare(sdk, firestoreInstanssi)  → { db, FieldValue, Timestamp, FieldPath }
            var f = TM_FIRESTORE_KAARE.tmFunktiotKaare(sdk, app)                 → { functions(region).httpsCallable(nimi, opts) }
     sdk = modulaarisen SDK:n funktiot (firebase-firestore.js / firebase-functions.js -moduulien exportit; testissä tynkä).
   TUETTU PINTA (tarkoituksella suppea; kaikki muu → TypeError "… is not a function", EI hiljaista undefinediä):
     db.collection(polku) · db.doc(polku) · db.batch() ·
     CollectionRef/Query: doc(id?) add get({source}) where orderBy limit onSnapshot id path parent
     DocRef: collection set(data,{merge|mergeFields}) update(obj | kenttä,arvo,…) delete get({source}) onSnapshot id path parent
     DocSnapshot: exists(OMINAISUUS, kuten compat) id ref data() get(kenttä) metadata
     QuerySnapshot: docs size empty forEach metadata
     WriteBatch: set update delete commit · FieldValue: serverTimestamp arrayUnion arrayRemove increment delete · Timestamp · FieldPath (+ documentId())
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
  function _fn(f, nimi) { if (typeof f !== 'function') throw new Error('TM_FIRESTORE_KAARE: SDK:sta puuttuu ' + nimi); return f; }

  function tmFirestoreKaare(sdk, fs) {
    var kaareDoc, kaareKok, kaareKysely, kaareSnap, kaareKyselySnap;

    kaareSnap = function (s) {
      return {
        id: s.id, exists: s.exists(), metadata: s.metadata,   // compat: exists on OMINAISUUS (modulaarinen: metodi)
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
      return sdk.onSnapshot(ref, opts, function (s) { next(kaare(s)); }, error);
    }
    function _hae(ref, opts, onDoc) {
      var f = _lahde(sdk, opts, onDoc);
      return _fn(f, onDoc ? 'getDoc' : 'getDocs')(ref).then(onDoc ? kaareSnap : kaareKyselySnap);
    }

    kaareDoc = function (ref) {
      return {
        _ref: ref, id: ref.id, path: ref.path,
        get parent() { return kaareKok(ref.parent); },
        collection: function (n) { return kaareKok(sdk.collection(ref, n)); },
        get: function (opts) { return _hae(ref, opts, true); },
        set: function (data, opts) { return opts === undefined ? sdk.setDoc(ref, data) : sdk.setDoc(ref, data, opts); },
        update: function () { return sdk.updateDoc.apply(null, [ref].concat(Array.prototype.slice.call(arguments).map(_pura))); },
        delete: function () { return sdk.deleteDoc(ref); },
        onSnapshot: function () { return _kuuntele(ref, kaareSnap, arguments); }
      };
    };
    kaareKysely = function (q) {
      return {
        _ref: q,
        where: function (f, op, v) { return kaareKysely(sdk.query(q, sdk.where(_pura(f), op, v))); },
        orderBy: function (f, suunta) { return kaareKysely(sdk.query(q, suunta === undefined ? sdk.orderBy(_pura(f)) : sdk.orderBy(_pura(f), suunta))); },
        limit: function (n) { return kaareKysely(sdk.query(q, sdk.limit(n))); },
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
      k.add = function (data) { return sdk.addDoc(ref, data).then(kaareDoc); };
      return k;
    };

    var db = {
      collection: function (polku) { return kaareKok(sdk.collection(fs, polku)); },
      doc: function (polku) { return kaareDoc(sdk.doc(fs, polku)); },
      batch: function () {
        var b = sdk.writeBatch(fs), api = {
          set: function (ref, data, opts) { if (opts === undefined) b.set(_pura(ref), data); else b.set(_pura(ref), data, opts); return api; },
          update: function (ref) { b.update.apply(b, [_pura(ref)].concat(Array.prototype.slice.call(arguments, 1).map(_pura))); return api; },
          delete: function (ref) { b.delete(_pura(ref)); return api; },
          commit: function () { return b.commit(); }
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

  // app.auth() compat-muoto modulaarisen Authin päällä. Vain Pelaajan käyttämät kutsut (M2): ei popup/redirect/anonyymi/sähköpostilinkki → tuntematon kutsu = TypeError.
  function tmAuthKaare(sdk, auth) {
    return {
      get currentUser() { return auth.currentUser; },
      onAuthStateChanged: function (next, err, valmis) { return sdk.onAuthStateChanged(auth, next, err, valmis); },
      signInWithCustomToken: function (token) { return sdk.signInWithCustomToken(auth, token); },
      signInWithEmailAndPassword: function (email, salasana) { return sdk.signInWithEmailAndPassword(auth, email, salasana); },
      signOut: function () { return sdk.signOut(auth); },
      _auth: auth
    };
  }

  var API = { tmFirestoreKaare: tmFirestoreKaare, tmFunktiotKaare: tmFunktiotKaare, tmAuthKaare: tmAuthKaare };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.TM_FIRESTORE_KAARE = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
