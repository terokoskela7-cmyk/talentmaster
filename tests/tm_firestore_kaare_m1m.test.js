/**
 * M1m (Master M2-esityö, 16.12.2026): lib/tm_firestore_kaare.js:n laajennukset — collectionGroup, runTransaction, startAfter, Storage, Auth-laajennus, redirect-lippu, tmCompatShimmi.
 * Tynkä-SDK (delegointi, muodot, virheet, koukku). Aito käytös: tests/rules/firestore_kaare.emulator.test.js (emulaattori, CI rules-tests). EI kytketty Masteriin.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const K = createRequire(import.meta.url)('../lib/tm_firestore_kaare.js');

function tynka() {
  const loki = [];
  const ref = (path, extra) => Object.assign({ path, id: path.split('/').pop() }, extra);
  const snap = (path, data) => ({ id: path.split('/').pop(), ref: ref(path), metadata: { fromCache: false }, exists: () => data != null, data: () => data, get: (k) => (data || {})[k], raaka: true });
  const sdk = {
    loki, snap,
    collection: (p, ...r) => ref((p.fs ? '' : p.path + '/') + r.join('/')), doc: (p, ...r) => ref((p.fs ? '' : p.path + '/') + (r.length ? r.join('/') : 'AUTOID')),
    collectionGroup: (fs, id) => { loki.push(['collectionGroup', id]); return { _query: { collectionGroup: id }, cg: id }; },
    query: (q, ...e) => { loki.push(['query', q.cg || q.path, e.map((x) => x.t + ':' + JSON.stringify(x.a))]); return Object.assign({}, q, { e }); },
    where: (f, op, v) => ({ t: 'where', a: [f, op, v] }), orderBy: (...a) => ({ t: 'orderBy', a }), limit: (n) => ({ t: 'limit', a: [n] }),
    startAfter: (...a) => ({ t: 'startAfter', a: a.map((x) => (x && x.raaka ? 'RAAKA:' + x.id : x)) }),
    getDocs: async () => ({ docs: [snap('x/1', { n: 1 }), snap('x/2', { n: 2 })], size: 2, empty: false, metadata: {} }), getDoc: async (r) => snap(r.path, { a: 1 }),
    setDoc: async () => {}, updateDoc: async () => {}, deleteDoc: async () => {}, addDoc: async (c) => ref(c.path + '/uusi'),
    serverTimestamp: () => ({}), Timestamp: {}, FieldPath: class {}, documentId: () => ({}),
    // runTransaction: ajaa fn:n; yrityksia = montako kertaa fn ajetaan (uudelleenyritys); virheet[i] = virhe jonka SDK heittää yrityksen i jälkeen ennen onnistumista
    runTransaction: async (fs, fn, opts) => {
      loki.push(['runTransaction', opts]);
      const raw = { get: async (r) => { loki.push(['tx.get', r.path]); return snap(r.path, { v: 1 }); }, set: (...a) => { loki.push(['tx.set', a[0].path, ...a.slice(1)]); }, update: (...a) => { loki.push(['tx.update', a[0].path, ...a.slice(1)]); }, delete: (r) => { loki.push(['tx.delete', r.path]); } };
      for (let i = 0; ; i++) {
        try { const t = await fn(raw); if (sdk.uudelleenYrityksia && i < sdk.uudelleenYrityksia) { loki.push(['retry']); continue; } return t; }
        catch (e) { if (e && e.code === 'aborted' && i < 3) { loki.push(['retry']); continue; } throw e; }
      }
    }
  };
  return sdk;
}
const luo = () => { const sdk = tynka(); return { sdk, loki: sdk.loki, ...K.tmFirestoreKaare(sdk, { fs: 1 }) }; };
const tapahtumat = [];
afterEach(() => { delete globalThis.__tmFsKoukut; tapahtumat.length = 0; });

describe('collectionGroup', () => {
  it('db.collectionGroup(id) → kysely: where/orderBy/limit/get toimivat; get lukee kääre-snapshotit', async () => {
    const { db, loki } = luo();
    const r = await db.collectionGroup('sisainen').where('seuraId', '==', 's1').limit(5).get();
    expect(loki).toContainEqual(['collectionGroup', 'sisainen']); expect(loki.filter((l) => l[0] === 'query').map((l) => [l[1], l[2]])).toEqual([['sisainen', ['where:["seuraId","==","s1"]']], ['sisainen', ['limit:[5]']]]);
    expect(r.size).toBe(2); expect(r.docs[0].exists).toBe(true); expect(r.docs[0].data()).toEqual({ n: 1 });
  });
  it('havaintokoukku näkee polun "cg:<id>" (getDocs)', async () => {
    globalThis.__tmFsKoukut = [(ev) => tapahtumat.push(Object.assign({}, ev))];
    const { db } = luo(); await db.collectionGroup('terveys').where('terveysSeuraId', '==', 's1').get();
    expect(tapahtumat.filter((e) => e.tyyppi === 'getDocs').map((e) => [e.vaihe, e.polku])).toEqual([['alku', 'cg:terveys'], ['loppu', 'cg:terveys']]);
  });
  it('SDK:sta puuttuva collectionGroup → selvä virhe (ei hiljaista)', () => {
    const sdk = tynka(); delete sdk.collectionGroup;
    expect(() => K.tmFirestoreKaare(sdk, {}).db.collectionGroup('x')).toThrow(/puuttuu collectionGroup/);
  });
});

describe('startAfter', () => {
  it('kääre-snapshot (_snap) puretaan modulaariseksi snapshotiksi; raakadokumentti ja arvot sellaisenaan; ketjutus jatkuu', async () => {
    const { db, loki } = luo();
    const sivu = await db.collection('seurat').doc('s').collection('tapahtumat').orderBy('alkaa').limit(3).get();
    const kursori = sivu.docs[sivu.docs.length - 1]; expect(kursori._snap.raaka).toBe(true);
    await db.collection('t').startAfter(kursori).limit(3).get();
    await db.collection('t').startAfter(kursori._snap).get(); await db.collection('t').startAfter('2026-12-01', 5).get();
    const ehdot = loki.filter((l) => l[0] === 'query').flatMap((l) => l[2]).filter((x) => x.startsWith('startAfter'));
    expect(ehdot).toEqual(['startAfter:["RAAKA:2"]', 'startAfter:["RAAKA:2"]', 'startAfter:["2026-12-01",5]']);
  });
  it('SDK:sta puuttuva startAfter → selvä virhe', () => {
    const sdk = tynka(); delete sdk.startAfter;
    expect(() => K.tmFirestoreKaare(sdk, {}).db.collection('x').startAfter(1)).toThrow(/puuttuu startAfter/);
  });
  it('DocSnapshot säilyttää _snap:in; QuerySnapshot-dokumentit samoin', async () => {
    const { db } = luo(); const s = await db.collection('a').doc('b').get(); expect(s._snap.id).toBe('b'); expect(s.exists).toBe(true);
  });
});

describe('runTransaction', () => {
  it('tx.get → kääre-snapshot (exists-ominaisuus); set/update/delete purkavat refin; fn:n paluuarvo välittyy; opts välittyy', async () => {
    const { db, loki } = luo(); const a = db.collection('kausi').doc('k1'), b = db.collection('kausi').doc('k2');
    const r = await db.runTransaction(async (tx) => {
      const s = await tx.get(a), s2 = await tx.get(b); expect(s.exists).toBe(true); expect(typeof s.exists).toBe('boolean'); expect(s.data()).toEqual({ v: 1 });
      expect(tx.set(a, { x: 1 }, { merge: true })).toBe(tx); tx.set(b, { y: 2 }); tx.update(a, { z: 3 }); tx.update(a, 'n.x', 9); tx.delete(b); return s2.id;
    }, { maxAttempts: 2 });
    expect(r).toBe('k2');
    expect(loki.filter((l) => l[0].startsWith('tx.') || l[0] === 'runTransaction')).toEqual([['runTransaction', { maxAttempts: 2 }], ['tx.get', 'kausi/k1'], ['tx.get', 'kausi/k2'], ['tx.set', 'kausi/k1', { x: 1 }, { merge: true }], ['tx.set', 'kausi/k2', { y: 2 }], ['tx.update', 'kausi/k1', { z: 3 }], ['tx.update', 'kausi/k1', 'n.x', 9], ['tx.delete', 'kausi/k2']]);
  });
  it('uudelleenyritys: SDK ajaa fn:n uudelleen (uusi tx-kääre); koukulle silti YKSI transaction-tapahtuma (alku + loppu)', async () => {
    globalThis.__tmFsKoukut = [(ev) => tapahtumat.push(Object.assign({}, ev))];
    const { db, sdk } = luo(); sdk.uudelleenYrityksia = 2; let ajot = 0;
    await db.runTransaction(async (tx) => { ajot++; await tx.get(db.doc('a/b')); tx.set(db.doc('a/b'), { n: ajot }); });
    expect(ajot).toBe(3); expect(tapahtumat.filter((e) => e.tyyppi === 'transaction').map((e) => e.vaihe)).toEqual(['alku', 'loppu']);
    expect(tapahtumat.filter((e) => e.tyyppi === 'transaction')[0].polku).toBe('transaction');
  });
  it('aborted → SDK yrittää uudelleen ja onnistuu; permission-denied → lupaus hylätään samalla virheellä, koukku saa vaiheen "virhe", ei uudelleenyritystä', async () => {
    globalThis.__tmFsKoukut = [(ev) => tapahtumat.push(Object.assign({}, ev))];
    const { db, loki } = luo(); let n = 0;
    await db.runTransaction(async (tx) => { n++; if (n < 3) { const e = new Error('aborted'); e.code = 'aborted'; throw e; } tx.set(db.doc('a/b'), { ok: 1 }); });
    expect(n).toBe(3); expect(loki.filter((l) => l[0] === 'retry').length).toBe(2); tapahtumat.length = 0;
    const pd = Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
    await expect(db.runTransaction(async (tx) => { await tx.get(db.doc('a/b')); throw pd; })).rejects.toBe(pd);
    expect(tapahtumat.filter((e) => e.tyyppi === 'transaction').map((e) => e.vaihe)).toEqual(['alku', 'virhe']); expect(tapahtumat.find((e) => e.vaihe === 'virhe').virhe).toBe(pd);
    expect(loki.filter((l) => l[0] === 'retry').length).toBe(2);   // ei uusia uudelleenyrityksiä
  });
  it('koukku voi estää transaktion alussa (kuten kirjoitukset): SDK:ta ei kutsuta, lupaus hylätään', async () => {
    const esto = new Error('kirjoitus estetty'); globalThis.__tmFsKoukut = [(ev) => { if (ev.tyyppi === 'transaction' && ev.vaihe === 'alku') throw esto; }];
    const { db, loki } = luo(); await expect(db.runTransaction(async () => 1)).rejects.toBe(esto);
    expect(loki.some((l) => l[0] === 'runTransaction')).toBe(false);
  });
  it('SDK:sta puuttuva runTransaction → selvä virhe', () => {
    const sdk = tynka(); delete sdk.runTransaction; expect(() => K.tmFirestoreKaare(sdk, {}).db.runTransaction(() => {})).toThrow(/puuttuu runTransaction/);
  });
});

describe('tmStorageKaare — laiska SDK, put/getDownloadURL/delete', () => {
  const sdkStub = () => { const loki = []; return { loki, getStorage: (app) => { loki.push(['getStorage', app.nimi]); return { st: 1 }; }, ref: (st, p) => ({ st, p }),
    uploadBytes: async (r, blob, meta) => { loki.push(['uploadBytes', r.p, blob, meta]); return { ref: r }; }, getDownloadURL: async (r) => { loki.push(['getDownloadURL', r.p]); return 'https://x/' + r.p; }, deleteObject: async (r) => { loki.push(['deleteObject', r.p]); } }; };
  it('SDK ladataan vasta ensimmäisessä kutsussa (ei storage()- eikä ref()-hetkellä), kerran; put → uploadBytes (meta vain jos annettu), URL, delete', async () => {
    const m = sdkStub(); let lataukset = 0; const storage = K.tmStorageKaare({ nimi: 'app' }, { lataa: async () => { lataukset++; return m; } });
    const r = storage().ref('seurat/s/ääni.webm'); expect(lataukset).toBe(0); expect(r.fullPath).toBe('seurat/s/ääni.webm');
    await r.put('BLOB', { contentType: 'audio/webm' }); expect(lataukset).toBe(1); expect(await r.getDownloadURL()).toBe('https://x/seurat/s/ääni.webm'); await r.put('B2'); await storage().ref('a/b').delete();
    expect(lataukset).toBe(1); expect(m.loki).toEqual([['getStorage', 'app'], ['uploadBytes', 'seurat/s/ääni.webm', 'BLOB', { contentType: 'audio/webm' }], ['getDownloadURL', 'seurat/s/ääni.webm'], ['uploadBytes', 'seurat/s/ääni.webm', 'B2', undefined], ['deleteObject', 'a/b']]);
  });
  it('compat-käyttö: sref.put(blob, meta).then(() => sref.getDownloadURL()) (tm_aani) ja sref["delete"]() (tm_reflektio)', async () => {
    const m = sdkStub(); const storage = K.tmStorageKaare({ nimi: 'app' }, { lataa: async () => m }), sref = storage().ref('p/q.webm');
    expect(await sref.put('b', { contentType: 'audio/webm' }).then(() => sref.getDownloadURL())).toBe('https://x/p/q.webm'); await sref['delete']();
  });
  it('latausvirhe → selvä virhe (code tm/storage-lataus), ei hiljaista; virhettä ei välimuistiteta (seuraava kutsu yrittää uudelleen)', async () => {
    const m = sdkStub(); let n = 0; const storage = K.tmStorageKaare({ nimi: 'app' }, { lataa: async () => { if (++n === 1) throw new Error('Failed to fetch dynamically imported module'); return m; } });
    const e = await storage().ref('a').getDownloadURL().catch((x) => x); expect(e.code).toBe('tm/storage-lataus'); expect(e.message).toMatch(/Storage-SDK:n lataus epäonnistui.*Failed to fetch/);
    expect(await storage().ref('a').getDownloadURL()).toBe('https://x/a'); expect(n).toBe(2);
    await expect(K.tmStorageKaare({}, { lataa: async () => ({}) })().ref('a').delete()).rejects.toMatchObject({ code: 'tm/storage-lataus' });   // väärä moduuli
  });
  it('oletuslataus on import() vendoroidusta firebase-storage.js:stä (10.12.0), ei gstaticista', () => {
    const t = readFileSync(new URL('../lib/tm_firestore_kaare.js', import.meta.url), 'utf8'); expect(t).toContain("var STORAGE_SDK = '../vendor/firebase/10.12.0/firebase-storage.js'"); expect(t).not.toMatch(/gstatic\.com\/firebasejs/);
  });
});

describe('tmAuthKaare — M1m-laajennus (resolveri parametrina)', () => {
  const authSdk = () => { const loki = []; return { loki, sendPasswordResetEmail: async (a, e, o) => { loki.push(['reset', e, o]); }, signInWithPopup: async (a, p, r) => { loki.push(['popup', p.nimi, r]); return { user: 1 }; }, signInWithRedirect: async (a, p, r) => { loki.push(['redirect', p.nimi, r]); }, getRedirectResult: async (a, r) => { loki.push(['grr', r]); return sdkTulos.v; }, signOut: async () => {}, onAuthStateChanged: () => () => {} }; };
  const sdkTulos = { v: null }; const auth = { currentUser: null };
  it('sendPasswordResetEmail, signInWithPopup/Redirect, getRedirectResult: resolveri kutsun argumenttina (ei käynnistysresolveria); oletus opts.resolveri', async () => {
    const sdk = authSdk(), k = K.tmAuthKaare(sdk, auth), P = { nimi: 'google' };
    await k.sendPasswordResetEmail('a@b'); await k.signInWithPopup(P, 'RES'); await k.signInWithRedirect(P, 'RES2'); sdkTulos.v = { user: 2 }; expect(await k.getRedirectResult('RES3')).toEqual({ user: 2 });
    await K.tmAuthKaare(sdk, auth, { resolveri: 'OLETUS' }).signInWithPopup(P); await K.tmAuthKaare(sdk, auth, { resolveri: 'OLETUS' }).signInWithPopup(P, 'YLI');
    expect(sdk.loki).toEqual([['reset', 'a@b', undefined], ['popup', 'google', 'RES'], ['redirect', 'google', 'RES2'], ['grr', 'RES3'], ['popup', 'google', 'OLETUS'], ['popup', 'google', 'YLI']]);
    expect(() => k.signInAnonymously()).toThrow(TypeError); expect(() => k.createUserWithEmailAndPassword()).toThrow(TypeError);   // edelleen tuntematon = TypeError
  });
  it('SDK:sta puuttuva kutsu → selvä virhe', () => {
    const sdk = authSdk(); delete sdk.signInWithPopup; expect(() => K.tmAuthKaare(sdk, auth).signInWithPopup({})).toThrow(/puuttuu signInWithPopup/);
  });
});

describe('Google-redirectin lippu (muistio §2.3)', () => {
  const muisti = () => { const d = {}; return { d, setItem: (k, v) => { d[k] = String(v); }, getItem: (k) => (k in d ? d[k] : null), removeItem: (k) => { delete d[k]; } }; };
  it('aseta → kesken → tyhjenna; avain sessionStorage.tm_google_redirect; ei storagea → ei heitä', () => {
    const st = muisti(), l = K.tmGoogleRedirect(st); expect(l.kesken()).toBe(false); l.aseta(); expect(st.d).toEqual({ tm_google_redirect: '1' }); expect(l.kesken()).toBe(true); l.tyhjenna(); expect(l.kesken()).toBe(false);
    const rikki = { setItem() { throw new Error('esto'); }, getItem() { throw new Error('esto'); }, removeItem() { throw new Error('esto'); } }, r = K.tmGoogleRedirect(rikki); r.aseta(); expect(r.kesken()).toBe(false); r.tyhjenna();
  });
  it('tmRedirectPaluu: lippu päällä → palasi=true + tulos, lippu pois; lippu pois → silti esilämmitys (getRedirectResult kutsutaan), palasi=false; virhe → lippu pois ja virhe näkyviin (palasi mukana)', async () => {
    const st = muisti(), l = K.tmGoogleRedirect(st), ak = (f) => ({ getRedirectResult: f });
    l.aseta(); const t = await K.tmRedirectPaluu(ak(async (res) => ({ user: 'u', res })), 'RES', st); expect(t).toEqual({ palasi: true, tulos: { user: 'u', res: 'RES' } }); expect(l.kesken()).toBe(false);
    const n = await K.tmRedirectPaluu(ak(async () => null), 'RES', st); expect(n).toEqual({ palasi: false, tulos: null });
    l.aseta(); const e = await K.tmRedirectPaluu(ak(async () => { throw Object.assign(new Error('x'), { code: 'auth/network-request-failed' }); }), 'RES', st).catch((x) => x); expect(e.code).toBe('auth/network-request-failed'); expect(e.palasi).toBe(true); expect(l.kesken()).toBe(false);
  });
});

describe('tmCompatShimmi — window.firebase-yhteensopiva pinta', () => {
  it('auth() + auth.GoogleAuthProvider (new + setCustomParameters), app().functions(region), firestore() + FieldValue/Timestamp/FieldPath, storage(); ei firebase.functions()', async () => {
    const sdk = tynka(); sdk.getFunctions = (app, region) => ({ region }); sdk.httpsCallable = (f, n) => async (d) => ({ data: { f: f.region, n, d } });
    const kaare = K.tmFirestoreKaare(sdk, { fs: 1 }), authKaare = K.tmAuthKaare({ onAuthStateChanged: () => () => {}, signOut: async () => {} }, { currentUser: { uid: 'u' } });
    class GAP { constructor() { this.nimi = 'google'; } setCustomParameters(p) { this.p = p; return this; } }
    const m = { nimi: 'storage' }, firebase = K.tmCompatShimmi({ GoogleAuthProvider: GAP, kaare, auth: authKaare, funktiot: K.tmFunktiotKaare(sdk, {}), storage: K.tmStorageKaare({ nimi: 'app' }, { lataa: async () => m }) });
    expect(firebase.auth()).toBe(authKaare); expect(firebase.auth().currentUser.uid).toBe('u');
    const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); expect(p).toBeInstanceOf(GAP); expect(p.p).toEqual({ prompt: 'select_account' });
    expect(await firebase.app().functions('europe-west1').httpsCallable('paivitaListaYhteenveto')({ a: 1 })).toEqual({ data: { f: 'europe-west1', n: 'paivitaListaYhteenveto', d: { a: 1 } } });
    expect(firebase.firestore()).toBe(kaare.db); expect(firebase.firestore.FieldValue).toBe(kaare.FieldValue); expect(firebase.firestore.Timestamp).toBe(kaare.Timestamp); expect(firebase.firestore.FieldPath).toBe(kaare.FieldPath);
    expect(typeof firebase.firestore.FieldPath.documentId).toBe('function'); expect(typeof firebase.firestore.FieldValue.serverTimestamp).toBe('function');
    expect(typeof firebase.storage().ref('a/b').put).toBe('function'); expect(firebase.functions).toBeUndefined(); expect(firebase.initializeApp).toBeUndefined();
  });
  it('storage() ilman storage-kääretä → selvä virhe; shimmiä ei asenneta mihinkään sivulle (M1m)', () => {
    const sdk = tynka(); const f = K.tmCompatShimmi({ GoogleAuthProvider: class {}, kaare: K.tmFirestoreKaare(sdk, {}), auth: {}, funktiot: {} }); expect(() => f.storage()).toThrow(/storage-kääre puuttuu/);
    for (const h of ['TalentMaster_Master_v16.html', 'TalentMaster_Pelaaja_v7.html', 'TalentMaster_Vanhempi_v2.html', 'TalentMaster_VP_v25.html']) expect(readFileSync(new URL('../' + h, import.meta.url), 'utf8'), h).not.toMatch(/tmCompatShimmi|tmStorageKaare|tmRedirectPaluu/);
  });
  it('Pelaajan pinta ennallaan: vanhat vientinimet + lisäykset; Master kytketään kääreeseen M2m:ssä (lib/tm_master_alusta.js)', () => {
    expect(Object.keys(K).sort()).toEqual(['tmAuthKaare', 'tmCompatShimmi', 'tmFirestoreKaare', 'tmFunktiotKaare', 'tmGoogleRedirect', 'tmRedirectPaluu', 'tmStorageKaare']);
    expect(readFileSync(new URL('../TalentMaster_Master_v16.html', import.meta.url), 'utf8'), 'M2m: Master lataa kääreen').toContain('lib/tm_firestore_kaare.js');
  });
});
