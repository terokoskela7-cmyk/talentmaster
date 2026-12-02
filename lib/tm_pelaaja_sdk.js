/* tm_pelaaja_sdk.js — Pelaaja_v7:n Firebase-SDK modulaarisena ESM:nä (M2, suunta C; 10.12.0 = MODULAR_VERSIO; OMALTA ORIGINILTA `vendor/firebase/10.12.0/` — ei gstaticia: ei erillistä originia/TLS:ää, Hosting palvelee brotlilla, SW cachettaa samalla allowlistillä; ks. scripts/vendoroi_firebase_sdk.mjs + docs/VAIHE0_PELAAJA_B_PROTOTYYPPI.md §6.8). Ladataan <script type="module" src> -tagilla.
   Syy: compat-Auth 9.22.1 hakee mobiilissa apis.google.com/js/api.js + __/auth/iframe ENNEN ensimmäistä onAuthStateChangedia (resolver); Pelaaja ei käytä popup/redirect-kirjautumista,
   joten initializeAuth ILMAN popupRedirectResolveria ei kosketa gapia (eikä roikkuva gapi jumita authia). Staattiset importit → moduuligraafi haetaan ennen evaluointia → window.__tmFbSdk on
   valmis, kun sivun DOMContentLoaded-käsittelijä (_initFirebase) ajaa. Alustus (nimi 'tm-pelaaja', App Check §38, persistenssi) tehdään sivulla; tämä tiedosto vain tuo SDK:n. */
import { initializeApp } from '../vendor/firebase/10.12.0/firebase-app.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken, setTokenAutoRefreshEnabled } from '../vendor/firebase/10.12.0/firebase-app-check.js';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, onAuthStateChanged, signInWithCustomToken, signInWithEmailAndPassword, signOut } from '../vendor/firebase/10.12.0/firebase-auth.js';
import * as FS from '../vendor/firebase/10.12.0/firebase-firestore.js';
import { getFunctions, httpsCallable } from '../vendor/firebase/10.12.0/firebase-functions.js';
window.__tmFbSdk = {
  initializeApp, initializeAppCheck, ReCaptchaEnterpriseProvider, getToken, setTokenAutoRefreshEnabled,
  initializeAuth, onAuthStateChanged, signInWithCustomToken, signInWithEmailAndPassword, signOut,
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],   // = compatin oletusjärjestys (istunnonpalautus samalla originilla)
  getFunctions, httpsCallable,
  firestore: { getFirestore: FS.getFirestore, doc: FS.doc, collection: FS.collection, getDoc: FS.getDoc, getDocs: FS.getDocs, getDocFromCache: FS.getDocFromCache, getDocFromServer: FS.getDocFromServer,
    getDocsFromCache: FS.getDocsFromCache, getDocsFromServer: FS.getDocsFromServer, setDoc: FS.setDoc, addDoc: FS.addDoc, updateDoc: FS.updateDoc, deleteDoc: FS.deleteDoc, writeBatch: FS.writeBatch,
    query: FS.query, where: FS.where, orderBy: FS.orderBy, limit: FS.limit, onSnapshot: FS.onSnapshot, serverTimestamp: FS.serverTimestamp, arrayUnion: FS.arrayUnion, arrayRemove: FS.arrayRemove,
    increment: FS.increment, deleteField: FS.deleteField, documentId: FS.documentId, Timestamp: FS.Timestamp, FieldPath: FS.FieldPath }
};
