/* M1.5 · Firebase-tynkien yhteinen kerros: sama tynkädata palvelee sekä COMPAT-reitin (gstatic `firebase-*-compat.js` → `window.__tmFbCompat`) että
   MODULAARISEN reitin (`vendor/firebase/<versio>/firebase-{app,app-check,auth,firestore,functions}.js` ESM, jota Master käyttää M2m:n jälkeen).
   Idea: compat-tynkä (esim. kt_sivu.mjs STUB, chrome_ajo PERMISSIIVINEN) on EDELLEEN ainoa tietolähde; ESM-moduulit ovat ohut modulaarinen pinta
   `window.firebase`-tynkän (talteen: window.__tmFbCompat) päällä (getDoc → ref.get(), onSnapshot → ref.onSnapshot, setDoc → ref.set …). Siksi dokumentit, kirjoituslokit (__kirj), pyyntölaskurit
   (__pyynnot) ja virheinjektiot (__vika) ovat samat molemmilla reiteillä, ja havaintokoukku (`window.__tmFsKoukut`, lib/tm_firestore_kaare.js) näkee ESM-reitillä kutsut kääreen läpi.
   Käyttö:
     · page.route -testit:      await asennaEsmReitti(page, compatRunko)   (rekisteröi vendor/firebase/<v>/firebase-*.js → ESM-tynkä; kutsu YLEISEN routen JÄLKEEN → voittaa)
     · sivut ilman page-oliota: tuontikartta(juuriUrl, compatRunko) → <script type="importmap">-sisältö (data:-moduulit; perhe_sivu/kalenteri_sivu opts.esm)
   compatRunko = JS-lähde, joka asettaa window.firebase:n (ajetaan kerran, firebase-app.js:n alussa globaalina evalina → sama kuin compat-<script>). */
export const VENDOR_VERSIO = '10.12.0';
export const ESM_PAKETIT = ['app', 'app-check', 'auth', 'firestore', 'functions', 'storage'];
/* Sallivin tynkä (kuten ennen chrome_ajo.mjs / perhe_sivu.mjs): jokainen kutsu palauttaa uuden tynkän; ei dataa. */
export const PERMISSIIVINEN = 'window.__mk=function(){var f=function(){return window.__mk()};return new Proxy(f,{get:function(t,p){if(p==="then")return undefined;if(p===Symbol.toPrimitive)return function(){return ""};if(p==="toString")return function(){return ""};return window.__mk()},apply:function(){return window.__mk()}})};window.firebase=window.__mk();';
export const PERMISSIIVINEN_JOS_PUUTTUU = 'if(!window.firebase){' + PERMISSIIVINEN + '}';
const VENDOR_RE = /\/vendor\/firebase\/[\d.]+\/firebase-(app-check|app|auth|firestore|functions|storage)\.js(\?[^#]*)?$/;

/* ── ESM-lähteet. Moduulit tuovat toisensa `PERUS + 'firebase-app.js'`-osoitteella (route: sama polku; tuontikartta: data-osoite avaimella). ── */
const APP = (runko) => '/* M1.5 ESM-tynkä: firebase-app */\n'
  + 'if (!window.__tmFbTynkaAjettu) { window.__tmFbTynkaAjettu = true; (0, eval)(' + JSON.stringify(runko) + '); window.__tmFbCompat = window.firebase; }\n'   /* M2m: compat-tynkä talteen — sivu korvaa window.firebase:n compat-muotoisella shimmillä (tmCompatShimmi), joka kutsuu näitä ESM-tynkiä → ei rekursiota */
  + 'const F = () => window.__tmFbCompat;\n'
  + 'export function initializeApp(options, name) { return { name: typeof name === "string" ? name : (name && name.name) || "[DEFAULT]", options: options || {}, automaticDataCollectionEnabled: false }; }\n'
  + 'export function getApp(name) { return { name: name || "[DEFAULT]", options: {} }; }\n'
  + 'export function getApps() { return []; }\n'
  + 'export function deleteApp() { return Promise.resolve(); }\n'
  + 'export const SDK_VERSION = "' + VENDOR_VERSIO + '-tynka";\n'
  + 'export { F as __compat };\n';
const APPCHECK = (perus) => 'import "' + perus + 'firebase-app.js";\n'
  + 'export class ReCaptchaEnterpriseProvider { constructor(key) { this.siteKey = key; } }\n'
  + 'export class ReCaptchaV3Provider { constructor(key) { this.siteKey = key; } }\n'
  + 'export function initializeAppCheck(app, opts) { return { app, opts }; }\n'
  + 'export function getToken() { return Promise.resolve({ token: "tynka-token" }); }\n'
  + 'export function setTokenAutoRefreshEnabled() {}\n'
  + 'export function onTokenChanged() { return function () {}; }\n';
const AUTH = (perus) => 'import "' + perus + 'firebase-app.js";\n'
  + 'const A = () => window.__tmFbCompat.auth();\n'
  + 'const kutsu = (a, n, args) => { const x = a && a[n] ? a : A(); if (typeof x[n] !== "function") throw new TypeError("tynkä: auth." + n + " is not a function"); return x[n].apply(x, args); };\n'
  + 'export const indexedDBLocalPersistence = { type: "LOCAL", kind: "indexedDB" }, browserLocalPersistence = { type: "LOCAL" }, browserSessionPersistence = { type: "SESSION" }, inMemoryPersistence = { type: "NONE" };\n'
  + 'export function initializeAuth(app, deps) { return A(); }\n'
  + 'export function getAuth() { return A(); }\n'
  + 'export function onAuthStateChanged(a, ...r) { return kutsu(a, "onAuthStateChanged", r); }\n'
  + 'export function signInWithCustomToken(a, ...r) { return kutsu(a, "signInWithCustomToken", r); }\n'
  + 'export function signInWithEmailAndPassword(a, ...r) { return kutsu(a, "signInWithEmailAndPassword", r); }\n'
  + 'export function sendPasswordResetEmail(a, ...r) { return kutsu(a, "sendPasswordResetEmail", r); }\n'
  + 'export function signOut(a) { return kutsu(a, "signOut", []); }\n'
  + 'export function signInWithPopup(a, ...r) { return kutsu(a, "signInWithPopup", r); }\n'
  + 'export function signInWithRedirect(a, ...r) { return kutsu(a, "signInWithRedirect", r); }\n'
  + 'export function getRedirectResult(a, ...r) { return kutsu(a, "getRedirectResult", r); }\n'
  + 'export const browserPopupRedirectResolver = {};\n'
  + 'export class GoogleAuthProvider { constructor() { this.params = {}; } setCustomParameters(p) { this.params = p; return this; } }\n';
const FUNCTIONS = (perus) => 'import "' + perus + 'firebase-app.js";\n'
  + 'export function getFunctions(app, region) { return { app, region: region || "us-central1" }; }\n'
  + 'export function httpsCallable(fns, name, opts) { return function (data) { const F = window.__tmFbCompat, ap = F && F.app && F.app(); const f = ap && ap.functions ? ap.functions(fns.region) : (F.functions ? F.functions() : null); if (!f || !f.httpsCallable) return Promise.resolve({ data: null }); return f.httpsCallable(name, opts)(data); }; }\n';
const FIRESTORE = (perus) => 'import "' + perus + 'firebase-app.js";\n'
  + 'const FS = () => window.__tmFbCompat.firestore;\n'
  + 'const ENS = () => window.__tmFbCompat.firestore();\n'
  + '/* compat-snapshot → modulaarinen: exists() on METODI, docChanges(), metadata */\n'
  + 'const ds = (s, ref) => ({ id: s.id, ref: s.ref || ref, metadata: s.metadata || { fromCache: false, hasPendingWrites: false }, exists: () => (typeof s.exists === "function" ? s.exists() : !!s.exists), data: () => s.data(), get: (k) => (s.get ? s.get(k) : (s.data() || {})[k]) });\n'
  + 'const kp = (q) => (q && (q.path || (q._query && q._query.path && q._query.path.canonicalString()))) || "";\n'
  + 'const qs = (s, q) => { const docs = (s.docs || []).map((d) => ds(d, kp(q) ? ENS().doc(kp(q) + "/" + d.id) : { id: d.id, path: "", parent: null })); return { docs, size: s.size != null ? s.size : docs.length, empty: s.empty != null ? s.empty : !docs.length, metadata: s.metadata || { fromCache: false }, forEach: (cb, th) => docs.forEach(cb, th), docChanges: () => docs.map((doc, i) => ({ type: "added", doc, oldIndex: -1, newIndex: i })) }; };\n'
  + 'const poluksi = (a) => a.map(String).join("/");\n'
  + 'export const getFirestore = () => ENS();\n'
  + 'export const initializeFirestore = () => ENS();\n'
  + 'export function collection(x, ...seg) { const c = x.collection ? x.collection(poluksi(seg)) : ENS().collection(poluksi(seg)); try { if (!c.path) Object.defineProperty(c, "path", { value: (x.path ? x.path + "/" : "") + poluksi(seg), configurable: true }); } catch (e) { /* jäädytetty tynkä */ } return c; }\n'
  + 'export function collectionGroup(fs, id) { const e = fs && fs.collectionGroup ? fs : ENS(); if (!e.collectionGroup) throw new TypeError("tynkä: collectionGroup is not a function"); return e.collectionGroup(id); }\n'
  + 'export function doc(x, ...seg) { if (x && x.doc && !x.collection) return seg.length ? x.doc(poluksi(seg)) : x.doc(); if (x && x.collection && x.set) return x.collection(seg.slice(0, -1).join("/")).doc(seg[seg.length - 1]); return seg.length ? (x.doc ? x : ENS()).doc(poluksi(seg)) : x.doc(); }\n'
  + 'const rajoite = (t) => (...a) => ({ __rajoite: t, a });\n'
  + 'export const where = rajoite("where"), orderBy = rajoite("orderBy"), limit = rajoite("limit"), startAfter = rajoite("startAfter"), startAt = rajoite("startAt"), endBefore = rajoite("endBefore"), endAt = rajoite("endAt");\n'
  + 'export function query(q, ...c) { const r = c.reduce((a, r) => { if (typeof a[r.__rajoite] !== "function") throw new TypeError("tynkä: " + r.__rajoite + " is not a function"); return a[r.__rajoite](...r.a); }, q); try { const kq = kp(q); if (r && kq && !r.path && !r._query) Object.defineProperty(r, "_query", { value: { path: { canonicalString: () => kq } }, configurable: true }); } catch (e) { /* ei */ } return r; }\n'
  + 'export const documentId = () => FS().FieldPath.documentId();\n'
  + 'export const getDoc = (r) => r.get().then((s) => ds(s, r)), getDocFromCache = getDoc, getDocFromServer = getDoc;\n'
  + 'export const getDocs = (q) => q.get().then((s) => qs(s, q)), getDocsFromCache = getDocs, getDocsFromServer = getDocs;\n'
  + 'export const setDoc = (r, d, o) => (o ? r.set(d, o) : r.set(d)), addDoc = (c, d) => c.add(d), updateDoc = (r, ...a) => r.update(...a), deleteDoc = (r) => r.delete();\n'
  + 'export const writeBatch = (fs) => (fs && fs.batch ? fs : ENS()).batch();\n'
  + 'export function runTransaction(fs, fn) { return (fs && fs.runTransaction ? fs : ENS()).runTransaction((tx) => fn({ get: (r) => tx.get(r).then((s) => ds(s, r)), set: (r, ...a) => (tx.set(r, ...a), undefined), update: (r, ...a) => (tx.update(r, ...a), undefined), delete: (r) => (tx.delete(r), undefined) })); }\n'
  + 'export function onSnapshot(ref, ...a) { let o = {}, n, e; if (typeof a[0] === "function") { n = a[0]; e = a[1]; } else if (a[0] && typeof a[0].next === "function") { n = a[0].next.bind(a[0]); e = a[0].error && a[0].error.bind(a[0]); } else { o = a[0] || {}; n = a[1]; e = a[2]; } const dok = !ref.where && !ref.orderBy; return ref.onSnapshot((s) => n(dok ? ds(s, ref) : qs(s, ref)), e); }\n'
  + 'export const serverTimestamp = () => FS().FieldValue.serverTimestamp(), arrayUnion = (...a) => FS().FieldValue.arrayUnion(...a), arrayRemove = (...a) => FS().FieldValue.arrayRemove(...a), increment = (n) => FS().FieldValue.increment(n), deleteField = () => FS().FieldValue.delete();\n'
  + 'export const Timestamp = new Proxy({}, { get: (t, p) => FS().Timestamp[p] }), FieldPath = new Proxy({}, { get: (t, p) => FS().FieldPath[p] });\n';

/* Storage (M2m): laiska kääre (tmStorageKaare) tekee import():n vasta äänen tallennuksessa/poistossa. Tynkä delegoi compat-tynkän firebase.storage().ref(polku) -pintaan (put/getDownloadURL/delete); puuttuva compat-storage → selkeä virhe. */
const STORAGE = (perus) => 'import "' + perus + 'firebase-app.js";\n'
  + 'const S = () => { const f = window.__tmFbCompat; if (!f || typeof f.storage !== "function") throw new TypeError("tynkä: storage() puuttuu compat-tynkästä"); return f.storage(); };\n'
  + 'export const getStorage = () => ({ __tynka: true });\n'
  + 'export const ref = (st, polku) => S().ref(polku);\n'
  + 'export const uploadBytes = (r, blob, meta) => r.put(blob, meta);\n'
  + 'export const getDownloadURL = (r) => r.getDownloadURL();\n'
  + 'export const deleteObject = (r) => r.delete();\n';

/** compat-runko → { app, 'app-check', auth, firestore, functions, storage } ESM-lähteet; perus = osoite, josta moduulit tuovat firebase-app.js:n (päättyy /:een). */
export function esmModuulit(runko, perus) {
  return { app: APP(runko), 'app-check': APPCHECK(perus), auth: AUTH(perus), firestore: FIRESTORE(perus), functions: FUNCTIONS(perus), storage: STORAGE(perus) };
}

/** page.route: vendor/firebase/<versio>/firebase-<paketti>.js (mikä tahansa originin skeema) → ESM-tynkä. Kutsu muiden routejen JÄLKEEN. */
export async function asennaEsmReitti(page, runko) {
  await page.route((u) => VENDOR_RE.test(u.pathname), (r) => {
    const u = new URL(r.request().url()), m = VENDOR_RE.exec(u.pathname), perus = u.origin === 'null' || u.protocol === 'file:' ? 'file://' + u.pathname.replace(/[^/]+$/, '') : u.origin + u.pathname.replace(/[^/]+$/, '');
    return r.fulfill({ contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' }, body: esmModuulit(runko, perus)[m[1]] });
  });
}

/** Tuontikartta sivulle, jolla ei ole page-oliota (perhe_sivu / kalenteri_sivu): vendor-osoitteet → data:-moduulit. juuriUrl esim. 'file:///repo'. */
export function tuontikartta(juuriUrl, runko, versio = VENDOR_VERSIO) {
  const perus = juuriUrl.replace(/\/$/, '') + '/vendor/firebase/' + versio + '/', m = esmModuulit(runko, perus), imports = {};
  for (const p of ESM_PAKETIT) imports[perus + 'firebase-' + p + '.js'] = 'data:text/javascript;base64,' + Buffer.from(m[p]).toString('base64');
  return JSON.stringify({ imports });
}
