/* ════════════════════════════════════════════════════════════════════════
   tm_kalenteri_taytto.js — K35-6a · Täytä viikko -ohjain Masterin kalenterille (mockup 35 §2; D184). Kirjoittaa vain kalenteri-batchilla (Vahvista) ja joukkueet/{id}.pelimuoto-kentän (johto).
   Kaikki riippuvuudet annetaan env-oliossa (Firestore db, rooli, tapahtumat, käännös, renderöinti) → testattavissa mock-Firestorella; Master antaa vain kytkennän.
   Laskenta: tm_viikkopohja.js (tmTaytaViikko/tmMonistaViikko/tmEhdotusDoc/tmPohjaJoukkueelle), näkymä: tm_kalenteri_nakyma.js.
   env: { db, seuraId(), uid(), demo(), joukkue()→nimi|null, joukkueDocit()→[{id,nimi,pelimuoto}] , lataaJoukkueDocit()→Promise, tapahtumat()→[Masterin tapahtumat], pelaajat()→[id], johto()→bool, saaKirjoittaa()→bool,
          ts(pvm,'HH:MM')→Timestamp, palvelinAika()→serverTimestamp, toast(msg,tyyppi), t(fi), rerender(), lataaTapahtumat()→Promise, avaaUusi(pvm), avaaEhdotus(idx) }
   tmKalTayttoLuo(env) → ohjain: { lataa(), tila(maanantai), esikatselu(maanantai), renderoi(maanantai, tapahtumat, C)→{viikko, kortti}, tayta(), monista(), peru(), vahvista(), asetaPelimuoto(pm), poista(idx), paivita(idx, {alkaa,paattyy,paikka}), nollaa() }
   Ei notifikaatiokirjoituksia selaimesta (D192: perheiden viikkoilmoitus tulee palvelimelta, K35-6c). Tauko vain tmOnTauko:n kautta (tm_viikkopohja.js).
   Dual-export: module.exports || window.TM_KALENTERI_TAYTTO.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  function _lib(f, g) { try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require(f); } catch (e) { /* selain */ } return (root && root[g]) || {}; }
  function _VP() { return _lib('./tm_viikkopohja.js', 'TM_VIIKKOPOHJA'); }
  function _HP() { return _lib('./tm_harjoitepankki.js', 'TM_HARJOITEPANKKI'); }
  function _NA() { return _lib('./tm_kalenteri_nakyma.js', 'TM_KALENTERI_NAKYMA'); }
  function _TY() { return _lib('./tm_kalenteri_tyypit.js', 'TM_KALENTERI_TYYPIT'); }
  function _JK() { try { if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./tm_joukkue.js'); } catch (e) { /* selain */ } return root || {}; }   // PR 1e-B1: tm_joukkue.js (tunnistesääntö, ikäfunktio)
  function _utc(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], 12) : null; }
  function _lisaa(iso, vrk) { var u = _utc(iso); if (u == null) return null; var d = new Date(u + vrk * 86400000), z = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getUTCFullYear() + '-' + z(d.getUTCMonth() + 1) + '-' + z(d.getUTCDate()); }
  function _kausi(iso) { var m = /^(\d{4})-(\d{2})/.exec(String(iso || '')); if (!m) return null; var y = +m[1], kk = +m[2]; return kk >= 8 ? y + '-' + String((y + 1) % 100).padStart(2, '0') : (y - 1) + '-' + String(y % 100).padStart(2, '0'); }   // elo–heinä = kausi alkaa elokuussa
  function _vsama(a, b) { return String(a == null ? '' : a).trim().toLowerCase() === String(b == null ? '' : b).trim().toLowerCase(); }

  function tmKalTayttoLuo(env) {
    var data = { ladattu: false, lataa: false, pohjat: [], ks: null }, esik = null, kesken = false;   // kesken: Vahvista käynnissä → nappi disabled, tuplaklikkaus ei luo toista sarjaa
    function _joukkueDoc() { var n = env.joukkue(); if (!n) return null; var d = (env.joukkueDocit() || []).filter(function (x) { return _vsama(x.id, n) || _vsama(x.nimi, n); })[0]; return d || null; }
    function _kohde() { var d = _joukkueDoc(), n = env.joukkue(); return d && d.id != null ? { id: d.id, nimi: d.nimi || n } : n; }   // PR 1e-B1: tunniste ratkaisee, nimi vain jos docia ei löydy
    function _omat(tap, ma) { var k = _kohde(); return tap.filter(function (e) { return e && e.poistettu !== true && _JK().tmTapahtumaOsuuJoukkueeseen(e, k); }); }
    function _viikossa(e, ma) { var p = e.pvm || ''; return p >= ma && p <= _lisaa(ma, 6); }
    function _haeKaytossa(ma) { var TY = _TY(); return _omat(env.tapahtumat() || [], ma).filter(function (e) { return _viikossa(e, ma) && TY.tmKalTyyppiAvain(e.tyyppi) === 'harjoitus' && e.tila !== 'peruttu'; }); }
    async function lataa() {
      if (data.ladattu || data.lataa || env.demo() || !env.seuraId()) return; data.lataa = true;
      try {
        var sRef = env.db.collection('seurat').doc(env.seuraId()), lue = async function (id) { try { var d = await sRef.collection('valmennuslinja').doc(id).get(); return d.exists ? d.data() : null; } catch (e) { return null; } };
        var vp = await lue('viikkopohjat'); data.pohjat = vp && Array.isArray(vp.pohjat) ? vp.pohjat : [];
        data.ks = await lue('kausisuunnitelma_' + (_kausi(env.maanantai()) || ''));
        if (env.lataaJoukkueDocit) await env.lataaJoukkueDocit();
        if (env.lataaTeemat) await env.lataaTeemat();   // PR 1b: teemarivit (valmennuslinja/teemat) jakson teeman konsepteja varten; virhe → ei teemaa
      } catch (e) { /* ei pohjia → kortti kysyy / ei näy */ }
      data.ladattu = true; data.lataa = false; env.rerender();
    }
    function tila(ma) {
      if (env.demo() || !env.joukkue() || !env.saaKirjoittaa()) return null;
      if (esik && esik.maanantai === ma && esik.tulos.ehdotukset.length) return { tyyppi: 'vahvista', n: esik.tulos.ehdotukset.length, lahde: esik.lahde, kesken: kesken };
      if (_haeKaytossa(ma).length) return null;
      if (!data.ladattu) return null;
      var jd = _joukkueDoc(), pohja = _VP().tmPohjaJoukkueelle(data.pohjat, data.ks, _kohdeViikolle(jd, ma), ma);
      if (pohja) return { tyyppi: 'tayta', pohjaNimi: pohja.nimi };
      return !jd || !jd.pelimuoto ? { tyyppi: 'pelimuoto', saaAsettaa: !!env.johto() } : { tyyppi: 'ei_pohjaa' };
    }
    /* PR 1e-B1: joukkueen ikä = YHTEINEN ikäfunktio täytettävän viikon vuodella (vuosi → ikaryhma → nimi); doc:n oma ika/ikaluokka vasta jos funktio ei osaa */
    function _kohdeViikolle(jd, ma) {
      if (!jd) return null; var n = _JK().tmJoukkueenIka(jd, Number(String(ma || '').slice(0, 4)) || undefined);
      return { id: jd.id, pelimuoto: jd.pelimuoto, ikavaihe: jd.ikavaihe, ika: n != null ? n : jd.ika, ikaluokka: n != null ? undefined : jd.ikaluokka };
    }
    /* PR 1b: jakson teeman lähde (joukkueen jaksofokus + hyväksytyt teemarivit + seuran omat konseptit) Masterin jo lataamista tiedoista; puuttuu → ei teemaa. */
    function _teemaLahde() { try { return env.teemaLahde ? env.teemaLahde(_joukkueDoc()) : null; } catch (e) { return null; } }
    function _args(ma) {
      var TY = _TY(), tap = env.tapahtumat() || [], n = env.joukkue(), k = _kohde(), alku = _lisaa(ma, -1), loppu = _lisaa(ma, 13), hist = _lisaa(ma, -56);
      return { tapahtumat: tap, maanantai: ma, joukkue: n, joukkueId: (k && k.id != null ? k.id : null), kohde: { joukkue: n }, teemaLahde: _teemaLahde(), pelaajat: env.pelaajat() || [], kokoonpanot: {},
        ottelut: tap.filter(function (e) { return e && e.poistettu !== true && TY.tmKalTyyppiAvain(e.tyyppi) === 'ottelu' && e.tila !== 'peruttu' && (!(e.joukkue || e.joukkue_nimi || (e.joukkueet && e.joukkueet.length)) || _JK().tmTapahtumaOsuuJoukkueeseen(e, k)) && e.pvm >= alku && e.pvm <= loppu; }).map(function (e) { return e.pvm; }),
        historia: tap.filter(function (e) { return e && e.poistettu !== true && TY.tmKalTyyppiAvain(e.tyyppi) === 'harjoitus' && _JK().tmTapahtumaOsuuJoukkueeseen(e, k) && e.pvm >= hist && e.pvm < ma; }) };   // historia 8 vk
    }
    function _aseta(ma, tulos, lahde, pohja) { esik = { maanantai: ma, tulos: tulos, lahde: lahde, pohjaAvain: pohja ? pohja.avain : null }; env.rerender(); }
    function _tyhja(tulos) { var oh = (tulos.ohitetut || []).map(function (o) { return o.pvm + ' ' + env.t(o.syy); }).join(', '); env.toast(env.t('Ei uusia ehdotuksia') + (oh ? ' (' + oh + ')' : ''), 'err'); }
    /* PR A: kalenterin oletusikkuna on −2…+6 vk, mutta täyttö/monista lukee 8 vk historiaa → env.varmistaHistoria(ma) (valinnainen, Promise) laajentaa ikkunan ennen laskentaa; puuttuu → heti. */
    function _historia0(ma, jatka) { var p = env.varmistaHistoria ? env.varmistaHistoria(ma) : null; if (p && typeof p.then === 'function') p.then(jatka, jatka); else jatka(); }
    /* PR 1b: teemarivit odotetaan ennen laskentaa samalla mallilla (env.lataaTeemat palauttaa jaetun lupauksen; false/hylkäys = lukuvirhe → täyttö toimii ilman teemaa + ilmoitus). Ei env.lataaTeemat → synkroninen kuten ennen. */
    function _historia(ma, jatka) {
      if (!env.lataaTeemat) return _historia0(ma, jatka);
      var vika = function () { env.toast(env.t('Teemoja ei saatu ladattua'), 'err'); };
      Promise.resolve().then(function () { return env.lataaTeemat(); }).then(function (ok) { if (ok === false) vika(); }, vika).then(function () { _historia0(ma, jatka); });
    }
    function tayta() { var ma = env.maanantai(); _historia(ma, function () { _tayta(ma); }); }
    function _tayta(ma) {
      var jd = _joukkueDoc(), VP = _VP(), pohja = VP.tmPohjaJoukkueelle(data.pohjat, data.ks, _kohdeViikolle(jd, ma), ma);
      if (!pohja) { env.toast(env.t('Joukkueelle ei löydy viikkopohjaa.'), 'err'); return; }
      var a = _args(ma); a.pohja = pohja; a.vaihe = VP.tmKausivaihe ? VP.tmKausivaihe(data.ks, ma) : null; var tulos = VP.tmTaytaViikko(a);
      if (!tulos.ehdotukset.length) { _tyhja(tulos); esik = null; return; } _aseta(ma, tulos, 'pohja', pohja);
    }
    function monista() { var ma = env.maanantai(); _historia(ma, function () { var tulos = _VP().tmMonistaViikko(_args(ma)); if (!tulos.ehdotukset.length) { _tyhja(tulos); return; } _aseta(ma, tulos, 'monista', null); }); }
    function peru() { esik = null; env.rerender(); }
    function nollaa() { esik = null; }
    function poista(idx) { if (!esik) return; esik.tulos.ehdotukset.splice(idx, 1); if (!esik.tulos.ehdotukset.length) esik = null; env.rerender(); }
    function paivita(idx, p) {
      if (!esik || !esik.tulos.ehdotukset[idx]) return; var e = esik.tulos.ehdotukset[idx]; ['alkaa', 'paattyy', 'paikka'].forEach(function (k) { if (p && p[k] != null) e[k] = String(p[k]).slice(0, 120); });
      if (p && p.teema !== undefined) { var HP = _HP(), l = _teemaLahde() || {}, jt = HP.tmJaksonTeema ? HP.tmJaksonTeema({ pvm: e.pvm, joukkue: env.joukkue(), joukkue_id: l.joukkue_id, jaksofokus: l.jaksofokus, kerros: l.kerros, omat: l.omat }) : null, t = HP.tmValittuTeema ? HP.tmValittuTeema(p.teema, jt, HP.tmTeemaVaihtoehdot(jt, l.omat)) : null; if (t) e.treeniteema = t; else delete e.treeniteema; }   // '' = poista teema; 'jakso' | 'k:<avain>'
      env.rerender();
    }
    /* "Mitä harjoitellaan" -valinnat ehdotusriville: { vaihtoehdot:[{arvo,nimi}], valittu:'jakso'|'k:..'|'' } — esikatselun muokkaus (Masterin _calEhdotusMuokkaa). */
    function teemaValinnat(idx) {
      var HP = _HP(), e = esik && esik.tulos.ehdotukset[idx]; if (!e || !HP.tmTeemaVaihtoehdot) return { vaihtoehdot: [], valittu: '' };
      var l = _teemaLahde() || {}, jt = HP.tmJaksonTeema ? HP.tmJaksonTeema({ pvm: e.pvm, joukkue: env.joukkue(), joukkue_id: l.joukkue_id, jaksofokus: l.jaksofokus, kerros: l.kerros, omat: l.omat }) : null, tt = e.treeniteema, v = '';
      if (tt) v = (jt && tt.avain != null && tt.avain === jt.avain) ? 'jakso' : ((tt.konseptit || [])[0] ? 'k:' + tt.konseptit[0] : '');
      return { vaihtoehdot: HP.tmTeemaVaihtoehdot(jt, l.omat), valittu: v };
    }
    async function vahvista() {
      if (!esik || kesken || env.demo() || !env.saaKirjoittaa() || !env.seuraId()) return; var e0 = esik, VP = _VP(), uid = env.uid();
      kesken = true; env.rerender();   // lippu ensin (synkronisesti) → toinen klikkaus ohitetaan; nappi disabled
      try {
        var col = env.db.collection('seurat').doc(env.seuraId()).collection('kalenteri'), batch = env.db.batch(), era = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);   // yksi erä-tunniste koko vahvistukselle (viikkoilmoitus)
        e0.tulos.ehdotukset.forEach(function (e) {
          var x = VP.tmEhdotusDoc(e, { joukkue: env.joukkue(), joukkueId: (_joukkueDoc() || {}).id || null, uid: uid, pohjaAvain: e0.pohjaAvain, pelaajat: env.pelaajat() || [], era: era }), d = x.doc;
          d.alkaa = env.ts(x.pvm, x.alkaa || '00:00'); d.paattyy = env.ts(x.pvm, x.paattyy || x.alkaa || '00:00'); d.luotu = env.palvelinAika(); d.paivitetty = env.palvelinAika();
          batch.set(col.doc(), d);
        });
        await batch.commit(); esik = null; env.toast('✓ ' + e0.tulos.ehdotukset.length + ' ' + env.t('harjoitusta tallennettu'), 'ok'); await env.lataaTapahtumat();
      } catch (err) { env.toast(env.t('Virhe tallennuksessa: ') + (err && err.message), 'err'); }
      finally { kesken = false; env.rerender(); }   // virheessä esikatselu säilyy → voi yrittää uudelleen
    }
    async function asetaPelimuoto(pm) {
      if (!_VP().PELIMUODOT || _VP().PELIMUODOT.indexOf(pm) < 0) return;
      var jd = _joukkueDoc(); if (!env.johto() || !jd || env.demo()) { env.toast(env.t('Pyydä valmennuspäällikköä asettamaan pelimuoto'), 'err'); return; }
      try { await env.db.collection('seurat').doc(env.seuraId()).collection('joukkueet').doc(jd.id).update({ pelimuoto: pm }); jd.pelimuoto = pm; env.toast('✓ ' + pm, 'ok'); env.rerender(); }
      catch (err) { env.toast(env.t('Pyydä valmennuspäällikköä asettamaan pelimuoto'), 'err'); }   // Rules ei salli → ei muuteta Rulesia tässä
    }
    /* PR 1d #8: yksi rivi esikatseluun, kun jakson teemalta puuttuu "mitä harjoitellaan" (ei estä vahvistusta; "Ei pelitilanteen aihetta" lasketaan valituksi). */
    function teemaVaroitus(tl) {
      if (!tl || !tl.ehdotukset || !tl.ehdotukset.length) return ''; var HP = _HP(), V = _lib('./tm_teemavalinta.js', 'TM_TEEMAVALINTA'); if (!V.tmTvValittu || !HP.tmJaksonTeema) return '';
      if (tl.ehdotukset.every(function (e) { return e.treeniteema && (e.treeniteema.konseptit || []).length; })) return '';   // valmentaja valitsi harjoituskohtaisesti (PR 1b)
      var l = _teemaLahde() || {}, jt = HP.tmJaksonTeema({ pvm: tl.ehdotukset[0].pvm, joukkue: env.joukkue(), joukkue_id: l.joukkue_id, jaksofokus: l.jaksofokus, kerros: l.kerros, omat: l.omat });
      if (!jt || (jt.konseptit || []).length) return '';
      var r = ((l.kerros && l.kerros.jaksot) || []).filter(function (x) { return x && x.id != null && jt.avain != null && String(x.id) === String(jt.avain); })[0];
      if (r && V.tmTvValittu(r, l.omat)) return '';
      return '<div data-kal-teema-puuttuu style="font-size:12.5px;color:var(--ink2);margin:8px 0">' + String(env.t('Teemalta puuttuu, mitä harjoitellaan. Harjoitukset eivät vielä kerry pelaajien jaksoihin.')).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</div>';
    }
    function esikatselu(ma) { return esik && esik.maanantai === ma ? esik.tulos : null; }
    function renderoi(ma, tapahtumat, C) {
      var NA = _NA(), tl = esikatselu(ma), TY = _TY();
      var malli = NA.tmKalViikkoMalli({ tapahtumat: tapahtumat, maanantai: ma, ehdotukset: tl && tl.ehdotukset, paallekkaisyydet: tl && tl.paallekkaisyydet, ohitetut: tl && tl.ohitetut, nyt: C && C.nyt });
      var c = Object.assign({}, C, { on: Object.assign({ ehdotus: function (i) { return env.avaaEhdotus ? '_calTaytto.muokkaa(' + i + ')' : ''; } }, C && C.on) });
      var t = tila(ma), kc = Object.assign({}, c, { on: { tayta: '_calTaytto.tayta()', monista: '_calTaytto.monista()', yksittainen: '_calTaytto.yksittainen()', vahvista: '_calTaytto.vahvista()', peru: '_calTaytto.peru()', pelimuoto: function (pm) { return "_calTaytto.asetaPelimuoto('" + pm + "')"; } } });
      return { viikko: NA.tmKalViikkoHTML(malli, c), kortti: (t ? NA.tmKalTaytaKorttiHTML(t, kc) : '') + teemaVaroitus(tl), ehdotuksia: malli.ehdotuksia };
    }
    return { lataa: lataa, tila: tila, esikatselu: esikatselu, renderoi: renderoi, tayta: tayta, monista: monista, peru: peru, vahvista: vahvista, asetaPelimuoto: asetaPelimuoto, poista: poista, paivita: paivita, teemaValinnat: teemaValinnat, nollaa: nollaa,
      muokkaa: function (i) { if (esik && esik.tulos.ehdotukset[i] && env.avaaEhdotus) env.avaaEhdotus(i, esik.tulos.ehdotukset[i]); }, yksittainen: function () { if (env.avaaUusi) env.avaaUusi(env.maanantai()); }, _data: data };
  }
  /* ── PR 1b: "Mitä harjoitellaan" -valinta Masterin harjoitusmodaaleihin (uusi, muokkaus) — logiikka täällä, Master vain kytkee (kasvukatto). ── */
  function tmKalTeemaLahde(jd, seuraId, teemat) {   // joukkueen jaksofokus + hyväksytyt teemarivit (Masterin _mTeemat, jo ladattu) + seuran omat konseptit
    var K = (root && typeof root.tmKonseptiKerros === 'function' && seuraId) ? root.tmKonseptiKerros(seuraId) : {};
    return { joukkue_id: (jd && jd.id) || null, jaksofokus: (jd && jd.jaksofokus) || null, kerros: (teemat && teemat.hyvaksytty) || null, omat: Object.keys(K).filter(function (a) { return K[a] && K[a].nimi; }).map(function (a) { return { avain: a, nimi: K[a].nimi }; }) };
  }
  function _teemaTayta(s, o, vaihtoehdot, valittu) {
    while (s.firstChild) s.removeChild(s.firstChild);
    [{ arvo: '', nimi: o.t('Ei teemaa') }].concat(vaihtoehdot).forEach(function (x) { var op = o.doc.createElement('option'); op.value = x.arvo; op.textContent = x.arvo === 'jakso' ? x.nimi + ' · ' + o.t('jakson teema') : x.nimi; if (x.arvo === valittu) op.selected = true; s.appendChild(op); });
    return s;
  }
  function _teemaSelect(o, vaihtoehdot, valittu) {
    var s = o.doc.createElement('select'); s.style.cssText = 'width:100%;padding:9px 12px;border:0.5px solid var(--border);border-radius:6px;background:var(--surface);color:var(--ink);font-size:14px;box-sizing:border-box;min-height:44px';
    return _teemaTayta(s, o, vaihtoehdot, valittu);
  }
  function _teemaNyt(o, pvm) { var HP = _HP(), l = tmKalTeemaLahde(o.jd, o.seuraId, o.teemat); return { l: l, HP: HP, jt: pvm && HP.tmJaksonTeema ? HP.tmJaksonTeema({ pvm: pvm, joukkue: o.joukkue, joukkue_id: l.joukkue_id, jaksofokus: l.jaksofokus, kerros: l.kerros, omat: l.omat }) : null }; }
  /* Uusi tapahtuma: o = { doc, t, joukkue, jd, teemat, seuraId, pvm, nayta (tyyppi==='harjoitus') } → { wrap, nayta(bool), arvo(pvm), paivita(pvm) }.
     Oletus: luotavan päivän jakson teema. arvo(pvm) lasketaan AINA annetun päivän mukaan: 'jakso' → sen päivän jakson teema (päivä jakson ulkopuolella → null), 'k:<avain>' → sama kaikille, 'Ei teemaa' → null.
     Sarjassa jokainen tapahtuma saa oman päivänsä teeman (tmSarjaDokit o.teema). paivita(pvm): päivän vaihtuessa "jakson teema" -valinnan nimi päivittyy; käsin valittua ei vaihdeta. */
  function tmKalTeemaKentta(o) {
    var n = _teemaNyt(o, o.pvm), vo = n.HP.tmTeemaVaihtoehdot ? n.HP.tmTeemaVaihtoehdot(n.jt, n.l.omat) : [], sel = _teemaSelect(o, vo, n.jt ? 'jakso' : ''), wrap = o.doc.createElement('div'), lbl = o.doc.createElement('label'), kasin = false;
    wrap.id = 'uusiTeemaWrap'; lbl.style.cssText = 'font-size:11px;font-weight:500;text-transform:uppercase;letter-spacing:.06em;color:var(--ink3);display:block;margin-bottom:4px'; lbl.textContent = o.t('Mitä harjoitellaan'); wrap.appendChild(lbl); wrap.appendChild(sel);
    wrap.style.display = o.nayta ? 'block' : 'none';
    sel.addEventListener('change', function () { kasin = true; });
    return { wrap: wrap, nayta: function (b) { wrap.style.display = b ? 'block' : 'none'; },
      paivita: function (pvm) { var jt = _teemaNyt(o, pvm).jt, cur = sel.value; vo = n.HP.tmTeemaVaihtoehdot(jt, n.l.omat); _teemaTayta(sel, o, vo, kasin ? (vo.some(function (x) { return x.arvo === cur; }) ? cur : '') : (jt ? 'jakso' : '')); },
      arvo: function (pvm) { var v = sel.value; if (!v) return null; return n.HP.tmValittuTeema(v, v === 'jakso' ? _teemaNyt(o, pvm).jt : null, vo); } };
  }
  /* Olemassa oleva harjoitus: o + { tapahtuma } → { sel, muuttui(), kasittele(siirto), arvo(pvm) }. Kenttää kosketaan vain jos valinta muuttui (tai 'jakso' ja päivää siirretään); tuntematon nykyinen teema (esim. VP:n 4d) säilyy valintana "nykyinen".
     arvo(pvm): 'jakso' lasketaan annetun (tapahtuman oman, mahdollisesti siirretyn) päivän mukaan → sarjan muokkaus ei kopioi avatun päivän teemaa yli jaksorajan. 'k:' ja poisto ovat samat kaikille. */
  function tmKalTeemaMuokkaus(o) {
    var t0 = o.tapahtuma, n = _teemaNyt(o, t0.pvm), tt = t0.treeniteema, vo = n.HP.tmTeemaVaihtoehdot(n.jt, n.l.omat), v = '';
    if (tt) v = (n.jt && tt.avain != null && tt.avain === n.jt.avain) ? 'jakso' : ((tt.konseptit || [])[0] ? 'k:' + tt.konseptit[0] : '__nyk');
    if (v === '__nyk') vo.unshift({ arvo: '__nyk', nimi: tt.nimi || tt.avain || '' });
    var sel = _teemaSelect(o, vo, v);
    return { sel: sel, muuttui: function () { return sel.value !== v; },
      kasittele: function (siirto) { return sel.value !== v || (sel.value === 'jakso' && !!siirto); },
      arvo: function (pvm) { return n.HP.tmValittuTeema(sel.value, sel.value === 'jakso' && pvm ? _teemaNyt(o, pvm).jt : n.jt, vo); } };
  }
  var API = { tmKalTayttoLuo: tmKalTayttoLuo, tmKalKausiAvain: _kausi, tmKalTeemaLahde: tmKalTeemaLahde, tmKalTeemaKentta: tmKalTeemaKentta, tmKalTeemaMuokkaus: tmKalTeemaMuokkaus, tmKalTeemaSelect: _teemaSelect };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) root.TM_KALENTERI_TAYTTO = API;
})(typeof window !== 'undefined' ? window : null);
