'use strict';
/* Pieni muistinvarainen Firestore-korvike (collection/doc/get/batch.update/set) testeille. Kirjaa jokaisen kirjoituksen polun → `kirjoitukset` (laskutusta ei saa koskea). */
function luo(alku) {
  const data = new Map(), kirjoitukset = []; let laskuri = 0;
  Object.keys(alku || {}).forEach((p) => data.set(p, JSON.parse(JSON.stringify(alku[p]))));
  const docRef = (polku) => ({
    path: polku, id: polku.split('/').pop(),
    collection: (n) => colRef(polku + '/' + n),
    get: async () => ({ exists: data.has(polku), id: polku.split('/').pop(), data: () => (data.has(polku) ? JSON.parse(JSON.stringify(data.get(polku))) : undefined) }),
  });
  const colRef = (polku) => ({
    path: polku, doc: (id) => docRef(polku + '/' + id),
    add: async (d) => { const id = 'auto' + (++laskuri); const p = polku + '/' + id; data.set(p, JSON.parse(JSON.stringify(d, (k, v) => (v && v.__ts ? { __ts: true } : v)))); kirjoitukset.push(p); return docRef(p); },
    get: async () => {
      const n = polku.split('/').length, docs = [];
      data.forEach((v, p) => { const o = p.split('/'); if (o.length === n + 1 && p.startsWith(polku + '/')) docs.push({ id: o[n], ref: docRef(p), data: () => JSON.parse(JSON.stringify(v)) }); });
      return { docs, size: docs.length, empty: !docs.length };
    },
  });
  const db = {
    collection: (n) => colRef(n),
    batch: () => { const ops = []; return { update: (ref, d) => ops.push(['u', ref.path, d]), set: (ref, d) => ops.push(['s', ref.path, d]), commit: async () => {
      ops.forEach(([t, p, d]) => { if (t === 'u' && !data.has(p)) throw new Error('NOT_FOUND ' + p); data.set(p, Object.assign({}, data.get(p) || {}, d)); kirjoitukset.push(p); }); } }; },
  };
  return { db, data, kirjoitukset, lue: (p) => data.get(p), FieldValue: { serverTimestamp: () => ({ __ts: true }) } };
}
module.exports = { luo };
