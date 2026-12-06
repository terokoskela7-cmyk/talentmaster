'use strict';
/* mittaus_instrumentointi.js — projekti 06 PR 3: selaimeen ennen sivun skriptejä ajettava alustus (Playwright addInitScript). Sisältö ajetaan SELAIMESSA — funktio on serialisoitava, ei viittauksia ulkopuolelle.
 * Tekee kolme asiaa (VAIHE0 3.1):
 *   1. Firestore-lukujen laskenta: kietoo compat-SDK:n Query.get, DocumentReference.get ja Query/DocumentReference.onSnapshot → window.__tmM.luvut = { <kokoelma>: <dokumenttia> }, yht.
 *      Laskutuksen mukainen approksimaatio: kysely = palautetut dokumentit (väh. 1), doc.get = 1, onSnapshot = palvelimelta tulleet muutokset (ei välimuistista). Totuus = Cloud Monitoring document/read_count (mittaa_monitoring.js).
 *   2. "Kiireiset" jaksot (pitkät tehtävät > 50 ms + avoimet Firestore-luvut) → laskeInteraktiivinen() (mittaus_lib.js) laskee ajan interaktiiviseksi.
 *   3. App Check -debug-token (vain jos annettu; ei tulosteeseen): self.FIREBASE_APPCHECK_DEBUG_TOKEN + localStorage (lib/tm_appcheck.js sallii vain preview/staging-kanavan hostit).
 * M2-Pelaaja (lib/tm_firestore_kaare.js, modulaarinen SDK kääreen takana): compat-luokkia ei ole → mittari rekisteröi kuuntelijan kääreen havainnointikoukkuun (window.__tmFsKoukut) ja laskee samat luvut/odottavat operaatiot samoin säännöin kuin compatissa.
 * __tmM.ensLukuLoppu = ensimmäisen Firestore-lukuoperaation (get / onSnapshotin 1. vastaus) valmistumishetki → mittaa_sivut: TTI ei voi olla sitä aiempi (A/B 2.12.: TTI päättyi kirjautumiseen ennen 1. lukua).
 * Koukku (compat): window.firebase-asetin → firebase.firestore-asetin (compat-SDK rekisteröi nimiavaruuden sijoituksella) → kietominen heti kun Query/DocumentReference ovat olemassa. __tmM.kiinnitetty = true kun kietominen onnistui. */
function instrumentointi(a) {
  var M = window.__tmM = { luvut: {}, erittely: {}, konsoli: [], dokTavut: {}, dokEiMitattu: 0, yht: 0, varit: [], avoimet: 0, auki: {}, seq: 0, kiinnitetty: false, snapshotit: 0, virheet: [], kuuntelijavirheet: [], peruttu: [], ensLukuLoppu: null, kanava: null };
  /* appcheck_vaihto oli ennen AINA null: "kylmä" konteksti saa kirjautumisen storageStatesta (indexedDB: true) myös App Check -tokenin → SDK lukee voimassa olevan tokenin eikä vaihda mitään (todennettu paikallisesti: login 1 vaihtopyyntöä, storageStatella 0).
     Mittari kirjaa nyt (1) ettei Resource Timing -puskuri (oletus 250) täyty ja (2) onko voimassa oleva token IndexedDB:ssä alussa (→ ajat.appcheck_token_valimuistissa). null + true = ei vaihtoa, ei mittarivika. */
  try { performance.setResourceTimingBufferSize(2000); } catch (e) {}
  M.acValimuistissa = null;
  try {
    var rq = indexedDB.open('firebase-app-check-database');
    rq.onupgradeneeded = function () { M.acValimuistissa = false; try { rq.transaction.abort(); } catch (e) {} };   // ei vielä olemassa → älä luo (SDK luo itse)
    rq.onsuccess = function () { try { var db = rq.result, tx = db.transaction('firebase-app-check-store', 'readonly'), g = tx.objectStore('firebase-app-check-store').getAll(); g.onsuccess = function () { M.acValimuistissa = (g.result || []).some(function (r) { return r && r.value && r.value.expireTimeMillis > Date.now(); }); db.close(); }; g.onerror = function () { db.close(); }; } catch (e) { M.acValimuistissa = false; } };
  } catch (e) {}
  try { if (a && a.token) { self.FIREBASE_APPCHECK_DEBUG_TOKEN = a.token; try { localStorage.setItem('tm_appcheck_debug', a.token); } catch (e) {} } } catch (e) {}
  try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { M.varit.push([e.startTime, e.startTime + e.duration]); }); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { if (e.name === 'first-contentful-paint') M.fcp = e.startTime; }); }).observe({ type: 'paint', buffered: true }); } catch (e) {}
  /* Vaihemerkit (L2-regressioselvitys 15.11.): milloin istunto tiedettiin (tm-auth-odottaa pois), milloin kuori (#sDash tai #sLogin) tuli näkyviin. FCP = kuoren ensipiirto → merkit kertovat, onko viive ennen vai jälkeen auth-vaihetta. */
  M.merkit = {};
  try {
    var mk = function (n) { if (M.merkit[n] == null) M.merkit[n] = Math.round(performance.now()); };
    var tarkista = function () {
      try {
        var h = document.documentElement, od = !!(h && h.classList && h.classList.contains('tm-auth-odottaa')); if (od) M.merkit._nahtyOdotus = true; else if (M.merkit._nahtyOdotus) mk('auth_odottaa_pois');   // vain sivun oman odotusluokan poistuminen (luokka lisätään sivun alussa)
        var d = document.getElementById('sDash'); if (d && d.className.indexOf('hidden') < 0 && getComputedStyle(d).display !== 'none') mk('dash_nakyy');
        var l = document.getElementById('sLogin'); if (l && l.className.indexOf('hidden') < 0 && getComputedStyle(l).display !== 'none') mk('login_nakyy');
      } catch (e) {}
    };
    var mo = new MutationObserver(tarkista); mo.observe(document, { attributes: true, subtree: true, childList: true, attributeFilter: ['class', 'style'] });
  } catch (e) {}
  /* t0 = operaation alkuhetki (performance.now()). Erittelyriville: a = aikaisin alku, l = ENSIMMÄISEN vastauksen loppu (myöhemmät snapshot-päivitykset eivät siirrä l:ää) → mittaa_sivut --erittely näyttää alun/lopun suhteessa vaiheen 2 valmistumiseen ja callable-pyyntöihin. */
  function lisaa(nimi, n, er, t0) { M.luvut[nimi] = (M.luvut[nimi] || 0) + n; M.yht += n; if (er) { var e = M.erittely[er] = M.erittely[er] || { n: 0, kutsuja: 0 }; e.n += n; e.kutsuja++; if (t0 != null) { var a = Math.round(t0); if (e.a == null || a < e.a) e.a = a; if (e.l == null) e.l = Math.round(performance.now()); } } }
  /* --erittely (a.erittely): polku normalisoituna (id-segmentit → *) + kutsuja (sovelluskoodin ensimmäinen pinokehys) → M.erittely["polku ← funktio tiedosto:rivi"] = { n: dokumenttia, kutsuja: kutsuja }. Pino luetaan SYNKRONISESTI get()/onSnapshot()-kutsuhetkellä. */
  /* Kyselyn sormenjälki (Tehtävä 1/1): where/orderBy/limit -kentät (ei arvoja → ei tunnisteita) → erottaa samannimiset kuuntelijat (esim. viestit: vastaanottajaUid+aika vs. vastaanottajaUid+tyyppi in). */
  function kyselyMerkki(o, onDoc) {
    if (onDoc) return 'doc';
    try {
      var d = o._delegate || o, q = d._query || d, fn = function (x) { return x && x.canonicalString ? x.canonicalString() : String(x); };
      var f = (q.filters || []).map(function (x) { return x.filters ? '(' + x.filters.map(function (y) { return fn(y.field) + ' ' + y.op; }).join(',') + ')' : fn(x.field) + ' ' + x.op; });
      var ob = (q.explicitOrderBy || q.orderBy || []).map(function (x) { return fn(x.field) + ':' + x.dir; });
      return 'where[' + f.join(' & ') + '] orderBy[' + ob.join(',') + ']' + (q.limit != null ? ' limit ' + q.limit : '');
    } catch (e) { return '?'; }
  }
  function erKey(o, onDoc, annettuPolku) {
    if (!(a && a.erittely)) return null;
    try {
      var polku = null;
      if (annettuPolku != null) polku = annettuPolku;
      else if (onDoc) polku = o.path ? String(o.path) : null;
      else { var d = o._delegate || o, q = d._query || d, cg = q.collectionGroup; if (cg) polku = 'cg:' + cg; else { var pp = q.path || d._path; if (pp) polku = typeof pp === 'string' ? pp : (pp.segments || (pp.canonicalString ? pp.canonicalString().split('/') : [])).join('/'); else if (o.path) polku = String(o.path); } }
      polku = polku ? polku.split('/').map(function (x, i) { return (i % 2 === 1 && polku.indexOf('cg:') !== 0) ? '*' : x; }).join('/') : 'tuntematon';
      var rivit = String(new Error().stack || '').split('\n'), kutsuja = '?';
      for (var i = 1; i < rivit.length; i++) { if (/\.html|\/lib\//.test(rivit[i]) && rivit[i].indexOf('gstatic') < 0 && rivit[i].indexOf('tm_firestore_kaare') < 0) { var m = /at (?:async )?([^\s(]+)?\s*\(?.*?([\w.\-]+\.(?:html|js)):(\d+)/.exec(rivit[i]); kutsuja = m ? ((m[1] || 'anon') + ' ' + m[2] + ':' + m[3]) : rivit[i].trim().slice(0, 90); break; } }
      return polku + ' \u2190 ' + kutsuja;
    } catch (e) { return null; }
  }
  /* Dokumenttitavut kokoelmittain (Vaihe 0 B.6 #5): JSON-merkkimäärä dokumentin data():sta (≈ purettu koko; ei sisällä protokollan kehystä). Selvittää, miksi purettu Fetch (Master ~93 MB) ylittää dokumenttisumman. Ei kaada mittausta: epäonnistunut dokumentti → dokEiMitattu++. */
  function tavuta(nimi, docs) {
    try { var n = 0; for (var i = 0; i < docs.length; i++) { try { n += JSON.stringify(docs[i].data()).length; } catch (e) { M.dokEiMitattu++; } } M.dokTavut[nimi] = (M.dokTavut[nimi] || 0) + n; } catch (e) { M.virheet.push(String(e && e.message || e)); }
  }
  function ensLuku() { if (M.ensLukuLoppu == null) M.ensLukuLoppu = Math.round(performance.now()); }   // ensimmäisen lukuoperaation (get tai kuuntelijan 1. vastaus/virhe/peruutus) loppu
  function kokoelma(o, onDoc) {
    try {
      if (onDoc) return (o.parent && o.parent.id) || (o.path && String(o.path).split('/').slice(-2, -1)[0]) || 'tuntematon';
      var d = o._delegate || o, q = d._query || d, cg = q.collectionGroup; if (cg) return 'cg:' + cg;
      var p = q.path || d._path; if (p) { var s = p.segments || (p.canonicalString ? p.canonicalString().split('/') : null); if (s && s.length) return s[s.length - 1]; }
      if (o.path) return String(o.path).split('/').pop();
    } catch (e) {}
    return 'tuntematon';
  }
  function kietoGet(proto, onDoc) {
    var alku = proto.get; if (typeof alku !== 'function' || alku.__tm) return;
    proto.get = function () {
      var t0 = performance.now(), nimi = kokoelma(this, onDoc), er = erKey(this, onDoc), oid = ++M.seq; M.avoimet++; M.auki[oid] = { tyyppi: 'get', n: nimi, e: er, t: Math.round(t0) };
      var p = alku.apply(this, arguments), valmis = function () { M.avoimet--; delete M.auki[oid]; M.varit.push([t0, performance.now()]); ensLuku(); };
      return p.then(function (s) { valmis(); lisaa(nimi, onDoc ? 1 : Math.max(1, s.size != null ? s.size : (s.docs ? s.docs.length : 1)), er, t0); tavuta(nimi, onDoc ? (s && s.exists ? [s] : []) : (s && s.docs ? s.docs : [])); return s; }, function (e) { valmis(); throw e; });
    };
    proto.get.__tm = true;
  }
  function kietoSnapshot(proto, onDoc) {
    var alku = proto.onSnapshot; if (typeof alku !== 'function' || alku.__tm) return;
    proto.onSnapshot = function () {
      var thisK = this, args = Array.prototype.slice.call(arguments), nimi = kokoelma(this, onDoc), er = erKey(this, onDoc), t0 = performance.now(), ensin = true, oid = ++M.seq; M.avoimet++; M.auki[oid] = { tyyppi: 'snapshot', n: nimi, e: er, q: kyselyMerkki(this, onDoc), t: Math.round(t0), virhekutsu: false };
      function laske(s) {
        try {
          if (ensin) { ensin = false; M.avoimet--; delete M.auki[oid]; M.varit.push([t0, performance.now()]); ensLuku(); }
          M.snapshotit++; var cache = s && s.metadata && s.metadata.fromCache;
          if (!cache) { lisaa(nimi, onDoc ? 1 : Math.max(1, (typeof s.docChanges === 'function' ? s.docChanges().length : (s.size || 0))), er, t0); tavuta(nimi, onDoc ? (s && s.exists ? [s] : []) : (typeof s.docChanges === 'function' ? s.docChanges().map(function (c) { return c.doc; }) : (s.docs || []))); }
        } catch (e) { M.virheet.push(String(e && e.message || e)); }
      }
      var i = args.findIndex(function (x) { return typeof x === 'function' || (x && typeof x.next === 'function'); });
      if (i >= 0) { var f = args[i]; if (typeof f === 'function') args[i] = function (s) { laske(s); return f.apply(this, arguments); }; else { var n = f.next; args[i] = Object.assign({}, f, { next: function (s) { laske(s); return n.apply(f, arguments); } }); } }
      /* DIAGNOSTIIKKA (Tehtävä 2/1): virhe ennen ensimmäistä snapshotia EI vähennä avoimet-laskuria → silmukka ei pääty. Kirjataan virhekoodi auki-merkintään (ei muuta käytöstä). */
      function virheMerkki(e) { try { var k = (e && (e.code || e.message)) || 'tuntematon'; if (M.auki[oid]) { M.auki[oid].virhekutsu = true; M.auki[oid].koodi = k; } if (ensin) { ensin = false; M.avoimet--; M.kuuntelijavirheet.push({ n: nimi, e: er, q: kyselyMerkki(thisK, onDoc), koodi: k, t: Math.round(performance.now()) }); delete M.auki[oid]; M.varit.push([t0, performance.now()]); ensLuku(); } } catch (x) {} }   /* virhe sulkee operaation (Tehtävä 1/4c): silmukka ei jää odottamaan; virhe kirjataan kuuntelijavirheet-listaan */
      if (i >= 0) { var g = args[i]; if (typeof g === 'function') { var ev = args[i + 1]; if (typeof ev === 'function') args[i + 1] = function (e) { virheMerkki(e); return ev.apply(this, arguments); }; else if (ev == null) M.auki[oid].ilman_virhekuuntelijaa = true; } else if (g && typeof g.error === 'function') { var ge = g.error; args[i] = Object.assign({}, g, { error: function (e) { virheMerkki(e); return ge.apply(g, arguments); } }); } else M.auki[oid].ilman_virhekuuntelijaa = true; }
      var uns = alku.apply(this, args);
      /* Peruttu ennen ensimmäistä snapshotia (unsubscribe) = ei roikkuva kuuntelija: sulje operaatio ja kirjaa (päällekkäinen tilaus on oma havaintonsa). */
      if (typeof uns !== 'function') return uns;
      return function () { try { if (ensin) { ensin = false; M.avoimet--; delete M.auki[oid]; M.peruttu.push({ n: nimi, q: kyselyMerkki(thisK, onDoc), alku: Math.round(t0), peruttu: Math.round(performance.now()) }); M.varit.push([t0, performance.now()]); ensLuku(); } } catch (x) {} return uns.apply(this, arguments); };
    };
    proto.onSnapshot.__tm = true;
  }
  /* M2: kääreen havainnointikoukku (lib/tm_firestore_kaare.js). Sama kirjanpito kuin compat-kietomisessa (kietoGet/kietoSnapshot), tapahtumista: alku → loppu/paivitys/virhe/peruttu. */
  var koukkuAuki = {};
  function koukkuKokoelma(polku, onDoc) { var s = String(polku || '').split('/'); if (polku && String(polku).indexOf('cg:') === 0) return polku; return onDoc ? (s.length >= 2 ? s[s.length - 2] : 'tuntematon') : (s[s.length - 1] || 'tuntematon'); }
  function koukkuKuuntelija(ev) {
    try {
      if (ev.vaihe === 'alustus') { M.kiinnitetty = true; M.kanava = 'koukku'; return; }
      if (ev.tyyppi !== 'get' && ev.tyyppi !== 'getDocs' && ev.tyyppi !== 'onSnapshot') return;
      var onDoc = !!ev.dokumentti, snap = ev.tyyppi === 'onSnapshot', o = koukkuAuki[ev.id];
      if (ev.vaihe === 'alku') {
        var nimi = koukkuKokoelma(ev.polku, onDoc), er = erKey(ev.ref, onDoc, ev.polku), oid = ++M.seq, t0 = ev.t; M.avoimet++;
        var kirjaus = { tyyppi: snap ? 'snapshot' : 'get', n: nimi, e: er, t: Math.round(t0) };
        if (snap) {
          kirjaus.q = kyselyMerkki(ev.ref, onDoc); kirjaus.virhekutsu = false;
          var ar = ev.args || [], i = ar.findIndex(function (x) { return typeof x === 'function' || (x && typeof x.next === 'function'); });
          if (i >= 0) { var g = ar[i]; if (typeof g === 'function') { if (ar[i + 1] == null) kirjaus.ilman_virhekuuntelijaa = true; } else if (!(g && typeof g.error === 'function')) kirjaus.ilman_virhekuuntelijaa = true; }
        }
        M.auki[oid] = kirjaus; koukkuAuki[ev.id] = { oid: oid, nimi: nimi, er: er, t0: t0, onDoc: onDoc, q: kirjaus.q };
        return;
      }
      if (!o) return;
      var sulje = function () { if (o && M.auki[o.oid]) { M.avoimet--; delete M.auki[o.oid]; M.varit.push([o.t0, ev.t]); ensLuku(); return true; } return false; };
      if (ev.vaihe === 'loppu' || ev.vaihe === 'paivitys') {
        if (!snap) { sulje(); lisaa(o.nimi, onDoc ? 1 : Math.max(1, ev.n != null ? ev.n : 1), o.er, o.t0); tavuta(o.nimi, ev.docs || []); delete koukkuAuki[ev.id]; return; }
        sulje(); M.snapshotit++;
        if (!ev.valimuistista) { lisaa(o.nimi, onDoc ? 1 : Math.max(1, ev.n || 0), o.er, o.t0); tavuta(o.nimi, ev.docs || []); }
        return;
      }
      if (ev.vaihe === 'virhe') {
        var k = (ev.virhe && (ev.virhe.code || ev.virhe.message)) || 'tuntematon';
        if (snap && M.auki[o.oid]) { M.auki[o.oid].virhekutsu = true; M.auki[o.oid].koodi = k; M.kuuntelijavirheet.push({ n: o.nimi, e: o.er, q: o.q, koodi: k, t: Math.round(ev.t) }); }
        sulje(); delete koukkuAuki[ev.id]; return;
      }
      if (ev.vaihe === 'peruttu') { if (M.auki[o.oid]) { M.peruttu.push({ n: o.nimi, q: o.q, alku: Math.round(o.t0), peruttu: Math.round(ev.t) }); sulje(); } delete koukkuAuki[ev.id]; return; }
    } catch (e) { M.virheet.push('koukku: ' + String(e && e.message || e)); }
  }
  try { (window.__tmFsKoukut = window.__tmFsKoukut || []).push(koukkuKuuntelija); if (window.__tmFsKaareAlustettu) { M.kiinnitetty = true; M.kanava = 'koukku'; } } catch (e) { M.virheet.push('koukku-rekisterointi: ' + e.message); }
  function kieto(fs) {
    try {
      if (!fs || fs.__tmM || !fs.Query || !fs.DocumentReference) return; fs.__tmM = true;
      kietoGet(fs.Query.prototype, false); kietoGet(fs.DocumentReference.prototype, true);
      kietoSnapshot(fs.Query.prototype, false); kietoSnapshot(fs.DocumentReference.prototype, true);
      M.kiinnitetty = true; if (!M.kanava) M.kanava = 'compat';
    } catch (e) { M.virheet.push(String(e && e.message || e)); }
  }
  function firebaseKoukku(fb) {
    if (!fb || fb.__tmK) return; try { Object.defineProperty(fb, '__tmK', { value: true }); } catch (e) { return; }
    var fs = fb.firestore;
    try { Object.defineProperty(fb, 'firestore', { configurable: true, enumerable: true, get: function () { return fs; }, set: function (x) { fs = x; kieto(x); } }); } catch (e) { M.virheet.push('firestore-koukku: ' + e.message); }
    if (fs) kieto(fs);
  }
  /* Vaiheen 2 valmistumishetki (Pelaaja, scripts/pelaaja_vaihe2.js): M.vaihe2Valmis = performance.now() kun tmVaihe2Lataa()-lupaus täyttyy (kuittaa() asettaa valmis=true ja resolvaa saman mikrotehtävän sisällä → virhe < 1 ms).
     Koukku window.tmVaihe2Lataa-asettimessa (ei muuta tuotantokoodia); varalla 10 ms:n kysely tmVaihe2Valmis():lle jos lataaja kutsutaan ennen koukkua. Sivu ilman vaihetta 2 → null. */
  try {
    var _v2l = window.tmVaihe2Lataa;
    var v2Merkitse = function () { if (M.vaihe2Valmis == null) M.vaihe2Valmis = Math.round(performance.now()); };
    var v2Kietoutuu = function (f) { return typeof f !== 'function' || f.__tmV2 ? f : Object.assign(function () { var r = f.apply(this, arguments); try { if (r && typeof r.then === 'function') r.then(v2Merkitse, v2Merkitse); } catch (e) {} return r; }, { __tmV2: true }); };
    M.vaihe2Valmis = null;
    Object.defineProperty(window, 'tmVaihe2Lataa', { configurable: true, get: function () { return _v2l; }, set: function (f) { _v2l = v2Kietoutuu(f); } });
    var v2K = setInterval(function () { try { if (M.vaihe2Valmis != null || (performance.now() > 120000)) { clearInterval(v2K); return; } if (typeof window.tmVaihe2Valmis === 'function' && window.tmVaihe2Valmis()) { v2Merkitse(); clearInterval(v2K); } } catch (e) {} }, 10);
  } catch (e) { M.virheet.push('vaihe2-koukku: ' + e.message); }
  /* Koko näkymän piirrot (Pelaaja: draw() asettaa #phBody.innerHTML — EI document.body; ensimmäinen versio (#1376) laski vain document.body:n ja näytti aina 0): M.piirrot = [performance.now() …] jokaisesta body.innerHTML-asetuksesta. Kalenteri-PR:n A/B: piirtojen määrä käynnistyksessä ennen/jälkeen (paikallinen säiliöpäivitys ei asetu body:lle). Ei muuta tuotantokoodia. */
  M.piirrot = []; M.piirrot_kutsut = [];   /* rinnakkain: piirrot_kutsut[i] = kutsupino (≤5 funktiota, uusin ensin) vain --erittelyllä: kuka kirjoitti #phBody:hyn (§6.13.2: 5 koko piirtoa ensipiirrossa) */
  try {
    var _ih = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    if (_ih && _ih.set) Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, enumerable: _ih.enumerable, get: _ih.get, set: function (v) { try { if ((this === document.body || this.id === 'phBody' || (a && a.piirtoValitsin && String(v).length > 500 && this.closest && this.closest(a.piirtoValitsin))) && M.piirrot.length < 200) { M.piirrot.push(Math.round(performance.now())); if (a && a.erittely) { var _l = Error.stackTraceLimit; try { Error.stackTraceLimit = 16; var _n = String(new Error().stack).split('\n').slice(2).map(function (r) { var m = /^\s*at (?:async )?(?:new )?([^\s(]+)/.exec(r); return m && m[1] !== '<anonymous>' && m[1].indexOf('http') !== 0 ? m[1] : null; }).filter(Boolean); M.piirrot_kutsut.push((this.id && this !== document.body ? '#' + this.id + ' ← ' : '') + (_n.slice(0, 5).join(' ← ') || '(tuntematon)')); } finally { Error.stackTraceLimit = _l; } } else M.piirrot_kutsut.push(null); } } catch (e) {} return _ih.set.call(this, v); } });
  } catch (e) { M.virheet.push('piirto-koukku: ' + e.message); }
  /* Vipu 2 -mittaus (§6.13): TM_- ja tm-alkuisten window-globaalien LUKU kylmässä ensipiirrossa. a.globaalit = { nimi: määrittelevä tiedosto } (mittaa_sivut: staattinen haku lib-kansion ja juuren js-tiedostoista). Jokaiselle nimelle accessor-ominaisuus window:iin ENNEN kirjastoja:
     setter tallettaa arvon (+ asetushetki), getter kirjaa lukukerrat, 1. lukuhetken ja lukijatiedoston (pinon 1. URL-kehys getterin jälkeen). Käyttäytyminen ei muutu (arvo luetaan/asetetaan kuten ennen). M.globaalit[nimi] = { n, eka, viim, asetettu, lukijat:{tiedosto:kpl} }. */
  M.globaalit = {};
  try {
    if (a && a.globaalit) Object.keys(a.globaalit).forEach(function (nimi) {
      var arvo, asetettu = false;
      try {
        Object.defineProperty(window, nimi, { configurable: true, enumerable: true,
          get: function () {
            try {
              var g = M.globaalit[nimi] || (M.globaalit[nimi] = { n: 0, eka: null, viim: null, asetettu: null, lukijat: {} }), t = Math.round(performance.now());
              g.n++; if (g.eka == null) g.eka = t; g.viim = t;
              if (g.n <= 200) { var rivit = String(new Error().stack || '').split('\n'); for (var i = 2; i < rivit.length; i++) { var m = /\/([^\/\s()?]+)(?:\?[^\s():]*)?:\d+:\d+\)?\s*$/.exec(rivit[i]); if (m) { g.lukijat[m[1]] = (g.lukijat[m[1]] || 0) + 1; break; } } }
            } catch (e) {}
            return arvo;
          },
          set: function (v) { arvo = v; try { var g = M.globaalit[nimi] || (M.globaalit[nimi] = { n: 0, eka: null, viim: null, asetettu: null, lukijat: {} }); if (g.asetettu == null) g.asetettu = Math.round(performance.now()); } catch (e) {} } });
      } catch (e) { M.virheet.push('globaali-koukku ' + nimi + ': ' + e.message); }
    });
  } catch (e) { M.virheet.push('globaalit-koukku: ' + e.message); }
  var _fb = window.firebase;
  try { Object.defineProperty(window, 'firebase', { configurable: true, get: function () { return _fb; }, set: function (v) { _fb = v; firebaseKoukku(v); } }); } catch (e) { M.virheet.push('firebase-koukku: ' + e.message); }
  if (_fb) firebaseKoukku(_fb);
}
module.exports = { instrumentointi };
