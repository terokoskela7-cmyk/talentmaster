/* tm_master_sdk.js — Master_v16:n Firebase-SDK modulaarisena ESM:nä (M2m, suunta C; 10.12.0 omalta originilta `vendor/firebase/10.12.0/`, kuten Pelaaja: lib/tm_pelaaja_sdk.js).
   Syy: compat-Auth 9.22.1 hakee mobiilissa apis.google.com + __/auth/iframe ENNEN ensimmäistä onAuthStateChangedia (resolver). initializeAuth ILMAN popupRedirectResolveria ei kosketa gapiin;
   resolveri (browserPopupRedirectResolver) viedään vain kirjautumisnäkymän popup/redirect-kutsuille ja esilämmitykseen (lib/tm_master_alusta.js). Storage EI ole tässä (laiska import() kääreessä).
   Tämä tiedosto vain tuo SDK:n → window.__tmFbSdk. Alustus (oletusappi, App Check §38, Auth, Firestore, Functions, window.firebase-shimmi) = tmMasterAlusta (lib/tm_master_alusta.js), jota pääskripti kutsuu
   (_mAlustaFirebase) kun moduuli on ajettu: repomuodossa DOMContentLoadedissa, deploy-muodossa suoraan (moduuli on dokumenttijärjestyksessä ennen pääskriptiä). Ladataan <script type="module" src> -tagilla. */
import { initializeApp } from '../vendor/firebase/10.12.0/firebase-app.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken, setTokenAutoRefreshEnabled } from '../vendor/firebase/10.12.0/firebase-app-check.js';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, browserPopupRedirectResolver, GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signInWithPopup, signInWithRedirect, getRedirectResult, signOut } from '../vendor/firebase/10.12.0/firebase-auth.js';
import * as FS from '../vendor/firebase/10.12.0/firebase-firestore.js';
import { getFunctions, httpsCallable } from '../vendor/firebase/10.12.0/firebase-functions.js';
window.__tmFbSdk = {
  initializeApp, initializeAppCheck, ReCaptchaEnterpriseProvider, getToken, setTokenAutoRefreshEnabled,
  initializeAuth, onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, GoogleAuthProvider,
  browserPopupRedirectResolver,   // vain popup/redirect-kutsuille ja esilämmitykseen, EI initializeAuthiin
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],   // = compatin oletusjärjestys (istunto jaetaan compat-sovellusten kanssa samalla originilla)
  getFunctions, httpsCallable,
  firestore: { getFirestore: FS.getFirestore, doc: FS.doc, collection: FS.collection, collectionGroup: FS.collectionGroup, getDoc: FS.getDoc, getDocs: FS.getDocs, getDocFromCache: FS.getDocFromCache, getDocFromServer: FS.getDocFromServer,
    getDocsFromCache: FS.getDocsFromCache, getDocsFromServer: FS.getDocsFromServer, setDoc: FS.setDoc, addDoc: FS.addDoc, updateDoc: FS.updateDoc, deleteDoc: FS.deleteDoc, writeBatch: FS.writeBatch, runTransaction: FS.runTransaction,
    query: FS.query, where: FS.where, orderBy: FS.orderBy, limit: FS.limit, startAfter: FS.startAfter, onSnapshot: FS.onSnapshot, serverTimestamp: FS.serverTimestamp, arrayUnion: FS.arrayUnion, arrayRemove: FS.arrayRemove,
    increment: FS.increment, deleteField: FS.deleteField, documentId: FS.documentId, Timestamp: FS.Timestamp, FieldPath: FS.FieldPath }
};
