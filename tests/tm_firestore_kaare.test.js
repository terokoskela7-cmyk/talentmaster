/**
 * lib/tm_firestore_kaare.js — compat-muotoinen kääre modulaarisen SDK:n päälle (M1). Tynkä-SDK kirjaa kutsut (tämä testi: delegointi, muodot,
 * poikkeukset). Aito käytös oikeaa modulaarista SDK:ta vasten: tests/rules/firestore_kaare.emulator.test.js (emulaattori, CI rules-tests).
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const K = createRequire(import.meta.url)('../lib/tm_firestore_kaare.js');

function tynkaSdk() {
  const loki = [];
  const ref = (path, extra) => Object.assign({ path, id: path.split('/').pop(), kind: path.split('/').length % 2 ? 'col' : 'doc' }, extra);
  const snap = (path, data) => ({ id: path.split('/').pop(), ref: ref(path, { parent: ref(path.split('/').slice(0, -1).join('/')) }), metadata: { fromCache: false }, exists: () => data != null, data: () => data, get: (k) => (data || {})[k] });
  const qsnap = (docs) => ({ docs, size: docs.length, empty: docs.length === 0, metadata: { fromCache: true } });
  const kirjaa = (n) => (...a) => { loki.push([n, ...a]); };
  const sdk = {
    loki,
    collection: (p, ...r) => { const s = (p.fs ? '' : p.path + '/') + r.join('/'); loki.push(['collection', s]); return ref(s); },
    doc: (p, ...r) => { const alku = p.fs ? '' : (p.path || p); const s = alku + (alku && r.length ? '/' : '') + (r.length ? r.join('/') : ''); const polku = r.length ? s : (s + '/AUTOID'); loki.push(['doc', polku]); return ref(polku, { parent: ref(polku.split('/').slice(0, -1).join('/')) }); },
    getDoc: async (r) => snap(r.path, r.path.endsWith('/puuttuu') ? null : { a: 1 }),
    getDocs: async (q) => qsnap([snap('x/1', { n: 1 }), snap('x/2', { n: 2 })]),
    getDocFromCache: async (r) => snap(r.path, { c: 1 }), getDocsFromCache: async () => qsnap([]),
    getDocFromServer: async (r) => snap(r.path, { s: 1 }), getDocsFromServer: async () => qsnap([snap('x/9', { s: 9 })]),
    setDoc: async (...a) => { loki.push(['setDoc', a[0].path, ...a.slice(1)]); },
    updateDoc: async (...a) => { loki.push(['updateDoc', a[0].path, ...a.slice(1)]); },
    deleteDoc: async (r) => { loki.push(['deleteDoc', r.path]); },
    addDoc: async (c, d) => { loki.push(['addDoc', c.path, d]); return ref(c.path + '/uusi'); },
    query: (q, ...ehdot) => { loki.push(['query', q.path || q.base, ehdot.map((e) => e.t + ':' + e.a.join(','))]); return { base: q.path || q.base, ehdot }; },
    where: (f, op, v) => ({ t: 'where', a: [String(f && f.nimi || f), op, v] }), orderBy: (...a) => ({ t: 'orderBy', a }), limit: (n) => ({ t: 'limit', a: [n] }),
    onSnapshot: (r, opts, next, err) => { loki.push(['onSnapshot', r.path || r.base, opts]); sdk._next = next; sdk._err = err; return () => loki.push(['unsub']); },
    writeBatch: () => { const b = { set: (...a) => loki.push(['b.set', a[0].path, ...a.slice(1)]), update: (...a) => loki.push(['b.update', a[0].path, ...a.slice(1)]), delete: (r) => loki.push(['b.delete', r.path]), commit: async () => { loki.push(['b.commit']); } }; return b; },
    serverTimestamp: () => ({ sentinel: 'ts' }), arrayUnion: (...a) => ({ sentinel: 'union', a }), arrayRemove: (...a) => ({ sentinel: 'remove', a }), increment: (n) => ({ sentinel: 'inc', n }), deleteField: () => ({ sentinel: 'del' }),
    FieldPath: class { constructor(...p) { this.nimi = p.join('.'); this.osat = p; } }, documentId: () => ({ nimi: '__name__' }), Timestamp: { fromDate: (d) => ({ ts: d }) },
    getFunctions: (app, region) => ({ app, region }), httpsCallable: (f, n, o) => { loki.push(['httpsCallable', f.region, n, o]); return async (d) => ({ data: { echo: d } }); }
  };
  return sdk;
}
const luo = () => { const sdk = tynkaSdk(); return { sdk, loki: sdk.loki, ...K.tmFirestoreKaare(sdk, { fs: 'instanssi' }) }; };

describe('tmFirestoreKaare — compat-muoto modulaarisen päällä', () => {
  it('db.collection().doc().collection().doc() → polku; id/path/parent kuten compat', () => {
    const { db } = luo();
    const d = db.collection('seurat').doc('s1').collection('pelaajat').doc('p1');
    expect(d.id).toBe('p1'); expect(d.path).toBe('seurat/s1/pelaajat/p1');
    expect(d.parent.path).toBe('seurat/s1/pelaajat'); expect(d.parent.id).toBe('pelaajat');
    expect(db.doc('seurat/s1').path).toBe('seurat/s1');
    expect(db.collection('seurat').parent).toBeNull();
  });
  it('DocSnapshot: exists on OMINAISUUS (ei metodi), id, data(), get(), ref, metadata', async () => {
    const { db } = luo();
    const s = await db.collection('a').doc('b').get();
    expect(s.exists).toBe(true); expect(typeof s.exists).toBe('boolean');
    expect(s.id).toBe('b'); expect(s.data()).toEqual({ a: 1 }); expect(s.get('a')).toBe(1); expect(s.ref.path).toBe('a/b'); expect(s.metadata.fromCache).toBe(false);
    const p = await db.collection('a').doc('puuttuu').get();
    expect(p.exists).toBe(false); expect(p.data()).toBeNull();
  });
  it('QuerySnapshot: docs (kääritty), size, empty, forEach, metadata.fromCache', async () => {
    const { db } = luo();
    const q = await db.collection('x').where('n', '>', 0).orderBy('n', 'desc').limit(2).get();
    expect(q.size).toBe(2); expect(q.empty).toBe(false); expect(q.docs[0].exists).toBe(true); expect(q.docs[0].data()).toEqual({ n: 1 });
    const ids = []; q.forEach((d) => ids.push(d.id)); expect(ids).toEqual(['1', '2']);
  });
  it('where/orderBy/limit ketjuuntuvat (query-kutsut modulaarisella); orderBy ilman suuntaa ei lisää undefined-argumenttia', async () => {
    const { db, sdk, loki } = luo();
    await db.collection('x').where('a', '==', 1).where('b', 'in', [1, 2]).orderBy('c').limit(5).get();
    const kyselyt = loki.filter((l) => l[0] === 'query').map((l) => l[2][0]);
    expect(kyselyt).toEqual(['where:a,==,1', 'where:b,in,1,2', 'orderBy:c', 'limit:5']);
  });
  it('FieldPath.documentId() ja new FieldPath(a,b) välittyvät where/update-kutsuun', async () => {
    const { db, FieldPath, loki } = luo();
    await db.collection('x').where(FieldPath.documentId(), '>=', '2026-01-01').get();
    expect(loki.find((l) => l[0] === 'query')[2]).toEqual(['where:__name__,>=,2026-01-01']);
    const fp = new FieldPath('ennatys_nahty', 'lin30m@keinonurmi_3g');
    expect(fp.osat).toEqual(['ennatys_nahty', 'lin30m@keinonurmi_3g']);
    await db.collection('x').doc('y').update(fp, '2026-12-01');
    expect(loki.find((l) => l[0] === 'updateDoc')).toEqual(['updateDoc', 'x/y', fp, '2026-12-01']);
  });
  it('set: ilman optiota EI välitä undefined-argumenttia; {merge}/{mergeFields} välittyy; update(obj) ja update(kenttä,arvo,…)', async () => {
    const { db, loki } = luo(); const d = db.collection('x').doc('y');
    await d.set({ a: 1 }); await d.set({ b: 2 }, { merge: true }); await d.set({ c: 3 }, { mergeFields: ['c'] });
    await d.update({ n: 1 }); await d.update('a', 1, 'b', 2); await d.delete();
    expect(loki.filter((l) => l[0] === 'setDoc')).toEqual([['setDoc', 'x/y', { a: 1 }], ['setDoc', 'x/y', { b: 2 }, { merge: true }], ['setDoc', 'x/y', { c: 3 }, { mergeFields: ['c'] }]]);
    expect(loki.filter((l) => l[0] === 'updateDoc')).toEqual([['updateDoc', 'x/y', { n: 1 }], ['updateDoc', 'x/y', 'a', 1, 'b', 2]]);
    expect(loki.some((l) => l[0] === 'deleteDoc' && l[1] === 'x/y')).toBe(true);
  });
  it('collection.add palauttaa DocRef-kääreen (id, path, get/set)', async () => {
    const { db } = luo();
    const r = await db.collection('x').add({ a: 1 });
    expect(r.id).toBe('uusi'); expect(r.path).toBe('x/uusi'); expect(typeof r.get).toBe('function');
  });
  it('doc() ilman id:tä → automaattinen id (modulaarinen doc(col))', () => {
    const { db } = luo(); expect(db.collection('x').doc().path).toBe('x/AUTOID');
  });
  it('get({source}) valitsee cache/server-version; muuten normaali', async () => {
    const { db } = luo(); const d = db.collection('x').doc('y');
    expect((await d.get({ source: 'cache' })).data()).toEqual({ c: 1 }); expect((await d.get({ source: 'server' })).data()).toEqual({ s: 1 });
    expect((await db.collection('x').get({ source: 'server' })).docs[0].data()).toEqual({ s: 9 });
  });
  it('onSnapshot: (next,err) | (opts,next,err) | ({next,error}); snapshot käärittynä; palauttaa unsubscriben', async () => {
    const { db, sdk, loki } = luo(); const saadut = [];
    const u1 = db.collection('x').onSnapshot((s) => saadut.push(['q', s.size, s.metadata.fromCache, s.docs[0].exists]), () => {});
    sdk._next({ docs: [{ id: '1', ref: { path: 'x/1', parent: { path: 'x' } }, metadata: {}, exists: () => true, data: () => ({}), get: () => 1 }], size: 1, empty: false, metadata: { fromCache: true } });
    expect(saadut).toEqual([['q', 1, true, true]]);
    db.collection('x').doc('y').onSnapshot({ includeMetadataChanges: true }, () => {}, () => {});
    expect(loki.filter((l) => l[0] === 'onSnapshot')[1][2]).toEqual({ includeMetadataChanges: true });
    const k = []; db.collection('x').onSnapshot({ next: (s) => k.push(s.size), error: () => {} });
    sdk._next({ docs: [], size: 0, empty: true, metadata: {} }); expect(k).toEqual([0]);
    u1(); expect(loki.some((l) => l[0] === 'unsub')).toBe(true);
  });
  it('batch: set/update/delete/commit; kääre-ref puretaan; ketjutettava', async () => {
    const { db, loki } = luo(); const a = db.collection('x').doc('a'), b = db.collection('x').doc('b');
    const bt = db.batch(); bt.set(a, { n: 1 }, { merge: true }).set(b, { n: 2 }).update(a, { m: 1 }).delete(b);
    await bt.commit();
    expect(loki.filter((l) => l[0].startsWith('b.'))).toEqual([['b.set', 'x/a', { n: 1 }, { merge: true }], ['b.set', 'x/b', { n: 2 }], ['b.update', 'x/a', { m: 1 }], ['b.delete', 'x/b'], ['b.commit']]);
  });
  it('FieldValue + Timestamp: serverTimestamp/arrayUnion/arrayRemove/increment/delete + Timestamp.fromDate välittyvät', () => {
    const { FieldValue, Timestamp } = luo();
    expect(FieldValue.serverTimestamp()).toEqual({ sentinel: 'ts' }); expect(FieldValue.arrayUnion(1, 2)).toEqual({ sentinel: 'union', a: [1, 2] });
    expect(FieldValue.arrayRemove(3)).toEqual({ sentinel: 'remove', a: [3] }); expect(FieldValue.increment(2)).toEqual({ sentinel: 'inc', n: 2 }); expect(FieldValue.delete()).toEqual({ sentinel: 'del' });
    expect(Timestamp.fromDate(new Date(0)).ts).toEqual(new Date(0));
  });
  it('tukematon kutsu heittää näkyvästi (TypeError), ei hiljaista undefinediä; tuntematon SDK-funktio → selvä virhe', () => {
    const { db } = luo();
    expect(() => db.collection('x').endBefore(1)).toThrow(TypeError); expect(() => db.enablePersistence()).toThrow(TypeError);   // M1m: startAfter + runTransaction tuettu (tm_firestore_kaare_m1m.test.js) → tukematon esimerkki vaihdettu
    expect(() => db.collection('x').doc('y').withConverter()).toThrow(TypeError);
    const sdk = tynkaSdk(); delete sdk.getDocFromCache;
    expect(() => K.tmFirestoreKaare(sdk, {}).db.collection('x').doc('y').get({ source: 'cache' })).toThrow(/puuttuu getDoc/);
  });
});

describe('tmFunktiotKaare — app.functions(region).httpsCallable(nimi)', () => {
  it('region välittyy, tulos { data }; opts vain jos annettu', async () => {
    const sdk = tynkaSdk(); const app = { nimi: 'tm-pelaaja' };
    const f = K.tmFunktiotKaare(sdk, app);
    const r = await f.functions('europe-west1').httpsCallable('pelaajaKirjaudu')({ pin: '123456' });
    expect(r).toEqual({ data: { echo: { pin: '123456' } } });
    expect(sdk.loki.find((l) => l[0] === 'httpsCallable')).toEqual(['httpsCallable', 'europe-west1', 'pelaajaKirjaudu', undefined]);
    f.functions('europe-west1').httpsCallable('x', { timeout: 5 }); expect(sdk.loki.filter((l) => l[0] === 'httpsCallable')[1][3]).toEqual({ timeout: 5 });
  });
});

describe('lib-vartija', () => {
  it('kytketty vain Pelaajaan (M2); Vanhempi_v2 vasta M3:ssa', () => {
    expect(readFileSync(new URL('../TalentMaster_Pelaaja_v7.html', import.meta.url), 'utf8')).toContain('lib/tm_firestore_kaare.js');
    expect(readFileSync(new URL('../TalentMaster_Vanhempi_v2.html', import.meta.url), 'utf8')).not.toContain('tm_firestore_kaare');
  });
});

describe('tmAuthKaare (M2)', () => {
  it('delegoi Auth-kutsut modulaariselle SDK:lle ja välittää currentUserin', async () => {
    const K = require('../lib/tm_firestore_kaare.js'), kutsut = [], auth = { currentUser: { uid: 'u1' } };
    const sdk = { onAuthStateChanged: (a, n) => { kutsut.push(['osc', a === auth]); n(auth.currentUser); return () => {}; }, signInWithCustomToken: async (a, t) => { kutsut.push(['sict', t]); return { user: { uid: 'u1' } }; },
      signInWithEmailAndPassword: async (a, e, p) => { kutsut.push(['siwep', e, p]); return {}; }, signOut: async (a) => { kutsut.push(['so', a === auth]); } };
    const k = K.tmAuthKaare(sdk, auth); let nahty = null;
    k.onAuthStateChanged((u) => { nahty = u; });
    await k.signInWithCustomToken('tok'); await k.signInWithEmailAndPassword('a@b', 'x'); await k.signOut();
    expect(nahty.uid).toBe('u1'); expect(k.currentUser.uid).toBe('u1');
    expect(kutsut).toEqual([['osc', true], ['sict', 'tok'], ['siwep', 'a@b', 'x'], ['so', true]]);
    expect(() => k.signInAnonymously()).toThrow(TypeError);   // ei tuettu → ei hiljaista undefinediä
  });
});
