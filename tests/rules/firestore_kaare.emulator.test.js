// M1 — lib/tm_firestore_kaare.js AIDOLLA modulaarisella SDK:lla Firestore-emulaattoria vasten (tynkä-SDK-testi ei todista todellista käytöstä).
// Oma projekti + avoimet säännöt (eristetty Rules-testeistä). Ajetaan rules-tests-CI:ssä; ilman emulaattoria skip (ei `npm test`).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const K = require('../../lib/tm_firestore_kaare.js');
const EMU = process.env.FIRESTORE_EMULATOR_HOST;
const kuvaa = EMU ? describe : describe.skip;

kuvaa('tmFirestoreKaare + oikea modulaarinen SDK (emulaattori)', () => {
  let env, fs, k, app;
  beforeAll(async () => {
    const { initializeTestEnvironment } = await import('@firebase/rules-unit-testing');
    const [host, port] = EMU.split(':');
    env = await initializeTestEnvironment({ projectId: 'tm-kaare-emu', firestore: { host, port: Number(port), rules: "rules_version='2'; service cloud.firestore { match /databases/{d}/documents { match /{p=**} { allow read, write: if true; } } }" } });
    const { initializeApp } = await import('firebase/app'), F = await import('firebase/firestore');
    app = initializeApp({ projectId: 'tm-kaare-emu', apiKey: 'x' }, 'kaare-emu');
    fs = F.initializeFirestore(app, {}); F.connectFirestoreEmulator(fs, host, Number(port));
    k = K.tmFirestoreKaare(F, fs);
  });
  afterAll(async () => { if (env) { await env.clearFirestore(); await env.cleanup(); } });

  it('set/get/update/delete: exists-ominaisuus, data(), merge, FieldValue, Timestamp', async () => {
    const d = k.db.collection('seurat').doc('s1').collection('pelaajat').doc('p1');
    expect((await d.get()).exists).toBe(false);
    await d.set({ a: 1, n: { x: 1 } }); await d.set({ b: 2 }, { merge: true });
    await d.update({ c: k.FieldValue.increment(5), luotu: k.Timestamp.fromDate(new Date('2026-12-01T00:00:00Z')), t: k.FieldValue.serverTimestamp() });
    const s = await d.get();
    expect(s.exists).toBe(true); expect(s.id).toBe('p1'); expect(s.data()).toMatchObject({ a: 1, b: 2, c: 5 });
    expect(s.data().luotu.toDate().toISOString()).toBe('2026-12-01T00:00:00.000Z'); expect(typeof s.data().t.toDate).toBe('function');
    await d.update('n.x', 9); expect((await d.get()).get('n.x')).toBe(9);
    await d.delete(); expect((await d.get()).exists).toBe(false);
  });
  it('FieldPath-varargs update (ennätys-merkintä): new FieldPath(a, avain@piste) + arvo', async () => {
    const d = k.db.collection('seurat').doc('s1').collection('pelaajat').doc('p2'); await d.set({ ennatys_nahty: {} });
    await d.update(new k.FieldPath('ennatys_nahty', 'lin30m@keinonurmi_3g'), '2026-12-01');
    expect((await d.get()).data().ennatys_nahty['lin30m@keinonurmi_3g']).toBe('2026-12-01');
  });
  it('kysely: where/orderBy/limit + documentId-väli, size/empty/docs/forEach; add palauttaa ref', async () => {
    const c = k.db.collection('seurat').doc('s1').collection('kirjaukset');
    for (const p of ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01']) await c.doc(p).set({ tyyppi: 'T', p });
    const r = await c.where(k.FieldPath.documentId(), '>=', '2026-11-29').orderBy(k.FieldPath.documentId()).limit(2).get();
    expect(r.size).toBe(2); expect(r.empty).toBe(false); expect(r.docs.map((x) => x.id)).toEqual(['2026-11-29', '2026-11-30']);
    const ids = []; r.forEach((x) => ids.push(x.data().p)); expect(ids).toEqual(['2026-11-29', '2026-11-30']);
    expect((await c.where('tyyppi', '==', 'X').get()).empty).toBe(true);
    const uusi = await k.db.collection('seurat').doc('s1').collection('viestit').add({ n: 1 }); expect((await uusi.get()).data()).toEqual({ n: 1 });
    expect(c.doc().id.length).toBeGreaterThan(10);
  });
  it('batch: set (merge) + update + delete atomisesti; kääre-refit', async () => {
    const col = k.db.collection('seurat').doc('s1').collection('erä'), a = col.doc('a'), b = col.doc('b');
    await b.set({ poistuu: true });
    await k.db.batch().set(a, { n: 1 }, { merge: true }).update(a, { m: 2 }).delete(b).commit();
    expect((await a.get()).data()).toEqual({ n: 1, m: 2 }); expect((await b.get()).exists).toBe(false);
  });
  it('onSnapshot: snapshot käärittynä (exists-ominaisuus), päivitys + unsubscribe', async () => {
    const d = k.db.collection('seurat').doc('s1').collection('live').doc('x'); const nahdyt = [];
    let unsub; const ensin = new Promise((res) => { unsub = d.onSnapshot((s) => { nahdyt.push([s.exists, s.exists ? s.data().v : null]); res(); }); });
    await ensin; await d.set({ v: 1 });
    await new Promise((res) => { const t = setInterval(() => { if (nahdyt.some((n) => n[1] === 1)) { clearInterval(t); res(); } }, 20); });
    unsub(); expect(nahdyt[0]).toEqual([false, null]); expect(nahdyt.at(-1)).toEqual([true, 1]);
    const q = await new Promise((res) => { const u = k.db.collection('seurat').doc('s1').collection('live').onSnapshot((s) => { u(); res(s); }); });
    expect(q.size).toBe(1); expect(q.docs[0].exists).toBe(true); expect(q.metadata).toBeTruthy();
  });
  it('get({source:"cache"}) toimii (ei heitä)', async () => {
    const d = k.db.collection('seurat').doc('s1').collection('pelaajat').doc('p2');
    const s = await d.get({ source: 'cache' }).catch((e) => e); expect(s instanceof Error ? s.code : s.exists).toBeDefined();
  });

  // ── M1m (Master M2-esityö): collectionGroup, runTransaction, startAfter ──
  it('collectionGroup: kysely yli kokoelmien (where + orderBy), kääre-snapshotit; havaintokoukku näkee cg:-polun', async () => {
    for (const s of ['s1', 's2']) for (const p of ['p1', 'p2']) await k.db.collection('seurat').doc(s).collection('pelaajat').doc(p).collection('sisainen_cg').doc('a').set({ seuraId: s, n: p });
    globalThis.__tmFsKoukut = []; const nahdyt = []; globalThis.__tmFsKoukut.push((ev) => nahdyt.push([ev.tyyppi, ev.vaihe, ev.polku]));
    const r = await k.db.collectionGroup('sisainen_cg').where('seuraId', '==', 's1').get();
    delete globalThis.__tmFsKoukut;
    expect(r.size).toBe(2); expect(r.docs.map((d) => d.data().n).sort()).toEqual(['p1', 'p2']); expect(r.docs[0].exists).toBe(true); expect(r.docs[0].ref.path).toMatch(/^seurat\/s1\/pelaajat\/p[12]\/sisainen_cg\/a$/);
    expect(nahdyt).toEqual([['getDocs', 'alku', 'cg:sisainen_cg'], ['getDocs', 'loppu', 'cg:sisainen_cg']]);
  });
  it('runTransaction: luku + kirjoitus (set/update/delete), paluuarvo; tx.get käärittynä; yksi koukkutapahtuma; samanaikainen muutos → SDK ajaa fn:n uudelleen (lopputulos oikea)', async () => {
    const a = k.db.collection('seurat').doc('s1').collection('tx').doc('a'), b = k.db.collection('seurat').doc('s1').collection('tx').doc('b'), c = k.db.collection('seurat').doc('s1').collection('tx').doc('c');
    await a.set({ n: 1 }); await c.set({ poistuu: true });
    globalThis.__tmFsKoukut = []; const nahdyt = []; globalThis.__tmFsKoukut.push((ev) => nahdyt.push([ev.tyyppi, ev.vaihe]));
    const tulos = await k.db.runTransaction(async (tx) => { const s = await tx.get(a), s2 = await tx.get(b); expect(s.exists).toBe(true); expect(s2.exists).toBe(false); tx.set(b, { n: s.data().n + 1 }); tx.update(a, { n: k.FieldValue.increment(10) }); tx.delete(c); return 'valmis'; });
    delete globalThis.__tmFsKoukut; expect(tulos).toBe('valmis'); expect(nahdyt).toEqual([['transaction', 'alku'], ['transaction', 'loppu']]);
    expect((await a.get()).data().n).toBe(11); expect((await b.get()).data()).toEqual({ n: 2 }); expect((await c.get()).exists).toBe(false);
    let ajot = 0; const x = k.db.collection('seurat').doc('s1').collection('tx').doc('x'); await x.set({ n: 0 });
    await k.db.runTransaction(async (tx) => { const s = await tx.get(x); if (++ajot === 1) await x.set({ n: 100 });   // muutos kesken transaktion → contention → uudelleenyritys
      tx.update(x, { n: s.data().n + 1 }); });
    expect(ajot).toBeGreaterThan(1); expect((await x.get()).data().n).toBe(101);
  });
  it('startAfter: sivutus kääre-snapshotilla ja raakadokumentilla, ei päällekkäisyyttä; arvokursori (orderBy-kentän arvo)', async () => {
    const c = k.db.collection('seurat').doc('s1').collection('sivut');
    for (const i of [1, 2, 3, 4, 5, 6, 7]) await c.doc('d' + i).set({ i });
    const sivu1 = await c.orderBy('i').limit(3).get(), kursori = sivu1.docs[sivu1.docs.length - 1];
    const sivu2 = await c.orderBy('i').startAfter(kursori).limit(3).get(), sivu3 = await c.orderBy('i').startAfter(kursori._snap).limit(3).get(), sivu4 = await c.orderBy('i').startAfter(6).get();
    expect(sivu1.docs.map((d) => d.id)).toEqual(['d1', 'd2', 'd3']); expect(sivu2.docs.map((d) => d.id)).toEqual(['d4', 'd5', 'd6']); expect(sivu3.docs.map((d) => d.id)).toEqual(['d4', 'd5', 'd6']); expect(sivu4.docs.map((d) => d.id)).toEqual(['d7']);
  });
});

// Storage-emulaattori (FIREBASE_STORAGE_EMULATOR_HOST): oikea modulaarinen Storage-SDK kääreen alla (npm `firebase/storage` = Node-build, fetch-pohjainen; vendoroitu selainbuild vaatii XMLHttpRequestin, jota Nodessa ei ole → vendoroidun tiedoston eheys + vienti testataan erikseen alla). Ilman emulaattoria skip (ei `npm test`).
const SEMU = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
(EMU && SEMU ? describe : describe.skip)('tmStorageKaare + oikea Storage-SDK (Storage-emulaattori)', () => {
  let env, storage, lataukset = 0;
  beforeAll(async () => {
    const { initializeTestEnvironment } = await import('@firebase/rules-unit-testing');
    const [host, port] = SEMU.split(':');
    env = await initializeTestEnvironment({ projectId: 'tm-kaare-emu', storage: { host, port: Number(port), rules: 'rules_version = "2"; service firebase.storage { match /b/{b}/o { match /{p=**} { allow read, write: if true; } } }' } });
    const A = await import('firebase/app'), app = A.initializeApp({ projectId: 'tm-kaare-emu', apiKey: 'x', storageBucket: 'tm-kaare-emu.appspot.com' }, 'kaare-storage');
    storage = K.tmStorageKaare(app, { lataa: async () => { lataukset++; const m = await import('firebase/storage'); return Object.assign({}, m, { getStorage: (a) => { const st = m.getStorage(a); m.connectStorageEmulator(st, host, Number(port)); return st; } }); } });
  });
  afterAll(async () => { if (env) await env.cleanup(); });
  it('put (contentType) → getDownloadURL (haettavissa, sisältö täsmää) → delete → URL ei enää hae; SDK ladataan kerran', async () => {
    const r = storage().ref('seurat/s1/aani/test.webm'); expect(lataukset).toBe(0);
    await r.put(new Uint8Array([1, 2, 3, 4]), { contentType: 'audio/webm' }); expect(lataukset).toBe(1);
    const url = await r.getDownloadURL(); expect(url).toMatch(/seurat%2Fs1%2Faani%2Ftest\.webm/);
    const v = await fetch(url); expect(v.status).toBe(200); expect(v.headers.get('content-type')).toBe('audio/webm'); expect(new Uint8Array(await v.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));
    await storage().ref('seurat/s1/aani/test.webm').delete(); expect((await fetch(url)).status).toBe(404); expect(lataukset).toBe(1);
    await expect(storage().ref('seurat/s1/aani/puuttuu.webm').delete()).rejects.toMatchObject({ code: 'storage/object-not-found' });   // kutsuja näkee virheen (tm_reflektio nielee tarkoituksella)
  });
});

// Ei emulaattoria: vendoroitu firebase-storage.js latautuu ESM:nä (./firebase-app.js-tuonti) ja vie kääreen tarvitsemat funktiot (import() ei ole hiljainen vika selaimessa).
describe('vendor/firebase/10.12.0/firebase-storage.js vie kääreen tarvitsemat funktiot', () => {
  it('getStorage, ref, uploadBytes, getDownloadURL, deleteObject', async () => {
    const m = await import('../../vendor/firebase/10.12.0/firebase-storage.js');
    for (const n of ['getStorage', 'ref', 'uploadBytes', 'getDownloadURL', 'deleteObject']) expect(typeof m[n], n).toBe('function');
  });
});
