/* OSA E2 — keskusmuistissa toimiva Firestore-tynkä (compat-pinta) muun liikunnan testeihin: doc get/set/update, kokoelmahaku (orderBy/limit/where documentId), runTransaction (optimistinen: jos luettu dokumentti
   muuttuu ennen kirjoitusta, transaktio ajetaan uudelleen — kuten oikea Firestore) + koukut kilpa-ajon ja virheiden simulointiin. Sama funktio toimii Nodessa ja selaimessa (String(luoFakeDb) evaliin) → ei riippuvuuksia. */
function luoFakeDb(alku) {
  var docs = JSON.parse(JSON.stringify(alku || {})), ver = {}, E = { log: [], virhe: null, ennenLukua: null, viive: 0 };
  function kopio(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function snap(p) { return { id: p.split('/').pop(), exists: Object.prototype.hasOwnProperty.call(docs, p), data: function () { return kopio(docs[p]); } }; }
  function kirjoita(p, d, op) { ver[p] = (ver[p] || 0) + 1; docs[p] = op && op.merge && docs[p] ? Object.assign({}, docs[p], kopio(d)) : kopio(d); }
  function odota() { return E.viive ? new Promise(function (r) { setTimeout(r, E.viive); }) : Promise.resolve(); }
  function vika() { if (E.virhe) { var e = new Error('fake ' + E.virhe); e.code = E.virhe; throw e; } }
  function ref(p) {
    return { id: p.split('/').pop(), path: p, collection: function (c) { return kok(p + '/' + c); },
      get: function () { return odota().then(function () { vika(); return snap(p); }); },
      set: function (d, op) { return odota().then(function () { vika(); E.log.push(['set', p]); kirjoita(p, d, op); }); },
      update: function (d) { return odota().then(function () { vika(); E.log.push(['update', p]); if (!(p in docs)) throw Object.assign(new Error('not-found'), { code: 'not-found' }); kirjoita(p, Object.assign({}, docs[p], d)); }); } };
  }
  function kok(p, ehdot) {
    ehdot = ehdot || []; var q = { doc: function (id) { return ref(p + '/' + id); },
      orderBy: function () { return q; }, limit: function () { return q; },
      where: function (f, op, v) { return kok(p, ehdot.concat([[f, op, v]])); },
      get: function () { return odota().then(function () { vika(); var ids = Object.keys(docs).filter(function (k) { return k.indexOf(p + '/') === 0 && k.slice(p.length + 1).indexOf('/') < 0; }).map(function (k) { return k.slice(p.length + 1); }).sort();
        ehdot.forEach(function (e) { ids = ids.filter(function (id) { return e[1] === '>=' ? id >= e[2] : e[1] === '<=' ? id <= e[2] : true; }); });
        var ds = ids.map(function (id) { return snap(p + '/' + id); }); return { docs: ds, size: ds.length, empty: !ds.length, forEach: function (f) { ds.forEach(f); } }; }); } };
    return q;
  }
  var db = { collection: function (c) { return kok(c); }, _docs: docs, _E: E, _ver: ver,
    runTransaction: function (fn) {
      var yritys = 0;
      function aja() {
        yritys++; var luettu = {}, kirj = [];
        var tx = { get: function (r) { luettu[r.path] = ver[r.path] || 0; return Promise.resolve(E.ennenLukua ? E.ennenLukua(r.path, yritys) : null).then(odota).then(function () { vika(); return snap(r.path); }); },
          set: function (r, d, op) { kirj.push(['set', r.path, d, op]); }, update: function (r, d) { kirj.push(['update', r.path, d]); } };
        return Promise.resolve(fn(tx)).then(function (tulos) {
          if (Object.keys(luettu).some(function (k) { return (ver[k] || 0) !== luettu[k]; })) { if (yritys < 6) return aja(); throw Object.assign(new Error('aborted'), { code: 'aborted' }); }
          kirj.forEach(function (k) { E.log.push(['tx-' + k[0], k[1]]); if (k[0] === 'update' && !(k[1] in docs)) throw Object.assign(new Error('not-found'), { code: 'not-found' }); kirj.length; kirjoita(k[1], k[0] === 'update' ? Object.assign({}, docs[k[1]], k[2]) : k[2], k[3]); });
          return tulos;
        });
      }
      return aja();
    } };
  return db;
}
var FV = { serverTimestamp: function () { return { __ts: 1 }; } }, TS = { fromDate: function (d) { return { __fromDate: d.toISOString() }; } }, FP = { documentId: function () { return '__name__'; } };
module.exports = { luoFakeDb: luoFakeDb, FV: FV, TS: TS, FP: FP };
