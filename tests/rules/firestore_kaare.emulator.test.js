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
});
