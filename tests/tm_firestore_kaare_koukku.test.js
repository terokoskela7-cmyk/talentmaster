/**
 * lib/tm_firestore_kaare.js — havainnointikoukku (window.__tmFsKoukut): yksi koukku, jota käyttävät savutestin kirjoitusvartija ja kuorma-mittari M2-Pelaajalle.
 * Tynkä-SDK; ei Firebasea. Aito selainajo: tests/savutesti_vartija_m2_selain.test.js ja tests/kuorma_mittaus_m2_selain.test.js.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';
const K = createRequire(import.meta.url)('../lib/tm_firestore_kaare.js');

function tynka() {
  const ref = (path) => ({ path, id: path.split('/').pop() });
  const snap = (path, data) => ({ id: path.split('/').pop(), ref: ref(path), metadata: { fromCache: false }, exists: () => data != null, data: () => data, get: (k) => (data || {})[k] });
  const sdk = {
    collection: (p, ...r) => ref((p.fs ? '' : p.path + '/') + r.join('/')), doc: (p, ...r) => ref((p.fs ? '' : p.path + '/') + (r.length ? r.join('/') : 'AUTOID')),
    getDoc: async (r) => snap(r.path, { a: 1 }), getDocs: async () => ({ docs: [snap('x/1', { n: 1 }), snap('x/2', { n: 2 })], size: 2, empty: false, metadata: {} }),
    setDoc: async () => {}, updateDoc: async () => {}, deleteDoc: async () => {}, addDoc: async (c) => ref(c.path + '/uusi'),
    query: (q) => q, where: () => ({}), orderBy: () => ({}), limit: () => ({}),
    onSnapshot: (r, o, next, err) => { sdk._next = next; sdk._err = err; return () => { sdk._unsub = true; }; },
    writeBatch: () => { const b = { set() {}, update() {}, delete() {}, commit: async () => { sdk._commit = (sdk._commit || 0) + 1; } }; return b; },
    serverTimestamp: () => ({}), Timestamp: {}, FieldPath: class {}, documentId: () => ({})
  };
  return sdk;
}
const luo = () => { const sdk = tynka(); return { sdk, ...K.tmFirestoreKaare(sdk, { fs: 1 }) }; };
const tapahtumat = [];
const kuuntelija = (ev) => { tapahtumat.push(Object.assign({}, ev)); };
afterEach(() => { delete globalThis.__tmFsKoukut; tapahtumat.length = 0; });

describe('havainnointikoukku — ei vaikutusta ilman kuuntelijoita (tuotanto)', () => {
  it('ei __tmFsKoukut-taulukkoa / tyhjä taulukko → kutsut toimivat, mitään ei ilmoiteta', async () => {
    const { db, sdk } = luo();
    await db.collection('a').doc('b').set({ x: 1 }); await db.collection('a').get(); await db.collection('a').doc('b').get();
    globalThis.__tmFsKoukut = [];
    await db.collection('a').doc('b').update({ x: 2 });
    const b = db.batch(); b.set(db.doc('a/b'), { y: 1 }); await b.commit();
    expect(sdk._commit).toBe(1); expect(tapahtumat).toEqual([]);
  });
  it('onSnapshot ilman kuuntelijoita palauttaa SDK:n oman unsubscribe-funktion sellaisenaan', () => {
    const { db, sdk } = luo(); const u = db.collection('a').onSnapshot(() => {});
    u(); expect(sdk._unsub).toBe(true);
  });
});

describe('havainnointikoukku — luvut', () => {
  it('get / getDocs: alku → loppu, n ja docs; polku; sama id', async () => {
    globalThis.__tmFsKoukut = [kuuntelija]; const { db } = luo();
    expect(tapahtumat[0]).toMatchObject({ vaihe: 'alustus', tyyppi: 'kaare' }); expect(globalThis.__tmFsKaareAlustettu).toBe(true);
    await db.collection('seurat/s1/pelaajat').doc('p1').get(); await db.collection('seurat/s1/pelaajat').where('a', '==', 1).get();
    const t = tapahtumat.slice(1).map((e) => [e.vaihe, e.tyyppi, e.polku, e.dokumentti, e.n]);
    expect(t).toEqual([['alku', 'get', 'seurat/s1/pelaajat/p1', true, undefined], ['loppu', 'get', 'seurat/s1/pelaajat/p1', true, 1], ['alku', 'getDocs', 'seurat/s1/pelaajat', false, undefined], ['loppu', 'getDocs', 'seurat/s1/pelaajat', false, 2]]);
    expect(tapahtumat[1].id).toBe(tapahtumat[2].id); expect(tapahtumat[4].docs.map((d) => d.data())).toEqual([{ n: 1 }, { n: 2 }]); expect(tapahtumat[2].t).toBeGreaterThanOrEqual(tapahtumat[1].t);
  });
  it('luvun virhe → vaihe virhe (heitto kuuntelijassa ei kaada lukua)', async () => {
    globalThis.__tmFsKoukut = [() => { throw new Error('kuuntelija rikki'); }, kuuntelija]; const { db, sdk } = luo();
    sdk.getDoc = async () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }); };
    await expect(db.doc('a/b').get()).rejects.toMatchObject({ code: 'permission-denied' });
    expect(tapahtumat.map((e) => e.vaihe)).toEqual(['alustus', 'alku', 'virhe']);
  });
  it('onSnapshot: alku, 1. snapshot = loppu (n = muutokset), seuraavat = paivitys, välimuisti merkitään; peruutus ennen 1. snapshotia = peruttu', () => {
    globalThis.__tmFsKoukut = [kuuntelija]; const { db, sdk } = luo(); tapahtumat.length = 0;
    const m = [{ doc: { id: '1', ref: { path: 'x/1' }, exists: () => true, data: () => ({ a: 1 }), metadata: {} } }];
    const u = db.collection('x').onSnapshot(() => {});
    sdk._next({ docChanges: () => m, exists: () => true, metadata: { fromCache: true }, docs: [] }); sdk._next({ docChanges: () => m.concat(m), metadata: { fromCache: false }, docs: [] }); u();
    expect(tapahtumat.map((e) => [e.vaihe, e.n, e.valimuistista])).toEqual([['alku', undefined, undefined], ['loppu', 1, true], ['paivitys', 2, false]]);
    const u2 = db.doc('x/1').onSnapshot(() => {}); tapahtumat.length = 0; u2(); expect(tapahtumat.map((e) => e.vaihe)).toEqual(['peruttu']);
  });
  it('onSnapshot-virhe ennen 1. snapshotia → virhe ja alkuperäinen virhekuuntelija kutsutaan', () => {
    globalThis.__tmFsKoukut = [kuuntelija]; const { db, sdk } = luo(); tapahtumat.length = 0; let saatu = null;
    db.collection('x').onSnapshot(() => {}, (e) => { saatu = e; });
    sdk._err({ code: 'permission-denied' }); expect(tapahtumat.map((e) => e.vaihe)).toEqual(['alku', 'virhe']); expect(saatu.code).toBe('permission-denied');
  });
});

describe('havainnointikoukku — kirjoitukset (esto)', () => {
  const esta = (ev) => { if (ev.vaihe === 'alku' && /^(set|update|delete|add|batch\.)/.test(ev.tyyppi)) throw new Error('ESTETTY'); };
  it('set/update/delete/add: kuuntelijan heitto estää kirjoituksen (Promise.reject), SDK:ta ei kutsuta; args mukana', async () => {
    globalThis.__tmFsKoukut = [kuvaus(), esta]; const { db, sdk } = luo(); let kutsuja = 0;
    for (const m of ['setDoc', 'updateDoc', 'deleteDoc', 'addDoc']) sdk[m] = async () => { kutsuja++; };
    await expect(db.doc('a/b').set({ x: 1 }, { merge: true })).rejects.toThrow('ESTETTY');
    await expect(db.doc('a/b').update('x', 2, 'y', 3)).rejects.toThrow('ESTETTY');
    await expect(db.doc('a/b').delete()).rejects.toThrow('ESTETTY');
    await expect(db.collection('a').add({ z: 1 })).rejects.toThrow('ESTETTY');
    expect(kutsuja).toBe(0);
    const al = tapahtumat.filter((e) => e.vaihe === 'alku');
    expect(al.map((e) => [e.tyyppi, e.polku])).toEqual([['set', 'a/b'], ['update', 'a/b'], ['delete', 'a/b'], ['add', 'a/*']]);
    expect(al[0].args).toEqual([{ x: 1 }, { merge: true }]); expect(al[1].args).toEqual(['x', 2, 'y', 3]);
    expect(tapahtumat.filter((e) => e.vaihe === 'virhe').every((e) => e.estetty === true)).toBe(true);
  });
  it('ilman estoa kirjoitus menee läpi ja saa loppu-ilmoituksen; add palauttaa kääre-DocRefin', async () => {
    globalThis.__tmFsKoukut = [kuvaus()]; const { db } = luo();
    await db.doc('a/b').set({ x: 1 }); const r = await db.collection('a').add({ z: 1 });
    expect(r.path).toBe('a/uusi'); expect(tapahtumat.map((e) => e.vaihe + ':' + e.tyyppi)).toEqual(['alustus:kaare', 'alku:set', 'loppu:set', 'alku:add', 'loppu:add']);
  });
  it('batch: jokainen jonon kirjoitus ilmoitetaan commitissa (batch.set/update/delete) + batch.commit; esto hylkää commitin eikä SDK:n commit kutsuta', async () => {
    globalThis.__tmFsKoukut = [kuvaus(), esta]; const { db, sdk } = luo();
    const b = db.batch(); b.set(db.doc('a/1'), { k: 1 }).update(db.doc('a/2'), { k: 2 }).delete(db.doc('a/3'));
    expect(tapahtumat.some((e) => e.vaihe === 'alku')).toBe(false);   // ei ilmoitusta ennen committia
    await expect(b.commit()).rejects.toThrow('ESTETTY');
    expect(sdk._commit).toBeUndefined();
    expect(tapahtumat.filter((e) => e.vaihe === 'alku').map((e) => e.tyyppi + ' ' + e.polku)).toEqual(['batch.set a/1', 'batch.update a/2', 'batch.delete a/3', 'batch.commit 3 kirjoitusta']);
  });
  it('batch ilman estoa commitoituu', async () => {
    globalThis.__tmFsKoukut = [kuvaus()]; const { db, sdk } = luo(); const b = db.batch(); b.set(db.doc('a/1'), {}); await b.commit();
    expect(sdk._commit).toBe(1); expect(tapahtumat.filter((e) => e.vaihe === 'loppu').map((e) => e.tyyppi)).toEqual(['batch.commit', 'batch.set']);   // commit valmistuu ensin, sitten jonon rivit
  });
  it('estävä kuuntelija ei estä lukuja: luvun alussa heitto ohitetaan', async () => {
    globalThis.__tmFsKoukut = [() => { throw new Error('ei saa estää'); }]; const { db } = luo();
    expect((await db.doc('a/b').get()).exists).toBe(true);
  });
});
function kuvaus() { return kuuntelija; }
